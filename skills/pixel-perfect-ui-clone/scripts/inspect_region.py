"""Inspect an uncertain region of a calibrated UI reference. Outputs are diagnostic only."""

import argparse
import hashlib
import json
import math
import statistics
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageChops, ImageFilter, ImageStat


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def opaque_image(path):
    with Image.open(path) as image:
        if image.mode not in ("RGB", "RGBA", "L") or image.format != "PNG":
            raise ValueError(f"Use a calibrated, opaque PNG: {path.name}")
        if image.mode == "RGBA" and image.getchannel("A").getextrema()[0] < 255:
            raise ValueError(f"Composite transparency on its known background first: {path.name}")
        return image.convert("RGB")


def region_box(text, size):
    x, y, width, height = map(int, text.split(","))
    if min(x, y) < 0 or min(width, height) < 1 or x + width > size[0] or y + height > size[1]:
        raise ValueError("Region x,y,width,height must fit the input in physical pixels")
    if width * height > 1_000_000 or max(width, height) > 4096:
        raise ValueError("Choose a focused region of at most 1 megapixel and 4096 px per side")
    return x, y, x + width, y + height


def scanline_edge(colors):
    # For one step between uniform fills, area is conserved by a symmetric blur.
    # Project RGB onto the line joining its two plateaus, then integrate coverage.
    n = len(colors)
    if n < 12:
        return None
    margin = min(5, max(3, n // 8))
    left, right = colors[:margin], colors[-margin:]
    plateaus = [[statistics.median(channel) for channel in zip(*side)] for side in (left, right)]
    delta = [b - a for a, b in zip(*plateaus)]
    norm = sum(x*x for x in delta)
    if norm < 32**2:
        return None
    if any(max(abs(v - m) for v, m in zip(pixel, plateau)) > 8
           for side, plateau in zip((left, right), plateaus) for pixel in side):
        return None
    high = 0
    coverage = []
    for color in colors:
        t = sum((v-a)*d for v, a, d in zip(color, plateaus[0], delta)) / norm
        # Reject tinted intrusions and a second edge running in the opposite direction.
        if (max(abs(v-a-t*d) for v, a, d in zip(color, plateaus[0], delta)) > 12
                or t < -0.12 or t > 1.12 or high-t > 0.14):
            return None
        high = max(high, t)
        coverage.append(t)
    # An intermediate flat shelf is evidence of two distinct steps.
    for i in range(3, len(coverage)):
        window = coverage[i-3:i+1]
        if 0.15 < min(window) and max(window) < 0.85 and max(window)-min(window) < 0.025:
            return None
    # Keep signed noise so clipping at the two plateaus does not bias position.
    return sum(1-t for t in coverage)


def straight_edge(tile, axis, origin):
    image = tile if axis == "x" else tile.transpose(Image.Transpose.TRANSPOSE)
    n = min(96, image.height)
    lines = [round(i*(image.height-1)/max(n-1, 1)) for i in range(n)]
    coords = []
    for y in lines:
        value = scanline_edge([image.getpixel((x, y)) for x in range(image.width)])
        if value is not None:
            coords.append(value + origin)
    result = {"axis": axis, "sampledLines": n, "supportedLines": len(coords),
              "units": "physical px, from the normalized image origin", "status": "unresolved"}
    if len(coords) < max(3, math.ceil(n*0.8)):
        return result
    ordered = sorted(coords)
    spread = ordered[round(.9*(len(coords)-1))] - ordered[round(.1*(len(coords)-1))]
    result["lineSpreadP90MinusP10"] = round(spread, 5)
    if spread <= 1:
        result.update(status="single_step_estimate", coordinate=round(statistics.median(coords), 5))
    return result


def candidate_check(tile, path):
    plan = json.loads(path.read_text(encoding="utf-8"))
    items, radii = plan["candidates"], plan["blurRadii"]
    if not isinstance(items, list) or not 2 <= len(items) <= 64:
        raise ValueError("Supply 2 to 64 independently sourced candidate crops")
    if not isinstance(radii, list) or not 1 <= len(radii) <= 16 or not all(
            type(r) in (int, float) and math.isfinite(r) and 0 <= r <= 8 for r in radii):
        raise ValueError("blurRadii must contain 1 to 16 finite radii in [0,8] observed pixels")
    bound = plan.get("maxChannelError")
    if bound is not None and (type(bound) is not int or not 0 <= bound <= 255):
        raise ValueError("maxChannelError must be an independently justified integer from 0 to 255")
    scores = []
    seen = set()
    expected_size = None
    for item in items:
        value = item["value"]
        if not isinstance(value, str) or not value.strip() or value in seen:
            raise ValueError("Each candidate needs a unique non-empty string value")
        seen.add(value)
        candidate_path = path.parent / item["image"]
        crop = opaque_image(candidate_path)
        if crop.width * tile.height != crop.height * tile.width or crop.width < tile.width:
            raise ValueError("Render each aligned candidate at the observation size or a larger matching aspect ratio")
        if expected_size is not None and crop.size != expected_size:
            raise ValueError("All candidate crops must share one native size")
        expected_size = crop.size
        reduced = crop.resize(tile.size, Image.Resampling.BOX)
        trials = []
        for radius in radii:
            predicted = reduced.filter(ImageFilter.GaussianBlur(radius)) if radius else reduced
            diff = ImageChops.difference(predicted, tile)
            worst = max(hi for lo, hi in diff.getextrema())
            rms = math.sqrt(sum(v*v for v in ImageStat.Stat(diff).rms) / 3)
            trials.append((worst, rms, radius))
        worst, rms, radius = min(trials)
        scores.append({"value": value, "sha256": digest(candidate_path), "worstChannelError": worst,
                       "rmsRgb": round(rms, 5), "bestBlurRadius": radius})
    scores.sort(key=lambda s: (s["worstChannelError"], s["rmsRgb"]))
    compatible = [s["value"] for s in scores if bound is not None and s["worstChannelError"] <= bound]
    state = "rank_only" if bound is None else ("unique_among_supplied" if len(compatible)==1 else "unresolved")
    return {"status": state, "compatible": compatible, "maxChannelError": bound, "blurRadii": radii,
            "model": "aligned BOX downsample followed by Gaussian blur in observed pixels",
            "planSha256": digest(path), "candidates": scores}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", required=True, type=Path)
    parser.add_argument("--region", required=True, metavar="X,Y,W,H")
    parser.add_argument("--out", required=True, type=Path, help="new diagnostic directory")
    parser.add_argument("--axis", choices=["x", "y"], help="measure one independently identified straight fill boundary")
    parser.add_argument("--candidates", type=Path, help="compare independently supplied text or icon renderings")
    args = parser.parse_args()
    image = opaque_image(args.input)
    box = region_box(args.region, image.size)
    tile = image.crop(box)
    result = {"schemaVersion": 1, "diagnosticOnly": True, "inputSha256": digest(args.input),
              "inputSize": image.size, "boxLTRB": box}
    if args.axis:
        result["edge"] = straight_edge(tile, args.axis, box[0 if args.axis == "x" else 1])
    if args.candidates:
        result["readback"] = candidate_check(tile, args.candidates)
    if args.out.exists():
        raise ValueError("Use a new output directory")
    args.out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=args.out.parent) as temp:
        stage = Path(temp)/"diagnostics"
        stage.mkdir()
        tile.save(stage/"observation.png")
        scale = min(4, max(1, 1600 // max(tile.size)))
        size = (tile.width*scale, tile.height*scale)
        tile.resize(size, Image.Resampling.NEAREST).save(stage/"pixels.png")
        tile.resize(size, Image.Resampling.LANCZOS).filter(
            ImageFilter.UnsharpMask(radius=1.2, percent=80, threshold=3)).save(stage/"reading-aid.png")
        (stage/"inspection.json").write_text(json.dumps(result, ensure_ascii=False, indent=2)+"\n", encoding="utf-8")
        stage.rename(args.out)
    print(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    try:
        main()
    except (OSError, KeyError, TypeError, ValueError) as error:
        sys.exit(str(error))
