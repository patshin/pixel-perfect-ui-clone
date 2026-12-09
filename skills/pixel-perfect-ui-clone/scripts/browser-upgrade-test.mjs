/** Real-browser v2 integration checks. Synthetic instrumentation is not reconstruction quality. */
import fs from 'node:fs/promises';
import path from 'node:path';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {SKILL_ROOT,doctor,pythonInfo,loadDependency} from './runtime.mjs';
import {capturePage,probeStyles} from './capture.mjs';
import {diagnoseRun} from './diagnose.mjs';

const readJSON=async file=>JSON.parse(await fs.readFile(file,'utf8'));
const writeJSON=(file,value)=>fs.writeFile(file,JSON.stringify(value,null,2)+'\n');
const provenance={source:'project',note:'Independent canonical Chinese financial fixture authored for instrumentation tests; not an unseen screenshot reconstruction benchmark.'};
const state=(id,filtered=false)=>({id,clock:'2026-12-09T08:00:00+08:00',storage:{localStorage:{'pixel-perfect-fixture':'local-only'}},steps:filtered?[{action:'selectOption',selector:'#company',value:'bank'}]:[],assertions:[{kind:'count',selector:'tbody tr',equals:filtered?1:4},{kind:'text',selector:'#date',equals:'2026-12-09'}]});

function makeBlueprint(filtered=false) {
  const component=(id,selector,region,kind='component')=>({id,selector,region,kind,provenance});
  const components=[component('heading','#heading','header','container'),component('title','#heading h1','header','text'),component('date','#date','header','text'),component('filter','#company','header','control'),component('reset','#reset','header','control'),component('summary','#summary','summary','container'),component('amount','#asset-total','summary','text'),component('rate','#npl-rate','summary','text'),component('table','#risk-table','table','table'),component('headers','#risk-table th','table','collection'),component('chart','#chart','chart','chart')];
  const rowIds=Array.from({length:filtered?1:4},(_,i)=>`row-${i}`);
  rowIds.forEach(id=>components.push(component(id,`#${id}`,'table')));
  const fact=(id,componentId,kind,expected)=>({id,componentId,kind,expected,provenance});
  return {schemaVersion:1,components,
    facts:[fact('title-text','title','text','集团信用风险'),fact('fixed-date','date','text','2026-12-09'),fact('amount-text','amount','text',filtered?'1,000':'2,800'),fact('rate-text','rate','text','1.44%'),fact('column-names','headers','texts',['成员公司','规模（亿）','不良余额（亿）','不良率'])],
    constraints:[{id:'main-left-edges',type:'align',members:['heading','summary','table','chart'],axis:'x',edge:'start',provenance},...(filtered?[]:[{id:'row-rhythm',type:'repeat',members:rowIds,axis:'y',expected:32,provenance}])],
    businessChecks:[{id:'amount-and-rate',componentIds:['amount','rate'],description:'Verify independent expected total and exact percentage.',provenance},{id:'table-values',componentIds:['table'],description:'Verify row amounts, count and percentages.',provenance},{id:'chart-values',componentIds:['chart'],description:'Verify chart unit, data series and real SVG coordinate mapping.',provenance},{id:'filter-controls',componentIds:['filter','reset'],description:'Verify filter, reset and linked content update.',provenance}]};
}

function measuredContract(measurements,viewport,filtered) {
  const get=selector=>{
    const node=measurements.components.find(c=>c.selector===selector);
    if(!node)throw new Error(`Canonical fixture lacks measurement ${selector}`);
    return node.box;
  };
  const rect=(id,b)=>({id,x:Math.floor(b.x),y:Math.floor(b.y),width:Math.ceil(b.x+b.width)-Math.floor(b.x),height:Math.ceil(b.y+b.height)-Math.floor(b.y),critical:true});
  const head=get('#heading'),controls=get('#controls');
  const regions=[rect('header',{x:head.x,y:head.y,width:head.width,height:controls.y+controls.height-head.y}),rect('summary',get('#summary')),rect('table',get('#risk-table')),rect('chart',get('#chart'))];
  for(const r of regions)assert.ok(r.x>=0&&r.y>=0&&r.x+r.width<=viewport.width&&r.y+r.height<=viewport.height,'Canonical region must fit the real viewport');
  const selectors=['#heading','#summary','#risk-table','#chart',...Array.from({length:filtered?1:4},(_,i)=>`#row-${i}`)];
  return {regions,geometry:selectors.map((selector,i)=>({id:`anchor-${i}`,selector,box:get(selector),critical:true}))};
}

async function reportInteractionSmoke(run,executablePath,screenshotPath) {
  const {chromium}=await loadDependency('playwright');
  const browser=await chromium.launch({headless:true,executablePath,timeout:15000,args:['--disable-background-networking','--disable-component-update','--disable-sync','--no-first-run']});
  const errors=[],external=[];
  let context;
  try {
    context=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:'block',acceptDownloads:false});
    context.setDefaultTimeout(10000);
    await context.route('**/*',async route=>{
      const protocol=new URL(route.request().url()).protocol;
      if(['file:','data:','blob:','about:'].includes(protocol))await route.continue();
      else {external.push(route.request().url());await route.abort('blockedbyclient');}
    });
    await context.routeWebSocket('**/*',ws=>{external.push(ws.url());ws.close({code:1008,reason:'Report smoke is local-only'});});
    const page=await context.newPage();
    page.on('pageerror',error=>errors.push(error.message));
    page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
    page.on('requestfailed',request=>errors.push(`${request.url()}: ${request.failure()?.errorText}`));
    const waitImage=async suffix=>page.waitForFunction(suffix=>{
      const image=document.querySelector('#evidence-image');
      return image && image.src.endsWith(suffix) && image.complete && image.naturalWidth>0;
    },suffix);
    await page.goto(pathToFileURL(path.join(run.output,'report.html')).href,{waitUntil:'load'});
    await waitImage('/actual.png');
    const originalEvidence=await page.locator('#report-data').textContent();
    assert.equal(await page.locator('#scene-picker option').count(),1+run.scenes.length+run.responsive.length);
    for(const mode of ['reference','diff','overlay','actual']) {
      await page.locator(`button[data-mode="${mode}"]`).click();
      await waitImage(`/${mode}.png`);
      assert.equal(await page.locator(`button[data-mode="${mode}"]`).getAttribute('aria-pressed'),'true');
    }
    await page.locator('.region-choice').first().click();
    assert.equal(await page.locator('.region-choice.selected').count(),1);
    assert.equal(await page.locator('.region-box.selected').count(),1);
    assert.ok((await page.locator('#region-detail').innerText()).includes('目标'));
    await page.locator('#zoom').focus();
    await page.locator('#zoom').press('End');
    await page.locator('#zoom').press('ArrowLeft');
    assert.equal(await page.locator('#zoom-label').innerText(),'190%');
    assert.equal(await page.locator('#stage').evaluate(node=>node.style.width),'190%');
    await page.locator('#show-regions').uncheck();
    assert.equal(await page.locator('#region-overlay').evaluate(node=>node.hidden),true);
    await page.locator('#show-regions').check();
    await page.locator('#scene-picker').selectOption({label:'filtered'});
    await waitImage('/scenes/filtered/actual.png');
    await page.locator('button[data-mode="diff"]').click();
    await waitImage('/scenes/filtered/diff.png');
    await page.locator('#scene-picker').selectOption({label:'between-widths'});
    await waitImage('/responsive/between-widths/actual.png');
    assert.equal(await page.locator('button[data-mode="diff"]').isDisabled(),true);
    assert.equal(await page.locator('button[data-mode="reference"]').isDisabled(),true);
    assert.equal(await page.locator('#report-data').textContent(),originalEvidence,'Viewer controls must not modify embedded scored evidence');
    await page.screenshot({path:screenshotPath,fullPage:true});
    await page.goto(pathToFileURL(path.join(run.output,'scenes','filtered','report.html')).href,{waitUntil:'load'});
    await waitImage('/scenes/filtered/actual.png');
    assert.equal(await page.locator('#scene-picker option').count(),1);
    await page.locator('button[data-mode="reference"]').click();
    await waitImage('/scenes/filtered/reference.png');
    assert.deepEqual(external,[],'Report must not request external resources');
    assert.deepEqual(errors,[],'Report must not emit browser or resource errors');
    return {sceneSwitch:true,imageModes:4,regionSelection:true,keyboardZoom:true,overlayToggle:true,childReportPaths:true,embeddedEvidenceUnchanged:true,externalRequests:0,browserErrors:0};
  } finally {if(context)await context.close().catch(()=>{});await browser.close();}
}

export async function browserUpgradeTest({outDir}={}) {
  if(!outDir)throw new Error('browserUpgradeTest requires a local output directory.');
  await fs.mkdir(path.resolve(outDir),{recursive:true});
  const root=await fs.mkdtemp(path.join(path.resolve(outDir),'browser-v2-'));
  const source=path.join(root,'source'),session=path.join(root,'contract');
  await fs.mkdir(source);await fs.mkdir(session);
  const canonical=await fs.readFile(path.join(SKILL_ROOT,'assets/self-test/upgrade.html'),'utf8');
  const html=path.join(source,'index.html');await fs.writeFile(html,canonical);
  await fs.copyFile(path.join(SKILL_ROOT,'assets/self-test/upgrade-checks.mjs'),path.join(session,'business-checks.mjs'));
  const variants=[{id:'primary',viewport:{width:840,height:640,deviceScaleFactor:1},filtered:false},{id:'filtered',viewport:{width:840,height:640,deviceScaleFactor:1},filtered:true},{id:'tablet',viewport:{width:560,height:640,deviceScaleFactor:1},filtered:false}];
  for(const v of variants)await writeJSON(path.join(session,`blueprint-${v.id}.json`),makeBlueprint(v.filtered));
  const base={schemaVersion:2,target:{root:source,file:'index.html'},sourceRoot:source,viewport:variants[0].viewport,capture:{timeoutMs:15000,locale:'zh-CN',timezoneId:'Asia/Shanghai',colorScheme:'light',fullPage:false,readySelector:'body[data-ready="true"]'},state:state('primary'),checksFile:'business-checks.mjs',blueprintFile:'blueprint-primary.json',interactions:[{id:'filter-bank',steps:[{action:'selectOption',selector:'#company',value:'bank'}],assertions:[{kind:'count',selector:'tbody tr',equals:1},{kind:'text',selector:'#asset-total',equals:'1,000'}]},{id:'reset-all',steps:[{action:'click',selector:'#reset'}],assertions:[{kind:'count',selector:'tbody tr',equals:4},{kind:'text',selector:'#asset-total',equals:'2,800'}]}],acceptance:{interactions:{mode:'required'},business:{mode:'required'}},regions:[],geometry:[],scenes:[],responsive:[]};
  await writeJSON(path.join(session,'config.pending.json'),{...base,note:'Synthetic fixture configuration. Actual reference images and measured anchors must be generated by a successful real browser launch before sealing.'});
  const report={schemaVersion:1,kind:'synthetic-browser-instrumentation',status:'blocked',output:root,startedAt:new Date().toISOString(),browserCases:[],passed:0,failed:0,limitations:['Canonical HTML-generated references validate the instrumentation and mutations only. They do not measure reconstruction of unknown screenshots.'],prepared:{source:html,session,fixtures:variants.map(v=>v.id)}};
  try {
    report.environment=await doctor({launch:true});
    if(!report.environment.ready||report.environment.browser.launchTest!=='passed') {
      report.blocker=report.environment.browser?.error||'Required pinned runtime is unavailable.';
      await writeJSON(path.join(root,'browser-upgrade-results.json'),report);return report;
    }
    const {sealConfig,runSession,verifyContract}=await import('./pph.mjs');
    const viewContracts=[];
    for(const v of variants) {
      const goldenDir=path.join(root,'canonical',v.id);
      const captureConfig={...base,viewport:v.viewport,state:state(v.id,v.filtered),blueprint:makeBlueprint(v.filtered)};
      const golden=await capturePage({config:captureConfig,configDir:session,outDir:goldenDir});
      assert.equal(golden.readiness.pass,true,`Canonical ${v.id} screenshot must be genuinely stable`);
      assert.equal(golden.pass,true,`Canonical ${v.id} content, controls and business checks must pass before it becomes a reference`);
      const measured=measuredContract(await readJSON(path.join(goldenDir,'measurements.json')),v.viewport,v.filtered);
      const ref=`reference-${v.id}.png`;
      const prep=spawnSync(pythonInfo().executable,[path.join(SKILL_ROOT,'scripts/prepare.py'),'--input',path.join(goldenDir,'actual.png'),'--output',path.join(session,ref),'--width',String(v.viewport.width),'--height',String(v.viewport.height),'--dpr','1','--source-type','screenshot'],{encoding:'utf8',timeout:30000});
      if(prep.status!==0)throw new Error(prep.stderr||prep.stdout||'Canonical reference preparation failed');
      viewContracts.push({id:v.id,viewport:v.viewport,state:state(v.id,v.filtered),blueprintFile:`blueprint-${v.id}.json`,reference:{image:ref,calibration:`reference-${v.id}.calibration.json`},...measured});
    }
    const [primary,...scenes]=viewContracts;
    const config={...base,...primary,scenes,responsive:[{id:'between-widths',viewport:{width:700,height:640,deviceScaleFactor:1},blueprintFile:'blueprint-primary.json',reason:'Intermediate width checks structure, content and business behavior without claiming a pixel reference.'}]};
    delete config.id;
    const configPath=path.join(session,'config.json');await writeJSON(configPath,config);
    const sealed=await sealConfig(configPath);report.contractDigest=sealed.digest;
    const record=(id,details)=>{report.browserCases.push({id,pass:true,...details});report.passed++;};
    const baseline=await runSession(configPath);
    assert.equal(baseline.status,'automated_pass_review_required','All unchanged canonical scenes must pass automatic gates');
    record('default-state',{run:baseline.output,overall:baseline.compare.overall.matchPercent});
    const filtered=baseline.scenes.find(s=>s.id==='filtered'),tablet=baseline.scenes.find(s=>s.id==='tablet');
    assert.equal(filtered.capture.blueprint.pass,true);assert.equal(filtered.compare.visualPassed,true);assert.equal(filtered.capture.readiness.state.stepCount,1);
    record('independent-filtered-state',{overall:filtered.compare.overall.matchPercent});
    assert.equal(tablet.capture.blueprint.pass,true);assert.equal(tablet.compare.visualPassed,true);record('narrow-viewport-reference',{overall:tablet.compare.overall.matchPercent});
    assert.equal(baseline.responsive[0].gates.pixels.status,'no_reference');assert.equal(baseline.responsive[0].capture.blueprint.pass,true);record('intermediate-width-structure',{pixelScore:null});
    assert.equal(baseline.capture.provenance.capabilities.platformFonts,true);assert.equal(baseline.capture.provenance.capabilities.matchedStyles,true);record('actual-font-and-style-provenance',{capabilities:baseline.capture.provenance.capabilities});
    record('local-report-interaction-smoke',await reportInteractionSmoke(baseline,report.environment.browser.path,path.join(root,'report-ui-smoke.png')));

    await fs.writeFile(html,canonical.replace("rate.toFixed(2)+'%'","(rate*10).toFixed(2)+'%'"));
    const wrongRate=await runSession(configPath);
    assert.equal(wrongRate.status,'failed');assert.equal(wrongRate.capture.business.pass,false);
    assert.ok(wrongRate.capture.blueprint.facts.some(f=>f.id==='rate-text'&&!f.pass));
    record('wrong-percentage-rejected',{run:wrongRate.output,overall:wrongRate.compare?.overall.matchPercent,exactFactFailed:true,businessFailed:true});

    await fs.writeFile(html,canonical.replace('--row-height:32px','--row-height:34px'));
    const rowDrift=await runSession(configPath);
    assert.equal(rowDrift.status,'failed');assert.equal(rowDrift.capture.geometry.pass,false);
    const measurements=await readJSON(path.join(rowDrift.output,'measurements.json'));
    const diagnosis=diagnoseRun({capture:rowDrift.capture,compare:rowDrift.compare,measurements,blueprint:makeBlueprint(false),provenance:await readJSON(path.join(rowDrift.output,'provenance.json'))});
    assert.ok(diagnosis.hypotheses.some(h=>h.type==='repeated-spacing-drift'||h.kind==='repeated-spacing-drift'),'Cumulative row drift should be diagnosed from real measured anchors');
    record('cumulative-row-drift-diagnosed',{run:rowDrift.output,hypothesisTypes:diagnosis.hypotheses.map(h=>h.type||h.kind)});
    const sourceBefore=await fs.readFile(html,'utf8');
    const probe=await probeStyles({config:{...config,blueprint:makeBlueprint(false)},configDir:session,outDir:path.join(root,'row-probe'),proposals:[{id:'cell-height',selector:'#risk-table tbody td',property:'height',value:'32px'}]});
    assert.equal(probe.status,'completed');assert.equal(probe.trials[0].restored,true);assert.equal(probe.trials[0].supportsHypothesis,true);assert.equal(await fs.readFile(html,'utf8'),sourceBefore);
    record('reversible-style-probe',{baseline:probe.baseline.compare.overall.matchPercent,trial:probe.trials[0].compare.overall.matchPercent,restoration:probe.trials[0].restoration,sourceUnchanged:true});

    await fs.writeFile(html,canonical);
    assert.equal((await verifyContract(configPath)).lock.digest,sealed.digest);
    const repaired=await runSession(configPath);assert.equal(repaired.status,'automated_pass_review_required');
    record('same-contract-repair',{run:repaired.output,overall:repaired.compare.overall.matchPercent,contractUnchanged:true});

    // A same-tag/same-ID replacement can look identical while losing object
    // state or handlers. The probe must refuse to certify its restoration.
    const replacementScript=`<script>const originalProbeNode=document.querySelector('#asset-total');const replacementObserver=new MutationObserver(()=>{if(!originalProbeNode.isConnected)return;const replacement=originalProbeNode.cloneNode(true);originalProbeNode.replaceWith(replacement);replacementObserver.disconnect();});replacementObserver.observe(originalProbeNode,{attributes:true,attributeFilter:['style']});</script>`;
    const replacementFixture=canonical.replace('</body>',replacementScript+'</body>');
    await fs.writeFile(html,replacementFixture);
    const replacementProbe=await probeStyles({config:{...config,blueprint:makeBlueprint(false)},configDir:session,outDir:path.join(root,'identity-probe'),proposals:[{id:'replace-same-id',selector:'#asset-total',property:'font-size',value:'25px'}]});
    assert.equal(replacementProbe.status,'failed');
    assert.equal(replacementProbe.trials.length,1);
    assert.equal(replacementProbe.trials[0].restored,false);
    assert.match(replacementProbe.trials[0].restorationError,/identity/i);
    assert.equal(replacementProbe.suggestedRepairs.length,0);
    assert.equal(await fs.readFile(html,'utf8'),replacementFixture);
    record('replaced-dom-identity-rejected',{restored:false,suggestedRepairs:0,sourceUnchanged:true,reason:replacementProbe.trials[0].restorationError});
    report.status='passed';report.finalRun=repaired.output;
  }catch(error){report.status='failed';report.failed++;report.browserCases.push({id:'integration',pass:false,error:error.message});report.error=error.stack;}
  finally {await fs.writeFile(html,canonical);report.completedAt=new Date().toISOString();await writeJSON(path.join(root,'browser-upgrade-results.json'),report);}
  return report;
}
