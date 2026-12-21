<p align="center">
  <a href="https://navdeepkaiml-hub.github.io/evalflips/"><img src="assets/evalflips.png" width="84" height="84" alt=""></a>
</p>

<h1 align="center">EvalFlips</h1>

<p align="center"><strong>Your pass rate went up. Which cases started failing?</strong></p>

<p align="center">
  <a href="https://navdeepkaiml-hub.github.io/evalflips/"><strong>Open the dashboard ↗</strong></a> ·
  <a href="#run-locally">Run locally</a> ·
  <a href="#bring-your-own-results">File format</a> ·
  <a href="#use-in-github-actions">GitHub Actions</a> ·
  <a href="METHOD.md">Method</a>
</p>

<p align="center">
  <a href="https://github.com/navdeepkaiml-hub/evalflips/actions/workflows/test.yml"><img src="https://github.com/navdeepkaiml-hub/evalflips/actions/workflows/test.yml/badge.svg" alt="Tests"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-5547dc" alt="MIT license"></a>
</p>

EvalFlips matches two **already graded** runs by case ID. It shows which cases broke, which recovered, and whether a different mix of requests could erase an improvement. Use it for LLM evaluations, RAG retrieval, classifiers or test suites. No account, model calls or package installation required.

[![100 synthetic tickets, one square per ticket. The pass rate rose from 82% to 85%. Ten cases were fixed, seven regressed, 75 kept passing and eight kept failing.](assets/flip-map.svg)](https://navdeepkaiml-hub.github.io/evalflips/)

## Try the dashboard

[Open the support demo](https://navdeepkaiml-hub.github.io/evalflips/). It starts with 100 synthetic tickets and two versions of a routing model.

1. Select **Regressed** and open **REF-001**. A customer asks about a refund. The old model chose Refunds. The new one sends them to Orders.
2. Filter by **Refunds**. Five of the seven new errors come from this group. Start your investigation here.
3. Select **Compare files** to load your own runs, or **Export** to copy a Markdown summary or save JSON or PNG.

<details>
<summary>Preview the dashboard and case explorer</summary>

[![The dashboard shows pass and fail transitions, traffic controls and a searchable list of regressions.](assets/dashboard.png)](https://navdeepkaiml-hub.github.io/evalflips/)

</details>

### Would the gain survive a change in traffic?

Move **Traffic shifted** from 0% to 10%. The new model does better on Orders and worse on Refunds. If 10% of all requests move from Orders to Refunds, a **3 percentage point lead becomes a 0.5 point loss**.

<picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="assets/traffic.png">
  <img src="assets/traffic.gif" width="980" alt="As traffic moves from Orders to Refunds, the lead falls from 3 percentage points to zero at about 8.57% shifted, then to minus 0.5 points at 10%.">
</picture>

The slider finds the worst mix within the selected limit while keeping each group's pass rates fixed. In this example, **8.57%** is enough to erase the gain. Use this scenario to decide which groups to retest. Actual traffic may change differently.

## Run locally

**Browser** · [Download the ZIP](https://github.com/navdeepkaiml-hub/evalflips/archive/refs/heads/main.zip), extract it and open `docs/index.html`. Keep the folder together. No server is required.

**Command line** · With Git and Node.js 20 or later, run the same demo from a terminal.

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

The **negative flip rate** is the share of all matched cases that went from pass to fail. The **McNemar test** compares the number of fixes with the number of regressions. A large p-value does not prove the runs are equivalent. Repeat noisy evaluations before deciding to ship. [Read the assumptions and formulas](METHOD.md).

## Bring your own results

Grade the same cases with the same rubric twice. Put the older run in **Baseline** and the new run in **Candidate**. Paste these two examples into **Compare files** and select **Run comparison**.

**Baseline** · CSV

```csv
id,passed,group,output
r1,true,Refunds,Refunds
o1,false,Orders,Shipping
```

**Candidate** · JSONL, one object per line

```jsonl
{"id":"o1","passed":true,"output":"Orders"}
{"id":"r1","passed":false,"output":"Orders"}
```

Both runs score **50%**. EvalFlips pairs the rows by ID even though their order changed. It flags `r1` as a regression and `o1` as a fix.

| Field | What to supply |
| --- | --- |
| `id` | **Required.** A unique string or safe integer, shared across runs. Spaces at the ends are trimmed. Numeric `1` matches `"1"`, while `"001"` stays distinct. |
| `passed` | **Required.** Use `true` / `false`, `1` / `0` or `pass` / `fail`. Letter case is ignored. |
| `group` | Optional label such as topic or language. Supply it on either side. Use at least two groups for the traffic test. |
| `input` | Optional prompt or test input. If supplied on both sides, the text must match exactly. |
| `output` | Optional response for inspection. EvalFlips reads the grade from `passed`. |

<details>
<summary>File limits and pairing errors</summary>

- Mix CSV, JSONL or JSON arrays. Use UTF-8 with up to 10 MiB and 50,000 rows per file, and up to 500 paired groups. CSV supports quoted fields and embedded newlines.
- Use lowercase JSON keys. Extra fields are ignored. Avoid duplicate keys within an object because the JSON parser keeps the last value.
- Duplicate IDs, conflicting group labels or inputs, and different ID sets stop the comparison by default. Missing groups share an unnamed bucket.
- If you intentionally want only the overlap, select **Compare matching IDs only** or use `--allow-unmatched`. Review the excluded counts. Dropping timeouts can make a run look better than it was. The files must share at least one ID.

</details>

## Explore other examples

| Start here | What to look for |
| --- | --- |
| [pytest JSON reports](tools/README.md) | Convert two reports with the Python standard library. Find the coupon test that broke even though the order changed. |
| [RAG retrieval with Hit@3](examples/rag/README.md) | The retriever finds more relevant documents overall, but the returns policy slips from third to fourth place. |
| [Handwritten digits](https://navdeepkaiml-hub.github.io/evalflips/#digits) | Inspect `D-1573` to see a zero classified as a four. Across 540 images, the new classifier fixes three mistakes and introduces two. |
| [Six-digit challenge](https://navdeepkaiml-hub.github.io/evalflips/challenge.html) | Guess the labels on six images where the classifiers disagree, then check their predictions. |

## Use in GitHub Actions

To block any new regression, try this command first. It deliberately exits with code **1** on the sample because seven cases regressed.

```sh
node cli.js examples/baseline.csv examples/candidate.jsonl --max-regressions 0 --format md
```

Add these steps to a Linux job after it creates both graded files. The action writes an aggregate report to the job summary. This example allows two regressions and requires a positive gain even if up to 5% of traffic moves.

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

For reporting only, omit `max-regressions` and `require-gain`. Keep the baseline and grader independent of untrusted submissions. Pin the action to a reviewed commit SHA for a reproducible workflow. [See the tested workflow](.github/workflows/test.yml).

## CLI options

| Option | Effect |
| --- | --- |
| `--format text`, `--format md`, `--format json` | Print plain text (default), Markdown or JSON. JSON rates, shares and changes are fractions. |
| `--format json --details` | Include case IDs, outcomes, groups, excluded IDs and traffic weights. Inputs and outputs stay out of the report. |
| `--shift 10` | Allow up to 10% of requests to move. Accepts 0 to 100. Defaults to 10. |
| `--max-regressions 0` | Fail if any previously passing case fails. Set a higher whole number to allow a budget. |
| `--require-gain` | Require a strictly positive worst-case change. Add `--shift 0` to check only the observed gain. |
| `--allow-unmatched` | Compare matching IDs only and report how many were excluded on each side. |

**Exit codes** · `0` means success, `1` means a policy failed and `2` means invalid input or arguments.

## Privacy and contributions

The dashboard processes files in your browser without analytics, external scripts or persistent browser storage. The host receives ordinary page requests. For sensitive data, inspect the source and use the offline copy. Default exports omit filenames, IDs, group names, inputs and outputs. Check totals before sharing and keep detailed JSON out of public logs.

The browser and CLI share [one comparison engine](docs/engine.js). Run the core tests from the repository root. The second command checks the optional pytest adapter using Python 3.

```sh
node --test tests/*.test.js
python3 -m unittest discover -s tools -p 'test_*.py' -v
```

[Contribute a change](CONTRIBUTING.md) or [report an issue](https://github.com/navdeepkaiml-hub/evalflips/issues/new) with a small synthetic example and the result you expected.

[MIT license](LICENSE) for the code. Handwritten digits adapted from [Alpaydin and Kaynak, UCI 1998](https://doi.org/10.24432/C50P49), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). [Reproduce the experiment](METHOD.md#reproduce-the-handwritten-digit-comparison).
