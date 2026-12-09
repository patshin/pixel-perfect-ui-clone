# Pixel-Perfect UI Clone — screenshot to verified HTML/CSS

Rebuild a screenshot or exported mockup as editable frontend code. Give your coding agent an image and a project. Get a working page plus a local Playwright report on its layout, exact values, filters and tooltips.

[Live demo and browser evidence](https://patshin.github.io/pixel-perfect-ui-clone/) · [Install on skills.sh](https://www.skills.sh/patshin/pixel-perfect-ui-clone/pixel-perfect-ui-clone) · [简体中文](README.zh-CN.md) · [MIT](LICENSE)

```bash
npx skills add patshin/pixel-perfect-ui-clone --skill pixel-perfect-ui-clone
```

Run this in a project, select your agent, then attach a screenshot you own or can reproduce:

> Match this screenshot in the current app. Preserve numbers, units, filters and chart tooltips. Render it at the reference viewport, fix visible drift and show me what still differs.

## A dashboard can look right and still be wrong

[![Browser captures. The reference shows 1.44% and the broken page shows 14.40%. The recorded full-image match is 99.27%.](docs/media/examples/dashboard-card.png)](https://patshin.github.io/pixel-perfect-ui-clone/#case)

The reference rate is **1.44%**. The broken dashboard shows **14.40%**. Yet its whole-page pixel match is **99.27%** and even its KPI region matches **99.12%**. Independent text and business checks reject the result. The table region also fails at **97.30%**.

[Compare the working fixtures](https://patshin.github.io/pixel-perfect-ui-clone/#case) · [See the 3,946-pixel difference explained](docs/cases/wrong-decimal/) · [Inspect the raw numbers](docs/cases/wrong-decimal/result.json)

## Try a screenshot-to-code example

An agent rebuilt an original dispatch board from a single screenshot, without the source or the second-state reference. Select **In transit** to keep two shipments, then **All shipments** to restore three. The implementation is editable HTML with real buttons and a semantic table.

| Measured on Chromium 158 | Result |
| --- | --- |
| Default, 640 × 384 | 0 differing pixels out of 245,760 |
| Filtered, same viewport, reference withheld during implementation | 0 differing pixels out of 245,760 |
| Narrow layout, 360 CSS px | No horizontal overflow. Filtering and keyboard reset passed. |

This is a single small, flat-color example using system fonts. Its scores apply to these captures. [Try the board](https://patshin.github.io/pixel-perfect-ui-clone/cases/dispatch-board/) · [View both implementations and reproduce](docs/cases/dispatch-board/) · [Measurements](docs/cases/dispatch-board/result.json)

## What it checks

| Area | Evidence |
| --- | --- |
| Visual match | Full-image and fixed-region Pixelmatch results, plus difference and overlay PNGs |
| Layout | Measured component boxes, alignment, spacing, repeated-row drift, and containment |
| Content | Exact text, values, units, table headers, row order, and declared attributes |
| Behavior | Interaction scenarios and named business checks with real assertions |
| Responsive states | Separate viewport and state runs; structural checks where no reference exists |
| Scoped changes | Allowed files and components, expected layout effects, and checks for regressions elsewhere |

The reference controls the visual design. Existing project rules and user requirements define behavior. A screenshot cannot establish a hidden calculation or an interaction that it does not show.

## How it works

1. **Prepare the reference.** Preserve the original. Record dimensions, viewport, DPR, crop, and any justified photo correction.
2. **Build an executable blueprint.** Map regions to real components. Record exact content and layout relationships before comparing a candidate.
3. **Implement the page.** Reuse the existing framework and components. Start an empty project with semantic HTML, CSS, JavaScript, and data-driven charts.
4. **Render and measure.** Capture the declared local scenes. Compare pixels, component geometry, content, and behavior.
5. **Investigate differences.** Check shared offsets, row drift, text metrics, fonts, and CSS evidence. Test a bounded style change and verify restoration before changing source.
6. **Repair and review.** Rerun the scene matrix, check for regressions, inspect the result, and preserve the final evidence.

The agent interprets the evidence and edits the code. The bundled scripts measure, compare, and execute checks. Diagnostic hypotheses are not treated as proven causes.

Detailed workflow: [SKILL.md](skills/pixel-perfect-ui-clone/SKILL.md).

## Examples

### Match a reference in an existing app

```text
Use pixel-perfect-ui-clone to match this screenshot in the current project.
Keep the existing framework, data flow, filters, sorting, and chart interactions.
Target 1440 × 900. Check the result at 1024 × 768 as well.
```

Reuse the application's components and business rules. A second viewport without its own reference receives structural and behavior checks, not an invented pixel score.

### Rebuild a Chinese financial dashboard

```text
Use pixel-perfect-ui-clone for this Chinese financial dashboard.
Preserve the visible values, units, decimal precision, and missing-value symbols.
Keep the KPI, table, chart, and tooltip consistent after filtering and reset.
```

The workflow checks exact content and cumulative table spacing. It separates local font candidates from evidence of fonts actually rendered by the browser.

### Change one region without drifting elsewhere

```text
Use pixel-perfect-ui-clone to update only the top KPI region from this reference.
Keep the remaining layout and behavior intact.
Check the affected components and all previously covered scenes.
```

Declare the allowed components, source files, and expected layout effects. An improved overall pixel score does not excuse a broken business check or a newly failing protected region.

## Validation

Default acceptance gates:

| Measure | Requirement |
| --- | ---: |
| Full image | At least 98% matching pixels |
| Every critical region | At least 99% matching pixels |
| Other declared regions | At least 98% matching pixels |
| Key geometry | No more than 2 CSS px error |
| Content, interactions, and business rules | All applicable checks pass |

These are acceptance targets, not measured average reconstruction accuracy. Pixel scores use a fixed comparison policy. Final visual and implementation review is still required.

![Synthetic pixel-comparison fixture showing that a high overall match can still fail a critical region](docs/media/pixel-gate.png)

*Tool-validation fixture, not a browser reconstruction demo. A critical-region failure remains a failure even when the full-image average is high.*

The [verification record](docs/verification.json) contains the current test counts, versions, and execution status. [Verification notes](docs/verification.md) explain what those checks establish.

**Release verification:** 50 contract checks, 12 image-tool checks, and 17 real Chromium cases passed on Linux. The browser suite rendered desktop, iPad-sized, and mobile fixtures, checked filtering and chart tooltips, and caught deliberately introduced layout and business errors.

## Local execution and data

Rendering, pixel comparison, reports, and project memory run locally. The skill does not add a model provider, hosted OCR service, or screenshot-upload service. It uses the model already available to your coding agent.

Browser capture allows the configured loopback origins and blocks external HTTP and WebSocket requests. This does not control network access from your agent, development server, or custom Node.js checks. The agent host's own image and data policies still apply.

Read the [privacy and network boundaries](docs/privacy.md) before using sensitive project data.

## Compatibility

The skill uses the `SKILL.md` format with bundled scripts, references, and examples. A compatible host also needs image understanding, filesystem access, command execution, and a functioning browser runtime.

The current verification record covers the recorded Linux environment. Other agent clients and operating systems are not certified by format compatibility alone. Chromium device emulation does not establish Safari or native-device equivalence.

See [installation and requirements](docs/installation.md) and [frequently asked questions](docs/faq.md).

## Contributing

Useful contributions include reproducible mismatch cases, stronger behavior assertions, local font diagnostics, installation fixes, and documented browser results. Use references and data you have permission to share.

Start with [CONTRIBUTING.md](CONTRIBUTING.md). Keep expected results independent of the candidate implementation and preserve failing evidence.

## Credits

Built around Playwright, Pixelmatch, PNGjs, and Pillow. The workflow also draws on published screenshot-to-code and design-to-code research and implementations.

See [credits and source references](docs/credits.md) for the specific projects and their roles.
