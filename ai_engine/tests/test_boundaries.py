"""A module is used only through its __init__, and core knows no module."""
import pathlib
import re
import unittest

ROOT = pathlib.Path(__file__).resolve().parent.parent


class Boundaries(unittest.TestCase):
    def test_modules_keep_to_their_boundaries(self):
        broken = []
        for folder in ("core", "modules"):
            for path in (ROOT / folder).rglob("*.py"):
                own = path.relative_to(ROOT).parts
                for name, inner in re.findall(r"^\s*(?:from|import)\s+modules\.(\w+)(\.\w+)?", path.read_text("utf-8"), re.M):
                    if own[0] == "core" or (inner and own[1] != name):
                        broken.append(f"{path.name} imports modules.{name}{inner}")
        self.assertEqual(broken, [])
