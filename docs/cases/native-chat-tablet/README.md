# Native screenshots, messaging receipts and photographed iPads

[中文报告](README.zh-CN.md) · [Native browser screenshot](samples/page-04.png) · [Actual Matrix receipt, width 800](samples/page-04-800.png) · [Width 480](samples/page-04-480.png)

Six original Chinese operations dashboard pages were captured in Chromium. Two were used for development. Four were held out for field and geometry scoring. All six share a design template and use synthetic business data. The chart grid and table each have independent DOM ground truth. We also tested photographs of three physical iPad displays. Those photos have human-readable fields but no same-state digital reference, so they have no clean pixel score.

## Dashboard measurements

The analyzer receives annotated field boxes and an independently counted number of horizontal rules. It does not receive the expected text, exact row coordinates or tick locations. Fields include Chinese labels, rates, table values and tick labels. The baseline for text is one native-size Tesseract line pass. The new result requires agreement between readings. These are tests of transcription on known regions. The geometry baseline selects the N strongest projection peaks from the previous measuring tool on the same band. Misread fields and fields withheld for review are counted separately.

| Held-out input | Exact / wrong / unread before | Exact / wrong / unread after | Last table rule MAE before → after (CSS px) | Chart grid MAE before → after (CSS px) |
| --- | ---: | ---: | ---: | ---: |
| Native browser PNG | 46 / 5 / 1 | 46 / 0 / 6 | 0.430 → 0.141 | 0.556 → 0.141 |
| Matrix, width 800 | 41 / 9 / 2 | 47 / 1 / 4 | 1.318 → 0.228 | 0.895 → 0.120 |
| Matrix, width 480 | 15 / 32 / 5 | 18 / 8 / 26 | 2.033 → 0.414 | 2.065 → 0.151 |

Each row represents 52 fields on the same four pages. Geometry was measured at observed resolution and converted to CSS coordinates using the known full-frame viewport. All 33 table rules and all 20 chart rules were observed per route. The remaining 480 px errors matter for decisions based on small text. [Frozen split and hashes](records/freeze.json) · [Raw field and geometry scores](records/trials.json) · [Summary](records/summary.json)

An independent 768 × 1024 native Safari screenshot from an iPad added a different page layout. Twelve fields were transcribed and frozen before OCR. Single pass returned eight correct and four incorrect. Agreement returned nine correct, two incorrect and one withheld. Both incorrect strings lost a diacritic (å or Č). [Original screenshot and field-level evidence](records/external-native.json) · [Crop plan](records/external-native-plan.json)

## Actual transport

Two temporary accounts exchanged six image events through an actual local Matrix Synapse 1.167.0 room using its client-server API. The receiving account fetched originals and server-generated thumbnails. Repeating the exchange with a separate server database produced identical bytes for all 24 responses. Original media matched the uploaded file. The 480 and 800 px PNGs in this directory are received bytes. A 1200 px request only downscaled one larger source. The test covered the API and media service. [First exchange](records/matrix-receipt.json) · [Second exchange](records/matrix-repeat-receipt.json)

For independent WeChat and WhatsApp observations we inspected two CC0 source photos and four real receiver JPEGs from the FaintMark evidence release. Both originals were 4:4:4 and all received images were 4:2:0. Watermarked sender copies differed across platforms. The records measure the combined effects of watermarking, resizing, encoding and color handling. These are photos and do not contribute to dashboard field accuracy. [Measurement record](records/wechat-whatsapp.json) · [Publisher's evidence release](https://github.com/matchalatteguy/FaintMark/releases/tag/evidence-2026-10-07)

## Physical screen photography

One Sony photo shows a first-generation iPad and an iPad mini. The separate held-out iPhone 15 photo shows an 11-inch M4 iPad Pro. Four screen corners per device were recorded independently. Seven additional straight UI features were measured after rectification. The largest deviation of an individual point from its feature median was 1.686 physical pixels. This measures straightness only.

The M4 input was a two-frame JPEG/MPO rejected by the previous decoder. Explicit primary-frame preparation preserved source provenance, orientation and color handling. Its 2420 × 1668 rectification matched the independently decoded primary-frame route exactly in RGB. Of 41 preannotated fields across the photographs, 36 had readable reference transcriptions, and five had been marked uncertain before the test. On the held-out M4, single-pass OCR yielded 10 correct, seven wrong; agreement yielded 10 correct, four wrong and three unread. An independent agent reading image crops got 17/17 scorable strings correct and also returned guesses on the two unscorable fields. Unscorable answers receive no credit.

[Physical source files, authors, licenses, corners and field coordinates](records/tablet-sources.json) · [Geometry](records/tablet-geometry.json) · [Transcription denominators](records/photo-summary.json)

## Editable HTML from a received thumbnail

Two independent agents received only the same 800 × 525 image, target viewport (1144 × 752), browser runtime and time budget. One used the previous skill, the other the revised field and geometry workflow. Both recovered the 13 scored fields and eight table rows. When the frozen native PNG was revealed, fixed-threshold Pixelmatch was 99.7902% for the previous build and 99.6383% for the revised build. The chart was the largest regression. These are single runs.

A subsequent diagnostic passed both native renders through a previously calibrated Matrix LANCZOS transform. On the two separate development captures this transform reproduced the received pixels exactly. It preferred the previous build in the whole image, table and chart, using only the received observation. This check was added after the initial comparison. On three other pages, 24 controlled comparisons across two received sizes exercised better, worse, tie and mixed-region outcomes. The fixed native reference and critical-region gates continue to govern final acceptance. [Original pair and received-domain check](records/page-pair.json) · [24 transport controls](records/transport-controls.json)

A third agent received the stronger existing HTML and the same 800 px thumbnail for an additional blind refinement pass. The agent never received the clean screenshot or its scores. It adjusted type, separators and SVG strokes; all 55 editable text regions, eight rows and eight line vertices remained. The calibrated comparison selected this proposal. Scoring against the hidden native screenshot after freezing the HTML reduced mismatched pixels from 1,805 to 750 (58.4%). Pixelmatch rose from 99.7902% to 99.9128%; exact RGBA agreement rose from 97.1814% to 99.4033%. The table went from 99.5084% to 99.7426% Pixelmatch and the chart from 99.9758% to 100%. The extra pass had access to an existing implementation. These results measure this one reconstruction. [Existing HTML](before.html) · [Independent first attempt](after.html) · [Refined editable HTML](refined.html) · [All three browser scores](records/page-pair.json)

The same published files were installed on an independent GitHub-hosted Ubuntu runner. Field counts matched in all three dashboard routes. Chrome 158.0.8127.88 scored all three HTML files against the original frozen PNG from Chromium 158.0.8127.0. The existing page scored 98.8962%, the initial new page 98.6573%, and the refined page 98.9129% Pixelmatch. The refinement reduced mismatched pixels from 9,496 to 9,352 (1.5%); exact RGBA agreement rose from 96.4343% to 97.7519%. Report these separately from the same-renderer results. [Hosted test log](https://github.com/patshin/pixel-perfect-ui-clone/actions/runs/48513287057) · [Machine-readable release receipt](../../publication-check.json)

## Reproduce

Use Node and the browser/Pillow runtime from the skill setup. Install local Tesseract 5 and English and Simplified Chinese language data for OCR. The recorded local run used Tesseract 5.5.0. English model SHA-256 was `7d4322bd2a7749724879683fc3912cb542f19906c83bcc1a52132556427170b2`; Chinese model SHA-256 was `a5fcb6f0db1e1d6d8522f39db4e848f05984669172e584e8d76b6b3141e1f730`. Set TESSDATA_PREFIX if the models live in a non-default directory. Font, browser and OCR model versions can change results.

From the repository root:

```bash
cases=docs/cases/native-chat-tablet
skill=skills/pixel-perfect-ui-clone
python3 "$cases/paneltest.py" "$skill" "$cases/samples" "$cases/samples" .pph/panel-run --split holdout --check-frozen
python3 "$cases/check-controls.py"
python3 "$cases/check-transport.py"
node "$cases/score-pages.mjs"
```

To generate new native fixtures, run `node "$cases/render.mjs" .pph/native`. To repeat the real local chat exchange, install the pinned dependencies listed in [run_matrix.py](run_matrix.py) in a separate virtual environment and run `python "$cases/run_matrix.py" --input "$cases/samples" --output .pph/matrix`. To retrieve the credited iPad originals and replay their rectification and OCR, run `python "$cases/replay-photos.py" --pph "$skill/scripts/pph.mjs" --out .pph/tablet`. The external photos retain the licenses shown on their source pages. Only references and measurement data are included here.
