# Frequently asked questions

[English README](../README.md) · [中文首页](../README.zh-CN.md)

## Where can I try it before installing?

[Open the dispatch board](https://patshin.github.io/pixel-perfect-ui-clone/cases/dispatch-board/), filter to the two in-transit shipments and view its [code and results](cases/dispatch-board/). For a failing example, [compare the dashboard renders](https://patshin.github.io/pixel-perfect-ui-clone/#case). The synthetic reference shows 1.44%. A page showing 14.40% still matched 99.27% of the image. The [business assertion](cases/wrong-decimal/result.json) failed.

## Can I turn a screenshot into HTML, CSS, and JavaScript?

Yes. The skill directs your coding agent to inspect the reference, implement editable frontend code, and run local checks. It supports creating a new page or modifying an existing project. Text, tables, controls, and data-driven charts are implemented as real interface elements.

It is an agent workflow with executable tools. It is not a standalone image model, a hosted conversion service, or a command that independently understands a screenshot without a capable coding agent.

## What image inputs can I use?

PNG and JPEG references, webpage screenshots, exported UI designs, AI-generated UI mockups, and photos of screens. The agent records image dimensions and capture assumptions before comparison.

A screen photo may require justified cropping, rotation, or perspective correction. Glare, moiré, camera distortion, compression, and unclear text can limit fidelity. These limits remain visible in the report instead of being hidden by a lower acceptance threshold.

## Does it connect to Figma or MasterGo?

The image workflow can use exported screenshots from those tools. It does not include an authenticated Figma or MasterGo connector, recover original design tokens automatically, or claim access to a design file's hidden structure.

## Can I use it in an existing React or Vue project?

The agent is instructed to keep the existing framework, reusable components, chart library, and data flow. The browser tools evaluate the resulting local page. Framework-specific implementation depends on the host agent and the project.

This does not mean every framework and build configuration has been tested. Check the [verification record](verification.json) for actual execution evidence.

## Does it require another model API key?

No additional model API is introduced by the skill. It uses the image understanding and coding model already provided by your agent. The agent's existing subscription, credentials, model availability, and data policies still apply.

Local rendering uses Playwright; image comparison uses Pixelmatch. Setup may download tool packages or a browser. That is separate from model inference or uploading your references.

## Can it reproduce Chinese dashboards and dense tables?

The workflow includes exact content checks, units, decimal precision, missing-value handling, Chinese font investigation, repeated-row spacing, and table/chart behavior checks. The agent must obtain business expectations from the reference, existing project rules, or user instructions.

Font identification from an image remains uncertain. A local font inventory shows available candidates; browser font evidence shows what the candidate page actually rendered. Neither alone proves the original screenshot's font.

## What does a 98% pixel match mean?

It means at least 98% of compared pixels were not marked different under the fixed Pixelmatch policy. It is not 98% perceptual similarity, functional correctness, or certainty that the original design was recovered.

The whole image and each declared region are checked separately. Critical regions require at least 99%; key geometry must stay within 2 CSS px. Exact content and applicable behavior checks must pass independently. See the [metric definition](verification.md#pixel-metric).

## Can I validate mobile layouts from one desktop screenshot?

You can check mobile structure, overflow, content, and behavior. A pixel match requires a reference for that viewport and state. The workflow does not invent a mobile reference or claim pixel fidelity based only on a desktop image.

Chromium touch or viewport emulation is not evidence of native-device or Safari compatibility.

## How does it avoid breaking a working feature during visual repair?

The agent defines interaction and business checks, runs each scene from a known state, and compares repair results against prior evidence. Scoped edits identify the allowed files, components, and expected layout effects. Previously covered scenes and checks must be retained.

Coverage is limited to the declared and reviewed behavior. A screenshot cannot reveal every hidden rule, and no test suite can certify unexamined parts of an application.

## Can I use screenshots as the implementation?

Genuine photos and logos can remain image assets when their provenance and usage are appropriate. Replacing a page, table, chart, text block, or functional module with a screenshot is not an accepted implementation.

Charts should be generated from data with appropriate SVG, Canvas, or existing chart components. Final review checks the source as well as the rendered image.

## Where are screenshots and reports stored?

Task evidence is stored under the project's `.pph/<session>/` directory. It includes the reference, measurements, captures, comparisons, diagnostics, and reports. Accepted reuse notes remain in the same project.

The workflow does not upload these files or copy them into the global skill. Your agent and development server have separate network capabilities; read the [privacy boundaries](privacy.md).

## What happens when the browser is unavailable?

The workflow reports a browser blocker and retains the runnable tests and useful implementation work. Image and contract checks can still run where their dependencies are available. Browser captures, interactions, and visual acceptance remain unexecuted; no match percentage is invented.

## Is this guaranteed to be pixel-perfect?

No. The name describes the goal and the workflow enforces explicit acceptance gates. Results depend on the reference, available assets and fonts, browser environment, project constraints, and the coding agent. Unresolved differences are reported with evidence.

The project does not claim a measured 100× improvement or an average reconstruction score. Such claims require a controlled benchmark with held-out examples and comparable models and budgets.
