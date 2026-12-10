---
name: pixel-perfect-ui-clone
description: Turn a screenshot, exported design mockup, or screen photo into editable HTML/CSS/JavaScript, or fix an existing web UI to match its reference. Use when asked to build a working page from an image, match a dashboard in an existing app, or diagnose visual drift after a scoped change. Verify local Playwright renders with pixel and region diffs, exact text, units and numbers, component geometry, filters and tooltips across declared states and viewports. Use the host coding agent and a local browser. Ask for missing reference, viewport, or interaction evidence when it affects acceptance.
---

# Pixel-Perfect UI Clone

Turn a UI screenshot or exported mockup into editable frontend code. In an existing app, match the reference with the project's own components. Use the active coding agent for image understanding and implementation. The bundled tools render the page locally and measure what still differs.

Record the reference and expected behavior before editing. Build the interface, capture it in the browser and use the report to choose a small repair. Rerun all affected checks before accepting a change. Carry routine reversible steps through without asking for approval at every iteration.

## Non-negotiable contract

- Reproduce interfaces the user owns or has permission to reproduce. For proprietary interfaces without that permission, implement the requested functionality with a visually distinct design.
- Use the supplied reference as the only visual design source. Preserve wording, values, composition, hierarchy, colors and spacing. Do not add decoration, generic cards, grey explanatory filler, invented metrics or AI Slop.
- Use user instructions and existing project rules as functional truth. Static images cannot prove hidden interactions, breakpoints or calculations. Preserve known behavior; mark consequential uncertainty. New demos may implement visible controls with coherent, explicitly documented demo behavior outside the product UI.
- Implement real selectable text, semantic tables, controls and data-driven SVG/Canvas charts. Never substitute page/module screenshots, rasterized text, traced text glyphs or decorative pixels for UI. Genuine photos/logos remain allowed with provenance.
- Keep raw inputs immutable and local. Do not upload references, crops, code, business data or project memory. Do not add hosted OCR, image-generation calls, external model APIs, remote fonts or CDNs. Inspect project servers and check modules before executing: browser interception is not a sandbox for Node or server networking.
- Retain fixed gates: unmasked overall ≥98%; every critical region ≥99%; other declared regions ≥98%; geometry ≤2 CSS px. No masks, blur, candidate alignment/resizing, reference substitution, dropped regions or lowered sensitivity to pass. Probe images are diagnostic and never final evidence.
- Pixels, exact content, executable layout rules, interactions, business results, responsive behavior, real implementation and final visual review are independent requirements. A high pixel average cannot excuse a wrong decimal, broken filter or hidden content.

## 1. Establish project, runtime and evidence

Resolve `SKILL_DIR` to this skill's actual directory and `PPH="$SKILL_DIR/scripts/pph.mjs"`. Read project instructions, existing components, data flows and tests. Reuse the framework and chart library; default an empty project to semantic HTML/CSS/JS and SVG. Keep task evidence under the project's `.pph/<session>/`, separate from global skill files and remote commits unless authorized.

Run `node "$PPH" doctor --launch`. Use `setup` only when dependencies/runtime are missing; reuse installed matching packages first. Follow [runtime-and-privacy.md](references/runtime-and-privacy.md). A failed real browser launch is a blocker to browser acceptance, not permission to fabricate captures. Complete useful implementation and non-browser verification, report the blocker and retain runnable tests.

Once a config exists, use `memory --config CONFIG` to inspect prior accepted project evidence. Treat it as candidate knowledge; current references and project rules override old styles or source versions. Never move private memory into the global skill.

Identify image type, physical dimensions, CSS viewport, DPR, crop, scroll, locale, theme and visible state. Use the requested PC/iPad/mobile target. Record reasonable assumptions; clarify only material ambiguity. Chromium iPad emulation does not establish Safari equivalence.

## 2. Normalize and recover the blueprint

Read [measurement-and-calibration.md](references/measurement-and-calibration.md). Preserve the original; create a normalized PNG with auditable calibration. For photos, measure screen corners and target dimensions. Never select transforms by fitting the candidate. Compression, glare, moiré and missing fonts remain disclosed limitations, not relaxed scoring.

```bash
node "$PPH" prepare --input /path/reference.jpg --output /project/.pph/main/reference.png --width 1440 --height 900 --dpr 1
node "$PPH" measure --input /project/.pph/main/reference.png --out /project/.pph/main/measurements --grid 50
node "$PPH" fonts
```

Preprocessing sizes are physical pixels; viewport/DOM sizes are CSS pixels. A mismatch fails unless an independently justified explicit transform was requested. Inspect the actual image and enlarged crops with the Agent image viewer.

For native screenshots, chat previews and screen photographs with dense tables or chart ticks, use [screen-chat-photo.md](references/screen-chat-photo.md). Run `read-panel` on known regions to measure repeated horizontal rules and compare local OCR readings. For a calibrated chat thumbnail, compare the previous render and each proposed repair with `compare-thumbnail`; keep the better version and recheck critical regions before replacing source. For camera multi-picture JPEGs explicitly choose the primary frame when appropriate.

For blurred, compressed or downsampled references, use [blurred-regions.md](references/blurred-regions.md) and `inspect-region` **before** transcribing small labels or freezing geometry. Measure isolated straight boundaries at subpixel precision. Compare plausible text renderings at the original observed resolution. Keep competing readings unresolved until evidence separates them, especially decimals, minus signs, units and Chinese glyphs.

Build `blueprint.json` using [blueprint.md](references/blueprint.md) and `assets/blueprint.example.json`. This is executable, required in new version-2 contracts, and sealed before comparison:

- Map reference regions to real components/selectors with source evidence and optional source hints. Critical geometry selectors must map to components.
- Record exact visible text, numbers, units, ordered headers/rows and values as independent facts. Do not infer a financial number or copy a candidate's output into its expectation.
- Record alignment, gap, equal size, repeated pitch, containment and non-overlap. Check cumulative row/column drift. Infer reusable rules only when reference evidence supports them; do not impose a preferred spacing grid or redesign.
- Associate meaningful named business checks with controls, tables and chart components. Every critical region needs content/behavior coverage. A declaration is not an executed check.
- Distinguish reference/project/user evidence from inference. Unclear text and approximate chart readings remain uncertain; do not present recovered pixels as authoritative financial data.

Select regions and geometry anchors before rendering a candidate: important labels/numbers, chart axes/series, table headers and representative rows. A full-page critical region alone is insufficient.

For Chinese text, diagnose font availability before micro-adjusting spacing. Compare local font candidates using representative Chinese, Latin, numerals and punctuation. `provenance.json` reports actual rendered fonts when Chromium supports the method; declared `font-family` alone is insufficient. Treat font identification as uncertain. Use [financial-dashboards.md](references/financial-dashboards.md) for domain requirements.

## 3. Define all reference scenes and seal expectations

Read [configuration.md](references/configuration.md). Initialize a deliberately incomplete v2 session:

```bash
node "$PPH" init --dir /project/.pph/main --reference /path/reference.png --file /project/index.html --width 1440 --height 900 --dpr 1
```

Fill regions, geometry, `blueprintFile`, interaction scenarios and business checks. Connect each additional reference to a `scenes` entry with viewport, state setup, own reference/calibration, blueprint and geometry as necessary. Reuse the same application components. Separate images of different versions from images of the same product's states.

Use `state.steps` / `state.assertions`, local storage or existing local fixture routes to establish filter, selection, expanded, tooltip or data states. Every capture, interaction and business check gets an independent context with that state reapplied. Use a fixed clock when needed. Declare intermediate widths and data stress cases without a reference as structure/behavior checks with a reason; never give them invented pixel scores.

Business modules use `await check(id, async () => { assert... })` for blueprint-declared checks. Static local helper imports and explicitly listed `checksDependencies` are sealed. Declare local files read as expected data; do not use runtime module loaders, remote imports or candidate-derived expectations. Review arbitrary file reads and existing servers: this is an integrity contract, not a JavaScript security sandbox.

A truly static page may mark interactions/business `not_applicable` with a specific reason. Visible but unimplemented controls cannot be exempted. Keep null, zero, signs, units, dates, axis mappings and filtering correct. Use independent expected results for business assertions.

Run `seal --config CONFIG` before the first comparison. It freezes originals, normalization, all scene references, blueprints, checks, static check dependencies, declared data inputs, parameters and v2 tool code. Never edit/delete the lock to pass. A genuine user change or corrected calibration requires a new named session with its reason and prior evidence retained. Legacy v1 locks remain readable but do not certify v2 coverage.

## 4. Implement and diagnose with measured evidence

Build macro layout and shared rules first, then typography, chart internals and details. Use Grid/Flex/content flow; absolute positioning is appropriate for true overlays or chart coordinates. Preserve existing data logic. Use authorized local fixtures for a specific reference state instead of changing production data.

Run `node "$PPH" run --config CONFIG`. The run evaluates the main view and every scene, producing full PNG differences, regional scores, DOM geometry, actual font/style provenance, content/constraint audits, named checks, diagnosis and local interactive `report.html`. Automatic success still requires final Agent review.

Read `summary.json`, `diagnosis.json`, `capture.json`, `measurements.json`, `provenance.json` and the images. Open the actual diff/overlay. Use [diagnosis.md](references/diagnosis.md):

1. Fix mistaken capture conditions, missing assets or fonts first. Correct sealed assumptions through a justified new session.
2. Inspect common-ancestor offsets and repeated-row drift before changing individual children.
3. Resolve exact text/data/state failures before cosmetic adjustments.
4. Propose a few specific causes and test a bounded property change. Diagnostic confidence is not proof of the original design or winning CSS declaration.

```bash
node "$PPH" probe --config CONFIG --run BEFORE_RUN --plan probe-plan.json
```

A probe changes only the live candidate, records fixed-reference differences, then restores inline styles and verifies the original screenshot hash. It writes no production source and cannot issue acceptance. Reject a trial that harms previously passing facts, layout, regions or restoration. Compare local font candidates through the same mechanism. Source maps/CDP rules are candidates to verify in source, not guaranteed original component recovery.

## 5. Apply minimal source repairs and prevent regressions

Patch the confirmed upstream rule in the actual source. Remove temporary trial styles. Do not accumulate compensating offsets across children. Rerun every sealed scene and record the observed outcome:

```bash
node "$PPH" run --config CONFIG
node "$PPH" record-repair --config CONFIG --before BEFORE_RUN --after AFTER_RUN --plan repair-plan.json
```

Read the decision and all remaining failures. `revert` means restore only this repair's edits, preserving unrelated work. `provisional_improvement` still has open gates. `keep` is not final acceptance. History is tied to the same contract and measured evidence; do not repeat a failed guess without new evidence. After three non-improving runs change the diagnosis. After roughly eight substantive attempts reassess; continue while a concrete fix remains. Report unresolved causes and the best functional version if blocked, without asserting mathematical impossibility.

For a user-requested narrow edit, use `changeScope` from [changes-and-memory.md](references/changes-and-memory.md): explicit files, allowed components and measured expected flow impacts. Retain the prior run's protected mappings. Keep the full previous-image difference visible; changed areas still need authorized new expectations/reference. Never convert authorization into a mask or a false old-reference pass.

Exercise locally defined long text, larger amounts, zero/null, negative values, filtering and row-count changes relevant to the project. Verify the existing rules across KPI/table/chart/tooltip. Mutate a few critical facts or behaviors in a disposable test copy to prove their assertions detect the errors, then discard that copy. Do not mutate production data.

## 6. Review, accept and remember

Inspect all supplied-reference scenes, the worst critical regions, requested sizes, visible controls, data units/calculations, reset/hidden states and real source implementation. Reconcile uncovered-control warnings with interaction coverage. Pixel success never replaces product/art or source review; large images/Canvas need inspection for legitimate assets/data-driven charts.

Write `assets/review.example.json` with concrete visual/implementation/business/responsive findings and the exact `evidenceDigest`. Use `finalize` only when every automated gate passed and unresolved is empty:

```bash
node "$PPH" finalize --config CONFIG --run FINAL_RUN --review review.json
node "$PPH" remember --config CONFIG --run FINAL_RUN --note 'A concrete measured rule or repair lesson supported by this accepted run.'
```

Verified memory is project-local and requires accepted unchanged sources. Never record failed runs as verified patterns. Keep verification prose out of product UI.

Deliver editable source/preview, viewport/DPR and state matrix, overall and worst critical scores, maximum geometry error, exact content/business/interaction results, and unresolved limits. Report browser blockers with no fabricated percentages. Do not claim a 100x improvement without a controlled held-out benchmark using the same model and budget.

## Resources and validation

- `pph.mjs`: doctor, setup, init, prepare, measure, fonts, seal, verify, run, probe, record-repair, finalize, memory, remember.
- `blueprint.mjs`, `check-dependencies.mjs`: executable constraints, exact facts, real coverage and frozen local check inputs.
- `capture.mjs`, `compare.mjs`, `diagnose.mjs`, `report.mjs`: stateful local rendering, immutable pixel policy, evidence-based hypotheses and local report.
- `changes.mjs`: repair regression decisions and scoped-change auditing.
- `self-test`: baseline image tools and synthetic browser checks. `test-upgrade`: v2 mutation/contract tests plus actual-browser scene/probe tests when available. Browser blockage stays `blocked`.
- [runtime-and-privacy.md](references/runtime-and-privacy.md), [measurement-and-calibration.md](references/measurement-and-calibration.md), [blueprint.md](references/blueprint.md), [configuration.md](references/configuration.md), [diagnosis.md](references/diagnosis.md), [financial-dashboards.md](references/financial-dashboards.md), [changes-and-memory.md](references/changes-and-memory.md), [provenance.md](references/provenance.md).
