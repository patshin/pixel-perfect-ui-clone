"""Score frozen panel crops. The analyzer receives regions and counts, never the truth strings or positions."""
import argparse, hashlib, importlib.util, json, math, os, re, statistics, subprocess, sys
from pathlib import Path
from PIL import Image
from concurrent.futures import ThreadPoolExecutor

def module(name, filename):
    spec=importlib.util.spec_from_file_location(name, filename)
    m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m);return m

def main():
    ap=argparse.ArgumentParser();ap.add_argument('skill',type=Path);ap.add_argument('source',type=Path)
    ap.add_argument('delivery',type=Path);ap.add_argument('out',type=Path)
    ap.add_argument('--check-frozen',action='store_true',help='Check the four published holdout pages against their recorded input hashes and geometry targets.')
    ap.add_argument('--split',choices=['development','holdout'],required=True);args=ap.parse_args();args.out.mkdir(parents=True,exist_ok=True)
    scripts=args.skill.resolve()/'scripts'
    sys.path.insert(0,str(scripts)); prev=module('measure',scripts/'measure.py');new=module('read_panel',scripts/'read_panel.py')
    cases=[]
    for path in sorted(args.source.glob('page-*.json')):
        d=json.loads(path.read_text())
        if d['split']==args.split:
            for name in ['native','800','480']:
                p=args.source/(d['id']+'.png') if name=='native' else args.delivery/(d['id']+'-'+name+'.png')
                cases.append((d,name,p))
    if not cases:
        raise ValueError("No matching calibration or holdout cases")
    def evaluate(item):
        d,kind,imagepath=item;im=Image.open(imagepath).convert('RGB'); sx=im.width/d['viewport'][0];sy=im.height/d['viewport'][1]
        def transform(box):
            x,y,r,b=box
            return [math.floor(x*sx),math.floor(y*sy),min(im.width,math.ceil(r*sx)),min(im.height,math.ceil(b*sy))]
        stem=d['id']+'-'+kind
        plan={'fields':[{'id':f['id'],'box':transform(f['box']),'kind':f['kind'],'lang':'chi_sim+eng' if f['kind']=='text' else 'eng'} for f in d['fields']],
              'grids':[{'id':g['id'],'box':transform(g['box']),'count':g['count']} for g in d['grids']]}
        pf=args.out/(stem+'.plan.json');pf.write_text(json.dumps(plan));rf=args.out/(stem+'.read.json')
        subprocess.run(['node',str(scripts/'pph.mjs'),'read-panel','--input',str(imagepath),'--plan',str(pf),'--out',str(rf)],check=True,stdout=subprocess.DEVNULL)
        result=json.loads(rf.read_text());scores=[]
        unavailable=[(k,v.get('reason')) for k,v in result['fields'].items() if v['status']=='unavailable']
        if unavailable: raise RuntimeError(f'Benchmark OCR unavailable: {unavailable}')
        for f in d['fields']:
            a=result['fields'][f['id']];truth=new.normalized(f['truth']);scores.append({'id':f['id'],'kind':f['kind'],'truth':truth,'before':a.get('rawSinglePass'),'after':a.get('reading'),'status':a['status']})
        grids=[]
        for gold,g in zip(d['grids'],plan['grids']):
            x,y,r,b=g['box'];crop=im.crop((x,y,r,b))
            peaks=prev.edge_projections(crop)['y']['peaks'][:g['count']]
            prior=sorted((p['coordinate']+y)/sy for p in peaks);out=result['grids'][g['id']]
            after=[z['position']/sy if z['evidence']=='observed' else None for z in out.get('rows',[])]
            grids.append({'id':g['id'],'truth':gold['truth'],'before':prior,'after':after,'status':out['status']})
        return {'page':d['id'],'kind':kind,'sha256':hashlib.sha256(imagepath.read_bytes()).hexdigest(),'fields':scores,'grids':grids}
    with ThreadPoolExecutor(max_workers=3) as pool: results=list(pool.map(evaluate,cases))
    (args.out/'trials.json').write_text(json.dumps(results,ensure_ascii=False,indent=2)+'\n')
    summary={}
    for variant in ['native','800','480']:
        chosen=[r for r in results if r['kind']==variant];fields=[f for r in chosen for f in r['fields']]
        detail={}
        for stage in ['before','after']:
            detail[stage]={}
            for k in ['all','text','number','tick']:
                f=[a for a in fields if k=='all' or (a['id'].startswith('tick') if k=='tick' else a['kind']==k and not a['id'].startswith('tick'))]
                detail[stage][k]={'correct':sum(a[stage]==a['truth'] for a in f),'wrong':sum(bool(a[stage]) and a[stage]!=a['truth'] for a in f),'unread':sum(not a[stage] for a in f),'total':len(f)}
            for category in ['table','chart']:
                errors=[];last=[];total=0
                for item in chosen:
                    g=next(g for g in item['grids'] if g['id']==category);total+=len(g['truth'])
                    a=g[stage];b=g['truth']
                    if len(a)!=len(b):continue
                    errors.extend(abs(x-y) for x,y in zip(a,b) if x is not None)
                    if a[-1] is not None:last.append(abs(a[-1]-b[-1]))
                detail[stage][category]={'observed':len(errors),'total':total,'MAE_css_px':round(statistics.mean(errors),3) if errors else None,'lastRowMAE_css_px':round(statistics.mean(last),3) if last else None,'lastRowObserved':len(last)}
        summary[variant]=detail
    (args.out/'summary.json').write_text(json.dumps(summary,indent=2)+'\n')
    if args.check_frozen:
        if args.split != 'holdout':
            raise ValueError('--check-frozen requires the holdout split')
        frozen = json.loads((Path(__file__).parent/'records/trials.json').read_text())
        def sample_hashes(trials):
            return {(r['page'], r['kind']): r['sha256'] for r in trials}
        if sample_hashes(results) != sample_hashes(frozen):
            raise ValueError('Input screenshots or messaging receipts differ from the frozen holdout')
        for route, scores in summary.items():
            before, after = scores['before'], scores['after']
            for region in ('table','chart'):
                measured = after[region]
                if measured['observed'] != measured['total'] or measured['MAE_css_px'] >= 1:
                    raise ValueError(f'{route} {region}: missing rules or mean error exceeded one CSS pixel')
            words = after['all']
            if words['correct'] == 0 or words['wrong'] > before['all']['wrong']:
                raise ValueError(f'{route}: recognition failed or wrong readings increased')
    print(json.dumps(summary,ensure_ascii=False))
if __name__=='__main__':main()
