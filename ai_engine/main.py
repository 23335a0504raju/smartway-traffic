import os
import sys
import cv2
import numpy as np
import base64
import asyncio
import json
import zipfile
import shutil
import tempfile
import sumo_parser
from fastapi import FastAPI, UploadFile, File, HTTPException, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from dotenv import load_dotenv
from sse_starlette.sse import EventSourceResponse

import analysis
from detector import VehicleDetector
from traffic_logic import TrafficController
import threading
import time

# SUMO libraries are only available if Eclipse SUMO is installed.
# The server will start normally without SUMO; SUMO routes will be disabled.
try:
    import traci
    import sumolib
    SUMO_AVAILABLE = True
except ImportError:
    SUMO_AVAILABLE = False
    print("WARNING: SUMO (traci/sumolib) not found. SUMO simulation routes will be unavailable.")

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

controller = TrafficController()

# =========================
# Global Traffic State
# =========================

traffic_state = {
    "junctions": {
        "J-01": {"density": 0, "status": "green", "emergency": False},
        "J-02": {"density": 0, "status": "red", "emergency": False},
        "J-03": {"density": 0, "status": "red", "emergency": False},
        "J-04": {"density": 0, "status": "green", "emergency": False},
    },
    "alerts": [],
    "mode": "AI_OPTIMIZED"
}

# =========================
# SUMO Simulation Globals
# =========================

SUMO_GUI_BINARY = "sumo-gui" 
sim_status = {
    "running": False,
    "step": 0,
    "emergency_active": False,
    "current_green_phase": "NS",
    "lane_counts": {
        "E0_0": 0, "E1_0": 0, "E2_0": 0, "E3_0": 0
    }
}
SIM_DELAY = 0.1

def run_simulation_loop():
    global sim_status
    sim_config = os.path.join(os.path.dirname(__file__), "sumo_sim", "sim.sumocfg")
    
    try:
        if 'SUMO_HOME' in os.environ:
             tools = os.path.join(os.environ['SUMO_HOME'], 'tools')
             sys.path.append(tools)
        
        traci.start([SUMO_GUI_BINARY, "-c", sim_config, "--start"])
        sim_status["running"] = True
        
        step = 0
        while traci.simulation.getMinExpectedNumber() > 0:
            if not sim_status["running"]:
                break
                
            traci.simulationStep()
            step += 1
            sim_status["step"] = step

            # DENSITY ESTIMATION
            counts = {
                "E0_0": traci.lane.getLastStepVehicleNumber("E0_0"),
                "E1_0": traci.lane.getLastStepVehicleNumber("E1_0"),
                "E2_0": traci.lane.getLastStepVehicleNumber("E2_0"),
                "E3_0": traci.lane.getLastStepVehicleNumber("E3_0")
            }
            sim_status["lane_counts"] = counts
            
            # EMERGENCY DETECTION
            emergency_detected = False
            vehicle_ids = traci.vehicle.getIDList()
            for vid in vehicle_ids:
                if traci.vehicle.getTypeID(vid) == "ambulance":
                    if traci.vehicle.getRoadID(vid) in ["E0", "E1", "E2", "E3"]:
                        emergency_detected = True
                        break
            sim_status["emergency_active"] = emergency_detected

            time.sleep(SIM_DELAY)
            
        traci.close()
    except Exception as e:
        print(f"Simulation Error: {e}")
    finally:
        sim_status["running"] = False

# =========================
# API Models
# =========================

class OverrideRequest(BaseModel):
    junction_id: str
    action: str
    mode: str = "MANUAL"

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

@app.post("/traffic/override")
def override_signal(req: OverrideRequest):
    if req.junction_id not in traffic_state["junctions"]:
        raise HTTPException(404, "Invalid junction")

    traffic_state["mode"] = req.mode
    for jid in traffic_state["junctions"]:
        traffic_state["junctions"][jid]["status"] = "red"

    traffic_state["junctions"][req.junction_id]["status"] = req.action
    return traffic_state

@app.get("/traffic/state")
def get_state():
    return traffic_state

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
# SUMO Routes
# =========================

@app.post("/api/sumo/start")
def start_sumo_sim():
    if not SUMO_AVAILABLE:
        raise HTTPException(503, "SUMO is not installed on this server. Please install Eclipse SUMO.")
    if sim_status["running"]:
        return {"message": "Simulation already running"}
    
    thread = threading.Thread(target=run_simulation_loop)
    thread.daemon = True
    thread.start()
    return {"message": "Simulation started"}

@app.post("/api/sumo/stop")
def stop_sumo_sim():
    if not SUMO_AVAILABLE:
        raise HTTPException(503, "SUMO is not installed on this server.")
    sim_status["running"] = False
    return {"message": "Simulation stopping..."}

@app.get("/api/sumo/status")
def get_sumo_status():
    return {**sim_status, "sumo_available": SUMO_AVAILABLE}

# =========================
# 5. NEW SUMO UPLOAD API (XML Parsing, No SUMO Binary Required)
# =========================

@app.post("/api/sumo/upload")
async def handle_sumo_upload(file: UploadFile = File(...)):
    """
    Accepts a .zip file containing SUMO .net.xml and .rou.xml,
    extracts it, parses the traffic flows, and returns the analysis
    without needing Eclipse SUMO installed.
    """
    if not file.filename.endswith('.zip'):
        raise HTTPException(400, "File must be a .zip containing SUMO files")
        
    session_id = str(uuid.uuid4())
    extract_dir = os.path.join(os.path.dirname(__file__), "sumo_uploads", session_id)
    os.makedirs(extract_dir, exist_ok=True)
    
    # Fixed name: the client's filename is never used to build a path.
    zip_path = os.path.join(extract_dir, "upload.zip")

    if file.size is not None and file.size > security.MAX_ZIP_BYTES:
        shutil.rmtree(extract_dir)
        raise HTTPException(413, "ZIP file is too large")
    
    # Save the upload
    with open(zip_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)
        
    # Extract the ZIP
    try:
        with zipfile.ZipFile(zip_path, 'r') as zip_ref:
            problem = security.zip_problem(zip_ref)
            if not problem:
                zip_ref.extractall(extract_dir)
    except zipfile.BadZipFile:
        shutil.rmtree(extract_dir)
        raise HTTPException(400, "Invalid ZIP file")

    if problem:
        # Deleted only after the archive is closed (Windows locks open files).
        shutil.rmtree(extract_dir)
        raise HTTPException(413, problem)
        
    # Run the XML parser
    try:
        analysis_result = sumo_parser.run_headless_simulation(extract_dir)
        return {"status": "success", "session_id": session_id, "data": analysis_result}
    except FileNotFoundError as e:
        raise HTTPException(400, str(e))
    except Exception as e:
        raise HTTPException(500, f"Analysis failed: {str(e)}")
    finally:
        if os.path.exists(extract_dir):
            shutil.rmtree(extract_dir)

# =========================
# Entry Point
# =========================

if __name__ == "__main__":
    import uvicorn
    port = int(os.environ.get("PORT", 8000))
    uvicorn.run(app, host="0.0.0.0", port=port)
