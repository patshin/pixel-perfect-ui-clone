# Pixel-Perfect UI Clone

**Screenshot to HTML, CSS, and JavaScript for coding agents, with local visual verification.**

English · [简体中文](README.zh-CN.md) · [MIT License](LICENSE)

[Quick start](#quick-start) · [What it checks](#what-it-checks) · [Examples](#examples) · [Validation](#validation)

`pixel-perfect-ui-clone` turns screenshots, UI mockups, and screen photos into editable frontend code. Rebuild a page from scratch or match a visual reference inside an existing project.

Your coding agent writes the code. Playwright renders it. Pixelmatch measures the difference. The workflow checks content, interactions, and layout before accepting a change.

![Workflow diagram: reference analysis, frontend implementation, local rendering, measured comparison, repair, and review](docs/media/workflow.svg)

*Workflow illustration. This is not a reconstruction result or a quality benchmark.*

## Quick start

### 1. Install the skill

Install from GitHub and select your coding agent:

```bash
npx skills add patshin/pixel-perfect-ui-clone --skill pixel-perfect-ui-clone -g
```

This installs the skill across projects for the coding agent you select. The external `skills` installer requires Node.js 22.20 or later. See [installation](docs/installation.md) for project-scoped and manual installation or runtime setup.

Already installed? Go straight to the next step.

### 2. Attach a reference and describe the task

```text
Use pixel-perfect-ui-clone to recreate the attached screenshot.

Target viewport: 1440 × 900, DPR 1.
Keep the text, values, and composition in the reference.
Build real controls, tables, and charts.
Run visual, interaction, and business checks.
Deliver editable code and the local verification report.
```

Your agent prepares the measurements, component blueprint, test scenes, and checks. You do not need to write those files yourself. Clients may also offer an `@` or `$` skill picker; invocation syntax depends on the client.

### 3. Review the result

The agent returns the source changes and an HTML report with reference, actual, difference, and overlay views. It reports unresolved differences and runtime blockers instead of inventing a match score.

**Runtime:** Node.js 20+, Python 3.11+, a working local Chrome/Chromium, and a coding agent that can inspect images, edit files, and execute commands. The installer and the skill runtime have different Node.js requirements.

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
