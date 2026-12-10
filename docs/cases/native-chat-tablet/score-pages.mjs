import fs from 'node:fs/promises';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {loadDependency} from '../../../skills/pixel-perfect-ui-clone/scripts/runtime.mjs';
import {compareImages} from '../../../skills/pixel-perfect-ui-clone/scripts/compare.mjs';

const dir=path.dirname(fileURLToPath(import.meta.url));
const gold=JSON.parse(await fs.readFile(path.join(dir,'samples/page-04.json'),'utf8'));
const ref=path.join(dir,'samples/page-04.png');
const scratch=await fs.mkdtemp(path.join(os.tmpdir(),'panel-score-'));
const {chromium}=await loadDependency('playwright');
const browser=await chromium.launch({executablePath:process.env.PPH_BROWSER_EXECUTABLE});
const scores={browser:browser.version(),viewport:gold.viewport,outputs:{}};
try {
  for(const state of ['before','after','refined']){
    const page=await browser.newPage({viewport:{width:gold.viewport[0],height:gold.viewport[1]},deviceScaleFactor:1});
    await page.route(/^https?:/, route=>route.abort());
    await page.goto(pathToFileURL(path.join(dir,state+'.html')).href);
    await page.evaluate(()=>document.fonts.ready);
    const render=path.join(scratch,state+'.png');
    await page.screenshot({path:render});
    const regions=gold.grids.map(g=>({id:g.id,x:g.box[0],y:g.box[1],width:g.box[2]-g.box[0],height:g.box[3]-g.box[1],critical:true}));
    const result=await compareImages({reference:ref,actual:render,outDir:path.join(scratch,state),regions});
    const elements=await page.evaluate(()=>{
      const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT),texts=[];
      while(walker.nextNode()){
        const node=walker.currentNode;
        if(!node.textContent.trim()||node.parentElement.closest('style,script'))continue;
        const range=document.createRange();range.selectNodeContents(node);
        const b=range.getBoundingClientRect();
        if(b.width&&b.height)texts.push({value:node.textContent.trim(),x:b.left+b.width/2,y:b.top+b.height/2});
      }
      const rows=[...document.querySelectorAll('tbody tr')].map(tr=>tr.getBoundingClientRect().bottom-.5);
      return {texts,rows};
    });
    const norm=s=>s.normalize('NFKC').replaceAll('−','-').trim();
    const fields=gold.fields.map(f=>{
      const [l,t,r,b]=f.box;
      const candidates=elements.texts.filter(e=>norm(e.value)===norm(f.truth));
      const nearest=candidates.map(e=>Math.hypot(e.x-(l+r)/2,e.y-(t+b)/2)).sort((a,b)=>a-b)[0];
      return {id:f.id,exactWithin48CssPx:nearest!==undefined&&nearest<=48};
    });
    const rows=gold.grids.find(g=>g.id==='table').truth;
    const last=elements.rows.length===rows.length?Math.abs(elements.rows.at(-1)-rows.at(-1)):null;
    scores.outputs[state]={matchPercent:result.overall.matchPercent,diffPixels:result.overall.diffPixels,
      exactRgbaPercent:result.overall.exactRgbaMatchPercent,meanAbsoluteRgbaError:result.overall.meanAbsoluteRgbaError,
      regionMatchPercent:Object.fromEntries(result.regions.map(r=>[r.id,r.matchPercent])),
      fieldCount:fields.length,fieldsCorrect:fields.filter(f=>f.exactWithin48CssPx).length,fields,
      bodyRowCount:elements.rows.length,lastBodyRowErrorCssPx:last};
    await page.close();
  }
  const received=path.join(dir,'samples/page-04-800.png');
  const buffer=await fs.readFile(received);
  const sx=buffer.readUInt32BE(16)/gold.viewport[0], sy=buffer.readUInt32BE(20)/gold.viewport[1];
  const plan={nativeSize:gold.viewport,kernel:'lanczos',calibrationEvidence:'On separate page-01 and page-02 inputs, the received Matrix pixels exactly matched LANCZOS downsampling.',
    regions:gold.grids.map(g=>({id:g.id,box:g.box.map((v,i)=>Math.round(v*(i%2?sy:sx)))}))};
  const spec=path.join(scratch,'plan.json');
  await fs.writeFile(spec,JSON.stringify(plan));
  const skill=process.env.INSTALLED_SKILL || path.resolve(dir,'../../../skills/pixel-perfect-ui-clone');
  for (const [state,key] of [['after','receivedThumbnailCheck'], ['refined','refinedThumbnailCheck']]) {
    const decision=path.join(scratch,state+'-compare.json');
    execFileSync(process.execPath,[path.join(skill,'scripts/pph.mjs'),'compare-thumbnail','--received',received,
      '--baseline',path.join(scratch,'before.png'),'--proposal',path.join(scratch,state+'.png'),'--plan',spec,'--out',decision]);
    scores[key]=JSON.parse(await fs.readFile(decision,'utf8'));
  }
  console.log(JSON.stringify(scores,null,2));
}finally{
  await browser.close();await fs.rm(scratch,{recursive:true,force:true});
}
