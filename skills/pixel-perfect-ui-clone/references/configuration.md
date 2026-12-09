# Capture, scene and verification contracts

## Contents

1. Version and paths
2. Main configuration
3. Multi-state and viewport scenes
4. Named business checks and inputs
5. Run artifacts and commands
6. Probe and repair plans
7. Validation boundaries

## Version and paths

New `init` sessions use `schemaVersion: 2`, with an initially empty `blueprint.json`. Fill measured facts before sealing; empty templates fail. Existing v1 locks retain their original serialization and basic checks, but do not certify executable-blueprint or state coverage. Create a new session to upgrade an old task; never overwrite a sealed baseline.

Paths in config, including reference, calibration, blueprint and checks, resolve from the config directory. A static `target.file` resolves within `target.root`; the entire served root must be inside `sourceRoot`. Target URLs are explicit loopback HTTP(S) only. Select a source root covering the implementation, not just an unrelated folder. Dev-server behavior and imports must be inspected before running.

## Main configuration

Start from `assets/config.example.json`; its example dimensions and expectations are illustrative and must be measured for the actual reference.

| Field | Meaning |
|---|---|
| `reference` | `{image, calibration}` from `prepare`; original and normalized hashes remain sealed |
| `viewport` | CSS width/height, `deviceScaleFactor`, optional `isMobile`/`hasTouch`; DPR times dimensions must be integral |
| `capture` | `fullPage`, locale, timezone, colorScheme, timeoutMs, scroll, optional readySelector/readyFunction |
| `regions` | Fixed physical-pixel `{id,x,y,width,height,critical}`; no clipping/masks |
| `geometry` | CSS-pixel `{id,selector,box:{x,y,width,height},critical}`; fixed 2px tolerance |
| `blueprintFile` | Required in v2; measured component mapping, facts, relations and named checks |
| `interactions` | Independent `{id,steps,assertions}` scenarios; nonempty steps and assertions |
| `checksFile` | Local ESM business assertions; receives `{page,assert,check}` |
| `checksDependencies` | Extra local data/expectation inputs read by checks; static local imports discovered automatically |
| `state` | State applied independently before screenshot, each interaction and business checks |
| `scenes` | Additional reference states or nonreference robustness views |
| `responsive` | Compatibility array of extra views; v2 supports the same composed capture behavior |
| `changeScope` | Optional explicit allowed source/component changes against prior run; see changes-and-memory.md |

Keep acceptance modes `required` for meaningful interactive/business screens. Use `not_applicable` with a concrete reason only when the page truly lacks that capability. Business expectations remain independent of the candidate implementation.

## Multi-state and viewport scenes

Supported steps: `click`, `fill`, `selectOption`, `check`, `uncheck`, `hover`, `press`, each with a standard CSS selector. Supported assertions: exact/contains `text`, exact `count`, `visible`, `attribute`, `value`. Use exact text for key numbers and labels.

```json
{
  "state": {
    "id": "default",
    "clock": "2026-01-15T09:00:00+08:00",
    "storage": {"localStorage": {"demo-fixture": "base"}},
    "steps": [],
    "assertions": [{"kind":"value","selector":"#company","equals":"all"}]
  },
  "scenes": [
    {
      "id": "bank-filtered",
      "state": {
        "steps": [{"action":"selectOption","selector":"#company","value":"bank"}],
        "assertions": [{"kind":"count","selector":"tbody tr","equals":1}]
      },
      "reference": {"image":"bank.png","calibration":"bank.calibration.json"},
      "blueprintFile": "bank.blueprint.json",
      "regions": [{"id":"table","x":24,"y":300,"width":1392,"height":90,"critical":true}],
      "geometry": [{"id":"table","selector":"#positions","box":{"x":24,"y":300,"width":1392,"height":90},"critical":true}],
      "checksFile": "bank-checks.mjs"
    },
    {
      "id":"intermediate-width",
      "viewport":{"width":1180,"height":900,"deviceScaleFactor":1},
      "reason":"No reference exists at this width; verify declared content, relative layout, controls and overflow."
    }
  ]
}
```

The example is a fragment, not a complete ready-to-seal contract. Use the real screenshot and application selector/state conventions.

Scene viewport, target, blueprint, checks and interactions inherit unless explicitly supplied. `state` replaces the entire state object; repeat any required clock/storage fields. `capture` merges. Regions and absolute geometry do not inherit, because different widths/states need independent measurements. Reference does not inherit: an unreferenced scene has no pixel score and requires an explanatory reason in v2. Acceptance policy cannot be overridden per scene. IDs are globally unique across main/responsive/scenes. All supplied references must be represented.

A local-storage fixture only works if the application already reads that key. For other data variants, use the project's authorized local fixture route/data source and list local expected inputs; there is no automatic arbitrary production data rewriting.

## Named business checks and inputs

Declare a `businessChecks` ID and component association in the blueprint, then execute that exact ID:

```js
export default async function ({page, assert, check}) {
  await check('filter-links-table-chart', async () => {
    await page.selectOption('#company', 'bank');
    assert.equal(await page.locator('tbody tr').count(), 1);
    assert.equal(await page.locator('#asset-total').innerText(), '6,200');
    assert.equal(await page.locator('#chart .bar').count(), 1);
  });
}
```

Replace these values with independently grounded project/reference expectations. Check chart axis assignment, series/tooltip data, unit formatting, null/zero, filtering and resets relevant to the actual page. A screenshot cannot define an unknown calculation formula.

Named checks must be awaited sequentially. Empty, duplicated, undeclared, overlapping, failed or missing named checks cannot satisfy coverage. Synchronous and asynchronous assertion failures remain failed even if the check module catches them. Expected-error assertions such as `assert.throws` remain valid.

V2 uses nonexecuting static ESM import discovery to seal helper sources. Use explicit relative `.js`/`.mjs`/`.json` imports. Common local Node builtins are allowed; network builtins, bare packages and dynamic module/code loaders are rejected. `checksDependencies` lists every additional local file read as expected data. The loader restriction is conservative and can reject loader words in comments/strings; keep check modules simple. Arbitrary programmatic reads cannot be completely inferred. Review them against the declared inputs. This is an integrity aid, not a hostile-code sandbox.

## Run artifacts and commands

`seal` creates an exclusive `contract.lock.json`; `verify` recalculates all sealed inputs and v2 engine fingerprints. Tool changes require a new session, preserving prior evidence. Each `run` creates a new directory:

- `reference.png`, `actual.png`, `diff.png`, `overlay.png`, `side-by-side.png`, `regions/` when capture/comparison succeeds.
- `capture.json`, `measurements.json`, `provenance.json`, `dom-snapshot.json` where supported.
- `compare.json`, `diagnosis.json`, `summary.json`, interactive local `report.html`.
- `scenes/<id>/` and `responsive/<id>/` with separate state evidence.
- `change-scope.json` and full `baseline-diff/` for scoped edits.

`summary.json` records all gates, every failed scene, source inventory, tool versions and evidence digest. A blocked capture has no invented percentage. `automated_pass_review_required` requires Agent visual/source/business review before `finalize`. Evidence and source modifications invalidate finalization.

## Probe and repair plans

A probe plan contains 1–12 explicit proposals, optionally linked to a current diagnosis:

```json
{
  "hypothesisId":"ID_FROM_DIAGNOSIS",
  "proposals":[{"id":"reduce-row-height","selector":"#positions tbody td","property":"height","value":"35px"}]
}
```

The proposed value must be a bounded change from the actual computed style. Numeric probes use CSS px. Color and local font-family/font-weight probes are supported; hiding, transform, positioning and image substitution are excluded. Probes restore original inline attributes and verify the exact baseline screenshot hash. They never count as production acceptance.

A source repair plan:

```json
{
  "hypothesisId":"ID_FROM_DIAGNOSIS",
  "sceneId":"primary",
  "reason":"Measured row-start errors accumulate; the shared cell height is the supported cause.",
  "changes":[{"file":"styles.css","description":"Correct the shared table cell height at its existing declaration."}]
}
```

Use `record-repair` with two runs of one unchanged contract. Decisions distinguish `blocked`, `revert`, `reconsider`, `review_required`, `provisional_improvement`, and `keep`. A new source edit must be rendered before recording. Read every remaining gate; no repair decision replaces final review.

## Validation boundaries

`self-test` validates normalization/comparison and a synthetic browser loop. `test-upgrade` adds exact-content, layout relation, mutation, contract, business-coverage, scoped-change and diagnostic checks plus multi-state browser cases. A missing browser returns `blocked`, with no browser passes fabricated. Synthetic fixture tests validate the tools, not reconstruction quality on unseen real screenshots or a measured 100x productivity gain.
