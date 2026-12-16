"""Judging a whole file: what was seen, how serious, which frames to review."""
from .incident import Incident
from .review import EVEN_FRAMES, FLAGGED_FRAMES, ReviewFrames
from .service import analyze_file
