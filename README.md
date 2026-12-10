[![Pixel-Perfect UI Clone. Orange, paper and glass interface plates.](docs/media/identity/cover.jpg)](https://patshin.github.io/pixel-perfect-ui-clone/)

# Pixel-Perfect UI Clone — screenshot to code for coding agents

Give your coding agent a screenshot or exported mockup. It builds a working frontend, or adjusts the components in your existing app. A local browser compares the result with the reference and checks what happens when someone clicks, filters or changes the viewport.

[Try the interactive example](https://patshin.github.io/pixel-perfect-ui-clone/screenshot-to-html/) · [Install on skills.sh](https://www.skills.sh/patshin/pixel-perfect-ui-clone/pixel-perfect-ui-clone) · [简体中文](README.zh-CN.md) · [MIT](LICENSE)

```bash
npx skills add patshin/pixel-perfect-ui-clone --skill pixel-perfect-ui-clone
```

> Match the attached screenshot in this project. Keep the existing components and data flow. Render it at the reference viewport, exercise the controls and show me what still differs.

## Try it on one screenshot

Start with a three-row dispatch board. Switch between the reference PNG and real HTML, filter the table and inspect the code. The tutorial includes the original image, the exact prompt and a second state to check after implementation.

[Open the tutorial](https://patshin.github.io/pixel-perfect-ui-clone/screenshot-to-html/) · [Download the reference PNG](https://patshin.github.io/pixel-perfect-ui-clone/media/examples/dispatch-reference.png) · [Inspect the measured result](docs/cases/dispatch-board/result.json)

## Rebuild from a blurry screenshot

Measure supported straight edges at subpixel resolution. Test candidate text, including decimals and units, against the original observed pixels. Inspect the editable output alongside the withheld clean reference.

[Blurred reference case and measurements](docs/cases/blurred-reference/) · [Region inspection](skills/pixel-perfect-ui-clone/references/blurred-regions.md)

[Native screenshot, real Matrix and iPad camera tests](docs/cases/native-chat-tablet/)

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

## How the browser checks catch mistakes

One synthetic dashboard still matched 99.27% of its reference pixels after a displayed rate changed from 1.44% to 14.40%. A named business assertion and an exact-text check both rejected it. [Trace and repair the regression](https://patshin.github.io/pixel-perfect-ui-clone/visual-regression/)
