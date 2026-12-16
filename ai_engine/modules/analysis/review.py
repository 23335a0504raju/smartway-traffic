"""Picking the frames the vision model is shown."""
import base64

import cv2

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
