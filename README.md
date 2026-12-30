# FishPane Reader

When work slows down, open a book and wander off for a page or two.

[Install from Marketplace](https://marketplace.visualstudio.com/items?itemName=fishpane.fishpane) · [Download VSIX](https://github.com/Echolaris/FishPane/releases/latest) · [User guide](docs/GUIDE.md) · [中文介绍](README.zh-CN.md)

![Letters from the Tide open in the sidebar beside a TypeScript file](docs/media/reading-en.png)

## Open a book

Right-click a file in Explorer and choose **FishPane: Open in Sidebar**. If your books live outside the workspace, run **FishPane: Open File...** from the Command Palette.

Press `Space` to turn the page. If you prefer to scroll, open **Aa → Layout** at the top of the reader. The bookshelf icon at the bottom lets you switch books.

![Opening a book, changing the theme, searching for a passage and switching back to Explorer](docs/media/demo.gif)

The demo is in Chinese. FishPane uses Chinese when VS Code is set to Chinese and English otherwise. You can override this with `fishpane.language`.

| Bookshelf | Contents |
| --- | --- |
| ![Local books and reading progress](docs/media/shelf.png) | ![A searchable chapter list with the current chapter highlighted](docs/media/contents.png) |
| Add a single book or a whole folder. Filter by title and remove several books from the shelf at once. The files stay on disk. | FishPane picks out chapter titles in plain text, uses the book’s own contents for EPUB and builds an outline from Markdown headings. |
| **Appearance** | **Full-text search** |
| ![Theme and font choices for one book](docs/media/appearance.png) | ![Four matches for the Chinese word for nautical chart](docs/media/search.png) |
| Use a large serif font for a novel and keep your notes in the editor’s color scheme. Each book remembers its own settings. | Press `Ctrl+F` and type a few words you remember. Click a match to read the passage in context, or bookmark it for later. |

## File formats

If a TXT file opens with garbled characters, try changing the encoding. Options include GB18030, Big5 and Shift_JIS. You can also [adjust how FishPane recognizes chapter titles](docs/GUIDE.md#txt).

In EPUB books, you can follow internal links and click illustrations to enlarge them. Books with DRM won’t open. Markdown supports local images, tables, task lists and code blocks.

**Why no PDF support?** A fixed page shrunk to the width of a sidebar is hard to read. Zoom in and you end up panning sideways on every line.

## Privacy

FishPane saves progress and bookmarks locally, separate from your books. It leaves the original files untouched, makes no network requests and collects no telemetry. You don’t need an account.

## Installation

In VS Code 1.88 or later, search Extensions for `@id:fishpane.fishpane` and select **Install**. If you’ve downloaded the VSIX, choose **Install from VSIX...** from the **…** menu in Extensions.

Press `?` in the reader for shortcuts. The [user guide](docs/GUIDE.md) covers settings and development.

[Changelog](CHANGELOG.md) · [Report an issue](https://github.com/Echolaris/FishPane/issues) · [MIT license](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)
