# Credits and reuse boundaries

**Project license: [MIT](../LICENSE).** The owner approved MIT licensing of the original project. Dependency and third-party notices remain in force.

## Runtime dependencies

The bundled scripts use established tools for browser execution and image processing. They do not bundle the upstream applications, research datasets, or model weights listed below.

| Dependency | Pinned version | Role | Upstream license |
|---|---:|---|---|
| [Playwright](https://github.com/microsoft/playwright) | 1.62.1 | Browser rendering, DOM observation, and interaction checks | Apache-2.0 |
| [Pixelmatch](https://github.com/mapbox/pixelmatch) | 7.2.0 | Pixel mismatch counting under fixed settings | ISC |
| [pngjs](https://github.com/pngjs/pngjs) | 7.0.0 | PNG decoding and encoding | MIT |
| [Pillow](https://github.com/python-pillow/Pillow) | 13.0.0 | Local image preparation and measurement | MIT-CMU |

Versions and license identifiers above were checked against installed package metadata on 2026-12-09. Keep the packages' own notices when installing or redistributing them. Browser distributions have their own licenses and notices; they are downloaded separately or reused from the host.

Node.js and Python provide the script runtimes. The active coding agent supplies visual reasoning and code generation; this project does not include a model or a provider SDK.

## Method references

The following projects informed the workflow. Acknowledgment does not imply endorsement, partnership, copied implementation, or equivalent benchmark performance.

| Project | Relevant idea | What this package does not include |
|---|---|---|
| [PixelClone-Skill](https://github.com/bjvgukv25842-cmyk/PixelClone-Skill) | Treat the reference as the visual specification; measure composition before fine styling | Its skill text or helper scripts |
| [screenshot-to-code](https://github.com/abi/screenshot-to-code) | Render real generated code and compare under controlled browser conditions | Its standalone application, provider integrations, or image-generation services |
| [ScreenCoder](https://github.com/leigest519/ScreenCoder) | Decompose a screen into regions and verify the assembled page | Its OCR/model stack or raster replacements for functional UI |
| [Design2Code](https://github.com/NoviScl/Design2Code) | Evaluate text, layout, colors, and structure separately from a whole-page score | Its datasets, model checkpoints, or research evaluation stack |

The skill's measurement, contract, diagnosis, reporting, and orchestration helpers were written for this workflow. Detailed reviewed revisions and reuse decisions are recorded in [upstream provenance](../skills/pixel-perfect-ui-clone/references/provenance.md).

PixelClone-Skill had no root license in the revision originally reviewed, so its text and scripts were not copied. Design2Code's code and datasets have different terms; none of its research artifacts are distributed here.

## Public examples and media

Public fixtures must use original synthetic data or assets with explicit redistribution rights. Identify the source of each reference and the method used to produce comparison images. Keep customer screenshots, business data, project-local memory, and private fonts out of public examples.

A font found on a developer's computer is a rendering candidate, not permission to redistribute the font. A screenshot generated from a canonical fixture demonstrates the test instrument; it does not establish performance on unfamiliar designs.

## Project artwork

The orange registration-plate illustration is original AI-generated campaign artwork. The project cover combines it with separately typeset lettering. The interactive tutorial and verification examples use actual browser-rendered interfaces.
