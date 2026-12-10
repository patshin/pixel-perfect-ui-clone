# Reconstruct an interface from an uncertain reference

Prepare the calibrated PNG first. Keep its viewport, DPR, state, source and hash. If the only input is a screen photo, rectify it using independently measured corners. If the image was downsampled and the original viewport is unknown, report geometry in observed pixels. Keep all inspection artifacts in the project session.

## Read a region

Select a tight region on the observed image using physical pixel coordinates. Include clean surrounding space. Use the original crop and nearest-neighbor enlargement to inspect evidence. The sharpened enlargement is an aid for reading. Trace text back to source pixels, a project data value, an original export or another capture of the same state.

```bash
node "$PPH" inspect-region --input reference.png --region 100,52,80,26 --out .pph/value
```

For an independently identified single, straight transition between uniform fills, include clear margins on both sides. Choose x for a vertical boundary and y for a horizontal boundary. The estimate integrates RGB coverage per scanline and takes the median across supporting lines. The spread reports disagreement between scanlines, not a statistical error bound. Use a separate crop per edge. Exclude text, outlines, shadows, gradients, multiple steps, asymmetric motion blur and clipped margins; they invalidate the single-step model even if a number is returned. For table pitch, measure multiple corresponding boundaries and check residuals across the table. Divide by calibrated DPR before writing CSS.

```bash
node "$PPH" inspect-region --input reference.png --region 40,55,32,20 --axis x --out .pph/edge
```

## Resolve competing text or icon readings

When a known field could be one of several strings, render each plausible value as a local browser crop. Use the same independent crop bounds, padding, foreground/background, font, scale, browser and state. Include lookalikes and an alternative without the small mark, such as a minus sign or decimal point. The plan below uses illustrative parameters. Establish the likely degradation and noise tolerance on separate known labels with the same capture settings before scoring the field. Omit the tolerance when it cannot be justified.

```json
{
  "blurRadii": [0, 0.5, 1],
  "maxChannelError": 6,
  "candidates": [
    {"value": "1.44%", "image": "one-point.png"},
    {"value": "14.4%", "image": "fourteen-point.png"}
  ]
}
```

```bash
node "$PPH" inspect-region --input reference.png --region 32,12,120,32 --candidates readings.json --out .pph/rate
```

Each candidate is downsampled and blurred, then tested against every observed RGB pixel. A tiny decimal can affect the worst-pixel score even when nearly all pixels are background. Interpret the result:

- `rank_only`: no independent error bound. Use the scores to choose the next crop or evidence request.
- `unique_among_supplied`: precisely one listed hypothesis fits the stated model and bound. Record the candidate set, assumptions and provenance. An omitted string or a mismatched font can invalidate the inference.
- `unresolved`: zero or several candidates fit. Keep the alternatives. Resolve a critical number, unit, label or icon from the data source, a second same-state frame, or a better crop. Do not commit a guessed value or declare the scene fully verified.

Rebuild legible text as semantic text, shapes as CSS/SVG and charts from supported data. Keep unsupported facts in the issue/report outside the product UI. Verify the implementation against the sealed reference with the usual unmasked gates. Never use the reading aid, a blurred implementation, or the best-scoring candidate as the acceptance reference.
