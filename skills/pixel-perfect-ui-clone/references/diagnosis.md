# Diagnose, probe, and repair

Use diagnosis after a real capture and comparison. Treat every proposed cause as a hypothesis until a controlled trial and a subsequent source-code run support it. The diagnostic tools do not modify source code, references, masks, or thresholds.

## Read the evidence

Use `diagnoseRun({capture, compare, measurements, blueprint, provenance, history})` from `scripts/diagnose.mjs`. The session runner supplies these local artifacts. Results include:

- `shared-offset`: at least two measured anchors have nearly the same displacement, their sizes remain close, and their DOM records share a known ancestor. Inspect that ancestor before adding child offsets.
- `repeated-spacing-drift`: at least four ordered anchors have approximately equal reference spacing and an approximately linear accumulated error. Inspect shared row/column rhythm, padding, borders, and text metrics. A numerical pattern does not identify one unique CSS cause.
- `text-metrics`: an actual measured text element has a width discrepancy. Check content, container width, and local fonts. Actual platform fonts describe the candidate, not the font in the reference. Multiple used fonts can be legitimate.
- `box-mismatch` and `regional-residual`: measured symptoms remain, but available evidence cannot identify a shared cause. Open the real diff and gather a narrower observation before editing.
- `missing-anchor` and `content-mismatch`: resolve missing state/content/mapping before attempting cosmetic repairs.

Every hypothesis records selectors, component IDs, measured evidence, possible causes, source candidates, bounded trial proposals, and a next action. `proven:false` is intentional. Confidence describes the strength of diagnostic evidence, not a calibrated probability of a root cause.

Project selectors are linked to browser-generated selectors only through the measured unique element or a uniquely audited non-collection component. Collection membership, a single remaining visible row, matching coordinates, or a truncated measurement list cannot prove that two selectors identify the same element.

Browser `matchedCSSRules` provide candidate declarations, including inherited or overridden rules. Verify the winning declaration and its original source before editing. Missing source maps, browser protocol support, or font evidence must remain explicit limitations.

## Use reversible probes

Supply a small set of proposals to the probe command/API. A proposal has `id`, `selector`, CSS `property`, and CSS `value`. Prefer a one-pixel adjustment to one plausible shared rule. The browser probe helper enforces its visual-property allow-list and numeric bounds; unsupported or unmeasurable changes are rejected.

For a repeated table rhythm, a shared selector such as `#risk-table tbody > tr` can test a common rule. Require the trial to report how many elements it changed. A change to one representative element only supports a local conclusion.

Use this sequence:

1. Retain the sealed reference, full comparison, and baseline source digest.
2. Apply the temporary browser-only proposal and render the same state.
3. Compare the full image and all fixed regions, then inspect anchor, content, and layout results.
4. Restore every changed inline style; require the restored screenshot to match the baseline. Reject unstable trials.
5. If the observed change matches the prediction, edit the actual shared source rule. Remove all temporary trial styling.
6. Run the ordinary complete scene matrix, interactions, business checks, source verification, and final review.

Probe outputs are always diagnostic. A better pixel score during a trial is not accepted production code. Never probe concealment, masks, reference alignment, whole-page scale, screenshot replacements, or threshold changes. Preserve a trial that failed as evidence; do not keep its temporary CSS.

## Retain useful iteration history

Pass history as `{contractDigest, runs, attempts}`. Each comparable run includes its `contractDigest` and `overallMatchPercent`. Each attempt includes `hypothesisId`, `inputFingerprint`, `outcome` (`supported`, `rejected`, or `inconclusive`), and concrete notes.

An attempt is attached only when both hypothesis ID and exact diagnostic input fingerprint match. A rejected explanation from a different source/render state must not be silently treated as disproven for all later states.

Three recorded runs under the same explicit contract without overall improvement produce a reassessment warning. Inspect worst regions and functional results as well; overall stagnation does not prove an irreducible fidelity ceiling. Preserve the best functional candidate, investigate a different concrete cause, and report remaining limitations truthfully.

## Inspect the local report

`renderReport(summary, {diagnosis, measurements, blueprint})` from `scripts/report.mjs` produces dependency-free HTML with local image switching, zoom, selectable fixed-region boxes, scene results, source/font evidence, hypotheses, and separate hard gates.

Keep `reference.png`, `actual.png`, `diff.png`, and `overlay.png` next to the report for the primary scene. Subscenes use their validated `outputRelative` directory or `scenes/<safe-id>`; legacy responsive variants use `responsive/<safe-id>`. Copy the correct reference image into each compared scene directory. A no-reference scene must not show an inferred pixel score.

Region selection and zoom are viewing aids only. They never change the unmasked comparison, fixed region coordinates, score denominator, original artifacts, or acceptance policy. The report uses text-only rendering for source paths and escaped evidence; it does not navigate to arbitrary source URLs or load remote resources.
