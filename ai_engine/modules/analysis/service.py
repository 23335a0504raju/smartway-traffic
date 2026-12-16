"""Analysis of an uploaded file."""
from modules.detection import MIN_VISIBLE_FRAMES
from modules.media import open_media, save_snapshot

from .incident import Incident
from .review import ReviewFrames

# Upload analysis looks at every 10th frame, so it needs a tenth of the sightings
# to cover the same time in view as the live view, which looks at every frame.
SAMPLE_EVERY = 10
SAMPLED_MIN_HITS = MIN_VISIBLE_FRAMES // SAMPLE_EVERY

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
