# Verification

[English README](../README.md) · [中文首页](../README.zh-CN.md) · [Machine-readable record](verification.json)

## Current evidence

On 2026-12-09, the complete suite passed on Linux x64 with Node.js 24.22.3, Python 3.12.16, Playwright 1.62.1, and Chromium 158.0.8127.0. The [machine-readable record](verification.json) contains exact test counts, dependency versions, case details, and release source hashes.

Non-browser verification covers executable blueprints, exact content, layout constraints, diagnostic logic, repair decisions, scene coverage, dependency sealing, image preparation, and pixel-comparison behavior. These checks do not establish real-browser layout or overall screenshot-reconstruction quality.

| Test group | Passed | Failed |
| --- | ---: | ---: |
| Contracts, assertions, diagnosis and repair logic | 50 | 0 |
| Image preparation and comparison tools | 12 | 0 |
| Foundation browser cases | 6 | 0 |
| Multi-scene browser and report cases | 11 | 0 |

The foundation browser cases exercised sorting, filtering, reset, chart hover, and 16 business assertions at 1280 × 900, 1024 × 768, and 390 × 844. The multi-scene cases exercised independent browser states, per-node font evidence, reversible style trials, and report interactions including keyboard zoom.

The synthetic chart fixture initially failed because an SVG line marker intercepted hover on a bar. Decorative markers now let pointer input reach the bars. In a separate deliberate regression, a wrong KPI percentage still scored 99.27% on the full image and failed both the exact-content and business checks.

The environment denied the Playwright CDN download. The passing run used the separately installed `@sparticuz/chromium@158.0.1` distribution via the existing `PPH_BROWSER_EXECUTABLE` override. The Skill keeps its original Playwright dependency and browser setup behavior.

## Run the checks

From the complete publication checkout:

```bash
node skills/pixel-perfect-ui-clone/scripts/pph.mjs doctor --launch
node skills/pixel-perfect-ui-clone/scripts/pph.mjs test-upgrade --out /path/to/test-output
```

Keep output outside the installed skill directory. The upgrade command includes foundation checks and attempts the browser suite. Inspect the generated result instead of treating an emitted JSON file as a passing test.

To run the foundation tools separately:

```bash
node skills/pixel-perfect-ui-clone/scripts/pph.mjs self-test --out /path/to/foundation-output
```

## Pixel metric

The pinned comparison uses Pixelmatch 7.2.0 with `threshold: 0.1` and `includeAA: true`.

```text
matchPercent = 100 × (1 − differingPixels / comparedPixels)
```

The denominator is the whole image or the full declared rectangular region. The policy does not create ignore masks, blur images, resize or align a candidate to fit the reference, or lower sensitivity to obtain acceptance. Image dimensions must match the declared calibration.

The pixel threshold is an algorithm parameter, not permission for an arbitrary 10% difference. The percentage summarizes per-pixel differences; it is not a holistic visual-quality or functional-correctness score. Browser, operating-system, font, and capture differences can affect it.

| Gate | Requirement |
| --- | ---: |
| Entire image | At least 98% matching pixels |
| Each critical region | At least 99% matching pixels |
| Each other declared region | At least 98% matching pixels |
| Declared key component geometry | At most 2 CSS px error |

Geometry is measured in CSS pixels. Screenshot dimensions depend on the declared device pixel ratio. Neither should be silently substituted for the other.

## Why the whole-image score is insufficient

![Synthetic pixel-comparison fixture: overall similarity does not override a failed critical region](media/pixel-gate.png)

This is a synthetic image-tool fixture, not a screenshot-to-frontend benchmark. It demonstrates that a small important region can fail even when most pixels in the image match. The critical-region gate remains independent of the overall score.

Wrong text, a shifted decimal, a broken filter, or a stale tooltip can affect few pixels while materially changing the page. Exact facts, interaction scenarios, and named business checks therefore run independently.

## Other acceptance gates

- Exact content must match its independent reference or project expectation.
- Executable layout rules must satisfy their declared tolerances, including accumulated row or column drift.
- Applicable interaction and business checks must execute and pass.
- Covered viewports and states must remain present and pass their respective checks.
- Captured evidence must remain unaltered, and the reviewed source must still match the captured source.
- Final visual, implementation, business, and responsive reviews need concrete findings.

Scenes without a corresponding reference can verify structure and behavior. They cannot establish a pixel match. A static page can mark a genuinely inapplicable check with a reason; visible unfinished controls cannot be exempted that way.

## Interpreting statuses

| Status | Meaning |
| --- | --- |
| `blocked` | A required runtime or evidence condition prevented verification; some checks may not have run |
| `failed` | The run did not satisfy one or more applicable gates |
| `automated_pass_review_required` | Automated gates passed; final review and acceptance are still outstanding |
| `accepted` | Finalization recorded a valid review of passing, unchanged evidence in `acceptance.json` |

Diagnostic probes cannot produce final acceptance. A temporarily improved screenshot still needs a real source repair and a complete regression run. A repair decision such as `keep` is also separate from final acceptance.

## What the test fixtures prove

The fixtures exercise both successful checks and deliberate faults: wrong decimals, missing or duplicate mappings, cumulative spacing errors, swallowed assertions, changed check dependencies, lost scenes, and unrelated modifications during scoped edits.

Browser fixtures are designed to exercise scene setup, capture, style and font evidence, restoration after probes, and report interaction. Where those fixtures generate a reference from canonical HTML, they verify the instrumentation. They do not measure an agent's ability to reconstruct an unseen screenshot.

No measured 100× improvement, average reconstruction accuracy, broad client compatibility, or cross-platform browser certification is claimed. A comparative reconstruction benchmark would require held-out references, independent behavior checks, fixed models and budgets, and retained failures.

## Source provenance

All 34 original source files were recovered and matched the historical SHA-256 manifest. This release clarifies permission to reproduce a reference, uses fictional company labels in the test fixtures, and fixes the fixture's chart hover. The verification record contains updated hashes for the tested release files.

## Blurred input measurements

The [blurred-reference benchmark](cases/blurred-reference/README.md) includes 144 straight-edge measurements, four invalid-geometry controls, local Chromium text-readback challenges and one independent pair of editable HTML reconstructions. Each version received the degraded image and the same calibrated alternatives. The hidden clean PNG was reserved for scoring. [Geometry and ambiguity results](cases/blurred-reference/diagnostics.json) · [Clean-page results](cases/blurred-reference/page-results.json) · [Public installation and rerun](https://github.com/patshin/pixel-perfect-ui-clone/actions/runs/48508717954)

The hosted runner used Google Chrome 158.0.8127.88. Its original HTML reproduced 98.1015% of the captured Chromium 158.0.8127.0 PNG exactly. The prior and revised reconstructions reproduced 96.7095% and 98.1015%, respectively. These results quantify the environment difference as well as the implementation difference.

## Native images, messaging thumbnails and photographed iPads

Four held-out Chromium dashboard pages were tested at native resolution and after two actual Matrix thumbnail transfers. The case also records an independently published native iPad Safari screenshot, three physical iPad displays, and a full-page HTML reconstruction from one received thumbnail. The [benchmark](cases/native-chat-tablet/README.md) includes source provenance, unanswered fields and regional measurements. [中文测试报告](cases/native-chat-tablet/README.zh-CN.md)

[Verified source installation and browser comparison on GitHub Actions](https://github.com/patshin/pixel-perfect-ui-clone/actions/runs/48513287057) · [Same-renderer and hosted results](publication-check.json)
