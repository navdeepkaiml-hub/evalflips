# Catch a RAG retrieval regression with Hit@3

Suppose your retrieval-augmented generation (RAG) system gives the first three search results to the answer model. A query passes if at least one of those results is a known relevant document. **Hit@3** is the share of queries that pass. This tests retrieval alone. It cannot tell you whether the generated answer is correct.

## Run the comparison

From the [repository root](../../README.md#run-locally), use Node.js 20 or later and a POSIX shell. The six synthetic queries in [rankings.json](rankings.json) require no model or network access.

```sh
runs=$(mktemp -d) &&
node examples/rag/grade.js examples/rag/rankings.json baseline > "$runs/baseline.jsonl" &&
node examples/rag/grade.js examples/rag/rankings.json candidate > "$runs/candidate.jsonl" &&
node cli.js "$runs/baseline.jsonl" "$runs/candidate.jsonl"
```

Hit@3 rises from **50.00% to 66.67%**. Two queries improve, one regresses, two stay successful and one still fails. Run this in the same shell to inspect the IDs locally.

```sh
node cli.js "$runs/baseline.jsonl" "$runs/candidate.jsonl" --format json --details
```

| Query | First relevant rank before | After | Outcome |
| --- | ---: | ---: | --- |
| q-returns | 3 | 4 | Regressed |
| q-tracking | Missing | 2 | Fixed |
| q-cancel | 4 | 3 | Fixed |

For `q-returns`, the new retriever puts `exchanges` ahead of `returns-policy`. The policy is still in the index, but it falls outside the three documents the answer model receives. Investigate the ranking before changing the prompt.

### Try a CI gate

If every previously successful query must keep passing, run the following command. It deliberately **exits 1** on this example because of `q-returns`. In CI, keep the aggregate output and omit `--details` to avoid logging query IDs and group names.

```sh
node cli.js "$runs/baseline.jsonl" "$runs/candidate.jsonl" --max-regressions 0
```

## Adapt it to your retriever

1. Export one row per stable query ID, joining the two runs by ID. Start with the full evaluation set so a query missing from both runs cannot disappear unnoticed.
2. Supply a nonempty `relevant` array of accepted document IDs for each query. Freeze these labels and the corpus across runs. Use exact string IDs and an optional `group` such as topic or language.
3. Store `baseline` and `candidate` as ranked document ID arrays, best first. An empty array means the search returned no results. A missing array is an export error. Decide how to handle timeouts before comparing.
4. Replace the fixture path in both grading commands. If your model takes a different number of results, adjust the cutoff in a local copy of [grade.js](grade.js) for both runs and label the metric accordingly.

The generated JSONL includes query IDs, group labels when supplied and pass/fail grades. Keep these temporary files private and remove them after inspection. For a visual comparison, open `docs/index.html` locally and select **Compare files**. Use `echo "$runs"` to locate both files.
