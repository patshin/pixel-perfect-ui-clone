/** Executable, reference-grounded UI constraints. No models, network or arbitrary evaluation. */
const MAX_TOLERANCE = 2;
const SOURCES = new Set(['reference', 'project', 'user', 'inferred']);
const KINDS = new Set(['container', 'text', 'control', 'table', 'chart', 'image', 'collection', 'component']);
const FACTS = new Set(['text', 'texts', 'attribute', 'value', 'count']);
const CONSTRAINTS = new Set(['align', 'gap', 'equal-size', 'repeat', 'contain', 'no-overlap']);
const state = pass => pass === null ? 'not_run' : pass ? 'passed' : 'failed';
const fail = message => { throw new Error(`Blueprint: ${message}`); };
const object = (v, label) => { if (!v || typeof v !== 'object' || Array.isArray(v)) fail(`${label} must be an object`); };
const text = (v, label, empty = false) => { if (typeof v !== 'string' || (!empty && !v.trim()) || v.includes('\0')) fail(`${label} must be ${empty ? 'a' : 'a nonempty'} string without NUL`); };
const allowed = (v, keys, label) => { const unknown = Object.keys(v).filter(k => !keys.includes(k)); if (unknown.length) fail(`${label} has unsupported fields: ${unknown.join(', ')}`); };
const array = (v, label) => { if (!Array.isArray(v)) fail(`${label} must be an array`); };
const selector = (v, label) => { text(v, label); if (/^(text|role|xpath|id|data-testid)=/.test(v) || v.includes('>>') || /:has-text\(|:text(?:-is|-matches)?\(/.test(v)) fail(`${label} must be a standard CSS selector`); };
function id(v, ids, label) { text(v, label); if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,79}$/.test(v) || ids.has(v)) fail(`${label} must be unique and use safe letters, digits, hyphens or underscores`); ids.add(v); }
function provenance(v, label) {
  object(v, label); if (!SOURCES.has(v.source)) fail(`${label}.source must be reference, project, user or inferred`);
  text(v.note, `${label}.note`); if (v.note.trim().length < 8) fail(`${label}.note must explain the evidence in at least 8 characters`);
  for (const [key, value] of Object.entries(v)) if (key !== 'source' && key !== 'note') {
    if (typeof value !== 'string' && typeof value !== 'number' && typeof value !== 'boolean') fail(`${label}.${key} must be scalar evidence metadata`);
    if (typeof value === 'string') text(value, `${label}.${key}`, true);
    if (typeof value === 'number' && !Number.isFinite(value)) fail(`${label}.${key} must be finite`);
  }
}

/** Validate declarations without changing them. Pass regions at seal time to check coverage. */
export function validateBlueprint(blueprint, { regions = [], geometry = [] } = {}) {
  object(blueprint, 'document');
  allowed(blueprint, ['schemaVersion', 'components', 'constraints', 'facts', 'businessChecks', 'notes'], 'document');
  if (blueprint.schemaVersion !== 1) fail('schemaVersion must be 1');
  for (const key of ['components', 'constraints', 'facts', 'businessChecks']) array(blueprint[key], key);
  if (!blueprint.components.length || blueprint.components.length > 2000) fail('components must contain 1–2000 entries');
  if (blueprint.facts.length + blueprint.constraints.length + blueprint.businessChecks.length > 10000) fail('too many assertions (maximum 10000)');
  if (blueprint.notes !== undefined) text(blueprint.notes, 'notes', true);
  const ids = new Set(), selectors = new Set(), components = new Map(), regionIds = new Set(regions.map(r => r.id));
  for (const [i, c] of blueprint.components.entries()) {
    const label = `components[${i}]`; object(c, label);
    allowed(c, ['id', 'selector', 'region', 'kind', 'provenance', 'parentId', 'critical', 'sourceHint'], label);
    id(c.id, ids, `${label}.id`); selector(c.selector, `${label}.selector`);
    if (selectors.has(c.selector)) fail(`${label}.selector duplicates another component; reuse its id`); selectors.add(c.selector);
    if (!KINDS.has(c.kind)) fail(`${label}.kind is unsupported`);
    text(c.region, `${label}.region`); if (regions.length && !regionIds.has(c.region)) fail(`${label}.region does not name a declared visual region`);
    provenance(c.provenance, `${label}.provenance`);
    if (c.parentId !== undefined) text(c.parentId, `${label}.parentId`);
    if (c.sourceHint !== undefined) text(c.sourceHint, `${label}.sourceHint`);
    if (c.critical !== undefined && typeof c.critical !== 'boolean') fail(`${label}.critical must be boolean`);
    components.set(c.id, c);
  }
  for (const c of blueprint.components) {
    const visited = new Set([c.id]); let parent = c.parentId;
    while (parent !== undefined) {
      if (!components.has(parent) || visited.has(parent)) fail(`component ${c.id} has an unknown or cyclic parentId`);
      visited.add(parent); parent = components.get(parent).parentId;
    }
  }
  for (const [i, f] of blueprint.facts.entries()) {
    const label = `facts[${i}]`; object(f, label);
    allowed(f, ['id', 'componentId', 'kind', 'expected', 'attribute', 'critical', 'provenance'], label);
    id(f.id, ids, `${label}.id`); if (!components.has(f.componentId)) fail(`${label}.componentId is unknown`);
    if (!FACTS.has(f.kind)) fail(`${label}.kind is unsupported`);
    if (f.critical !== undefined && typeof f.critical !== 'boolean') fail(`${label}.critical must be boolean`);
    provenance(f.provenance, `${label}.provenance`);
    if (f.critical !== false && f.provenance.source === 'inferred') fail(`${label}: critical factual expectations cannot be inferred`);
    const collection = components.get(f.componentId).kind === 'collection';
    if (collection && !['texts', 'count'].includes(f.kind)) fail(`${label}: a collection supports ordered texts or count facts`);
    if (f.kind === 'texts') { array(f.expected, `${label}.expected`); for (const v of f.expected) text(v, `${label}.expected entry`, true); }
    else if (f.kind === 'count') { if (!Number.isSafeInteger(f.expected) || f.expected < 0) fail(`${label}.expected must be a nonnegative integer`); }
    else if (f.kind === 'attribute') { text(f.attribute, `${label}.attribute`); if (!/^[A-Za-z_][A-Za-z0-9_.:-]*$/.test(f.attribute)) fail(`${label}.attribute is invalid`); if (f.expected !== null) text(f.expected, `${label}.expected`, true); }
    else text(f.expected, `${label}.expected`, true);
    if (f.kind !== 'attribute' && f.attribute !== undefined) fail(`${label}.attribute is only valid for attribute facts`);
  }
  for (const [i, c] of blueprint.constraints.entries()) {
    const label = `constraints[${i}]`; object(c, label);
    allowed(c, ['id', 'type', 'members', 'axis', 'edge', 'expected', 'tolerance', 'provenance'], label);
    id(c.id, ids, `${label}.id`); if (!CONSTRAINTS.has(c.type)) fail(`${label}.type is unsupported`);
    array(c.members, `${label}.members`);
    if (c.members.length < 2 || new Set(c.members).size !== c.members.length) fail(`${label}.members needs at least two distinct components`);
    for (const member of c.members) if (!components.has(member) || components.get(member).kind === 'collection') fail(`${label}.members must name individually mapped components`);
    if (['align', 'gap', 'equal-size', 'repeat'].includes(c.type) && !['x', 'y'].includes(c.axis)) fail(`${label}.axis must be x or y`);
    if (['contain', 'no-overlap'].includes(c.type) && c.axis !== undefined) fail(`${label}: contain/no-overlap check both axes; omit axis`);
    if (c.edge !== undefined && (c.type !== 'align' || !['start', 'center', 'end'].includes(c.edge))) fail(`${label}.edge is only valid for align and must be start, center or end`);
    if (['gap', 'repeat'].includes(c.type)) { if (!Number.isFinite(c.expected) || (c.type === 'repeat' && c.expected <= 0)) fail(`${label}.expected must be a finite CSS-pixel ${c.type === 'repeat' ? 'positive pitch' : 'signed gap'}`); }
    else if (c.expected !== undefined) fail(`${label}.expected only applies to gap/repeat`);
    if (c.tolerance !== undefined && (!Number.isFinite(c.tolerance) || c.tolerance < 0 || c.tolerance > MAX_TOLERANCE)) fail(`${label}.tolerance cannot exceed 2 CSS pixels`);
    provenance(c.provenance, `${label}.provenance`);
  }
  for (const [i, b] of blueprint.businessChecks.entries()) {
    const label = `businessChecks[${i}]`; object(b, label);
    allowed(b, ['id', 'componentIds', 'description', 'provenance'], label);
    id(b.id, ids, `${label}.id`); array(b.componentIds, `${label}.componentIds`);
    if (!b.componentIds.length || new Set(b.componentIds).size !== b.componentIds.length || b.componentIds.some(x => !components.has(x))) fail(`${label}.componentIds must name distinct known components`);
    text(b.description, `${label}.description`); provenance(b.provenance, `${label}.provenance`);
    if (b.provenance.source === 'inferred') fail(`${label}: required business expectations need reference, project or user evidence`);
  }
  const coverage = blueprintCoverage(blueprint, { regions });
  if (!coverage.declarationPass) fail(`uncovered critical regions: ${coverage.criticalRegions.filter(r => !r.declaredCovered).map(r => r.id).join(', ')}`);
  if (geometry.length) for (const g of geometry.filter(g => g.critical === true)) {
    if (!blueprint.components.some(c => c.selector === g.selector)) fail(`critical geometry anchor ${g.id} must map to a blueprint component using the same selector`);
  }
  return blueprint;
}

/** Declarative coverage is distinct from successful execution of named business checks. */
export function blueprintCoverage(blueprint, { regions = [], businessCheckIds } = {}) {
  array(regions, 'coverage regions');
  if (businessCheckIds !== undefined) {
    array(businessCheckIds, 'successful businessCheckIds');
    if (businessCheckIds.some(x => typeof x !== 'string') || new Set(businessCheckIds).size !== businessCheckIds.length) fail('successful businessCheckIds must contain distinct string IDs');
  }
  const executed = new Set(businessCheckIds || []), business = blueprint.businessChecks || [];
  const executionKnown = businessCheckIds !== undefined;
  const criticalRegions = regions.filter(r => r.critical === true).map(r => {
    const componentIds = (blueprint.components || []).filter(c => c.region === r.id).map(c => c.id);
    const factIds = (blueprint.facts || []).filter(f => componentIds.includes(f.componentId) && f.provenance?.source !== 'inferred').map(f => f.id);
    const checkIds = business.filter(b => b.componentIds.some(c => componentIds.includes(c))).map(b => b.id);
    const executedIds = checkIds.filter(x => executed.has(x));
    return { id: r.id, componentIds, factIds, businessCheckIds: checkIds, executedBusinessCheckIds: executedIds,
      declaredCovered: componentIds.length > 0 && (factIds.length > 0 || checkIds.length > 0),
      executedCovered: componentIds.length > 0 && (factIds.length > 0 || executedIds.length > 0) };
  });
  const declarationPass = criticalRegions.every(r => r.declaredCovered);
  const requiredIds = business.map(x => x.id), missingIds = requiredIds.filter(x => !executed.has(x));
  const businessPass = executionKnown ? missingIds.length === 0 : requiredIds.length ? null : true;
  const pass = declarationPass && (executionKnown ? criticalRegions.every(r => r.executedCovered) && businessPass : true);
  return { status: state(pass), pass, declarationPass, criticalRegions,
    businessExecution: { status: state(businessPass), pass: businessPass, requiredIds, executedIds: [...executed].filter(id => requiredIds.includes(id)), missingIds },
    scope: 'Coverage measures only the declared required components, exact facts and named checks. It does not prove unlisted content or hidden business behavior.' };
}

const equal = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const finiteBox = box => box && ['x', 'y', 'width', 'height'].every(k => Number.isFinite(box[k])) && box.width > 0 && box.height > 0;

/** Pure audit core for replayable measurements and adversarial tests. */
export function evaluateBlueprintMeasurements(blueprint, snapshot, options = {}) {
  validateBlueprint(blueprint, { regions: options.regions || [] });
  const raw = new Map((snapshot.components || []).map(c => [c.id, c]));
  const components = blueprint.components.map(c => {
    const m = raw.get(c.id), nodes = m?.nodes || [];
    const expectedUnique = c.kind !== 'collection';
    const validCount = m && m.count === nodes.length && (!expectedUnique || nodes.length === 1);
    const pass = !!validCount && !m.error && !m.truncated && nodes.every(n => n.visible === true && finiteBox(n.box));
    return { ...c, count: m?.count ?? 0, nodes, pass, status: state(pass), ...(m?.error ? { error: m.error } : {}),
      ...(!pass && !m?.error ? { error: !validCount ? 'Selector cardinality does not match the required component.' : 'A mapped component is hidden, empty, invalid or truncated.' } : {}) };
  });
  const mapped = new Map(components.map(c => [c.id, c]));
  const facts = blueprint.facts.map(f => {
    const c = mapped.get(f.componentId), nodes = c.nodes; let actual;
    if (f.kind === 'count') actual = nodes.length;
    if (f.kind === 'texts') actual = nodes.map(n => n.text);
    if (f.kind === 'text') actual = nodes[0]?.text;
    if (f.kind === 'attribute') actual = nodes[0]?.attributes?.[f.attribute] ?? null;
    if (f.kind === 'value') actual = nodes[0]?.value;
    const truncated = ['text', 'texts'].includes(f.kind) && nodes.some(n => n.textTruncated);
    const pass = c.pass && !truncated && equal(actual, f.expected);
    return { ...f, actual: actual === undefined ? null : actual, pass, status: state(pass), ...(truncated ? { error: 'Text was truncated during measurement.' } : {}) };
  });
  const constraints = blueprint.constraints.map(c => {
    const members = c.members.map(id => mapped.get(id)), tolerance = c.tolerance ?? MAX_TOLERANCE;
    if (members.some(m => !m.pass || m.nodes.length !== 1)) return { ...c, tolerance, pass: false, status: 'failed', error: 'Constraint members must be uniquely mapped and visible.' };
    const boxes = members.map(m => m.nodes[0].box), start = b => b[c.axis], size = b => b[c.axis === 'x' ? 'width' : 'height'];
    let actual, errors;
    if (c.type === 'align') {
      actual = boxes.map(b => start(b) + (c.edge === 'center' ? size(b) / 2 : c.edge === 'end' ? size(b) : 0));
      errors = [Math.max(...actual) - Math.min(...actual)];
    } else if (c.type === 'equal-size') {
      actual = boxes.map(size); errors = [Math.max(...actual) - Math.min(...actual)];
    } else if (c.type === 'gap') {
      actual = boxes.slice(1).map((b, i) => start(b) - start(boxes[i]) - size(boxes[i]));
      errors = actual.map(gap => Math.abs(gap - c.expected));
    } else if (c.type === 'repeat') {
      actual = boxes.map(b => start(b) - start(boxes[0])); errors = actual.map((offset, i) => Math.abs(offset - i * c.expected));
    } else if (c.type === 'contain') {
      const outer = boxes[0];
      actual = boxes.slice(1).map(b => ({ left: Math.max(0, outer.x - b.x), top: Math.max(0, outer.y - b.y), right: Math.max(0, b.x + b.width - outer.x - outer.width), bottom: Math.max(0, b.y + b.height - outer.y - outer.height) }));
      errors = actual.flatMap(v => Object.values(v));
    } else {
      actual = []; errors = [];
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i], b = boxes[j];
        const x = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
        const y = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
        const penetrationCssPx = x > 0 && y > 0 ? Math.min(x, y) : 0;
        actual.push({ members: [c.members[i], c.members[j]], overlapWidth: x, overlapHeight: y, penetrationCssPx }); errors.push(penetrationCssPx);
      }
    }
    const maxErrorCssPx = Math.max(0, ...errors), pass = maxErrorCssPx <= tolerance;
    return { ...c, tolerance, actual, maxErrorCssPx, pass, status: state(pass) };
  });
  const coverage = blueprintCoverage(blueprint, options);
  const controls = (snapshot.controls || []).map(c => {
    const checkIds = blueprint.businessChecks.filter(b => b.componentIds.some(id => (c.componentIds || []).includes(id))).map(b => b.id);
    return { ...c, declaredBusinessCheckIds: checkIds, businessExecutionKnown: options.businessCheckIds !== undefined,
      executedBusinessCheckIds: checkIds.filter(id => (options.businessCheckIds || []).includes(id)) };
  });
  const uncoveredControls = controls.filter(c => !c.componentIds?.length || !c.declaredBusinessCheckIds.length);
  const checksPass = components.every(c => c.pass) && facts.every(f => f.pass) && constraints.every(c => c.pass) && !snapshot.truncated;
  const pass = checksPass && coverage.pass;
  return { schemaVersion: 1, status: state(pass), pass, checksPass, coordinateSpace: snapshot.coordinateSpace || 'viewport-css-pixels', components, facts, constraints, coverage, controls, uncoveredControls,
    controlsNote: 'Only exact component matches and declared named business checks are linked here. Unlinked controls require review against separate interaction scenarios; absence here is not proof that they are untested.',
    ...(snapshot.truncated ? { error: 'DOM measurement limits were exceeded; partial evidence cannot pass.' } : {}) };
}

/** Read actual DOM once, before interactions mutate it; evaluate exact facts and layout relations. */
export async function evaluateBlueprint(page, blueprint, options = {}) {
  validateBlueprint(blueprint, { regions: options.regions || [] });
  const snapshot = await page.evaluate(({ blueprint, fullPage }) => {
    const maxNodes = 10000, maxText = 50000; let nodeCount = 0, truncated = false;
    const selectorFor = el => {
      if (el.id && document.querySelectorAll('#' + CSS.escape(el.id)).length === 1) return '#' + CSS.escape(el.id);
      const segments = []; let at = el;
      while (at && at.nodeType === 1) {
        const tag = at.localName, siblings = at.parentElement ? Array.from(at.parentElement.children).filter(n => n.localName === tag) : [at];
        segments.unshift(tag + (siblings.length > 1 ? `:nth-of-type(${siblings.indexOf(at) + 1})` : '')); at = at.parentElement;
      }
      return segments.join(' > ');
    };
    const visible = el => {
      const b = el.getBoundingClientRect(), s = getComputedStyle(el);
      if (b.width <= 0 || b.height <= 0 || s.display === 'none' || s.visibility === 'hidden' || s.visibility === 'collapse') return false;
      if (typeof el.checkVisibility === 'function') return el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
      for (let at = el; at; at = at.parentElement) if (Number(getComputedStyle(at).opacity) === 0) return false;
      return true;
    };
    const matches = new Map();
    const components = blueprint.components.map(c => {
      try {
        const all = Array.from(document.querySelectorAll(c.selector)); matches.set(c.id, all);
        const room = Math.max(0, maxNodes - nodeCount), selected = all.slice(0, room); nodeCount += selected.length;
        if (all.length > selected.length) truncated = true;
        const attrs = blueprint.facts.filter(f => f.componentId === c.id && f.kind === 'attribute').map(f => f.attribute);
        const nodes = selected.map(el => {
          const r = el.getBoundingClientRect(), value = (el.innerText ?? el.textContent ?? '').trim();
          return { selector: selectorFor(el), tag: el.localName, visible: visible(el), box: { x: r.x + (fullPage ? scrollX : 0), y: r.y + (fullPage ? scrollY : 0), width: r.width, height: r.height },
            text: value.slice(0, maxText), textTruncated: value.length > maxText, value: 'value' in el ? String(el.value) : null,
            attributes: Object.fromEntries(attrs.map(name => [name, el.getAttribute(name)])) };
        });
        return { id: c.id, selector: c.selector, count: all.length, nodes, truncated: all.length > selected.length };
      } catch (error) { return { id: c.id, selector: c.selector, count: 0, nodes: [], error: String(error.message) }; }
    });
    const allControls = Array.from(document.querySelectorAll('button,input:not([type=hidden]),select,textarea,a[href],[role=button],[role=checkbox],[role=radio],[role=switch],[role=tab],[role=combobox]')).filter(visible);
    if (allControls.length > 2000) truncated = true;
    const controls = allControls.slice(0, 2000).map(el => ({ selector: selectorFor(el), tag: el.localName, role: el.getAttribute('role'), name: (el.getAttribute('aria-label') || el.innerText || el.getAttribute('name') || '').trim().slice(0, 200),
      componentIds: blueprint.components.filter(c => c.kind !== 'collection' && matches.get(c.id)?.length === 1 && matches.get(c.id)[0] === el).map(c => c.id) }));
    return { coordinateSpace: fullPage ? 'document-css-pixels' : 'viewport-css-pixels', components, controls, truncated };
  }, { blueprint, fullPage: !!options.fullPage });
  return evaluateBlueprintMeasurements(blueprint, snapshot, options);
}
