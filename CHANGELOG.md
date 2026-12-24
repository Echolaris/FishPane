# Changelog

## 0.1.0

Initial release of FishPane Reader — a lightweight, sidebar-only ebook reader for VS Code.

### Reading

- Reads **EPUB, TXT and Markdown** in the FishPane sidebar view (full sidebar height, no custom editors).
- EPUB via foliate-js: CFI position restore, table of contents, internal links, image lightbox,
  appearance overrides, explicit DRM/encrypted and corrupted-file errors.
- TXT: UTF-8/UTF-16/GB18030/Big5/Shift_JIS auto-detection with manual override, built-in or custom
  chapter regex, Web Worker parsing with progressive block loading.
- Markdown: GFM rendering with DOMPurify sanitization, heading table of contents, tables, task
  lists, code blocks, quotes and local images.
- Paginated (CSS columns) and scrolled layouts, remembered per book and switched under
  Appearance → Layout; all TXT files default to paginated.
- TOC drawer with filtering and current-chapter highlight, full-text search (`Ctrl+F`),
  per-book bookmarks, jump history, image lightbox and recent-reading list.
- Footer progress area with chapter title, overall percentage and chapter percentage; both
  percentages can be toggled under Appearance → Progress display.
- Dive mode (`Esc`, footer button, or `Alt+Shift+H`) switches the sidebar to Explorer and
  `Alt+Shift+H` returns to the reader at the same position.
- Keyboard, wheel and click-zone paging; host commands (`Next Page`, `Previous Page`,
  `Go Back`, `Go Forward`, `Toggle Dive`, `Toggle Paginated / Scrolled`, …) can be bound in
  VS Code Keyboard Shortcuts.

### Bookshelf & settings

- Bookshelf drawer with library folder scanning (EPUB/TXT/Markdown), manual book import,
  reading progress, missing-file detection and relocation, remove/restore, refresh.
- Appearance panel split into Theme / Typography / Layout tabs: 6 themes (follow VS Code, paper,
  sepia, eye-care, night, custom), built-in font presets (default, Song/serif, Hei/sans, Kai,
  FangSong, monospace) with open-source fallbacks (LXGW WenKai, Noto/Source Han, Sarasa Mono,
  JetBrains Mono, Fira Code), an installed-font picker, and typography controls.
- Per-book appearance, TXT encoding and layout overrides stored in VS Code `globalState`;
  “Set as global default” saves the current appearance to `fishpane.appearance`.
- Settings: `fishpane.libraryFolders`, `fishpane.appearance`, `fishpane.navigation`,
  `fishpane.txtChapterPattern`, `fishpane.language`.
- English and Simplified Chinese UI, following VS Code or `fishpane.language`.

### Privacy & safety

- Fully local: no accounts, telemetry, network requests, TTS, translation or cloud sync.
- Webview CSP with nonce, sanitized Markdown/EPUB content, restricted resource roots.
- Never modifies book files; temporary object URLs are cleaned up when a book closes.

### Not included

- **PDF** is not supported: fixed-layout PDFs read poorly in a narrow sidebar and VS Code's
  built-in PDF viewer covers them; omitting pdf.js keeps the extension lightweight.
- No custom editor surfaces or multi-view progress sync; FishPane is sidebar-only by design.
