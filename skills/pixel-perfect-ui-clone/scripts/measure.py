#!/usr/bin/env python3
"""Measure a local normalized reference; create diagnostic aids, never UI assets.

All coordinates are physical image pixels. Font identification, component meaning,
CSS layout choice and uncertain text must be assessed by the current Coding Agent.
No OCR, model, network service, candidate image or alignment is used.
"""

from __future__ import annotations

import argparse
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
import re
import sys

from PIL import Image, ImageChops, ImageDraw, ImageStat, __version__ as PILLOW_VERSION


def rgb_hex(color: tuple | list) -> str:
    return "#" + "".join(f"{int(channel):02x}" for channel in color[:3])


def read_points(value: str, width: int, height: int) -> list[dict]:
    points = []
    if not value.strip():
        return points
    for number, item in enumerate(value.split(";"), start=1):
        try:
            coordinates = [int(entry.strip()) for entry in item.split(",")]
        except ValueError as exc:
            raise ValueError("--points must contain integer x,y pairs separated by semicolons") from exc
        if len(coordinates) != 2:
            raise ValueError("--points must contain integer x,y pairs separated by semicolons")
        x, y = coordinates
        if not 0 <= x < width or not 0 <= y < height:
            raise ValueError(f"Point {number} ({x},{y}) is outside the {width}x{height} reference")
        points.append({"id": f"p{number}", "x": x, "y": y})
    return points


def read_regions(filename: str | None, width: int, height: int) -> list[dict]:
    if filename is None:
        return []
    value = json.loads(Path(filename).expanduser().read_text(encoding="utf-8"))
    if not isinstance(value, list):
        raise ValueError("--regions JSON must contain an array of {id,x,y,width,height}")
    regions = []
    seen = set()
    for region in value:
        if not isinstance(region, dict):
            raise ValueError("Every region must be an object")
        identity = region.get("id")
        if not isinstance(identity, str) or not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9_-]{0,79}", identity):
            raise ValueError("Region id must be 1–80 ASCII letters, digits, underscores or hyphens")
        if identity in seen:
            raise ValueError(f"Duplicate region id: {identity}")
        seen.add(identity)
        if any(type(region.get(key)) is not int for key in ("x", "y", "width", "height")):
            raise ValueError(f"Region {identity} coordinates must be integers")
        x, y, box_width, box_height = (region[key] for key in ("x", "y", "width", "height"))
        if x < 0 or y < 0 or box_width <= 0 or box_height <= 0 or x + box_width > width or y + box_height > height:
            raise ValueError(f"Region {identity} must be nonempty and completely inside the reference; no clipping is permitted")
        regions.append({key: region[key] for key in ("id", "x", "y", "width", "height")})
    return regions


def palette(image: Image.Image, colors: int) -> list[dict]:
    indexed = image.quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    color_table = indexed.getpalette()
    counts = sorted(indexed.getcolors(maxcolors=colors) or [], key=lambda pair: (-pair[0], pair[1]))
    total = image.width * image.height
    return [{"rgb": color_table[index * 3:index * 3 + 3],
             "hex": rgb_hex(color_table[index * 3:index * 3 + 3]),
             "pixelCount": count, "percent": round(100 * count / total, 6)}
            for count, index in counts]


def strongest_peaks(values: list[float], maximum: int = 30, separation: int = 3) -> list[dict]:
    # Select local maxima before ranking, then suppress immediate neighbours.
    candidates = [index for index in range(1, len(values)) if values[index] > 0 and
                  values[index] >= values[index - 1] and
                  (index + 1 == len(values) or values[index] >= values[index + 1])]
    candidates.sort(key=lambda index: (-values[index], index))
    selected = []
    for index in candidates:
        if all(abs(index - item) >= separation for item in selected):
            selected.append(index)
            if len(selected) == maximum:
                break
    return [{"coordinate": index, "meanAbsoluteRgbDifference": round(values[index], 6),
             "normalizedStrength": round(values[index] / 255, 6)} for index in selected]


def edge_projections(image: Image.Image) -> dict:
    width, height = image.size
    x_values, y_values = [0.0] * width, [0.0] * height
    if width > 1:
        differences = ImageChops.difference(image.crop((1, 0, width, height)), image.crop((0, 0, width - 1, height)))
        for x in range(1, width):
            x_values[x] = sum(ImageStat.Stat(differences.crop((x - 1, 0, x, height))).mean) / 3
    if height > 1:
        differences = ImageChops.difference(image.crop((0, 1, width, height)), image.crop((0, 0, width, height - 1)))
        for y in range(1, height):
            y_values[y] = sum(ImageStat.Stat(differences.crop((0, y - 1, width, y))).mean) / 3
    return {
        "method": "Mean absolute RGB difference across adjacent columns or rows, range 0–255",
        "coordinateMeaning": "Coordinate x/y describes the boundary between x-1 and x, or y-1 and y",
        "interpretation": "Diagnostic hints only; peaks may be text strokes, not component boundaries",
        "peakMinimumSeparationPixels": 3,
        "x": {"peaks": strongest_peaks(x_values), "values": [round(value, 6) for value in x_values]},
        "y": {"peaks": strongest_peaks(y_values), "values": [round(value, 6) for value in y_values]},
    }


def label(draw: ImageDraw.ImageDraw, position: tuple[int, int], text: str, size: tuple[int, int]) -> None:
    bounds = draw.textbbox((0, 0), text)
    text_width, text_height = bounds[2] - bounds[0], bounds[3] - bounds[1]
    x = min(max(position[0], 0), max(0, size[0] - text_width - 5))
    y = min(max(position[1], 0), max(0, size[1] - text_height - 5))
    draw.rectangle((x, y, min(size[0] - 1, x + text_width + 4), min(size[1] - 1, y + text_height + 4)), fill=(255, 255, 255, 225))
    draw.text((x + 2 - bounds[0], y + 2 - bounds[1]), text, fill=(0, 48, 96, 255))


def diagnostic_grid(image: Image.Image, spacing: int, points: list[dict], regions: list[dict]) -> Image.Image:
    overlay = Image.new("RGBA", image.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    width, height = image.size
    for x in range(0, width, spacing):
        draw.line((x, 0, x, height - 1), fill=(0, 110, 210, 100), width=1)
        label(draw, (x + 2, 0), f"x{x}", image.size)
    for y in range(0, height, spacing):
        draw.line((0, y, width - 1, y), fill=(0, 110, 210, 100), width=1)
        if y:
            label(draw, (0, y + 2), f"y{y}", image.size)
    for region in regions:
        x, y, box_width, box_height = (region[key] for key in ("x", "y", "width", "height"))
        draw.rectangle((x, y, x + box_width - 1, y + box_height - 1), outline=(225, 135, 0, 255), width=2)
        label(draw, (x + 3, y + 3), region["id"], image.size)
    for point in points:
        x, y = point["x"], point["y"]
        draw.line((x - 5, y, x + 5, y), fill=(220, 0, 60, 255), width=1)
        draw.line((x, y - 5, x, y + 5), fill=(220, 0, 60, 255), width=1)
        label(draw, (x + 7, y + 5), f"{point['id']} ({x},{y})", image.size)
    return Image.alpha_composite(image.convert("RGBA"), overlay).convert("RGB")


def measure(args: argparse.Namespace) -> dict:
    source = Path(args.input).expanduser().resolve(strict=True)
    output = Path(args.out).expanduser().resolve()
    if args.grid < 1:
        raise ValueError("--grid must be a positive integer number of pixels")
    if not 2 <= args.palette_size <= 256:
        raise ValueError("--palette-size must be between 2 and 256")
    raw = source.read_bytes()
    with Image.open(source) as opened:
        if opened.format != "PNG":
            raise ValueError("Measure a normalized PNG reference; prepare JPG/photos with prepare.py first")
        if getattr(opened, "n_frames", 1) != 1:
            raise ValueError("Only a single normalized frame is supported")
        if opened.getexif().get(274, 1) not in (None, 1):
            raise ValueError("Reference still has an unapplied EXIF orientation; normalize with prepare.py first")
        rgba = opened.convert("RGBA")
        if rgba.getchannel("A").getextrema()[0] < 255:
            raise ValueError("Reference has transparency; flatten explicitly with prepare.py before measurement")
        image = rgba.convert("RGB")
    width, height = image.size
    points = read_points(args.points, width, height)
    regions = read_regions(args.regions, width, height)
    grid_path = output / "measurement-grid.png"
    report_path = output / "measure.json"
    crop_paths = [(output / "regions" / f"{region['id']}.png").resolve() for region in regions]
    if source in [grid_path.resolve(), report_path.resolve(), *crop_paths]:
        raise ValueError("Diagnostic output would overwrite the original reference")
    point_results = []
    for point in points:
        x, y = point["x"], point["y"]
        bounds = (max(0, x - 2), max(0, y - 2), min(width, x + 3), min(height, y + 3))
        color = image.getpixel((x, y))
        median = ImageStat.Stat(image.crop(bounds)).median
        point_results.append({**point, "rgb": list(color), "hex": rgb_hex(color),
                              "median5x5Rgb": median, "median5x5Hex": rgb_hex(median),
                              "sampleBox": {"x": bounds[0], "y": bounds[1],
                                            "width": bounds[2] - bounds[0], "height": bounds[3] - bounds[1]},
                              "sampleClippedAtImageEdge": bounds[2] - bounds[0] < 5 or bounds[3] - bounds[1] < 5})
    colors = palette(image, args.palette_size)
    projections = edge_projections(image)
    output.mkdir(parents=True, exist_ok=True)
    diagnostic_grid(image, args.grid, points, regions).save(grid_path, format="PNG")
    region_results = []
    for region, crop_path in zip(regions, crop_paths):
        crop_path.parent.mkdir(parents=True, exist_ok=True)
        x, y, box_width, box_height = (region[key] for key in ("x", "y", "width", "height"))
        image.crop((x, y, x + box_width, y + box_height)).save(crop_path, format="PNG")
        region_results.append({**region, "cropPath": str(crop_path), "purpose": "Diagnostic reading only; never use as a UI replacement asset"})
    report = {
        "schemaVersion": 1,
        "tool": "pixel-perfect/measure",
        "createdAt": datetime.now(timezone.utc).isoformat(),
        "pillowVersion": PILLOW_VERSION,
        "image": {"path": str(source), "sha256": hashlib.sha256(raw).hexdigest(),
                  "width": width, "height": height, "coordinateSpace": "Physical image pixels"},
        "points": point_results,
        "palette": {"method": "Pillow median-cut quantization without dithering", "requestedColors": args.palette_size,
                    "interpretation": "Counts are exact counts assigned to each quantized representative, not original exact-color frequencies",
                    "pixelCount": width * height, "colors": colors},
        "edgeProjections": projections,
        "regions": region_results,
        "grid": {"spacingPixels": args.grid, "path": str(grid_path), "diagnosticOnly": True,
                 "dimensionsPreserved": True},
        "fontInference": {"performed": False, "responsibility": "Current Coding Agent",
                          "instruction": "Infer font family, size, weight and line height from reference evidence; record uncertainty and validate in the browser"},
        "sourceModified": False,
        "candidateUsed": False,
        "externalNetworkUsed": False,
    }
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return {"report": str(report_path), "grid": str(grid_path), "image": report["image"],
            "points": point_results, "paletteColors": colors,
            "edgePeaks": {axis: projections[axis]["peaks"] for axis in ("x", "y")},
            "regions": region_results, "fontInference": report["fontInference"]}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", required=True, help="Local normalized opaque PNG")
    parser.add_argument("--out", required=True, help="Diagnostic output directory")
    parser.add_argument("--grid", type=int, default=50, help="Coordinate grid spacing in physical pixels")
    parser.add_argument("--points", default="", help="Point coordinates x,y;x,y (quote the argument)")
    parser.add_argument("--regions", help="Local JSON array of {id,x,y,width,height} for diagnostic crops")
    parser.add_argument("--palette-size", type=int, default=16, help="Number of representative palette colors, 2–256")
    args = parser.parse_args()
    try:
        print(json.dumps(measure(args), ensure_ascii=False, indent=2))
        return 0
    except (OSError, ValueError, Image.DecompressionBombError) as exc:
        print(f"measure: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
