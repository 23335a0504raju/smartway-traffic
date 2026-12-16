"""Access control for the AI engine. Only the backend may call it, except for
the live stream, which the browser opens with a short-lived signed ticket."""
import hashlib
import hmac
import os
import re
import time

SECRET = os.environ.get("AI_SHARED_SECRET", "")
if len(SECRET) < 32:
    raise RuntimeError("AI_SHARED_SECRET must be set (at least 32 characters) and match the backend")

ALLOWED_ORIGINS = [
    o.strip().rstrip("/") for o in os.environ.get("FRONTEND_URL", "http://localhost:5173").split(",") if o.strip()
]

STREAM_PATH = "/api/live-detect-sse/"
CONTROL_PATH = "/api/live-detect-control/"
# the stream route verifies its own ticket; the control route needs the run's random id
PUBLIC_PATHS = {"/", STREAM_PATH, CONTROL_PATH}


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
