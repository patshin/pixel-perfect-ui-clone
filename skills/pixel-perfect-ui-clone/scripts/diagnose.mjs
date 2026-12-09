/** Evidence-based hypotheses. Never changes sources, references, or acceptance criteria. */
import { createHash } from 'node:crypto';

const finite = Number.isFinite;
const array = value => Array.isArray(value) ? value : [];
const unique = values => [...new Set(values.filter(value => typeof value === 'string' && value))];
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const rounded = value => Math.round(value * 10000) / 10000;
const validBox = box => box && ['x', 'y', 'width', 'height'].every(key => finite(box[key])) && box.width > 0 && box.height > 0;
const mean = values => values.reduce((total, value) => total + value, 0) / values.length;
const textTags = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'span', 'label', 'button', 'td', 'th', 'a']);

function ancestors(node, nodes) {
  const result = unique(array(node?.ancestors).map(value => typeof value === 'string' ? value : value?.selector));
  let parent = node?.parentSelector;
  const visited = new Set();
  while (parent && !visited.has(parent) && visited.size < 100) {
    visited.add(parent);
    if (!result.includes(parent)) result.push(parent);
    parent = nodes.get(parent)?.parentSelector;
  }
  return result;
}

function commonAncestor(group, nodes) {
  const chains = group.map(anchor => ancestors(nodes.get(anchor.selector), nodes));
  if (chains.some(chain => !chain.length)) return null;
  return chains[0].find(selector => chains.every(chain => chain.includes(selector))) || null;
}

function numericProbe(selector, property, current, delta, suffix) {
  const parsed = typeof current === 'number' ? current : typeof current === 'string' && /^-?(?:\d+\.?\d*|\.\d+)px$/.test(current.trim()) ? Number.parseFloat(current) : NaN;
  if (!selector || !finite(parsed) || !finite(delta) || Math.abs(delta) > 1) return null;
  const next = rounded(parsed + delta);
  if (next < 0 && !property.startsWith('margin-') && property !== 'letter-spacing') return null;
  return { id: `probe-${digest([selector, property, next, suffix]).slice(0, 12)}`, selector, property, value: `${next}px` };
}

function regression(points) {
  const mx = mean(points.map(point => point[0])), my = mean(points.map(point => point[1]));
  const xx = points.reduce((sum, [x]) => sum + (x - mx) ** 2, 0);
  if (!xx) return null;
  const slope = points.reduce((sum, [x, y]) => sum + (x - mx) * (y - my), 0) / xx;
  const intercept = my - slope * mx;
  const residuals = points.map(([x, y]) => y - (intercept + slope * x));
  const ssResidual = residuals.reduce((sum, value) => sum + value ** 2, 0);
  const ssTotal = points.reduce((sum, [, y]) => sum + (y - my) ** 2, 0);
  return { slopeCssPxPerStep: rounded(slope), interceptCssPx: rounded(intercept), rSquared: rounded(ssTotal ? 1 - ssResidual / ssTotal : 1), maxResidualCssPx: rounded(Math.max(...residuals.map(Math.abs))) };
}

/** Pure diagnostic engine. Absence of a hypothesis is never an acceptance result. */
export function diagnoseRun({ capture = {}, compare = null, measurements = {}, blueprint = {}, provenance = {}, history = {} } = {}) {
  const components = array(measurements.components);
  const nodes = new Map(components.filter(node => typeof node.selector === 'string').map(node => [node.selector, node]));
  const mappings = array(blueprint.components);
  const audit = capture.blueprint || capture.blueprintAudit || {};
  const geometry = array(capture.geometry?.results);
  // Browser-generated selectors and project selectors can identify the same element.
  // Use measured component membership, never selector spelling or a guessed match.
  for (const anchor of [...array(measurements.geometry), ...geometry]) {
    if (anchor.count === 1 && typeof anchor.selector === 'string' && !nodes.has(anchor.selector) && nodes.has(anchor.measuredSelector)) nodes.set(anchor.selector, nodes.get(anchor.measuredSelector));
  }
  const members = new Map();
  for (const node of components) for (const id of unique(array(node.componentIds))) {
    const matches = members.get(id) || [];
    matches.push(node); members.set(id, matches);
  }
  for (const mapping of mappings) {
    const matches = members.get(mapping.id) || [];
    const measuredMapping = array(audit.components).find(component => component.id === mapping.id);
    if (mapping.kind !== 'collection' && measuredMapping?.count === 1 && !measurements.componentsTruncated
      && typeof mapping.selector === 'string' && !nodes.has(mapping.selector) && matches.length === 1) nodes.set(mapping.selector, matches[0]);
  }
  const sameNode = (a, b) => a === b || nodes.has(a) && nodes.has(b) && nodes.get(a) === nodes.get(b);
  const idsFor = selectors => unique(mappings.filter(component => selectors.some(selector => sameNode(selector, component.selector))).map(component => component.id)
    .concat(selectors.flatMap(selector => array(nodes.get(selector)?.componentIds))));
  const sourceFor = selectors => {
    const selected = new Map();
    const completeness = component => Number(!!component.matchedStyles) + Number(array(component.fonts).length > 0);
    for (const component of array(provenance.components).filter(component => selectors.some(selector => sameNode(selector, component.selector)))) {
      const key = nodes.get(component.selector)?.selector || component.selector;
      if (!selected.has(key) || completeness(component) > completeness(selected.get(key))) selected.set(key, component);
    }
    return [...selected.values()].map(component => ({
    selector: component.selector,
    status: component.status,
    fonts: array(component.fonts).map(font => ({ familyName: font.familyName, postScriptName: font.postScriptName, glyphCount: font.glyphCount })),
    rules: array(component.matchedStyles?.matchedCSSRules).slice(0, 20).map(rule => ({ selector: rule.selector, sourceURL: rule.sourceURL, range: rule.range,
      properties: array(rule.properties).filter(property => !property.disabled).slice(0, 35).map(({ name, value, important }) => ({ name, value, important })) })),
    interpretation: 'Matched rules are source candidates, not a proof of the winning declaration or original component source.',
    }));
  };
  const anchors = geometry.filter(item => validBox(item.expected) && validBox(item.actual) && typeof item.selector === 'string').map(item => ({
    ...item,
    deltas: Object.fromEntries(['x', 'y', 'width', 'height'].map(key => [key, rounded(item.actual[key] - item.expected[key])])),
  }));
  const failedRegions = array(compare?.regions).filter(region => region.passed === false);
  const inputFingerprint = digest({ geometry: anchors.map(({ id, selector, measuredSelector, count, expected, actual }) => ({ id, selector, measuredSelector, count, expected, actual })),
    parents: components.map(({ selector, parentSelector, ancestors: chain, style, componentIds }) => ({ selector, parentSelector, ancestors: chain, style, componentIds })),
    regions: failedRegions.map(({ id, matchPercent, diffPixels }) => ({ id, matchPercent, diffPixels })),
    referenceHash: compare?.reference?.sha256 || null, actualHash: compare?.actual?.sha256 || null });
  const attempts = array(Array.isArray(history) ? history : history.attempts);
  const hypotheses = [];
  const covered = new Set();
  function add(kind, selectors, evidence, possibleCauses, probes, nextAction, confidence = 'medium', extra = {}) {
    selectors = unique(selectors);
    const id = `${kind}-${digest([kind, selectors, evidence]).slice(0, 12)}`;
    const priorAttempts = attempts.filter(attempt => attempt.hypothesisId === id && attempt.inputFingerprint === inputFingerprint);
    const latest = priorAttempts.at(-1);
    hypotheses.push({ id, kind, confidence, proven: false, selectors, componentIds: idsFor(selectors), evidence,
      possibleCauses, sourceHints: sourceFor(selectors), probes: array(probes).filter(Boolean).slice(0, 4), nextAction,
      priorAttempts, disposition: latest?.outcome === 'rejected' ? 'previously_rejected_same_evidence' : 'needs_verification', ...extra });
  }

  // Report direct failures before offering cosmetic hypotheses.
  for (const item of geometry.filter(item => !validBox(item.actual)).slice(0, 12)) {
    add('missing-anchor', [item.selector], [{ kind: 'geometry-anchor', id: item.id, reason: item.reason || item.error || 'No measurable unique element.' }],
      ['Missing element, wrong selector, hidden state, or an incorrect scene setup.'], [],
      'Confirm reference-to-component mapping and scene state. Restore real content before adjusting CSS.', 'high');
  }
  const factResults = Array.isArray(audit.facts) ? audit.facts : array(audit.facts?.results);
  for (const item of factResults.filter(item => item.pass === false || item.passed === false).slice(0, 12)) {
    const fact = array(blueprint.facts).find(fact => fact.id === item.id);
    const component = mappings.find(component => component.id === fact?.componentId);
    add('content-mismatch', [component?.selector || item.selector], [{ kind: 'fact-check', ...item }],
      ['Content, format, state or data binding differs from the declared independent expectation.'], [],
      'Fix content or data binding against the reference/project rule, then rerun all gates. Pixel improvement cannot excuse this failure.', 'high');
  }

  // Detect approximately uniform displacement among measured elements with a known common ancestor.
  const shifted = anchors.filter(anchor => Math.max(Math.abs(anchor.deltas.x), Math.abs(anchor.deltas.y)) > 2
    && Math.max(Math.abs(anchor.deltas.width), Math.abs(anchor.deltas.height)) <= 2);
  const used = new Set();
  for (const seed of shifted) {
    if (used.has(seed.id)) continue;
    const group = shifted.filter(anchor => !used.has(anchor.id) && Math.abs(anchor.deltas.x - seed.deltas.x) <= 0.75 && Math.abs(anchor.deltas.y - seed.deltas.y) <= 0.75);
    if (group.length < 2) continue;
    const parent = commonAncestor(group, nodes);
    if (!parent || ['html', 'body', ':root'].includes(parent)) continue;
    group.forEach(anchor => { used.add(anchor.id); covered.add(anchor.id); });
    const dx = mean(group.map(anchor => anchor.deltas.x)), dy = mean(group.map(anchor => anchor.deltas.y));
    const parentNode = nodes.get(parent);
    const axis = Math.abs(dy) >= Math.abs(dx) ? 'y' : 'x';
    const property = axis === 'y' ? 'padding-top' : 'padding-left';
    const styleKey = axis === 'y' ? 'paddingTop' : 'paddingLeft';
    const probe = numericProbe(parent, property, parentNode?.style?.[styleKey], -Math.sign(axis === 'y' ? dy : dx), 'shared-offset');
    add('shared-offset', [parent, ...group.map(anchor => anchor.selector)], [{ kind: 'common-ancestor', selector: parent },
      { kind: 'uniform-displacement', meanDeltaCssPx: { x: rounded(dx), y: rounded(dy) }, anchors: group.map(({ id, selector, deltas }) => ({ id, selector, deltas })) }],
    ['Shared ancestor padding or gap.', 'Preceding content height or ancestor positioning.', 'A scene or font change affecting the common layout.'], [probe],
    'Probe the shared layout rule first. Require correlated improvement of all affected anchors, then edit the verified source rule and check unrelated regions.', 'medium');
  }

  // Repeated-row drift needs at least four ordered anchors and stable reference spacing.
  const repetitionGroups = [];
  for (const constraint of array(blueprint.constraints).filter(item => item.type === 'repeat')) {
    const selectors = array(constraint.members).map(id => mappings.find(component => component.id === id)?.selector).filter(Boolean);
    repetitionGroups.push({ key: `blueprint:${constraint.id}`, axis: constraint.axis || 'y', anchors: anchors.filter(anchor => selectors.some(selector => sameNode(selector, anchor.selector))), selector: null });
  }
  const parents = new Map();
  for (const anchor of anchors) {
    const node = nodes.get(anchor.selector);
    if (!node?.parentSelector || node.tag !== 'tr') continue;
    const members = parents.get(node.parentSelector) || [];
    members.push(anchor); parents.set(node.parentSelector, members);
  }
  for (const [parent, members] of parents) repetitionGroups.push({ key: parent, axis: 'y', anchors: members, selector: `${parent} > tr` });
  const driftSignatures = new Set();
  for (const group of repetitionGroups) {
    if (!['x', 'y'].includes(group.axis) || group.anchors.length < 4) continue;
    const sorted = [...group.anchors].sort((a, b) => a.expected[group.axis] - b.expected[group.axis]);
    const intervals = sorted.slice(1).map((item, index) => item.expected[group.axis] - sorted[index].expected[group.axis]);
    if (Math.min(...intervals) <= 0 || Math.max(...intervals) - Math.min(...intervals) > 1) continue;
    const fit = regression(sorted.map((anchor, index) => [index, anchor.deltas[group.axis]]));
    if (!fit || Math.abs(fit.slopeCssPxPerStep) < 0.25 || fit.rSquared < 0.98 || fit.maxResidualCssPx > 0.5
      || Math.abs(sorted.at(-1).deltas[group.axis] - sorted[0].deltas[group.axis]) <= 2) continue;
    const signature = sorted.map(anchor => anchor.id).sort().join('|');
    if (driftSignatures.has(signature)) continue;
    driftSignatures.add(signature);
    sorted.forEach(anchor => covered.add(anchor.id));
    const first = nodes.get(sorted[0].selector);
    const sharedSelector = group.selector;
    const probeSelector = sharedSelector || sorted[0].selector;
    const probeProperty = group.axis === 'y' ? 'line-height' : 'width';
    const currentValue = group.axis === 'y' ? first?.style?.lineHeight : first?.box?.width;
    const probe = numericProbe(probeSelector, probeProperty, currentValue, -Math.sign(fit.slopeCssPxPerStep), 'drift');
    add('repeated-spacing-drift', sorted.map(anchor => anchor.selector), [{ kind: 'linear-drift', axis: group.axis, ...fit,
      referenceStepCssPx: rounded(mean(intervals)), anchors: sorted.map(({ id, selector, expected, actual, deltas }) => ({ id, selector, expected, actual, deltas })) }],
    group.axis === 'y' ? ['Shared row height or line-height.', 'Cell padding or border-collapse/border width.', 'Repeated content wrapping or font metrics.'] : ['Shared width or column gap.', 'Repeated padding or borders.'], [probe],
    sharedSelector ? 'Test a shared row rule, inspect cumulative anchor errors, and preserve table semantics. A local improvement alone does not verify the production fix.'
      : 'Probe one mapped member only as a local diagnostic. Find the shared source rule before applying a repeated-component fix.', 'medium',
    { sharedProbe: Boolean(sharedSelector) });
  }

  // Individual box errors provide measured symptoms. Font hypotheses require actual text-node evidence.
  for (const anchor of anchors.filter(anchor => Math.max(...Object.values(anchor.deltas).map(Math.abs)) > 2 && !covered.has(anchor.id)).slice(0, 16)) {
    const node = nodes.get(anchor.selector);
    const isText = textTags.has(node?.tag) && typeof node.text === 'string' && node.text.trim();
    const widthError = Math.abs(anchor.deltas.width) > 2;
    if (isText && widthError) {
      const platform = array(provenance.components).find(component => component.selector === anchor.selector && array(component.fonts).length)
        || array(provenance.components).find(component => sameNode(anchor.selector, component.selector) && array(component.fonts).length);
      add('text-metrics', [anchor.selector], [{ kind: 'geometry-delta', id: anchor.id, expected: anchor.expected, actual: anchor.actual, deltas: anchor.deltas },
        { kind: 'rendered-text', text: node.text, declaredFontFamily: node.style?.fontFamily, fontSize: node.style?.fontSize, lineHeight: node.style?.lineHeight,
          platformFonts: array(platform?.fonts).map(({ familyName, postScriptName, glyphCount }) => ({ familyName, postScriptName, glyphCount })) }],
      ['Container width or padding.', 'Content/wrapping mismatch.', 'Font family, size, weight or fallback metrics. The reference font is not established by CSS or glyph usage alone.'],
      [numericProbe(anchor.selector, 'font-size', node.style?.fontSize, -Math.sign(anchor.deltas.width), 'font-size')],
      'Verify exact content and available local font candidates before micro-spacing. Compare measured glyph/line widths; mixed platform fonts can be legitimate.', 'low');
    } else {
      const dimension = Math.abs(anchor.deltas.width) >= Math.abs(anchor.deltas.height) ? 'width' : 'height';
      const canSizeProbe = Math.abs(anchor.deltas[dimension]) > 2;
      add('box-mismatch', [anchor.selector], [{ kind: 'geometry-delta', id: anchor.id, expected: anchor.expected, actual: anchor.actual, deltas: anchor.deltas }],
      ['Local sizing/spacing rule.', 'Ancestor layout or content flow.', 'Incorrect reference-to-component mapping.'],
      canSizeProbe ? [numericProbe(anchor.selector, dimension, node?.style?.[dimension] || anchor.actual[dimension], -Math.sign(anchor.deltas[dimension]), 'box')] : [],
      'Inspect the enclosing layout and source rule. Use a bounded probe; do not compensate with absolute offsets or page scaling.', 'low');
    }
  }

  for (const region of [...failedRegions].sort((a, b) => Number(b.critical) - Number(a.critical) || a.matchPercent - b.matchPercent).slice(0, 12)) {
    const mapped = mappings.filter(component => component.region === region.id);
    const selectors = mapped.map(component => component.selector);
    if (hypotheses.some(hypothesis => hypothesis.selectors.some(selector => selectors.some(mappedSelector => sameNode(selector, mappedSelector))))) continue;
    add('regional-residual', selectors, [{ kind: 'fixed-region-pixels', regionId: region.id, matchPercent: region.matchPercent,
      targetPercent: region.targetPercent, diffPixels: region.diffPixels, critical: region.critical }],
    ['Content, typography, color, border, asset or chart rendering mismatch. Pixel counts alone cannot identify the cause.'], [],
    selectors.length ? 'Open the unmodified region diff and compare mapped DOM, content and chart data. Add a specific measured hypothesis before editing.'
      : 'Add a reference-to-component mapping for diagnosis; do not remove or resize the sealed region.', 'low', { regionIds: [region.id] });
  }

  const runs = array(history?.runs).filter(run => history.contractDigest && run.contractDigest === history.contractDigest && finite(run.overallMatchPercent));
  const last = runs.slice(-3);
  const stagnant = last.length === 3 && Math.max(...last.map(run => run.overallMatchPercent)) - last[0].overallMatchPercent <= 0.0001;
  const warnings = [];
  if (!components.some(component => component.selector)) warnings.push('No stable DOM selectors/ancestry were supplied; shared-rule diagnosis is limited.');
  if (!array(provenance.components).length) warnings.push('CSS source candidates and rendered font usage are unavailable; do not infer them from the pixel score.');
  if (provenance.status === 'partial') warnings.push('Browser provenance is partial; inspect each component capability result.');
  if (!compare) warnings.push('No pixel comparison is available. No visual match percentage is inferred.');
  if (stagnant) warnings.push('Three recorded runs under the same explicit contract show no overall improvement. Reassess hypotheses and worst-region/functional results; this is not a proof that remaining errors are unavoidable.');
  return { schemaVersion: 1, diagnosticOnly: true, inputFingerprint,
    status: hypotheses.length ? 'hypotheses_available' : compare?.visualPassed === true && capture.geometry?.pass === true ? 'no_measured_mismatch' : 'insufficient_evidence',
    measuredAnchors: anchors.length, failedRegionCount: failedRegions.length, hypotheses,
    history: { matchingAttemptCount: attempts.filter(attempt => attempt.inputFingerprint === inputFingerprint).length, comparableRunCount: runs.length, stagnant },
    warnings, acceptance: 'Not evaluated. Verify pixels, geometry, content, interactions, business rules, responsiveness and final source review independently.' };
}
