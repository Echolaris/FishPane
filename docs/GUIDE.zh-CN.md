# FishPane 使用指南

[返回首页](../README.zh-CN.md) · [English](GUIDE.md)

## 入口与进度

- 活动栏的 FishPane 容器只有一个阅读视图（侧边栏标题显示为 FishPane），占满侧边栏高度。书架不再作为常驻视图，而是从页脚的书架按钮（或空状态里的“书架”链接）打开抽屉，选中书籍后自动关闭。
- 打开书籍：在书架抽屉中点击条目、在资源管理器右键支持的文件选择“在侧边栏打开”，或使用命令 `FishPane: Open in Sidebar` / `Open File...`。
- 每本书的阅读位置、外观覆盖、TXT 编码和分页/滚动模式保存在 VS Code `globalState`，重新打开自动恢复。
- 支持 EPUB、TXT 和 Markdown 三种格式。文件仍可照常在 VS Code 编辑器中打开和编辑。

## 书架

- 书架抽屉提供刷新、添加书籍、添加目录三个按钮。
- 递归扫描 `fishpane.libraryFolders`（最大深度 6，最多 2000 本，跳过隐藏目录、`node_modules` 和 `__pycache__`）。
- 支持手动添加单个书籍。显示书名、格式和阅读进度百分比。
- 在书籍右侧的“更多”菜单中选择“移除”，可隐藏该书并清理其阅读进度和按书设置。被移除的书可通过“添加书籍”重新加入。
- 点击“批量管理”，按书名筛选后可全选或取消选择当前可见项。筛选不会清空已选项，刷新会剔除已不在书架上的条目。确认前请核对总数，移除会清除所选书的进度、书签和按书设置，原文件保留。
- 手动导入的文件被移动或删除后标记为“文件缺失”，可“重新定位书籍”（保留进度和设置）或移除。

## TXT

- 自动识别 UTF-8（含 BOM）、UTF-16 LE/BE、GB18030，解码失败时回退。可在菜单里手动切换 UTF-8、GB18030、UTF-16、Big5、Shift_JIS。
- 内置中英文章节标题规则（第X章/回/节等、Chapter/Part 等），可用 `fishpane.txtChapterPattern` 覆盖。
- 解码和章节解析在 Web Worker 中执行，从头打开时首屏挂载至多 240 个块，阅读时最多挂载 720 个块，后续块在翻页或滚动接近末尾时按需加载。所有 TXT 默认使用分页模式，可在“外观 → 布局”标签页切换为滚动。

## Markdown

- `markdown-it` 渲染 GFM，`DOMPurify` 清洗 HTML，禁用脚本、样式、iframe、表单等危险标签和属性。
- 标题层级生成目录。支持表格、任务列表、代码块、引用、行内代码、外部链接和本地图片。
- 点击图片打开灯箱。外部链接交给系统打开。

## EPUB

- 基于 `foliate-js` 渲染，目录来自书籍导航文档。
- 使用 CFI 恢复位置。支持章节内链接/脚注跳转和历史记录。
- 外观设置覆盖书内样式。对损坏文件和 DRM/加密书籍给出明确提示。

## 阅读体验

- 分页模式（CSS 多列 + 平移）和滚动模式在“外观 → 布局”标签页中切换，按书记住选择。页眉不提供该开关。
- 目录抽屉支持关键词过滤、当前章节高亮和点击跳转。`Esc` 或点击遮罩关闭。关闭任何浮层后焦点回到阅读区，键盘翻页立即可用。
- 正文搜索：`Ctrl+F` 或页眉搜索按钮打开搜索面板，支持 TXT/MD/EPUB 全文搜索（最多返回 200 条）、结果摘要高亮、↑/↓ 或 Enter/Shift+Enter 切换并自动跳转到对应位置。关闭后清除 EPUB 搜索高亮。
- 页脚进度区显示当前章节、全局百分比和本章百分比。全局百分比和本章百分比可在“外观 → 进度显示”中分别开关（支持按书覆盖），进度条可拖动跨章节跳转。EPUB 的本章百分比按 TOC 对应章节在全书中的位置计算。
- 书签：书签抽屉可添加当前位置、按章节/百分比显示书签、点击跳转和删除。书签随书保存在 VS Code 全局状态中，重新定位书籍时自动迁移。
- 跳转历史支持后退/前进。图片灯箱支持点击遮罩或 `Esc` 关闭。
- 首页可一键继续最近一本可用的书，包括直接打开且未加入书架的文件。书架和目录覆盖整个侧栏，按 Esc 关闭并返回原来的控件。
- 潜水模式把整个侧边栏切换到资源管理器，阅读窗口隐藏但保留状态。再按一次 `Alt+Shift+H` 或点击活动栏 FishPane 图标即可回到阅读，位置不变。快捷键帮助展示全部按键。

## 外观

- 主题：跟随 VS Code、纸色、米黄、护眼绿、夜间、自定义前景/背景色。
- 排版：内置默认、宋体（衬线）、黑体（无衬线）、楷体、仿宋、等宽六种字体预设，另有“本机已安装字体”选项：点击“读取本机字体”后可按名称筛选并选择当前电脑已安装的字体，也支持直接输入字体名。字号 10–48，行高 1.2–2.6，字距 -0.05–0.3em，段距 0–3em，阅读宽度 320–1400，页边距 0–120，对齐方式 start/justify/center/left/right。
- 字体选择为分段按钮，字号/行高/字距/段距/阅读宽度/页边距为“− / 滑块 / +”步进器，进度显示为开关，不再使用系统原生下拉框、滑块和复选框。
- 每项可设为按书覆盖或跟随全局。覆盖值防抖写入并跨重开保留。提供恢复默认。
- 进度显示：可分别开关全局百分比和本章百分比。
- 面板底部“设为全局默认”会把当前外观写入 VS Code 用户设置 `fishpane.appearance`，并清除当前书的按书覆盖，之后所有没有覆盖的书都会使用这套设置。

## 推荐开源字体

- 默认设置使用 VS Code 界面字体（`--vscode-font-family`，通常即系统默认 UI 字体），中文回退依次为苹方、微软雅黑、Noto Sans CJK SC 等。
- 内置预设已把以下开源字体加入回退栈，安装后会自动优先使用：霞鹜文楷 / LXGW WenKai（楷体，OFL 1.1）、思源宋体 / Noto Serif SC（宋体，OFL 1.1）、思源黑体 / Noto Sans SC（黑体，OFL 1.1）、更纱黑体 / Sarasa Mono SC（等宽，OFL 1.1）、JetBrains Mono / Fira Code（英文等宽，OFL 1.1）。
- 这些字体没有打包进扩展。可以从各自项目主页下载安装，然后在“外观 → 字体 → 本机已安装字体”中读取并选择，或在对应预设下自动生效。

## 导航与快捷键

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

## 命令（命令面板中位于 `FishPane:` 下）

- `Open File...`、`Add Book...`、`Add Library Folder...`、`Refresh Bookshelf`、`Remove from Bookshelf`、`Relocate Book`
- `Open in Sidebar`、`Focus Reader`
- `Next Page`、`Previous Page`、`Toggle Paginated / Scrolled`、`Toggle Dive`、`Go Back`、`Go Forward`

翻页和历史命令不占用冲突的默认键位，可在“键盘快捷方式”里自行绑定。

## 设置

- `fishpane.libraryFolders`：扫描书籍的目录列表。
- `fishpane.appearance`：默认主题与排版。
- `fishpane.navigation`：滚轮开关/方向/阈值/冷却、点击分区开关。
- `fishpane.txtChapterPattern`：TXT 章节标题正则覆盖。
- `fishpane.language`：`auto`、`zh-CN` 或 `en`。

## 格式说明

- 支持 EPUB、TXT、Markdown 三种可自适应宽度的格式。
- PDF 是固定版式，在侧边栏窄窗中阅读体验受限。PDF 可使用 VS Code 内置 PDF 阅读器查看，这样也能保持扩展轻量。

## 开发与测试

- Node 24（`.nvmrc`），pnpm 12（推荐 `corepack pnpm`）。
- 常用命令：`corepack pnpm typecheck`、`corepack pnpm test`、`corepack pnpm build`、`corepack pnpm package`、`corepack pnpm test:integration`（需要图形化 VS Code）。
- 浏览器预览：`corepack pnpm dev:webview` 打开 `webview/dev.html`，可用 `?lang=en`、`?format=md` 调试界面和 Markdown 渲染。
- 项目结构：`src/extension`（宿主、提供器、存储、会话）、`src/shared`（协议、类型、配置）、`webview/src`（Vue 阅读器与格式引擎）、`tests/unit`、`tests/integration`。

## 隐私

- 只读取用户打开的本地文件或配置的书库目录中的文件。
- 不发网络请求、不收集遥测、不修改书籍文件。临时对象 URL 在关闭书籍时清理。
