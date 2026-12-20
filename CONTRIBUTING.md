# Contributing to EvalFlips

A small, reproducible test case is particularly useful. Use synthetic examples. Keep customer prompts, evaluation files, API keys and confidential results off public issues.

1. Fork the repository and create a branch.
2. Open `docs/index.html` directly to try the browser app. The CLI and browser both load `docs/engine.js`.
3. Run `node --test tests/*.test.js` on Node 20 or later. Changes to the synthetic demo should include regenerated files from `node tools/examples.js`.
4. For UI work, try a narrow viewport and keyboard navigation. Optional automated tests need Google Chrome, `npm install --no-save --no-package-lock --ignore-scripts playwright-core@1.56.1`, then `mkdir -p out && node tests/browser.cjs`.
5. In your pull request, explain the user problem, include a small test and show the before/after behavior.

Keep the core dependency-free. Preserve the no-upload behavior and aggregate-only default reports. Add a regression test whenever a change touches pairing, data validation, privacy, traffic math or CLI exit codes.

For sensitive bugs, avoid posting any secrets or exploit details in public. Use GitHub private vulnerability reporting when available.
