# FishPane Reader

Read **EPUB, TXT and Markdown** in the VS Code sidebar while your code stays in view. FishPane remembers where you stopped and how you like each book to look.

在 VS Code 侧边栏离线读书，自动记住每本书的进度和排版。[中文介绍与安装](README.zh-CN.md) · [中文使用指南](docs/GUIDE.zh-CN.md)

[Install from Marketplace](https://marketplace.visualstudio.com/items?itemName=fishpane.fishpane) · [Download VSIX](https://github.com/Echolaris/FishPane/releases/latest) · [User guide](docs/GUIDE.md)

![Letters from the Tide open in FishPane alongside a TypeScript file in a light theme](docs/media/reading-en.png)

## Open your first book

1. In VS Code 1.88 or later, open Extensions and search for `@id:fishpane.fishpane`. Select **Install**.
2. Right-click a local book in Explorer and choose **FishPane: Open in Sidebar**. For files outside your workspace, run **FishPane: Open File...** from the Command Palette.
3. Press `Space` to turn the page. Press `Alt+Shift+H` to switch to Explorer and again to pick up where you left off.

**Offline by design.** FishPane needs no account, makes no network requests, collects no telemetry and leaves your original files untouched.

## From the bookshelf to the next chapter

Open a book, turn the page, check the contents, try the paper theme and search the text. The demo uses the Chinese interface. Set `fishpane.language` to `en` for English.

![FishPane walkthrough ending with a switch back to Explorer](docs/media/demo.gif)

| Bookshelf | Contents |
| --- | --- |
| ![Local Markdown, EPUB and TXT files with reading progress](docs/media/shelf.png) | ![Chapter list with the current chapter highlighted](docs/media/contents.png) |
| Add a folder or individual books. Filter titles and manage several books at once. | Jump through EPUB chapters, Markdown headings or chapters detected in TXT files. |
| **Appearance** | **Full-text search** |
| ![Theme swatches and font options for the current book](docs/media/appearance.png) | ![Four matches for 海图 with surrounding text](docs/media/search.png) |
| Choose a font, theme and layout for each book. Switch between pages and scrolling. | Press `Ctrl+F` to find a passage. Save a bookmark to return to it later. |

## Reading tips

- **TXT** — If the text looks garbled, switch encoding manually. GB18030, Big5 and Shift_JIS are among the options.
- **EPUB** — Follow internal links and enlarge illustrations. DRM-protected books are unsupported.
- **Markdown** — Browse local notes with tables, task lists, code blocks and images.
- **Why no PDF support?** Fixed pages are hard to read in a narrow sidebar. FishPane focuses on formats that reflow as you resize the pane.

Press `?` in the reader for shortcuts. See the [user guide](docs/GUIDE.md) for settings, chapter rules and development instructions.

[Changelog](CHANGELOG.md) · [Report an issue](https://github.com/Echolaris/FishPane/issues) · [MIT license](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)
