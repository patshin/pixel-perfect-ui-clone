# Discovery and release plan

This is the maintainer's plan for making the project easy to find, evaluate, install, and use. The target is **10,000 GitHub stars**, earned through useful results and repeat use. It is a goal, not a forecast or a product capability.

## Positioning

- **Name:** Pixel-Perfect UI Clone
- **Category:** screenshot-to-code skill for coding agents
- **Primary job:** rebuild a screenshot or design image as editable frontend code, then verify the result locally.

Use this sentence consistently in the repository About field and project listings:

> Screenshot-to-code and UI cloning for coding agents. Rebuild editable frontend UI from screenshots and design images, then verify pixels, layout, interactions, and business data locally with Playwright and Pixelmatch.

The specific reasons to try this project are its executable layout and content checks, reversible style trials, multi-state verification, and protection against functional regressions. Put evidence for those features close to the claims.

The [repository metadata](../repository-metadata.json) records the canonical project URL, About text, and topics.

## Match real tasks to useful documentation

Use these phrases where they describe the content. They are an editorial map, not text to repeat across every page.

| Reader's task | Natural English terms | Natural Chinese terms | Best destination |
|---|---|---|---|
| Turn a reference into a working page | screenshot to code, screenshot to HTML, image to code | 截图转代码、图片转 HTML、像素级复刻 | [README](../README.md) |
| Implement an exported design image | design image to frontend, UI reconstruction | 设计稿还原、AI 设计稿转前端 | [FAQ](faq.md) |
| Repair an existing implementation | UI cloning, visual drift, layout mismatch | 现有项目视觉复刻、布局偏差修复 | [Skill workflow](../skills/pixel-perfect-ui-clone/SKILL.md) |
| Verify the result | visual regression, pixel diff, Playwright, Pixelmatch | 视觉验收、像素差异、多视口测试 | [Verification](verification.md) |
| Preserve dense financial UI | exact values, dense tables, dashboard interactions | 中文金融看板、高密度表格、指标与交互校验 | [Financial guidance](../skills/pixel-perfect-ui-clone/references/financial-dashboards.md) |
| Keep measurement data local | local screenshot comparison, local verification | 本地截图比对、本地验收 | [Privacy](privacy.md) |
| Install the workflow in an agent | Agent Skills, coding agent skill | Coding Agent 技能、可复用前端技能 | [Installation](installation.md) |

Do not describe native Figma-file parsing, native iOS generation, remote website crawling, or independent offline AI inference as supported features. Exported design images and localhost frontend projects are the relevant inputs.

## Separate the three discovery surfaces

### GitHub and web search

Make the first screen answer what the project does, what it produces, and how to try it. Keep a short About description, a visible Chinese language option, relative documentation links, and a real example with a reproducible command.

Apply only relevant repository topics. GitHub supports topic-based discovery and permits at most 20 topics; the proposed list stays within that limit. [GitHub's topic guidance](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/classifying-your-repository-with-topics)

The strongest publishable evidence is an inspectable reference, implementation, difference image, and honest result under stated viewport and runtime conditions. A synthetic fixture should be labeled as synthetic. A blocked run should remain blocked. Screenshots of code or diagrams can explain the workflow but cannot establish reconstruction quality.

### Generative search and answer systems

Use clear facts, visible limitations, stable section titles, and primary evidence that a reader can inspect. Keep equivalent facts consistent between the English and Chinese pages. Google says its usual SEO practices remain relevant to generative search; special AI files and keyword variants are not a ranking shortcut. Its guidance explicitly says `llms.txt` does not help or harm Google Search rankings. [Google's official guidance](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide)

The [llms.txt](../llms.txt) file is a compact documentation index with links to installation, technical references, and test evidence.

Keep the [FAQ](faq.md) direct: required runtime, supported inputs, data handling, meaning of the pixel targets, actual validation status, and the role of the host model. Link to [verification evidence](verification.md) instead of repeating a quality claim.

### Installed coding agents and skill catalogs

The installable directory is `skills/pixel-perfect-ui-clone/`. Its `SKILL.md` name and description should identify both the capability and the tasks that warrant using it. Keep execution instructions separate from repository promotion. The [Agent Skills specification](https://agentskills.io/specification) defines the directory and metadata format.

Use the [official skills CLI documentation](https://github.com/vercel-labs/skills) for catalog installation and current requirements. Once the public repository exists, verify that the installer discovers this exact skill before advertising an installation command. Installer support for an agent is not proof that this workflow has passed end-to-end tests in that agent. The CLI currently requires Node.js 22.20 or newer; the bundled workflow itself declares Node.js 20 or newer. Installation may use the network and the third-party installer's own data policies.

## Evaluate selection quality before changing keywords

[discovery-eval.json](discovery-eval.json) contains bilingual positive, negative, and ambiguous requests. Its results are deliberately empty. It is a routing evaluation set, not a reconstruction benchmark.

Run two separate evaluations:

1. **Installed-skill selection.** Present the same candidate skill catalog, host model, tool access, and budget for each metadata version. Hide the expected labels from the evaluated agent. Randomize case order. Check whether the selected workflow fits the actual task; unsupported requests should not be pulled into this skill.
2. **Public discoverability.** After publication, record unbranded search queries, date, service, retrieval mode, returned URLs, and whether the project was accurately described. Re-run a small fixed panel at a sensible interval. A single model response is an observation, not proof of ranking or universal recall.

Report selection precision, relevant-request recall, false-trigger rate, ambiguous-request handling, and the raw denominators. Also record factual errors such as calling the 98% target a measured success rate. Keep a held-out set of new paraphrases and tasks separate from examples used to edit metadata. Do not tune solely to this file.

## Release and adoption milestones

The following are planning targets, not completed work or promised dates. Start the time windows after the repository is public.

| Stage | Concrete work | Evidence to collect |
|---|---|---|
| Before public release | Confirm owner and license; validate links and installation; publish current browser limitations | Exact release revision, dependency versions, clean installation logs, validation summary |
| First two weeks | Obtain at least 3 independent clean-install trials across at least 2 environments; publish 3 reproducible reference cases | Install failures and completions; reference/code/diff artifacts; runtime and viewport for each case |
| Weeks 2–4 | Publish one technical case study and one short real-use recording; seek feedback in up to 3 relevant communities with their maintainers' rules | Opt-in feedback, reproducible issues, fixes shipped; no purchased stars or unsolicited automated posting |
| Months 2–3 | Seek 20 external reproductions across at least 3 environments; fix repeated failure modes; release a held-out quality comparison | Completion rate, time to first verified run, repair rounds, business regressions, repeat-use reports |
| Toward 10k stars | Continue releases and useful examples that users choose to share | Stars as an adoption signal, alongside successful use and maintenance burden |

Do not trade correctness for a star target. Track the funnel from repository visits to attempted installation, completed verification, and repeat use using available aggregate platform data and voluntary reports. Missing data stays unknown. Do not add hidden telemetry to local image processing to fill gaps.

For any claimed quality improvement, compare the same references, model, budget, runtime, and acceptance rules. Publish failures as well as successes. A before/after README change can be evaluated for clarity and selection quality; it cannot prove a hundredfold improvement in frontend reconstruction.

## Maintainer checklist

- Retain the approved MIT license and required third-party notices.
- Verify that every public image, fixture, font, and dataset can be redistributed.
- Keep the English and Chinese capability, privacy, and validation statements aligned.
- Confirm clean install and real browser results before adding compatibility or passing-status badges.
- Use the relevant topics in [repository-metadata.json](../repository-metadata.json); review them when the scope changes.
- Publish substantive examples before asking other directories or communities to link the project.
- Record discovery measurements with dates and denominators; do not fabricate scores.
- Send no public issue, pull request, promotion, or message without the maintainer's authorization.
