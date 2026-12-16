"""The live view: every frame with its boxes, sent as it is processed."""
import asyncio
import base64
import json
import tempfile
from typing import Literal

import cv2
from fastapi import APIRouter, HTTPException
from sse_starlette.sse import EventSourceResponse

from core import security, storage
from modules.analysis import Incident
from modules.media import UnreadableMedia, open_media, save_snapshot

from .playback import Playback

# runs in progress, so that one can be paused
playbacks = {}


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
    playback = Playback()
    playbacks[playback.id] = playback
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
        max_vehicles = 0
        pause_expired = False

        for frame in frames:
            if not await playback.proceed():
                pause_expired = True
                break
            res = await asyncio.to_thread(detector.detect, frame, is_image)
            incident.update(res)
            max_vehicles = max(max_vehicles, res["count"])
            if snapshot is None and (res["accident"] or is_image):
                name = save_snapshot(video_path, frame)
                snapshot = await asyncio.to_thread(storage.publish_snapshot, work.name, name)

            _, buf = cv2.imencode(".jpg", frame)
            yield {"data": json.dumps({
                "frame": base64.b64encode(buf).decode(),
                "counts": incident.counts(detector.total_counts),
                **incident.fields(),
                "snapshot_path": snapshot,
                "max_vehicles": max_vehicles,
                "session": playback.id,
                "completed": False,
            })}
            await asyncio.sleep(0.02)

        yield {"data": json.dumps({
            "completed": True,
            "counts": incident.counts(detector.total_counts),
            **incident.fields(),
            "snapshot_path": snapshot,
            "max_vehicles": max_vehicles,
            "pause_expired": pause_expired,
        })}
    except UnreadableMedia as e:
        yield stream_error(str(e))
    finally:
        if hasattr(frames, "close"):
            frames.close()  # releases the video if the viewer left early
        work.cleanup()
        playbacks.pop(playback.id, None)
        lock.release()


def streaming_router(detector, lock):
    router = APIRouter()

    @router.get("/api/live-detect-sse/")
    async def live_sse(file: str, exp: int, sig: str):
        if not security.is_stored_name(file) or not security.valid_ticket(file, exp, sig):
            raise HTTPException(403, "Invalid or expired stream link")

        return EventSourceResponse(generate_frames(file, detector, lock))

    # Public like the stream itself: knowing the run's random id is the permission.
    @router.post(security.CONTROL_PATH)
    async def control(session: str, action: Literal["pause", "resume"]):
        playback = playbacks.get(session)
        if playback is None:
            raise HTTPException(404, "That run has finished")
        getattr(playback, action)()
        return {"paused": action == "pause"}

    return router
