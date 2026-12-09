# Reference measurement and calibration

Read before preparing a JPG, screen photo, scaled screenshot, long screenshot or ambiguous device viewport. `$PPH` below is the absolute path to this skill's `scripts/pph.mjs`. All image work stays local.

## Establish the capture geometry

Record original dimensions, image type, browser content bounds, orientation, intended CSS viewport, DPR, browser zoom and full-page versus viewport capture. Never infer an iPad CSS viewport from its panel resolution alone. For a lossless viewport screenshot, physical image width and height equal CSS viewport dimensions multiplied by DPR. A full-page image uses document height; do not set the viewport height equal to the entire document merely to make dimensions match.

If dimensions do not uniquely identify DPR or browser zoom, use the user's target and known capture facts, document the assumption, and compare at that declared geometry. Clarify only when competing interpretations would materially change the result. Do not resize the reference to fit an already-built candidate.

## Prepare without replacing the original

For a 1440 × 900 CSS viewport captured at DPR 2:

```bash
node "$PPH" prepare --input ./reference-original.png --output ./.pph/reference.png --width 2880 --height 1800 --dpr 2
```

`--width` and `--height` are expected **physical pixels**, not CSS pixels. They validate dimensions and do not resize by default. The helper writes a PNG and an adjacent `reference.calibration.json` containing hashes, transforms, source information, declared DPR and warnings. Preserve both and the original. Read the manifest before sealing the comparison contract.

The helper applies EXIF orientation, embedded ICC conversion to sRGB when present, and an explicit alpha matte if needed. For transparent input, choose `--background '#RRGGBB'` from the intended reference background; do not choose a matte to hide candidate differences. Invalid ICC data is a preparation error, not permission to silently discard the profile.

Geometric order is **EXIF orientation → crop → counterclockwise rotation → perspective rectification → optional explicit resize**. Crop coordinates are `x,y,width,height` after EXIF orientation. Perspective points refer to the image after crop and rotation, in **top-left, top-right, bottom-right, bottom-left** order. They must form a convex non-crossing quadrilateral inside that image.

Example syntax for a photograph; replace all coordinates and dimensions with independently measured screen-content geometry:

```bash
node "$PPH" prepare --input ./screen-photo.jpg --output ./.pph/reference.png --source-type photo --quad '30,25,1510,35,1540,930,25,950' --rectified-size '1440,900' --width 1440 --height 900 --dpr 1 --reason 'Measured the four content corners; target content viewport is 1440 by 900 CSS pixels.'
```

Perspective calibration requires `--quad`, `--rectified-size` and a factual `--reason`. Explicit scaling requires `--resize`, both expected dimensions and a factual reason. Use these only for demonstrated capture transformations, before inspecting a candidate diff. Cropping may remove device bezels or browser chrome outside the specified page, but cannot remove difficult UI content. Do not denoise, blur, recolor, stretch, auto-align or retouch the reference to improve a score. Preserve unavoidable camera glare, moiré, JPEG noise and font-rendering uncertainty in the limitations report.

## Measure and build the blueprint

Use physical pixels for image points and regions. Example regions JSON:

```json
[
  {"id":"header","x":0,"y":0,"width":1440,"height":72},
  {"id":"main_table","x":24,"y":400,"width":1392,"height":450}
]
```

```bash
node "$PPH" measure --input ./.pph/reference.png --out ./.pph/measurements --grid 50 --points '20,20;100,100;400,300' --regions ./.pph/regions.json
```

The command writes `measure.json`, `measurement-grid.png`, and diagnostic region crops. `--points` samples exact RGB plus a local 5 × 5 median. The palette uses quantized representative colors, not exact original-color frequencies. Edge projection peaks are boundary hints; text strokes also create peaks. **No font recognition, OCR or component-semantic detector is performed by this script.** The current Agent must inspect the image, transcribe text, measure regions and record uncertainty.

Read the full reference and enlarged diagnostic crops. Record the following in the project blueprint, tying each important element to an implementation selector:

- Canvas, container bounds, rows/columns, section heights, gutters and gaps.
- Component bounds, shared alignment anchors, table row heights, column widths and chart plotting bounds.
- Text content, line breaks, text-box width, likely font, weight, size, line-height and letter spacing. Label inferred font identities as uncertain until validated with local fonts.
- Sampled backgrounds, text and border colors; border widths, radius, shadow bounds and line thickness.
- Data and behavior shown in the reference, plus existing project behaviors that must survive.

Measure text boxes before guessing font size. A changed line break often indicates wrong width or font metrics. Sample flat color areas away from anti-aliased edges; examine both exact and median samples. Do not automatically use the nearest design-system token if it changes the reference appearance.

## Keep coordinate systems separate

Pixel-comparison regions use integer **physical image pixels**. DOM geometry anchors use **CSS pixels**; divide physical measurements by DPR. The 2 px layout gate is 2 CSS px. At DPR 2, a 4-physical-pixel displacement equals 2 CSS px. For full-page captures, document-coordinate anchors must include the recorded scroll offset when converting viewport DOM boxes. Use the capture helper's declared coordinate convention consistently.

Choose critical regions before the first comparison: include dense text, key values, table structure and chart axes, not only large flat backgrounds. Lock these boxes and targets. Never move a region to the candidate's incorrect location, remove a difficult region, or weaken sensitivity after seeing its score. Overlapping regions are independent checks, not a way to inflate whole-page matching.

## Iterate from evidence

Correct in order: viewport/DPR mistakes, outer container and section geometry, columns and component bounds, text flow/fonts, chart/table geometry, colors and fine borders. Inspect reference, actual rendering, diff and overlay after each meaningful change. The reference remains unchanged; edit real frontend code. Diagnostic crops are for reading and are never page or functional-module assets. Seal only a justified calibration; a real user scope change requires a separately documented session, not retrospective alteration of a failed contract.
