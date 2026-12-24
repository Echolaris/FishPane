# FishPane Reader

VS Code extension providing a fully local, sidebar-first reader for EPUB, TXT and Markdown.
PDF is intentionally not supported (fixed layout does not fit the sidebar; VS Code has a built-in PDF viewer); see README "Why no PDF support?".
Reading happens in the FishPane sidebar view only; custom editor surfaces were removed to avoid dual-view progress conflicts.
No accounts, telemetry, network requests, TTS, translation or cloud sync; reading never modifies the book file.

## Layout

- `src/extension/` — VS Code extension host code (activate, commands, reader session, webview HTML)
- `src/shared/` — code shared by extension and webview (protocol, config, book types, formatting)
- `webview/` — Vue webview app built by Vite (`dev.html` for standalone dev)
- `tests/unit/`, `tests/integration/` — Vitest unit tests and `@vscode/test-cli` integration tests
- `scripts/` — build and integration-test build scripts
- `package.nls.json`, `package.nls.zh-cn.json` — command/setting localization; UI strings live in webview and extension code
- `dist/`, `*.vsix` — build output, gitignored

## Commands

Node version is pinned in `.nvmrc` (24). Package manager is pnpm 12 (declared via `packageManager`); if `pnpm` is not on PATH, use `corepack pnpm`.

- `pnpm build` — build webview (`vite build`) then extension (`esbuild.mjs` → `dist/extension.js`)
- `pnpm typecheck` — `tsc --noEmit` for extension and `tsconfig.webview.json`
- `pnpm test` — Vitest unit tests
- `pnpm test:integration` — build then run VS Code extension-host tests (downloads/launches VS Code)
- `pnpm package` — build then `vsce package` (produces a `.vsix`)
- Dev: `pnpm watch:extension`, `pnpm watch:webview`, `pnpm dev:webview`

## Conventions

- TypeScript strict with `noUncheckedIndexedAccess`; no semicolons, single quotes, 2-space indent.
- Extension host code must not import webview/Vue code; communicate through `src/shared/protocol.ts` postMessage types.
- Keep webview content sanitized (DOMPurify/markdown-it) and CSP in `src/extension/webviewHtml.ts` intact.
- New user-facing commands/settings need matching entries in both `package.nls.json` and `package.nls.zh-cn.json`, plus `package.json` contributes.
- Tests: add or update `tests/unit/*` for shared logic; run `pnpm typecheck` and `pnpm test` after changes. Mention if integration tests were not run (they need a display).
- Do not commit `dist/` or `.vsix`; keep `CHANGELOG.md` updated for user-visible changes.
