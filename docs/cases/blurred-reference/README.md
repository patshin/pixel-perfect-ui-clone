# Rebuilding an editable UI from a blurred reference

[Observed image](observation.png) · [Editable reconstruction](https://patshin.github.io/pixel-perfect-ui-clone/cases/blurred-reference/after.html) · [Withheld clean reference](reference.png) · [Page results](page-results.json) · [Geometry and readback results](diagnostics.json)

Two independent agent sessions received the same original 600 × 220 logistics screenshot after a 2× BOX reduction and Gaussian blur of radius one. Both received the same four possible field renderings, field bounds and calibrated range, plus the same browser environment and time allowance. The first used the previous public skill (9edac6a). The second used the new region inspection workflow. Neither session received the clean source, the clean page screenshot or the other session's implementation. Both delivered static HTML with selectable text. Each had one final browser review.

## Clean-page holdout

The evaluator renders each saved implementation at 600 × 220 CSS pixels, DPR 2, and compares it with the original 1200 × 440 PNG captured **before** the agent tasks. The recorded run used Linux Chromium 158.0.8127.0. Font substitution or a different browser can change the result.

| Metric | Previous workflow | Revised workflow |
| --- | ---: | ---: |
| Exact visible strings | 5/5 | 5/5 |
| Identical RGBA pixels | 97.9066% | 100% |
| Pixels exceeding the fixed Pixelmatch tolerance | 5,717 | 0 |
| Mean absolute error per RGBA channel (0–255) | 1.10854 | 0 |

This is one small static, system-font page and one build per workflow. Both agents independently recovered the correct field value. No causal effect size for the full skill follows from one pair of runs. The comparison uses a separate clean holdout; a real blurry input generally has no such image. Its original pixel gates and uncertainty report still apply. Matching this fixture does not establish the true font name or the unique CSS that created it.

## Localize a blurred boundary

The reproducible synthetic set covers both axes, eight fractional phases and three color pairs. The existing tool's highest integer projection peak and the new estimator saw the same focused crop. Statistics below use the cases resolved by both methods. Rejections stay in the denominator for coverage.

| Degradation | Resolved | Old mean absolute position error | New mean absolute position error |
| --- | ---: | ---: | ---: |
| Clean rasterization | 48/48 | 0.25000 px | 0.00094 px |
| Gaussian blur | 48/48 | 0.25000 px | 0.00387 px |
| Gaussian blur and JPEG quality 72 | 44/48 | 0.39489 px | 0.03490 px |

These are isolated straight boundaries with known geometry. A flat patch, an isolated stripe, a two-step shelf and a slanted edge all returned unresolved. Photographed, textured or asymmetric transitions need separate validation.

## Read a critical field without inventing a character

In the Chromium readback suite, two blur settings each preserved enough evidence for the correct reading of a negative rate, a basis-point unit and a Chinese period label. At 10 × 3 observed pixels all three groups were ambiguous. Removing the true string from each mildly blurred group produced three unresolved results under the stated bound. A run without a calibrated bound only ranks the hypotheses.

Try the archived field challenge from the repository root. Each of the four candidate images has the same geometry, font and background. The score uses every observed pixel and the predeclared tolerance.

```bash
node skills/pixel-perfect-ui-clone/scripts/pph.mjs inspect-region \
  --input docs/cases/blurred-reference/observation.png --region 252,93,96,32 \
  --candidates docs/cases/blurred-reference/readings/readings.json --out .pph/blur-review
```

## Reproduce the measurements

After runtime setup, use the Python interpreter reported by `pph.mjs doctor` for the Python command. The browser and Python tools use local files.

```bash
node skills/pixel-perfect-ui-clone/scripts/pph.mjs setup
node scripts/render-blur-fixtures.mjs .pph/blur-crops
python3 scripts/test-blurred-reference.py .pph/blur-crops
node docs/cases/blurred-reference/score.mjs
```

[Earlier HTML](before.html) · [Revised HTML](after.html) · [Original HTML](reference.html) · [Inspection workflow](../../../skills/pixel-perfect-ui-clone/references/blurred-regions.md)
