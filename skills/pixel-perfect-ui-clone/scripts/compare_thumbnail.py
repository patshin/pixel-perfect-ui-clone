"""Compare two native candidate renders under a previously established thumbnail transform."""
import argparse
import json
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageStat

sys.dont_write_bytecode = True
from inspect_region import digest, opaque_image
from read_panel import bounds


def errors(render, observed, kernel, regions):
    predicted = render.resize(observed.size, kernel)
    diff = ImageChops.difference(predicted, observed)
    values = {"whole": sum(ImageStat.Stat(diff).mean)/3}
    for item in regions:
        crop = diff.crop(bounds(item["box"], observed.size))
        values[item["id"]] = sum(ImageStat.Stat(crop).mean)/3
    return values


def compare(observed, before, after, plan):
    if not plan.get("calibrationEvidence"):
        raise ValueError("Provide the independent transport calibration evidence")
    if before.size != after.size or tuple(plan["nativeSize"]) != before.size:
        raise ValueError("Both native renders must match the independently declared native size")
    w,h = observed.size
    if w>before.width or h>before.height or (w,h)==before.size:
        raise ValueError("Supply a reduced, full-frame observation")
    if abs(h-w*before.height/before.width)>1 and abs(w-h*before.width/before.height)>1:
        raise ValueError("Thumbnail aspect differs from the uncropped native frame")
    regions=plan.get("regions",[])
    ids=[item["id"] for item in regions]
    if not ids or len(ids)!=len(set(ids)) or 'whole' in ids or not all(isinstance(i,str) and i for i in ids):
        raise ValueError("Supply distinct predeclared critical region ids")
    kernels={"lanczos":Image.Resampling.LANCZOS, "box":Image.Resampling.BOX,
             "bilinear":Image.Resampling.BILINEAR, "bicubic":Image.Resampling.BICUBIC}
    if plan["kernel"] not in kernels:
        raise ValueError("Unsupported or undeclared thumbnail kernel")
    scores=[errors(render,observed,kernels[plan["kernel"]],regions) for render in (before,after)]
    differences=[scores[1][key]-value for key,value in scores[0].items()]
    decreased=any(x < -1e-9 for x in differences)
    increased=any(x > 1e-9 for x in differences)
    if decreased and increased:
        decision="mixed"
    elif decreased:
        decision="prefer_proposal"
    elif increased:
        decision="prefer_baseline"
    else:
        decision="tie"
    return {"diagnosticOnly":True,"decision":decision,"metric":"mean absolute RGB error per channel (0–255)",
            "baseline":scores[0],"proposal":scores[1],"kernel":plan["kernel"],"calibrationEvidence":plan["calibrationEvidence"]}


def main():
    p=argparse.ArgumentParser(description=__doc__)
    for name in ["received","baseline","proposal","plan","out"]:
        p.add_argument("--"+name,required=True,type=Path)
    a=p.parse_args()
    plan=json.loads(a.plan.read_text(encoding="utf-8"))
    report=compare(opaque_image(a.received),opaque_image(a.baseline),opaque_image(a.proposal),plan)
    report["hashes"]={name:digest(getattr(a,name)) for name in ["received","baseline","proposal","plan"]}
    a.out.parent.mkdir(parents=True,exist_ok=True)
    with a.out.open("x",encoding="utf-8") as f:
        json.dump(report,f,indent=2,ensure_ascii=False);f.write("\n")
    print(a.out)


if __name__=="__main__":
    try:
        main()
    except (OSError, ValueError, KeyError, TypeError) as error:
        sys.exit(str(error))
