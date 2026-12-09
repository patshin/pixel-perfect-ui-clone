/** Local, deterministic browser capture. Never sends reference images to a service. */
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import http from 'node:http';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { AsyncLocalStorage } from 'node:async_hooks';
import { loadDependency } from './runtime.mjs';
import { compareImages } from './compare.mjs';

const LOOPBACK = new Set(['localhost', '127.0.0.1', '[::1]']);
const MAX_LAYOUT_ERROR = 2;
const MIME = { '.html':'text/html; charset=utf-8', '.htm':'text/html; charset=utf-8', '.css':'text/css; charset=utf-8', '.js':'text/javascript; charset=utf-8', '.mjs':'text/javascript; charset=utf-8', '.json':'application/json; charset=utf-8', '.svg':'image/svg+xml', '.png':'image/png', '.jpg':'image/jpeg', '.jpeg':'image/jpeg', '.webp':'image/webp', '.gif':'image/gif', '.ico':'image/x-icon', '.woff':'font/woff', '.woff2':'font/woff2', '.ttf':'font/ttf', '.otf':'font/otf', '.wasm':'application/wasm' };
const status = (pass, extra={}) => ({ status:pass===null ? 'not_run' : pass ? 'passed' : 'failed', pass, ...extra });
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const within = (root, file) => { const rel=path.relative(root,file); return rel==='' || (!rel.startsWith(`..${path.sep}`) && rel!=='..' && !path.isAbsolute(rel)); };
const safeURL = input => { try { const u=new URL(input); return `${u.origin}${u.pathname}`; } catch { return '[unparseable URL]'; } };
const safeError = err => { const message=String(err?.message || err).replace(/https?:\/\/[^\s<>"']+/g, safeURL).replace(/\u001b\[[0-9;]*m/g,''); return message.length>1400 ? message.slice(0,350)+'\n…\n'+message.slice(-1000) : message; };

function localOrigin(input) {
  const u=new URL(input);
  if (!['http:','https:'].includes(u.protocol) || !LOOPBACK.has(u.hostname) || u.username || u.password) {
    throw new Error('Only explicit loopback HTTP(S) targets/origins are allowed.');
  }
  return u.origin;
}

/** Validate all browser-contract fields before a session is sealed. */
export function validateCaptureConfig(config) {
  const object=(value,label)=>{if(!value||typeof value!=='object'||Array.isArray(value))throw new Error(`${label} must be an object.`);};
  const text=(value,label,allowEmpty=false)=>{if(typeof value!=='string'||(!allowEmpty&&!value.trim())||value.includes('\0'))throw new Error(`${label} must be ${allowEmpty?'a':'a nonempty'} string without NUL characters.`);};
  const list=(value,label)=>{if(value!==undefined&&!Array.isArray(value))throw new Error(`${label} must be an array.`);};
  const bool=(value,label)=>{if(value!==undefined&&typeof value!=='boolean')throw new Error(`${label} must be a boolean.`);};
  const uniqueId=(item,ids,label)=>{text(item.id,`${label}.id`);if(!/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(item.id)||ids.has(item.id))throw new Error(`${label}.id must be unique and contain only safe letters, digits, hyphens or underscores.`);ids.add(item.id);};
  const selector=(value,label)=>{
    text(value,label);
    if (/^(text|role|xpath|id|data-testid)=/.test(value)||value.includes('>>')||/:has-text\(|:text(?:-is|-matches)?\(/.test(value)) throw new Error(`${label} must be a CSS selector, not a Playwright-only selector.`);
  };
  object(config,'Capture configuration');
  object(config.viewport,'viewport');
  const v=config.viewport;
  if (![v.width,v.height].every(n=>Number.isInteger(n) && n>0 && n<=16384)) throw new Error('viewport.width and viewport.height must be positive CSS-pixel integers (maximum 16384).');
  const dpr=v.deviceScaleFactor ?? 1;
  if (!Number.isFinite(dpr)||dpr<=0||dpr>4||![v.width*dpr,v.height*dpr].every(Number.isInteger)) throw new Error('deviceScaleFactor must be > 0 and <= 4 and yield integral physical screenshot dimensions.');
  bool(v.isMobile,'viewport.isMobile');bool(v.hasTouch,'viewport.hasTouch');
  object(config.target,'target');
  if (!!config.target.file===!!config.target.url) throw new Error('Set exactly one target.file or target.url.');
  if (config.target.file!==undefined)text(config.target.file,'target.file');
  if (config.target.root!==undefined)text(config.target.root,'target.root');
  if (config.target.url!==undefined){text(config.target.url,'target.url');localOrigin(config.target.url);}
  if (config.network!==undefined)object(config.network,'network');
  list(config.network?.allowedOrigins,'network.allowedOrigins');
  for (const value of config.network?.allowedOrigins || []) {
    text(value,'network.allowedOrigins entry');
    if (new URL(value).origin!==value) throw new Error('network.allowedOrigins must contain exact origins without paths or trailing slashes.');
    localOrigin(value);
  }
  if(config.capture!==undefined)object(config.capture,'capture');
  const c=config.capture || {};
  bool(c.fullPage,'capture.fullPage');
  if(c.timeoutMs!==undefined&&(!Number.isInteger(c.timeoutMs)||c.timeoutMs<100||c.timeoutMs>120000))throw new Error('capture.timeoutMs must be an integer between 100 and 120000.');
  if(c.colorScheme!==undefined&&!['light','dark','no-preference'].includes(c.colorScheme))throw new Error('capture.colorScheme must be light, dark or no-preference.');
  if(c.locale!==undefined){text(c.locale,'capture.locale');Intl.getCanonicalLocales(c.locale);}
  if(c.timezoneId!==undefined){text(c.timezoneId,'capture.timezoneId');new Intl.DateTimeFormat('en',{timeZone:c.timezoneId});}
  if(c.readySelector!==undefined)selector(c.readySelector,'capture.readySelector');
  if(c.readyFunction!==undefined)text(c.readyFunction,'capture.readyFunction');
  if(c.scroll!==undefined){object(c.scroll,'capture.scroll');for(const k of ['x','y'])if(c.scroll[k]!==undefined&&(!Number.isFinite(c.scroll[k])||c.scroll[k]<0))throw new Error(`capture.scroll.${k} must be a finite nonnegative CSS-pixel coordinate.`);}
  list(config.geometry,'geometry');
  const geometryIds=new Set();
  for (const [index,g] of (config.geometry || []).entries()) {
    const label=`geometry[${index}]`;object(g,label);uniqueId(g,geometryIds,label);selector(g.selector,`${label}.selector`);object(g.box,`${label}.box`);
    if(!['x','y','width','height'].every(k=>Number.isFinite(g.box[k]))||g.box.width<=0||g.box.height<=0)throw new Error(`${label}.box requires finite x, y and positive width, height in CSS pixels.`);
    bool(g.critical,`${label}.critical`);
    if(g.tolerance!==undefined&&g.tolerance!==MAX_LAYOUT_ERROR)throw new Error('Geometry tolerance is fixed at 2 CSS pixels.');
  }
  list(config.interactions,'interactions');
  const interactionIds=new Set();
  for(const [index,scenario] of (config.interactions || []).entries()) {
    const label=`interactions[${index}]`;object(scenario,label);uniqueId(scenario,interactionIds,label);
    if(!Array.isArray(scenario.steps)||scenario.steps.length===0||!Array.isArray(scenario.assertions)||scenario.assertions.length===0)throw new Error(`${label} needs at least one step and at least one assertion.`);
    for(const [i,item] of scenario.steps.entries()) {
      const field=`${label}.steps[${i}]`;object(item,field);selector(item.selector,`${field}.selector`);
      if(!['click','fill','selectOption','check','uncheck','hover','press'].includes(item.action))throw new Error(`${field}.action is not supported.`);
      if(item.action==='fill')text(item.value,`${field}.value`,true);
      if(item.action==='press')text(item.key ?? item.value,`${field}.key`);
      if(item.action==='selectOption') {
        const option=value=>{
          if(typeof value==='string')return;
          object(value,`${field}.value option`);
          if(!Object.keys(value).length||Object.keys(value).some(k=>!['value','label','index'].includes(k)))throw new Error(`${field}.value option supports value, label or index.`);
          for(const k of ['value','label'])if(value[k]!==undefined)text(value[k],`${field}.value.${k}`,true);
          if(value.index!==undefined&&(!Number.isInteger(value.index)||value.index<0))throw new Error(`${field}.value.index must be a nonnegative integer.`);
          if(value.value===undefined&&value.label===undefined&&value.index===undefined)throw new Error(`${field}.value option must specify value, label or index.`);
        };
        if(Array.isArray(item.value))item.value.forEach(option);else option(item.value);
      }
    }
    for(const [i,item] of scenario.assertions.entries()) {
      const field=`${label}.assertions[${i}]`;object(item,field);selector(item.selector,`${field}.selector`);
      if(!['text','count','visible','attribute','value'].includes(item.kind))throw new Error(`${field}.kind is not supported.`);
      if(item.kind==='text') {
        if(item.equals===undefined&&item.contains===undefined)throw new Error(`${field} requires equals or contains.`);
        if(item.equals!==undefined)text(item.equals,`${field}.equals`,true);
        if(item.contains!==undefined)text(item.contains,`${field}.contains`);
      } else if(item.kind==='count') {
        if(!Number.isInteger(item.equals)||item.equals<0)throw new Error(`${field}.equals must be a nonnegative integer.`);
      } else if(item.kind==='visible') {
        if(typeof item.equals!=='boolean')throw new Error(`${field}.equals must be a boolean.`);
      } else if(item.kind==='attribute') {
        text(item.name,`${field}.name`);
        if(item.equals!==null)text(item.equals,`${field}.equals`,true);
      } else text(item.equals,`${field}.equals`,true);
    }
  }
  if(config.state!==undefined) {
    object(config.state,'state');
    const state=config.state;
    if(Object.keys(state).some(k=>!['id','steps','assertions','storage','clock'].includes(k)))throw new Error('state supports id, steps, assertions, storage and clock.');
    if(state.id!==undefined)text(state.id,'state.id');
    list(state.steps,'state.steps');list(state.assertions,'state.assertions');
    // Reuse the exact action/assertion schema. The fallback entries below are
    // validation sentinels only and are never executed as state operations.
    if(state.steps?.length || state.assertions?.length) validateCaptureConfig({...config,state:undefined,interactions:[{
      id:'state-schema',steps:state.steps?.length?state.steps:[{action:'hover',selector:'html'}],
      assertions:state.assertions?.length?state.assertions:[{kind:'visible',selector:'html',equals:true}]
    }]});
    if((state.steps||[]).length>100||(state.assertions||[]).length>100)throw new Error('State setup is limited to 100 steps and assertions.');
    if(state.clock!==undefined){text(state.clock,'state.clock');if(!/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d\d:\d\d)$/.test(state.clock)||!Number.isFinite(Date.parse(state.clock)))throw new Error('state.clock must be an ISO date-time with an explicit timezone.');}
    if(state.storage!==undefined){
      object(state.storage,'state.storage');
      if(Object.keys(state.storage).some(k=>k!=='localStorage'))throw new Error('state.storage supports localStorage only.');
      if(state.storage.localStorage!==undefined){object(state.storage.localStorage,'state.storage.localStorage');for(const [k,value] of Object.entries(state.storage.localStorage)){text(k,'localStorage key');text(value,'localStorage value',true);}}
    }
  }
  if(config.checksFile!==undefined)text(config.checksFile,'checksFile');
  return config;
}

async function startStaticServer(target, configDir) {
  const root=await fs.realpath(path.resolve(configDir,target.root || '.'));
  const file=await fs.realpath(path.resolve(root,target.file));
  if (!within(root,file) || !(await fs.stat(file)).isFile()) throw new Error('target.file must be a regular file inside target.root.');
  const entry='/'+path.relative(root,file).split(path.sep).map(encodeURIComponent).join('/');
  const server=http.createServer(async (req,res)=>{
    try {
      if (!['GET','HEAD'].includes(req.method)) { res.writeHead(405,{'Allow':'GET, HEAD'}); res.end(); return; }
      const url=new URL(req.url,'http://127.0.0.1');
      const decoded=decodeURIComponent(url.pathname);
      if (decoded.includes('\0') || decoded.includes('\\')) { res.writeHead(400);res.end();return; }
      let candidate=path.resolve(root,`.${decoded}`);
      if (!within(root,candidate)) { res.writeHead(403);res.end();return; }
      let st=await fs.stat(candidate);
      if (st.isDirectory()) { candidate=path.join(candidate,'index.html'); st=await fs.stat(candidate); }
      const real=await fs.realpath(candidate);
      if (!within(root,real) || !st.isFile()) { res.writeHead(403);res.end();return; }
      res.writeHead(200,{'Content-Type':MIME[path.extname(real).toLowerCase()] || 'application/octet-stream','Content-Length':st.size,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
      if (req.method==='HEAD') {res.end();return;}
      const stream=fsSync.createReadStream(real);
      stream.on('error',()=>res.destroy());
      stream.pipe(res);
    } catch { if (!res.headersSent) res.writeHead(404);res.end(); }
  });
  server.requestTimeout=15000;
  await new Promise((resolve,reject)=>{ server.once('error',reject);server.listen(0,'127.0.0.1',resolve); });
  const origin=`http://127.0.0.1:${server.address().port}`;
  return {url:origin+entry,origin,root,close:()=>new Promise(resolve=>{server.close(resolve);server.closeAllConnections?.();})};
}

export async function browserExecutable(chromium) {
  const run=promisify(execFile);
  const failures=[];
  const probe=async (file,source)=>{
    try {
      await fs.access(file,fsSync.constants.X_OK);
      const {stdout,stderr}=await run(file,['--version'],{timeout:5000,maxBuffer:256000,windowsHide:true});
      return {path:file,source,reportedVersion:String(stdout || stderr).trim().slice(0,250)};
    } catch(err) {failures.push({path:file,error:safeError(err)});return null;}
  };
  if (process.env.PPH_BROWSER_EXECUTABLE) {
    const result=await probe(path.resolve(process.env.PPH_BROWSER_EXECUTABLE),'PPH_BROWSER_EXECUTABLE');
    if(result)return result;
    throw new Error('PPH_BROWSER_EXECUTABLE is not a working browser: '+failures[0]?.error);
  }
  const bundled=chromium.executablePath();
  if (fsSync.existsSync(bundled)) {const result=await probe(bundled,'playwright-managed');if(result)return result;}
  const options=process.platform==='darwin'
    ? ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/Applications/Chromium.app/Contents/MacOS/Chromium']
    : process.platform==='win32'
      ? [process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA,'Google/Chrome/Application/chrome.exe'),process.env.LOCALAPPDATA && path.join(process.env.LOCALAPPDATA,'Chromium/Application/chrome.exe'),path.join(process.env.PROGRAMFILES || 'C:\\Program Files','Google/Chrome/Application/chrome.exe'),path.join(process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)','Microsoft/Edge/Application/msedge.exe')].filter(Boolean)
      : ['/usr/bin/chromium','/usr/bin/chromium-browser','/usr/bin/google-chrome','/opt/google/chrome/chrome'];
  for (const file of options) if (fsSync.existsSync(file)) {const result=await probe(file,'system-browser');if(result)return result;}
  throw new Error('No usable Chromium executable found. Run the skill setup command, or set PPH_BROWSER_EXECUTABLE to an installed browser. '+failures.map(f=>`${f.path}: ${f.error}`).join('; '));
}

function instrument(page, diagnostics, scenario) {
  page.on('pageerror',err=>diagnostics.pageErrors.push({scenario,message:safeError(err)}));
  page.on('console',message=>{if(message.type()==='error')diagnostics.consoleErrors.push({scenario,message:safeError(message.text())});});
  page.on('requestfailed',request=>diagnostics.failedRequests.push({scenario,url:safeURL(request.url()),failure:request.failure()?.errorText || 'failed'}));
  page.on('response',response=>{if(response.status()>=400)diagnostics.httpErrors.push({scenario,url:safeURL(response.url()),status:response.status()});});
}

async function makeContext(browser, config, allowed, diagnostics, scenario) {
  const v=config.viewport;
  const c=config.capture || {};
  const context=await browser.newContext({viewport:{width:v.width,height:v.height},deviceScaleFactor:v.deviceScaleFactor ?? 1,isMobile:v.isMobile ?? false,hasTouch:v.hasTouch ?? false,locale:c.locale || 'zh-CN',timezoneId:c.timezoneId || 'Asia/Shanghai',colorScheme:c.colorScheme || 'light',reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:false});
  context.setDefaultTimeout(c.timeoutMs || 15000);
  context.setDefaultNavigationTimeout(c.timeoutMs || 15000);
  await context.route('**/*',async route=>{
    const u=new URL(route.request().url());
    if (['data:','blob:','about:'].includes(u.protocol)) {await route.continue();return;}
    if (['http:','https:'].includes(u.protocol) && allowed.has(u.origin) && LOOPBACK.has(u.hostname)) {await route.continue();return;}
    diagnostics.blockedRequests.push({scenario,origin:u.origin,protocol:u.protocol});
    await route.abort('blockedbyclient');
  });
  if (typeof context.routeWebSocket!=='function') {
    await context.close();
    throw new Error('This Playwright version cannot enforce WebSocket routing. Install the pinned runtime.');
  }
  await context.routeWebSocket('**/*',ws=>{
    const u=new URL(ws.url());
    const equivalent=`${u.protocol==='wss:'?'https:':'http:'}//${u.host}`;
    if (['ws:','wss:'].includes(u.protocol) && LOOPBACK.has(u.hostname) && allowed.has(equivalent)) ws.connectToServer();
    else {diagnostics.blockedRequests.push({scenario,origin:u.origin,protocol:u.protocol});ws.close({code:1008,reason:'External networking blocked'});}
  });
  if(config.state?.storage?.localStorage) {
    await context.addInitScript(({entries,origin})=>{
      if(location.origin===origin)for(const [key,value] of entries)localStorage.setItem(key,value);
    },{entries:Object.entries(config.state.storage.localStorage),origin:[...allowed][0]});
  }
  context.on('page',page=>instrument(page,diagnostics,scenario));
  const page=await context.newPage();
  if(config.state?.clock) await page.clock.setFixedTime(new Date(config.state.clock));
  return {context,page};
}

async function ready(page,url,config) {
  const c=config.capture || {};
  const timeout=c.timeoutMs || 15000;
  const response=await page.goto(url,{waitUntil:'domcontentloaded',timeout});
  if (response && response.status()>=400) throw new Error(`Target returned HTTP ${response.status()}.`);
  if (c.readySelector) await page.locator(c.readySelector).waitFor({state:'visible',timeout});
  if (c.readyFunction) await page.waitForFunction(c.readyFunction,undefined,{timeout});
  await page.waitForFunction(()=>document.fonts.status==='loaded',undefined,{timeout});
  const resources=await resourceReadiness(page,timeout);
  const scroll=c.scroll || {x:0,y:0};
  await page.evaluate(({x,y})=>window.scrollTo(x,y),{x:scroll.x||0,y:scroll.y||0});
  await page.mouse.move(-1,-1);
  return resources;
}

async function resourceReadiness(page,timeout) {
  const resources=await page.evaluate(async timeoutMs=>{
    const timeoutPromise=new Promise((_,reject)=>setTimeout(()=>reject(new Error('Font/image decode readiness timeout.')),timeoutMs));
    const wait=async()=>{
      await document.fonts.ready;
      const images=Array.from(document.images);
      await Promise.all(images.map(async img=>{
        if (!img.complete) await new Promise((resolve,reject)=>{ img.addEventListener('load',resolve,{once:true});img.addEventListener('error',()=>reject(new Error('Image failed to load.')),{once:true}); });
        if (img.currentSrc || img.src) {
          if (img.naturalWidth===0) throw new Error('Image has no decoded pixels.');
          await img.decode();
        }
      }));
      return {fontsStatus:document.fonts.status,fontFaces:Array.from(document.fonts).map(f=>({family:f.family,status:f.status,weight:f.weight,style:f.style})),imageCount:images.length};
    };
    return Promise.race([wait(),timeoutPromise]);
  },timeout);
  if (resources.fontFaces.some(f=>f.status==='error')) throw new Error('One or more font faces failed to load.');
  return resources;
}

async function prepareState(page,url,config) {
  await ready(page,url,config);
  const state=config.state || {};
  for(const item of state.steps || [])await step(page,item);
  const assertions=[];
  for(const item of state.assertions || [])assertions.push(await assertion(page,item,config.capture?.timeoutMs || 15000));
  const resources=await resourceReadiness(page,config.capture?.timeoutMs || 15000);
  return {...resources,state:{id:state.id || 'default',stepCount:(state.steps || []).length,assertions,clock:state.clock || null,storageKeys:Object.keys(state.storage?.localStorage || {})}};
}

async function stableScreenshot(page,outDir,config) {
  let previous;
  let final;
  let stable=false;
  let captures=0;
  const hashes=[];
  for (let n=0;n<5;n++) {
    final=await page.screenshot({type:'png',fullPage:!!config.capture?.fullPage,animations:'disabled',caret:'hide',scale:'device',timeout:config.capture?.timeoutMs || 15000});
    captures++;
    hashes.push(hash(final));
    if (previous && final.equals(previous)) {stable=true;break;}
    previous=final;
    if (n<4) await page.waitForTimeout(150);
  }
  await fs.writeFile(path.join(outDir,'actual.png'),final);
  return {stable,captures,hashes,screenshot:'actual.png',sha256:hash(final),fullPage:!!config.capture?.fullPage,scale:'device'};
}

async function measure(page,config) {
  return page.evaluate(({fullPage,geometrySelectors,blueprintComponents})=>{
    const vv=window.visualViewport;
    const viewport={innerWidth:innerWidth,innerHeight:innerHeight,devicePixelRatio:devicePixelRatio,scrollX:scrollX,scrollY:scrollY,visualViewport:vv?{width:vv.width,height:vv.height,scale:vv.scale}:null};
    const box=el=>{const r=el.getBoundingClientRect();return{x:r.x+(fullPage?scrollX:0),y:r.y+(fullPage?scrollY:0),width:r.width,height:r.height};};
    const styleKeys=['display','position','fontFamily','fontSize','fontWeight','lineHeight','letterSpacing','color','backgroundColor','borderTopWidth','borderTopColor','borderTopStyle','borderRightWidth','borderBottomWidth','borderLeftWidth','borderRadius','paddingTop','paddingRight','paddingBottom','paddingLeft','marginTop','marginRight','marginBottom','marginLeft','gap','rowGap','columnGap','textAlign','overflowX','overflowY','width','height','minWidth','minHeight','maxWidth','maxHeight','boxSizing','borderCollapse','tableLayout','alignItems','justifyContent','flexDirection','gridTemplateColumns','whiteSpace','wordBreak','textOverflow','verticalAlign'];
    const selectorCache=new WeakMap();
    const uniqueSelector=el=>{
      if(!el)return null;
      if(selectorCache.has(el))return selectorCache.get(el);
      if(el.id){const id='#'+CSS.escape(el.id);if(document.querySelectorAll(id).length===1){selectorCache.set(el,id);return id;}}
      const parts=[];let node=el;
      while(node && node.nodeType===1){
        const tag=node.localName;const siblings=node.parentElement?Array.from(node.parentElement.children).filter(n=>n.localName===tag):[node];
        parts.unshift(tag+(siblings.length>1?':nth-of-type('+(siblings.indexOf(node)+1)+')':''));
        const candidate=parts.join(' > ');
        if(document.querySelectorAll(candidate).length===1){selectorCache.set(el,candidate);return candidate;}
        node=node.parentElement;
      }
      const result=parts.join(' > ');selectorCache.set(el,result);return result;
    };
    const mapped=new Map();const candidateSet=new Set(document.querySelectorAll('html,body,div,span,header,nav,main,aside,section,article,footer,h1,h2,h3,h4,p,button,input,select,textarea,label,table,thead,tbody,tr,th,td,svg,canvas,img,a,[role],[data-pph]'));
    for(const component of blueprintComponents){try{for(const node of document.querySelectorAll(component.selector)){mapped.set(node,[...(mapped.get(node)||[]),component.id]);candidateSet.add(node);let parent=node.parentElement;while(parent){candidateSet.add(parent);parent=parent.parentElement;}}}catch{}}
    for(const anchor of geometrySelectors){try{for(const node of document.querySelectorAll(anchor.selector)){candidateSet.add(node);let parent=node.parentElement;while(parent){candidateSet.add(parent);parent=parent.parentElement;}}}catch{}}
    const components=[];
    const rasterCandidates=[];
    const candidates=Array.from(candidateSet).sort((a,b)=>Number(mapped.has(b))-Number(mapped.has(a)));
    for (const el of candidates) {
      const r=el.getBoundingClientRect();
      const cs=getComputedStyle(el);
      if (r.width<=0||r.height<=0||cs.display==='none'||cs.visibility==='hidden') continue;
      if (!fullPage && (r.bottom<=0||r.right<=0||r.top>=innerHeight||r.left>=innerWidth)) continue;
      const ancestors=[];let ancestor=el.parentElement;while(ancestor && ancestors.length<30){ancestors.push(uniqueSelector(ancestor));ancestor=ancestor.parentElement;}
      const record={selector:uniqueSelector(el),parentSelector:uniqueSelector(el.parentElement),ancestors,componentIds:mapped.get(el)||[],tag:el.tagName.toLowerCase(),id:el.id || null,classes:el.getAttribute('class'),role:el.getAttribute('role'),box:box(el),text:(el.innerText || el.getAttribute('aria-label') || el.textContent || '').trim().slice(0,500),style:Object.fromEntries(styleKeys.map(k=>[k,cs[k]]))};
      if (components.length<4000) components.push(record);
      if (['IMG','CANVAS'].includes(el.tagName) && r.width*r.height>innerWidth*innerHeight*0.12) rasterCandidates.push({tag:record.tag,id:record.id,box:record.box,viewportAreaFraction:r.width*r.height/(innerWidth*innerHeight),review:'Inspect source: real photos/charts are allowed; screenshot substitutes for UI are not.'});
    }
    const geometry=geometrySelectors.map(g=>{
      try {
        const nodes=document.querySelectorAll(g.selector);
        if(nodes.length!==1)return {id:g.id,selector:g.selector,count:nodes.length,actual:null};
        const cs=getComputedStyle(nodes[0]);
        return{id:g.id,selector:g.selector,measuredSelector:uniqueSelector(nodes[0]),count:1,actual:box(nodes[0]),visible:cs.display!=='none'&&cs.visibility!=='hidden'&&nodes[0].getBoundingClientRect().width>0&&nodes[0].getBoundingClientRect().height>0};
      } catch(e) {return{id:g.id,selector:g.selector,count:0,actual:null,error:String(e.message)};}
    });
    const scrollWidth=Math.max(document.documentElement.scrollWidth,document.body?.scrollWidth || 0);
    const overflowPx=Math.max(0,scrollWidth-document.documentElement.clientWidth);
    return {coordinateSpace:fullPage?'document-css-pixels':'viewport-css-pixels',viewport,document:{scrollWidth,scrollHeight:document.documentElement.scrollHeight,clientWidth:document.documentElement.clientWidth,horizontalOverflowPx:overflowPx},components,componentsTruncated:candidates.length>4000,geometry,rasterCandidates};
  },{fullPage:!!config.capture?.fullPage,geometrySelectors:config.geometry || [],blueprintComponents:config.blueprint?.components || []});
}

function checkGeometry(measurements,config) {
  if (!(config.geometry || []).length) return status(null,{results:[],toleranceCssPx:MAX_LAYOUT_ERROR});
  const results=config.geometry.map((expected,i)=>{
    const measured=measurements.geometry[i];
    if(!measured.actual || !measured.visible)return {id:expected.id,selector:expected.selector,measuredSelector:measured.measuredSelector,count:measured.count,pass:false,expected:expected.box,actual:measured.actual,reason:measured.count!==1?`Selector matched ${measured.count} elements.`:'Element is not visible.'};
    const deltas=Object.fromEntries(['x','y','width','height'].map(k=>[k,measured.actual[k]-expected.box[k]]));
    const maxErrorCssPx=Math.max(...Object.values(deltas).map(Math.abs));
    return {id:expected.id,selector:expected.selector,measuredSelector:measured.measuredSelector,count:measured.count,critical:expected.critical!==false,pass:maxErrorCssPx<=MAX_LAYOUT_ERROR,expected:expected.box,actual:measured.actual,deltas,maxErrorCssPx};
  });
  return status(results.every(r=>r.pass),{toleranceCssPx:MAX_LAYOUT_ERROR,results});
}

async function step(page,item) {
  if(!item.selector || typeof item.selector!=='string')throw new Error('Interaction step requires a selector.');
  const locator=page.locator(item.selector);
  switch(item.action) {
    case 'click': await locator.click(); break;
    case 'fill': await locator.fill(String(item.value ?? '')); break;
    case 'selectOption': await locator.selectOption(item.value); break;
    case 'check': await locator.check(); break;
    case 'uncheck': await locator.uncheck(); break;
    case 'hover': await locator.hover(); break;
    case 'press': await locator.press(item.key || item.value); break;
    default:throw new Error(`Unsupported interaction action: ${item.action}`);
  }
}

async function assertion(page,item,timeout) {
  if(!item.selector || typeof item.selector!=='string')throw new Error('Interaction assertion requires a selector.');
  const kinds=['text','count','visible','attribute','value'];
  if(!kinds.includes(item.kind))throw new Error(`Unsupported assertion kind: ${item.kind}`);
  if(item.kind==='text' && item.equals===undefined && item.contains===undefined)throw new Error('Text assertion requires equals or contains.');
  if(item.kind!=='text' && item.equals===undefined)throw new Error('Assertion requires equals.');
  if(item.kind==='visible' && typeof item.equals!=='boolean')throw new Error('Visible assertion requires a boolean.');
  if(item.kind==='count' && (!Number.isInteger(item.equals)||item.equals<0))throw new Error('Count assertion requires a nonnegative integer.');
  if(item.kind==='attribute' && !item.name)throw new Error('Attribute assertion requires name.');
  // DOM-based assertions retry until the requested state appears; a click alone never passes a scenario.
  await page.waitForFunction(item=>{
    const nodes=document.querySelectorAll(item.selector);
    if(item.kind==='count')return nodes.length===item.equals;
    if(item.kind==='visible'){
      if(nodes.length===0)return item.equals===false;
      if(nodes.length!==1)return false;
      const el=nodes[0], r=el.getBoundingClientRect(),s=getComputedStyle(el);
      return (r.width>0&&r.height>0&&s.visibility!=='hidden'&&s.display!=='none')===item.equals;
    }
    if(nodes.length!==1)return false;
    const el=nodes[0];
    if(item.kind==='text'){
      const value=(el.innerText ?? el.textContent ?? '').trim();
      return (item.equals===undefined||value===item.equals) && (item.contains===undefined||value.includes(item.contains));
    }
    if(item.kind==='attribute')return el.getAttribute(item.name)===item.equals;
    if(item.kind==='value')return el.value===item.equals;
    return false;
  },item,{timeout});
  return {kind:item.kind,selector:item.selector,pass:true};
}

const BROWSER_ARGS=['--disable-background-networking','--disable-component-update','--disable-domain-reliability','--disable-sync','--no-first-run','--disable-quic','--force-webrtc-ip-handling-policy=disable_non_proxied_udp','--disable-features=MediaRouter,OptimizationHints,AutofillServerCommunication'];

async function timedProtocol(session,method,params={}) {
  let timer;
  try{return await Promise.race([session.send(method,params),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error(`CDP ${method} timed out`)),5000);})]);}
  finally{clearTimeout(timer);}
}

/** Browser evidence is diagnostic: matched rules are candidates, not source-map proof. */
async function provenance(page,config,measurements,outDir) {
  const evidence={schemaVersion:1,status:'unavailable',capabilities:{domSnapshot:false,matchedStyles:false,platformFonts:false},components:[],errors:[],truncated:false,sourceConfidence:'Matched CSS declarations are candidates in the cascade; verify the winning rule and original component source before editing.'};
  let session;
  try {
    session=await page.context().newCDPSession(page);
    const headers=new Map();
    session.on('CSS.styleSheetAdded',({header})=>headers.set(header.styleSheetId,header));
    await timedProtocol(session,'DOM.enable');
    await timedProtocol(session,'CSS.enable');
    const {root}=await timedProtocol(session,'DOM.getDocument',{depth:0,pierce:true});
    try {
      const snapshot=await timedProtocol(session,'DOMSnapshot.captureSnapshot',{computedStyles:['display','position','font-family','font-size','font-weight','line-height','padding-top','padding-left','gap','width','height'],includeDOMRects:true,includePaintOrder:true});
      await fs.writeFile(path.join(outDir,'dom-snapshot.json'),JSON.stringify(snapshot)+'\n');
      evidence.capabilities.domSnapshot=true;evidence.domSnapshot='dom-snapshot.json';
    }catch(err){evidence.errors.push({capability:'domSnapshot',error:safeError(err)});}
    const targets=new Map();
    const add=(selector,extra={})=>{
      if(!selector)return;
      const old=targets.get(selector)||{selector,componentIds:[],geometryIds:[]};
      for(const key of ['componentIds','geometryIds'])old[key]=[...new Set([...old[key],...(extra[key]||[])])];
      targets.set(selector,old);
    };
    for(const c of measurements.components.filter(c=>c.componentIds?.length))add(c.selector,{componentIds:c.componentIds});
    for(const g of config.geometry||[])add(g.selector,{geometryIds:[g.id]});
    for(const c of measurements.components.filter(c=>c.componentIds?.length))for(const selector of (c.ancestors||[]).slice(0,4))add(selector);
    const selected=[...targets.values()];evidence.truncated=selected.length>150;
    const properties=style=>(style?.cssProperties||[]).filter(p=>!p.disabled&&p.parsedOk!==false).map(p=>({name:p.name,value:p.value,important:!!p.important,implicit:!!p.implicit,range:p.range||null}));
    const styleRecord=style=>style?{styleSheetId:style.styleSheetId||null,range:style.range||null,properties:properties(style)}:null;
    const ruleRecord=match=>{
      const rule=match.rule,header=headers.get(rule.styleSheetId||rule.style?.styleSheetId);
      return {selector:rule.selectorList?.text||null,origin:rule.origin,sourceURL:header?.sourceURL?safeURL(header.sourceURL):null,sourceMapURL:header?.sourceMapURL?safeURL(header.sourceMapURL):null,styleSheetId:rule.styleSheetId||rule.style?.styleSheetId||null,range:rule.style?.range||null,matchingSelectors:match.matchingSelectors||[],properties:properties(rule.style)};
    };
    for(const target of selected.slice(0,150)) {
      const record={...target,status:'unavailable',fonts:[],matchedStyles:null};
      try {
        const {nodeIds}=await timedProtocol(session,'DOM.querySelectorAll',{nodeId:root.nodeId,selector:target.selector});
        record.matchedCount=nodeIds.length;
        if(nodeIds.length!==1)throw new Error(`Provenance requires a unique measured node; selector matched ${nodeIds.length}.`);
        record.nodeId=nodeIds[0];
        try {
          const styles=await timedProtocol(session,'CSS.getMatchedStylesForNode',{nodeId:record.nodeId});
          record.matchedStyles={inlineStyle:styleRecord(styles.inlineStyle),attributesStyle:styleRecord(styles.attributesStyle),matchedCSSRules:(styles.matchedCSSRules||[]).map(ruleRecord),inherited:(styles.inherited||[]).map(item=>({inlineStyle:styleRecord(item.inlineStyle),matchedCSSRules:(item.matchedCSSRules||[]).map(ruleRecord)}))};
          evidence.capabilities.matchedStyles=true;
        }catch(err){record.stylesError=safeError(err);}
        try {
          const {fonts}=await timedProtocol(session,'CSS.getPlatformFontsForNode',{nodeId:record.nodeId});
          record.fonts=fonts;record.fontsStatus='available';evidence.capabilities.platformFonts=true;
        }catch(err){record.fontsStatus='unavailable';record.fontsError=safeError(err);}
        record.status=record.matchedStyles&&record.fontsStatus==='available'?'available':'partial';
      }catch(err){record.error=safeError(err);}
      evidence.components.push(record);
    }
    evidence.status=Object.values(evidence.capabilities).every(Boolean)&&!evidence.truncated&&evidence.components.every(c=>c.status==='available')?'available':Object.values(evidence.capabilities).some(Boolean)?'partial':'unavailable';
  }catch(err){evidence.errors.push({capability:'cdp',error:safeError(err)});}
  finally{if(session)await session.detach().catch(()=>{});}
  await fs.writeFile(path.join(outDir,'provenance.json'),JSON.stringify(evidence,null,2)+'\n');
  return evidence;
}

async function auditBlueprint(page,config,executedIds) {
  if(!config.blueprint)return status(null,{reason:'No executable blueprint configured.'});
  const {evaluateBlueprint}=await import('./blueprint.mjs');
  return evaluateBlueprint(page,config.blueprint,{fullPage:!!config.capture?.fullPage,regions:config.regions||[],...(executedIds===undefined?{}:{businessCheckIds:executedIds})});
}

async function finalizeBlueprintCoverage(report,config) {
  if(!config.blueprint)return;
  const {blueprintCoverage}=await import('./blueprint.mjs');
  const executedIds=(report.business?.checks||[]).filter(c=>c.pass).map(c=>c.id);
  report.blueprint.coverage=blueprintCoverage(config.blueprint,{regions:config.regions||[],businessCheckIds:executedIds});
  for(const control of report.blueprint.controls||[]){control.businessExecutionKnown=true;control.executedBusinessCheckIds=(control.declaredBusinessCheckIds||[]).filter(id=>executedIds.includes(id));}
  report.blueprint.pass=report.blueprint.checksPass===true&&report.blueprint.coverage.pass===true;
  report.blueprint.status=report.blueprint.pass?'passed':'failed';
}

export async function runBusinessChecks({page,config,configDir}) {
  const checksPath=path.resolve(configDir,config.checksFile),source=await fs.readFile(checksPath);
  const report={file:path.relative(configDir,checksPath),sha256:hash(source),assertions:0,checks:[],protocolErrors:[],assertionFailures:[]};
  let timer,active=null,closed=false;
  const seen=new Set(),declared=new Set((config.blueprint?.businessChecks||[]).map(c=>c.id));
  const allPending=[],pendingByCheck=new Map(),assertionContext=new AsyncLocalStorage();
  const latch=(owner,error)=>{if(closed)return;const message=safeError(error);report.assertionFailures.push({checkId:owner?.id||null,error:message});if(owner)owner.assertionFailures.push(message);};
  const invokeAssertion=(target,thisArg,args,expectedFailure=false)=>{
    // assert.throws/rejects intentionally exercise failing callbacks. Their
    // outer assertion is recorded; expected inner assertions are not failures.
    if(assertionContext.getStore()?.expectedFailure)return Reflect.apply(target,thisArg,args);
    if(closed)throw new Error('Business assertion ran after the check window closed.');
    const owner=active;report.assertions++;if(owner)owner.assertions++;
    try {
      const result=expectedFailure?assertionContext.run({expectedFailure:true},()=>Reflect.apply(target,thisArg,args)):Reflect.apply(target,thisArg,args);
      if(result&&typeof result.then==='function') {
        const tracked=Promise.resolve(result).catch(error=>{latch(owner,error);throw error;});
        // Also observe unawaited assertion promises so they cannot silently
        // pass or escape as unhandled rejections.
        tracked.catch(()=>{});allPending.push(tracked);if(owner)pendingByCheck.get(owner).push(tracked);
        return tracked;
      }
      return result;
    }catch(error){latch(owner,error);throw error;}
  };
  const countedAssert=new Proxy(assert,{apply(target,thisArg,args){return invokeAssertion(target,thisArg,args);},get(target,key){const value=Reflect.get(target,key);if(typeof value==='function')return(...args)=>invokeAssertion(value,target,args,key==='throws'||key==='rejects');return value;}});
  const protocolError=message=>{if(!closed)report.protocolErrors.push(message);throw new Error(message);};
  const namedCheck=(id,fn)=>{
    const promise=(async()=>{
      if(closed)throw new Error('Business check ran after the check window closed.');
      if(typeof id!=='string'||!id.trim()||typeof fn!=='function')protocolError('check(id, fn) needs a declared ID and assertion function.');
      if(seen.has(id))protocolError(`Duplicate business check ID: ${id}`);
      if(active)protocolError('Named checks must be awaited sequentially; overlapping checks cannot establish assertion coverage.');
      if(config.blueprint&&!declared.has(id))protocolError(`Undeclared business check ID: ${id}`);
      seen.add(id);const item={id,pass:false,assertions:0,assertionFailures:[]};report.checks.push(item);pendingByCheck.set(item,[]);active=item;
      try {
        const result=await fn(countedAssert);
        await Promise.allSettled(pendingByCheck.get(item));
        if(closed)throw new Error('Business check result arrived after timeout or completion.');
        if(item.assertions===0)throw new Error('Named business check executed no assertions.');
        if(result===false||result?.pass===false||item.assertionFailures.length)throw new Error('Named business check reported or swallowed an assertion failure.');
        item.pass=true;return true;
      }catch(error){if(!closed)item.error=safeError(error);throw error;}
      finally{if(active===item)active=null;}
    })();
    promise.catch(()=>{});return promise;
  };
  try {
    const custom=await import(pathToFileURL(checksPath).href+`?sha=${hash(source)}`),check=custom.default||custom.check;
    if(typeof check!=='function')throw new Error('checksFile must export a default function or named check function.');
    const execute=async()=>{
      const result=await check({page,assert:countedAssert,check:namedCheck});
      if(active)throw new Error('A named business check was not awaited.');
      await Promise.allSettled(allPending);
      if(report.assertions===0)throw new Error('Business checks executed no assertions.');
      if(result===false||result?.pass===false||report.checks.some(c=>!c.pass)||report.protocolErrors.length||report.assertionFailures.length)throw new Error('Business checks reported or swallowed an assertion failure.');
    };
    await Promise.race([execute(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Business checks timed out.')),config.capture?.timeoutMs || 15000);})]);
    return structuredClone(status(true,report));
  }catch(error){return structuredClone(status(false,{...report,error:safeError(error)}));}
  finally{closed=true;clearTimeout(timer);}
}

/** Run local capture and audits; no user screenshots or application payloads leave the browser. */
export async function capturePage({config,configDir,outDir,runInteractions=true}) {
  validateCaptureConfig(config);
  configDir=path.resolve(configDir || '.');
  outDir=path.resolve(outDir);
  await fs.mkdir(outDir,{recursive:true});
  const diagnostics={pageErrors:[],consoleErrors:[],failedRequests:[],httpErrors:[],blockedRequests:[]};
  const report={schemaVersion:2,createdAt:new Date().toISOString(),status:'failed',pass:false,viewport:config.viewport,blueprint:status(null),readiness:status(null),geometry:status(null),interactions:status(null),business:status(null),overflow:status(null),network:status(null),runtime:status(null),diagnostics};
  let staticServer,browser,networkActive=false;
  const contexts=new Set();
  try {
    const {chromium}=await loadDependency('playwright');
    let url=config.target.url;
    if(config.target.file) {staticServer=await startStaticServer(config.target,configDir);url=staticServer.url;}
    const origin=localOrigin(url);
    const allowed=new Set([origin,...(config.network?.allowedOrigins || [])]);
    const executable=await browserExecutable(chromium);
    browser=await chromium.launch({headless:true,executablePath:executable.path,timeout:config.capture?.timeoutMs || 15000,args:BROWSER_ARGS});
    report.environment={platform:process.platform,architecture:process.arch,node:process.version,browser:browser.version(),executable,locale:config.capture?.locale || 'zh-CN',timezoneId:config.capture?.timezoneId || 'Asia/Shanghai',colorScheme:config.capture?.colorScheme || 'light',reducedMotion:'reduce'};
    report.target={url:safeURL(url),allowedOrigins:[...allowed],mode:staticServer?'local-static-file':'loopback-url'};
    const main=await makeContext(browser,config,allowed,diagnostics,'capture');contexts.add(main.context);networkActive=true;
    const resources=await prepareState(main.page,url,config);
    const screenshot=await stableScreenshot(main.page,outDir,config);
    report.readiness=status(screenshot.stable,{...resources,...screenshot});
    const measurements=await measure(main.page,config);
    report.geometry=checkGeometry(measurements,config);
    report.overflow=status(measurements.document.horizontalOverflowPx<=1,{horizontalOverflowPx:measurements.document.horizontalOverflowPx});
    report.rasterCandidates=measurements.rasterCandidates;
    report.measurements='measurements.json';
    await fs.writeFile(path.join(outDir,'measurements.json'),JSON.stringify(measurements,null,2)+'\n');
    report.blueprint=await auditBlueprint(main.page,config);
    const sourceEvidence=await provenance(main.page,config,measurements,outDir);
    report.provenance={status:sourceEvidence.status,path:'provenance.json',capabilities:sourceEvidence.capabilities,truncated:sourceEvidence.truncated};
    await main.context.close();contexts.delete(main.context);
    const interactionResults=[];
    if(runInteractions && config.interactions?.length) {
      for(const scenario of config.interactions) {
        const test=await makeContext(browser,config,allowed,diagnostics,scenario.id);contexts.add(test.context);
        try {
          await prepareState(test.page,url,config);
          for(const item of scenario.steps) await step(test.page,item);
          const assertions=[];
          for(const item of scenario.assertions) assertions.push(await assertion(test.page,item,config.capture?.timeoutMs || 15000));
          interactionResults.push({id:scenario.id,pass:true,stepCount:scenario.steps.length,assertions});
        } catch(err) {interactionResults.push({id:scenario.id,pass:false,error:safeError(err)});}
        finally {await test.context.close();contexts.delete(test.context);}
      }
      report.interactions=status(interactionResults.every(r=>r.pass),{results:interactionResults});
    } else report.interactions=status(null,{reason:runInteractions?'No interaction scenarios configured.':'Interaction execution explicitly disabled.',results:[]});
    if(runInteractions && config.checksFile) {
      const test=await makeContext(browser,config,allowed,diagnostics,'business');contexts.add(test.context);
      try {await prepareState(test.page,url,config);report.business=await runBusinessChecks({page:test.page,config,configDir});}
      catch(err){report.business=status(false,{error:safeError(err),checks:[]});}
      finally{await test.context.close();contexts.delete(test.context);}
    } else report.business=status(null,{reason:runInteractions?'No business checks module configured.':'Business checks explicitly disabled.'});
    await finalizeBlueprintCoverage(report,config);
    report.network=status(diagnostics.blockedRequests.length===0,{policy:'loopback-only',blockedOrigins:[...new Set(diagnostics.blockedRequests.map(r=>r.origin))]});
    report.runtime=status(diagnostics.pageErrors.length===0 && diagnostics.consoleErrors.length===0 && diagnostics.failedRequests.length===0 && diagnostics.httpErrors.length===0);
    report.pass=[report.readiness,report.geometry,report.interactions,report.business,report.blueprint,report.overflow,report.network,report.runtime].every(item=>item.pass!==false);
    report.status=report.pass?'passed':'failed';
  } catch(err) {
    report.error=safeError(err);
    if(report.readiness.pass===null)report.readiness=status(false,{error:safeError(err)});
    report.network=status(networkActive ? diagnostics.blockedRequests.length===0 : null,{policy:'loopback-only',blockedOrigins:[...new Set(diagnostics.blockedRequests.map(r=>r.origin))]});
    report.status='failed';report.pass=false;
  } finally {
    for(const context of contexts)await context.close().catch(()=>{});
    if(browser)await browser.close().catch(()=>{});
    if(staticServer)await staticServer.close().catch(()=>{});
    await fs.writeFile(path.join(outDir,'capture.json'),JSON.stringify(report,null,2)+'\n');
  }
  return report;
}

const NUMERIC_PROBE_PROPERTIES=new Set(['padding-top','padding-right','padding-bottom','padding-left','margin-top','margin-right','margin-bottom','margin-left','gap','row-gap','column-gap','font-size','line-height','letter-spacing','border-top-width','border-right-width','border-bottom-width','border-left-width','border-radius','width','height','min-width','min-height','max-width','max-height']);
const OTHER_PROBE_PROPERTIES=new Set(['font-family','font-weight','color','background-color','border-top-color','border-right-color','border-bottom-color','border-left-color']);

export function validateProbeProposals(proposals) {
  if(!Array.isArray(proposals)||!proposals.length||proposals.length>12)throw new Error('Provide 1–12 bounded diagnostic proposals.');
  const ids=new Set();
  for(const p of proposals) {
    if(!p||typeof p!=='object'||Array.isArray(p))throw new Error('A probe proposal must be an object.');
    if(typeof p.id!=='string'||!/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(p.id)||ids.has(p.id))throw new Error('Probe IDs must be unique safe identifiers.');
    ids.add(p.id);
    if(typeof p.selector!=='string'||!p.selector.trim()||p.selector.length>1000||p.selector.includes('\0'))throw new Error('Probe requires a bounded CSS selector.');
    if(!NUMERIC_PROBE_PROPERTIES.has(p.property)&&!OTHER_PROBE_PROPERTIES.has(p.property))throw new Error(`Probe property is not allowed: ${p.property}. Concealment, transforms, positioning and image substitutions are excluded.`);
    if(typeof p.value!=='string'||!p.value.trim()||p.value.length>256||/[;{}<>\0]|url\s*\(|@|!important/i.test(p.value))throw new Error('Probe values must be plain bounded CSS values; no URLs, rules or importance directives.');
    if(NUMERIC_PROBE_PROPERTIES.has(p.property)&&!/^[-+]?(?:\d+(?:\.\d+)?|\.\d+)px$/.test(p.value))throw new Error('Numeric probe values must use explicit CSS pixels.');
    if(p.property==='font-weight'&&!/^(?:[1-9]00)$/.test(p.value))throw new Error('Font-weight probes use explicit 100–900 weights.');
    if(p.property==='color'&&(/^#(?:[0-9a-f]{3}0|[0-9a-f]{6}00)$/i.test(p.value.trim())||/transparent/i.test(p.value)||/\/\s*0(?:\.0*)?%?\s*\)\s*$/.test(p.value)||/^rgba\([^)]*,\s*0(?:\.0*)?\s*\)\s*$/i.test(p.value)))throw new Error('Foreground color probes cannot hide text with zero alpha.');
  }
  return proposals;
}

/**
 * Temporarily perturb one visual rule, measure its effect, and restore it.
 * Never edits a source file or emits an accepted result. A successful trial is
 * a repair hypothesis; the Agent must patch source and rerun every scenario.
 */
export async function probeStyles({config,configDir,outDir,proposals}) {
  validateCaptureConfig(config);validateProbeProposals(proposals);
  if(!config.reference?.image)throw new Error('Style probes require the original fixed reference.');
  configDir=path.resolve(configDir||'.');outDir=path.resolve(outDir);
  await fs.mkdir(outDir,{recursive:true});
  const diagnostics={pageErrors:[],consoleErrors:[],failedRequests:[],httpErrors:[],blockedRequests:[]};
  const report={schemaVersion:1,createdAt:new Date().toISOString(),diagnosticOnly:true,status:'blocked',sourceEdited:false,acceptance:'Not evaluated. Patch the original source and run all sealed scenes after selecting a repair.',behavior:'not_run: probes do not replace interaction/business regression tests',trials:[],diagnostics};
  let staticServer,browser,context;
  try {
    const {chromium}=await loadDependency('playwright');
    let url=config.target.url;
    if(config.target.file){staticServer=await startStaticServer(config.target,configDir);url=staticServer.url;}
    const allowed=new Set([localOrigin(url),...(config.network?.allowedOrigins||[])]);
    const executable=await browserExecutable(chromium);
    browser=await chromium.launch({headless:true,executablePath:executable.path,timeout:config.capture?.timeoutMs||15000,args:BROWSER_ARGS});
    const main=await makeContext(browser,config,allowed,diagnostics,'probe');context=main.context;
    await prepareState(main.page,url,config);
    const baselineDir=path.join(outDir,'baseline');await fs.mkdir(baselineDir,{recursive:true});
    const baselineShot=await stableScreenshot(main.page,baselineDir,config);
    if(!baselineShot.stable)throw new Error('Probe baseline did not stabilize.');
    const baselineMeasurements=await measure(main.page,config);
    const baselineCompare=await compareImages({reference:path.resolve(configDir,config.reference.image),actual:path.join(baselineDir,'actual.png'),outDir:baselineDir,regions:config.regions||[]});
    const baselineBlueprint=await auditBlueprint(main.page,config);
    await fs.writeFile(path.join(baselineDir,'measurements.json'),JSON.stringify(baselineMeasurements,null,2)+'\n');
    const baselineProvenance=await provenance(main.page,config,baselineMeasurements,baselineDir);
    report.baseline={screenshot:baselineShot,compare:baselineCompare,geometry:checkGeometry(baselineMeasurements,config),blueprint:baselineBlueprint,provenance:{status:baselineProvenance.status,path:'baseline/provenance.json'}};
    for(const proposal of proposals) {
      const trialDir=path.join(outDir,proposal.id);await fs.mkdir(trialDir,{recursive:true});
      const trial={id:proposal.id,proposal,status:'failed',diagnosticOnly:true,restored:false};
      let originalStyles;const originalNodes=[];
      try {
        originalNodes.push(...await main.page.locator(proposal.selector).elementHandles());
        if(!originalNodes.length||originalNodes.length>100)throw new Error('A probe selector must match 1–100 elements.');
        originalStyles=await main.page.locator(proposal.selector).evaluateAll((nodes,proposal)=>{
          if(!nodes.length||nodes.length>100)throw new Error(`A probe selector must match 1–100 elements, found ${nodes.length}.`);
          if(nodes.length!==proposal.originalNodes.length||nodes.some((node,i)=>node!==proposal.originalNodes[i]||!node.isConnected))throw new Error('Probe target identity changed before the trial.');
          if(!CSS.supports(proposal.property,proposal.value))throw new Error('Browser does not support this CSS value.');
          const records=nodes.map(el=>{
            const r=el.getBoundingClientRect(),cs=getComputedStyle(el);
            if(r.width<=0||r.height<=0||cs.display==='none'||cs.visibility==='hidden')throw new Error('Probes only target visible measured elements.');
            const current=cs.getPropertyValue(proposal.property).trim();
            if(proposal.numeric){
              if(!/^[-+]?(?:\d+(?:\.\d+)?|\.\d+)px$/.test(current))throw new Error(`Current ${proposal.property} is ${current}; a numeric one-rule probe cannot interpret it reliably.`);
              const change=Math.abs(parseFloat(proposal.value)-parseFloat(current));
              const limit=proposal.property==='font-size'?8:proposal.property==='letter-spacing'?2:32;
              if(change>limit)throw new Error(`Numeric probe exceeds ${limit} CSS px from the current computed value.`);
              if(['width','height','font-size','line-height'].includes(proposal.property)&&parseFloat(proposal.value)<=0)throw new Error('A probe cannot collapse content dimensions.');
            }
            return {style:el.getAttribute('style'),computed:current,tag:el.localName,id:el.id};
          });
          return records;
        },{...proposal,originalNodes,numeric:NUMERIC_PROBE_PROPERTIES.has(proposal.property)});
        // Keep the original records before mutation, so even a rejected trial
        // must restore the actual original DOM nodes and screenshot.
        await main.page.locator(proposal.selector).evaluateAll((nodes,{proposal,identities})=>{
          if(nodes.length!==identities.length||nodes.some((node,i)=>node!==identities[i]||!node.isConnected))throw new Error('Probe target identity changed before mutation.');
          for(const el of nodes)el.style.setProperty(proposal.property,proposal.value,'important');
          if(proposal.property==='color'){
            const canvas=document.createElement('canvas');canvas.width=canvas.height=1;
            const ctx=canvas.getContext('2d',{willReadFrequently:true});
            if(!ctx)throw new Error('Cannot verify foreground alpha.');
            for(const el of nodes){ctx.clearRect(0,0,1,1);ctx.fillStyle=getComputedStyle(el).color;ctx.fillRect(0,0,1,1);if(ctx.getImageData(0,0,1,1).data[3]===0)throw new Error('Foreground color probe would hide text with zero alpha.');}
          }
        },{proposal,identities:originalNodes});
        trial.matchedCount=originalStyles.length;
        trial.previousComputed=originalStyles.map(s=>s.computed);
        await resourceReadiness(main.page,config.capture?.timeoutMs||15000);
        const screenshot=await stableScreenshot(main.page,trialDir,config);
        if(!screenshot.stable)throw new Error('Trial screenshot did not stabilize.');
        const measurements=await measure(main.page,config);
        await fs.writeFile(path.join(trialDir,'measurements.json'),JSON.stringify(measurements,null,2)+'\n');
        trial.screenshot=screenshot;
        trial.geometry=checkGeometry(measurements,config);
        trial.blueprint=await auditBlueprint(main.page,config);
        const sourceEvidence=await provenance(main.page,config,measurements,trialDir);
        trial.provenance={status:sourceEvidence.status,path:`${proposal.id}/provenance.json`};
        trial.compare=await compareImages({reference:path.resolve(configDir,config.reference.image),actual:path.join(trialDir,'actual.png'),outDir:trialDir,regions:config.regions||[]});
        trial.deltaMatchPercent=trial.compare.overall.matchPercent-baselineCompare.overall.matchPercent;
        trial.regionDeltas=trial.compare.regions.map(r=>({id:r.id,critical:r.critical,deltaMatchPercent:r.matchPercent-baselineCompare.regions.find(b=>b.id===r.id).matchPercent,previouslyPassed:baselineCompare.regions.find(b=>b.id===r.id).passed,passed:r.passed}));
        trial.newPixelFailures=trial.regionDeltas.filter(r=>r.previouslyPassed&&!r.passed).map(r=>r.id);
        trial.criticalRegressions=trial.regionDeltas.filter(r=>r.critical&&r.deltaMatchPercent<0).map(r=>r.id);
        const baselineGeometry=new Map(report.baseline.geometry.results.map(g=>[g.id,g]));
        trial.newGeometryFailures=trial.geometry.results.filter(g=>baselineGeometry.get(g.id)?.pass&&!g.pass).map(g=>g.id);
        trial.newBlueprintFailures=[];
        for(const kind of ['components','facts','constraints']){const prior=new Map((baselineBlueprint[kind]||[]).map(item=>[item.id,item]));for(const item of trial.blueprint[kind]||[])if(prior.get(item.id)?.pass===true&&item.pass!==true)trial.newBlueprintFailures.push({kind,id:item.id});}
        trial.newBlueprintFailure=trial.newBlueprintFailures.length>0||(baselineBlueprint.checksPass===true&&trial.blueprint.checksPass!==true);
        trial.supportsHypothesis=trial.deltaMatchPercent>0&&!trial.newPixelFailures.length&&!trial.criticalRegressions.length&&!trial.newGeometryFailures.length&&!trial.newBlueprintFailure;
        trial.status='measured';
      }catch(err){trial.error=safeError(err);}
      finally {
        if(originalStyles) {
          try {
            await main.page.locator(proposal.selector).evaluateAll((nodes,{original,identities})=>{
              if(nodes.length!==identities.length||nodes.some((node,i)=>node!==identities[i]||!node.isConnected))throw new Error('DOM node identity changed during probe; restoration cannot be certified.');
              if(nodes.length!==original.length)throw new Error('DOM changed during probe; cannot prove restoration.');
              nodes.forEach((el,i)=>{if(el.localName!==original[i].tag||el.id!==original[i].id)throw new Error('Target identity changed during probe.');});
              nodes.forEach((el,i)=>{if(original[i].style===null)el.removeAttribute('style');else el.setAttribute('style',original[i].style);});
            },{original:originalStyles,identities:originalNodes});
            const restoredDir=path.join(trialDir,'restored');await fs.mkdir(restoredDir,{recursive:true});
            await resourceReadiness(main.page,config.capture?.timeoutMs||15000);
            const restored=await stableScreenshot(main.page,restoredDir,config);
            trial.restoration={stable:restored.stable,sha256:restored.sha256,baselineSha256:baselineShot.sha256};
            trial.restored=restored.stable&&restored.sha256===baselineShot.sha256;
            if(!trial.restored)throw new Error('Restored screenshot differs from the untouched baseline; stop diagnosis and investigate state drift.');
          }catch(err){trial.restorationError=safeError(err);trial.status='failed';trial.supportsHypothesis=false;}
        }else trial.restored=true;
      }
      for(const handle of originalNodes)await handle.dispose().catch(()=>{});
      report.trials.push(trial);
      if(!trial.restored)break;
    }
    const runtimeClean=Object.values(diagnostics).every(items=>items.length===0);
    report.status=report.trials.length===proposals.length&&report.trials.every(t=>t.status==='measured'&&t.restored)&&runtimeClean?'completed':'failed';
    report.suggestedRepairs=report.trials.filter(t=>runtimeClean&&t.supportsHypothesis&&t.restored).sort((a,b)=>b.deltaMatchPercent-a.deltaMatchPercent).map(t=>({proposal:t.proposal,deltaMatchPercent:t.deltaMatchPercent,qualification:'One-scene diagnostic evidence only. Apply the smallest equivalent source change, remove temporary styles, then run the full contract.'}));
  }catch(err){report.error=safeError(err);}
  finally {
    if(context)await context.close().catch(()=>{});
    if(browser)await browser.close().catch(()=>{});
    if(staticServer)await staticServer.close().catch(()=>{});
    await fs.writeFile(path.join(outDir,'probes.json'),JSON.stringify(report,null,2)+'\n');
  }
  return report;
}
