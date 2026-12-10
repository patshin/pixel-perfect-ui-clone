"""Fetch two credited photo originals and replay calibration/local field reading in a new directory."""
import argparse,json,hashlib,subprocess,urllib.request
from pathlib import Path

p=argparse.ArgumentParser(description=__doc__)
p.add_argument("--pph",type=Path,required=True);p.add_argument("--out",type=Path,required=True)
a=p.parse_args();a.out.mkdir(parents=True,exist_ok=False)
m=json.loads((Path(__file__).parent/"records/tablet-sources.json").read_text())
for key,s in m["sources"].items():
    req=urllib.request.Request(s["originalUrl"],headers={"User-Agent":"pixel-perfect-ui-clone benchmark/1.0"})
    with urllib.request.urlopen(req,timeout=40) as response:b=response.read()
    if hashlib.sha256(b).hexdigest()!=s["sha256"]:raise ValueError("Source has changed: "+key)
    (a.out/(key+".jpg")).write_bytes(b)
for key,dev in m["devices"].items():
    xy=dev["cornersTLTRBRBL_originalFramePixels"];w,h=dev["targetPhysicalRaster"];q=a.out/(key+".png")
    commands=["node",str(a.pph),"prepare","--input",str(a.out/(dev["sourceId"]+".jpg")),"--output",str(q),"--source-type","photo",
              "--quad",",".join(str(v) for pt in xy for v in pt),"--rectified-size",f"{w},{h}","--width",str(w),"--height",str(h),
              "--reason","Independently recorded physical screen corners and active panel dimensions"]
    if key=="h01":commands.append("--mpo-primary")
    subprocess.run(commands,check=True)
    plan=a.out/(key+".plan.json");plan.write_text(json.dumps({"fields":[{"id":f["id"],"box":f["box"],"lang":"eng"} for f in dev["fields"]]}))
    subprocess.run(["node",str(a.pph),"read-panel","--input",str(q),"--plan",str(plan),"--out",str(a.out/(key+".read.json"))],check=True)
