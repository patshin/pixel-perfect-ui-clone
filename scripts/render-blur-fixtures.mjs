import fs from 'node:fs/promises';
import path from 'node:path';
import {loadDependency} from '../skills/pixel-perfect-ui-clone/scripts/runtime.mjs';

const out = process.argv[2];
if (!out) throw new Error('Pass an output directory');
await fs.mkdir(out, {recursive:true});
const {chromium} = await loadDependency('playwright');
const browser = await chromium.launch({executablePath:process.env.PPH_BROWSER_EXECUTABLE});
const labels = [
  ['−1.48%', '−1.43%', '1.48%', '−14.8%', '−7.21%'],
  ['0.08 bp', '0.8 bp', '0.08 bps', '0.08%', '0.72 bp'],
  ['较上月', '较上年', '较上季', '较上周', '今年末']
];
try {
  const page = await browser.newPage({viewport:{width:320,height:120},deviceScaleFactor:2});
  await page.setContent('<meta charset="utf-8"><style>*{box-sizing:border-box}body{margin:0;color:#192b30;background:#faf8f4;font:600 16px Arial,"Noto Sans CJK SC",sans-serif}main{padding:16px}output{display:block;width:120px;height:36px;line-height:36px;padding:0 8px}</style><main><output></output></main>');
  const target = page.locator('output');
  for (const [i, group] of labels.entries()) {
    for (const [j, label] of group.entries()) {
      await target.evaluate((el, value) => {el.textContent = value}, label);
      await page.evaluate(() => document.fonts.ready);
      await target.screenshot({path:path.join(out,`label-${i}-${j}.png`)});
    }
    // The observed source is a separate full-page render, cropped by the evaluator.
    await target.evaluate((el, value) => {el.textContent = value}, group[0]);
    await page.screenshot({path:path.join(out,`source-${i}.png`)});
  }
  await fs.writeFile(path.join(out,'labels.json'), JSON.stringify(labels));
} finally {
  await browser.close();
}
