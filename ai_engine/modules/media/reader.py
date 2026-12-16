"""Reading images and videos, and saving a frame as a snapshot."""
import os
import uuid

import cv2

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
