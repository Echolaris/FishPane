# FishPane Reader

## 中文简介

FishPane 是一个在 VS Code 侧边栏阅读 **EPUB、TXT 和 Markdown** 书籍的轻量插件。

它可以扫描本地书库、管理书籍并记住每本书的阅读进度和外观设置，在侧边栏中提供完整的阅读体验。书籍仍可照常在 VS Code 编辑器中打开，FishPane 的进度与设置独立保存。所有功能完全本地运行，不需要账号或联网，也不会修改书籍原文件。

主要功能：

- **书架**：页脚工具栏里的书架抽屉，可扫描书库目录、手动添加书籍、查看进度、移除书籍，以及检测并重新定位缺失文件。
- **TXT**：UTF-8/UTF-16/GB18030/Big5/Shift_JIS 编码自动识别与手动切换，内置或自定义章节正则；解析在 Web Worker 中后台进行，首屏优先显示，长文本按需分块加载；默认使用分页模式，可手动切换为滚动。
- **Markdown**：GFM 渲染并做安全净化，标题生成目录，支持表格、任务列表、代码块、本地图片和灯箱。
- **EPUB**：foliate-js 渲染，CFI 位置恢复，目录、内部链接、图片灯箱、外观覆盖和 DRM/加密错误提示。
- **阅读体验**：分页/滚动布局、目录抽屉（搜索过滤和当前章节高亮）、正文全文搜索（`Ctrl+F`）、书签、继续阅读、可拖动进度条（全局百分比/本章百分比可分别开关）、前进后退历史、图片灯箱、潜水模式（收起阅读界面并切换到资源管理器）、快捷键帮助。
- **外观**：6 种主题，内置默认、宋体、黑体、楷体、仿宋、等宽等字体预设，也可从本机已安装字体中选择；字号、行高、字距、段距、阅读宽度、页边距和对齐方式，支持按书字段级覆盖。
- **导航**：可配置滚轮翻页、左右点击分区翻页、键盘翻页，以及可在 VS Code 键位设置中绑定的宿主命令。
- **本地化与隐私**：中英文界面，跟随 VS Code 或手动切换；全部离线，Webview 启用 CSP 和内容净化。

## English Overview

FishPane is a lightweight VS Code extension for reading **EPUB, TXT and Markdown** books in the sidebar.

It scans local library folders, manages your books, remembers reading progress and appearance settings for each book, and provides a full reading experience in the sidebar. Books can still be opened in VS Code's normal editors, and FishPane keeps its own progress and settings separately. Everything runs locally with no account or network required, and your book files are never modified.

Key features:

- **Bookshelf**: a drawer in the footer bar for scanning library folders, adding books, viewing progress, removing books, and detecting/relocating missing files.
- **TXT**: UTF-8/UTF-16/GB18030/Big5/Shift_JIS decoding with auto-detection and manual override, built-in or custom chapter regex; decoding and parsing run in a Web Worker, the first page appears immediately, and long texts load in chunks on demand; paginated is the default and scrolled is available under Appearance → Layout.
- **Markdown**: GFM rendering with sanitization, heading table of contents, tables, task lists, code blocks, local images and lightbox.
- **EPUB**: foliate-js rendering, CFI position restore, table of contents, internal links, image lightbox, appearance overrides and explicit DRM/encrypted-book errors.
- **Reading UX**: paginated/scrolled layout, TOC drawer with filtering and current-chapter highlight, full-text search (`Ctrl+F`), bookmarks, continue reading, draggable progress bar (overall percentage and chapter percentage can be toggled separately), back/forward history, image lightbox, dive mode (switches the sidebar to Explorer) and shortcut help.
- **Appearance**: 6 themes, built-in font presets (default, serif/Song, sans/Hei, Kai, FangSong, monospace) plus a picker for fonts installed on your computer, size, line height, letter spacing, paragraph spacing, reading width, page margin and alignment, with per-book field overrides.
- **Navigation**: configurable wheel paging, click-zone paging, keyboard shortcuts and host commands that can be bound in VS Code Keyboard Shortcuts.
- **Localization & privacy**: English and Simplified Chinese UI following VS Code or a manual setting; fully offline with CSP and content sanitization in the webview.

## 详细功能 / Detailed Features

### 中文

**入口与进度**

- 活动栏的 FishPane 容器只有一个阅读视图（侧边栏标题显示为 FishPane），占满侧边栏高度；书架不再作为常驻视图，而是从页脚的书架按钮（或空状态里的“书架”链接）打开抽屉，选中书籍后自动关闭。
- 打开书籍：在书架抽屉中点击条目、在资源管理器右键支持的文件选择“在侧边栏打开”，或使用命令 `FishPane: Open in Sidebar` / `Open File...`。
- 每本书的阅读位置、外观覆盖、TXT 编码和分页/滚动模式保存在 VS Code `globalState`，重新打开自动恢复。
- 支持 EPUB、TXT 和 Markdown 三种格式；文件仍可照常在 VS Code 编辑器中打开和编辑。

**书架**

- 书架抽屉提供刷新、添加书籍、添加目录三个按钮。
- 递归扫描 `fishpane.libraryFolders`（最大深度 6，最多 2000 本，跳过隐藏目录、`node_modules` 和 `__pycache__`）。
- 支持手动添加单个书籍；显示书名、格式和阅读进度百分比。
- 在书籍右侧的“更多”菜单中选择“移除”，可隐藏该书并清理其阅读进度和按书设置；被移除的书可通过“添加书籍”重新加入。
- 点击“批量管理”，按书名筛选后可全选或取消选择当前可见项。筛选不会清空已选项，刷新会剔除已不在书架上的条目。确认前请核对总数，移除会清除所选书的进度、书签和按书设置，原文件保留。
- 手动导入的文件被移动或删除后标记为“文件缺失”，可“重新定位书籍”（保留进度和设置）或移除。

**TXT**

- 自动识别 UTF-8（含 BOM）、UTF-16 LE/BE、GB18030，解码失败时回退；可在菜单里手动切换 UTF-8、GB18030、UTF-16、Big5、Shift_JIS。
- 内置中英文章节标题规则（第X章/回/节等、Chapter/Part 等），可用 `fishpane.txtChapterPattern` 覆盖。
- 解码和章节解析在 Web Worker 中执行，从头打开时首屏挂载至多 240 个块，阅读时最多挂载 720 个块，后续块在翻页或滚动接近末尾时按需加载；所有 TXT 默认使用分页模式，可在“外观 → 布局”标签页切换为滚动。

**Markdown**

- `markdown-it` 渲染 GFM，`DOMPurify` 清洗 HTML，禁用脚本、样式、iframe、表单等危险标签和属性。
- 标题层级生成目录；支持表格、任务列表、代码块、引用、行内代码、外部链接和本地图片。
- 点击图片打开灯箱；外部链接交给系统打开。

**EPUB**

- 基于 `foliate-js` 渲染，目录来自书籍导航文档。
- 使用 CFI 恢复位置；支持章节内链接/脚注跳转和历史记录。
- 外观设置覆盖书内样式；对损坏文件和 DRM/加密书籍给出明确提示。

**阅读体验**

- 分页模式（CSS 多列 + 平移）和滚动模式在“外观 → 布局”标签页中切换，按书记住选择；页眉不提供该开关。
- 目录抽屉支持关键词过滤、当前章节高亮和点击跳转；`Esc` 或点击遮罩关闭。关闭任何浮层后焦点回到阅读区，键盘翻页立即可用。
- 正文搜索：`Ctrl+F` 或页眉搜索按钮打开搜索面板，支持 TXT/MD/EPUB 全文搜索（最多返回 200 条）、结果摘要高亮、↑/↓ 或 Enter/Shift+Enter 切换并自动跳转到对应位置；关闭后清除 EPUB 搜索高亮。
- 页脚进度区显示当前章节、全局百分比和本章百分比；全局百分比和本章百分比可在“外观 → 进度显示”中分别开关（支持按书覆盖），进度条可拖动跨章节跳转。EPUB 的本章百分比按 TOC 对应章节在全书中的位置计算。
- 书签：书签抽屉可添加当前位置、按章节/百分比显示书签、点击跳转和删除；书签随书保存在 VS Code 全局状态中，重新定位书籍时自动迁移。
- 跳转历史支持后退/前进；图片灯箱支持点击遮罩或 `Esc` 关闭。
- 首页可一键继续最近一本可用的书，包括直接打开且未加入书架的文件。书架和目录覆盖整个侧栏，按 Esc 关闭并返回原来的控件。
- 潜水模式把整个侧边栏切换到资源管理器，阅读窗口隐藏但保留状态；再按一次 `Alt+Shift+H` 或点击活动栏 FishPane 图标即可回到阅读，位置不变。快捷键帮助展示全部按键。

**外观**

- 主题：跟随 VS Code、纸色、米黄、护眼绿、夜间、自定义前景/背景色。
- 排版：内置默认、宋体（衬线）、黑体（无衬线）、楷体、仿宋、等宽六种字体预设，另有“本机已安装字体”选项：点击“读取本机字体”后可按名称筛选并选择当前电脑已安装的字体，也支持直接输入字体名；字号 10–48，行高 1.2–2.6，字距 -0.05–0.3em，段距 0–3em，阅读宽度 320–1400，页边距 0–120，对齐方式 start/justify/center/left/right。
- 字体选择为分段按钮，字号/行高/字距/段距/阅读宽度/页边距为“− / 滑块 / +”步进器，进度显示为开关，不再使用系统原生下拉框、滑块和复选框。
- 每项可设为按书覆盖或跟随全局；覆盖值防抖写入并跨重开保留；提供恢复默认。
- 进度显示：可分别开关全局百分比和本章百分比。
- 面板底部“设为全局默认”会把当前外观写入 VS Code 用户设置 `fishpane.appearance`，并清除当前书的按书覆盖，之后所有没有覆盖的书都会使用这套设置。

**推荐开源字体**

- 默认设置使用 VS Code 界面字体（`--vscode-font-family`，通常即系统默认 UI 字体），中文回退依次为苹方、微软雅黑、Noto Sans CJK SC 等。
- 内置预设已把以下开源字体加入回退栈，安装后会自动优先使用：霞鹜文楷 / LXGW WenKai（楷体，OFL 1.1）、思源宋体 / Noto Serif SC（宋体，OFL 1.1）、思源黑体 / Noto Sans SC（黑体，OFL 1.1）、更纱黑体 / Sarasa Mono SC（等宽，OFL 1.1）、JetBrains Mono / Fira Code（英文等宽，OFL 1.1）。
- 这些字体没有打包进扩展；可以从各自项目主页下载安装，然后在“外观 → 字体 → 本机已安装字体”中读取并选择，或在对应预设下自动生效。

**导航与快捷键**

| 操作 | 输入 |
| --- | --- |
| 下一页 / 上一页 | `→` `↓` `Space` `PageDown` / `←` `↑` `Shift+Space` `PageUp` |
| 历史后退 / 前进 | `Backspace` / `Shift+Backspace` |
| 潜水模式（切换到资源管理器） | `Esc`（无浮层时）或 `Alt+Shift+H` |
| 搜索正文 | `Ctrl+F` |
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

**格式说明**

- 支持 EPUB、TXT、Markdown 三种可自适应宽度的格式。
- PDF 是固定版式，在侧边栏窄窗中阅读体验受限；PDF 可使用 VS Code 内置 PDF 阅读器查看，这样也能保持扩展轻量。

**开发与测试**

- Node 24（`.nvmrc`），pnpm 12（推荐 `corepack pnpm`）。
- 常用命令：`corepack pnpm typecheck`、`corepack pnpm test`、`corepack pnpm build`、`corepack pnpm package`、`corepack pnpm test:integration`（需要图形化 VS Code）。
- 浏览器预览：`corepack pnpm dev:webview` 打开 `webview/dev.html`，可用 `?lang=en`、`?format=md` 调试界面和 Markdown 渲染。
- 项目结构：`src/extension`（宿主、提供器、存储、会话）、`src/shared`（协议、类型、配置）、`webview/src`（Vue 阅读器与格式引擎）、`tests/unit`、`tests/integration`。

**隐私**

- 只读取用户打开的本地文件或配置的书库目录中的文件。
- 不发网络请求、不收集遥测、不修改书籍文件；临时对象 URL 在关闭书籍时清理。

### English

**Entry points & progress**

- The FishPane container in the Activity Bar contains a single reader view (titled "FishPane") and uses the full sidebar height. The bookshelf is a drawer opened from the footer bar (or the "Bookshelf" link in the empty state) and closes after a book is picked.
- Open a book from the bookshelf drawer, by right-clicking a supported file in Explorer and choosing "Open in Sidebar", or via `FishPane: Open in Sidebar` / `Open File...`.
- Reading position, appearance overrides, TXT encoding and flow mode are stored per book in VS Code `globalState` and restored on reopen.
- Supports EPUB, TXT and Markdown; files remain available to open and edit in VS Code's normal editors.

**Bookshelf**

- The bookshelf drawer offers Refresh, Add book and Add folder actions.
- Recursively scans `fishpane.libraryFolders` (max depth 6, max 2000 books; skips hidden folders, `node_modules` and `__pycache__`).
- Supports manually added books and shows title, format and progress percentage.
- Choose Manage to select multiple books. Select visible and Clear visible affect only the filtered list. Check the total before confirming. Removal clears the selected books’ progress, bookmarks and settings and keeps the original files on disk.
- Choose More → Remove to hide a book and clear its reading progress and per-book settings. Use Add book to add it again.
- Missing imported files are marked as missing and can be relocated (keeping progress and settings) or removed.

**TXT**

- Auto-detects UTF-8 (with BOM), UTF-16 LE/BE and GB18030 with fallback; manual switch to UTF-8, GB18030, UTF-16, Big5 or Shift_JIS.
- Built-in Chinese/English chapter-heading rules; override with `fishpane.txtChapterPattern`.
- Decoding and chapter parsing run in a Web Worker; the first view renders up to 240 blocks from the start of a book, with at most 720 blocks mounted during reading and further blocks load on demand as you approach the end. All TXT files default to paginated mode and can be switched to scrolled under Appearance → Layout.

**Markdown**

- Renders GFM with `markdown-it` and sanitizes with `DOMPurify`; forbidden tags/attributes include scripts, styles, iframes and forms.
- Heading hierarchy builds the table of contents; supports tables, task lists, code blocks, quotes, inline code, external links and local images.
- Click an image to open the lightbox; external links open through the system.

**EPUB**

- Rendered with `foliate-js`; table of contents comes from the book's navigation document.
- Restores position with CFI; supports internal links/footnotes and history.
- Appearance settings override book styles; damaged files and DRM/encrypted books show explicit error messages.

**Reading UX**

- Paginated (CSS columns + transform) and scrolled layouts, switchable under Appearance → Layout and remembered per book.
- TOC drawer with filtering, current-chapter highlight and click-to-jump; closes with `Esc` or backdrop click. Closing any overlay returns focus to the reading area so keyboard paging works immediately.
- Full-text search: `Ctrl+F` or the header search button opens a search panel for TXT, Markdown and EPUB (up to 200 results), with highlighted excerpts and ↑/↓ or Enter/Shift+Enter navigation that jumps to the match; EPUB search marks are cleared on close.
- The footer progress area shows the current chapter, overall percentage and chapter percentage; the two percentages can be toggled under Appearance → Progress display (with per-book overrides), and dragging seeks across chapters. EPUB chapter percentage is calculated from the chapter's TOC position in the book.
- Bookmarks: a bookmarks drawer adds the current position, shows chapter/percentage labels, jumps to and deletes bookmarks; bookmarks are stored per book in VS Code global state and migrate when a book is relocated.
- Jump history back/forward; image lightbox closes via backdrop or `Esc`.
- Resume the latest available book from the welcome screen, including a directly opened file. The bookshelf and table of contents fill the sidebar. Press Esc to return focus to the original control.
- Dive mode switches the whole sidebar to Explorer while keeping the reader state alive; press `Alt+Shift+H` again or click the FishPane activity-bar icon to return to the same position. Shortcut help lists all keys.

**Appearance**

- Themes: follow VS Code, Paper, Sepia, Eye-care, Night, or custom foreground/background.
- Typography: six built-in presets (default, serif/Song, sans/Hei, Kai, FangSong, monospace) plus an "Installed font" option that loads fonts installed on your computer for search and selection (or type a family name directly); size 10–48, line height 1.2–2.6, letter spacing -0.05–0.3em, paragraph spacing 0–3em, reading width 320–1400, page margin 0–120, alignment start/justify/center/left/right.
- Font selection uses segmented buttons; size, line height, letter spacing, paragraph spacing, reading width and page margin use “− / slider / +” steppers; progress indicators use switches instead of native selects, sliders and checkboxes.
- Each field can follow the global setting or override per book; overrides are debounced, persisted and survive restarts; reset-to-default is available.
- Progress display: overall percentage and chapter percentage can be toggled individually.
- "Set as global default" at the bottom of the panel saves the current appearance to the VS Code user setting `fishpane.appearance` and clears the current book's overrides, so every book without overrides follows it.

**Recommended open-source fonts**

- The default setting uses the VS Code interface font (`--vscode-font-family`, normally the system UI font), with PingFang, Microsoft YaHei and Noto Sans CJK SC as CJK fallbacks.
- The built-in presets already list these open-source fonts in their fallback stacks: LXGW WenKai (Kai, OFL 1.1), Source Han Serif / Noto Serif SC (serif, OFL 1.1), Source Han Sans / Noto Sans SC (sans, OFL 1.1), Sarasa Mono SC (monospace, OFL 1.1), JetBrains Mono / Fira Code (Latin monospace, OFL 1.1).
- None of these font files are bundled; install them from their project pages, then load and choose them under "Appearance → Font → Installed font", or let the matching preset pick them up automatically.

**Navigation & keyboard**

- Arrow keys / `Space` / `PageUp` / `PageDown` page in paginated mode; `Backspace` / `Shift+Backspace` navigate history.
- `Esc` activates dive mode when no overlay is open; `Alt+Shift+H` toggles the sidebar between the reader and Explorer; `?` opens shortcut help.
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

**Format note**

- Supports EPUB, TXT and Markdown, which reflow to any pane width.
- PDF is fixed-layout and reads poorly in a narrow sidebar; VS Code's built-in PDF viewer covers PDF reading, which also keeps the extension lightweight.

**Development & testing**

- Node 24 (`.nvmrc`), pnpm 12 (`corepack pnpm` recommended).
- For the optional headless sidebar checks, build first and run `node tests/browser/sidebar.mjs` with Python 3 and Playwright Chromium available. Set `PLAYWRIGHT_PATH` to an existing Playwright module directory if it is outside the project. The checks use local fixtures and a simulated VS Code message bridge.
- Scripts: `corepack pnpm typecheck`, `corepack pnpm test`, `corepack pnpm build`, `corepack pnpm package`, `corepack pnpm test:integration` (requires a graphical VS Code).
- Browser preview: `corepack pnpm dev:webview` opens `webview/dev.html`; use `?lang=en` or `?format=md` to test UI and Markdown rendering.
- Layout: `src/extension` (host, providers, storage, session), `src/shared` (protocol, types, config), `webview/src` (Vue reader and format engines), `tests/unit`, `tests/integration`.

**Privacy**

- Reads only local files you open or that live in configured library folders.
- Makes no network requests, collects no telemetry and never modifies book files; temporary object URLs are cleaned up when a book closes.

## 安装与使用 / Installation

- **要求**：VS Code 1.88 或更高版本。
- **从 Marketplace 安装**（发布后）：在 VS Code 扩展面板搜索 **FishPane Reader**。
- **手动安装**：运行 `corepack pnpm package` 生成 `fishpane-0.1.3.vsix`，在扩展面板右上角“…”选择“从 VSIX 安装...”，或执行 `code --install-extension fishpane-0.1.3.vsix`。
- **开始阅读**：点击活动栏的 FishPane 图标，在空状态点“打开文件”，或通过页脚书架按钮添加书库目录 / 书籍；文献也可以在资源管理器里右键“在侧边栏打开”。

## 开源协议 / License

FishPane is released under the [MIT License](LICENSE).

Bundled third-party licenses are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

感谢 / Thanks to the maintainers of [foliate-js](https://github.com/johnfactotum/foliate-js),
[markdown-it](https://github.com/markdown-it/markdown-it),
[DOMPurify](https://github.com/cure53/DOMPurify), and [Vue](https://github.com/vuejs/core).
