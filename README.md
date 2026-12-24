# FishPane Reader

FishPane is a lightweight, sidebar-first VS Code reader for **EPUB, PDF, TXT and Markdown**.
It is fully local: no accounts, telemetry, network requests, TTS, translation, or cloud sync.
Opening or reading a book never modifies the book file.

## Features

- **Two surfaces:** read in the FishPane sidebar view or open a book in a custom editor.
- **Bookshelf:** scan configured library folders, add individual books, open to sidebar/editor,
  see progress, remove books, and detect/relocate missing imported files.
- **TXT:** UTF-8/UTF-16/GB18030/Big5/Shift_JIS decoding with auto-detection and manual override;
  built-in or custom chapter regex; long texts mount in progressive block chunks.
- **Markdown:** GFM rendering with sanitization, heading table of contents, tables, task lists,
  code blocks and local images.
- **EPUB:** foliate-js rendering with CFI position restore, table of contents, internal links,
  image lightbox, appearance overrides and explicit DRM/encrypted-book errors.
- **PDF:** pdfjs-dist rendering with text selection/copy, outline navigation, lazy canvas/text
  rendering near the viewport, fit-width/fit-page/zoom controls and password/error messages.
- **Reading UX:** paginated or scrolled layout, table of contents drawer with filtering and current
  chapter highlight, draggable progress bar, jump history, image lightbox, dive mode.
- **Appearance:** VS Code/Paper/Sepia/Eye-care/Night/Custom themes, font family/size, line
  height, letter spacing, paragraph spacing, reading width, page margin and alignment, with
  per-book field overrides stored in VS Code global state.
- **Navigation:** configurable wheel page turning, click zones, keyboard shortcuts, and host
  commands that can be bound in VS Code Keyboard Shortcuts.
- **Multi-view sync:** opening the same book in the sidebar and editor shares progress and
  per-book appearance changes.
- **Localization:** English and Simplified Chinese UI, following VS Code or `fishpane.language`.

## Keyboard & Mouse

| Action | Input |
| --- | --- |
| Next / previous page | `→` / `↓` / `Space` / `PageDown`, `←` / `↑` / `Shift+Space` / `PageUp` |
| Jump back / forward in history | `Backspace` / `Shift+Backspace` |
| Toggle dive mode | `Esc` (when no panel is open), or command `FishPane: Toggle Dive` |
| Toggle dive (default keybinding) | `Alt+Shift+H` |
| Shortcut help | `?` |
| Turn pages with wheel | Wheel in paginated mode (configurable) |
| Turn pages by click | Left or right third of the reading area (configurable) |

Paging keys are ignored while typing in inputs, when text is selected, when an overlay is open,
or with `Ctrl`/`Meta`/`Alt` modifiers.

## Commands

All commands are in the Command Palette under `FishPane:` and registered by the extension:

- `Open File...`, `Add Book...`, `Add Library Folder...`, `Refresh Bookshelf`, `Remove from Bookshelf`,
  `Relocate Book`
- `Open in Sidebar`, `Open in Editor`, `Focus Reader`
- `Next Page`, `Previous Page`, `Toggle Paginated / Scrolled`, `Toggle Dive`, `Go Back`, `Go Forward`

`FishPane: Next Page`, `Previous Page`, `Go Back` and `Go Forward` have no conflicting default
keybindings; bind them in **Keyboard Shortcuts** if desired.

## Settings

- `fishpane.libraryFolders` — folders scanned recursively for supported books.
- `fishpane.appearance` — default theme and typography.
- `fishpane.navigation` — wheel toggle/direction/threshold/cooldown and click zones.
- `fishpane.txtChapterPattern` — optional regex for TXT chapter headings.
- `fishpane.language` — `auto`, `zh-CN`, or `en`.

Per-book appearance overrides, progress, flow mode, TXT encoding and imported-book references are
stored in VS Code `globalState`.

## Development

Requirements: Node 22+ and pnpm (Corepack is recommended).

```bash
corepack pnpm install
corepack pnpm typecheck
corepack pnpm test
corepack pnpm build
```

- **Browser preview:** `corepack pnpm dev:webview` opens `webview/dev.html` with a mock VS Code
  message bridge. Add query parameters such as `?surface=editor`, `?lang=en`, or `?format=md`
  to test surfaces, localization and Markdown rendering.
- **Integration tests:** `corepack pnpm test:integration` builds the extension and runs the
  VS Code extension tests. This requires a graphical VS Code test environment.
- **Package:** `corepack pnpm package` builds and creates a `.vsix` with `vsce`.

Project layout: `src/extension` (host, providers, storage, session), `src/shared` (protocol,
types, configuration), `webview/src` (Vue reader and format engines), `tests/unit`,
`tests/integration`, and `tests/fixtures`.

## Privacy

FishPane reads only local files you open or place in configured library folders. It makes no
network requests and collects no telemetry. Temporary Webview object URLs are cleaned up when a
book is closed.

## License & Acknowledgements

FishPane is released under the MIT License (see [LICENSE](LICENSE)).
Bundled third-party licenses are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

Thanks to the maintainers of [foliate-js](https://github.com/johnfactotum/foliate-js),
[PDF.js](https://github.com/mozilla/pdf.js), [markdown-it](https://github.com/markdown-it/markdown-it),
[DOMPurify](https://github.com/cure53/DOMPurify), and [Vue](https://github.com/vuejs/core).
