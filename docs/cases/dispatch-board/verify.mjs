import assert from 'node:assert/strict';
import {mkdtemp, writeFile} from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {loadDependency} from '../../../skills/pixel-perfect-ui-clone/scripts/runtime.mjs';
import {browserExecutable} from '../../../skills/pixel-perfect-ui-clone/scripts/capture.mjs';
import {compareImages} from '../../../skills/pixel-perfect-ui-clone/scripts/compare.mjs';

const out = await mkdtemp(path.join(os.tmpdir(), 'dispatch-board-'));
const {chromium} = await loadDependency('playwright');
const browser = await chromium.launch({executablePath:(await browserExecutable(chromium)).path});
const regions = [
  {id:'header',x:32,y:26,width:576,height:97,critical:true},
  {id:'table',x:32,y:175,width:576,height:160,critical:true}
];
const results = {};
try {
  const pages = await Promise.all(['reference.html','index.html'].map(async file => {
    const page = await browser.newPage({viewport:{width:640,height:384},deviceScaleFactor:1});
    await page.goto(new URL(file,import.meta.url).href);
    await page.evaluate(() => document.fonts.ready);
    return page;
  }));
  for (const state of ['default','filtered']) {
    if (state === 'filtered') {
      for (const page of pages) await page.getByRole('button',{name:'In transit'}).click();
    }
    const [reference,actual] = await Promise.all(pages.map(async (page,i) => {
      const file = path.join(out,state+'-'+i+'.png');
      await page.screenshot({path:file});
      return file;
    }));
    const expected = state === 'default' ? ['128','36','84'] : ['128','84'];
    assert.deepEqual(await pages[1].locator('tbody tr:visible td:last-child').allTextContents(),expected);
    assert.equal(await pages[1].getByRole('status').innerText(),expected.length+' shipments');
    const report = await compareImages({reference,actual,regions,outDir:path.join(out,state)});
    results[state] = {overall:report.overall,visualPassed:report.visualPassed};
    if (!report.visualPassed) process.exitCode=1;
  }
  const app = pages[1];
  await app.setViewportSize({width:360,height:640});
  await app.getByRole('button',{name:'All shipments'}).focus();
  await app.keyboard.press('Enter');
  assert.equal(await app.locator('tbody tr:visible').count(),3);
  await app.getByRole('button',{name:'In transit'}).click();
  assert.equal(await app.getByRole('status').innerText(),'2 shipments');
  assert.equal(await app.evaluate(() => document.documentElement.scrollWidth > innerWidth),false);
  await writeFile(path.join(out,'result.json'),JSON.stringify(results,null,2)+'\n');
  console.log(JSON.stringify({out,results},null,2));
} finally {
  await browser.close();
}
