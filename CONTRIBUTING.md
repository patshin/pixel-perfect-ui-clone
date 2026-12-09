# Contributing

Thanks for helping make screenshot reconstruction easier to verify.

**Release staging:** the owner approved a public repository under the [MIT license](LICENSE). Publication and source recovery remain pending. No contributor agreement or response-time commitment is implied here.

## Useful contributions

- A small reference and implementation that reproduce a layout, pixel-comparison, state, or business-check failure.
- A clean-install report from a new operating system or coding-agent host.
- A focused fix with a regression case that fails before the fix.
- A documentation correction or Chinese translation that preserves the original meaning.
- A synthetic UI fixture that tests a difficult case without exposing private data.

Once the public repository exists, discuss substantial behavior changes in an issue before implementing them. A small bug fix or documentation correction can go directly into a pull request. Keep each change focused on one problem.

## Report a reproducible problem

Include the skill revision, operating system, Node and Python versions, browser version or exact launch error, viewport, DPR, and the command you ran. State what you expected and what happened. Include only the smallest necessary local artifact.

Use the diagnostic command from the repository root:

```bash
node skills/pixel-perfect-ui-clone/scripts/pph.mjs doctor --launch
```

Remove private paths, credentials, customer records, tokens, and internal URLs before sharing output. Replace confidential screenshots and data with a synthetic reproduction. Do not attach another organization's interface or font files unless you have permission to redistribute them.

## Validate a change

Start with the narrowest check that demonstrates the problem. For changes to comparison, capture, contracts, diagnosis, or acceptance, run the upgrade suite from the repository root:

```bash
node skills/pixel-perfect-ui-clone/scripts/pph.mjs test-upgrade --out ./artifacts/verification
```

The suite distinguishes non-browser checks from actual browser cases. A missing browser must remain `blocked`; it does not establish a browser pass. Include relevant results and limitations in the pull request. Do not loosen thresholds, remove critical regions, add masks, or replace a functional region with a screenshot to make a case pass.

Changes to sealed inputs or tool code require a new named verification session. Retain earlier evidence; do not delete or edit a lock to bypass a failure.

Documentation-only changes need link and command review, not a new browser run unless they change execution instructions. Keep the [English](README.md) and [Chinese](README.zh-CN.md) descriptions consistent when behavior, requirements, or limitations change.

## Fixtures and credits

Use original synthetic data by default. Record whether a reference is hand-authored, rendered from a canonical fixture, or supplied with redistribution permission. A canonical fixture checks the instruments; it is not an unseen-reference reconstruction benchmark.

Keep third-party notices intact and record any new dependency in [credits](docs/credits.md). Avoid adding a hosted service or model dependency for a task that the current agent and local instruments already handle.

Do not open a public report containing secrets or exploitable private-project details. Remove sensitive material and agree on a suitable private disclosure channel with the maintainer before sharing it.
