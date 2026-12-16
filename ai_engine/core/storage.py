"""Reads videos from, and writes snapshots to, the private Supabase Storage bucket."""
import os
import shutil

import requests

BUCKET = "media"
TIMEOUT = 120

URL = os.environ.get("SUPABASE_URL", "").rstrip("/")
KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
if not URL or not KEY:
    raise RuntimeError("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set")

# Uploads made before storage existed are still in the backend's folder.
LEGACY_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "backend", "uploads")


def _request(method, key, **kwargs):
    headers = {"apikey": KEY, "Authorization": f"Bearer {KEY}", **kwargs.pop("headers", {})}
    return requests.request(method, f"{URL}/storage/v1/object/{BUCKET}/{key}",
                            headers=headers, timeout=TIMEOUT, **kwargs)


def fetch_video(name, folder):
    """Puts the video in `folder` and returns its path, or None if there is no such video."""
    target = os.path.join(folder, name)
    with _request("GET", f"videos/{name}", stream=True) as response:
        if response.ok:
            with open(target, "wb") as f:
                for chunk in response.iter_content(1024 * 1024):
                    f.write(chunk)
            return target
        # Storage answers 400 or 404 for a missing object. Anything else is a real failure.
        if response.status_code not in (400, 404):
            response.raise_for_status()

    legacy = os.path.join(LEGACY_DIR, name)
    if os.path.isfile(legacy):
        shutil.copyfile(legacy, target)
        return target
    return None


def publish_snapshot(folder, name):
    """Uploads a snapshot written in `folder`. Returns its name, or None if there
    is none or the upload failed: a missing picture must not lose the analysis."""
    if not name:
        return None
    try:
        with open(os.path.join(folder, name), "rb") as f:
            _request("POST", f"snapshots/{name}", data=f, headers={"Content-Type": "image/jpeg"}).raise_for_status()
        return name
    except (OSError, requests.RequestException) as e:
        print(f"Snapshot upload failed: {e}", flush=True)
        return None
