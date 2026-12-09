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

## When to use this skill

| Starting point | What you can verify |
| --- | --- |
| Screenshot, screen photo, or image exported from Figma or MasterGo | Editable HTML/CSS/JavaScript with reference, actual, diff and overlay views at the chosen viewport |
| Existing React, Vue or other web frontend and a target image | Local changes preserve surrounding layouts, the existing data flow, filters and tooltips |
| Chinese dashboard, dense table, or KPIs with units and decimals | Exact text, values, repeated-row spacing and consistency across KPIs, tables and charts |
| Multiple viewports or application states | Pixel comparisons where a reference exists, structural and interaction checks elsewhere |

Supply the project logic or requirements for behavior hidden from the screenshot. The host agent interprets the image and edits the code. The bundled tools render and verify the result locally.

## Install and run locally

The installer needs Node.js 22.20+. Local tools use Node.js 20+, Python 3.11+ and working Chrome or Chromium. For a project-scoped Codex installation, append `--agent codex --copy --yes` to the install command. From a checkout:

```bash
node skills/pixel-perfect-ui-clone/scripts/pph.mjs setup
node skills/pixel-perfect-ui-clone/scripts/pph.mjs doctor --launch
node docs/cases/dispatch-board/verify.mjs
```

The Linux suite passed 50 contract checks, 12 image-tool checks and 17 real Chromium cases. Default acceptance gates are ≥98% whole-image match, ≥99% in critical regions, ≤2 CSS px of key geometry error and passing applicable content and behavior checks. The host agent has its own data policy.

[Installation and troubleshooting](docs/installation.md) · [Test scope](docs/verification.md) · [Public install receipt](docs/publication-check.json) · [Privacy](docs/privacy.md) · [FAQ](docs/faq.md) · [Agent instructions](skills/pixel-perfect-ui-clone/SKILL.md) · [Contribute a case](CONTRIBUTING.md) · [Credits](docs/credits.md)
