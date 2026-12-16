"""The live view: every frame with its boxes, sent as it is processed."""
import asyncio
import base64
import json
import tempfile

import cv2
from fastapi import APIRouter, HTTPException
from sse_starlette.sse import EventSourceResponse

from core import security, storage
from modules.analysis import Incident
from modules.media import UnreadableMedia, open_media, save_snapshot


def stream_error(message):
    return {"data": json.dumps({"error": message, "completed": True})}


async def generate_frames(filename, shared_detector, lock):
    if shared_detector is None:
        yield stream_error("AI model not loaded. Check server logs.")
        return
    if not lock.acquire(blocking=False):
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
        is_image, frames = open_media(video_path)
        incident = Incident()
        snapshot = None

        for frame in frames:
            res = await asyncio.to_thread(detector.detect, frame, is_image)
            incident.update(res)
            if snapshot is None and (res["accident"] or is_image):
                name = save_snapshot(video_path, frame)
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
    except UnreadableMedia as e:
        yield stream_error(str(e))
    finally:
        if hasattr(frames, "close"):
            frames.close()  # releases the video if the viewer left early
        work.cleanup()
        lock.release()


def streaming_router(detector, lock):
    router = APIRouter()

    @router.get("/api/live-detect-sse/")
    async def live_sse(file: str, exp: int, sig: str):
        if not security.is_stored_name(file) or not security.valid_ticket(file, exp, sig):
            raise HTTPException(403, "Invalid or expired stream link")

        return EventSourceResponse(generate_frames(file, detector, lock))

    return router
