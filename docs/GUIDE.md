# FishPane user guide

[Overview](../README.md) · [中文](GUIDE.zh-CN.md)

## Open a book or pick up where you left off

Right-click an EPUB, TXT or Markdown file in Explorer and choose **FishPane: Open in Sidebar**. For files outside the workspace, run **FishPane: Open File...** from the Command Palette.

Click the fish tail in the Activity Bar to return to FishPane. On the welcome screen, **Continue reading** opens the most recent book that’s still available, even if you never added it to the bookshelf.

If a book won’t open, choose **Bookshelf** or **Open file** on the error screen to read something else. Once you’ve fixed the file, choose **Try again**.

## Bookshelf

The current book is pinned first. Press `Ctrl+F` to filter titles, then `Enter` to open the first match.

Open **Bookshelf** from the welcome screen or click the bookshelf icon at the bottom of the reader. Choose **Add book** for a single file or **Add folder** for a collection. After adding files to a folder on disk, click **Refresh** to scan it again.

FishPane scans up to six levels deep and lists up to 2,000 books. It skips hidden folders, `node_modules` and `__pycache__`.

### Move a book

If you move a book you added by hand, it may appear as **Missing**. Choose **Relocate** and select the file in its new location to keep your place, bookmarks and settings.

### Remove books

For one book, open the **…** menu next to its title and choose **Remove**. For several, choose **Manage** and filter by title.

**Select visible** and **Clear visible** apply only to titles that match the current filter. Changing the filter keeps earlier selections. Refreshing clears the selection for any book that’s no longer on the shelf.

Check the total before you confirm. **Removal clears progress, bookmarks and settings for every selected book**, including those hidden by the filter. The files stay on disk. You can add them again with **Add book**.

## Find a passage

- **Contents** highlights the current chapter. Type part of a title to narrow the list. Press `Esc` to close the contents or bookshelf and return to the button that opened it.
- **Search** the text with `Ctrl+F`. Typing keeps your place. Select with `↑` or `↓`, then press `Enter` or click a result to jump. Press `Esc` to cancel, or `Backspace` after a jump to return. The panel lists up to 200 matches. Closing it clears the search highlights in EPUB books.
- **Bookmarks** mark places you want to revisit. Click the bookmark icon at the bottom to save your place. Each entry shows the chapter and reading progress. Select an entry to jump back or remove it from the list.
- **Progress** shows how far you’ve read in the chapter and the book. Drag the bar to jump across chapters. Under **Aa → Layout → Progress display**, you can hide either percentage. For EPUB, FishPane estimates chapter progress from the positions in the table of contents.

## Appearance

Click **Aa** at the top of the reader. Changes apply to the current book. Use the reset button beside a setting to restore its default, or choose **Use global settings** to reset the whole book.

Choose **Set as global default** to use the current appearance for other books. This updates `fishpane.appearance` in VS Code’s user settings. The current book now follows those defaults. Other books keep any settings you’ve changed individually.

| Setting | Options |
| --- | --- |
| Theme | VS Code, Paper, Sepia, Eye care, Night or custom text and background colors |
| Font | Default, serif, sans serif, Kai, FangSong, monospace or an installed font |
| Font size and line height | 10–48 px and 1.2–2.6 times the font size |
| Letter and paragraph spacing | −0.05–0.3 em and 0–3 em |
| Reading width and page margin | 320–1400 px and 0–120 px |
| Alignment | Start, justified, centered, left or right |

Switch between **Paginated** and **Scrolled** under **Layout**. FishPane saves this choice for each book.

### Use an installed font

The default font follows the VS Code interface. To pick another, open **Aa → Theme → Installed font** and choose **Load installed fonts**. If the list is unavailable, type the font family name directly.

FishPane doesn’t bundle fonts. For Chinese text, try LXGW WenKai, Noto Serif SC or Noto Sans SC. For a fixed-width font, try Sarasa Mono SC, JetBrains Mono or Fira Code.

## TXT

Plain text opens in pages by default. FishPane detects UTF-8, UTF-16 LE/BE and GB18030. If the text looks garbled, open **… → Text encoding** and choose an encoding manually. Big5 and Shift_JIS are also available.

FishPane recognizes headings such as “Chapter 1”, “Part II” and “第一章”. If your book uses titles like “001 North of the Lighthouse”, try this rule in VS Code’s `settings.json`.

```json
{
  "fishpane.txtChapterPattern": "^[0-9]{3} +.+$"
}
```

This treats a line starting with three digits, one or more spaces and a title as a chapter heading. It replaces the built-in rules for all TXT files. Clear the setting to bring them back.

## EPUB

FishPane uses the book’s own table of contents and saves your place with an EPUB Canonical Fragment Identifier (CFI). After following a footnote or internal link, press `Backspace` to return. Click an illustration to enlarge it, then press `Esc` or click outside it to close.

You can change the book’s styling in **Aa**. FishPane can’t open DRM-protected books.

## Markdown

Headings form the table of contents. FishPane displays tables, task lists, quotes, inline code, code blocks and local images. Click an image to enlarge it. External links open in your system’s default application.

## Shortcuts

| Action | Keys |
| --- | --- |
| Next page | `→`, `↓`, `Space`, `PageDown` |
| Previous page | `←`, `↑`, `Shift+Space`, `PageUp` |
| Go back / forward | `Backspace` / `Shift+Backspace` |
| Search the book | `Ctrl+F` |
| Switch between FishPane and Explorer (Dive mode) | `Alt+Shift+H` |
| Close a panel or image, or switch to Explorer if none is open | `Esc` |
| Show shortcuts | `?` |

In paginated mode, you can also turn pages with the mouse wheel or click the left or right third of the page. Paging keys pause while you’re typing in a field, selecting text, using a panel or holding `Ctrl`, `Meta` or `Alt`.

Search for `FishPane:` in the Command Palette to find commands for the bookshelf, reader focus, page turns and navigation history. Search for the same prefix in Keyboard Shortcuts to assign your own keys.

## Settings

| VS Code setting | What it controls |
| --- | --- |
| `fishpane.libraryFolders` | Folders to scan for books |
| `fishpane.appearance` | Default colors, fonts and layout |
| `fishpane.navigation` | Wheel direction, sensitivity and delay, plus switches for wheel and click navigation |
| `fishpane.txtChapterPattern` | [Custom heading rule for TXT files](#txt) |
| `fishpane.language` | `auto` follows VS Code. Choose `zh-CN` or `en` to set the language yourself. |

## Files and privacy

FishPane reads local files you open and books in your library folders. VS Code stores your place, bookmarks, appearance, TXT encoding and layout locally. FishPane leaves the originals untouched, makes no network requests and collects no telemetry.

## Development and testing

Use Node 24 and pnpm 12. Run these commands from the project root.

```sh
corepack pnpm typecheck
corepack pnpm test
corepack pnpm build
corepack pnpm package
```

- Run `corepack pnpm dev:webview` and open `webview/dev.html`. Append `?lang=en` for English or `?format=md` for Markdown.
- After building, run `node tests/browser/sidebar.mjs` with Python 3 and Playwright Chromium. If Playwright is outside the project, set `PLAYWRIGHT_PATH` to its module directory. The tests use local books and simulate the VS Code message bridge.
- Run `corepack pnpm test:integration` in an environment with a graphical VS Code session.

The extension host lives in `src/extension`, the message protocol and configuration in `src/shared`, and the reader and format engines in `webview/src`. Tests live in `tests/unit` and `tests/integration`.

A Web Worker decodes TXT files and detects chapters. Opening a book at the beginning renders up to 240 blocks. As you read, FishPane loads more on demand and keeps at most 720 blocks in the DOM. EPUB uses `foliate-js`. For Markdown, `markdown-it` renders the text and `DOMPurify` strips scripts, styles, iframes and forms.
