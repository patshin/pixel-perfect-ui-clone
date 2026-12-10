"""Check guarded proposals on recorded Matrix receipts, including conflicting regional changes."""
import json, os, sys
from pathlib import Path
from PIL import Image, ImageOps, ImageChops

case=Path(__file__).resolve().parent
skill=Path(os.environ.get("INSTALLED_SKILL",case.parents[2]/"skills/pixel-perfect-ui-clone"))
sys.dont_write_bytecode=True
sys.path.insert(0,str(skill/"scripts"))
from compare_thumbnail import compare

def shift_area(im,box,amount):
    ans=im.copy()
    ans.paste(ImageChops.offset(im.crop(tuple(box)),0,amount),tuple(box))
    return ans

def main():
    examples=[]
    for num in [3,5,6]:
        name=f"page-{num:02}"
        gold=json.loads((case/"samples"/(name+".json")).read_text())
        with Image.open(case/"samples"/(name+".png")) as src:native=src.convert("RGB")
        raw={g["id"]:g["box"] for g in gold["grids"]}
        mild=shift_area(native,raw["table"],1);large=shift_area(native,raw["table"],4)
        swap=shift_area(native,raw["chart"],4)
        for size in [480,800]:
            with Image.open(case/"samples"/f"{name}-{size}.png") as s:obs=s.convert("RGB")
            sx,sy=obs.width/native.width,obs.height/native.height
            regs=[{"id":k,"box":[round(x*sx),round(y*sy),round(r*sx),round(b*sy)]} for k,(x,y,r,b) in raw.items()]
            plan={"nativeSize":list(native.size),"kernel":"lanczos","calibrationEvidence":"page-01 and page-02 receipts","regions":regs}
            for test,b,a,want in [("stronger",large,mild,"prefer_proposal"),("reverse",mild,large,"prefer_baseline"),("tie",mild,mild,"tie"),("tradeoff",mild,swap,"mixed")]:
                result=compare(obs,b,a,plan)
                examples.append({"page":name,"width":size,"scenario":test,"expected":want,"actual":result["decision"]})
    print(json.dumps(examples,indent=2))
    assert all(x['actual']==x['expected'] for x in examples)
if __name__=="__main__":main()
