# Measuring a native screenshot, received chat image or photographed screen

Record the actual input route and dimensions. Keep decoded upload, received original, thumbnail and physical photograph as distinct artifacts. Capture the same state with an independent source if available. A camera photograph without that source can support legible fields, calibration and layout evidence; do not assign a whole-page clean pixel score.

For a photograph, establish four screen-content corners before inspecting an implementation. Record viewport/aspect and verify interior landmarks after rectification. For a multi-picture JPEG from a phone, inspect the primary exposure and explicitly pass `prepare --source-type photo --mpo-primary` with your normal calibration arguments. It uses frame zero with its own EXIF/ICC, records the original file hash and frame count, and leaves auxiliary images unused. Preserve the original file.

## Read a dense panel

Prepare an opaque PNG. Declare tight single-line text boxes and broad bands spanning at least most of the width of a set of regularly spaced horizontal table borders or chart gridlines. Use observed-image pixels in left, top, right, bottom order. Count visible rules independently before measuring. Include one half-pitch or less of free space at both ends of a grid band. Keep header/body and different pitch sections separate.

```json
{
  "fields": [
    {"id":"title","box":[34,19,179,67],"lang":"chi_sim+eng","kind":"text"},
    {"id":"delta","box":[210,70,302,114],"lang":"eng","kind":"number"}
  ],
  "grids":[{"id":"body","box":[30,210,840,445],"count":8}]
}
```

```bash
node "$PPH" read-panel --input normalized.png --plan panel.json --out panel-readings.json
```

For OCR, use an installed local Tesseract 5 executable with the declared languages. The command does not download a model. Missing OCR is reported per field; geometric measurements work with Pillow alone. Coordinates are in the observed image, including when a chat preview is smaller than the original. Convert to CSS coordinates only with an independently known viewport and crop. Request original media when a thumbnail loses small glyphs.

- Treat agreement across local reading views as a transcription candidate. OCR can agree on the wrong character. Inspect small decimal points, minus signs and units directly; verify critical facts against independent project data or alternative renderings. Use number mode for plain numeric labels with the supported explicit units; treat dates, IDs and mixed labels as text.
- For tables and plots, use the stripe locations shared across many columns. A row marked inferred is an unobserved position predicted by its neighbors. Do not use it as a measured blueprint anchor. Inspect last-row drift and chart grid positions separately from tick label values. Use individual measured anchors for irregular rows, merged cells, broken axes and charts without regular horizontal gridlines.
- Keep uncertain content in the evidence report. Retain the original visual, content and behavior acceptance gates for the finished editable implementation.

## Check whether a revision actually helps the received thumbnail

Keep a native browser render of the previous implementation. If the received image is a full-frame resize and the resampling model was established using separate examples from the same route, compare both native implementations in the observed resolution. Use an unchanged kernel and the same critical regions in the received image. This is an additional diagnostic; all original content and rendering checks remain required.

```json
{"nativeSize":[1144,752],"kernel":"lanczos","calibrationEvidence":"Two distinct source/receipt pairs from this Matrix server matched this kernel exactly.","regions":[{"id":"table","box":[30,315,760,505]},{"id":"chart","box":[55,157,740,238]}]}
```

```bash
node "$PPH" compare-thumbnail --received received.png --baseline before.png --proposal after.png --plan transport.json --out .pph/revision.json
```

Keep a better existing implementation when the comparison prefers the baseline. A mixed result requires inspection of the named regions before applying any change. A tie at thumbnail resolution cannot distinguish the two native pages. Unknown camera pipelines, crops, letterboxing, and uncalibrated messaging codecs do not qualify for this check.
