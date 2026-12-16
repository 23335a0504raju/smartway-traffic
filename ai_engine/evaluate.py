"""Scores accident detection on clips whose right answer is known.

    python evaluate.py <folder with clips> <labels.csv> [folder for review frames]

The score printed here is for the motion rules alone. To score the vision check,
give a third folder and then run `node ../backend/evaluate.js` on it.

labels.csv has one `file,label` line per clip, label being accident or normal.
The clips stay outside git: the repo is public and the footage is not ours.
"""
import base64
import contextlib
import csv
import io
import os
import shutil
import sys
import tempfile
import time

from modules.analysis import analyze_file
from modules.detection import VehicleDetector


def score(rows):
    """rows of (expected, predicted) booleans -> precision, recall and the counts."""
    tp = sum(e and p for e, p in rows)
    fp = sum(p and not e for e, p in rows)
    fn = sum(e and not p for e, p in rows)
    tn = len(rows) - tp - fp - fn
    precision = tp / (tp + fp) if tp + fp else None
    recall = tp / (tp + fn) if tp + fn else None
    return {"tp": tp, "fp": fp, "fn": fn, "tn": tn, "precision": precision, "recall": recall}


def main(folder, labels, frames_out=None):
    with contextlib.redirect_stdout(io.StringIO()):
        detector = VehicleDetector()
    with open(labels, newline="", encoding="utf-8") as f:
        clips = [row for row in csv.reader(f) if row and not row[0].startswith("#")]

    rows = []
    for name, label in clips:
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as work:
            path = shutil.copy(os.path.join(folder, name), os.path.join(work, "clip"))
            started = time.time()
            with contextlib.redirect_stdout(io.StringIO()):
                detector.new_media()
                result = analyze_file(detector, path)
        if frames_out:
            target = os.path.join(frames_out, name)
            shutil.rmtree(target, ignore_errors=True)
            os.makedirs(target)
            for i, data in enumerate(result["frames"]):
                with open(os.path.join(target, f"{i:02}.jpg"), "wb") as f:
                    f.write(base64.b64decode(data))
        # the same three signs the motion rules raise
        predicted = bool(result.get("emergency") or result.get("accident_type") or result.get("ACCIDENT"))
        rows.append((label.strip() == "accident", predicted))
        print(f"{'ok  ' if rows[-1][0] == predicted else 'WRONG'} {name[:12]:12} expected {label:8} "
              f"got {result.get('accident_type') or ('emergency' if predicted else 'normal'):10} {time.time() - started:.0f}s")

    s = score(rows)
    percent = lambda v: "n/a" if v is None else f"{v:.0%}"
    print(f"\n{len(rows)} clips: {s['tp']} found, {s['fn']} missed, {s['fp']} false alarms, {s['tn']} correctly quiet")
    print(f"precision {percent(s['precision'])}, recall {percent(s['recall'])}")


if __name__ == "__main__":
    main(*sys.argv[1:4])
