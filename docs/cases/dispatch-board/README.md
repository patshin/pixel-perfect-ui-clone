# From one screenshot to an editable dispatch board

[Try the working board](https://patshin.github.io/pixel-perfect-ui-clone/cases/dispatch-board/) · [Implementation](index.html) · [Reference implementation disclosed after evaluation](reference.html) · [Measured results](result.json)

The implementing agent received a 640 × 384 PNG and a requirement for two working filters. It could inspect its own renders and the supplied PNG. The original HTML, filtered-state reference and scoring regions were withheld until its implementation was frozen. The evaluator then rendered both states and checked data and layout. No picture of the source is embedded in the editable HTML.

| Scene | Actual result on Chromium 158 |
| --- | --- |
| Default, 640 × 384 | 0 of 245,760 pixels differed. Three visible shipments. |
| Filtered, same viewport, withheld reference | 0 of 245,760 pixels differed. NL–2041 and NL–2052 remain, with 128 and 84 units. |
| Narrow viewport, 360 CSS px | No horizontal overflow. Keyboard reset restored three rows and filtering reduced them to two. No mobile reference was supplied. |

This is one small original system-font example. The scores apply to these states and runtime. From a repository checkout, run the normal setup then reproduce both captures and region comparisons:

```bash
node skills/pixel-perfect-ui-clone/scripts/pph.mjs setup
node docs/cases/dispatch-board/verify.mjs
```

The evaluator prints the new output directory so the reference, actual PNGs, diffs and measurements can be inspected.

## Inspect the captures

[Reference](../../media/examples/dispatch-reference.png) · [Reconstruction](../../media/examples/dispatch-actual.png) · [Filtered reference](../../media/examples/dispatch-reference-filtered.png) · [Filtered reconstruction](../../media/examples/dispatch-actual-filtered.png) · [Capture runtime and checksums](../../media/examples/capture.json)

These public PNGs are fresh renders of the two published implementations. The held-out evaluation was run separately in the recorded environment.
