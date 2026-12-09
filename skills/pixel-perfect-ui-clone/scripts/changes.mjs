/** Local evidence comparisons. No source edits, masking, or acceptance override. */
import path from 'node:path';
const ordered=v=>Array.isArray(v)?v.map(ordered):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,ordered(v[k])])):v;
const equal=(a,b)=>JSON.stringify(ordered(a))===JSON.stringify(ordered(b));
const safeId=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(v);
const views=s=>[{id:'primary',...s},...(s.responsive||[]),...(s.scenes||[])];
const maxGeometry=v=>Math.max(0,...(v.capture?.geometry?.results||[]).map(x=>x.maxErrorCssPx??Infinity));
const results=part=>Array.isArray(part)?part:part?.results||[];

export function changedSourceFiles(before,after){
  const a=new Map((before?.files||[]).map(x=>[x.path,x.sha256]));
  const b=new Map((after?.files||[]).map(x=>[x.path,x.sha256]));
  return [...new Set([...a.keys(),...b.keys()])].sort().filter(k=>a.get(k)!==b.get(k)).map(file=>({file,change:!a.has(file)?'added':!b.has(file)?'removed':'modified',before:a.get(file)||null,after:b.get(file)||null}));
}

export function assessRepair({before,after,plan={}}){
  if(!before?.contractDigest||before.contractDigest!==after?.contractDigest)throw new Error('Repair runs must share one unchanged sealed contract');
  if(!before.source||!after.source||before.source.root!==after.source.root)throw new Error('Repair runs must describe the same source project');
  const changes=changedSourceFiles(before.source,after.source),regressions=[],improvements=[],incomplete=[];
  const later=new Map(views(after).map(v=>[v.id,v]));
  for(const view of later.values())for(const [name,g] of Object.entries(view.gates||{}))if(!g.passed)incomplete.push(`${view.id}/${name}`);
  for(const old of views(before)){
    const now=later.get(old.id);
    if(!now){regressions.push(`${old.id}: scene missing`);continue;}
    for(const [name,g] of Object.entries(old.gates||{}))if(g.passed===true&&now.gates?.[name]?.passed!==true)regressions.push(`${old.id}/${name}: previously passed gate no longer passes`);
    const oldRegions=new Map((old.compare?.regions||[]).map(r=>[r.id,r]));
    for(const [id,prior] of oldRegions){
      const current=now.compare?.regions?.find(r=>r.id===id);
      if(prior.passed&&(!current||!current.passed))regressions.push(`${old.id}/region/${id}: lost regional gate`);
    }
    for(const section of ['facts','constraints']){
      const current=new Map(results(now.capture?.blueprint?.[section]).map(x=>[x.id,x]));
      for(const prior of results(old.capture?.blueprint?.[section]))if(prior.pass===true&&current.get(prior.id)?.pass!==true)regressions.push(`${old.id}/${section}/${prior.id}: lost independent check`);
    }
    const currentBusiness=new Map((now.capture?.business?.checks||[]).map(x=>[x.id,x]));
    for(const prior of old.capture?.business?.checks||[])if(prior.pass===true&&currentBusiness.get(prior.id)?.pass!==true)regressions.push(`${old.id}/business/${prior.id}: lost named check`);
    if(old.compare&&now.compare&&now.compare.overall.diffPixels<old.compare.overall.diffPixels)improvements.push({view:old.id,kind:'pixel-difference',before:old.compare.overall.diffPixels,after:now.compare.overall.diffPixels});
    if(maxGeometry(now)<maxGeometry(old))improvements.push({view:old.id,kind:'max-geometry-error',before:maxGeometry(old),after:maxGeometry(now)});
    for(const [name,g] of Object.entries(now.gates||{}))if(g.passed&&old.gates?.[name]?.passed===false)improvements.push({view:old.id,kind:'recovered-gate',gate:name});
  }
  const blocked=['blocked','error'].includes(after.status)||!after.capture?.readiness?.pass||[...later.values()].some(v=>v.gates?.rendering?.passed!==true);
  const decision=blocked?'blocked':regressions.length?'revert':!changes.length?'review_required':!improvements.length?'reconsider':incomplete.length?'provisional_improvement':'keep';
  return {schemaVersion:1,status:blocked?'blocked':'evaluated',diagnosticOnly:true,decision,beforeRun:before.runId,afterRun:after.runId,beforeEvidence:before.evidenceDigest,afterEvidence:after.evidenceDigest,plan,sourceChanges:changes,regressions,improvements,incomplete,
    instruction:decision==='revert'?'Restore only the edits made for this repair, then render again. Do not discard unrelated work.':decision==='keep'?'Retain the minimal patch; final visual/source/business review is still required.':'Use the observed evidence to refine the next hypothesis. No final acceptance was issued.'};
}

export function validateChangeScope(scope){
  if(!scope||typeof scope!=='object'||Array.isArray(scope))throw new Error('changeScope must be an object');
  if(typeof scope.reason!=='string'||scope.reason.trim().length<12)throw new Error('changeScope needs the user-authorized reason');
  if(typeof scope.baselineRun!=='string'||!scope.baselineRun.trim())throw new Error('changeScope.baselineRun is required');
  for(const key of ['allowedComponents','allowedFiles'])if(!Array.isArray(scope[key])||!scope[key].length)throw new Error(`changeScope.${key} must be a nonempty explicit list`);
  for(const id of scope.allowedComponents)if(!safeId(id))throw new Error('Invalid allowed component id');
  for(const file of scope.allowedFiles)if(typeof file!=='string'||!file||file.includes('\\')||file.includes('\0')||path.posix.isAbsolute(file)||file.split('/').some(p=>p==='..'||p==='.'||!p)||/[*?\[\]]/.test(file))throw new Error('allowedFiles must be exact project-relative files; no globs or traversal');
  if(scope.allowedImpacts!==undefined&&!Array.isArray(scope.allowedImpacts))throw new Error('allowedImpacts must be an array');
  for(const impact of scope.allowedImpacts||[]){
    if(!safeId(impact.componentId)||typeof impact.reason!=='string'||impact.reason.trim().length<8||!impact.expectedBoxDelta||typeof impact.expectedBoxDelta!=='object')throw new Error('Each allowedImpact needs componentId, reason and exact expectedBoxDelta');
    const keys=Object.keys(impact.expectedBoxDelta);
    if(!keys.length||keys.some(k=>!['x','y','width','height'].includes(k)||!Number.isFinite(impact.expectedBoxDelta[k])))throw new Error('Expected impact must specify finite CSS-pixel box deltas');
  }
  return scope;
}

function mapped(measurements,component){
  return (measurements?.components||[]).find(x=>x.selector===component.selector)||
    (measurements?.components||[]).find(x=>x.componentIds?.includes(component.id)||x.componentId===component.id);
}

export function auditChangeScope({before,after,beforeMeasurements,afterMeasurements,blueprint,scope,beforeScenes={},afterScenes={}}){
  validateChangeScope(scope);
  if(!before?.source||!after?.source||before.source.root!==after.source.root)throw new Error('Change baseline must belong to this source project');
  const previous=views(before),current=new Map(views(after).map(v=>[v.id,v]));
  const known=new Set([...previous,...current.values()].flatMap(v=>(v.capture?.blueprint?.components||v.blueprint?.components||[]).map(c=>c.id)).concat((blueprint?.components||[]).map(c=>c.id)));
  for(const id of [...scope.allowedComponents,...(scope.allowedImpacts||[]).map(x=>x.componentId)])if(!known.has(id))throw new Error(`Unknown change-scope component: ${id}`);
  const allowed=new Set(scope.allowedComponents),impacts=new Map((scope.allowedImpacts||[]).map(x=>[x.componentId,x]));
  if(impacts.size!==(scope.allowedImpacts||[]).length)throw new Error('Duplicate allowed impact component');
  const sourceChanges=changedSourceFiles(before.source,after.source);
  const violations=sourceChanges.filter(x=>!scope.allowedFiles.includes(x.file)).map(x=>({kind:'source-outside-scope',file:x.file}));
  const checks=[],sceneChecks=[];
  for(const priorView of previous){
    const view=current.get(priorView.id);
    if(!view){violations.push({kind:'protected-scene-removed',sceneId:priorView.id});sceneChecks.push({id:priorView.id,pass:false,status:'missing'});continue;}
    const identityPass=equal(priorView.viewport||priorView.capture?.viewport,view.viewport||view.capture?.viewport)&&equal(priorView.state,view.state);
    if(!identityPass)violations.push({kind:'protected-scene-identity-changed',sceneId:priorView.id});
    const oldComponents=priorView.capture?.blueprint?.components;
    const components=priorView.id==='primary'?(blueprint?.components||[]):view.capture?.blueprint?.components||view.blueprint?.components||[];
    if(!Array.isArray(oldComponents)||!oldComponents.length){violations.push({kind:'missing-baseline-blueprint',sceneId:priorView.id});continue;}
    const oldById=new Map(oldComponents.map(c=>[c.id,c])),newById=new Map(components.map(c=>[c.id,c]));
    const aMeasurements=priorView.id==='primary'?beforeMeasurements:beforeScenes[priorView.id];
    const bMeasurements=priorView.id==='primary'?afterMeasurements:afterScenes[priorView.id];
    const runtimeAfter=new Map((view.capture?.blueprint?.components||[]).map(c=>[c.id,c]));
    const sceneStart=violations.length;
    for(const id of new Set([...oldById.keys(),...newById.keys()])){
      const prior=oldById.get(id),component=newById.get(id)||prior;
      const key={sceneId:priorView.id,componentId:id};
      if(!prior||!newById.has(id)||prior.selector!==component.selector){
        if(allowed.has(id)){checks.push({...key,status:'authorized_change',pass:true,mappingChange:true});continue;}
        checks.push({...key,status:'mapping_changed',pass:false});violations.push({...key,kind:'protected-mapping-changed'});continue;
      }
      if(allowed.has(id)){checks.push({...key,status:'authorized_change',pass:true});continue;}
      const a=mapped(aMeasurements,prior),b=mapped(bMeasurements,component);
      if(!a||!b){checks.push({...key,status:'unmeasured',pass:false});violations.push({...key,kind:'unmeasured-protected-component'});continue;}
      const delta=Object.fromEntries(['x','y','width','height'].map(k=>[k,b.box[k]-a.box[k]]));
      const expected=impacts.get(id)?.expectedBoxDelta||{};
      const geometryPass=Object.entries(delta).every(([key,value])=>Math.abs(value-(expected[key]||0))<=2);
      const stylePass=equal(a.style,b.style);
      const oldNodes=prior.nodes,newNodes=runtimeAfter.get(id)?.nodes;
      const textPass=oldNodes&&newNodes?oldNodes.length===newNodes.length&&oldNodes.every((n,i)=>!n.textTruncated&&!newNodes[i].textTruncated&&n.text===newNodes[i].text):a.text===b.text;
      const pass=geometryPass&&stylePass&&textPass;
      checks.push({...key,status:pass?'passed':'failed',pass,boxDelta:delta,expectedBoxDelta:expected,geometryPass,stylePass,textPass});
      if(!pass)violations.push({...key,kind:'unexpected-component-change'});
    }
    sceneChecks.push({id:priorView.id,pass:identityPass&&violations.length===sceneStart,status:identityPass&&violations.length===sceneStart?'passed':'failed'});
  }
  if(!checks.some(x=>x.status!=='authorized_change'))violations.push({kind:'no-protected-components',reason:'Scoped edit must retain measured protected components'});
  return {schemaVersion:1,status:violations.length?'failed':'passed',pass:violations.length===0,reason:scope.reason,sourceChanges,components:checks,scenes:sceneChecks,violations,
    coverage:'Measured blueprint components, retained scenes and exact source-file scope only. Independent full-image, content, behavior and final source review remain required.',
    referencePolicy:'Full original differences are retained. Authorized changes never create an ignored region or a replacement pixel match percentage.'};
}
