# Upstream sources and reuse decisions

Read this when maintaining dependencies, explaining design decisions, or considering upstream code. Reviewed through the GitHub connector on 2026-12-09. The sources below were actually inspected; repository marketing claims are not evidence that this skill attains a given accuracy.

## Dependency boundary

Use Playwright and Chromium for local rendering, Pixelmatch for deterministic image comparison, pngjs for PNG I/O, and Pillow for local reference preparation and measurement. Use the versions declared by this skill's runtime, not the current upstream `main` versions. The current Coding Agent performs visual reasoning, implementation and repair; no separate model API, hosted screenshot service, OCR model download or independent screenshot-to-code application is required.

The skill's helper scripts are independently implemented. Do not copy an upstream implementation merely because it is publicly visible. Keep the installed packages' license notices. This review does not bundle upstream research data, model weights or application code.

## Inspected projects

### PixelClone-Skill

- Revision: `91bca5dd9df9156eb6a4ee33ac7861695b93db70`.
- Inspected: [README](https://github.com/bjvgukv25842-cmyk/PixelClone-Skill/blob/91bca5dd9df9156eb6a4ee33ac7861695b93db70/README.md), [Chinese skill](https://github.com/bjvgukv25842-cmyk/PixelClone-Skill/blob/91bca5dd9df9156eb6a4ee33ac7861695b93db70/skills/pixel-perfect-reference-ui-zh/SKILL.md), [layout helper](https://github.com/bjvgukv25842-cmyk/PixelClone-Skill/blob/91bca5dd9df9156eb6a4ee33ac7861695b93db70/skills/pixel-perfect-reference-ui-zh/scripts/extract_layout_blueprint.py), and root directory listing.
- Adopt the method: treat the reference as the visual specification, preserve existing application behavior, measure composition before micro-styling, and make local assets traceable.
- Its layout helper records supplied section/region boxes; it does not automatically discover exact design geometry or fonts. Do not represent it as an automatic measurement model.
- No root LICENSE was present; the README leaves licensing to be added. Do not copy its skill text or scripts into this package. The user's prohibition on rasterized functional components overrides any upstream asset-cropping suggestion.

### screenshot-to-code

- Revision: `f2e5bbdd1dd5d93c259548d9bccf54e2a5f06a30`.
- Inspected: [README](https://github.com/abi/screenshot-to-code/blob/f2e5bbdd1dd5d93c259548d9bccf54e2a5f06a30/README.md), [dependencies](https://github.com/abi/screenshot-to-code/blob/f2e5bbdd1dd5d93c259548d9bccf54e2a5f06a30/backend/pyproject.toml), [local preview backend](https://github.com/abi/screenshot-to-code/blob/f2e5bbdd1dd5d93c259548d9bccf54e2a5f06a30/backend/preview_screenshot/playwright_backend.py), and [MIT license](https://github.com/abi/screenshot-to-code/blob/f2e5bbdd1dd5d93c259548d9bccf54e2a5f06a30/LICENSE).
- Adopt the method: render generated code in an actual local browser, fix device scale, and wait for fonts before visual review.
- Do not install the React/FastAPI application, provider SDKs or image-generation services. This skill already runs inside a Coding Agent.
- The inspected preview tolerates load timeouts and still captures. Strict acceptance must instead record incomplete readiness and blocked resources; a partial screenshot is not a passed render gate.

### ScreenCoder

- Revision: `22816fdfb4ee5982973f9a09d67498a64823e65d`.
- Inspected: [README](https://github.com/leigest519/ScreenCoder/blob/22816fdfb4ee5982973f9a09d67498a64823e65d/README.md), [dependencies](https://github.com/leigest519/ScreenCoder/blob/22816fdfb4ee5982973f9a09d67498a64823e65d/requirements.txt), [pipeline](https://github.com/leigest519/ScreenCoder/blob/22816fdfb4ee5982973f9a09d67498a64823e65d/main.py), [block parser](https://github.com/leigest519/ScreenCoder/blob/22816fdfb4ee5982973f9a09d67498a64823e65d/block_parsor.py), [generator](https://github.com/leigest519/ScreenCoder/blob/22816fdfb4ee5982973f9a09d67498a64823e65d/html_generator.py), [image replacement](https://github.com/leigest519/ScreenCoder/blob/22816fdfb4ee5982973f9a09d67498a64823e65d/image_replacer.py), and [Apache-2.0 license](https://github.com/leigest519/ScreenCoder/blob/22816fdfb4ee5982973f9a09d67498a64823e65d/LICENSE).
- Adopt the method: identify major regions, reason about each component, then verify the assembled page. The inspected parser asks a multimodal model for boxes; the current Agent can perform that reasoning without a new service.
- Avoid its extra model API adapters and PaddleOCR/PaddlePaddle/TensorFlow/Keras stack. Do not replace tables, charts, buttons or other functional regions with screenshot crops.

### Pixelmatch

- Revision inspected: `40558aa7a835ce822771b564c88b644b455627df`.
- Inspected: [API README](https://github.com/mapbox/pixelmatch/blob/40558aa7a835ce822771b564c88b644b455627df/README.md), [package metadata](https://github.com/mapbox/pixelmatch/blob/40558aa7a835ce822771b564c88b644b455627df/package.json), and [ISC license](https://github.com/mapbox/pixelmatch/blob/40558aa7a835ce822771b564c88b644b455627df/LICENSE).
- Reuse the package rather than reimplementing perceptual pixel comparison. It returns a mismatch count; this skill derives `100 * (1 - mismatchedPixels / totalPixels)` and separately checks layout, behavior and business content.
- Inspected `main` reports version 8.0.0 and OKLab/HyAB comparison. Earlier versions differ. The skill's pinned, tested runtime version is authoritative; upgrades require a new documented baseline.
- Keep equal dimensions, fixed sensitivity, `includeAA: true`, and no ignore masks. Do not use the optional maximum-window mismatch count as the whole-page count.

### Playwright

- Revision inspected: `773a9ad4fd58eb3ff211882dc90365619cc7ea6b`.
- Inspected: [README](https://github.com/microsoft/playwright/blob/773a9ad4fd58eb3ff211882dc90365619cc7ea6b/README.md) and [Apache-2.0 license](https://github.com/microsoft/playwright/blob/773a9ad4fd58eb3ff211882dc90365619cc7ea6b/LICENSE).
- Reuse the library for explicit CSS viewports, isolated browser contexts, real DOM interaction and screenshots. A local browser binary is still necessary; having the JavaScript package alone does not prove rendering works.
- This workflow does not additionally require Playwright MCP, its CLI, a browser extension or a separate test service. Record the actual browser and package versions in evidence.

### Design2Code

- Revision: `7a575e4c33f417c4be5c64072b8f5798de0d0f99`.
- Inspected: [README](https://github.com/NoviScl/Design2Code/blob/7a575e4c33f417c4be5c64072b8f5798de0d0f99/README.md), [evaluation entry point](https://github.com/NoviScl/Design2Code/blob/7a575e4c33f417c4be5c64072b8f5798de0d0f99/Design2Code/metrics/multi_processing_eval.py), [dependencies](https://github.com/NoviScl/Design2Code/blob/7a575e4c33f417c4be5c64072b8f5798de0d0f99/requirements.txt), setup.py, [CODE_LICENSE](https://github.com/NoviScl/Design2Code/blob/7a575e4c33f417c4be5c64072b8f5798de0d0f99/CODE_LICENSE), and [DATA_LICENSE](https://github.com/NoviScl/Design2Code/blob/7a575e4c33f417c4be5c64072b8f5798de0d0f99/DATA_LICENSE).
- Adopt independent review of blocks, text, position, color and overall visual structure. A high pixel score cannot establish semantic or functional correctness.
- Do not install the research benchmark, model training stack, CLIP or 18B checkpoints for this workflow.
- CODE_LICENSE is MIT and DATA_LICENSE is ODC-By; README also contains a research-use-only statement. Do not conflate code, data and model permissions. This skill only adopts evaluation ideas and distributes none of those artifacts.

## Maintenance rule

Re-check primary files before changing a dependency or upstream-derived claim. Record both the reviewed upstream revision and the installed version. Do not claim that inspecting a README, comparing a self-generated image, or passing isolated image tests establishes screenshot reconstruction quality or browser E2E success.

## Local diagnostic extensions

The v2 additions are original local orchestration, schema, diagnosis and reporting code. They reuse browser observation capabilities rather than adding a model provider:

- Playwright CDP session: https://playwright.dev/docs/api/class-cdpsession
- Chromium DOM/layout/style snapshot definitions: https://github.com/ChromeDevTools/devtools-protocol/blob/master/pdl/domains/DOMSnapshot.pdl
- Matched CSS and actual platform-font definitions: https://github.com/ChromeDevTools/devtools-protocol/blob/master/pdl/domains/CSS.pdl
- Screenshot environment limits: https://playwright.dev/docs/test-snapshots
- Structured accessibility-state testing background: https://playwright.dev/docs/aria-snapshots

Diagnostics use measured boxes, reference relationships and browser evidence to rank hypotheses. They do not claim unique recovery of original source, a proven winning CSS declaration, exact screenshot-font identification, or a measured hundredfold improvement. Local fixture/mutation tests validate instruments and failure handling; an independent unseen-reference benchmark is a separate evaluation.
