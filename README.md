# EvalFlips

[![Tests](https://github.com/navdeepkaiml-hub/evalflips/actions/workflows/test.yml/badge.svg)](https://github.com/navdeepkaiml-hub/evalflips/actions/workflows/test.yml)
[**Try the live demo**](https://navdeepkaiml-hub.github.io/evalflips/) · [Inspect real predictions](https://navdeepkaiml-hub.github.io/evalflips/#digits) · [CLI](#run-locally) · [GitHub Action](#use-in-github-actions) · [Method](METHOD.md)

**Your pass rate went from 82% to 85%. Which seven cases just broke?**

EvalFlips compares two sets of graded AI outputs. It shows which cases went from pass to fail, which ones recovered, and how much your traffic mix would need to change to erase a gain. Run it in a browser or in CI with no model calls, accounts or runtime dependencies.

[![EvalFlips traffic stress test with an 82% to 85% pass rate, ten fixes and seven regressions on synthetic data](docs/preview.png)](https://navdeepkaiml-hub.github.io/evalflips/)

## Try it in a minute

1. [Open the support demo](https://navdeepkaiml-hub.github.io/evalflips/). It contains 100 synthetic tickets. Choose **Regressed** and expand REF-001. The new classifier sends a refund question to Orders.
2. Move **Traffic shifted** to 0%. The candidate leads by three percentage points. At 10%, the worst-case gap is **−0.5 points**. Orders improved, but Refunds got worse. A shift of about 8.57% from Orders to Refunds erases the gain.
3. Choose **Try real data**. On 540 held-out handwritten digits, a support vector classifier fixed three mistakes and introduced two. Open D-1573 to see a zero it classified as a four. [Reproduce the experiment](METHOD.md#reproduce-the-handwritten-digit-comparison).
4. Choose **Compare files** to use your own results. The example data is replaced in memory. Export an aggregate Markdown summary, JSON or PNG for your pull request.

**Try the six-digit challenge.** [Can you read the six handwritten digits where the classifiers disagreed?](https://navdeepkaiml-hub.github.io/evalflips/challenge.html) Guess first, then see the predictions and the ground truth.

<details>
<summary>See the dashboard and case explorer</summary>

![EvalFlips dashboard with interactive traffic weights and a table of seven regressions](assets/dashboard.png)

</details>

## Run locally

[Download the source ZIP](https://github.com/navdeepkaiml-hub/evalflips/archive/refs/heads/main.zip), extract it and open **docs/index.html** in a modern browser. Keep the files together. No web server is required. The browser app is tested in Chrome. The CLI runs on Node.js 20 or later.

```sh
git clone https://github.com/navdeepkaiml-hub/evalflips.git
cd evalflips
node cli.js examples/baseline.csv examples/candidate.jsonl --shift 10
```

```text
EvalFlips   100 matched cases   4 groups
Pass rate   82.00% to 85.00% (+3.00 pp)
Outcomes    7 regressed, 10 fixed, 75 kept passing, 8 kept failing
Paired      Negative flip rate 7.00%   Exact McNemar p 0.6291
Excluded    0 baseline only, 0 candidate only
Traffic     Worst change -0.50 pp at up to 10.00% reassigned (fixed group rates)
            About 8.57% reassigned can erase the gain.
```

### Compare RAG retrieval runs

[Run the Hit@3 example](examples/rag/README.md) to turn two ranked lists of documents per query into paired grades. The new retriever improves from 3 to 4 hits across six queries, yet loses the returns policy from the top three. See which query regressed and try a CI rule that catches it. The example runs offline with synthetic data.

## Bring your own results

Use CSV, JSONL (one object per line) or a JSON array. Formats can differ between runs. Examples are [baseline.csv](examples/baseline.csv) and [candidate.jsonl](examples/candidate.jsonl). The two files below also work as a minimal pair.

**baseline.csv**

```csv
id,passed,group,input,output
r1,true,Refunds,Where is my refund?,Refunds
o1,0,Orders,Can I cancel?,Shipping
```

**candidate.jsonl**

```jsonl
{"id":"o1","passed":true,"output":"Orders"}
{"id":"r1","passed":false,"output":"Orders"}
```

Both runs score 50%. The regression and fix appear separately even though the average stays flat.

| Field | Format and behavior |
| --- | --- |
| `id` | Required. Unique string or safe integer. Surrounding spaces are trimmed. Numeric 1 matches string "1". String "001" is distinct. |
| `passed` | Required. Use true/false, 1/0 or pass/fail. Strings are case insensitive. |
| `group` | Optional text such as language or request type. Supply it on one or both sides. Missing groups form an unnamed bucket. |
| `input` | Optional test prompt or input text. If present on both sides, it must match exactly. |
| `output` | Optional response text for local inspection. Pass/fail status comes from the supplied grade. |

Use UTF-8 files up to 10 MiB and 50,000 rows each. At most 500 paired groups are supported. CSV supports double-quoted fields, escaped quotes and embedded newlines. JSON keys are lowercase. Additional fields are ignored. Do not repeat keys inside a JSON object. The underlying JSON parser keeps the last value.

### Pairing and interpretation

Order does not matter. Duplicate IDs, conflicting groups, conflicting inputs and unmatched IDs fail by default. The explicit intersection option excludes unpaired cases and reports both counts. Check for selection bias before using a subset. If a hard case vanished from a run because the model timed out, give it a failing grade instead of dropping it.

For LLM, RAG and agent evaluations, run the same grader and rubric on both model versions first. A changed output can still pass. A pass-to-fail change can reflect evaluation noise. The paired test assumes independent cases and a stable grading process. The traffic slider models a change in group proportions at fixed within-group pass rates. It is a sensitivity analysis, not a production forecast. [See formulas, assumptions and references](METHOD.md).

## CLI options

| Option | What it does |
| --- | --- |
| `--format text` | Print the default aggregate report. |
| `--format md` | Print a pull-request-ready Markdown summary. |
| `--format json` | Print machine-readable aggregates. Rates, shares and deltas are fractions. |
| `--details` | With JSON, include case IDs, groups, exclusion IDs and shifted weights. Omit prompt and output text. |
| `--shift 10` | Allow up to 10% of requests to move. Accepts 0–100. Defaults to 10. |
| `--max-regressions 0` | Fail on any pass-to-fail change. Set a higher integer for an explicit budget. |
| `--require-gain` | Require a strictly positive worst-case change. Use `--shift 0` to test the observed gain alone. |
| `--allow-unmatched` | Compare the intersection only. Disjoint sets still fail. |

Exit status **0** means the comparison completed and any configured policies passed. **1** means a policy failed. **2** means the arguments or inputs are invalid. The CLI is informational until a policy is set. For instance, this example deliberately exits 1 because the demo contains seven regressions.

```sh
node cli.js examples/baseline.csv examples/candidate.jsonl --max-regressions 0 --format md
```

## Use in GitHub Actions

Add the following steps to a Linux job after producing your two graded files. The composite action writes the aggregate report to the job summary, including the result when a policy fails. Omit the policy inputs to observe first. Adjust the thresholds to the cost of a regression and your evaluation noise.

```yaml
- uses: actions/setup-node@v4
  with:
    node-version: 24
- uses: navdeepkaiml-hub/evalflips@v0.1.0
  with:
    baseline: runs/baseline.jsonl
    candidate: runs/candidate.jsonl
    max-regressions: '2'
    shift: '5'
    require-gain: 'true'
```

For a pinned workflow, replace the release tag with the full reviewed commit SHA. The action uses Bash and Node, requires matching IDs and needs no API key. Keep the baseline and grader independent of untrusted submissions. See the [tested workflow](.github/workflows/test.yml) for both passing and failing examples.

## Privacy and development

The browser app reads files on your device. It uses no external scripts, analytics or persistent browser storage. The hosting provider still receives standard page requests. For sensitive work, inspect the source and use the local copy. Default exports omit filenames, IDs, group names, inputs and outputs. Aggregate counts can still be sensitive. Review the report before sharing. Keep detailed JSON out of public logs.

Run `node --test tests/*.test.js` for the core test suite. The browser and CLI share [one comparison engine](docs/engine.js). The optional browser tests and digit retraining script have separate development requirements.

[Contributions](CONTRIBUTING.md) are welcome. To report a problem, include a minimal **synthetic** pair of files and the expected comparison. If the tool helped you catch a regression, a star or a reproducible use case helps others find it.

[MIT license](LICENSE) for the code. Handwritten-digit data adapted from [Alpaydin and Kaynak, UCI 1998](https://doi.org/10.24432/C50P49), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
