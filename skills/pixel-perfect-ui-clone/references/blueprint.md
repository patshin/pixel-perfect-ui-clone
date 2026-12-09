# Executable reference blueprint

Use `assets/blueprint.example.json` as a structure example, not a source of expected values. Put the real blueprint in the project's local session and set `blueprintFile` in the configuration. Seal it with the references before evaluating a candidate. Do not copy project content into the installed skill.

## Evidence and mapping

Use `schemaVersion: 1` with `components`, `constraints`, `facts` and `businessChecks` arrays. Map each required reference component to a standard CSS selector. Use stable IDs or project selectors; a non-collection selector must match exactly one visible element. `kind` is `container`, `text`, `control`, `table`, `chart`, `image`, `component` or `collection`. Collections support exact ordered `texts` and `count` facts and cannot be relation members. Optional `parentId` records the inferred/observed component hierarchy; use a `contain` constraint to verify containment. Optional `sourceHint` is a source path/selector clue, not a verified source mapping.

Every component and check needs `provenance: {source, note}`. Sources are `reference`, `project`, `user` and `inferred`; include a concrete note (at least eight characters). Additional scalar provenance fields may identify the reference, region or source location. Inferred **critical content** and inferred required business calculations are rejected. Inferred layout relations must remain visibly identified as assumptions. The raw reference remains the visual source of truth.

Every critical region needs mapped components plus at least one exact fact or declared named business check. Every critical geometry anchor must use the same selector as a mapped component. This proves coverage of the **declared contract**, not all possible data or hidden behavior. Inspect the report's uncovered controls and account for them in the interaction scenarios or named checks; do not label every visible control as covered merely because its surrounding container is mapped.

## Exact facts

Each fact contains `id`, `componentId`, `kind`, `expected`, `provenance` and optional `critical` (default true).

| Kind | Expected value | Meaning |
|---|---|---|
| `text` | String | Exact trimmed rendered text, preserving internal whitespace, punctuation, units and decimals |
| `texts` | Array of strings | Exact rendered texts in DOM order, with matching length |
| `value` | String | Exact form control value |
| `attribute` | String or null, plus `attribute` name | Exact attribute value; null means absent |
| `count` | Nonnegative integer | Exact number of selected visible matching nodes |

Values remain strings when formatting is significant: `1.44%` and `14.4%` must differ. Do not parse away signs, decimal places or units merely to pass. A collection with expected count zero may be empty; a singleton component cannot disappear. Hidden or measurement-truncated components fail. For table row data use ordered text facts and additional named independent calculations where appropriate. Chart axis/legend facts verify visible labels; named checks must verify data binding, axis assignment and tooltip values.

## Layout relations

Each relation contains `id`, `type`, ordered `members`, `provenance` and optional `tolerance` in CSS pixels. Tolerance defaults to 2 and cannot exceed 2. Members must identify distinct non-collection components.

| Type | Additional fields | Check |
|---|---|---|
| `align` | `axis: x/y`, `edge: start/center/end` (default start) | Maximum pairwise spread of the chosen edges is within tolerance |
| `equal-size` | `axis: x/y` | Width/height spread is within tolerance |
| `gap` | `axis: x/y`, `expected` | Each signed next-start minus previous-end gap matches the expected CSS pixels |
| `repeat` | `axis: x/y`, positive `expected` | Every member's start position is within tolerance of `first + index × pitch`; cumulative row drift cannot pass through averaging |
| `contain` | First member is outer; remaining members inner | All four inner boundaries remain within the outer box, with the declared tolerance |
| `no-overlap` | No axis | Every pair's penetration in at least one axis is no greater than tolerance; use tolerance 0 for strictly no overlap |

`gap` is signed so evidence-supported overlaps are explicit. `repeat` is start-to-start pitch, not empty space between rows. Explicit positional geometry anchors remain responsible for absolute placement; relations alone cannot detect an entire group moving together. Full-page measurements use document CSS coordinates; viewport captures use viewport CSS coordinates. Relative relations use the same coordinate space for every member.

## Named business checks and execution coverage

Declare checks as `{id, componentIds, description, provenance}`. Each ID is unique across all blueprint entities and every declared business check is required. Existing project/user rules determine calculation expectations; a static image does not establish hidden filtering behavior. Use independent expected values or calculations rather than calling the same implementation function for both actual and expected.

The local business module receives `{page, assert, check}`. Run each declared check through the named callback:

```javascript
export default async function ({page, assert, check}) {
  await check('amount-and-ratio', async () => {
    assert.equal(await page.locator('#risk-rate').innerText(), '1.44%');
  });
}
```

The callback must execute assertions and succeed before its ID counts as executed. Merely declaring a check cannot satisfy runtime coverage. Declarations are sealed; the run records successful IDs. Check fixtures and mutation controls are local test states, never unrequested production-data edits.

## Instrument API and diagnostic limits

`validateBlueprint(blueprint, {regions, geometry})` validates the declaration and critical-region/anchor coverage, returning the original blueprint or throwing. `blueprintCoverage(blueprint, {regions, businessCheckIds})` distinguishes `declarationPass` from named-check execution. Omit `businessCheckIds` only for seal-time declaration validation; passing `[]` means none were executed.

`evaluateBlueprint(page, blueprint, {fullPage, regions, businessCheckIds})` reads the initial DOM and returns exact facts, relation results, mapped components, `checksPass`, coverage and uncovered control diagnostics. After business checks complete, recompute coverage with successful IDs and combine `checksPass && coverage.pass`; do not remeasure a page after a business test has changed it. `evaluateBlueprintMeasurements(blueprint, snapshot, options)` replays the pure audit for diagnostic and mutation tests. Replay results alone are never real browser acceptance.

Selectors can be invalid, nonunique, hidden or stale; these are failures, not permission to silently pick a convenient element. DOM measurements do not prove the absence of screenshot substitution or arbitrary canvas tricks. Retain the independent source/visual review and the original unmasked Pixelmatch gates.
