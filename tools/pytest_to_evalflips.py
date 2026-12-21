#!/usr/bin/env python3
"""Convert a pytest-json-report JSON file into EvalFlips JSONL (stdlib only).

Usage:
    python3 tools/pytest_to_evalflips.py report.json out.jsonl
    python3 tools/pytest_to_evalflips.py report.json -   # stdout
"""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any


def convert_report(report: dict[str, Any]) -> list[dict[str, Any]]:
    tests = report.get("tests")
    if not isinstance(tests, list):
        raise ValueError("Expected a 'tests' array in pytest-json-report JSON.")

    seen_ids: set[str] = set()
    records: list[dict[str, Any]] = []

    for entry in tests:
        if not isinstance(entry, dict):
            raise ValueError("Each entry in 'tests' must be an object.")
        nodeid = entry.get("nodeid")
        if not isinstance(nodeid, str) or not nodeid.strip():
            raise ValueError("Expected a non-empty string 'nodeid'.")
        nodeid = nodeid.strip()
        if nodeid in seen_ids:
            raise ValueError(f"Duplicate test id found: {nodeid}")
        seen_ids.add(nodeid)

        outcome = str(entry.get("outcome", "")).lower()
        # Skipped tests are not graded outcomes; omit them so they don't skew pass/fail rates.
        if outcome == "skipped":
            continue

        # Treat passed and xfailed as passing; failed, error (including setup errors),
        # and xpassed (unexpected pass) as failing.
        if outcome in ("passed", "xfailed"):
            passed = True
        elif outcome in ("failed", "error", "xpassed"):
            passed = False
        else:
            raise ValueError(f"Unsupported pytest outcome '{outcome}' for {nodeid}")

        group = nodeid.split("::", 1)[0]
        records.append({"id": nodeid, "passed": passed, "group": group})

    return records


def main(argv: list[str]) -> int:
    if len(argv) != 3:
        sys.stderr.write("Usage: python3 tools/pytest_to_evalflips.py <input.json> <output.jsonl|->\n")
        return 2

    in_path = Path(argv[1])
    out_arg = argv[2]
    report = json.loads(in_path.read_text(encoding="utf-8"))
    records = convert_report(report)
    payload = "\n".join(json.dumps(r, ensure_ascii=False) for r in records) + ("\n" if records else "")

    if out_arg == "-":
        sys.stdout.write(payload)
    else:
        out_path = Path(out_arg)
        if out_path.exists() and out_path.samefile(in_path):
            sys.stderr.write("Input and output must be different files.\n")
            return 2
        out_path.write_text(payload, encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
