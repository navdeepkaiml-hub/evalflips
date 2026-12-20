# Reading a comparison

EvalFlips takes existing pass/fail judgments. Use a stable grader, one independent case per ID, and equivalent test conditions. It cannot detect inconsistent labels, silent changes to a rubric or a lucky model run. Use repeated runs to check suspected regressions in stochastic systems.

## What counts as a flip?

| Baseline | Candidate | Outcome | Support demo | Digits |
| --- | --- | --- | ---: | ---: |
| Pass | Pass | Kept passing | 75 | 531 |
| Pass | Fail | Regressed | 7 | 2 |
| Fail | Pass | Fixed | 10 | 3 |
| Fail | Fail | Still failing | 8 | 4 |

With N paired examples, F fixes and R regressions, the pass-rate change is (F − R) / N. Multiply by 100 for percentage points. Negative flip rate is R / N. Outputs can change without the pass/fail state changing.

The two-sided exact McNemar p-value doubles the lower binomial tail at min(F,R), capped at 1, with F+R trials and probability 0.5. It tests equal marginal pass rates under independence across pairs. No flips returns 1 by convention. A large p-value leaves uncertainty. For small sample sizes this test may miss meaningful differences. Very small numeric probabilities may round to zero. Do not count repeated generations of the same case as independent samples.

## How much traffic would erase the gain?

Let each group's observed share be w and its candidate-minus-baseline pass-rate difference be d. A proposed traffic mix q is a vector of nonnegative shares summing to 1. Minimize the weighted mean of d under q, allowing total variation distance at most the slider budget. We use TV(q,w) = ½ Σ |qᵢ − wᵢ|.

Moving a unit of share from i to j decreases the overall gain by dᵢ − dⱼ. The best destination is a group with minimum d. It can accept all mass outside itself. Among donors, using a lower-difference group before a higher one can only reduce the loss, so use donors in descending order of d until the budget runs out or all remaining groups tie. This also gives a piecewise linear curve. The first point where the curve reaches zero is the break-even shift. Tied groups may yield several equally bad mixes.

In the synthetic support demo, Orders improved 15 points and Refunds fell 20. Moving one percentage point of total traffic between them costs 0.35 points overall. A 3-point gain vanishes after 3/35 of total traffic moves (about 8.57%). With a 10% budget, Orders goes from 40% to 30%, Refunds from 20% to 30%, and the gap becomes −0.5 points.

This calculation keeps within-group pass rates fixed. It explores observed groups only. It cannot predict actual traffic or new failure modes. Small groups can dominate the worst case. Inspect their examples before making a decision. The CLI reports breakEven as null when all groups improved, and zero for a tie or decline. Groups without labels form a separate unnamed group. With a single group, no traffic can move.

## Reproduce the handwritten-digit comparison

[Try the real cases](https://navdeepkaiml-hub.github.io/evalflips/#digits). Expand D-1573 and D-1660 to see two handwritten numerals the new classifier got wrong.

The example uses the 1,797 images in [scikit-learn load_digits](https://scikit-learn.org/stable/modules/generated/sklearn.datasets.load_digits.html). This is a copy of the original UCI test split. We make our own reproducible, stratified 70/30 split within it (seed 42), train 5-nearest neighbors and a default RBF SVC on raw pixel values, and score the same 540 held-out images. This demonstrates model comparison, not performance on the official benchmark split.

| Run | Correct | Pass rate |
| --- | ---: | ---: |
| 5-NN | 533 / 540 | 98.70% |
| SVC | 534 / 540 | 98.89% |

The SVC fixed three cases and lost two. With just five flips, exact McNemar p = 1. We cannot conclude the SVC is better. One other image changed from one wrong label to another, which a binary comparison correctly leaves in the still-failing set.

Run these commands in an isolated Python 3.12 environment from the repository root. Python is needed only to retrain the example models.

```sh
python -m pip install numpy==2.3.5 scikit-learn==1.8.0
python tools/digits.py
node --test tests/engine.test.js
```

Data credit: E. Alpaydin and C. Kaynak (1998). [Optical Recognition of Handwritten Digits](https://doi.org/10.24432/C50P49), UCI Machine Learning Repository. [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The demo selects 540 images, re-encodes their 8×8 values and adds model predictions. Dataset terms remain separate from the MIT code license.

## References

- [Regression Bugs Are In Your Model!](https://aclanthology.org/2021.acl-long.515/) motivates measuring negative flips alongside overall accuracy.
- [When LLMs get significantly worse](https://arxiv.org/abs/2602.10144) discusses noise in model evaluations.
- [Statsmodels McNemar reference](https://www.statsmodels.org/stable/generated/statsmodels.stats.contingency_tables.mcnemar.html) describes exact testing with the binomial distribution.
- [Extremum Problems with Total Variation Distance](https://www.site.uottawa.ca/~sloyka/papers/2013/Charalambous.Tzortzis.Loyka.Charalambous.CDC-13.pdf) covers worst-case expectations under distribution shifts. The finite-group derivation above specifies the distance convention used here.
