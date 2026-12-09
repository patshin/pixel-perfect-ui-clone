/** Deterministic, unmasked image comparison. Geometry and behavior are separate gates. */
import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { loadDependency } from './runtime.mjs';

export const POLICY = Object.freeze({
  threshold: 0.1,
  includeAA: true,
  overallTarget: 98,
  criticalTarget: 99,
  maxLayoutErrorPx: 2,
});

const digest = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

function validateRegion(region, width, height, seen) {
  if (!region || typeof region !== 'object' || Array.isArray(region)) throw new Error('Region must be an object');
  if (typeof region.id !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(region.id)) {
    throw new Error('Region id must be 1–80 ASCII letters, digits, underscores or hyphens');
  }
  if (seen.has(region.id)) throw new Error(`Duplicate region id: ${region.id}`);
  seen.add(region.id);
  for (const key of ['x', 'y', 'width', 'height']) {
    if (!Number.isSafeInteger(region[key])) throw new Error(`Region ${region.id}.${key} must be an integer physical pixel coordinate`);
  }
  if (region.x < 0 || region.y < 0 || region.width <= 0 || region.height <= 0 ||
      region.x + region.width > width || region.y + region.height > height) {
    throw new Error(`Region ${region.id} must be nonempty and entirely within ${width}x${height}; no clipping is permitted`);
  }
  if (region.critical !== undefined && typeof region.critical !== 'boolean') {
    throw new Error(`Region ${region.id}.critical must be a boolean`);
  }
}

function crop(data, imageWidth, { x, y, width, height }) {
  const result = Buffer.alloc(width * height * 4);
  for (let row = 0; row < height; row++) {
    const start = ((y + row) * imageWidth + x) * 4;
    result.set(data.subarray(start, start + width * 4), row * width * 4);
  }
  return result;
}

function strictMetrics(reference, actual) {
  let identical = 0;
  let absoluteError = 0;
  for (let offset = 0; offset < reference.length; offset += 4) {
    let same = true;
    for (let channel = 0; channel < 4; channel++) {
      const error = Math.abs(reference[offset + channel] - actual[offset + channel]);
      absoluteError += error;
      if (error !== 0) same = false;
    }
    if (same) identical++;
  }
  const pixels = reference.length / 4;
  return { identicalRgbaPixels: identical, exactRgbaMatchPercent: 100 * identical / pixels,
    meanAbsoluteRgbaError: absoluteError / reference.length };
}

function score(reference, actual, width, height, pixelmatch, target) {
  const diff = Buffer.alloc(width * height * 4);
  const diffPixels = pixelmatch(reference, actual, diff, width, height, {
    threshold: POLICY.threshold,
    includeAA: POLICY.includeAA,
    alpha: 0.35,
    diffColor: [230, 0, 80],
    diffColorAlt: [0, 115, 230],
  });
  const totalPixels = width * height;
  const matchPercent = 100 * (1 - diffPixels / totalPixels);
  return { diff, metrics: { totalPixels, diffPixels, matchPercent, targetPercent: target,
    passed: matchPercent >= target, ...strictMetrics(reference, actual) } };
}

function compositeImages(reference, actual, width, height) {
  const overlay = Buffer.alloc(width * height * 4);
  const sideBySide = Buffer.alloc(width * 2 * height * 4);
  for (let offset = 0; offset < overlay.length; offset += 4) {
    for (let channel = 0; channel < 3; channel++) {
      // Use the same explicit white matte for diagnostic compositing. The actual
      // comparison above always receives the original, unmodified RGBA buffers.
      const left = reference[offset + channel] * reference[offset + 3] / 255 + 255 - reference[offset + 3];
      const right = actual[offset + channel] * actual[offset + 3] / 255 + 255 - actual[offset + 3];
      overlay[offset + channel] = Math.round((left + right) / 2);
    }
    overlay[offset + 3] = 255;
  }
  for (let row = 0; row < height; row++) {
    sideBySide.set(reference.subarray(row * width * 4, (row + 1) * width * 4), row * width * 8);
    sideBySide.set(actual.subarray(row * width * 4, (row + 1) * width * 4), row * width * 8 + width * 4);
  }
  return { overlay, sideBySide };
}

/**
 * Regions use fixed PHYSICAL pixel coordinates. No masks, alignment, blur,
 * cropping-to-fit, resizing, or candidate-derived boxes are applied.
 * @returns full report written to outDir/compare.json; visualPassed is only a
 * pixel gate, never final business/interaction/geometry acceptance.
 */
export async function compareImages({ reference, actual, outDir, regions = [] }) {
  if (typeof reference !== 'string' || typeof actual !== 'string' || typeof outDir !== 'string') {
    throw new Error('reference, actual and outDir must be local filesystem paths');
  }
  if (!Array.isArray(regions)) throw new Error('regions must be an array');
  const referencePath = path.resolve(reference);
  const actualPath = path.resolve(actual);
  const output = path.resolve(outDir);
  const [referenceBytes, actualBytes, pngModule, pixelmatchModule] = await Promise.all([
    fs.readFile(referencePath), fs.readFile(actualPath), loadDependency('pngjs'), loadDependency('pixelmatch'),
  ]);
  const PNG = pngModule.PNG ?? pngModule.default?.PNG;
  const pixelmatch = pixelmatchModule.default;
  if (!PNG || typeof pixelmatch !== 'function') throw new Error('PNGjs or Pixelmatch dependency has an unexpected module format');
  const left = PNG.sync.read(referenceBytes);
  const right = PNG.sync.read(actualBytes);
  const { width, height } = left;
  if (width !== right.width || height !== right.height) {
    throw new Error(`Dimension mismatch: reference ${width}x${height}, actual ${right.width}x${right.height}. No automatic resize or crop is allowed.`);
  }
  if (!Number.isSafeInteger(width * height) || width <= 0 || height <= 0) throw new Error('Invalid image dimensions');
  const seen = new Set();
  for (const region of regions) validateRegion(region, width, height, seen);
  const protectedPaths = new Set([referencePath, actualPath]);
  for (const filename of ['diff.png', 'overlay.png', 'side-by-side.png', 'compare.json']) {
    if (protectedPaths.has(path.join(output, filename))) throw new Error('Comparison output would overwrite an input image');
  }
  for (const region of regions) {
    if (protectedPaths.has(path.join(output, 'regions', `${region.id}.diff.png`))) throw new Error('Region output would overwrite an input image');
  }
  await fs.mkdir(output, { recursive: true });
  const encode = (data, imageWidth, imageHeight) => PNG.sync.write({ data, width: imageWidth, height: imageHeight });
  const overall = score(left.data, right.data, width, height, pixelmatch, POLICY.overallTarget);
  const { overlay, sideBySide } = compositeImages(left.data, right.data, width, height);
  await fs.writeFile(path.join(output, 'diff.png'), encode(overall.diff, width, height));
  await fs.writeFile(path.join(output, 'overlay.png'), encode(overlay, width, height));
  await fs.writeFile(path.join(output, 'side-by-side.png'), encode(sideBySide, width * 2, height));

  const regionResults = [];
  if (regions.length) await fs.mkdir(path.join(output, 'regions'), { recursive: true });
  for (const region of regions) {
    const target = region.critical ? POLICY.criticalTarget : POLICY.overallTarget;
    const compared = score(crop(left.data, width, region), crop(right.data, width, region),
      region.width, region.height, pixelmatch, target);
    const diffPath = path.join(output, 'regions', `${region.id}.diff.png`);
    await fs.writeFile(diffPath, encode(compared.diff, region.width, region.height));
    regionResults.push({ id: region.id, x: region.x, y: region.y, width: region.width, height: region.height,
      critical: Boolean(region.critical), ...compared.metrics, diffPath });
  }

  // Small fixed tiles expose localized discrepancies without changing the global
  // denominator or adding adjustable ignore regions. Tiles are diagnostic only.
  const tiles = [];
  for (let y = 0; y < height; y += 128) {
    for (let x = 0; x < width; x += 128) {
      const tile = { x, y, width: Math.min(128, width - x), height: Math.min(128, height - y) };
      const differences = pixelmatch(crop(left.data, width, tile), crop(right.data, width, tile), null,
        tile.width, tile.height, { threshold: POLICY.threshold, includeAA: POLICY.includeAA });
      if (differences) tiles.push({ ...tile, diffPixels: differences,
        matchPercent: 100 * (1 - differences / (tile.width * tile.height)) });
    }
  }
  tiles.sort((a, b) => a.matchPercent - b.matchPercent || b.diffPixels - a.diffPixels || a.y - b.y || a.x - b.x);
  const report = {
    schemaVersion: 1,
    createdAt: new Date().toISOString(),
    policy: { ...POLICY, maskPixels: 0, alignmentApplied: false, resamplingApplied: false,
      formula: '100 * (1 - differingPixels / allPixels)', metric: 'Pixelmatch perceptual per-pixel difference',
      strictMetricRole: 'Diagnostic only; not a replacement for the fixed pixel gate' },
    reference: { path: referencePath, sha256: digest(referenceBytes), width, height },
    actual: { path: actualPath, sha256: digest(actualBytes), width, height },
    overall: overall.metrics,
    regions: regionResults,
    worstTiles: tiles.slice(0, 20),
    changedTileCount: tiles.length,
    visualPassed: overall.metrics.passed && regionResults.every(region => region.passed),
    finalAcceptance: 'Not evaluated here: independently verify layout, source integrity, interactions and business logic',
    paths: { diff: path.join(output, 'diff.png'), overlay: path.join(output, 'overlay.png'),
      sideBySide: path.join(output, 'side-by-side.png'), report: path.join(output, 'compare.json') },
  };
  await fs.writeFile(path.join(output, 'compare.json'), `${JSON.stringify(report, null, 2)}\n`);
  return report;
}
