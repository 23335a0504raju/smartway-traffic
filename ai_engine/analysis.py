"""What the live stream and the upload analysis share: reading frames, and
remembering what was found across a whole video (the detector judges one frame
at a time)."""
import base64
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


# What the vision model is shown: frames spread over the whole clip, so an accident
# the motion rules miss is still seen, plus a couple they found suspicious.
EVEN_FRAMES = 6
FLAGGED_FRAMES = 2
REVIEW_SIDE = 768


class ReviewFrames:
    """Collects those frames without knowing how long the video is. Give it
    frames before the detector sees them: the detector draws on them."""

    def __init__(self):
        self._even = []  # (number, jpeg), always evenly spaced
        self._flagged = []
        self._stride = 1
        self._seen = 0

    def add(self, frame):
        number, self._seen = self._seen, self._seen + 1
        if number % self._stride:
            return
        self._even.append((number, _jpeg(frame)))
        if len(self._even) >= 2 * EVEN_FRAMES:
            self._even = self._even[::2]
            self._stride *= 2

    def flag(self, frame, number):
        """Keeps the first and the latest suspicious frame."""
        item = (number, _jpeg(frame))
        if len(self._flagged) < FLAGGED_FRAMES:
            self._flagged.append(item)
        else:
            self._flagged[-1] = item

    def encoded(self):
        """Base64 JPEGs in time order."""
        even = self._even
        if len(even) > EVEN_FRAMES:
            step = (len(even) - 1) / (EVEN_FRAMES - 1)
            even = [even[round(i * step)] for i in range(EVEN_FRAMES)]
        chosen = dict(even)
        chosen.update(dict(self._flagged))
        return [base64.b64encode(chosen[n]).decode() for n in sorted(chosen)]


def _jpeg(frame):
    longest = max(frame.shape[:2])
    if longest > REVIEW_SIDE:
        scale = REVIEW_SIDE / longest
        frame = cv2.resize(frame, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
    return cv2.imencode(".jpg", frame, [cv2.IMWRITE_JPEG_QUALITY, 80])[1].tobytes()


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
    review = ReviewFrames()

    for number, frame in enumerate(frames):
        # Always include the first frame, so very short clips are still looked at.
        if number % SAMPLE_EVERY:
            continue
        clean = frame.copy()
        review.add(clean)
        result = detector.detect(frame, is_static=is_image)
        if result["accident"]:
            review.flag(clean, number // SAMPLE_EVERY)
        incident.update(result)
        max_vehicles = max(max_vehicles, result["count"])
        if snapshot is None and (result["accident"] or is_image):
            snapshot = save_snapshot(path, frame)

    return {
        **incident.counts(detector.total_counts),
        **incident.fields(),
        "max_vehicles": max_vehicles,
        "snapshot": snapshot,
        "frames": review.encoded(),
    }
