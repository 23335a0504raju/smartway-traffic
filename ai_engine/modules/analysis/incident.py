"""Remembering what was found across a whole video (the detector judges one
frame at a time)."""

PRIORITY = {"FIRE": 4, "ROLLOVER": 3, "DAMAGED": 2, "COLLISION": 1}

class Incident:
    """The most serious accident seen so far. A later calm frame never clears it."""

    def __init__(self):
        self.accident_type = None
        self.severity = None
        self.emergency = False

    def update(self, result):
        self.emergency = self.emergency or bool(result.get("emergency"))
        if not result.get("accident"):
            return
        found = result.get("accident_type")
        if PRIORITY.get(found, 0) > PRIORITY.get(self.accident_type, 0):
            self.accident_type = found
            self.severity = result.get("severity")

    def fields(self):
        return {"emergency": self.emergency, "accident_type": self.accident_type, "severity": self.severity}

    def counts(self, totals):
        """Vehicle totals, with the ACCIDENT flag set from the whole video."""
        counts = {k: v for k, v in totals.items() if k != "ACCIDENT"}
        if self.accident_type:
            counts["ACCIDENT"] = 1
        return counts
