"""The upload analysis endpoint."""
import tempfile

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel

from core import security, storage
from modules.media import UnreadableMedia

from .service import analyze_file


class ProcessRequest(BaseModel):
    filename: str


def analysis_router(detector, lock):
    """`detector` is None when the model could not be loaded."""
    router = APIRouter()

    @router.post("/api/process_video/")
    def process_video(req: ProcessRequest):
        if detector is None:
            raise HTTPException(503, "AI model not loaded. Check server logs for model load errors.")
        if not security.is_stored_name(req.filename):
            raise HTTPException(400, "Invalid filename")

        with lock, tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as work:
            path = storage.fetch_video(req.filename, work)
            if path is None:
                raise HTTPException(404, "File not found")
            try:
                detector.new_media()
                summary = analyze_file(detector, path)
            except UnreadableMedia as e:
                raise HTTPException(422, str(e))
            summary["snapshot"] = storage.publish_snapshot(work, summary["snapshot"])
        return {"status": "success", "summary": summary}

    return router
