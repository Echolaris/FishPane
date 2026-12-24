# Changelog

## 0.1.0

- Initial release of FishPane Reader.
- Read EPUB, TXT and Markdown books in the FishPane sidebar view.
- Bookshelf scanning, imported books, recent/last-book restore and reading progress.
- Reflowed paginated/scrolled reading for TXT and Markdown with chapter detection,
  encoding switch, long-document progressive mounting, table of contents and search.
- EPUB support through foliate-js with CFI position restore, table of contents,
  appearance overrides, image lightbox, DRM detection and safe content sanitizing.
- Appearance controls, per-book overrides, wheel/click-zone/keyboard navigation,
  jump history, dive mode, shortcut help and localized English/Chinese UI.
- Appearance panel controls are now custom: segmented font buttons, “− / slider / +” steppers
  for numeric settings and switches for progress indicators, replacing native selects,
  range inputs and checkboxes.
- Closing an overlay (Esc, close button, backdrop, TOC/bookmark selection) returns focus to the
  reading area so keyboard paging works immediately.
- Unified the close button across all panels and modals, and simplified the empty state to a
  single primary action plus a bookshelf link.
- Redesigned the reader chrome: the header now shows the book title with the current chapter
  beneath it (click to open the table of contents) and only four actions (search, contents,
  appearance, more); history, progress, bookshelf, bookmarks and dive mode moved into a
  footer bar with a thin progress line. The layout (paginated/scrolled) toggle was removed
  from the header and stays in Appearance → Layout. Sidebar title is now just "FishPane",
  appearance settings are split into Theme / Typography / Layout tabs, and overlays open
  inside the reading area.
- Polished the UI: unified design tokens (radius, hover, shadow, transitions), thinner
  scrollbars, a fish icon for the empty state, per-book progress bars and current-book highlight
  in the bookshelf drawer, image captions in the lightbox, automatic focus on the TOC filter,
  a denser toolbar on narrow sidebars, and keyboard focus styles for new controls.
- Added full-text search (`Ctrl+F` / toolbar button) for TXT, Markdown and EPUB with
  highlighted excerpts and next/previous navigation.
- Added per-book bookmarks with a drawer to add, jump to and remove saved positions.
- Added a recent-reading list in the empty state for resuming the last book quickly.
- Progress bar shows overall percentage and chapter percentage, each with its own toggle under
  Appearance → Progress display; EPUB chapter percentage is derived from its TOC section ranges.
- Localized extension host dialogs and messages (open/add/relocate/remove book, library folder).
- Dive mode: `Esc` / the toolbar eye button / `Alt+Shift+H` now switch the sidebar to
  Explorer instead of showing a blank overlay; `Alt+Shift+H` or the FishPane activity-bar icon
  returns to the reader at the same position. The old dive overlay was removed.
- Appearance: added a "Set as global default" button that saves the current appearance to
  `fishpane.appearance` and clears the current book's overrides.
- Sidebar: the Reader view now fills the sidebar; the Bookshelf moved from a permanent
  tree view into a drawer opened from the reader toolbar or empty state, with refresh,
  add book/folder, open, remove and relocate actions.
- Appearance: added open-source font names (LXGW WenKai, Source Han/Noto Serif & Sans SC,
  Sarasa Mono SC, JetBrains Mono, Fira Code) to the preset fallback stacks and documented them
  in the README as recommended fonts.
- Appearance: added built-in Kai (楷体) and FangSong (仿宋) font presets, relabeled the serif/sans
  presets as Song/Hei, and added an installed-font picker that lists fonts available on the
  user's computer (with search and manual family-name fallback).
- Long TXT files open faster: decoding and chapter parsing now run in a Web Worker, the first
  240 blocks render before the rest is parsed, and further blocks load on demand.
- Bookshelf: "Remove from Bookshelf" is available for every book (including books found in
  scanned library folders) and hides the book from the shelf while clearing its progress and
  per-book settings; adding the book again restores it. The command palette entry now shows a
  book picker instead of doing nothing.
- Fixed paginated reading leaking fragments of adjacent page columns into the left and right
  padding; columns are now clipped to the reading area.
- Removed the custom-editor reading surface and multi-view progress sync. Keeping the same book
  open in both the editor and the sidebar could make the sidebar jump pages and fight over
  progress; FishPane is now sidebar-only. `Open in Editor` and the custom editor providers are
  gone; open books from the bookshelf, Explorer context menu, or `Open in Sidebar`.
- Fixed the bookshelf "Add Library Folder" title button showing no icon (invalid codicon
  `folder-add` replaced with `new-folder`).
- Fixed table-of-contents entries overlapping when a book has many chapters (TOC items no longer
  shrink inside the scrolling list).
- PDF is intentionally not supported: it is a fixed-layout format that does not fit the narrow
  sidebar, and VS Code's built-in PDF viewer already covers editor-tab reading; omitting pdf.js
  also keeps the extension lightweight. See README "Why no PDF support?".
