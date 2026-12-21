# pytest-json-report adapter

`pytest_to_evalflips.py` converts a JSON report from `pytest-json-report` into
EvalFlips JSONL using only the Python standard library. It does not export
captured stdout, logs, or tracebacks.

## Outcome mapping

- `passed`, `xfailed` -> `"passed": true`
- `failed`, `error` (including setup/teardown errors), `xpassed` (unexpected pass) -> `"passed": false`
- `skipped` -> omitted from output (not graded)
- Duplicate `nodeid` values raise a `ValueError` and exit non-zero.

Each record uses `nodeid` as `id` and the test file path (before `::`) as `group`.

## Example run

```sh
python3 tools/pytest_to_evalflips.py tools/fixtures/pytest-baseline.json /tmp/baseline.jsonl
python3 tools/pytest_to_evalflips.py tools/fixtures/pytest-candidate.json /tmp/candidate.jsonl
node cli.js /tmp/baseline.jsonl /tmp/candidate.jsonl --shift 0
```

## Run tests

```sh
python3 -m unittest discover -s tools -p 'test_*.py' -v
```
