"""Counting vehicles as they cross a line drawn on the picture.

Positions are fractions of the frame (0 to 1). A vehicle is located by the middle
of the bottom edge of its box, which is roughly where it touches the road."""
from collections import Counter

# A vehicle must get this far from the line, on each side, to have crossed it.
# It stops a box that trembles on the line from being counted again and again.
MARGIN = 0.015
# The tracker follows faint boxes so as not to lose a vehicle, but something the
# model was never at least this sure of is not counted.
MIN_BEST_SCORE = 0.4


class LineCounter:
    def __init__(self, line, margin=MARGIN):
        x1, y1, x2, y2 = line
        self.a, self.b = (x1, y1), (x2, y2)
        self.margin = margin
        self.length = ((x2 - x1) ** 2 + (y2 - y1) ** 2) ** 0.5
        self.last = {}     # track -> (side, point) where it was last clearly on a side
        self.classes = {}  # track -> Counter of what it was seen as
        self.best = {}     # track -> highest confidence it was seen with
        self._crossings = []
        self._counted = set()

        # the way a vehicle moves when it goes from the negative side to the positive one
        nx, ny = -(y2 - y1), x2 - x1
        if abs(ny) >= abs(nx):
            self.names = {1: "down" if ny > 0 else "up", -1: "up" if ny > 0 else "down"}
        else:
            self.names = {1: "right" if nx > 0 else "left", -1: "left" if nx > 0 else "right"}

    def _distance(self, p):
        """Signed distance of a point from the (endless) line."""
        (ax, ay), (bx, by) = self.a, self.b
        return ((bx - ax) * (p[1] - ay) - (by - ay) * (p[0] - ax)) / self.length

    def _passed_between_the_ends(self, p, q):
        """Whether the path from p to q went through the drawn part of the line."""
        dp, dq = self._distance(p), self._distance(q)
        t = dp / (dp - dq)
        x, y = p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])
        (ax, ay), (bx, by) = self.a, self.b
        along = ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / self.length ** 2
        return 0 <= along <= 1

    def update(self, track, label, point, seconds, score=1.0):
        self.best[track] = max(self.best.get(track, 0), score)
        self.classes.setdefault(track, Counter())[label] += 1
        distance = self._distance(point)
        if abs(distance) < self.margin:
            return
        side = 1 if distance > 0 else -1
        before = self.last.get(track)
        self.last[track] = (side, point)
        if before is None or before[0] == side or not self._passed_between_the_ends(before[1], point):
            return
        direction = self.names[side]
        if (track, direction) not in self._counted:
            self._counted.add((track, direction))
            self._crossings.append((track, direction, round(seconds, 1)))

    @property
    def events(self):
        """(track, direction, seconds) for every crossing that counts."""
        return [e for e in self._crossings if self.best[e[0]] >= MIN_BEST_SCORE]

    def label(self, track):
        """What the vehicle was seen as most often; one odd frame does not decide."""
        return self.classes[track].most_common(1)[0][0]

    def counts(self):
        """{direction: {class: number}} for both directions across the line."""
        found = {name: Counter() for name in self.names.values()}
        for track, direction, _ in self.events:
            found[direction][self.label(track)] += 1
        return {direction: dict(classes) for direction, classes in found.items()}
