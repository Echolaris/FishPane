# FishPane user guide

[Overview](../README.md) · [中文](GUIDE.zh-CN.md)

## Entry points & progress

- The FishPane container in the Activity Bar contains a single reader view (titled "FishPane") and uses the full sidebar height. The bookshelf is a drawer opened from the footer bar (or the "Bookshelf" link in the empty state) and closes after a book is picked.
- Open a book from the bookshelf drawer, by right-clicking a supported file in Explorer and choosing "Open in Sidebar", or via `FishPane: Open in Sidebar` / `Open File...`.
- Reading position, appearance overrides, TXT encoding and flow mode are stored per book in VS Code `globalState` and restored on reopen.
- Supports EPUB, TXT and Markdown. Files remain available to open and edit in VS Code's normal editors.

## Bookshelf

- The bookshelf drawer offers Refresh, Add book and Add folder actions.
- Recursively scans `fishpane.libraryFolders` (max depth 6, max 2000 books). Skips hidden folders, `node_modules` and `__pycache__`.
- Supports manually added books and shows title, format and progress percentage.
- Choose Manage to select multiple books. Select visible and Clear visible affect only the filtered list. Check the total before confirming. Removal clears the selected books’ progress, bookmarks and settings and keeps the original files on disk.
- Choose More → Remove to hide a book and clear its reading progress and per-book settings. Use Add book to add it again.
- Missing imported files are marked as missing and can be relocated (keeping progress and settings) or removed.

## TXT

- Auto-detects UTF-8 (with BOM), UTF-16 LE/BE and GB18030 with fallback. Manual switch to UTF-8, GB18030, UTF-16, Big5 or Shift_JIS.
- Built-in Chinese/English chapter-heading rules. Override with `fishpane.txtChapterPattern`.
- Decoding and chapter parsing run in a Web Worker. The first view renders up to 240 blocks from the start of a book, with at most 720 blocks mounted during reading and further blocks load on demand as you approach the end. All TXT files default to paginated mode and can be switched to scrolled under Appearance → Layout.

## Markdown

- Renders GFM with `markdown-it` and sanitizes with `DOMPurify`. Forbidden tags/attributes include scripts, styles, iframes and forms.
- Heading hierarchy builds the table of contents. Supports tables, task lists, code blocks, quotes, inline code, external links and local images.
- Click an image to open the lightbox. External links open through the system.

## EPUB

- Rendered with `foliate-js`. Table of contents comes from the book's navigation document.
- Restores position with CFI. Supports internal links/footnotes and history.
- Appearance settings override book styles. Damaged files and DRM/encrypted books show explicit error messages.

## Reading UX

- Paginated (CSS columns + transform) and scrolled layouts, switchable under Appearance → Layout and remembered per book.
- TOC drawer with filtering, current-chapter highlight and click-to-jump. Closes with `Esc` or backdrop click. Closing any overlay returns focus to the reading area so keyboard paging works immediately.
- Full-text search: `Ctrl+F` or the header search button opens a search panel for TXT, Markdown and EPUB (up to 200 results), with highlighted excerpts and ↑/↓ or Enter/Shift+Enter navigation that jumps to the match. EPUB search marks are cleared on close.
- The footer progress area shows the current chapter, overall percentage and chapter percentage. The two percentages can be toggled under Appearance → Progress display (with per-book overrides), and dragging seeks across chapters. EPUB chapter percentage is calculated from the chapter's TOC position in the book.
- Bookmarks: a bookmarks drawer adds the current position, shows chapter/percentage labels, jumps to and deletes bookmarks. Bookmarks are stored per book in VS Code global state and migrate when a book is relocated.
- Jump history back/forward. Image lightbox closes via backdrop or `Esc`.
- Resume the latest available book from the welcome screen, including a directly opened file. The bookshelf and table of contents fill the sidebar. Press Esc to return focus to the original control.
- Dive mode switches the whole sidebar to Explorer while keeping the reader state alive. Press `Alt+Shift+H` again or click the FishPane activity-bar icon to return to the same position. Shortcut help lists all keys.

## Appearance

- Themes: follow VS Code, Paper, Sepia, Eye-care, Night, or custom foreground/background.
- Typography: six built-in presets (default, serif/Song, sans/Hei, Kai, FangSong, monospace) plus an "Installed font" option that loads fonts installed on your computer for search and selection (or type a family name directly). Size 10–48, line height 1.2–2.6, letter spacing -0.05–0.3em, paragraph spacing 0–3em, reading width 320–1400, page margin 0–120, alignment start/justify/center/left/right.
- Font selection uses segmented buttons. Size, line height, letter spacing, paragraph spacing, reading width and page margin use “− / slider / +” steppers. Progress indicators use switches instead of native selects, sliders and checkboxes.
- Each field can follow the global setting or override per book. Overrides are debounced, persisted and survive restarts. Reset-to-default is available.
- Progress display: overall percentage and chapter percentage can be toggled individually.
- "Set as global default" at the bottom of the panel saves the current appearance to the VS Code user setting `fishpane.appearance` and clears the current book's overrides, so every book without overrides follows it.

## Recommended open-source fonts

- The default setting uses the VS Code interface font (`--vscode-font-family`, normally the system UI font), with PingFang, Microsoft YaHei and Noto Sans CJK SC as CJK fallbacks.
- The built-in presets already list these open-source fonts in their fallback stacks: LXGW WenKai (Kai, OFL 1.1), Source Han Serif / Noto Serif SC (serif, OFL 1.1), Source Han Sans / Noto Sans SC (sans, OFL 1.1), Sarasa Mono SC (monospace, OFL 1.1), JetBrains Mono / Fira Code (Latin monospace, OFL 1.1).
- None of these font files are bundled. Install them from their project pages, then load and choose them under "Appearance → Font → Installed font", or let the matching preset pick them up automatically.

## Navigation & keyboard

- Arrow keys / `Space` / `PageUp` / `PageDown` page in paginated mode. `Backspace` / `Shift+Backspace` navigate history.
- `Esc` activates dive mode when no overlay is open. `Alt+Shift+H` toggles the sidebar between the reader and Explorer. `?` opens shortcut help.
- Wheel paging in paginated mode with configurable direction, threshold, cooldown and on/off switch.
- Click the left/right third of the reading area to flip pages (configurable).
- Paging keys are ignored in inputs, when text is selected, while an overlay is open, or with `Ctrl`/`Meta`/`Alt`.

## Commands (under `FishPane:` in the Command Palette)

- `Open File...`, `Add Book...`, `Add Library Folder...`, `Refresh Bookshelf`, `Remove from Bookshelf`, `Relocate Book`
- `Open in Sidebar`, `Focus Reader`
- `Next Page`, `Previous Page`, `Toggle Paginated / Scrolled`, `Toggle Dive`, `Go Back`, `Go Forward`

## Settings

- `fishpane.libraryFolders`: folders scanned for books.
- `fishpane.appearance`: default theme and typography.
- `fishpane.navigation`: wheel and click-zone preferences.
- `fishpane.txtChapterPattern`: optional TXT chapter heading regex.
- `fishpane.language`: `auto`, `zh-CN` or `en`.

## Format note

- Supports EPUB, TXT and Markdown, which reflow to any pane width.
- PDF is fixed-layout and reads poorly in a narrow sidebar. VS Code's built-in PDF viewer covers PDF reading, which also keeps the extension lightweight.

## Development & testing

- Node 24 (`.nvmrc`), pnpm 12 (`corepack pnpm` recommended).
- For the optional headless sidebar checks, build first and run `node tests/browser/sidebar.mjs` with Python 3 and Playwright Chromium available. Set `PLAYWRIGHT_PATH` to an existing Playwright module directory if it is outside the project. The checks use local fixtures and a simulated VS Code message bridge.
- Scripts: `corepack pnpm typecheck`, `corepack pnpm test`, `corepack pnpm build`, `corepack pnpm package`, `corepack pnpm test:integration` (requires a graphical VS Code).
- Browser preview: `corepack pnpm dev:webview` opens `webview/dev.html`. Use `?lang=en` or `?format=md` to test UI and Markdown rendering.
- Layout: `src/extension` (host, providers, storage, session), `src/shared` (protocol, types, config), `webview/src` (Vue reader and format engines), `tests/unit`, `tests/integration`.

## Privacy

- Reads only local files you open or that live in configured library folders.
- Makes no network requests, collects no telemetry and never modifies book files. Temporary object URLs are cleaned up when a book closes.
