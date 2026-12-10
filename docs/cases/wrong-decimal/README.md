# A tenfold rate error that passed a 98% whole-image check

[Compare the two renders](https://patshin.github.io/pixel-perfect-ui-clone/visual-regression/) · [中文对照](https://patshin.github.io/pixel-perfect-ui-clone/zh/visual-regression/) · [Raw measurements](result.json)

An original synthetic Chinese dashboard shows a loan delinquency rate of **1.44%**. We deliberately multiplied the display value by ten. The faulty page showed **14.40%**. This is the same defect exercised by the [browser suite](../../../skills/pixel-perfect-ui-clone/scripts/browser-upgrade-test.mjs).

| Evidence | Actual | Expected |
| --- | --- | --- |
| Full viewport, 840 × 640, DPR 1 | 99.2660% matching pixels | ≥98% |
| KPI summary region | 99.1197% | ≥99% |
| Table region | 97.2991% | ≥99% |
| KPI text and independent business assertion | 14.40% | 1.44% |
| Final verdict | Rejected | All applicable checks pass |

3,946 out of 537,600 pixels changed under Pixelmatch threshold 0.1 with antialiasing included. The average and even the KPI region passed. The table region and the exact-value assertions caught the error. The live comparison renders the fixture in your browser. The stored numbers come from Chromium 158 on Linux.

From the repository root:

```bash
node skills/pixel-perfect-ui-clone/scripts/pph.mjs setup
node skills/pixel-perfect-ui-clone/scripts/pph.mjs test-upgrade --out ./pixel-verification
```

Find `wrong-percentage-rejected` in the suite output for the reference, actual, diff and HTML report. [Business check](../../../skills/pixel-perfect-ui-clone/assets/self-test/upgrade-checks.mjs) · [Reference HTML](reference.html) · [Faulty HTML](faulty.html)

[Public reference screenshot](../../media/examples/dashboard-reference.png) · [Public faulty screenshot](../../media/examples/dashboard-faulty.png) · [Capture runtime and image checksums](../../media/examples/capture.json)

The PNGs are a fresh render of the fixture. The measured 99.27% belongs to the recorded Chromium 158 test above.
