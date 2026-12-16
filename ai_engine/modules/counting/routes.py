"""Endpoints for the counting line."""
import base64
import tempfile
from typing import Annotated

import cv2
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from core import security, storage
from modules.media import UnreadableMedia

from .service import count_video, first_frame

Fraction = Annotated[float, Field(ge=0, le=1)]


class FrameRequest(BaseModel):
    filename: str


class CountRequest(FrameRequest):
    line: tuple[Fraction, Fraction, Fraction, Fraction]


def counting_router(detector, lock):
    router = APIRouter()

    def with_video(filename, work_on):
        if detector is None:
            raise HTTPException(503, "AI model not loaded. Check server logs for model load errors.")
        if not security.is_stored_name(filename):
            raise HTTPException(400, "Invalid filename")
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as work:
            path = storage.fetch_video(filename, work)
            if path is None:
                raise HTTPException(404, "File not found")
            try:
                return work_on(path)
            except UnreadableMedia as e:
                raise HTTPException(422, str(e))

    @router.post("/api/first_frame/")
    def frame(req: FrameRequest):
        # no model needed, so this does not wait for a running analysis
        image, info = with_video(req.filename, first_frame)
        jpeg = cv2.imencode(".jpg", image, [cv2.IMWRITE_JPEG_QUALITY, 80])[1].tobytes()
        return {"image": base64.b64encode(jpeg).decode(), "width": image.shape[1], "height": image.shape[0], **info}

    @router.post("/api/count_traffic/")
    def count(req: CountRequest):
        x1, y1, x2, y2 = req.line
        if (x2 - x1) ** 2 + (y2 - y1) ** 2 < 0.01:
            raise HTTPException(400, "The line is too short")

        def work(path):
            with lock:
                return count_video(detector, path, req.line)

        return with_video(req.filename, work)

    return router
