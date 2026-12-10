"""Small regression checks for row ambiguity, missing OCR and explicit photo-frame selection."""
import hashlib
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path
from unittest.mock import patch
from PIL import Image, ImageDraw
case=Path(__file__).resolve().parent
skill=Path(os.environ.get("INSTALLED_SKILL",case.parents[2]/"skills/pixel-perfect-ui-clone"))
sys.dont_write_bytecode=True
sys.path.insert(0,str(skill/"scripts"))
import read_panel
pph=skill/"scripts/pph.mjs"
def call(*args):
    return subprocess.run(["node",str(pph),*map(str,args)],capture_output=True)
im=Image.new("RGB",(80,100),"white")
assert read_panel.horizontal_rules(im,5,0)["status"]=="unresolved"
d=ImageDraw.Draw(im)
for y in (10,30,70,90):d.line((0,y,79,y),fill="#aebfc1",width=1)
g=read_panel.horizontal_rules(im,5,0);assert g["observed"]==4 and g["rows"][2]["evidence"]=="inferred",g
with patch("read_panel.shutil.which",return_value=None):
    r=read_panel.run(im,{"fields":[{"id":"f","box":[1,1,40,20]}],"grids":[{"id":"g","box":[0,0,80,100],"count":5}]})
    assert r["fields"]["f"]["status"]=="unavailable" and r["grids"]["g"]["observed"]==4
with tempfile.TemporaryDirectory() as tmp:
    root=Path(tmp);src=root/"phone.jpg";out=root/"prepared.png"
    Image.new("RGB",(40,30),"ivory").save(src,format="MPO",save_all=True,append_images=[Image.new("RGB",(20,15),"black")])
    before=hashlib.sha256(src.read_bytes()).hexdigest()
    assert call("prepare","--input",src,"--output",out,"--source-type","photo").returncode!=0
    good=call("prepare","--input",src,"--output",out,"--mpo-primary","--source-type","photo");assert good.returncode==0,good.stderr
    m=json.loads((root/"prepared.calibration.json").read_text())
    assert m["operations"][0]=={"operation":"select_mpo_primary","frameIndex":0,"frames":2,"otherFramesUsed":False}
    assert m["source"]["sha256"]==before and hashlib.sha256(src.read_bytes()).hexdigest()==before
    assert Image.open(out).size==(40,30)
print("PASS: blank grid, missing observed row, missing OCR, explicit MPO selection, frame provenance and input preservation")
