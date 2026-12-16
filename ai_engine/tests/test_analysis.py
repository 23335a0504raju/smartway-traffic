"""Frame selection for the vision check. Run: python -m unittest tests.test_analysis"""
import base64
import unittest

import cv2
import numpy as np

from modules import analysis


def frame(value):
    return np.full((100, 200, 3), value, np.uint8)


def values(review):
    return [int(round(cv2.imdecode(np.frombuffer(base64.b64decode(f), np.uint8), 0).mean())) for f in review.encoded()]


class ReviewFramesTest(unittest.TestCase):
    def test_frames_cover_the_whole_clip(self):
        for length in (1, 5, 6, 40, 250):
            review = analysis.ReviewFrames()
            for i in range(length):
                review.add(frame(i))
            seen = values(review)
            self.assertEqual(len(seen), min(length, analysis.EVEN_FRAMES), length)
            self.assertEqual(seen, sorted(seen))
            self.assertLessEqual(seen[0], 1)
            self.assertGreaterEqual(seen[-1], length * 0.75 - 1, length)

    def test_suspicious_frames_are_added_without_piling_up(self):
        review = analysis.ReviewFrames()
        for i in range(100):
            review.add(frame(i))
            if i in (33, 34, 35, 67):
                review.flag(frame(i), i)
        seen = values(review)
        self.assertIn(33, seen)
        self.assertIn(67, seen)
        self.assertLessEqual(len(seen), analysis.EVEN_FRAMES + analysis.FLAGGED_FRAMES)


if __name__ == "__main__":
    unittest.main()
