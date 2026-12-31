# FishPane Reader

When work slows down, open a book and wander off for a page or two.

[Install from Marketplace](https://marketplace.visualstudio.com/items?itemName=fishpane.fishpane) · [Download VSIX](https://github.com/Echolaris/FishPane/releases/latest) · [User guide](docs/GUIDE.md) · [中文介绍](README.zh-CN.md)

![Letters from the Tide open in the sidebar beside a TypeScript file](docs/media/tide/reading-en.png)

## Open a book

Right-click an EPUB, TXT or Markdown file in Explorer and choose **FishPane: Open in Sidebar**. For books outside your workspace, run **FishPane: Open File...** from the Command Palette.

Press `Space` to turn the page. To scroll instead, choose **Aa → Layout → Scrolled**.

![Opening a book, changing the theme, searching for a passage and switching back to Explorer](docs/media/tide/demo.gif)

## Bookshelf and reading settings

Click the bookshelf at the bottom of the sidebar to switch books. If you keep your books in one place, choose **Add folder** to bring them all in at once.

| Bookshelf | Contents |
| --- | --- |
| ![Local books and reading progress](docs/media/shelf.png) | ![A searchable chapter list with the current chapter highlighted](docs/media/contents.png) |
| **Appearance** | **Full-text search** |
| ![Theme and font choices for one book](docs/media/appearance.png) | ![Four matches for the Chinese word for nautical chart](docs/media/search.png) |

Each book can have its own font and colors. Press `Ctrl+F` to search the text and click a match to jump to that passage.

The screenshots show the Chinese interface. Set `fishpane.language` to `en` for English.

## File formats and privacy

If a TXT file looks garbled, try changing the encoding. If the contents list misses a chapter, you can [change how FishPane recognizes headings](docs/GUIDE.md#txt).

In EPUB books, you can follow internal links and click illustrations to enlarge them. FishPane can’t open books with DRM. Markdown supports tables, task lists, code blocks and local images.

**Why no PDF support?** A full page is hard to read at sidebar width. Zooming in means scrolling sideways to finish each line.

FishPane saves your place and bookmarks locally without changing the original file. It works offline, requires no account and collects no telemetry.

## Installation

In VS Code 1.88 or later, search Extensions for `@id:fishpane.fishpane` and select **Install**. If you already have the VSIX, open the **…** menu in Extensions and choose **Install from VSIX...**.

Press `?` in the reader for shortcuts or see the [user guide](docs/GUIDE.md).

[Changelog](CHANGELOG.md) · [Report an issue](https://github.com/Echolaris/FishPane/issues) · [MIT license](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)
