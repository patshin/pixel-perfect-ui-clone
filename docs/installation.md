# Installation

[English README](../README.md) · [中文首页](../README.zh-CN.md)

## Install from GitHub

```bash
npx skills add patshin/pixel-perfect-ui-clone --skill pixel-perfect-ui-clone -g
```

For a project-scoped Codex installation, run this from the project directory:

```bash
npx skills add patshin/pixel-perfect-ui-clone --skill pixel-perfect-ui-clone --agent codex --copy --yes
```

Codex discovers the copied skill under `.agents/skills/pixel-perfect-ui-clone`. For the broader client and environment requirements, see the table below.

## Requirements

| Component | Requirement | Purpose |
| --- | --- | --- |
| Coding agent | Image understanding, filesystem access, and command execution | Analyze references, implement code, and review results |
| Node.js | 20+ for the bundled tools | Run the local CLI |
| Python | 3.11+ | Run the pinned Pillow image tools |
| Chrome or Chromium | A working executable | Render pages and execute browser checks |
| Optional `skills` installer | Node.js 22.20+ | Install the skill into a selected client |

The optional installer has a higher Node.js minimum than the bundled tools. With Node.js 20, use manual installation or update Node before using that installer. The installer version requirement comes from the [official skills README](https://github.com/vercel-labs/skills#install-a-skill).

Pinned tool dependencies are Playwright 1.62.1, Pixelmatch 7.2.0, PNGjs 7.0.0, and Pillow 13.0.0. A supported Node/Python version alone does not establish a tested operating-system or browser combination.

## Install from a complete local checkout

Run this command in the directory containing this README and `skills/`:

```bash
npx skills add . --skill pixel-perfect-ui-clone -g
```

Choose your coding agent when the installer prompts. Omit `-g` for a project-scoped installation. The command installs the instruction package; runtime readiness is a separate check.

The third-party installer may download its own package and use its documented network or telemetry features. Read its [official documentation](https://github.com/vercel-labs/skills) or use manual installation if that does not fit your environment. Installing the package does not require sending it reference images or project data.

## Manual installation

Copy the complete `skills/pixel-perfect-ui-clone/` directory into the skill directory documented by your coding-agent client. Preserve its name and all subdirectories. Copying only `SKILL.md` omits the executable tools and reference material.

Reload the client's skill list if required, then ask it to use `pixel-perfect-ui-clone`. A client that cannot run scripts or inspect images cannot execute the complete workflow merely by loading the instructions.

## Check and prepare the runtime

From the publication checkout:

```bash
node skills/pixel-perfect-ui-clone/scripts/pph.mjs doctor --launch
```

`doctor --launch` checks exact dependency versions and attempts a real browser launch. A browser shell wrapper whose underlying binary is missing does not count as ready.

If dependencies are missing, use the normal setup entry point:

```bash
node skills/pixel-perfect-ui-clone/scripts/pph.mjs setup
node skills/pixel-perfect-ui-clone/scripts/pph.mjs doctor --launch
```

Setup reuses matching installed packages first. Missing dependencies are installed in an isolated cache; it does not add application dependencies to your project. It can invoke the official Playwright Chromium installer when no working browser is found. Downloads require the host's normal network access.

For an installed copy, have the agent resolve that copy's actual directory and run its `scripts/pph.mjs`. Do not assume the checkout path is the installed path.

## Use an existing browser

Set `PPH_BROWSER_EXECUTABLE` to the full path of a working Chrome or Chromium executable, then run `doctor --launch` again. Use your shell's environment-variable syntax.

Other supported overrides:

| Variable | Use |
| --- | --- |
| `PPH_NODE_MODULES` | Directory containing the exact pinned Node packages |
| `PPH_PYTHON` | Python 3.11+ with the pinned Pillow version |
| `PPH_CACHE_DIR` | Alternative dependency cache directory |

The historical default cache directory remains `~/.cache/pixel-perfect/v1` so existing installations can reuse their dependencies. It is not the public skill name or a claim about the current feature version.

## Run the local test suite

```bash
node skills/pixel-perfect-ui-clone/scripts/pph.mjs test-upgrade --out /path/to/test-output
```

This runs the upgrade checks and foundation tests, then attempts the browser suite. Save test output outside the installed skill directory. A `blocked` browser result must remain separate from passed non-browser checks.

See [verification](verification.md) for the meaning of the reported status.
