"""Run from this folder: python -m unittest"""
import os
import tempfile
import unittest

import cv2
import numpy as np
from ultralytics.utils import ASSETS

from modules import analysis, media
from modules.detection import VehicleDetector

PHOTO = str(ASSETS / "bus.jpg")  # ships with ultralytics: one bus and some people
CALM = {"accident": False, "emergency": False, "count": 1}


def crash(kind, severity="HIGH"):
    return {"accident": True, "emergency": severity == "CRITICAL", "count": 2,
            "accident_type": kind, "severity": severity}


class ScriptedDetector:
    """Returns prepared results, one per analyzed frame."""

    def __init__(self, results):
        self.results = list(results)
        self.total_counts = {"car": 2}
        self.min_track_hits = 15

    def detect(self, frame, is_static=False):
        return self.results.pop(0) if self.results else CALM


class Videos(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)

    def video(self, frames, image=None):
        path = os.path.join(self.tmp.name, "clip.avi")
        image = np.zeros((240, 320, 3), np.uint8) if image is None else image
        height, width = image.shape[:2]
        writer = cv2.VideoWriter(path, cv2.VideoWriter_fourcc(*"MJPG"), 30, (width, height))
        for _ in range(frames):
            writer.write(image)
        writer.release()
        return path

    def test_crash_in_the_middle_is_remembered(self):
        summary = analysis.analyze_file(ScriptedDetector([CALM, crash("COLLISION"), CALM, CALM]), self.video(40))
        self.assertEqual(summary["accident_type"], "COLLISION")
        self.assertEqual(summary["ACCIDENT"], 1)
        self.assertTrue(os.path.isfile(os.path.join(self.tmp.name, summary["snapshot"])))

    def test_more_serious_type_wins_and_is_not_downgraded(self):
        found = [crash("COLLISION"), crash("FIRE", "CRITICAL"), crash("DAMAGED")]
        summary = analysis.analyze_file(ScriptedDetector(found), self.video(30))
        self.assertEqual((summary["accident_type"], summary["severity"], summary["emergency"]),
                         ("FIRE", "CRITICAL", True))

    def test_calm_video_has_no_incident(self):
        summary = analysis.analyze_file(ScriptedDetector([]), self.video(30))
        self.assertIsNone(summary["accident_type"])
        self.assertFalse(summary["emergency"])
        self.assertNotIn("ACCIDENT", summary)
        self.assertIsNone(summary["snapshot"])

    def test_unreadable_file_is_an_error_not_a_clean_result(self):
        path = os.path.join(self.tmp.name, "broken")
        with open(path, "wb") as f:
            f.write(b"not a video")
        with self.assertRaises(media.UnreadableMedia):
            analysis.analyze_file(ScriptedDetector([]), path)

    def test_large_frames_are_shrunk_keeping_their_shape(self):
        _, frames = media.open_media(self.video(3, np.zeros((1080, 1920, 3), np.uint8)))
        self.assertEqual({f.shape[:2] for f in frames}, {(720, 1280)})
        small = np.zeros((506, 898, 3), np.uint8)
        self.assertIs(media.shrink(small), small)

    def test_short_video_counts_vehicles(self):
        summary = analysis.analyze_file(VehicleDetector(), self.video(60, cv2.imread(PHOTO)))
        self.assertEqual(summary.get("bus"), 1)


class RealModel(unittest.TestCase):
    def test_people_are_not_counted_as_vehicles(self):
        detector = VehicleDetector()
        result = detector.detect(cv2.imread(PHOTO), is_static=True)  # a bus and several people
        self.assertEqual(set(detector.total_counts), {"bus"})
        self.assertEqual(result["count"], 1)

    def test_image_reports_its_vehicles(self):
        detector = VehicleDetector()
        detector.detect(cv2.imread(PHOTO), is_static=True)
        self.assertEqual(detector.total_counts.get("bus"), 1)

    def test_reused_detector_starts_clean_and_still_detects(self):
        detector, frame = VehicleDetector(), cv2.imread(PHOTO)
        for _ in range(25):
            detector.detect(frame.copy())
        self.assertEqual(detector.total_counts.get("bus"), 1)
        detector.new_media()
        self.assertEqual(detector.total_counts, {})
        detector.detect(frame.copy(), is_static=True)  # a photo after a video
        self.assertEqual(detector.total_counts.get("bus"), 1)
        detector.new_media()
        for _ in range(25):
            detector.detect(frame.copy())  # and a video after that
        self.assertEqual(detector.total_counts.get("bus"), 1)

    def test_two_detectors_do_not_share_counts(self):
        first, second = VehicleDetector(), VehicleDetector()
        first.detect(cv2.imread(PHOTO), is_static=True)
        self.assertEqual(second.total_counts, {})


if __name__ == "__main__":
    unittest.main()
