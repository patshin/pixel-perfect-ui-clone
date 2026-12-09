/** Repeatable tool tests plus a real browser loop when a browser is available.
 * This is NOT a benchmark of reconstruction from previously unseen screenshots.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { Script } from 'node:vm';
import { SKILL_ROOT, doctor, loadDependency, pythonInfo } from './runtime.mjs';
import { compareImages } from './compare.mjs';
import { capturePage } from './capture.mjs';

const exec = promisify(execFile);
const sha = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const errorText = error => String(error?.stack || error).slice(0, 4000);

const interactionScenarios = () => [
  { id: 'filter-company', steps: [{ action: 'selectOption', selector: '#company', value: '示例银行' }], assertions: [
    { kind: 'count', selector: 'tbody tr', equals: 1 },
    { kind: 'text', selector: 'tbody tr .company', equals: '示例银行' },
    { kind: 'text', selector: '#asset-total', equals: '6,200' },
    { kind: 'count', selector: '#chart .bar', equals: 1 },
  ] },
  { id: 'sort-amount', steps: [{ action: 'click', selector: '#sort-amount' }], assertions: [
    { kind: 'text', selector: 'tbody tr:first-child .company', equals: '示例零售' },
    { kind: 'attribute', selector: '#amount-heading', name: 'aria-sort', equals: 'ascending' },
  ] },
  { id: 'reset-filter-sort', steps: [
    { action: 'selectOption', selector: '#company', value: '示例寿险' },
    { action: 'click', selector: '#sort-amount' },
    { action: 'click', selector: '#reset' },
  ], assertions: [
    { kind: 'value', selector: '#company', equals: '全部' },
    { kind: 'count', selector: 'tbody tr', equals: 4 },
    { kind: 'text', selector: 'tbody tr:first-child .company', equals: '示例银行' },
    { kind: 'attribute', selector: '#amount-heading', name: 'aria-sort', equals: 'none' },
    { kind: 'text', selector: '#asset-total', equals: '13,100' },
  ] },
  { id: 'chart-tooltip', steps: [{ action: 'hover', selector: '#chart .bar[data-company="示例银行"]' }], assertions: [
    { kind: 'visible', selector: '#tooltip', equals: true },
    { kind: 'text', selector: '#tooltip', equals: '示例银行 6,200 亿 · 1.12%' },
  ] },
];

function browserConfig(file, viewport = { width: 1280, height: 900, deviceScaleFactor: 1 }) {
  const desktop = viewport.width === 1280;
  return {
    schemaVersion: 1,
    target: { root: '.', file },
    viewport,
    capture: { fullPage: false, locale: 'zh-CN', timezoneId: 'Asia/Shanghai', colorScheme: 'light',
      timeoutMs: 5000, readySelector: 'body[data-ready="true"]' },
    geometry: desktop ? [
      { id: 'heading', selector: '#heading', box: { x: 24, y: 24, width: 1232, height: 52 } },
      { id: 'kpis', selector: '#kpis', box: { x: 24, y: 92, width: 1232, height: 100 } },
      { id: 'chart', selector: '#chart-panel', box: { x: 24, y: 208, width: 1232, height: 264 } },
    ] : [],
    interactions: interactionScenarios(),
    checksFile: 'business-checks.mjs',
    network: { allowedOrigins: [] },
  };
}

const browserRegions = [
  { id: 'heading', x: 24, y: 24, width: 1232, height: 52, critical: true },
  { id: 'kpis', x: 24, y: 92, width: 1232, height: 100, critical: true },
  { id: 'chart', x: 24, y: 208, width: 1232, height: 264, critical: true },
  { id: 'table', x: 24, y: 488, width: 1232, height: 300, critical: true },
];

export async function selfTest({ outDir } = {}) {
  const output = outDir ? path.resolve(outDir) : await fs.mkdtemp(path.join(os.tmpdir(), 'pixel-perfect-test-'));
  await fs.mkdir(output, { recursive: true });
  const reportPath = path.join(output, 'self-test.json');
  const report = {
    schemaVersion: 1, startedAt: new Date().toISOString(), status: 'running', pass: false,
    purpose: 'Deterministic tool and synthetic browser-loop test, not an unseen screenshot reconstruction benchmark',
    outDir: output, reportPath, environment: null, toolTests: [],
    browserE2E: { status: 'not_run', pass: null, cases: [] },
  };
  const runTest = async (id, fn, collection = report.toolTests) => {
    const started = Date.now();
    try {
      const details = await fn();
      collection.push({ id, status: 'passed', pass: true, elapsedMs: Date.now() - started, ...(details || {}) });
      return true;
    } catch (error) {
      collection.push({ id, status: 'failed', pass: false, elapsedMs: Date.now() - started, error: errorText(error) });
      return false;
    }
  };
  let py;
  const python = async (script, args) => {
    py ??= pythonInfo();
    const result = await exec(py.executable, [path.join(SKILL_ROOT, 'scripts', script), ...args],
      { encoding: 'utf8', timeout: 60000, maxBuffer: 8 * 1024 * 1024 });
    return JSON.parse(result.stdout);
  };
  const expectPythonFailure = async (script, args, message) => {
    let rejected = false;
    try { await python(script, args); } catch (error) {
      rejected = true; assert.equal(error.code, 2); assert.match(String(error.stderr), message);
    }
    assert.equal(rejected, true, 'An invalid request was accepted');
  };
  let PNG, reference, actual, sourceHash;
  const images = path.join(output, 'images');
  const fixtureDir = path.join(output, 'browser-fixture');
  try {
    report.environment = await doctor({ launch: true });
    const fixtureReady = await runTest('create-independent-image-fixtures', async () => {
      ({ PNG } = await loadDependency('pngjs'));
      await fs.mkdir(images, { recursive: true });
      const image = new PNG({ width: 400, height: 240 });
      for (let y = 0; y < 240; y++) for (let x = 0; x < 400; x++) {
        const color = x >= 10 && x < 160 && y >= 10 && y < 120 ? [20, 60, 114] : [255, 255, 255];
        const offset = (y * 400 + x) * 4;
        image.data.set([...color, 255], offset);
      }
      const sourceBytes = PNG.sync.write(image);
      await fs.writeFile(path.join(images, 'source.png'), sourceBytes);
      sourceHash = sha(sourceBytes);
      // Independent changed pixels; never generate a "reference" from the candidate.
      for (let y = 20; y < 40; y++) for (let x = 20; x < 40; x++) image.data.set([255, 0, 0, 255], (y * 400 + x) * 4);
      actual = path.join(images, 'actual-changed.png');
      await fs.writeFile(actual, PNG.sync.write(image));
      return { width: 400, height: 240, intentionallyChangedPixels: 400 };
    });
    let prepared = false;
    if (fixtureReady) {
      prepared = await runTest('prepare-png-and-preserve-source', async () => {
        reference = path.join(images, 'reference.png');
        const result = await python('prepare.py', ['--input', path.join(images, 'source.png'), '--output', reference,
          '--width', '400', '--height', '240', '--dpr', '1']);
        assert.equal(result.output.width, 400); assert.equal(result.output.height, 240);
        assert.equal(result.source.sha256, sourceHash);
        assert.equal(sha(await fs.readFile(path.join(images, 'source.png'))), sourceHash);
        return { sourceSha256: sourceHash, normalizedSha256: result.output.sha256 };
      });
      await runTest('reject-unrequested-dimension-change', () => expectPythonFailure('prepare.py', [
        '--input', path.join(images, 'source.png'), '--output', path.join(images, 'invalid-size.png'), '--width', '401', '--height', '240',
      ], /No implicit resizing/));
      await runTest('reject-unjustified-resize', () => expectPythonFailure('prepare.py', [
        '--input', path.join(images, 'source.png'), '--output', path.join(images, 'invalid-resize.png'), '--width', '200', '--height', '120', '--resize',
      ], /explicit --reason/));
      await runTest('explicit-calibration-resize-and-crop', async () => {
        const resized = await python('prepare.py', ['--input', path.join(images, 'source.png'), '--output', path.join(images, 'resized.png'),
          '--width', '200', '--height', '120', '--resize', '--reason', 'Synthetic fixture declared 2x export, testing explicit calibration only']);
        assert.equal(resized.output.width, 200);
        assert(resized.operations.some(item => item.operation === 'resize' && item.reason));
        const cropped = await python('prepare.py', ['--input', path.join(images, 'source.png'), '--output', path.join(images, 'cropped.png'),
          '--crop', '10,10,100,80', '--width', '100', '--height', '80']);
        assert.equal(cropped.output.width, 100); assert.equal(cropped.output.height, 80);
      });
      await runTest('jpeg-exif-and-perspective-calibration', async () => {
        py ??= pythonInfo();
        await exec(py.executable, ['-c',
          'from PIL import Image; import sys; im=Image.new("RGB",(240,400),(20,60,114)); exif=im.getexif(); exif[274]=6; im.save(sys.argv[1],exif=exif)',
          path.join(images, 'photo.jpg')], { timeout: 15000 });
        const photo = await python('prepare.py', ['--input', path.join(images, 'photo.jpg'), '--output', path.join(images, 'photo-normalized.png'),
          '--width', '400', '--height', '240', '--dpr', '2', '--source-type', 'photo']);
        assert.equal(photo.output.width, 400); assert.equal(photo.declared.cssWidth, 200);
        assert(photo.operations.some(item => item.operation === 'exif_transpose' && item.applied));
        const quad = await python('prepare.py', ['--input', path.join(images, 'source.png'), '--output', path.join(images, 'rectified.png'),
          '--quad', '0,0,399,0,399,239,0,239', '--rectified-size', '400,240', '--reason', 'Synthetic identity quadrilateral verifies coordinate mapping']);
        const before = PNG.sync.read(await fs.readFile(path.join(images, 'source.png')));
        const after = PNG.sync.read(await fs.readFile(quad.output.path));
        assert.deepEqual(after.data, before.data);
      });
    }
    if (prepared) {
      await runTest('measure-colors-grid-and-regions', async () => {
        const regionsFile = path.join(images, 'regions.json');
        await fs.writeFile(regionsFile, JSON.stringify([{ id: 'panel', x: 10, y: 10, width: 150, height: 110 }]));
        const measured = await python('measure.py', ['--input', reference, '--out', path.join(output, 'measurement'), '--grid', '50',
          '--points', '20,20;0,0', '--regions', regionsFile]);
        const details = JSON.parse(await fs.readFile(measured.report, 'utf8'));
        assert.equal(details.points[0].hex, '#143c72'); assert.equal(details.points[0].median5x5Hex, '#143c72');
        assert.equal(details.points[1].hex, '#ffffff');
        assert.equal(details.palette.colors.reduce((sum, item) => sum + item.pixelCount, 0), 96000);
        assert(details.edgeProjections.x.peaks.some(item => item.coordinate === 10));
        assert.equal(details.fontInference.performed, false);
        assert.equal(sha(await fs.readFile(reference)), details.image.sha256);
        return { report: measured.report, grid: measured.grid };
      });
      await runTest('identical-image-comparison', async () => {
        const result = await compareImages({ reference, actual: reference, outDir: path.join(output, 'comparison-identical'),
          regions: [{ id: 'panel', x: 10, y: 10, width: 150, height: 110, critical: true }] });
        assert.equal(result.overall.matchPercent, 100); assert.equal(result.visualPassed, true);
        return { matchPercent: result.overall.matchPercent, purpose: 'Comparator identity control only; not frontend acceptance' };
      });
      await runTest('critical-region-detects-background-dilution', async () => {
        const result = await compareImages({ reference, actual, outDir: path.join(output, 'comparison-changed'),
          regions: [{ id: 'critical', x: 10, y: 10, width: 50, height: 50, critical: true }] });
        assert.equal(result.overall.diffPixels, 400);
        assert.equal(result.overall.passed, true); assert.equal(result.regions[0].passed, false); assert.equal(result.visualPassed, false);
        return { overallMatchPercent: result.overall.matchPercent, criticalMatchPercent: result.regions[0].matchPercent,
          visualPassed: result.visualPassed, report: result.paths.report };
      });
      await runTest('reject-mismatched-image-dimensions', async () => {
        const small = new PNG({ width: 10, height: 10 }); small.data.fill(255);
        const smallPath = path.join(images, 'small.png'); await fs.writeFile(smallPath, PNG.sync.write(small));
        await assert.rejects(compareImages({ reference, actual: smallPath, outDir: path.join(output, 'invalid-dimensions') }), /Dimension mismatch/);
      });
      await runTest('reject-outside-empty-and-unsafe-regions', async () => {
        for (const region of [
          { id: 'outside', x: 390, y: 0, width: 20, height: 10 },
          { id: 'empty', x: 0, y: 0, width: 0, height: 10 },
          { id: '../unsafe', x: 0, y: 0, width: 10, height: 10 },
        ]) await assert.rejects(compareImages({ reference, actual, outDir: path.join(output, 'invalid-regions'), regions: [region] }), /Region/);
      });
    }

    const browserFixtureReady = await runTest('prepare-synthetic-browser-fixture', async () => {
      await fs.mkdir(fixtureDir, { recursive: true });
      const source = await fs.readFile(path.join(SKILL_ROOT, 'assets', 'self-test', 'reference.html'), 'utf8');
      const scripts = [...source.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(match => match[1]);
      assert.equal(scripts.length, 1); new Script(scripts[0], { filename: 'reference-inline.js' });
      await fs.writeFile(path.join(fixtureDir, 'reference.html'), source);
      await fs.copyFile(path.join(SKILL_ROOT, 'assets', 'self-test', 'business-checks.mjs'), path.join(fixtureDir, 'business-checks.mjs'));
      const mutations = [
        { from: '--accent: #245a9a', to: '--accent: #a85613', reason: 'Visible chart color regression' },
        { from: 'translateX(0px)', to: 'translateX(8px)', reason: '8 CSS-pixel layout regression' },
        { from: "{ company: '示例银行', amount: 6200, rate: 1.12 }", to: "{ company: '示例银行', amount: 620, rate: 1.12 }", reason: 'Wrong business amount' },
        { from: 'row.company === company.value', to: 'row.company !== company.value', reason: 'Inverted filter semantics' },
      ];
      let candidate = source;
      for (const mutation of mutations) { assert(candidate.includes(mutation.from)); candidate = candidate.replace(mutation.from, mutation.to); }
      await fs.writeFile(path.join(fixtureDir, 'candidate.html'), candidate);
      await fs.writeFile(path.join(fixtureDir, 'mutations.json'), JSON.stringify(mutations, null, 2) + '\n');
      await fs.writeFile(path.join(fixtureDir, 'pc-config.json'), JSON.stringify(browserConfig('candidate.html'), null, 2) + '\n');
      return { referenceSourceSha256: sha(source), candidateSourceSha256: sha(candidate), mutations: mutations.map(item => item.reason) };
    });
    if (!report.environment.ready) {
      report.browserE2E = { status: 'blocked', pass: null,
        reason: 'No ready local browser environment; no browser assertions or screenshots are counted as passed.',
        environment: report.environment.browser, cases: [] };
    } else if (!browserFixtureReady || !prepared) {
      report.browserE2E = { status: 'blocked', pass: null, reason: 'Required fixture/image preparation failed.', cases: [] };
    } else {
      const cases = report.browserE2E.cases;
      const referenceDir = path.join(output, 'browser-reference');
      const browserReference = path.join(output, 'browser-reference.png');
      const baselineReady = await runTest('render-independent-reference', async () => {
        const captured = await capturePage({ config: browserConfig('reference.html'), configDir: fixtureDir, outDir: referenceDir });
        assert.equal(captured.readiness.pass, true, captured.error);
        assert.equal(captured.geometry.pass, true, JSON.stringify(captured.geometry));
        assert.equal(captured.interactions.pass, true, JSON.stringify(captured.interactions));
        assert.equal(captured.business.pass, true, JSON.stringify(captured.business));
        assert.equal(captured.pass, true, JSON.stringify(captured));
        await python('prepare.py', ['--input', path.join(referenceDir, 'actual.png'), '--output', browserReference, '--width', '1280', '--height', '900']);
        return { capture: path.join(referenceDir, 'capture.json'), geometry: captured.geometry,
          interactions: captured.interactions.results.length, businessAssertions: captured.business.assertions };
      }, cases);
      let failedCandidateConfirmed = false;
      if (baselineReady) failedCandidateConfirmed = await runTest('detect-code-visual-layout-and-business-regressions', async () => {
        const directory = path.join(output, 'browser-before');
        const captured = await capturePage({ config: browserConfig('candidate.html'), configDir: fixtureDir, outDir: directory });
        assert.equal(captured.readiness.pass, true, captured.error);
        assert.equal(captured.geometry.pass, false, '8px geometry change must fail');
        assert.equal(captured.interactions.pass, false, 'Inverted filter and wrong amounts must fail');
        assert.equal(captured.business.pass, false, 'Wrong business amount must fail');
        const compared = await compareImages({ reference: browserReference, actual: path.join(directory, 'actual.png'),
          outDir: path.join(output, 'browser-diff-before'), regions: browserRegions });
        assert.equal(compared.visualPassed, false, 'Changed geometry and color must fail visual validation');
        return { overallMatchPercent: compared.overall.matchPercent, regions: compared.regions.map(item => ({ id: item.id, matchPercent: item.matchPercent })),
          maxLayoutErrorCssPx: Math.max(...captured.geometry.results.map(item => item.maxErrorCssPx || 0)),
          interactionPassed: captured.interactions.pass, businessPassed: captured.business.pass,
          capture: path.join(directory, 'capture.json'), comparison: compared.paths.report };
      }, cases);
      if (failedCandidateConfirmed) {
        await runTest('repair-real-css-and-javascript-and-rerender', async () => {
          const candidatePath = path.join(fixtureDir, 'candidate.html');
          const before = await fs.readFile(candidatePath, 'utf8');
          const repairs = JSON.parse(await fs.readFile(path.join(fixtureDir, 'mutations.json'), 'utf8'));
          let repaired = before;
          for (const change of repairs) { assert(repaired.includes(change.to)); repaired = repaired.replace(change.to, change.from); }
          assert.notEqual(sha(repaired), sha(before));
          await fs.writeFile(candidatePath, repaired);
          const directory = path.join(output, 'browser-after');
          const captured = await capturePage({ config: browserConfig('candidate.html'), configDir: fixtureDir, outDir: directory });
          const compared = await compareImages({ reference: browserReference, actual: path.join(directory, 'actual.png'),
            outDir: path.join(output, 'browser-diff-after'), regions: browserRegions });
          assert.equal(captured.pass, true, JSON.stringify(captured));
          assert.equal(captured.geometry.pass, true); assert.equal(captured.interactions.pass, true); assert.equal(captured.business.pass, true);
          assert.equal(captured.interactions.results.length, 4); assert(captured.business.assertions >= 10);
          assert.equal(compared.visualPassed, true); assert(compared.overall.matchPercent >= 98);
          assert(compared.regions.every(item => item.matchPercent >= 99));
          return { sourceSha256Before: sha(before), sourceSha256After: sha(repaired), codeRepairs: repairs.map(item => item.reason),
            overallMatchPercent: compared.overall.matchPercent, regions: compared.regions.map(item => ({ id: item.id, matchPercent: item.matchPercent })),
            maxLayoutErrorCssPx: Math.max(...captured.geometry.results.map(item => item.maxErrorCssPx || 0)),
            interactions: captured.interactions.results, businessAssertions: captured.business.assertions,
            capture: path.join(directory, 'capture.json'), comparison: compared.paths.report };
        }, cases);
        for (const [device, viewport] of [
          ['pc', { width: 1280, height: 900, deviceScaleFactor: 1 }],
          ['ipad', { width: 1024, height: 768, deviceScaleFactor: 2, hasTouch: true }],
          ['mobile', { width: 390, height: 844, deviceScaleFactor: 3, isMobile: true, hasTouch: true }],
        ]) {
          await runTest(`responsive-${device}`, async () => {
            const directory = path.join(output, `browser-${device}`);
            const captured = await capturePage({ config: browserConfig('candidate.html', viewport), configDir: fixtureDir, outDir: directory });
            assert.equal(captured.overflow.pass, true, JSON.stringify(captured.overflow));
            assert.equal(captured.interactions.pass, true, JSON.stringify(captured.interactions));
            assert.equal(captured.business.pass, true, JSON.stringify(captured.business));
            assert.equal(captured.pass, true, JSON.stringify(captured));
            return { viewport, horizontalOverflowPx: captured.overflow.horizontalOverflowPx,
              interactions: captured.interactions.results.length, businessAssertions: captured.business.assertions,
              capture: path.join(directory, 'capture.json') };
          }, cases);
        }
      }
      report.browserE2E.status = cases.some(item => !item.pass) ? 'failed' : 'passed';
      report.browserE2E.pass = report.browserE2E.status === 'passed';
    }
  } catch (error) {
    report.toolTests.push({ id: 'self-test-runner', status: 'failed', pass: false, error: errorText(error) });
  } finally {
    report.completedAt = new Date().toISOString();
    report.summary = { toolTestsPassed: report.toolTests.filter(item => item.pass).length,
      toolTestsFailed: report.toolTests.filter(item => !item.pass).length,
      browserCasesPassed: report.browserE2E.cases.filter(item => item.pass).length,
      browserCasesFailed: report.browserE2E.cases.filter(item => !item.pass).length };
    report.status = report.summary.toolTestsFailed || report.browserE2E.status === 'failed' ? 'failed'
      : report.browserE2E.status === 'passed' ? 'passed' : 'blocked';
    report.pass = report.status === 'passed';
    await fs.writeFile(reportPath, JSON.stringify(report, null, 2) + '\n');
  }
  return report;
}
