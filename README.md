# FishPane Reader

## 中文简介

FishPane 是一个轻量、侧边栏优先的 VS Code 电子书阅读器，支持 **EPUB、TXT 和 Markdown**。

它只在侧边栏提供一个独立的阅读界面：不注册自定义编辑器，不改变 VS Code 打开文件的默认行为，用户仍然可以照常用编辑器打开和编辑 `.txt`、`.md` 等文件。FishPane 的阅读进度、外观和编码按书独立保存在 VS Code 全局状态中，和编辑器里的操作互不干扰。所有功能完全本地运行：无账号、无遥测、无网络请求、无 TTS、无翻译、无云同步，打开或阅读书籍从不修改原文件。

主要功能：

- **书架**：扫描书库目录、手动添加书籍、显示阅读进度、检测并重新定位缺失文件。
- **TXT**：UTF-8/UTF-16/GB18030/Big5/Shift_JIS 编码自动识别与手动切换，内置或自定义章节正则，长文本分块加载。
- **Markdown**：GFM 渲染并做安全净化，标题生成目录，支持表格、任务列表、代码块、本地图片和灯箱。
- **EPUB**：foliate-js 渲染，CFI 位置恢复，目录、内部链接、图片灯箱、外观覆盖和 DRM/加密错误提示。
- **阅读体验**：分页/滚动布局、目录抽屉（搜索过滤和当前章节高亮）、可拖动进度条、前进后退历史、图片灯箱、潜水模式、快捷键帮助。
- **外观**：6 种主题、字体族、字号、行高、字距、段距、阅读宽度、页边距和对齐方式，支持按书字段级覆盖。
- **导航**：可配置滚轮翻页、左右点击分区翻页、键盘翻页，以及可在 VS Code 键位设置中绑定的宿主命令。
- **本地化与隐私**：中英文界面，跟随 VS Code 或手动切换；全部离线，Webview 启用 CSP 和内容净化。

## English Overview

FishPane is a lightweight, sidebar-first ebook reader for VS Code supporting **EPUB, TXT and Markdown**.

It provides a dedicated reading pane in the sidebar and nothing else: it registers no custom editors and does not change VS Code's default behavior for opening files, so you can keep using normal editors for `.txt`, `.md` and other files. FishPane stores reading progress, appearance and encoding per book in VS Code global state, independently of anything you do in the editor. Everything runs fully locally: no accounts, telemetry, network requests, TTS, translation or cloud sync, and opening or reading a book never modifies the file.

Key features:

- **Bookshelf**: scan library folders, add individual books, show reading progress, and detect/relocate missing files.
- **TXT**: UTF-8/UTF-16/GB18030/Big5/Shift_JIS decoding with auto-detection and manual override, built-in or custom chapter regex, progressive chunked mounting for long texts.
- **Markdown**: GFM rendering with sanitization, heading table of contents, tables, task lists, code blocks, local images and lightbox.
- **EPUB**: foliate-js rendering, CFI position restore, table of contents, internal links, image lightbox, appearance overrides and explicit DRM/encrypted-book errors.
- **Reading UX**: paginated/scrolled layout, TOC drawer with filtering and current-chapter highlight, draggable progress bar, back/forward history, image lightbox, dive mode and shortcut help.
- **Appearance**: 6 themes, font family, size, line height, letter spacing, paragraph spacing, reading width, page margin and alignment, with per-book field overrides.
- **Navigation**: configurable wheel paging, click-zone paging, keyboard shortcuts and host commands that can be bound in VS Code Keyboard Shortcuts.
- **Localization & privacy**: English and Simplified Chinese UI following VS Code or a manual setting; fully offline with CSP and content sanitization in the webview.

## 详细功能 / Detailed Features

### 中文

**定位与入口**

- 活动栏新增 FishPane 容器，包含“书架”（TreeView）和“阅读”（WebviewView）两个视图。
- 阅读只在侧边栏进行，不注册任何自定义编辑器，不接管 `.epub`、`.txt`、`.md` 的默认打开方式。
- 打开书籍：点击书架条目、在资源管理器右键支持的文件选择“在侧边栏打开”，或使用命令 `FishPane: Open in Sidebar` / `Open File...`。
- 独立保存进度：每本书的阅读位置、外观覆盖、TXT 编码和分页/滚动模式保存在 VS Code `globalState`，与编辑器独立。

**书架**

- 递归扫描 `fishpane.libraryFolders`（最大深度 6，最多 2000 本，跳过隐藏目录、`node_modules` 和 `__pycache__`）。
- 支持手动添加单个书籍；显示书名、格式和阅读进度百分比；提供刷新按钮。
- 手动导入的书可以“从书架移除”；从扫描目录发现的书籍不显示该菜单项。
- 手动导入的文件被移动或删除后标记为“文件缺失”，可“重新定位书籍”（保留进度和设置）或移除。

**TXT**

- 自动识别 UTF-8（含 BOM）、UTF-16 LE/BE、GB18030，解码失败时回退；可在菜单里手动切换 UTF-8、GB18030、UTF-16、Big5、Shift_JIS。
- 内置中英文章节标题规则（第X章/回/节等、Chapter/Part 等），可用 `fishpane.txtChapterPattern` 覆盖。
- 长文本按 240 个块分批挂载，靠近末尾时自动加载后续块。

**Markdown**

- `markdown-it` 渲染 GFM，`DOMPurify` 清洗 HTML，禁用脚本、样式、iframe、表单等危险标签和属性。
- 标题层级生成目录；支持表格、任务列表、代码块、引用、行内代码、外部链接和本地图片。
- 点击图片打开灯箱；外部链接交给系统打开。

**EPUB**

- 基于 `foliate-js` 渲染，目录来自书籍导航文档。
- 使用 CFI 恢复位置；支持章节内链接/脚注跳转和历史记录。
- 外观设置覆盖书内样式；明确提示损坏文件和 DRM/加密书籍，不尝试绕过。

**阅读体验**

- 分页模式（CSS 多列 + 平移）和滚动模式可随时切换，按书记住选择。
- 目录抽屉支持关键词过滤、当前章节高亮和点击跳转；`Esc` 或点击遮罩关闭。
- 底部进度条显示当前章节、百分比、页码（分页模式下），可拖动跨章节跳转。
- 跳转历史支持后退/前进；图片灯箱支持点击遮罩或 `Esc` 关闭。
- 潜水模式用空白遮罩隐藏正文，不改变阅读位置；快捷键帮助展示全部按键。

**外观**

- 主题：跟随 VS Code、纸色、米黄、护眼绿、夜间、自定义前景/背景色。
- 排版：系统/衬线/无衬线/等宽/自定义字体，字号 10–48，行高 1.2–2.6，字距 -0.05–0.3em，段距 0–3em，阅读宽度 320–1400，页边距 0–120，对齐方式 start/justify/center/left/right。
- 每项可设为按书覆盖或跟随全局；覆盖值防抖写入并跨重开保留；提供恢复默认。

**导航与快捷键**

| 操作 | 输入 |
| --- | --- |
| 下一页 / 上一页 | `→` `↓` `Space` `PageDown` / `←` `↑` `Shift+Space` `PageUp` |
| 历史后退 / 前进 | `Backspace` / `Shift+Backspace` |
| 切换潜水 | `Esc`（无浮层时）或 `Alt+Shift+H` |
| 快捷键帮助 | `?` |
| 滚轮翻页 | 分页模式下滚轮（方向、阈值、冷却、开关可调） |
| 点击翻页 | 阅读区左右三分之一（可关闭） |

- 输入框聚焦、选中文字、浮层打开或带 `Ctrl`/`Meta`/`Alt` 时，翻页快捷键不触发。
- 滚轮翻页支持累计阈值和冷却时间，可选反转方向或关闭。

**命令**（命令面板中位于 `FishPane:` 下）

- `Open File...`、`Add Book...`、`Add Library Folder...`、`Refresh Bookshelf`、`Remove from Bookshelf`、`Relocate Book`
- `Open in Sidebar`、`Focus Reader`
- `Next Page`、`Previous Page`、`Toggle Paginated / Scrolled`、`Toggle Dive`、`Go Back`、`Go Forward`

翻页和历史命令不占用冲突的默认键位，可在“键盘快捷方式”里自行绑定。

**设置**

- `fishpane.libraryFolders`：扫描书籍的目录列表。
- `fishpane.appearance`：默认主题与排版。
- `fishpane.navigation`：滚轮开关/方向/阈值/冷却、点击分区开关。
- `fishpane.txtChapterPattern`：TXT 章节标题正则覆盖。
- `fishpane.language`：`auto`、`zh-CN` 或 `en`。

**为什么只有侧边栏**

- 之前同时提供自定义编辑器，同一本书在两个视图打开时会互相覆盖进度并导致自动跳页。
- FishPane 的定位只是提供一个侧边阅读能力，编辑器本身已有更好的文本阅读/编辑体验；去掉自定义编辑器后也不会影响用户正常用编辑器打开文件。

**为什么不支持 PDF**

- PDF 是固定版式，在窄侧边栏中要么整页过小、要么需要频繁平移缩放，阅读体验差。
- VS Code 内置 PDF 阅读器已覆盖编辑器标签页场景；不打包 pdf.js 还能省下约 1.8MB 资源，保持扩展轻量。
- 可回流排版的 EPUB、TXT、Markdown 才适合任意宽度的侧边栏。

**开发与测试**

- Node 24（`.nvmrc`），pnpm 12（推荐 `corepack pnpm`）。
- 常用命令：`corepack pnpm typecheck`、`corepack pnpm test`、`corepack pnpm build`、`corepack pnpm package`、`corepack pnpm test:integration`（需要图形化 VS Code）。
- 浏览器预览：`corepack pnpm dev:webview` 打开 `webview/dev.html`，可用 `?lang=en`、`?format=md` 调试界面和 Markdown 渲染。
- 项目结构：`src/extension`（宿主、提供器、存储、会话）、`src/shared`（协议、类型、配置）、`webview/src`（Vue 阅读器与格式引擎）、`tests/unit`、`tests/integration`。

**隐私**

- 只读取用户打开的本地文件或配置的书库目录中的文件。
- 不发网络请求、不收集遥测、不修改书籍文件；临时对象 URL 在关闭书籍时清理。

### English

**Positioning & entry points**

- Adds a FishPane container to the Activity Bar with "Bookshelf" (TreeView) and "Reader" (WebviewView) views.
- Reading happens only in the sidebar. No custom editors are registered, so VS Code's default behavior for opening `.epub`, `.txt` and `.md` files is unchanged.
- Open a book by clicking a bookshelf item, right-clicking a supported file in Explorer and choosing "Open in Sidebar", or via `FishPane: Open in Sidebar` / `Open File...`.
- Reading progress, appearance overrides, TXT encoding and flow mode are stored per book in VS Code `globalState`, independent of the editor.

**Bookshelf**

- Recursively scans `fishpane.libraryFolders` (max depth 6, max 2000 books; skips hidden folders, `node_modules` and `__pycache__`).
- Supports manually added books; shows title, format and progress percentage; has a refresh action.
- Only manually imported books offer "Remove from Bookshelf"; books discovered by folder scanning do not.
- Missing imported files are marked as missing and can be relocated (keeping progress and settings) or removed.

**TXT**

- Auto-detects UTF-8 (with BOM), UTF-16 LE/BE and GB18030 with fallback; manual switch to UTF-8, GB18030, UTF-16, Big5 or Shift_JIS.
- Built-in Chinese/English chapter-heading rules; override with `fishpane.txtChapterPattern`.
- Long texts mount in chunks of 240 blocks and load more as you approach the end.

**Markdown**

- Renders GFM with `markdown-it` and sanitizes with `DOMPurify`; forbidden tags/attributes include scripts, styles, iframes and forms.
- Heading hierarchy builds the table of contents; supports tables, task lists, code blocks, quotes, inline code, external links and local images.
- Click an image to open the lightbox; external links open through the system.

**EPUB**

- Rendered with `foliate-js`; table of contents comes from the book's navigation document.
- Restores position with CFI; supports internal links/footnotes and history.
- Appearance settings override book styles; damaged files and DRM/encrypted books show explicit errors without bypassing protection.

**Reading UX**

- Paginated (CSS columns + transform) and scrolled layouts, switchable at any time and remembered per book.
- TOC drawer with filtering, current-chapter highlight and click-to-jump; closes with `Esc` or backdrop click.
- Bottom progress bar shows chapter, percentage and page number (paginated mode); draggable for cross-chapter seeking.
- Jump history back/forward; image lightbox closes via backdrop or `Esc`.
- Dive mode hides content behind a blank overlay without changing position; shortcut help lists all keys.

**Appearance**

- Themes: follow VS Code, Paper, Sepia, Eye-care, Night, or custom foreground/background.
- Typography: system/serif/sans/mono/custom font, size 10–48, line height 1.2–2.6, letter spacing -0.05–0.3em, paragraph spacing 0–3em, reading width 320–1400, page margin 0–120, alignment start/justify/center/left/right.
- Each field can follow the global setting or override per book; overrides are debounced, persisted and survive restarts; reset-to-default is available.

**Navigation & keyboard**

- Arrow keys / `Space` / `PageUp` / `PageDown` page in paginated mode; `Backspace` / `Shift+Backspace` navigate history.
- `Esc` toggles dive when no overlay is open; `Alt+Shift+H` is the default dive keybinding; `?` opens shortcut help.
- Wheel paging in paginated mode with configurable direction, threshold, cooldown and on/off switch.
- Click the left/right third of the reading area to flip pages (configurable).
- Paging keys are ignored in inputs, when text is selected, while an overlay is open, or with `Ctrl`/`Meta`/`Alt`.

**Commands** (under `FishPane:` in the Command Palette)

- `Open File...`, `Add Book...`, `Add Library Folder...`, `Refresh Bookshelf`, `Remove from Bookshelf`, `Relocate Book`
- `Open in Sidebar`, `Focus Reader`
- `Next Page`, `Previous Page`, `Toggle Paginated / Scrolled`, `Toggle Dive`, `Go Back`, `Go Forward`

**Settings**

- `fishpane.libraryFolders`: folders scanned for books.
- `fishpane.appearance`: default theme and typography.
- `fishpane.navigation`: wheel and click-zone preferences.
- `fishpane.txtChapterPattern`: optional TXT chapter heading regex.
- `fishpane.language`: `auto`, `zh-CN` or `en`.

**Why sidebar-only**

- The earlier custom-editor surface caused progress conflicts and page jumping when the same book was open in two views.
- FishPane is meant to add a side reading pane; VS Code's normal editor already handles editing and text reading, and removing custom editors leaves default file opening untouched.

**Why no PDF support**

- PDF is fixed-layout: in a narrow sidebar pages are either tiny or require constant panning/zooming.
- VS Code's built-in PDF viewer already covers editor-tab reading, and dropping pdf.js removes ~1.8 MB of bundled assets to keep the extension lightweight.
- Reflowable EPUB, TXT and Markdown fit any sidebar width.

**Development & testing**

- Node 24 (`.nvmrc`), pnpm 12 (`corepack pnpm` recommended).
- Scripts: `corepack pnpm typecheck`, `corepack pnpm test`, `corepack pnpm build`, `corepack pnpm package`, `corepack pnpm test:integration` (requires a graphical VS Code).
- Browser preview: `corepack pnpm dev:webview` opens `webview/dev.html`; use `?lang=en` or `?format=md` to test UI and Markdown rendering.
- Layout: `src/extension` (host, providers, storage, session), `src/shared` (protocol, types, config), `webview/src` (Vue reader and format engines), `tests/unit`, `tests/integration`.

**Privacy**

- Reads only local files you open or that live in configured library folders.
- Makes no network requests, collects no telemetry and never modifies book files; temporary object URLs are cleaned up when a book closes.

## 开源协议 / License

FishPane is released under the [MIT License](LICENSE).

Bundled third-party licenses are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

感谢 / Thanks to the maintainers of [foliate-js](https://github.com/johnfactotum/foliate-js),
[markdown-it](https://github.com/markdown-it/markdown-it),
[DOMPurify](https://github.com/cure53/DOMPurify), and [Vue](https://github.com/vuejs/core).
