# Runtime and privacy

## Minimal dependency set

| Dependency | Tested version | Purpose |
|---|---:|---|
| Node.js | 20+ | CLI |
| Playwright | 1.62.1 | Browser, DOM and behavior |
| Pixelmatch | 7.2.0 | Fixed pixel comparison |
| PNGjs | 7.0.0 | PNG codec |
| Python | 3.11+ | Required by pinned Pillow 13.0.0 |
| Pillow | 13.0.0 | PNG/JPEG, EXIF, ICC, geometry |
| Chrome/Chromium | Actual version recorded | Browser engine |

Reuse tested installed versions rather than upgrading for its own sake. Do not mix Pixelmatch 8 algorithm descriptions or scores with the pinned v7 baseline. No OCR weights, embeddings, CLIP, Torch, Paddle, TensorFlow, model client or standalone screenshot-to-code app is installed.

`setup` reuses matching packages first. Missing packages go into `~/.cache/pixel-perfect/v1`, not the user's project package.json or global npm. npm creates a cache package lock; direct versions are exact. Python uses an isolated cache venv if needed. Reuse a functioning existing browser; otherwise call the official Playwright Chromium installer. Do not silently alter system packages or disable OS security checks.

Overrides: `PPH_NODE_MODULES` for exact Node packages; `PPH_PYTHON` for Python with pinned Pillow; `PPH_BROWSER_EXECUTABLE` for installed Chrome/Chromium; `PPH_CACHE_DIR` for an alternative cache. On macOS a common Chrome path is `/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`. Never repurpose HOME or CODEX_HOME.

## When browser installation is blocked

Run `doctor --launch`. A shell wrapper without its underlying executable is not a usable browser. If official downloads are blocked, report browser E2E as blocked and preserve the concrete error. Complete image/contract checks without pretending that browser rendering or interactions passed. Do not evade denial, take over an unrelated user browser session, or upload private assets to get a renderer.

Saved global skill code persists in the account's skill directory; disposable browser binaries are host-specific. A different Coding Agent must read/install the skill in its own environment. Do not claim the user's separate Mac/Windows local installation was modified from a cloud workspace.

## Network scope

Capture uses a 127.0.0.1 server or explicit loopback URL. It permits only the target and additional declared loopback origins; external HTTP/WebSocket requests are blocked and reported. Service workers are blocked. Localize fonts/assets or use authorized fixtures; blocked dependencies are failures, not silently ignored.

This is a browser request control, not an OS firewall. Inspect dev servers/custom check modules before executing because their own network access is outside browser interception. Keep page text, screenshots, diagnostics and business data local. Public dependency download is distinct from uploading local references but still needs normal host access. Never commit user inputs into the global skill to make them persistent.

## V2 local diagnostics

The v2 tools reuse the same pinned dependencies. Node's built-in static ESM parser inspects business-check imports in a child process without evaluating them; it adds no parser/model package. Keep checks as static local ESM and declare extra data inputs. See configuration.md for supported imports and integrity boundaries.

`fonts` enumerates local candidates; actual per-node platform-font evidence is collected by Chromium during a successful capture. A font file's presence does not identify a screenshot font or grant redistribution rights. CDP snapshots/style/font features report availability and limitations instead of silently claiming support.

`probe` uses the same loopback routing as normal captures. It temporarily alters bounded live styles, preserves original element references and inline attributes, and checks exact screenshot restoration. Original source files, references and acceptance thresholds remain unchanged. Probes and reports cannot grant final acceptance.

The interactive report is a local HTML file with adjacent evidence PNGs. It uses no external fonts/scripts; its content policy blocks network connections. Project memory stays in the project `.pph` directory and is never stored in global skill assets.
