"""Access control for the AI engine. Only the backend may call it, except for
the live stream, which the browser opens with a short-lived signed ticket."""
import hashlib
import hmac
import os
import re
import time
import zipfile

SECRET = os.environ.get("AI_SHARED_SECRET", "")
if len(SECRET) < 32:
    raise RuntimeError("AI_SHARED_SECRET must be set (at least 32 characters) and match the backend")

ALLOWED_ORIGINS = [
    o.strip().rstrip("/") for o in os.environ.get("FRONTEND_URL", "http://localhost:5173").split(",") if o.strip()
]

STREAM_PATH = "/api/live-detect-sse/"
PUBLIC_PATHS = {"/", STREAM_PATH}  # the stream route verifies its own ticket

MB = 1024 * 1024
MAX_ZIP_BYTES = 20 * MB
MAX_UNZIPPED_BYTES = 100 * MB
MAX_ZIP_FILES = 200


def has_internal_secret(value):
    return hmac.compare_digest((value or "").encode(), SECRET.encode())


def valid_ticket(file, exp, sig):
    if exp < time.time():
        return False
    expected = hmac.new(SECRET.encode(), f"{file}.{exp}".encode(), hashlib.sha256).hexdigest()
    return hmac.compare_digest(sig.encode(), expected.encode())


def is_stored_name(name):
    # multer stores uploads under 32 random hex characters
    return re.fullmatch(r"[a-f0-9]{32}", name) is not None


def zip_problem(zip_ref):
    infos = zip_ref.infolist()
    if len(infos) > MAX_ZIP_FILES:
        return "ZIP contains too many files"
    if sum(i.file_size for i in infos) > MAX_UNZIPPED_BYTES:
        return "ZIP is too large when unpacked"
    return None
