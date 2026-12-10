import assert from 'node:assert/strict';
import {setTimeout as wait} from 'node:timers/promises';
import {loadDependency} from '../skills/pixel-perfect-ui-clone/scripts/runtime.mjs';

const site = 'https://patshin.github.io/pixel-perfect-ui-clone/';
const catalog = 'https://www.skills.sh/patshin/pixel-perfect-ui-clone/pixel-perfect-ui-clone';
const version = process.env.GITHUB_SHA || 'manual';
const versioned = url => url + '?revision=' + version;
const expected = 'media/identity/cover.jpg';
for (let attempt = 0; attempt < 24; attempt++) {
  const response = await fetch(versioned(site),{signal:AbortSignal.timeout(20000)});
  if (response.ok && (await response.text()).includes('href="visual-regression/"')) break;
  if (attempt === 23) throw new Error('Public project site has not deployed the visual regression guide');
  await wait(10000);
}
const {chromium} = await loadDependency('playwright');
const browser = await chromium.launch({executablePath:process.env.PPH_BROWSER_EXECUTABLE});
try {
  for (const lang of ['en','zh-CN']) {
    const url = lang === 'en' ? site : site+'zh/';
    for (const width of [360,1280]) {
      const page = await browser.newPage({viewport:{width,height:900}});
      assert.equal((await page.goto(versioned(url))).status(),200);
      assert.equal(await page.locator('html').getAttribute('lang'),lang);
      assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'),url);
      assert.equal(await page.locator('link[hreflang]').count(),3);
      const schema = JSON.parse(await page.locator('script[type="application/ld+json"]').innerText());
      assert.equal(schema.codeRepository,'https://github.com/patshin/pixel-perfect-ui-clone');
      await page.locator('a[href="#install"]').click();
      assert.equal(new URL(page.url()).hash,'#install');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),false);
      assert.equal(await page.locator('meta[property="og:image"]').getAttribute('content'),site+expected);
      const art = page.locator('.art');
      await art.evaluate(el => el.decode());
      assert.ok(await art.evaluate(el => el.naturalWidth >= 640));
      await page.locator('#case a').click();
      assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'),url+'visual-regression/');
      const ref = page.frameLocator('iframe.ref').locator('#npl-rate');
      const bad = page.frameLocator('iframe.bad').locator('#npl-rate');
      await ref.waitFor({state:'visible'});
      assert.equal(await ref.innerText(),'1.44%');
      await page.locator('label[for=bad]').click();
      await bad.waitFor({state:'visible'});
      assert.equal(await bad.innerText(),'14.40%');
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),false);
      await page.goto(versioned(url+'screenshot-to-html/'));
      assert.equal(await page.locator('html').getAttribute('lang'),lang);
      assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'),url+'screenshot-to-html/');
      const download = page.locator('a[download]');
      assert.match(await download.getAttribute('href'),/dispatch-reference\.png$/);
      await page.locator('label[for=built]').click();
      const board = page.frameLocator('.board-views iframe');
      await board.getByRole('button',{name:'In transit'}).click();
      assert.equal(await board.getByRole('status').innerText(),'2 shipments');
      await board.getByRole('button',{name:'All shipments'}).click();
      assert.equal(await board.getByRole('status').innerText(),'3 shipments');
      await page.locator('label[for=original]').click();
      assert.ok(await page.locator('.board-views img').isVisible());
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth),false);
      console.log('PUBLIC PAGE AND BOTH GUIDES PASS',lang,width);
      await page.close();
    }
  }
} finally {
  await browser.close();
}
for (const resource of ['sitemap.xml','llms.txt',expected,'cases/dispatch-board/result.json','cases/wrong-decimal/result.json']) {
  const response = await fetch(versioned(site+resource),{signal:AbortSignal.timeout(20000)});
  assert.equal(response.status,200,resource);
  console.log('PUBLIC RESOURCE',resource,response.status,response.headers.get('content-type'));
}
try {
  const detail = await fetch(catalog,{signal:AbortSignal.timeout(15000)});
  const html = await detail.text();
  console.log('DIRECTORY DETAIL',JSON.stringify({status:detail.status,listed:html.includes('patshin/pixel-perfect-ui-clone'),url:detail.url}));
  const response = await fetch('https://www.skills.sh/api/search?q=pixel-perfect-ui-clone&limit=100',{signal:AbortSignal.timeout(15000)});
  if (!response.ok) throw new Error('HTTP '+response.status);
  const data = await response.json();
  assert.ok(Array.isArray(data.skills));
  const matches = data.skills.filter(x => x.source==='patshin/pixel-perfect-ui-clone' && (x.skillId==='pixel-perfect-ui-clone'||x.name==='pixel-perfect-ui-clone'));
  console.log('DIRECTORY NAME SEARCH',JSON.stringify({status:response.status,count:data.skills.length,ownerMatches:matches.length,ids:matches.map(x=>x.id)}));
} catch (error) {
  console.log('DIRECTORY CHECK UNAVAILABLE',String(error));
}
