import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import pytest_to_evalflips as mod


class PytestToEvalflipsTests(unittest.TestCase):
    def test_rejects_malformed_and_duplicate_nodeids(self) -> None:
        for bad_id in (None, "", "   ", ["tests/a.py::t"], 123):
            with self.subTest(bad_id=bad_id):
                with self.assertRaises(ValueError):
                    mod.convert_report({"tests": [{"nodeid": bad_id, "outcome": "passed"}]})

        with self.assertRaises(ValueError):
            mod.convert_report(
                {
                    "tests": [
                        {"nodeid": "tests/a.py::t", "outcome": "passed"},
                        {"nodeid": "tests/a.py::t", "outcome": "failed"},
                    ]
                }
            )

    def test_preserves_input_on_path_collision(self) -> None:
        original = json.dumps(
            {"tests": [{"nodeid": "tests/a.py::t", "outcome": "passed"}]}
        )
        with tempfile.TemporaryDirectory() as tmp:
            src = Path(tmp) / "report.json"
            src.write_text(original, encoding="utf-8")
            link = Path(tmp) / "alias.json"
            link.symlink_to(src)

            self.assertEqual(mod.main(["pytest_to_evalflips.py", str(src), str(src)]), 2)
            self.assertEqual(src.read_text(encoding="utf-8"), original)

            self.assertEqual(mod.main(["pytest_to_evalflips.py", str(src), str(link)]), 2)
            self.assertEqual(src.read_text(encoding="utf-8"), original)


if __name__ == "__main__":
    unittest.main()
