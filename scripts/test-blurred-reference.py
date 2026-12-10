"""Compare the shipped integer peak and subpixel estimator on the same degraded UI edges."""
import importlib.util
import io
import json
import math
import os
import random
import statistics
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

root = Path(__file__).resolve().parents[1]
scripts = Path(os.getenv("INSTALLED_SKILL", root / "skills/pixel-perfect-ui-clone")) / "scripts"


def load(name):
    spec = importlib.util.spec_from_file_location(name, scripts / (name + ".py"))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


old = load("measure")
new = load("inspect_region")


def render_boundary(axis, left, right, coordinate):
    # One device pixel at DPR 8 is exactly 1/8 CSS px. Ground truth is drawn
    # independently of the estimator and shared by both measurements.
    hi = Image.new("RGB", (384, 128), left)
    ImageDraw.Draw(hi).rectangle((int(coordinate * 8), 0, 383, 127), fill=right)
    observed = hi.resize((48, 16), Image.Resampling.BOX)
    return observed if axis == "x" else observed.transpose(Image.Transpose.TRANSPOSE)


def jpeg(image):
    buf = io.BytesIO()
    image.save(buf, format="JPEG", quality=72)
    buf.seek(0)
    return Image.open(buf).convert("RGB")


def quantile(values, fraction):
    return sorted(values)[math.ceil(len(values)*fraction)-1]


def geometry():
    rng = random.Random(1209)
    scores = {}
    colors = [("#141b25", "#e6edee"), ("#fcf7ec", "#57335a"), ("#d93b42", "#246f92")]
    for kind in ["clean", "gaussian", "gaussian+jpeg"]:
        prior, revised, misses = [], [], 0
        for axis in ["x", "y"]:
            for start, end in colors:
                for phase in range(8):
                    coord = rng.choice([17, 21, 26, 30]) + phase/8
                    im = render_boundary(axis, start, end, coord)
                    if kind != "clean":
                        im = im.filter(ImageFilter.GaussianBlur(rng.choice([0.7, 1.4, 2.1])))
                    if kind == "gaussian+jpeg":
                        im = jpeg(im)
                    base = old.edge_projections(im)[axis]["peaks"][0]["coordinate"]
                    sub = new.straight_edge(im, axis, 0)
                    if "coordinate" in sub:
                        prior.append(abs(base - coord))
                        revised.append(abs(sub["coordinate"] - coord))
                    else:
                        misses += 1
        scores[kind] = {"attempted":len(prior)+misses, "resolved":len(prior), "unresolved":misses}
        for name, items in [("integerPeak",prior), ("subpixel",revised)]:
            scores[kind][name] = {"meanAbsoluteErrorPx":round(statistics.mean(items),5),
                                  "p95AbsoluteErrorPx":round(quantile(items,.95),5)}
    # Check that large mistakes cannot be hidden behind a low median error.
    assert scores["clean"]["resolved"] == 48
    assert scores["gaussian"]["resolved"] == 48
    assert scores["gaussian"]["subpixel"]["p95AbsoluteErrorPx"] < .12
    assert scores["gaussian+jpeg"]["resolved"] >= 36
    assert scores["gaussian+jpeg"]["subpixel"]["meanAbsoluteErrorPx"] < scores["gaussian+jpeg"]["integerPeak"]["meanAbsoluteErrorPx"]
    assert scores["clean"]["subpixel"]["meanAbsoluteErrorPx"] < scores["clean"]["integerPeak"]["meanAbsoluteErrorPx"]
    return scores


def controls():
    flat = Image.new("RGB", (48,16), "white")
    stripe = flat.copy()
    ImageDraw.Draw(stripe).rectangle((10,0,22,15), fill="black")
    shelf = Image.new("RGB", flat.size, "black")
    d = ImageDraw.Draw(shelf)
    d.rectangle((12,0,47,15),fill="#777777")
    d.rectangle((28,0,47,15),fill="white")
    slant=flat.copy()
    ImageDraw.Draw(slant).polygon([(12,0),(47,0),(47,15),(25,15)],fill="black")
    items={"flat":flat, "isolated stripe":stripe,"two-step boundary":shelf,"slanted edge":slant}
    result = {name:new.straight_edge(image, "x", 0)["status"] for name,image in items.items()}
    assert set(result.values()) == {"unresolved"}
    return result



def readbacks(folder):
    groups = json.loads((folder / "labels.json").read_text())
    checks = {}
    with tempfile.TemporaryDirectory() as temp:
        working = Path(temp)
        for i, labels in enumerate(groups):
            source = Image.open(folder / f"source-{i}.png").convert("RGB")
            # The full screenshot includes the application around the text. The
            # ground truth coordinates refer to CSS pixels at DPR 2.
            for variant, factor, radius, bound in [
                    ("mild", 2, .65, 4), ("blurred", 4, 1.3, 4), ("collapsed", 24, 2, 12)]:
                image = source.resize((source.width//factor, source.height//factor), Image.Resampling.BOX)
                if variant == "collapsed":
                    # Isolate the original field before extreme downsampling to avoid
                    # rounding a fractional page-space bounding box.
                    image = source.crop((32,32,272,104)).resize((10,3),Image.Resampling.BOX)
                    x,y,w,h = 0,0,10,3
                else:
                    x,y,w,h = (v//factor for v in (32,32,240,72))
                image.filter(ImageFilter.GaussianBlur(radius)).save(working/"observed.png")
                plan = {"blurRadii":[0,.65,1.3,2], "maxChannelError":bound, "candidates":[
                    {"value":v,"image":str((folder/f"label-{i}-{j}.png").resolve())}
                    for j,v in enumerate(labels[:-1])]}
                planfile=working/"candidates.json"
                planfile.write_text(json.dumps(plan))
                out=working/f"{i}-{variant}"
                args=["node",str(scripts/"pph.mjs"),"inspect-region","--input",str(working/"observed.png"),
                      "--region",f"{x},{y},{w},{h}","--candidates",str(planfile),"--out",str(out)]
                data=json.loads(subprocess.check_output(args))["readback"]
                checks[f"{i}-{variant}"]={"status":data["status"],"compatible":data["compatible"]}
                if variant != "collapsed":
                    assert data["compatible"] == [labels[0]], (i, variant, data)
                else:
                    assert len(data["compatible"]) > 1, (i, variant, data)
                if variant == "mild":
                    tile = Image.open(working/"observed.png").crop((x,y,x+w,y+h))
                    plan.pop("maxChannelError")
                    planfile.write_text(json.dumps(plan))
                    assert new.candidate_check(tile,planfile)["status"] == "rank_only"
                    plan["maxChannelError"]=bound
                    plan["candidates"]=plan["candidates"][1:]
                    planfile.write_text(json.dumps(plan))
                    absent=new.candidate_check(tile,planfile)
                    assert absent["status"] == "unresolved" and not absent["compatible"]
                    checks[f"{i}-truth-omitted"]=absent["status"]
    return checks


if __name__ == "__main__":
    report = {"geometry":geometry(), "negativeControls":controls()}
    if len(sys.argv) == 2:
        report["chromiumReadbacks"] = readbacks(Path(sys.argv[1]))
    print(json.dumps(report, ensure_ascii=False, indent=2))
