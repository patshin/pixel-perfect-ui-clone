import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {loadDependency} from '../../../skills/pixel-perfect-ui-clone/scripts/runtime.mjs';
import {compareImages} from '../../../skills/pixel-perfect-ui-clone/scripts/compare.mjs';

const directory = path.dirname(fileURLToPath(import.meta.url));
const scratch = await fs.mkdtemp(path.join(os.tmpdir(), 'pph-blind-page-'));
const {chromium} = await loadDependency('playwright');
const browser = await chromium.launch({executablePath:process.env.PPH_BROWSER_EXECUTABLE});
try {
  const page = await browser.newPage({viewport:{width:600,height:220},deviceScaleFactor:2});
  const labels = ['Delivery operations','Change in on-time arrivals','−1.48%','Inspection lane','South'];
  const result = {browser:browser.version(),viewportCss:[600,220],dpr:2,pixelmatchThreshold:0.1,includeAA:true,outputs:{}};
  const regions = [
    {id:'heading',x:60,y:56,width:500,height:76,critical:true},
    {id:'value',x:504,y:186,width:192,height:64,critical:true},
    {id:'second-row',x:60,y:280,width:670,height:92,critical:true}
  ];
  for (const name of ['reference','before','after']) {
    await page.goto(pathToFileURL(path.join(directory,name+'.html')).href);
    await page.evaluate(() => document.fonts.ready);
    const render = path.join(scratch, name+'.png');
    await page.screenshot({path:render});
    const evidence = await compareImages({reference:path.join(directory,'reference.png'),actual:render,
      outDir:path.join(scratch,name),regions});
    const text = await page.locator('main').innerText();
    result.outputs[name] = {exactTexts:labels.filter(label=>text.includes(label)).length,totalTexts:labels.length,
      diffPixels:evidence.overall.diffPixels,matchPercent:evidence.overall.matchPercent,
      exactRgbaMatchPercent:evidence.overall.exactRgbaMatchPercent,meanAbsoluteRgbaError:evidence.overall.meanAbsoluteRgbaError,
      regions:evidence.regions.map(r=>({id:r.id,matchPercent:r.matchPercent}))};
    assert.equal(result.outputs[name].exactTexts,5);
  }
  console.log(JSON.stringify(result,null,2));
} finally {
  await browser.close();
  await fs.rm(scratch,{recursive:true,force:true});
}
