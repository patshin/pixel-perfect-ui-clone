# Privacy and network boundaries

[English README](../README.md) · [中文首页](../README.zh-CN.md)

## What the skill does locally

Reference preparation, image measurement, browser rendering, pixel comparison, diagnostic reports, and project memory use local files and processes. The skill does not add a model-provider SDK, a hosted OCR service, an image-generation API, or a screenshot-upload endpoint.

It instructs the agent to keep reference images, crops, source code, business data, and project memory local. Task evidence belongs in the project's `.pph/` directory, separate from the globally installed skill.

## What the agent host controls

The active coding agent provides image understanding and code generation. Its existing model service may process the content you provide under that host's own configuration and policies. Installing this skill does not change those policies or make a cloud model run on your device.

For a sensitive project, use an agent environment that already satisfies your organization's data requirements. The skill's local tools cannot override an organization's approved model, hosting, or network rules.

## Browser network policy

Captures use a local server or an explicitly configured loopback URL. Browser requests are limited to the target and declared additional loopback origins. External HTTP and WebSocket requests are blocked and reported; service workers are blocked.

Fonts, images, and other assets needed for a reference state should be available locally. A blocked dependency is a reported failure, not a reason to silently omit it from the page or invent a successful capture.

This is a browser request policy, not an operating-system firewall. It does not control:

- The agent host's model or tool requests.
- Network access initiated by an existing development server.
- Network access from custom Node.js business-check modules.
- Other processes running on the machine.

Inspect existing servers and check modules before execution. The contract hashes check inputs to detect changes; it is not a JavaScript security sandbox.

## Installation network access

Setup reuses matching dependencies where possible. Missing Node packages, Pillow, or Chromium may be downloaded from their normal distribution sources. Downloading public dependencies does not require uploading the project's screenshots or data.

The optional third-party `skills` installer has its own network and telemetry behavior. Consult the [installer documentation](https://github.com/vercel-labs/skills#telemetry), or manually copy the complete skill directory. Its documented telemetry opt-outs are `DISABLE_TELEMETRY=1` and `DO_NOT_TRACK=1`; use the syntax appropriate for your shell.

## Reports and reusable project notes

The HTML report uses local images and inline assets. It does not load remote fonts or scripts; its content policy blocks network connections. It may contain screenshots, source paths, page text, business assertions, and diagnostic evidence.

Accepted reuse notes remain in the project's `.pph/project-memory.json`. Only accepted evidence tied to unchanged source can become verified project memory. These notes are not automatically promoted into a global library or another project's defaults.

Keep `.pph/` out of public commits unless its contents have been reviewed and explicitly approved for publication. Share sanitized reproductions rather than private captures. The bundled synthetic fixtures exist to exercise the tools; they do not require customer data.

## Browser download failures

When a browser cannot be installed or launched, the workflow reports `blocked`. It does not upload references to a remote renderer or commandeer an unrelated signed-in browser session to avoid the local failure.
