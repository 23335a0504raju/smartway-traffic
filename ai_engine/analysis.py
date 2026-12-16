"""What the live stream and the upload analysis share: reading frames, and
remembering what was found across a whole video (the detector judges one frame
at a time)."""
import os
import uuid

import cv2

PRIORITY = {"FIRE": 4, "ROLLOVER": 3, "DAMAGED": 2, "COLLISION": 1}

# Upload analysis looks at every 10th frame, so a vehicle is "real" after
# fewer sightings than in the live view, which looks at every frame.
SAMPLE_EVERY = 10
SAMPLED_MIN_HITS = 2

# The model resizes its input to 640 anyway. Larger frames only cost memory,
# and the free server has 512 MB.
MAX_SIDE = 1280


def shrink(frame):
    longest = max(frame.shape[:2])
    if longest <= MAX_SIDE:
        return frame
    scale = MAX_SIDE / longest
    return cv2.resize(frame, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)


class UnreadableMedia(ValueError):
    """The file is neither an image nor a video we can decode."""


class Incident:
    """The most serious accident seen so far. A later calm frame never clears it."""

    def __init__(self):
        self.accident_type = None
        self.severity = None
        self.emergency = False

    def update(self, result):
        self.emergency = self.emergency or bool(result.get("emergency"))
        if not result.get("accident"):
            return
        found = result.get("accident_type")
        if PRIORITY.get(found, 0) > PRIORITY.get(self.accident_type, 0):
            self.accident_type = found
            self.severity = result.get("severity")

    def fields(self):
        return {"emergency": self.emergency, "accident_type": self.accident_type, "severity": self.severity}

    def counts(self, totals):
        """Vehicle totals, with the ACCIDENT flag set from the whole video."""
        counts = {k: v for k, v in totals.items() if k != "ACCIDENT"}
        if self.accident_type:
            counts["ACCIDENT"] = 1
        return counts


def open_media(path):
    """Returns (is_image, frames). Releases the video when iteration ends."""
    image = cv2.imread(path)
    if image is not None:
        return True, iter([shrink(image)])

    capture = cv2.VideoCapture(path)
    ok, first = capture.read()
    if not ok:
        capture.release()
        raise UnreadableMedia("Could not read this file as an image or a video")

    def frames():
        try:
            yield shrink(first)
            while True:
                ok, frame = capture.read()
                if not ok:
                    return
                yield shrink(frame)
        finally:
            capture.release()

    return False, frames()


def save_snapshot(media_path, frame):
    name = f"snapshot_{uuid.uuid4().hex}.jpg"
    cv2.imwrite(os.path.join(os.path.dirname(media_path), name), frame)
    return name


def analyze_file(detector, path):
    """Full analysis of an uploaded file. Returns one flat object, the same
    shape the live view saves."""
    is_image, frames = open_media(path)
    if not is_image:
        detector.min_track_hits = SAMPLED_MIN_HITS

    incident = Incident()
    snapshot = None
    max_vehicles = 0

    for number, frame in enumerate(frames):
        # Always include the first frame, so very short clips are still looked at.
        if number % SAMPLE_EVERY:
            continue
        result = detector.detect(frame, is_static=is_image)
        incident.update(result)
        max_vehicles = max(max_vehicles, result["count"])
        if snapshot is None and (result["accident"] or is_image):
            snapshot = save_snapshot(path, frame)

    return {
        **incident.counts(detector.total_counts),
        **incident.fields(),
        "max_vehicles": max_vehicles,
        "snapshot": snapshot,
    }
