"""Re-measure six public archive members. Run in an empty directory with --pph PATH."""
import argparse
import hashlib
import json
import os
import platform
import subprocess
import urllib.request
import zipfile
from pathlib import Path

import numpy as np
import PIL
from PIL import Image, JpegImagePlugin

RELEASE = "https://github.com/matchalatteguy/FaintMark/releases/tag/evidence-2026-10-07"
ZIP_URL = RELEASE.replace("/tag/", "/download/") + "/evidence-2026-10-07.zip"
ZIP_SHA = "327232ee163bc07d282578d53f0962e83c2475e2d5d1259767452c8622d395d9"
MANIFEST_URL = ("https://raw.githubusercontent.com/matchalatteguy/FaintMark/"
                "f303cd4cf2857e252533711d8c54196c72c3a210/docs/evidence-2026-10-07.json")
MANIFEST_SHA = "7ca6eb2107a7e4a4ce7017d732268c5bb41eeb949d2f29aa9992fcacb3eed050"
MEMBERS = {
    "sunset": {
        "source": "hard.jpg", "WeChat": "received/wechat-hard.JPG",
        "WhatsApp": "received/whatsapp-hard.jpeg",
    },
    "portrait": {
        "source": "portrait.jpg", "WeChat": "received/wechat-portrait.JPG",
        "WhatsApp": "received/whatsapp-portrait.jpeg",
    },
}
ANCHORS = [("quarter", 4), ("center", 8), ("three_quarters", 12)]


def sha(data):
    return hashlib.sha256(data).hexdigest()


def download_checked(filename, url, expected):
    path = Path(filename)
    if not path.exists():
        req = urllib.request.Request(url, headers={"User-Agent": "PPH-public-evidence"})
        with urllib.request.urlopen(req, timeout=90) as response:
            data = response.read()
        if sha(data) != expected:
            raise ValueError(f"Unexpected download for {filename}")
        path.write_bytes(data)
    if sha(path.read_bytes()) != expected:
        raise ValueError(f"Digest mismatch for {filename}")
    return path


def dump(path, value):
    Path(path).write_text(json.dumps(value, ensure_ascii=False, indent=2, allow_nan=False) + "\n")


def region_plan(w, h):
    boxes, centers = [], []
    for name, c in ANCHORS:
        left, top = ((c-1)*w//16, (c-1)*h//16)
        right, bottom = ((c+1)*w//16, (c+1)*h//16)
        boxes.append(dict(id=name,x=left,y=top,width=right-left,height=bottom-top))
        centers.append((c*w//16, c*h//16))
    return boxes, centers


def run_skill(pph, args):
    result = subprocess.run(["node", str(pph), *args], capture_output=True, text=True, check=True)
    return json.loads(result.stdout)


def probe_file(pph, pack, name, route, member, row, marker):
    path = Path("artifacts") / name / route.lower()
    path.mkdir(parents=True, exist_ok=True)
    raw = pack.read(member)
    if len(raw) != row["bytes"]:
        raise ValueError(f"Manifest size mismatch {member}")
    src = path / "input.jpg"
    src.write_bytes(raw)
    out = path / "native.png"
    roi_file = path / "regions.json"
    with Image.open(src) as im:
        w,h = im.size
        if list(im.size) != row["pixels"]:
            raise ValueError(f"Manifest dimensions mismatch {member}")
        tables = {str(key): value for key, value in sorted(im.quantization.items())}
        sampling = {0:"4:4:4", 1:"4:2:2", 2:"4:2:0"}[JpegImagePlugin.get_sampling(im)]
    regions, centers = region_plan(w, h)
    dump(roi_file, regions)
    args = ["prepare", "--input", str(src), "--output", str(out), "--width", str(w),
            "--height", str(h), "--source-type", "photo", "--dpr", "1"]
    prepared = run_skill(pph, args)
    pargs = ["measure", "--input", str(out), "--out", str(path / "measure"),
             "--grid", "400", "--points", ";".join(f"{x},{y}" for x,y in centers),
             "--regions", str(roi_file)]
    run_skill(pph, pargs)
    measured = json.loads((path / "measure" / "measure.json").read_text())
    if prepared["output"]["sha256"] != measured["image"]["sha256"]:
        raise ValueError("Prepared image digest differs from measured image")
    print(f"{name} {route} {w}x{h} {len(raw)} bytes measured", flush=True)
    return {
        "member":member, "manifestKind":row["kind"], "markerIdInUpstreamManifest":marker,
        "sha256":sha(raw),"bytes":len(raw),"nativeDimensions":[w,h],
        "widthOverHeight":round(w/h, 8),"chromaSubsampling":sampling,
        "jpegQuantizationTableMeans":{k:round(float(np.mean(t)),4) for k,t in tables.items()},
        "jpegQuantizationTableSHA256":{k:sha(bytes(t)) for k,t in tables.items()},
        "preparedPixelFileSha256":measured["image"]["sha256"],
        "preparationOperations":prepared["operations"],
        "fixedRegionsObservedPixels":regions,
        "observedCenterSamples":[{k:p[k] for k in ("x","y","rgb","median5x5Rgb")} for p in measured["points"]],
        "skillCommands":[args,pargs],
    }


def compare(name, route, source, received):
    base = Path("artifacts") / name
    with Image.open(base / "source" / "native.png") as im, Image.open(base / route.lower() / "native.png") as rx:
        size = rx.size
        reference = im.resize(size, Image.Resampling.LANCZOS)
        results = []
        for box in received["fixedRegionsObservedPixels"]:
            x,y,w,h = [box[k] for k in ("x","y","width","height")]
            limits = (x,y,x+w,y+h)
            a,b = (np.asarray(img.crop(limits), dtype=np.float64) for img in (reference,rx))
            delta = b-a
            # Independent per-box center of contrast. No translation search, alignment, or correction.
            def contrast_center(arr):
                gray = arr @ np.array([0.2126,0.7152,0.0722])
                gy,gx = np.gradient(gray)
                energy = np.hypot(gy,gx)
                total = energy.sum()
                if total == 0: return None
                return np.array([(energy.sum(axis=0) * np.arange(w)).sum(),
                                 (energy.sum(axis=1) * np.arange(h)).sum()])/total
            ca,cb = contrast_center(a),contrast_center(b)
            results.append({
                "id":box["id"],"physicalPixels":w*h,
                "rgbMeanAbsoluteError8bit":round(float(np.abs(delta).mean()),4),
                "meanReceivedMinusSourceRGB":[round(float(v),4) for v in delta.mean(axis=(0,1))],
                "contrastCentroidDeltaReceivedPx":None if ca is None or cb is None else [round(float(v),4) for v in cb-ca],
            })
    sw,sh=source["nativeDimensions"]
    rw,rh=received["nativeDimensions"]
    return {
        "subject":name,"route":route,"widthScale":round(rw/sw,9),"heightScale":round(rh/sh,9),
        "aspectRatioRelativeChangePercent":round(((rw/rh)/(sw/sh)-1)*100,6),
        "receivedPercentOfOriginalBytes":round(100*received["bytes"]/source["bytes"],5),
        "regions":results,
    }


def main():
    parser=argparse.ArgumentParser(__doc__)
    parser.add_argument("--pph", type=Path, required=True)
    pph=parser.parse_args().pph.resolve()
    archive=download_checked("source.zip",ZIP_URL,ZIP_SHA)
    manifest=download_checked("upstream-manifest.json", MANIFEST_URL, MANIFEST_SHA)
    rows={x["file"]:x for x in json.loads(manifest.read_text())["files"]}
    samples,comparisons={},[]
    with zipfile.ZipFile(archive) as pack:
        for subject,routes in MEMBERS.items():
            samples[subject]={}
            sent_meta=json.loads(pack.read(f"marked-{Path(routes['source']).stem}.json"))
            ids={r["recipient"]:r["id"] for r in sent_meta["copies"]}
            for route,member in routes.items():
                row=rows[member]
                if route != "source":
                    assert row["recipient"]==route.lower() and row["same_image"] is True
                    assert row["id"]==ids[route.lower()] and row["kind"]=="received file"
                samples[subject][route]=probe_file(pph,pack,subject,route,member,row,row.get("id"))
            for route in ("WeChat","WhatsApp"):
                comparisons.append(compare(subject,route,samples[subject]["source"],samples[subject][route]))
    receipt={
        "title":"Public CC0 photo originals and app-received files measured locally",
        "source":{
            "publication":"https://pypi.org/project/faintmark/","release":RELEASE,"releaseDate":"2026-10-07",
            "archiveUrl":ZIP_URL,"archiveSha256":ZIP_SHA,"manifestUrl":MANIFEST_URL,"manifestSha256":MANIFEST_SHA,
            "memberSourceList":"received/SOURCES.txt", "sourceUrls":{
                "sunset":"https://commons.wikimedia.org/wiki/File:Sun_Sunset_Sky.jpg",
                "portrait":"https://commons.wikimedia.org/wiki/File:Stockholm_man_with_headphones_(Unsplash).jpg"},
            "provenance":"The publisher documents sending the per-recipient watermarked copies at default photo quality and collecting the received files. This is an independent remeasurement of their archived bytes. The original sending/receiving sessions were not witnessed here."
        },
        "sampleCounts":{"sourceImages":2,"WeChatReceived":2,"WhatsAppReceived":2,"independentUIExamples":0},
        "reproduction":{
            "script":"reproduce.py","scriptSha256":sha(Path(__file__).read_bytes()),
            "command":"python reproduce.py --pph /path/to/installed/skills/pixel-perfect-ui-clone/scripts/pph.mjs",
            "skillRepository":"https://github.com/patshin/pixel-perfect-ui-clone",
            "skillCommit":"1b37d5fabcc95ae64365a43da1ccdb9bf6f6a41d",
            "instrumentHashes":{n:sha((pph.parent/n).read_bytes()) for n in ("pph.mjs","runtime.mjs","prepare.py","measure.py")},
            "python":platform.python_version(),"pillow":PIL.__version__,"numpy":np.__version__,
            "node":subprocess.check_output(["node","--version"],text=True).strip()
        },
        "metricDefinitions":{
            "coordinates":"Source-image physical pixels and received-image physical pixels. DPR 1 is a helper convention; no CSS viewport is observed.",
            "preparation":"Prepare preserved native dimensions. Color handling uses the source ICC profile when present, and assumes sRGB otherwise.",
            "fixedRegions":"Three fixed diagonal squares in fractional image coordinates. Centers at (1/4,1/4), (1/2,1/2), (3/4,3/4); each spans 1/8 of image width and 1/8 of image height. Independently floor all bounds and centers in each native raster. Units are physical pixels.",
            "colorComparison":"For this separate diagnostic only, the prepared unwatermarked source is downsampled with Pillow LANCZOS to the exact independent file dimensions of each recipient. Read every received pixel in each predetermined corresponding region. Mean absolute error averages all three 8-bit sRGB channels equally. Signed channel change is received minus resampled source. No fitted alignment, denoise or image shift.",
            "contrastCentroid":"In each fixed crop compute the center of gradient magnitude from sRGB-weighted luminance (0.2126,0.7152,0.0722). The statistic measures change in the distribution of contrast within the crop after the full route. It is sensitive to compression, color, watermarking and resampling. It does not estimate UI boundary displacement."
        },
        "files":samples,"pairedMeasurements":comparisons,
        "conclusions":[
            "The archived JPEG files for both WeChat receipts and both WhatsApp receipts are smaller in bytes and dimensions than their corresponding CC0 photographic originals. All four receipts are 4:2:0, while the originals are 4:4:4.",
            "The currently installed public skill successfully prepared and measured all six native inputs with fixed points and regions. The route-level pixel differences in these photos quantify differences for these particular archived observations.",
        ],
        "limits":[
            "The publisher's pre-send JPEGs bearing the distinct per-route watermark IDs are absent from this release. Size and color changes from each unmarked source to each receipt include watermarking, resizing, JPEG encoding and metadata/color handling. They cannot isolate the app codec or compare platform quality causally.",
            "Photo texture and contrast centroids do not validate a UI component's geometry, text, numeric punctuation, CSS accuracy, OCR or reconstruction success. The sample does not estimate any population success rate, app setting policy or current codec behavior.",
            "The publisher documents default photo quality on 7 October 2026; the sender/receiver client versions and concrete device settings are unverified here. Screenshots of chat conversations were excluded.",
        ]
    }
    dump("receipts.json",receipt)


if __name__=="__main__":
    main()
