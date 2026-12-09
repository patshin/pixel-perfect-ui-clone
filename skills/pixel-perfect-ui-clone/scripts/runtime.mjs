import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {spawnSync} from 'node:child_process';

export const SKILL_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export const VERSIONS = Object.freeze({playwright:'1.62.1', pixelmatch:'7.2.0', pngjs:'7.0.0'});
export const PILLOW_VERSION = '13.0.0';
export const CACHE_ROOT = process.env.PPH_CACHE_DIR || path.join(os.homedir(), '.cache', 'pixel-perfect', 'v1');
const memo = new Map();

export function dependencyInfo(name) {
  if (!Object.hasOwn(VERSIONS,name)) throw new Error(`Unsupported dependency: ${name}`);
  if (memo.has(name)) return memo.get(name);
  const roots = [process.env.PPH_NODE_MODULES, path.join(CACHE_ROOT,'node_modules'),
    path.join(SKILL_ROOT,'node_modules'), process.env.CODEX_PRIMARY_RUNTIME_NODE_MODULES,
    path.join(process.cwd(),'node_modules')].filter(Boolean);
  const errors=[];
  for (const root of roots) {
    try {
      const req=createRequire(path.join(path.resolve(root),'__pph_resolver__.cjs'));
      const entry=req.resolve(name);
      let dir=path.dirname(entry), pkg;
      while (dir!==path.dirname(dir)) {
        const p=path.join(dir,'package.json');
        if (fs.existsSync(p)) {const obj=JSON.parse(fs.readFileSync(p,'utf8')); if(obj.name===name){pkg=obj;break;}}
        dir=path.dirname(dir);
      }
      if (!pkg) throw new Error('package.json missing');
      if (pkg.version!==VERSIONS[name]) {errors.push(`${name}@${pkg.version} (requires ${VERSIONS[name]})`);continue;}
      const info={name,version:pkg.version,entry,packageRoot:dir};memo.set(name,info);return info;
    } catch (error) { if (error.code!=='MODULE_NOT_FOUND') errors.push(error.message); }
  }
  throw new Error(`Missing pinned dependency ${name}@${VERSIONS[name]}. Run node scripts/pph.mjs setup. ${errors.join('; ')}`);
}
export async function loadDependency(name) {
  const mod=await import(pathToFileURL(dependencyInfo(name).entry).href);
  return mod.default&&typeof mod.default==='object'?{...mod.default,...mod}:mod;
}

export function pythonInfo() {
  const candidates=[process.env.PPH_PYTHON, path.join(CACHE_ROOT,'python',process.platform==='win32'?'Scripts/python.exe':'bin/python'),
    process.env.CODEX_PRIMARY_RUNTIME_PYTHON, 'python3','python'].filter(Boolean);
  for (const executable of [...new Set(candidates)]) {
    const result=spawnSync(executable,['-c','import json,sys,PIL; print(json.dumps({"version":PIL.__version__,"python":sys.version.split()[0],"executable":sys.executable}))'],{encoding:'utf8',timeout:10000});
    if(result.status===0){
      try {
        const info=JSON.parse(result.stdout.trim());
        const version=/^(\d+)\.(\d+)(?:\.|$)/.exec(info.python || '');
        const supported=version && (Number(version[1])>3 || Number(version[1])===3 && Number(version[2])>=11);
        if(supported && info.version===PILLOW_VERSION)return info;
      } catch {} // Skip a malformed candidate and continue probing installed interpreters.
    }
  }
  throw new Error(`Python 3.11+ with Pillow ${PILLOW_VERSION} is required. Run node scripts/pph.mjs setup.`);
}

export async function doctor({launch=false}={}) {
  const report={schemaVersion:1,platform:process.platform,arch:process.arch,node:process.version,dependencies:[],python:null,browser:null,ready:false};
  for(const name of Object.keys(VERSIONS)){try{report.dependencies.push(dependencyInfo(name));}catch(e){report.dependencies.push({name,error:e.message});}}
  try{report.python=pythonInfo();}catch(e){report.python={error:e.message};}
  try {
    const {chromium}=await loadDependency('playwright');
    const {browserExecutable}=await import('./capture.mjs');
    const executable=await browserExecutable(chromium);
    report.browser={...executable,launchTest:launch?'pending':'not_run'};
    if(launch){const browser=await chromium.launch({headless:true,executablePath:executable.path,timeout:15000});try{const page=await browser.newPage();await page.setContent('<!doctype html><p>ready</p>');await page.screenshot();report.browser.launchTest='passed';}finally{await browser.close();}}
  }catch(e){report.browser={error:e.message};}
  report.ready=report.dependencies.every(x=>!x.error)&&!report.python.error&&!report.browser.error;
  return report;
}

function run(executable,args,options={}) {
  const result=spawnSync(executable,args,{stdio:'inherit',timeout:240000,...options});
  if(result.status!==0)throw new Error(`${path.basename(executable)} failed (${result.status??result.error?.code}). No checks were marked passed.`);
}

export async function setup({browser=true}={}) {
  fs.mkdirSync(CACHE_ROOT,{recursive:true});
  let missing=false;
  for(const name of Object.keys(VERSIONS)){try{dependencyInfo(name);}catch{missing=true;}}
  if(missing){
    fs.writeFileSync(path.join(CACHE_ROOT,'package.json'),JSON.stringify({name:'pixel-perfect-runtime',private:true,type:'module',dependencies:VERSIONS},null,2)+'\n');
    const npm=process.platform==='win32'?'npm.cmd':'npm';
    run(npm,['install','--ignore-scripts','--no-audit','--no-fund','--save-exact'],{cwd:CACHE_ROOT});memo.clear();
  }
  try{pythonInfo();}catch{
    const py=process.env.PPH_PYTHON||process.env.CODEX_PRIMARY_RUNTIME_PYTHON||(process.platform==='win32'?'python':'python3');
    const venv=path.join(CACHE_ROOT,'python');run(py,['-m','venv',venv]);
    const exe=path.join(venv,process.platform==='win32'?'Scripts/python.exe':'bin/python');
    run(exe,['-m','pip','install','--disable-pip-version-check',`Pillow==${PILLOW_VERSION}`]);
  }
  const status=await doctor();
  if(browser&&status.browser.error){const info=dependencyInfo('playwright');run(process.execPath,[path.join(info.packageRoot,'cli.js'),'install','chromium']);}
  return doctor({launch:browser});
}


/** Local candidate discovery only; a font filename does not identify a reference font. */
export function fontInventory() {
  const report={schemaVersion:1,platform:process.platform,status:'unavailable',fonts:[],note:'Local availability is not a redistribution license or proof of the reference font. Validate candidates through actual browser rendering.'};
  if(process.platform==='linux') {
    const result=spawnSync('fc-list',['--format=%{family}\\t%{style}\\t%{file}\\n'],{encoding:'utf8',timeout:10000,maxBuffer:4*1024*1024});
    if(result.status===0) {
      const seen=new Set();
      for(const line of result.stdout.split(/\r?\n/)) {
        const [family,style,file]=line.split('\t');
        if(!family||!file)continue;
        const key=family+'\0'+style+'\0'+file;if(seen.has(key))continue;seen.add(key);
        report.fonts.push({family,style,path:file,source:'fontconfig'});
      }
      report.fonts.sort((a,b)=>a.family.localeCompare(b.family)||a.path.localeCompare(b.path));
      report.status=report.fonts.length?'available':'empty';return report;
    }
    report.error=result.error?.message||String(result.stderr||'Fontconfig unavailable').trim();
  }
  const roots=process.platform==='darwin'?['/System/Library/Fonts','/Library/Fonts',path.join(os.homedir(),'Library/Fonts')]:process.platform==='win32'?[path.join(process.env.WINDIR||'C:\\Windows','Fonts'),path.join(process.env.LOCALAPPDATA||os.homedir(),'Microsoft/Windows/Fonts')]:['/usr/share/fonts','/usr/local/share/fonts',path.join(os.homedir(),'.local/share/fonts')];
  const visit=(dir,depth=0)=>{if(depth>8||!fs.existsSync(dir))return;for(const item of fs.readdirSync(dir,{withFileTypes:true})){const p=path.join(dir,item.name);if(item.isDirectory())visit(p,depth+1);else if(item.isFile()&&/\.(?:ttf|otf|ttc|woff2?)$/i.test(item.name))report.fonts.push({family:null,path:p,filename:item.name,source:'font-file-inventory',needsFamilyVerification:true});}};
  for(const dir of roots){try{visit(dir);}catch{}}
  report.status=report.fonts.length?'files_only':'unavailable';return report;
}
