#!/usr/bin/env python3
"""Normalize a local reference without altering the source or guessing alignment.

Coordinates are physical pixels after EXIF orientation, crop, then rotation.
Perspective corners are top-left, top-right, bottom-right, bottom-left.
Only explicitly requested geometry transformations are performed.
"""

from __future__ import annotations

import argparse
from datetime import datetime, timezone
import hashlib
from io import BytesIO
import json
import math
from pathlib import Path
import sys
import tempfile

from PIL import Image, ImageCms, ImageColor, ImageOps, __version__ as PILLOW_VERSION


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def number_list(value: str, count: int, *, integral: bool = False) -> list:
    try:
        result = [float(item.strip()) for item in value.split(",")]
    except ValueError as exc:
        raise ValueError(f"Expected {count} comma-separated numbers, got {value!r}") from exc
    if len(result) != count or any(not math.isfinite(n) for n in result):
        raise ValueError(f"Expected {count} finite comma-separated numbers, got {value!r}")
    if integral:
        if any(n != int(n) for n in result):
            raise ValueError("Crop and size coordinates must be integers")
        return [int(n) for n in result]
    return result


def solve_linear(matrix: list[list[float]], values: list[float]) -> list[float]:
    """Solve the small 8x8 homography system with partial pivoting."""
    size = len(values)
    augmented = [list(map(float, row)) + [float(value)] for row, value in zip(matrix, values)]
    for column in range(size):
        pivot = max(range(column, size), key=lambda row: abs(augmented[row][column]))
        if abs(augmented[pivot][column]) < 1e-12:
            raise ValueError("Perspective corners are degenerate")
        augmented[column], augmented[pivot] = augmented[pivot], augmented[column]
        divisor = augmented[column][column]
        augmented[column] = [entry / divisor for entry in augmented[column]]
        for row in range(size):
            if row == column:
                continue
            factor = augmented[row][column]
            augmented[row] = [a - factor * b for a, b in zip(augmented[row], augmented[column])]
    return [augmented[row][-1] for row in range(size)]


def perspective_coefficients(corners: list[tuple[float, float]], size: tuple[int, int]) -> list[float]:
    width, height = size
    destination = [(0.0, 0.0), (width - 1.0, 0.0), (width - 1.0, height - 1.0), (0.0, height - 1.0)]
    matrix, values = [], []
    for (x, y), (u, v) in zip(destination, corners):
        matrix.extend([
            [x, y, 1, 0, 0, 0, -u * x, -u * y],
            [0, 0, 0, x, y, 1, -v * x, -v * y],
        ])
        values.extend([u, v])
    return solve_linear(matrix, values)


def validate_quad(corners: list[tuple[float, float]], image_size: tuple[int, int]) -> None:
    width, height = image_size
    if any(x < 0 or y < 0 or x > width - 1 or y > height - 1 for x, y in corners):
        raise ValueError("Perspective corners must be inside the oriented/cropped/rotated image")
    cross_products = []
    for index in range(4):
        a, b, c = corners[index], corners[(index + 1) % 4], corners[(index + 2) % 4]
        cross_products.append((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]))
    if any(abs(value) < 1e-6 for value in cross_products) or not (
        all(value > 0 for value in cross_products) or all(value < 0 for value in cross_products)
    ):
        raise ValueError("Perspective corners must describe a convex, non-crossing quadrilateral in TL,TR,BR,BL order")


def atomic_write(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, prefix=".pph-", delete=False) as stream:
        temporary = Path(stream.name)
        stream.write(data)
    try:
        temporary.replace(path)
    finally:
        temporary.unlink(missing_ok=True)


def prepare(args: argparse.Namespace) -> dict:
    source_path = Path(args.input).expanduser().resolve(strict=True)
    output_path = Path(args.output).expanduser().resolve()
    manifest_path = output_path.with_suffix(".calibration.json")
    if output_path.suffix.lower() != ".png":
        raise ValueError("The normalized output must have a .png extension")
    if source_path in (output_path, manifest_path):
        raise ValueError("The normalized output must never replace the original reference")
    if not args.overwrite and (output_path.exists() or manifest_path.exists()):
        raise ValueError("Output already exists; choose a new path, or explicitly use --overwrite before sealing")
    if (args.width is None) != (args.height is None):
        raise ValueError("Specify both --width and --height, or neither")
    if args.width is not None and (args.width <= 0 or args.height <= 0):
        raise ValueError("Expected output dimensions must be positive")
    if not math.isfinite(args.dpr) or args.dpr <= 0:
        raise ValueError("--dpr must be a positive finite device-pixel ratio")
    if not math.isfinite(args.rotate):
        raise ValueError("--rotate must be finite")
    if args.resize and (args.width is None or not args.reason.strip()):
        raise ValueError("--resize requires --width, --height and an explicit --reason")
    if bool(args.quad) != bool(args.rectified_size):
        raise ValueError("--quad and --rectified-size must be supplied together")
    if args.quad and not args.reason.strip():
        raise ValueError("Perspective calibration requires an explicit --reason")
    if len(args.background) != 7 or not args.background.startswith("#"):
        raise ValueError("--background must be an opaque #RRGGBB color")
    background = ImageColor.getrgb(args.background)

    raw = source_path.read_bytes()
    operations: list[dict] = []
    warnings: list[str] = []
    with Image.open(BytesIO(raw)) as original:
        frame_count = getattr(original, "n_frames", 1)
        use_primary = getattr(args, "mpo_primary", False)
        if use_primary and (original.format != "MPO" or args.source_type != "photo"):
            raise ValueError("--mpo-primary requires a JPEG/MPO screen photograph and --source-type photo")
        if original.format == "MPO" and not use_primary:
            raise ValueError("Multi-picture JPEG detected; inspect the capture, then select --source-type photo --mpo-primary for its primary frame")
        if use_primary:
            original.seek(0)
            operations.append({"operation": "select_mpo_primary", "frameIndex": 0, "frames": frame_count,
                               "otherFramesUsed": False})
            warnings.append("Only the primary JPEG image is used; auxiliary images and gain maps are not composited.")
        elif original.format not in ("PNG", "JPEG"):
            raise ValueError(f"Only local PNG and JPG/JPEG references are accepted; got {original.format}")
        if frame_count != 1 and not use_primary:
            raise ValueError("Animated/multiframe references are not supported; export the intended single frame")
        original.load()
        original_size = original.size
        original_format = original.format
        original_mode = original.mode
        orientation = original.getexif().get(274, 1)
        icc = original.info.get("icc_profile")
        image = ImageOps.exif_transpose(original)
        operations.append({"operation": "exif_transpose", "orientation": orientation,
                           "applied": orientation not in (None, 1), "size": list(image.size)})
        # Keep transparency independent from the ICC transform. Color conversion is
        # deterministic local metadata handling, not photometric retouching.
        alpha = image.convert("RGBA").getchannel("A")
        has_alpha = alpha.getextrema()[0] < 255
        if icc:
            try:
                source_profile = ImageCms.ImageCmsProfile(BytesIO(icc))
                conversion_input = image if image.mode in ("RGB", "CMYK", "LAB") else image.convert("RGB")
                image = ImageCms.profileToProfile(conversion_input, source_profile,
                                                  ImageCms.createProfile("sRGB"), outputMode="RGB")
            except Exception as exc:
                raise ValueError("The embedded ICC profile could not be converted to sRGB; resolve it explicitly") from exc
            operations.append({"operation": "icc_to_srgb", "embeddedProfileSha256": sha256(icc)})
        else:
            image = image.convert("RGB")
            operations.append({"operation": "assume_srgb", "embeddedProfile": False})
            if original_mode == "CMYK":
                warnings.append("CMYK source has no ICC profile; Pillow's default RGB conversion may differ from the source viewer.")
        if has_alpha:
            flattened = Image.new("RGB", image.size, background)
            flattened.paste(image, mask=alpha)
            image = flattened
            operations.append({"operation": "flatten_alpha", "background": args.background.lower()})

    if args.crop:
        x, y, width, height = number_list(args.crop, 4, integral=True)
        if x < 0 or y < 0 or width <= 0 or height <= 0 or x + width > image.width or y + height > image.height:
            raise ValueError("Crop must be a nonempty rectangle entirely inside the oriented image")
        image = image.crop((x, y, x + width, y + height))
        operations.append({"operation": "crop", "box": {"x": x, "y": y, "width": width, "height": height}})

    if args.rotate % 360:
        before = list(image.size)
        image = image.rotate(args.rotate, resample=Image.Resampling.BICUBIC,
                             expand=True, fillcolor=background)
        operations.append({"operation": "rotate", "degreesCounterclockwise": args.rotate,
                           "fromSize": before, "toSize": list(image.size), "resampling": "bicubic"})

    if args.quad:
        coordinates = number_list(args.quad, 8)
        corners = list(zip(coordinates[0::2], coordinates[1::2]))
        validate_quad(corners, image.size)
        size = tuple(number_list(args.rectified_size, 2, integral=True))
        if min(size) < 2:
            raise ValueError("Perspective output dimensions must each be at least two pixels")
        coefficients = perspective_coefficients(corners, size)
        before = list(image.size)
        image = image.transform(size, Image.Transform.PERSPECTIVE, coefficients,
                                resample=Image.Resampling.BICUBIC, fillcolor=background)
        operations.append({"operation": "perspective_rectification", "cornersTLTRBRBL": corners,
                           "fromSize": before, "toSize": list(size), "inverseCoefficients": coefficients,
                           "resampling": "bicubic", "reason": args.reason})
        warnings.append("Perspective correction resamples pixels; camera blur, reflections and display moire remain part of the reference.")

    if args.width is not None:
        expected = (args.width, args.height)
        if image.size != expected:
            if not args.resize:
                raise ValueError(f"Reference is {image.width}x{image.height}, expected {args.width}x{args.height}. "
                                 "No implicit resizing is allowed. Correct the declared viewport/DPR or explicitly calibrate with --resize --reason.")
            before = list(image.size)
            aspect_changed = abs(image.width / image.height - args.width / args.height) > 1e-9
            image = image.resize(expected, Image.Resampling.LANCZOS)
            operations.append({"operation": "resize", "fromSize": before, "toSize": list(expected),
                               "resampling": "lanczos", "aspectRatioChanged": aspect_changed, "reason": args.reason})
            if aspect_changed:
                warnings.append("Explicit resize changed the aspect ratio; justify calibration from capture evidence, never from candidate alignment.")

    encoded = BytesIO()
    image.save(encoded, format="PNG", optimize=False)
    normalized = encoded.getvalue()
    if args.source_type == "photo":
        warnings.append("A screen photograph is not a lossless browser screenshot; report unremovable lighting, blur, perspective and moire differences honestly.")
    manifest = {
        "schemaVersion": 1,
        "tool": "pixel-perfect/prepare",
        "createdAt": datetime.now(timezone.utc).isoformat(),
        "pillowVersion": PILLOW_VERSION,
        "source": {"path": str(source_path), "sha256": sha256(raw), "bytes": len(raw),
                   "format": original_format, "mode": original_mode,
                   "width": original_size[0], "height": original_size[1]},
        "output": {"path": str(output_path), "sha256": sha256(normalized), "bytes": len(normalized),
                   "format": "PNG", "width": image.width, "height": image.height,
                   "colorSpace": "sRGB", "alpha": False},
        "declared": {"deviceScaleFactor": args.dpr, "sourceType": args.source_type,
                     "expectedPixelWidth": args.width, "expectedPixelHeight": args.height,
                     "cssWidth": image.width / args.dpr, "cssHeight": image.height / args.dpr,
                     "reason": args.reason or None},
        "coordinateSpace": "Physical pixels; EXIF orientation, crop, rotation, perspective, then optional explicit resize",
        "operations": operations,
        "warnings": warnings,
        "candidateUsedForAlignment": False,
    }
    atomic_write(output_path, normalized)
    atomic_write(manifest_path, (json.dumps(manifest, ensure_ascii=False, indent=2) + "\n").encode("utf-8"))
    return {"image": str(output_path), "calibration": str(manifest_path), **manifest}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--input", required=True, help="Local source PNG/JPG; never modified")
    parser.add_argument("--output", required=True, help="New normalized PNG path")
    parser.add_argument("--width", type=int, help="Expected final physical pixel width; validates without resizing")
    parser.add_argument("--height", type=int, help="Expected final physical pixel height; validates without resizing")
    parser.add_argument("--dpr", type=float, default=1, help="Declared device-pixel ratio, for calibration metadata")
    parser.add_argument("--source-type", choices=("screenshot", "photo", "ai-design"), default="screenshot")
    parser.add_argument("--mpo-primary", action="store_true", help="Use only frame zero of a multi-picture JPEG photo")
    parser.add_argument("--crop", help="Explicit x,y,width,height crop after EXIF orientation")
    parser.add_argument("--rotate", type=float, default=0, help="Explicit counterclockwise degrees; expands canvas")
    parser.add_argument("--quad", help="Eight physical coordinates in TL,TR,BR,BL order after crop/rotation")
    parser.add_argument("--rectified-size", help="Explicit width,height for perspective output")
    parser.add_argument("--resize", action="store_true", help="Explicitly permit resize to --width/--height; requires --reason")
    parser.add_argument("--reason", default="", help="Capture/calibration evidence for geometric transforms")
    parser.add_argument("--background", default="#ffffff", help="Opaque #RRGGBB for alpha and exposed rotation edges")
    parser.add_argument("--overwrite", action="store_true", help="Explicitly replace an unsealed normalized output; never the source")
    args = parser.parse_args()
    try:
        print(json.dumps(prepare(args), ensure_ascii=False, indent=2))
        return 0
    except (OSError, ValueError, Image.DecompressionBombError) as exc:
        print(f"prepare: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
