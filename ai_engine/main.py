import os
import sys
import cv2
import numpy as np
import base64
import asyncio
import json
import tempfile
from fastapi import FastAPI, HTTPException, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv
from sse_starlette.sse import EventSourceResponse

import analysis
from detector import VehicleDetector
import threading

# =========================
# Environment & App Setup
# =========================

load_dotenv()

import security  # noqa: E402  (reads env, so it must come after load_dotenv)
import storage  # noqa: E402

app = FastAPI(title="SmartWay Traffic AI Engine", docs_url=None, redoc_url=None, openapi_url=None)


@app.middleware("http")
async def require_internal_secret(request: Request, call_next):
    if request.url.path not in security.PUBLIC_PATHS and not security.has_internal_secret(
        request.headers.get("x-internal-secret")
    ):
        return JSONResponse({"detail": "Unauthorized"}, status_code=401)
    return await call_next(request)


app.add_middleware(
    CORSMiddleware,
    allow_origins=security.ALLOWED_ORIGINS,
    allow_methods=["GET"],
)

# =========================
# Model Initialization
# =========================

try:
    shared_detector = VehicleDetector()  # fail loudly at startup if the model cannot load
    model_ready = True
    print("YOLOv8 Model Loaded Successfully")
except Exception as e:
    print(f"Model Load Failed: {e}")
    model_ready = False

# The model is loaded once. Only one analysis runs at a time and each starts
# from a clean state, so counts and tracking never mix.
analysis_lock = threading.Lock()

# =========================
# API Models
# =========================

class ProcessRequest(BaseModel):
    filename: str

# =========================
# Core SSE Generator
# =========================

def stream_error(message):
    return {"data": json.dumps({"error": message, "completed": True})}


async def generate_frames(filename):
    if not model_ready:
        yield stream_error("AI model not loaded. Check server logs.")
        return
    if not analysis_lock.acquire(blocking=False):
        yield stream_error("Another video is being analyzed. Try again in a moment.")
        return

    frames = None
    work = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
    try:
        video_path = await asyncio.to_thread(storage.fetch_video, filename, work.name)
        if video_path is None:
            yield stream_error("File not found")
            return

        # Inference is slow and synchronous: run it off the event loop so the
        # server can still answer other requests.
        detector = shared_detector
        detector.new_media()
        is_image, frames = analysis.open_media(video_path)
        incident = analysis.Incident()
        snapshot = None

        for frame in frames:
            res = await asyncio.to_thread(detector.detect, frame, is_image)
            incident.update(res)
            if snapshot is None and (res["accident"] or is_image):
                name = analysis.save_snapshot(video_path, frame)
                snapshot = await asyncio.to_thread(storage.publish_snapshot, work.name, name)

            _, buf = cv2.imencode(".jpg", frame)
            yield {"data": json.dumps({
                "frame": base64.b64encode(buf).decode(),
                "counts": incident.counts(detector.total_counts),
                **incident.fields(),
                "snapshot_path": snapshot,
                "completed": False,
            })}
            await asyncio.sleep(0.02)

        yield {"data": json.dumps({
            "completed": True,
            "counts": incident.counts(detector.total_counts),
            **incident.fields(),
            "snapshot_path": snapshot,
        })}
    except analysis.UnreadableMedia as e:
        yield stream_error(str(e))
    finally:
        if hasattr(frames, "close"):
            frames.close()  # releases the video if the viewer left early
        work.cleanup()
        analysis_lock.release()

# =========================
# Routes
# =========================

@app.get("/")
def root():
    return {"status": "AI Engine Online", "model_ready": model_ready}

@app.post("/api/process_video/")
def process_video(req: ProcessRequest):
    if not model_ready:
        raise HTTPException(503, "AI model not loaded. Check server logs for model load errors.")
    if not security.is_stored_name(req.filename):
        raise HTTPException(400, "Invalid filename")

    with analysis_lock, tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as work:
        path = storage.fetch_video(req.filename, work)
        if path is None:
            raise HTTPException(404, "File not found")
        try:
            shared_detector.new_media()
            summary = analysis.analyze_file(shared_detector, path)
        except analysis.UnreadableMedia as e:
            raise HTTPException(422, str(e))
        summary["snapshot"] = storage.publish_snapshot(work, summary["snapshot"])
    return {"status": "success", "summary": summary}

@app.get("/api/live-detect-sse/")
async def live_sse(file: str, exp: int, sig: str):
    if not security.is_stored_name(file) or not security.valid_ticket(file, exp, sig):
        raise HTTPException(403, "Invalid or expired stream link")

    return EventSourceResponse(generate_frames(file))

# =========================
# Entry Point
# =========================

if __name__ == "__main__":
    import uvicorn
    port = int(os.environ.get("PORT", 8000))
    uvicorn.run(app, host="0.0.0.0", port=port)
