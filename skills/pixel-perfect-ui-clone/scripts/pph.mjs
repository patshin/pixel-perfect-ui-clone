#!/usr/bin/env node
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {SKILL_ROOT,VERSIONS,PILLOW_VERSION,doctor,setup,pythonInfo,loadDependency,fontInventory} from './runtime.mjs';
import {POLICY,compareImages} from './compare.mjs';
import {capturePage,validateCaptureConfig,probeStyles} from './capture.mjs';
import {validateBlueprint,blueprintCoverage} from './blueprint.mjs';
import {diagnoseRun} from './diagnose.mjs';
import {renderReport} from './report.mjs';
import {assessRepair,auditChangeScope,validateChangeScope} from './changes.mjs';
import {collectCheckDependencies} from './check-dependencies.mjs';

const hash=value=>crypto.createHash('sha256').update(value).digest('hex');
const canonical=value=>JSON.stringify(sort(value));
function sort(value){if(Array.isArray(value))return value.map(sort);if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().map(k=>[k,sort(value[k])]));return value;}
const readJSON=async file=>JSON.parse(await fs.readFile(file,'utf8'));
const writeJSON=async (file,value)=>fs.writeFile(file,JSON.stringify(value,null,2)+'\n');
const shaFile=async file=>hash(await fs.readFile(file));
const escape=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const relative=(base,file)=>path.relative(base,file).split(path.sep).join('/');

function options(args){const result={_:[]};for(let i=0;i<args.length;i++){const a=args[i];if(a.startsWith('--')){const key=a.slice(2);if(Object.hasOwn(result,key))throw new Error(`Duplicate option: ${a}`);result[key]=args[i+1]&&!args[i+1].startsWith('--')?args[++i]:true;}else result._.push(a);}return result;}
function requireOpt(opts,key){if(typeof opts[key]!=='string')throw new Error(`--${key} is required`);return opts[key];}
function pythonScript(script,args){const py=pythonInfo();const result=spawnSync(py.executable,[path.join(SKILL_ROOT,'scripts',script),...args],{encoding:'utf8',timeout:120000,maxBuffer:10_000_000});if(result.status!==0)throw new Error((result.stderr||result.stdout||result.error?.message||`Python exit ${result.status}`).trim());return result.stdout;}

/** A scene changes capture state; every scene still runs independent hard gates. */
export function composeView(config,item={},kind='scene') {
  return {...config,...item,schemaVersion:config.schemaVersion,
    target:item.target || config.target,
    viewport:item.viewport || config.viewport,
    capture:{...config.capture,...item.capture},
    state:item.state === undefined ? config.state : item.state,
    reference:item.reference,
    regions:item.regions || [],
    geometry:item.geometry || [],
    blueprintFile:item.blueprintFile || config.blueprintFile,
    interactions:item.interactions === undefined ? config.interactions : item.interactions,
    checksFile:item.checksFile === undefined ? config.checksFile : item.checksFile,
    acceptance:config.acceptance,
    scenes:[],responsive:[],changeScope:undefined};
}

export function validateConfig(c){
  if(!c || ![1,2].includes(c.schemaVersion))throw new Error('Unsupported schemaVersion; expected 1 or 2');
  if(!c.reference?.image||!c.reference.calibration)throw new Error('reference.image and reference.calibration are required');
  if(c.policy&&canonical(c.policy)!==canonical(POLICY))throw new Error('Comparison policy is fixed; thresholds cannot be relaxed');
  if(c.ignoreRegions?.length||c.masks?.length)throw new Error('Ignore regions and masks are not supported');
  if(!Array.isArray(c.regions)||!c.regions.some(x=>x.critical===true))throw new Error('Measure and declare at least one critical reference region before sealing');
  if(!Array.isArray(c.geometry)||!c.geometry.some(x=>x.critical===true))throw new Error('Measure at least one critical DOM geometry anchor before sealing');
  validateCaptureConfig(c);
  if(!c.sourceRoot&&!c.target.root)throw new Error('sourceRoot or target.root is required for source-change evidence');
  if(c.schemaVersion===2 && (typeof c.blueprintFile!=='string'||!c.blueprintFile.trim()))throw new Error('schemaVersion 2 requires a measured blueprintFile');
  if(c.schemaVersion===1 && (c.blueprintFile||c.scenes?.length||c.changeScope))throw new Error('Enhanced contracts require schemaVersion 2; version 1 is legacy only');
  if(c.blueprint)throw new Error('Use blueprintFile for the sealed contract; inline runtime blueprints are not accepted');
  const acceptance=c.acceptance||{};
  for(const kind of ['interactions','business']){
    const item=acceptance[kind]||{mode:'required'};
    if(!['required','not_applicable'].includes(item.mode))throw new Error(`Invalid acceptance.${kind}.mode`);
    if(item.mode==='not_applicable'&&(typeof item.reason!=='string'||item.reason.trim().length<12))throw new Error(`Explain why ${kind} is not applicable; do not use this to excuse missing functionality`);
  }
  const validateChecks=(view,label)=>{
    if((acceptance.interactions?.mode??'required')==='required'&&!(view.interactions?.length))throw new Error(`${label}: define interaction scenarios before sealing`);
    if((acceptance.business?.mode??'required')==='required'&&!view.checksFile)throw new Error(`${label}: define checksFile with meaningful business assertions`);
    if(view.checksDependencies!==undefined&&(!Array.isArray(view.checksDependencies)||view.checksDependencies.some(x=>typeof x!=='string'||!x.trim())))throw new Error(`${label}: checksDependencies must list explicit local input files`);
    if(view.checksDependencies?.length&&!view.checksFile)throw new Error(`${label}: checksDependencies requires checksFile`);
  };
  validateChecks(c,'primary');
  const ids=new Set(['primary']);
  for(const key of ['responsive','scenes']){
    if(c[key]!==undefined && (!Array.isArray(c[key])||c[key].length>30))throw new Error(`${key} must be an array with at most 30 views`);
    for(const item of c[key]||[]){
      if(!item||typeof item!=='object'||!/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(item.id)||ids.has(item.id))throw new Error('All views need unique safe ids');
      ids.add(item.id);
      for(const forbidden of ['policy','ignoreRegions','masks','acceptance','schemaVersion','sourceRoot','blueprint','scenes','responsive','changeScope'])if(Object.hasOwn(item,forbidden))throw new Error(`View ${item.id} cannot override ${forbidden}`);
      if(item.reference&&(!item.reference.image||!item.reference.calibration))throw new Error('Every scene reference needs image and calibration metadata');
      if(c.schemaVersion===2&&!item.reference&&(typeof item.reason!=='string'||item.reason.trim().length<12))throw new Error(`View ${item.id} without a reference needs a reason; it only certifies structure and behavior`);
      const view=composeView(c,item,key);validateCaptureConfig(view);validateChecks(view,item.id);
      if(item.reference&&!(item.regions||[]).some(r=>r.critical===true))throw new Error('Referenced scenes also require critical regions');
      if(c.schemaVersion===2&&item.reference&&!(item.geometry||[]).some(g=>g.critical===true))throw new Error('Referenced scenes also require measured critical geometry');
    }
  }
  if(c.changeScope)validateChangeScope(c.changeScope);
  return c;
}

async function referenceFiles(ref,dir){
  const image=path.resolve(dir,ref.image),calibration=path.resolve(dir,ref.calibration);
  const info=await readJSON(calibration);
  const actualHash=await shaFile(image);
  if(info.output?.sha256!==actualHash)throw new Error('Reference calibration hash does not match the normalized image');
  const files=[{path:relative(dir,image),sha256:actualHash},{path:relative(dir,calibration),sha256:await shaFile(calibration)}];
  if(!info.source?.path||!info.source.sha256)throw new Error('Missing original source provenance');
  const source=path.resolve(dir,info.source.path);
  if(await shaFile(source)!==info.source.sha256)throw new Error('Original reference was changed after calibration');
  files.push({path:relative(dir,source),sha256:info.source.sha256});
  return {files,calibration:info};
}

async function legacyContractPayload(config,dir){
  validateConfig(config);
  const refs=[config.reference,...(config.responsive||[]).map(x=>x.reference).filter(Boolean)];
  const files=[];
  for(const [index,ref] of refs.entries()){
    const checked=await referenceFiles(ref,dir);files.push(...checked.files);
    const view=index===0?config:(config.responsive||[]).filter(x=>x.reference)[index-1];
    const dpr=view.viewport.deviceScaleFactor??1;
    if(checked.calibration.declared?.deviceScaleFactor!==dpr)throw new Error('Calibration DPR contradicts the declared capture DPR');
    if(checked.calibration.output.width!==view.viewport.width*dpr||(!(view.capture?.fullPage??config.capture?.fullPage)&&checked.calibration.output.height!==view.viewport.height*dpr))throw new Error('Calibration dimensions contradict the declared viewport');
    const w=checked.calibration.output.width,h=checked.calibration.output.height;
    const seen=new Set();
    for(const r of view.regions||[]){
      if(!/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(r.id)||seen.has(r.id))throw new Error('Every region needs a unique safe id');seen.add(r.id);
      if(!['x','y','width','height'].every(k=>Number.isSafeInteger(r[k]))||r.x<0||r.y<0||r.width<=0||r.height<=0||r.x+r.width>w||r.y+r.height>h)throw new Error(`Invalid reference region: ${r.id}`);
    }
  }
  if(config.checksFile){const p=path.resolve(dir,config.checksFile);files.push({path:relative(dir,p),sha256:await shaFile(p)});}
  const {PNG}=await loadDependency('pngjs');
  const image=PNG.sync.read(await fs.readFile(path.resolve(dir,config.reference.image)));
  const dpr=config.viewport.deviceScaleFactor??1;
  if(image.width!==config.viewport.width*dpr||(!config.capture?.fullPage&&image.height!==config.viewport.height*dpr))throw new Error('Reference physical dimensions do not match viewport × DPR');
  const seen=new Set();
  for(const r of config.regions){
    if(!/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(r.id)||seen.has(r.id))throw new Error('Each reference region needs a unique safe id');seen.add(r.id);
    if(!['x','y','width','height'].every(k=>Number.isSafeInteger(r[k]))||r.x<0||r.y<0||r.width<=0||r.height<=0||r.x+r.width>image.width||r.y+r.height>image.height)throw new Error(`Invalid reference region: ${r.id}`);
  }
  return {schemaVersion:1,config,files,policy:POLICY,versions:VERSIONS,pillow:PILLOW_VERSION};
}


async function contractPayload(config,dir){
  if(config.schemaVersion===1)return legacyContractPayload(config,dir);
  validateConfig(config);
  const views=[config,...(config.responsive||[]).map(x=>composeView(config,x,'responsive')),...(config.scenes||[]).map(x=>composeView(config,x))];
  const files=[];
  const {PNG}=await loadDependency('pngjs');
  for(const view of views){
    if(view.reference){
      const checked=await referenceFiles(view.reference,dir);files.push(...checked.files);
      const dpr=view.viewport.deviceScaleFactor??1;
      const image=PNG.sync.read(await fs.readFile(path.resolve(dir,view.reference.image)));
      if(checked.calibration.declared?.deviceScaleFactor!==dpr)throw new Error('Calibration DPR contradicts the declared capture DPR');
      if(checked.calibration.output.width!==image.width||checked.calibration.output.height!==image.height)throw new Error('Calibration dimensions contradict the actual normalized PNG');
      if(image.width!==view.viewport.width*dpr||(!view.capture?.fullPage&&image.height!==view.viewport.height*dpr))throw new Error('Reference physical dimensions contradict the declared viewport and DPR');
      const seen=new Set();
      for(const r of view.regions||[]){
        if(!/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(r.id)||seen.has(r.id))throw new Error('Every region needs a unique safe id');seen.add(r.id);
        if(!['x','y','width','height'].every(k=>Number.isSafeInteger(r[k]))||r.x<0||r.y<0||r.width<=0||r.height<=0||r.x+r.width>image.width||r.y+r.height>image.height)throw new Error(`Invalid reference region: ${r.id}`);
      }
    }
    if(view.checksFile){
      const dependencies=await collectCheckDependencies({checksFile:view.checksFile,configDir:dir,sourceRoot:path.resolve(dir,config.sourceRoot||config.target.root),declaredFiles:view.checksDependencies||[]});
      files.push(...dependencies.map(f=>({path:relative(dir,f.path),sha256:f.sha256})));
    }
    if(view.blueprintFile){
      const p=path.resolve(dir,view.blueprintFile),blueprint=await readJSON(p);
      validateBlueprint(blueprint,{regions:view.regions,geometry:view.geometry});
      const coverage=blueprintCoverage(blueprint,{regions:view.regions});
      if(!coverage.declarationPass)throw new Error(`Blueprint leaves critical reference regions uncovered: ${view.id||'primary'}`);
      if(blueprint.businessChecks?.length&&!view.checksFile)throw new Error('Declared business coverage requires checksFile');
      files.push({path:relative(dir,p),sha256:await shaFile(p)});
    }
  }
  if(config.changeScope){
    const baseline=await readRunEvidence(path.resolve(dir,config.changeScope.baselineRun));
    files.push({path:relative(dir,path.resolve(dir,config.changeScope.baselineRun,'summary.json')),sha256:await shaFile(path.resolve(dir,config.changeScope.baselineRun,'summary.json'))});
    if(!baseline.source?.digest)throw new Error('Change scope baseline lacks source evidence');
  }
  const payload={schemaVersion:1,config,files:[...new Map(files.map(f=>[f.path,f])).values()],policy:POLICY,versions:VERSIONS,pillow:PILLOW_VERSION};
  if(config.schemaVersion===2){
    payload.engine={};
    for(const name of (await fs.readdir(path.join(SKILL_ROOT,'scripts'))).filter(x=>/\.(mjs|py)$/.test(x)).sort())payload.engine[name]=await shaFile(path.join(SKILL_ROOT,'scripts',name));
  }
  return payload;
}

async function hydrateView(config,dir){
  return {...config,...(config.blueprintFile?{blueprint:await readJSON(path.resolve(dir,config.blueprintFile))}:{})};
}

export async function readRunEvidence(runDir){
  const out=await fs.realpath(path.resolve(runDir));
  const summary=await readJSON(path.join(out,'summary.json'));
  const {evidenceDigest,...payload}=summary;
  if(hash(canonical(payload))!==evidenceDigest)throw new Error('Run evidence was altered');
  for(const item of summary.files||[]){
    const p=path.resolve(out,item.path),rel=path.relative(out,p);
    if(rel==='..'||rel.startsWith('..'+path.sep)||path.isAbsolute(rel)||await shaFile(p)!==item.sha256)throw new Error('A captured file was altered after the run');
    const real=await fs.realpath(p),realRel=path.relative(out,real);
    if(realRel==='..'||realRel.startsWith('..'+path.sep)||path.isAbsolute(realRel))throw new Error('Evidence symlink escapes its run');
  }
  return summary;
}

export async function sealConfig(configPath){
  const file=path.resolve(configPath),dir=path.dirname(file),config=await readJSON(file);
  const payload=await contractPayload(config,dir);
  const lock={createdAt:new Date().toISOString(),digest:hash(canonical(payload)),payload};
  const lockPath=path.join(dir,'contract.lock.json');
  await fs.writeFile(lockPath,JSON.stringify(lock,null,2)+'\n',{flag:'wx'});
  return {sealed:true,path:lockPath,digest:lock.digest};
}

export async function verifyContract(configPath){
  const file=path.resolve(configPath),dir=path.dirname(file),config=await readJSON(file);
  const lock=await readJSON(path.join(dir,'contract.lock.json'));
  if(hash(canonical(lock.payload))!==lock.digest)throw new Error('Contract lock has been altered');
  const payload=await contractPayload(config,dir);
  if(hash(canonical(payload))!==lock.digest)throw new Error('Reference, calibration, tests, viewport, regions or policy changed after sealing. Restore the original contract. A genuine user scope change needs a separately documented new session.');
  return {config,dir,lock};
}

export async function sourceSnapshot(config,dir){
  const root=await fs.realpath(path.resolve(dir,config.sourceRoot||config.target.root));
  const withinRoot=file=>{const rel=path.relative(root,file);return rel===''||(!rel.startsWith('..'+path.sep)&&rel!=='..'&&!path.isAbsolute(rel));};
  for(const view of [config,...(config.responsive||[]).map(x=>composeView(config,x)),...(config.scenes||[]).map(x=>composeView(config,x))]){
    if(!view.target?.file)continue;
    const targetRoot=await fs.realpath(path.resolve(dir,view.target.root||'.'));
    const entry=await fs.realpath(path.resolve(targetRoot,view.target.file));
    if(!withinRoot(targetRoot)||!withinRoot(entry))throw new Error('Every static target and served asset root must be inside sourceRoot so changed code cannot escape evidence inventory');
  }
  const runRoot=path.resolve(dir,'runs');
  const omitted=new Set(['node_modules','.git','.next','.nuxt','.cache','coverage','__pycache__','.venv','venv']);
  const refs=new Set([path.resolve(dir,config.reference.image),path.resolve(dir,config.reference.calibration),path.join(dir,'config.json'),path.join(dir,'contract.lock.json')]);
  const files=[];
  async function visit(folder,ancestors=new Set()){
    const realFolder=await fs.realpath(folder);
    if(ancestors.has(realFolder))throw new Error('Cyclic source symlink prevents a complete inventory');
    const next=new Set([...ancestors,realFolder]);
    for(const entry of await fs.readdir(folder,{withFileTypes:true})){
      const p=path.join(folder,entry.name);
      if(p===runRoot||(dir!==root&&p===dir)||refs.has(p)||entry.name==='.pph'||entry.name==='iterations.jsonl'||omitted.has(entry.name))continue;
      let st=entry,linkTarget;
      if(entry.isSymbolicLink()){
        const resolved=await fs.realpath(p),rel=path.relative(root,resolved);
        if(rel==='..'||rel.startsWith('..'+path.sep)||path.isAbsolute(rel))throw new Error('Source symlink leaves sourceRoot; choose a sourceRoot covering its source target rather than silently omitting it');
        linkTarget=rel;st=await fs.stat(p);
      }
      if(st.isDirectory())await visit(p,next);
      else if(st.isFile()){if(files.length>=20000)throw new Error('Source inventory exceeds 20,000 files; set sourceRoot to the relevant project subtree');files.push({path:relative(root,p),...(linkTarget?{linkTarget}:{}),sha256:await shaFile(p)});}
    }
  }
  await visit(root);files.sort((a,b)=>a.path.localeCompare(b.path));
  if(!files.length)throw new Error('No frontend source files were found in sourceRoot');
  return {root,files,digest:hash(canonical(files))};
}

async function evidenceFiles(out){
  const files=[];
  async function visit(folder){for(const e of await fs.readdir(folder,{withFileTypes:true})){
    const p=path.join(folder,e.name);
    if(e.isDirectory())await visit(p);
    else if(e.isFile()&&!['summary.json','report.html','acceptance.json','acceptance.html'].includes(e.name))files.push({path:relative(out,p),sha256:await shaFile(p)});
  }}
  await visit(out);return files.sort((a,b)=>a.path.localeCompare(b.path));
}

const requiredPass=(part,item)=>item?.mode==='not_applicable'?{passed:true,status:'not_applicable',reason:item.reason}:{passed:part?.pass===true,status:part?.status||'not_run'};
function gates(capture,compare,config,{responsive=false}={}){
  const result={
    rendering:{passed:capture?.readiness?.pass===true,status:capture?.readiness?.status||'not_run'},
    pixels:compare?{passed:compare.visualPassed,status:compare.visualPassed?'passed':'failed',overall:compare.overall.matchPercent}:{passed:responsive,status:responsive?'no_reference':'not_run'},
    geometry:responsive&&!config.geometry?.length?{passed:true,status:'not_applicable'}:{passed:capture?.geometry?.pass===true,status:capture?.geometry?.status||'not_run'},
    interactions:requiredPass(capture?.interactions,config.acceptance?.interactions),
    business:requiredPass(capture?.business,config.acceptance?.business),
    overflow:{passed:capture?.overflow?.pass===true,status:capture?.overflow?.status||'not_run'},
    runtime:{passed:capture?.pass===true,status:capture?.pass===true?'passed':'failed'}
  };
  if(config.schemaVersion===2)result.blueprint={passed:capture?.blueprint?.pass===true,status:capture?.blueprint?.status||'not_run'};
  return result;
}

async function diagnosisFor(out,config,capture,compare,{dir,contractDigest,sceneId='primary'}={}){
  let measurements,provenance;
  try{measurements=await readJSON(path.join(out,'measurements.json'));}catch{}
  try{provenance=await readJSON(path.join(out,'provenance.json'));}catch{}
  const history={contractDigest,runs:[],attempts:[]};
  if(dir){
    const rows=async name=>{try{return (await fs.readFile(path.join(dir,name),'utf8')).split('\n').filter(Boolean).map(line=>JSON.parse(line));}catch(e){if(e.code==='ENOENT')return [];throw e;}};
    history.runs=(await rows('iterations.jsonl')).filter(r=>r.contractDigest===contractDigest).map(r=>({contractDigest:r.contractDigest,overallMatchPercent:r.sceneScores?.[sceneId]??(sceneId==='primary'?r.overall:null)})).filter(r=>Number.isFinite(r.overallMatchPercent));
    history.attempts=[...(await rows('repair-history.jsonl')),...(await rows('probe-history.jsonl'))].filter(r=>r.contractDigest===contractDigest&&(r.sceneId||'primary')===sceneId);
  }
  const diagnosis=diagnoseRun({capture,compare,measurements,provenance,blueprint:config.blueprint,history});
  await writeJSON(path.join(out,'diagnosis.json'),diagnosis);
  return {diagnosis,measurements};
}

export async function runSession(configPath){
  const {config,dir,lock}=await verifyContract(configPath);
  const id=new Date().toISOString().replace(/[:.]/g,'-')+'-'+crypto.randomBytes(3).toString('hex');
  const out=path.join(dir,'runs',id);await fs.mkdir(out,{recursive:true});
  const summary={schemaVersion:2,contractVersion:config.schemaVersion,runId:id,createdAt:new Date().toISOString(),contractDigest:lock.digest,status:'blocked',output:out,viewport:config.viewport,state:config.state,policy:POLICY,responsive:[],scenes:[],remaining:[],capabilities:config.schemaVersion===2?'executable-blueprint-and-scene-audits':'legacy-visual-contract'};
  let primaryMeasurements,primaryBlueprint;
  try{
    summary.source=await sourceSnapshot(config,dir);
    summary.environment=await doctor();
    const main=await hydrateView(config,dir);primaryBlueprint=main.blueprint;
    await fs.copyFile(path.resolve(dir,config.reference.image),path.join(out,'reference.png'));
    summary.capture=await capturePage({config:main,configDir:dir,outDir:out,runInteractions:true});
    if(summary.capture.readiness?.pass===true)summary.compare=await compareImages({reference:path.join(out,'reference.png'),actual:path.join(out,'actual.png'),outDir:out,regions:config.regions});
    summary.gates=gates(summary.capture,summary.compare,main);
    const diagnostic=await diagnosisFor(out,main,summary.capture,summary.compare,{dir,contractDigest:lock.digest});summary.diagnosis=diagnostic.diagnosis;primaryMeasurements=diagnostic.measurements;
    for(const key of ['responsive','scenes'])for(const item of config[key]||[]){
      const view=await hydrateView(composeView(config,item,key),dir),subDir=path.join(out,key,item.id);
      await fs.mkdir(subDir,{recursive:true});
      if(item.reference)await fs.copyFile(path.resolve(dir,item.reference.image),path.join(subDir,'reference.png'));
      const capture=await capturePage({config:view,configDir:dir,outDir:subDir,runInteractions:true});
      const compare=item.reference&&capture.readiness?.pass===true?await compareImages({reference:path.join(subDir,'reference.png'),actual:path.join(subDir,'actual.png'),outDir:subDir,regions:view.regions}):null;
      const diagnostic=await diagnosisFor(subDir,view,capture,compare,{dir,contractDigest:lock.digest,sceneId:item.id});
      const child={schemaVersion:2,id:item.id,blueprint:view.blueprint,viewport:view.viewport,state:view.state,reason:item.reason,reference:!!item.reference,outputRelative:`${key}/${item.id}`,capture,compare,gates:gates(capture,compare,view,{responsive:true}),diagnosis:diagnostic.diagnosis};
      child.status=Object.values(child.gates).every(x=>x.passed)?'automated_pass_review_required':capture.readiness?.pass===true?'failed':'blocked';
      summary[key].push(child);
      await fs.writeFile(path.join(subDir,'report.html'),renderReport(child,{diagnosis:child.diagnosis,measurements:diagnostic.measurements,blueprint:view.blueprint}));
    }
    const current=await sourceSnapshot(config,dir);
    if(current.digest!==summary.source.digest)throw new Error('Frontend sources changed while the run was in progress; rerun against a stable revision');
    if(config.changeScope){
      const baselineDir=path.resolve(dir,config.changeScope.baselineRun),before=await readRunEvidence(baselineDir);
      const previousMeasurements=await readJSON(path.join(baselineDir,'measurements.json'));
      const beforeScenes={},afterScenes={};
      for(const family of ['scenes','responsive']){
        for(const scene of before[family]||[]){try{beforeScenes[scene.id]=await readJSON(path.join(baselineDir,family,scene.id,'measurements.json'));}catch{}}
        for(const scene of summary[family]||[]){try{afterScenes[scene.id]=await readJSON(path.join(out,family,scene.id,'measurements.json'));}catch{}}
      }
      summary.changeScope=auditChangeScope({before,after:summary,beforeMeasurements:previousMeasurements,afterMeasurements:primaryMeasurements,blueprint:primaryBlueprint,scope:config.changeScope,beforeScenes,afterScenes});
      summary.gates.changeScope={passed:summary.changeScope.pass,status:summary.changeScope.status};
      await writeJSON(path.join(out,'change-scope.json'),summary.changeScope);
      // Full old-baseline difference remains visible; never use it as a masked replacement score.
      if(summary.capture.readiness?.pass===true){
        try{summary.changeScope.rawBaselineComparison=await compareImages({reference:path.join(baselineDir,'actual.png'),actual:path.join(out,'actual.png'),outDir:path.join(out,'baseline-diff'),regions:[]});}
        catch(error){summary.changeScope.rawBaselineComparison={status:'incomparable',reason:error.message};}
      }
    }
    const views=[{id:'primary',gates:summary.gates},...summary.responsive,...summary.scenes];
    const all=views.every(v=>Object.values(v.gates).every(g=>g.passed));
    summary.status=all?'automated_pass_review_required':views.some(v=>v.gates.rendering.passed!==true)?'blocked':'failed';
    if(!all)for(const view of views)summary.remaining.push(...Object.entries(view.gates).filter(([,g])=>!g.passed).map(([name,g])=>`${view.id}/${name}: ${g.status}`));
  }catch(error){summary.error=error.message;summary.status='blocked';}
  summary.files=await evidenceFiles(out);
  const base={...summary};summary.evidenceDigest=hash(canonical(base));
  await writeJSON(path.join(out,'summary.json'),summary);
  await fs.writeFile(path.join(out,'report.html'),renderReport(summary,{diagnosis:summary.diagnosis,measurements:primaryMeasurements,blueprint:primaryBlueprint}));
  await fs.appendFile(path.join(dir,'iterations.jsonl'),JSON.stringify({runId:id,createdAt:summary.createdAt,status:summary.status,contractDigest:lock.digest,sceneScores:Object.fromEntries([...summary.scenes,...summary.responsive].map(v=>[v.id,v.compare?.overall.matchPercent??null])),overall:summary.compare?.overall.matchPercent??null,evidenceDigest:summary.evidenceDigest,sourceDigest:summary.source?.digest??null})+'\n');
  return summary;
}

export async function finalizeSession(configPath,runDir,reviewPath){
  const {config,dir,lock}=await verifyContract(configPath);
  const out=path.resolve(runDir),summary=await readRunEvidence(out),review=await readJSON(reviewPath);
  const {evidenceDigest,...payload}=summary;
  if(hash(canonical(payload))!==evidenceDigest)throw new Error('Run evidence was altered');
  if(summary.contractDigest!==lock.digest)throw new Error('Run belongs to another visual contract');
  if(summary.status!=='automated_pass_review_required')throw new Error('Automated gates did not pass; final acceptance is blocked');
  if(review.evidenceDigest!==evidenceDigest)throw new Error('Review must identify the exact run evidenceDigest');
  for(const item of summary.files||[]){
    const p=path.resolve(out,item.path),rel=path.relative(out,p);
    if(rel==='..'||rel.startsWith('..'+path.sep)||path.isAbsolute(rel)||await shaFile(p)!==item.sha256)throw new Error('A captured image or report was altered after the run');
  }
  for(const key of ['visual','implementation','business','responsive'])if(review[key]?.passed!==true||typeof review[key].notes!=='string'||review[key].notes.trim().length<12)throw new Error(`A concrete ${key} review with evidence notes is required`);
  if(!Array.isArray(review.unresolved)||review.unresolved.length)throw new Error('Outstanding differences must remain reported as unresolved, not accepted');
  const current=await sourceSnapshot(config,dir);
  if(current.digest!==summary.source.digest)throw new Error('Source changed after the reviewed run; capture and review again');
  const accepted={schemaVersion:1,status:'accepted',createdAt:new Date().toISOString(),runId:summary.runId,evidenceDigest,sourceDigest:current.digest,contractDigest:lock.digest,review};
  await fs.writeFile(path.join(out,'acceptance.json'),JSON.stringify(accepted,null,2)+'\n',{flag:'wx'});
  return accepted;
}

/** Validate trials against the same reference and source; trials can never finalize. */
export async function probeSession(configPath,runDir,planPath,sceneId='primary'){
  const {config,dir,lock}=await verifyContract(configPath);
  const run=await readRunEvidence(runDir),source=await sourceSnapshot(config,dir);
  if(run.contractDigest!==lock.digest||run.source?.digest!==source.digest)throw new Error('Probe requires a run of this contract and the currently unchanged source');
  let view=config;
  if(sceneId!=='primary'){
    const item=[...(config.scenes||[]),...(config.responsive||[])].find(x=>x.id===sceneId);
    if(!item)throw new Error('Unknown probe scene');
    view=composeView(config,item);
  }
  if(!view.reference)throw new Error('A pixel probe needs a fixed scene reference');
  const plan=await readJSON(planPath),proposals=Array.isArray(plan)?plan:plan.proposals;
  if(!Array.isArray(proposals)||!proposals.length)throw new Error('Probe plan needs explicit proposals');
  const id=new Date().toISOString().replace(/[:.]/g,'-')+'-'+crypto.randomBytes(3).toString('hex');
  const out=path.join(dir,'diagnostics','probes',id);
  const result=await probeStyles({config:await hydrateView(view,dir),configDir:dir,outDir:out,proposals});
  const current=await sourceSnapshot(config,dir);
  const stable=current.digest===source.digest;
  const manifest={schemaVersion:1,diagnosticOnly:true,status:stable?result.status:'blocked',sceneId,baseRun:run.runId,contractDigest:lock.digest,sourceDigest:source.digest,sourceUnchanged:stable,proposals,output:out,result};
  if(!stable)manifest.error='Source changed during diagnostic trials; discard these trials and rerun';
  await writeJSON(path.join(out,'probe-manifest.json'),manifest);
  const baseDiagnosis=sceneId==='primary'?run.diagnosis:[...(run.scenes||[]),...(run.responsive||[])].find(x=>x.id===sceneId)?.diagnosis;
  if(plan.hypothesisId&&baseDiagnosis?.hypotheses?.some(h=>h.id===plan.hypothesisId)){
    await fs.appendFile(path.join(dir,'probe-history.jsonl'),JSON.stringify({createdAt:new Date().toISOString(),contractDigest:lock.digest,sceneId,hypothesisId:plan.hypothesisId,inputFingerprint:baseDiagnosis.inputFingerprint,
      outcome:stable&&result.trials?.some(t=>t.supportsHypothesis&&t.restored)?'supported':'inconclusive',notes:'Local style trial only; source repair and full regression remain required.',output:out})+'\n');
  }
  return manifest;
}

export async function recordRepair(configPath,beforeDir,afterDir,planPath){
  const {config,dir,lock}=await verifyContract(configPath);
  const before=await readRunEvidence(beforeDir),after=await readRunEvidence(afterDir),plan=await readJSON(planPath);
  if(before.contractDigest!==lock.digest||after.contractDigest!==lock.digest)throw new Error('Repair evidence must use the currently sealed contract');
  if(typeof plan.hypothesisId!=='string'||typeof plan.reason!=='string'||plan.reason.trim().length<12||!Array.isArray(plan.changes)||!plan.changes.length)throw new Error('Repair plan needs hypothesisId, reason and explicit changes');
  for(const c of plan.changes)if(typeof c.file!=='string'||typeof c.description!=='string'||c.description.trim().length<8)throw new Error('Each repair change needs a project-relative file and concrete description');
  const current=await sourceSnapshot(config,dir);
  if(current.digest!==after.source?.digest)throw new Error('Source changed after the after-run; capture again');
  const result=assessRepair({before,after,plan});
  const unlisted=result.sourceChanges.filter(x=>!plan.changes.some(c=>c.file===x.file));
  if(unlisted.length){result.unlistedSourceChanges=unlisted;if(result.decision==='keep')result.decision='review_required';}
  result.createdAt=new Date().toISOString();result.contractDigest=lock.digest;result.sceneId=plan.sceneId||'primary';result.hypothesisId=plan.hypothesisId;
  const baseDiagnosis=result.sceneId==='primary'?before.diagnosis:[...(before.scenes||[]),...(before.responsive||[])].find(v=>v.id===result.sceneId)?.diagnosis;
  if(baseDiagnosis?.hypotheses?.some(h=>h.id===plan.hypothesisId)){
    result.inputFingerprint=baseDiagnosis.inputFingerprint;result.outcome=['keep','provisional_improvement'].includes(result.decision)?'supported':'inconclusive';result.notes='Source repair assessed across all captured scenes; remaining failures stay open.';
  }
  await fs.appendFile(path.join(dir,'repair-history.jsonl'),JSON.stringify(result)+'\n');
  return result;
}

export async function rememberAccepted(configPath,runDir,note){
  if(typeof note!=='string'||note.trim().length<12)throw new Error('Provide a specific reusable lesson, not a generic success note');
  const {config,dir,lock}=await verifyContract(configPath);
  const run=await readRunEvidence(runDir),accepted=await readJSON(path.join(path.resolve(runDir),'acceptance.json'));
  const current=await sourceSnapshot(config,dir);
  if(accepted.status!=='accepted'||run.status!=='automated_pass_review_required'||accepted.evidenceDigest!==run.evidenceDigest||accepted.contractDigest!==lock.digest||accepted.sourceDigest!==current.digest||run.source?.digest!==current.digest)throw new Error('Only fully accepted, unchanged evidence can become verified project memory');
  const memoryFile=path.join(current.root,'.pph','project-memory.json');
  let memory={schemaVersion:1,projectRoot:current.root,entries:[]};
  try{memory=await readJSON(memoryFile);}catch(e){if(e.code!=='ENOENT')throw e;}
  if(memory.projectRoot!==current.root||!Array.isArray(memory.entries))throw new Error('Project memory identity mismatch');
  let measurements,provenance;
  try{measurements=await readJSON(path.join(path.resolve(runDir),'measurements.json'));}catch{}
  try{provenance=await readJSON(path.join(path.resolve(runDir),'provenance.json'));}catch{}
  const blueprint=config.blueprintFile?await readJSON(path.resolve(dir,config.blueprintFile)):null;
  const entry={createdAt:new Date().toISOString(),note,sourceDigest:current.digest,contractDigest:lock.digest,evidenceDigest:run.evidenceDigest,runDir:relative(current.root,path.resolve(runDir)),
    components:(blueprint?.components||[]).map(c=>({id:c.id,selector:c.selector,kind:c.kind,sourceHint:c.sourceHint})),
    styles:(measurements?.components||[]).filter(c=>c.componentIds?.length).map(c=>({selector:c.selector,componentIds:c.componentIds,style:c.style})),
    provenanceAvailable:!!provenance,
    constraints:blueprint?.constraints||[],
    rule:'Verified for the recorded reference and source only. New references override these candidates; never transfer private data or style assumptions to another project.'};
  memory.entries=memory.entries.filter(x=>x.evidenceDigest!==entry.evidenceDigest);memory.entries.push(entry);memory.entries=memory.entries.slice(-20);
  await fs.mkdir(path.dirname(memoryFile),{recursive:true});await writeJSON(memoryFile,memory);
  return {status:'saved',path:memoryFile,entries:memory.entries.length,evidenceDigest:run.evidenceDigest};
}

export async function readProjectMemory(configPath){
  const file=path.resolve(configPath),config=await readJSON(file),dir=path.dirname(file);
  const source=await sourceSnapshot(config,dir),memoryFile=path.join(source.root,'.pph','project-memory.json');
  try{
    const memory=await readJSON(memoryFile);
    if(memory.projectRoot!==source.root||!Array.isArray(memory.entries))throw new Error('Project memory identity mismatch');
    return {status:'available',path:memoryFile,entries:memory.entries.map(e=>({...e,sourceStillMatches:e.sourceDigest===source.digest})),instruction:'Use as local candidate evidence. Re-measure against the current reference; old acceptance does not certify new code.'};
  }catch(e){if(e.code==='ENOENT')return {status:'empty',path:memoryFile,entries:[]};throw e;}
}

async function initialize(opts){
  const dir=path.resolve(requireOpt(opts,'dir'));await fs.mkdir(dir,{recursive:true});
  const reference=path.resolve(requireOpt(opts,'reference'));
  const width=Number(requireOpt(opts,'width')),height=Number(requireOpt(opts,'height')),dpr=Number(opts.dpr||1);
  if(!Number.isInteger(width)||!Number.isInteger(height)||!Number.isFinite(dpr))throw new Error('Use numeric width, height and DPR');
  const out=path.join(dir,'reference.png');
  pythonScript('prepare.py',['--input',reference,'--output',out,'--width',String(width*dpr),'--height',String(height*dpr),'--dpr',String(dpr),'--source-type',String(opts['source-type']||'screenshot')]);
  let target;
  if(opts.file){const file=path.resolve(String(opts.file));target={root:path.dirname(file),file:path.basename(file)};}
  else target={url:requireOpt(opts,'url'),root:path.resolve(requireOpt(opts,'source-root'))};
  const config={schemaVersion:2,blueprintFile:'blueprint.json',reference:{image:'reference.png',calibration:'reference.calibration.json'},target,sourceRoot:target.root,viewport:{width,height,deviceScaleFactor:dpr,isMobile:false,hasTouch:false},capture:{fullPage:false,locale:'zh-CN',timezoneId:'Asia/Shanghai',colorScheme:'light',timeoutMs:15000,scroll:{x:0,y:0}},policy:POLICY,regions:[],geometry:[],interactions:[],checksFile:'business-checks.mjs',acceptance:{interactions:{mode:'required'},business:{mode:'required'}},responsive:[],scenes:[]};
  await fs.writeFile(path.join(dir,'config.json'),JSON.stringify(config,null,2)+'\n',{flag:'wx'});
  await fs.writeFile(path.join(dir,'blueprint.json'),JSON.stringify({schemaVersion:1,components:[],constraints:[],facts:[],businessChecks:[]},null,2)+'\n',{flag:'wx'});
  return {created:true,config:path.join(dir,'config.json'),next:'Inspect the reference, measure regions and geometry, write behavior checks, then seal. Empty templates cannot pass.'};
}

export async function main(args=process.argv.slice(2)){
  const [command,...rest]=args,opts=options(rest);
  if(command==='compare-thumbnail'){process.stdout.write(pythonScript('compare_thumbnail.py',rest));return;}
  if(command==='read-panel'){process.stdout.write(pythonScript('read_panel.py',rest));return;}
  if(command==='inspect-region'){process.stdout.write(pythonScript('inspect_region.py',rest));return;}
  if(command==='prepare'||command==='measure'){process.stdout.write(pythonScript(command+'.py',rest));return;}
  let result;
  if(command==='doctor')result=await doctor({launch:opts.launch===true});
  else if(command==='setup')result=await setup({browser:opts['skip-browser']!==true});
  else if(command==='init')result=await initialize(opts);
  else if(command==='seal')result=await sealConfig(requireOpt(opts,'config'));
  else if(command==='verify'){const v=await verifyContract(requireOpt(opts,'config'));result={valid:true,digest:v.lock.digest};}
  else if(command==='run')result=await runSession(requireOpt(opts,'config'));
  else if(command==='probe')result=await probeSession(requireOpt(opts,'config'),requireOpt(opts,'run'),requireOpt(opts,'plan'),typeof opts.scene==='string'?opts.scene:'primary');
  else if(command==='record-repair')result=await recordRepair(requireOpt(opts,'config'),requireOpt(opts,'before'),requireOpt(opts,'after'),requireOpt(opts,'plan'));
  else if(command==='remember')result=await rememberAccepted(requireOpt(opts,'config'),requireOpt(opts,'run'),requireOpt(opts,'note'));
  else if(command==='memory')result=await readProjectMemory(requireOpt(opts,'config'));
  else if(command==='fonts')result=await fontInventory();
  else if(command==='finalize')result=await finalizeSession(requireOpt(opts,'config'),requireOpt(opts,'run'),requireOpt(opts,'review'));
  else if(command==='compare')result=await compareImages({reference:requireOpt(opts,'reference'),actual:requireOpt(opts,'actual'),outDir:requireOpt(opts,'out'),regions:opts.regions?await readJSON(String(opts.regions)):[]});
  else if(command==='test-upgrade'){const {testUpgrade}=await import('./test-upgrade.mjs');result=await testUpgrade({outDir:opts.out?path.resolve(String(opts.out)):undefined});}
  else if(command==='self-test'){const {selfTest}=await import('./self-test.mjs');result=await selfTest({outDir:opts.out?path.resolve(String(opts.out)):undefined});}
  else{console.log('pixel-perfect-ui-clone: doctor [--launch] | setup [--skip-browser] | prepare ... | measure ... | compare-thumbnail --received PNG --baseline PNG --proposal PNG --plan JSON --out FILE | read-panel --input PNG --plan JSON --out FILE | inspect-region --input PNG --region X,Y,W,H --out DIR [--axis x|y] [--candidates JSON] | init --dir DIR --reference IMG --file HTML --width W --height H [--dpr 1] | seal --config FILE | verify --config FILE | run --config FILE | compare --reference PNG --actual PNG --out DIR [--regions JSON] | finalize --config FILE --run DIR --review JSON | probe --config FILE --run DIR --plan JSON [--scene ID] | record-repair --config FILE --before RUN --after RUN --plan JSON | fonts | memory --config FILE | remember --config FILE --run DIR --note TEXT | self-test [--out DIR] | test-upgrade [--out DIR]');return;}
  if(command==='run')console.log(JSON.stringify({status:result.status,output:result.output,overall:result.compare?.overall.matchPercent,remaining:result.remaining,error:result.error},null,2));
  else console.log(JSON.stringify(result,null,2));
  if(result.ready===false||['failed','blocked'].includes(result.status)||result.visualPassed===false)process.exitCode=2;
}

if(process.argv[1]&&fsSync.existsSync(process.argv[1])&&fsSync.realpathSync(process.argv[1])===fsSync.realpathSync(fileURLToPath(import.meta.url))){main().catch(e=>{console.error(JSON.stringify({status:'error',error:e.message}));process.exitCode=1;});}
