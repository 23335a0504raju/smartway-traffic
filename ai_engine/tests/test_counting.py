"""The counting line, with made-up vehicle paths."""
import os
import tempfile
import unittest

import cv2
import numpy as np
from ultralytics.utils import ASSETS

from modules.counting import LineCounter, count_video, hourly_estimate, quality
from modules.detection import VehicleDetector
from modules.media import UnreadableMedia

ACROSS = (0.0, 0.5, 1.0, 0.5)  # left to right across the middle


def drive(counter, track, ys, label="car", x=0.5):
    for i, y in enumerate(ys):
        counter.update(track, label, (x, y), i / 10)


class Crossing(unittest.TestCase):
    def test_each_direction_is_counted_separately(self):
        counter = LineCounter(ACROSS)
        drive(counter, 1, [0.3, 0.4, 0.6, 0.7])
        drive(counter, 2, [0.8, 0.6, 0.4], label="bus")
        self.assertEqual(counter.counts(), {"down": {"car": 1}, "up": {"bus": 1}})

    def test_a_vehicle_trembling_on_the_line_is_not_counted(self):
        counter = LineCounter(ACROSS)
        drive(counter, 1, [0.495, 0.505, 0.492, 0.508] * 10)
        self.assertEqual(counter.events, [])

    def test_the_same_vehicle_is_counted_once_each_way(self):
        counter = LineCounter(ACROSS)
        drive(counter, 1, [0.3, 0.7, 0.3, 0.7, 0.7, 0.7])
        self.assertEqual([d for _, d, _ in counter.events], ["down", "up"])

    def test_stationary_and_late_appearing_vehicles_are_not_counted(self):
        counter = LineCounter(ACROSS)
        drive(counter, 1, [0.2] * 30)
        drive(counter, 2, [0.6, 0.7, 0.8])  # first seen already past the line
        self.assertEqual(counter.events, [])

    def test_a_vehicle_hidden_while_crossing_is_still_counted(self):
        counter = LineCounter(ACROSS)
        drive(counter, 1, [0.3, 0.8])
        self.assertEqual(len(counter.events), 1)

    def test_passing_beside_the_drawn_line_does_not_count(self):
        counter = LineCounter((0.0, 0.5, 0.4, 0.5))
        drive(counter, 1, [0.3, 0.7], x=0.8)
        self.assertEqual(counter.events, [])

    def test_one_odd_frame_does_not_change_the_class(self):
        counter = LineCounter(ACROSS)
        for y, label in [(0.3, "car"), (0.4, "car"), (0.6, "truck"), (0.7, "car")]:
            counter.update(1, label, (0.5, y), 0)
        self.assertEqual(counter.counts()["down"], {"car": 1})


    def test_something_the_model_was_never_sure_of_is_not_counted(self):
        counter = LineCounter(ACROSS)
        for y in (0.3, 0.7):
            counter.update(1, "car", (0.5, y), 0, score=0.3)
        self.assertEqual(counter.events, [])
        counter.update(1, "car", (0.5, 0.8), 0, score=0.9)
        self.assertEqual(len(counter.events), 1)


class Demand(unittest.TestCase):
    def test_a_short_clip_gives_a_wide_range(self):
        short, long = hourly_estimate(6, 10), hourly_estimate(360, 600)
        self.assertEqual(short["per_hour"], long["per_hour"])
        self.assertLess(short["low"], long["low"])
        self.assertGreater(short["high"], long["high"])
        self.assertEqual(hourly_estimate(0, 60)["low"], 0)
        self.assertEqual((quality(6, 10), quality(20, 60), quality(100, 180)), ("low", "fair", "good"))


class Video(unittest.TestCase):
    def test_a_moving_picture_of_a_bus_is_counted_once(self):
        photo = cv2.imread(str(ASSETS / "bus.jpg"))
        with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as work:
            path = os.path.join(work, "clip.avi")
            height, width = photo.shape[:2]
            writer = cv2.VideoWriter(path, cv2.VideoWriter_fourcc(*"MJPG"), 30, (width, height))
            for i in range(90):  # the whole picture slides down the screen
                writer.write(cv2.warpAffine(photo, np.float32([[1, 0, 0], [0, 1, i * 2 - 90]]), (width, height)))
            writer.release()
            result = count_video(VehicleDetector(), path, (0.0, 0.68, 1.0, 0.68))
        self.assertEqual(result["directions"]["down"]["classes"], {"bus": 1})
        self.assertEqual(result["seconds"], 3.0)
        self.assertTrue(any("seconds of video" in w for w in result["warnings"]))

    def test_a_photo_is_refused(self):
        with self.assertRaises(UnreadableMedia):
            count_video(None, str(ASSETS / "bus.jpg"), ACROSS)
