/**
 * Seal static local ESM check dependencies and explicitly declared data inputs.
 * This is a restricted authoring contract, not a JavaScript security sandbox.
 * Files read through fs/other program logic must be explicitly declared and
 * verified during source review; arbitrary runtime reads cannot be inferred.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';

const ALLOWED_BUILTINS = new Set(['assert', 'assert/strict', 'fs', 'fs/promises', 'path', 'url', 'util', 'buffer', 'crypto']);
const MODULE_EXTENSIONS = new Set(['.mjs', '.js']);
const MAX_FILES = 256;
const MAX_MODULE_BYTES = 2 * 1024 * 1024;
const MAX_TOTAL_BYTES = 128 * 1024 * 1024;
const PARSER = `
import fs from 'node:fs';
import vm from 'node:vm';
try {
  const {source,identifier} = JSON.parse(fs.readFileSync(0,'utf8'));
  const module = new vm.SourceTextModule(source,{identifier});
  process.stdout.write(JSON.stringify({dependencies:module.dependencySpecifiers}));
} catch(error) {
  process.stdout.write(JSON.stringify({error:String(error.name)+': '+String(error.message).slice(0,1000)}));
  process.exitCode=1;
}
`;

const error = message => { throw new Error(`Check dependencies: ${message}`); };
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const within = (root, filename) => {const relative=path.relative(root,filename);return relative===''||(!path.isAbsolute(relative)&&relative!=='..'&&!relative.startsWith('..'+path.sep));};
const string = (value,label) => {if(typeof value!=='string'||!value.trim()||value.includes('\0'))error(`${label} must be a nonempty local path string`);};

/** Conservative rejection of runtime module/code loaders, without running them. */
function rejectRuntimeLoading(source, filename) {
  // Decode identifier escapes before scanning. False positives in comments or
  // strings are intentional: keep sealed check modules simple and explicit.
  const normalized=source.replace(/\\u\{([0-9a-fA-F]{1,6})\}|\\u([0-9a-fA-F]{4})/g,(match,a,b)=>{
    const code=Number.parseInt(a||b,16);return code<=0x10ffff?String.fromCodePoint(code):match;
  });
  const trivia='(?:\\s|/\\*[\\s\\S]*?\\*/|//[^\\n]*(?:\\n|$))*';
  if(new RegExp('\\bimport'+trivia+'\\(').test(normalized))error(`${filename}: dynamic import() is unsupported; use static local ESM imports`);
  if(/\b(?:require|eval|Function|createRequire|getBuiltinModule)\b/.test(normalized))error(`${filename}: runtime require/eval/Function loading is unsupported; use static local ESM checks`);
}

function parseStaticImports(source, filename) {
  rejectRuntimeLoading(source, filename);
  const result=spawnSync(process.execPath,['--experimental-vm-modules','--no-warnings','--input-type=module','-e',PARSER],{
    input:JSON.stringify({source,identifier:pathToFileURL(filename).href}),encoding:'utf8',timeout:10000,maxBuffer:2*1024*1024,windowsHide:true
  });
  if(result.error)error(`${filename}: static ESM parser could not run (${result.error.message})`);
  let parsed;
  try{parsed=JSON.parse(result.stdout||'{}');}catch{error(`${filename}: static ESM parser returned invalid output`);}
  if(result.status!==0||parsed.error)error(`${filename}: ${parsed.error||'static ESM parser failed'}`);
  if(!Array.isArray(parsed.dependencies)||parsed.dependencies.some(x=>typeof x!=='string'))error(`${filename}: dependencySpecifiers are unavailable; use a Node runtime with vm.SourceTextModule support`);
  return parsed.dependencies;
}

/**
 * @returns {Promise<Array<{path:string,sha256:string}>>} Sorted canonical absolute
 * paths for the checks module, recursive imports and declared local data inputs.
 */
export async function collectCheckDependencies({checksFile,configDir,sourceRoot,declaredFiles=[]}={}) {
  string(checksFile,'checksFile');string(configDir,'configDir');
  if(sourceRoot!==undefined)string(sourceRoot,'sourceRoot');
  if(!Array.isArray(declaredFiles))error('declaredFiles must be an explicit array of local data paths');
  for(const file of declaredFiles)string(file,'declaredFiles entry');
  const session=await fs.realpath(path.resolve(configDir));
  const project=sourceRoot===undefined?session:await fs.realpath(path.resolve(session,sourceRoot));
  const roots=[session,project];
  for(const root of roots)if(!(await fs.stat(root)).isDirectory())error('configDir/sourceRoot must be directories');
  const files=new Map(),parsedModules=new Set();let totalBytes=0;
  async function readLocal(filename) {
    const resolved=await fs.realpath(filename);
    if(!roots.some(root=>within(root,resolved)))error(`${filename}: dependency or symlink escapes the project/session roots`);
    const stat=await fs.stat(resolved);
    if(!stat.isFile())error(`${filename}: dependency must be a regular file`);
    if(!files.has(resolved)) {
      if(files.size>=MAX_FILES)error(`dependency inventory exceeds ${MAX_FILES} files`);
      if(totalBytes+stat.size>MAX_TOTAL_BYTES)error('dependency inputs exceed 128 MiB; narrow the test data explicitly');
      const bytes=await fs.readFile(resolved);totalBytes+=bytes.length;
      files.set(resolved,{path:resolved,sha256:sha256(bytes),bytes});
    }
    return files.get(resolved);
  }
  async function visit(filename) {
    const item=await readLocal(filename);
    if(parsedModules.has(item.path))return;
    parsedModules.add(item.path);
    const extension=path.extname(item.path).toLowerCase();
    if(extension==='.json') {
      try{JSON.parse(item.bytes.toString('utf8').replace(/^\uFEFF/,''));}catch{error(`${item.path}: imported JSON is invalid`);}
      return;
    }
    if(!MODULE_EXTENSIONS.has(extension))error(`${item.path}: imported check files must be exact .js, .mjs or .json paths`);
    if(item.bytes.length>MAX_MODULE_BYTES)error(`${item.path}: check module exceeds 2 MiB`);
    for(const specifier of parseStaticImports(item.bytes.toString('utf8'),item.path)) {
      const builtin=specifier.startsWith('node:')?specifier.slice(5):specifier;
      if(ALLOWED_BUILTINS.has(builtin))continue;
      if(specifier.startsWith('node:'))error(`${item.path}: builtin ${specifier} is not allowed in local check modules`);
      if(!specifier.startsWith('./')&&!specifier.startsWith('../'))error(`${item.path}: remote, absolute and bare-package import ${specifier} is unsupported`);
      let url;
      try{url=new URL(specifier,pathToFileURL(item.path));}catch{error(`${item.path}: invalid local import ${specifier}`);}
      if(url.protocol!=='file:'||url.search||url.hash)error(`${item.path}: imports must use exact local file paths without query/hash`);
      await visit(fileURLToPath(url));
    }
  }
  await visit(path.resolve(session,checksFile));
  for(const filename of declaredFiles)await readLocal(path.resolve(session,filename));
  return [...files.values()].map(({path,sha256})=>({path,sha256})).sort((a,b)=>a.path.localeCompare(b.path));
}
