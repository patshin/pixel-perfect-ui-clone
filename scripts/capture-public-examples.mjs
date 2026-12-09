import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {loadDependency} from '../skills/pixel-perfect-ui-clone/scripts/runtime.mjs';
import {browserExecutable} from '../skills/pixel-perfect-ui-clone/scripts/capture.mjs';

const docs = new URL('../docs/', import.meta.url);
const media = fileURLToPath(new URL('media/examples/',docs));
await mkdir(media,{recursive:true});
const {chromium} = await loadDependency('playwright');
const browser = await chromium.launch({executablePath:(await browserExecutable(chromium)).path});
const receipt = {browser:browser.version(),deviceScaleFactor:1,images:{}};
async function record(page,name) {
  const bytes = await page.screenshot({path:path.join(media,name)});
  receipt.images[name] = createHash('sha256').update(bytes).digest('hex');
  return bytes;
}
try {
  const page = await browser.newPage({viewport:{width:840,height:640},deviceScaleFactor:1});
  const crops = [];
  for (const [file,value] of [['reference','1.44%'],['faulty','14.40%']]) {
    await page.goto(new URL('cases/wrong-decimal/'+file+'.html',docs).href);
    await page.evaluate(() => document.fonts.ready);
    assert.equal(await page.locator('#npl-rate').innerText(),value);
    await record(page,'dashboard-'+file+'.png');
    const crop = await page.locator('#npl-rate').locator('..').screenshot();
    crops.push('data:image/png;base64,'+crop.toString('base64'));
  }
  await page.setViewportSize({width:640,height:384});
  for (const [file,id] of [['reference','reference'],['index','actual']]) {
    await page.goto(new URL('cases/dispatch-board/'+file+'.html',docs).href);
    await page.evaluate(() => document.fonts.ready);
    await record(page,'dispatch-'+id+'.png');
    await page.getByRole('button',{name:'In transit'}).click();
    assert.equal(await page.locator('tbody tr:visible').count(),2);
    await record(page,'dispatch-'+id+'-filtered.png');
  }
  await page.setViewportSize({width:1200,height:630});
  await page.setContent(`<!doctype html><html lang="en"><meta charset="utf-8"><style>
    *{box-sizing:border-box}body{margin:0;padding:46px 56px;background:#f8f7f1;color:#19392f;font:21px Arial,sans-serif}
    header,footer{display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #2c5041;padding-bottom:18px}
    header span,footer{font-size:17px}h1{font:700 62px/1.05 Georgia,serif;letter-spacing:-2px;margin:26px 0}
    section{display:flex;gap:22px}article{flex:1;background:white;border:1px solid #a6b7ab}
    h2{margin:0;padding:10px 18px;background:#dfebdf;font-size:20px}article+article h2{background:#f2ded2}
    img{display:block;width:100%;height:115px;object-fit:contain;object-position:left center;padding-left:16px}
    footer{margin-top:25px;padding-top:16px;border:0;border-top:1px solid #b4c0b5}p{font-size:17px}
  </style><header><b>Pixel-Perfect UI Clone</b><span>Browser verification / dashboard</span></header>
  <h1>99.27% of pixels match.<br>The rate is ten times too high.</h1>
  <section><article><h2>Reference</h2><img alt="Reference KPI" src="${crops[0]}"></article>
  <article><h2>Broken render</h2><img alt="Faulty KPI" src="${crops[1]}"></article></section>
  <footer><b>1.44% → 14.40%</b><b>Exact-value check failed</b></footer>
  <p>Original synthetic fixture · 3,946 of 537,600 pixels differed in the recorded Chromium 158 run.</p></html>`);
  await page.locator('img').first().waitFor();
  await page.evaluate(() => Promise.all([...document.images].map(img => img.decode())));
  await record(page,'dashboard-card.png');
  await writeFile(path.join(media,'capture.json'),JSON.stringify(receipt,null,2)+'\n');
} finally {
  await browser.close();
}
