# Scoped changes and verified project memory

## Scoped changes

Use a new named session when the user changes the target design. Preserve the old run, reference and review. Declare the user's concrete instruction and affected components/files before rendering.

```json
{
  "changeScope": {
    "baselineRun":"../original/runs/RUN_ID",
    "reason":"User requested the trend chart to become 40 CSS px taller while preserving the table styling and data.",
    "allowedComponents":["trend-chart"],
    "allowedFiles":["dashboard.css"],
    "allowedImpacts":[
      {"componentId":"detail-table","reason":"The taller chart shifts the following table through normal flow.","expectedBoxDelta":{"y":40}}
    ]
  }
}
```

Use the real component IDs. Files are exact project-relative paths, without globs. At least one component must remain protected. The baseline needs v2 measured blueprint mappings. Dropping a protected mapping, rebinding its selector, altering unapproved styles/text/geometry, changing another file or losing a previous scene fails the audit. Authorized downstream movements require explicit expected deltas, with the unchanged 2px tolerance. Account for parent containers affected by a child change while still protecting unrelated children.

The main and all retained scene gates still apply. `baseline-diff/` preserves the complete previous-render comparison. It is diagnostic, not a substitute reference score. Authorized changed areas need a new user-grounded reference/expectation; no mask, adjusted denominator or accepted label is manufactured when the old visual target no longer applies.

Source-file and mapped-component checks do not prove every possible effect. Review shared selectors, omitted offscreen routes, runtime-generated content and business behavior. Retain scene coverage from the baseline; wider product changes deserve a new explicit scope, not silent removal of tests.

## Repair history

A repair compares two actual recorded runs of the same sealed contract. Whole-image and local scores are considered with existing geometry, exact facts, named checks and scene gates. A lost previously passing check returns `revert`; an improved candidate with outstanding checks remains provisional. Source changes not listed in the repair plan require review.

The Agent makes and reverts its own minimal source patch. The tool does not run destructive checkout/reset commands or discard unrelated work. Probe styles never become the final patch automatically.

## Project memory

After final acceptance, `remember --config CONFIG --run RUN --note TEXT` stores a local record at `<sourceRoot>/.pph/project-memory.json`. It requires the exact accepted evidence and unchanged source digest. It records mapped component identities, measured style candidates, supported layout constraints and a concrete lesson. It does not copy raw reference images or financial fact values into a global skill.

`memory --config CONFIG` retrieves only this project. Each entry reports whether its source digest still matches. An old accepted entry is historical evidence, not certification of a new page. Recheck fonts, spacing, structure and facts against the new reference. Never import another project's colors or assumptions without evidence.

Keep at most the latest 20 distinct accepted records. Do not save diagnostic guesses, failed runs, unconfirmed inferred values or unreviewed improvements as verified patterns. Do not upload this memory unless the user explicitly authorizes it.
