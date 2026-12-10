"""Collect diagnostic local OCR readings and repeated horizontal ruling measurements."""
import argparse
import csv
import hashlib
import io
import itertools
import json
import math
import re
import shutil
import statistics
import subprocess
import sys
import unicodedata
from collections import Counter
from pathlib import Path

from PIL import Image, ImageOps

sys.dont_write_bytecode = True
from inspect_region import opaque_image


def bounds(box, size):
    if not isinstance(box, list) or len(box) != 4 or not all(type(v) is int for v in box):
        raise ValueError("box must be integer physical [left, top, right, bottom]")
    x, y, r, b = box
    if not (0 <= x < r <= size[0] and 0 <= y < b <= size[1]):
        raise ValueError("box outside observed image")
    return tuple(box)


def horizontal_rules(crop, count, offset):
    """Look for thin stripes present across most columns, then fit one regular row pitch."""
    w, h = crop.size
    if type(count) is not int or not 3 <= count <= 80:
        raise ValueError("Supply an independently counted 3 to 80 repeated rules")
    if w < 8 or h < count*2:
        return {"status": "unresolved", "reason": "insufficient spatial samples"}
    col_count = min(41, w)
    columns = [round(i*(w-1)/(col_count-1)) for i in range(col_count)]
    pixels = crop.load()
    # A line is different from both neighboring fills; a one-way change in
    # background or a glyph confined to a few columns should not dominate.
    radius = max(2, min(5, round(h/count/5)))
    profile = [0.0]*h
    for y in range(radius, h-radius):
        contrasts = []
        for x in columns:
            a, c, b = pixels[x, y-radius], pixels[x,y], pixels[x,y+radius]
            common = [min(abs(v-u),abs(v-z)) if (v-u)*(v-z) > 0 else 0
                      for u,v,z in zip(a,c,b)]
            contrasts.append(max(common))
        profile[y] = statistics.median(contrasts)
    floor = max(3.0, 3.0*statistics.median(profile))
    features = []
    for active, group in itertools.groupby(enumerate(profile), key=lambda pair: pair[1]>=floor):
        if not active:
            continue
        band = list(group)
        if len(band) > max(3,h/count*.3):
            continue
        mass = sum(v for _,v in band)
        features.append((sum((y+.5)*v for y,v in band)/mass, max(v for _,v in band)))
    if len(features) < 3 or len(features) > 3*count+12:
        return {"status":"unresolved", "reason":"insufficient or crowded stripe evidence"}
    centers = [y for y,_ in features]
    lo, hi = h/(count+2), h/max(1,count-2)
    schedules = {}
    for i, a in enumerate(centers):
        for b in centers[i+1:]:
            for gap in range(1,min(4,count-1)+1):
                period = (b-a)/gap
                if not lo <= period <= hi:
                    continue
                # The first observed stripe may be the second logical stripe.
                for first in (a, a-period):
                    if not -period*.15 <= first < period*1.35:
                        continue
                    if first+(count-1)*period > h+period*.15:
                        continue
                    slots = []
                    for k in range(count):
                        target = first+k*period
                        j = min(range(len(centers)), key=lambda j: abs(centers[j]-target))
                        slots.append(j if abs(centers[j]-target) <= max(.85,period*.13) else -1)
                    key = tuple(slots)
                    if key in schedules:
                        continue
                    seen = [(k,centers[j]) for k,j in enumerate(slots) if j>=0]
                    if len(seen) < max(3,math.ceil(.75*count)):
                        continue
                    pitch = statistics.median((y2-y1)/(k2-k1) for (k1,y1),(k2,y2) in itertools.combinations(seen,2))
                    start = statistics.median(y-k*pitch for k,y in seen)
                    residual = max(abs(y-start-k*pitch) for k,y in seen)
                    if residual <= max(.85,pitch*.09):
                        schedules[key] = (len(seen),residual,start,pitch)
    if not schedules:
        return {"status":"unresolved","reason":"no supported regular pitch"}
    ranked = sorted(schedules, key=lambda k:(-schedules[k][0],schedules[k][1]))
    best = ranked[0]
    n, residual, start, pitch = schedules[best]
    if len(ranked)>1:
        other = schedules[ranked[1]]
        if (other[0]==n and other[1] <= residual+.5
                and (abs(start-other[2]) > 1 or abs(pitch-other[3])*(count-1)>1)):
            return {"status":"unresolved","reason":"competing equally supported grids"}
    return {"status":"regular_grid", "observed":n,"pitch":round(pitch,4), "maxResidual":round(residual,4),
            "rows":[{"position":round(offset+(centers[j] if j>=0 else start+k*pitch),4),
                     "evidence":"observed" if j>=0 else "inferred"} for k,j in enumerate(best)]}


def normalized(text):
    # Preserve punctuation, numeric separators and units. Ignore OCR token
    # spacing between CJK characters, not spaces inside numbers or Latin words.
    text = unicodedata.normalize("NFKC", text).replace("−","-").strip()
    return re.sub(r"(?<=[\u3400-\u9fff])\s+(?=[\u3400-\u9fff])", "", text)


def reading_view(tile, scale, contrast):
    gray = tile.convert("L")
    if statistics.median(list(gray.crop((0,0,gray.width,1)).getdata())) < 110:
        gray = ImageOps.invert(gray)
    if contrast:
        gray = ImageOps.autocontrast(gray, cutoff=0)
    gray = gray.resize((gray.width*scale,gray.height*scale), Image.Resampling.LANCZOS)
    return ImageOps.expand(gray, border=max(8,2*scale),fill=255)


def recognize(images, language, psm, executable, numeric=False):
    data = io.BytesIO()
    images[0].save(data, format="TIFF",save_all=True,append_images=images[1:],compression="tiff_deflate")
    command = [executable, "stdin", "stdout", "-l",language, "--psm",str(psm), "-c","tessedit_create_tsv=1"]
    if numeric:
        command.extend(["-c","tessedit_char_whitelist=0123456789.,+−-%‰bpBP万亿千件户笔天年月"])
    proc = subprocess.run(command,input=data.getvalue(),capture_output=True,timeout=90)
    if proc.returncode or b"Failed loading language" in proc.stderr:
        raise ValueError("Tesseract language/runtime unavailable: "+proc.stderr.decode(errors="replace")[-400:])
    rows = [[] for _ in images]
    for row in csv.DictReader(io.StringIO(proc.stdout.decode("utf-8")),delimiter="\t",quoting=csv.QUOTE_NONE):
        if row["level"]=="5" and row["text"].strip():
            rows[int(row["page_num"])-1].append(row["text"])
    return [normalized(" ".join(words)) for words in rows]


def read_fields(image, fields):
    executable = shutil.which("tesseract")
    if not executable:
        return {f["id"]:{"status":"unavailable","reason":"local Tesseract missing"} for f in fields}
    results = {}
    for language, kind in sorted({(f.get("lang","eng"),f.get("kind","text")) for f in fields}):
        if kind not in ("number","text"):
            raise ValueError("Field kind must be number or text")
        if not re.fullmatch(r"[A-Za-z0-9_]+(?:\+[A-Za-z0-9_]+)*",language):
            raise ValueError("Invalid local OCR language name")
        group = [f for f in fields if f.get("lang","eng")==language and f.get("kind","text")==kind]
        crops = [image.crop(bounds(f["box"],image.size)) for f in group]
        if any(c.width*c.height>140000 or max(c.size)>1600 for c in crops):
            raise ValueError("Select a tight single-line OCR crop")
        # Bounded batches keep memory independent of the total number of fields.
        for start in range(0,len(group),8):
            batch=crops[start:start+8]
            try:
                direct = recognize(batch,language,7,executable)
                enlarged = recognize([reading_view(im,3,False) for im in batch],language,7,executable)
                alternate = recognize([reading_view(im,4,True) for im in batch],language,13,executable)
                constrained = (recognize([reading_view(im,4,True) for im in batch],language,7,executable,True)
                               if kind == "number" else [None]*len(batch))
            except (ValueError, subprocess.TimeoutExpired) as exc:
                for f in group[start:start+8]:
                    results[f["id"]]={"status":"unavailable","reason":str(exc)}
                continue
            for f,a,b,c,d in zip(group[start:start+8],direct,enlarged,alternate,constrained):
                votes=Counter(x for x in (a,b,c) if x)
                best, support=votes.most_common(1)[0] if votes else ("",0)
                if kind == "number":
                    # Constrain only fields whose independently known semantic type is numeric.
                    # A whitelist alone is never sufficient to turn an uncertain glyph into a fact.
                    grammar = r"[+-]?(?:[0-9]+(?:[.,][0-9]+)*|[.][0-9]+)(?: ?(?:%|‰|[bB][pP]|[万亿千件户笔天年月]+))?"
                    candidates = Counter(s for s in (a,b,c,d) if s and re.fullmatch(grammar,s))
                    best, support = candidates.most_common(1)[0] if candidates else ("",0)
                    if len(candidates)>1 and candidates.most_common(2)[1][1] == support:
                        support = 0
                status = "agreement" if support>=2 else "review"
                results[f["id"]]={"status":status,"reading":best if status=="agreement" else None,
                                  "rawSinglePass":a, "enlargedLine":b, "enlargedRawLine":c, "numericCrop":d}
    return results


def run(image, plan):
    fields=plan.get("fields",[])
    grids=plan.get("grids",[])
    if not fields and not grids:
        raise ValueError("Define fields or grids")
    ids=[item["id"] for item in [*fields,*grids]]
    if not all(isinstance(i,str) and i for i in ids) or len(ids)!=len(set(ids)):
        raise ValueError("Supply distinct non-empty region ids")
    for item in [*fields,*grids]:
        bounds(item["box"],image.size)
    grid_results={}
    for g in grids:
        box=bounds(g["box"],image.size)
        grid_results[g["id"]]=horizontal_rules(image.crop(box),g["count"],box[1])
    return {"diagnosticOnly":True,"units":"observed physical pixels","fields":read_fields(image,fields) if fields else {},
            "grids":grid_results}


def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--input",type=Path,required=True)
    ap.add_argument("--plan",type=Path,required=True)
    ap.add_argument("--out",type=Path,required=True,help="new JSON output file")
    args=ap.parse_args()
    result=run(opaque_image(args.input),json.loads(args.plan.read_text(encoding="utf-8")))
    result["inputSha256"]=hashlib.sha256(args.input.read_bytes()).hexdigest()
    result["planSha256"]=hashlib.sha256(args.plan.read_bytes()).hexdigest()
    args.out.parent.mkdir(parents=True,exist_ok=True)
    with args.out.open("x",encoding="utf-8") as handle:
        json.dump(result,handle,indent=2,ensure_ascii=False)
        handle.write("\n")
    print(args.out)


if __name__=="__main__":
    try:
        main()
    except (OSError, ValueError, KeyError, TypeError) as exc:
        sys.exit(str(exc))
