# EvalFlips

**Your pass rate went from 82% to 85%. Which seven cases just broke?**

Compare two sets of graded AI outputs, find regressions by case ID and see how much your traffic mix would need to change to erase a gain. Everything runs locally. No account, API key or package installation required.

## Run the example

Use Node.js 20 or later.

```sh
git clone https://github.com/navdeepkaiml-hub/evalflips.git
cd evalflips
node cli.js examples/baseline.csv examples/candidate.jsonl --shift 10
```

The synthetic example has 100 support tickets. Ten fixes hide seven new failures. Orders improved by 15 percentage points, while Refunds fell by 20. If 10% of all requests move from Orders to Refunds with fixed within-group rates, the overall gain of 3 points becomes a loss of half a point.

## Bring your own results

Use CSV, JSONL or a JSON array. Each file needs a unique id and a pass/fail judgment for every case. Add a group for traffic analysis. Inputs and outputs are optional.

```csv
id,passed,group,input,output
Q1,true,Refunds,Where is my refund?,Refunds
Q2,0,Orders,Can I cancel?,Shipping
```

Use the same test cases and grader in both runs. Conflicting prompts and group assignments fail validation. Use `--allow-unmatched` only if excluding unmatched ids is appropriate.

```sh
node cli.js --help
node cli.js examples/baseline.csv examples/candidate.jsonl --format md
node cli.js examples/baseline.csv examples/candidate.jsonl --max-regressions 0
node --test tests/*.test.js
```

The third command deliberately returns exit code 1. By default the CLI prints aggregates. To inspect ids, use `--format json --details` locally.

## License

[MIT](LICENSE)
