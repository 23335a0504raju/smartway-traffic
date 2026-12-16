"""Counting the vehicles that cross a line in a whole video."""
import cv2

from modules.media import UnreadableMedia, shrink

from .demand import hourly_estimate, quality
from .line import LineCounter

# Often enough to follow a vehicle from frame to frame, without reading every one.
TRACK_FPS = 10
# Longer videos are cut here, to keep the free server's processing time bearable.
MAX_SECONDS = 180


def open_video(path):
    """Returns (capture, frames per second). Photos cannot be counted."""
    if cv2.imread(path) is not None:
        raise UnreadableMedia("Counting needs a video, not a photo")
    capture = cv2.VideoCapture(path)
    if not capture.isOpened():
        capture.release()
        raise UnreadableMedia("Could not read this file as a video")
    fps = capture.get(cv2.CAP_PROP_FPS)
    return capture, fps if 1 <= fps <= 240 else 30.0


def first_frame(path):
    """The picture the user draws the line on."""
    capture, fps = open_video(path)
    ok, frame = capture.read()
    total = capture.get(cv2.CAP_PROP_FRAME_COUNT)
    capture.release()
    if not ok:
        raise UnreadableMedia("Could not read this file as a video")
    return shrink(frame), {"seconds": round(max(total, 0) / fps, 1)}


def count_video(detector, path, line, max_seconds=MAX_SECONDS):
    capture, fps = open_video(path)
    step = max(1, round(fps / TRACK_FPS))
    counter = LineCounter(line)
    read, confidence, seen = 0, 0.0, 0
    try:
        detector.new_media()
        while read < max_seconds * fps:
            ok, frame = capture.read()
            if not ok:
                break
            if read % step == 0:
                frame = shrink(frame)
                for track, label, point, score in detector.track_vehicles(frame):
                    counter.update(track, label, point, read / fps, score)
                    confidence += score
                    seen += 1
            read += 1
        truncated = read >= max_seconds * fps and capture.read()[0]
    finally:
        capture.release()
    if not read:
        raise UnreadableMedia("Could not read this file as a video")
    return summarize(counter, read / fps, confidence / seen if seen else None, truncated)


def summarize(counter, seconds, mean_confidence, truncated=False):
    directions = {}
    for direction, classes in counter.counts().items():
        total = sum(classes.values())
        directions[direction] = {
            "classes": classes,
            "total": total,
            "estimate": hourly_estimate(total, seconds),
            "quality": quality(total, seconds),
        }
    warnings = []
    if seconds < 45:
        warnings.append(f"Only {seconds:.0f} seconds of video: the hourly figure is a rough guess.")
    if not counter.events:
        warnings.append("No vehicle crossed the line. Check where the line is drawn.")
    if mean_confidence is not None and mean_confidence < 0.45:
        warnings.append("The model was often unsure (dark, distant or blurred footage), so vehicles may be missed.")
    if truncated:
        warnings.append(f"Only the first {seconds:.0f} seconds were counted.")
    return {
        "seconds": round(seconds, 1),
        "directions": directions,
        "crossings": [{"t": t, "direction": d, "class": counter.label(track)} for track, d, t in counter.events[:300]],
        "warnings": warnings,
    }
