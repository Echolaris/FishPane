# FishPane 设计说明

日期：2026-12-23
状态：待用户审阅

## 1. 定位

FishPane 是一个轻量、侧边栏优先的 VS Code 多格式阅读器，目标是在写代码时随手看书：

- 打开即读，支持 EPUB、PDF、TXT、MD。
- 侧边栏和编辑器两种阅读形态共用同一套阅读器。
- 外观设置随手可调、实时生效，按书覆盖可选。
- 保留阅读位置，支持滚轮和键盘翻页，并可自定义快捷键。
- 一键“潜水”临时隐藏正文，契合摸鱼场景但不做代码伪装。
- 完全本地、无网络请求、无账号、无 TTS、无翻译、无云同步。

非目标：阅读统计、AI 摘要、网文书源、TTS、翻译、复杂代码外观伪装、在线账号与同步。

## 2. 技术选型

- 扩展宿主：TypeScript + VS Code Extension API。
- Webview 前端：Vue 3 + Vite + TypeScript，自定义 CSS 变量，不引入 Element Plus 等重型 UI 库。
- 构建与包管理：pnpm；扩展宿主与 Webview 分别构建；`vsce package` 打包。
- 格式引擎：
  - EPUB：`foliate-js`。
  - PDF：`pdfjs-dist`。
  - TXT：自研解码与分章。
  - MD：`markdown-it` + `DOMPurify`。
- 设置与存储：VS Code 配置 + `globalState`，不写书籍原文件，不依赖浏览器 `localStorage` 作为唯一存储。

## 3. 扩展入口

活动栏新增 FishPane 容器，包含两个视图：

1. **书架（TreeView，原生）**：列出配置目录和手动导入的书籍，显示标题与阅读进度；支持打开到侧边栏、在编辑器中打开、移除、刷新。操作通过视图标题按钮和右键菜单提供。
2. **阅读（WebviewView）**：在侧边栏直接阅读当前书，空间不足时自动收窄工具栏和进度区。

其他入口：

- 自定义编辑器：`.epub`、`.pdf` 默认用 FishPane 打开；`.txt`、`.md` 只作为“打开方式”选项，不抢占默认编辑器。
- 命令：
  - `fishpane.openFile`：选择文件打开。
  - `fishpane.addLibraryFolder` / `fishpane.refreshBooks`：管理书架。
  - `fishpane.nextPage` / `fishpane.previousPage`：翻页，可在 VS Code 键位设置里自行绑定。
  - `fishpane.toggleFlow`：分页/滚动切换。
  - `fishpane.toggleDive`：潜水。
  - `fishpane.openInEditor` / `fishpane.openInSidebar`：切换阅读位置。
  - `fishpane.focusReader`：聚焦阅读区。
  - `fishpane.goBack` / `fishpane.goForward`：跳转历史后退/前进。

## 4. 阅读器架构

### 4.1 宿主与 Webview 边界

- 扩展宿主负责：激活、命令注册、自定义编辑器、书架提供器、文件扫描、路径校验、配置读写、进度存储、向 Webview 分发命令与状态。
- Webview 负责：加载书籍字节/URI、解析、排版、渲染、键盘与滚轮交互、外观预览。
- 每本打开的书在宿主侧有一个逻辑会话（`BookSession`），记录书籍标识、文件 URI、形态（侧边栏/编辑器）和当前进度。多个视图打开同一本书时共享进度与设置。
- 宿主打开书时将文件所在目录（或已授权书库目录）加入对应 Webview 的 `localResourceRoots`，把文件转换为 `asWebviewUri` 后发给前端；不通过 `postMessage` 传输整本书。
- 消息协议集中在 `src/shared/protocol.ts`，使用可辨识联合类型并带协议版本号。Webview 只处理经过校验的消息。

### 4.2 引擎接口

每个格式实现同一个 `BookEngine` 接口，互不依赖，可单独测试：

```ts
interface BookEngine {
  load(input: BookInput): Promise<void>;
  getToc(): Promise<TocItem[]>;
  getLocation(): BookLocation;
  goTo(location: BookLocation): Promise<void>;
  goToToc(href: string): Promise<void>;
  next(): Promise<boolean>;
  prev(): Promise<boolean>;
  setAppearance(settings: AppearanceSettings): void;
  setFlow(flow: FlowMode): void;
  onLocationChange(cb: (location: BookLocation) => void): void;
  destroy(): void;
}
```

位置锚点按格式定义：

- EPUB：`foliate-js` 的 CFI + 全书比例。
- PDF：页码（从 1 开始）+ 页内纵向偏移比例 + 全书比例。
- TXT/MD：章节/块索引 + 块内字符偏移 + 全书比例。

### 4.3 各格式实现

- **EPUB（foliate-js）**：自动分页、目录、主题与排版覆盖、内部链接和脚注跳转、CFI 位置恢复；章末自动接下一章。图片点击打开灯箱。
- **PDF（pdfjs-dist）**：Canvas 渲染 + 文本层，支持滚动和分页两种模式，提供适应宽度、适应页面、缩放预设；只渲染视口附近页面；目录来自 PDF 大纲（如有）；页内偏移和页码恢复位置。
- **TXT**：自动检测 UTF-8（含 BOM）和 GB18030 等常见编码，识别错误时可手动切换编码；按常见中英文章节规则分章，允许在设置里覆盖章节正则；长文本按块渲染。
- **MD**：渲染 GFM（标题、表格、列表、任务列表、代码块、图片），经 `DOMPurify` 清洗；标题生成目录；代码块使用 VS Code 主题颜色变量；与 TXT 共用可重排 HTML 分页层。

### 4.4 重排 HTML 分页层

TXT 和 MD 共用一套排版层：

- 滚动模式：连续文档流。
- 分页模式：基于 CSS 多列（column）按视口高度分页，隐藏横向滚动，通过翻页改变可视列。
- 页面尺寸或字号变化后重新分页，并根据块锚点恢复位置，避免丢页。
- 长文档按章或固定块分批挂载，优先渲染当前可视区域。

## 5. 界面与交互

### 5.1 阅读界面

- 顶部紧凑工具栏：目录、`Aa` 外观、分页/滚动、潜水、更多菜单（打开方式、快捷键帮助、关于）。
- 窄侧边栏自动折叠为图标，只保留常用按钮。
- 正文区域优先，进度区在底部：当前章节、百分比，悬停或点击展开可拖动进度条。
- 目录抽屉：章节列表、章节搜索、当前章节高亮并自动定位。
- 跳转历史：目录、搜索、脚注和书内链接跳转都入栈；工具栏后退/前进按钮可用，命令可绑定快捷键。
- 图片灯箱：点击正文图片放大，支持适应窗口，`Esc` 或点击遮罩关闭并回到原位。
- 首次打开显示简短引导和打开入口，不显示空白页。

### 5.2 外观浮层

浮层在侧边栏和编辑器中都可打开，修改即时预览，并在停止拖动后持久化。默认值来自 VS Code 配置，按书覆盖保存在 `globalState`。

- 主题：跟随 VS Code、纸色、米黄、护眼绿、夜间、自定义背景色与文字色。
- 排版：字体族（系统、衬线、无衬线、等宽、自定义字体名）、字号、行高、字距、段距、阅读宽度、页边距、对齐方式。
- 布局：分页/滚动；页边距在窄侧边栏自动按比例收缩。
- 每项支持“跟随全局 / 本项重置”，提供“恢复默认”。
- 颜色和字体选择必须考虑中文字体回退栈，避免中文落到难看的回退字体。

### 5.3 翻页与快捷键

- 分页模式：鼠标滚轮翻页，可开关、反转方向、设置触发阈值和冷却时间；触控板按累计位移判断，避免一次手势翻多页。
- 阅读区聚焦时：
  - `←/→/↑/↓`、`空格`/`Shift+空格`、`PageUp/PageDown` 翻页。
  - `Backspace`/`Shift+Backspace` 跳转历史后退/前进。
  - `Esc` 在无浮层打开时切换潜水。
  - `?` 打开快捷键帮助。
- 输入框、文本选区、菜单或浮层打开时不触发翻页；带 `Ctrl`/`Meta`/`Alt` 的组合不拦截，交给 VS Code 处理。
- 点击正文左侧或右侧三分之一区域翻页，可通过设置关闭；选中文字或打开浮层时不触发。
- 翻页命令在 `package.json` 中声明但不占用冲突的默认组合键；用户可在 VS Code 键位设置里绑定。
- 章末翻页自动进入下一章，同时预加载下一章。

### 5.4 潜水模式

- 工具栏按钮或命令触发，正文区域切换为中性空白占位，不改变阅读位置和进度。
- 再次触发恢复原位置和渲染状态；打开浮层时先关闭浮层，不触发潜水。
- 不做假代码、假终端等伪装外观。

## 6. 设置与持久化

### 6.1 VS Code 配置（全局默认）

- `fishpane.libraryFolders`: 扫描书库的目录列表。
- `fishpane.appearance`: 主题、字体、字号、行高、字距、段距、阅读宽度、边距、对齐等默认值。
- `fishpane.navigation`: 滚轮翻页开关、方向、阈值、冷却时间，以及点击分区翻页开关。
- `fishpane.txtChapterPattern`: 可选章节正则覆盖。
- `fishpane.language`: 界面语言（`auto`、`zh-CN`、`en`）。

### 6.2 扩展全局状态

- 导入手动添加的书目和书库缓存。
- 最近打开的书和位置。
- 每本书的进度（`BookProgress`）。
- 每本书的外观覆盖（`Partial<AppearanceSettings>`）。
- TXT 手动选择的编码。
- 阅读历史不持久化，仅当前会话有效。

### 6.3 书籍标识与同步

- 书籍标识 `bookId` 为规范化绝对文件路径的稳定哈希；文件大小和修改时间用于检测明显变化并安全降级。
- 同一 `bookId` 在多个视图/窗口打开时，宿主负责广播进度与外观变化，进行去抖和版本比较，避免旧消息覆盖新进度。
- 卸载或关闭视图时先保存进度；Webview 重载后由宿主重新下发书籍和进度。
- 所有写操作不修改书籍文件。

## 7. 错误处理

- 文件不存在或已被移动：提示并允许从书架移除或重新定位，临时不可用不影响其他书。
- EPUB 损坏、加密或 DRM：显示明确说明，不尝试绕过；提供重试和打开所在目录。
- PDF 加密、解析失败或页数异常：显示错误页，支持重新打开；已渲染页面保留可用。
- TXT 编码识别失败：使用替换字符渲染并提示切换编码。
- 大文件：显示加载进度，按块/按页渲染；避免一次性 DOM 和全量 Canvas。
- Webview 崩溃或重载：宿主保留会话，重载后恢复当前书、进度和外观。
- 诊断日志写入 Output 面板的 FishPane 通道，不记录书籍正文。

## 8. 目录结构

```
fishpane/
  package.json
  src/
    extension/
      activate.ts
      commands.ts
      readerSession.ts
      providers/
        sidebarReaderProvider.ts
        bookshelfProvider.ts
        bookEditorProvider.ts
      storage/
        progressStore.ts
        settingsStore.ts
      books/
        scan.ts
        bookId.ts
    shared/
      protocol.ts
      configuration.ts
      bookTypes.ts
      format.ts
  webview/
    index.html
    src/
      main.ts
      App.vue
      reader/
        ReaderShell.vue
        Toolbar.vue
        TocDrawer.vue
        AppearancePopover.vue
        ProgressBar.vue
        DiveOverlay.vue
        ShortcutHelp.vue
        ImageLightbox.vue
      engines/
        types.ts
        epub.ts
        pdf.ts
        txt.ts
        md.ts
        reflow.ts
      state/
        settings.ts
        progress.ts
        history.ts
        vscodeBridge.ts
      styles/
        tokens.css
        reader.css
  tests/
    unit/
    integration/
    fixtures/
  docs/
    superpowers/
      specs/
```

## 9. 测试与验证

- 单元测试（Vitest）：配置合并与按书覆盖、编码识别与回退、章节切分、MD 渲染清洗、进度锚点序列化与恢复、`bookId` 稳定性、滚轮阈值与翻页状态机、快捷键匹配逻辑。
- 引擎测试：使用最小的 EPUB、PDF、TXT、MD 测试文件验证目录、打开、位置往返、翻页与错误路径；对重排 HTML 分页层做尺寸变化后的位置恢复测试。
- 扩展集成测试（`@vscode/test-electron`）：激活、命令注册、书架提供器、自定义编辑器打开、侧边栏视图创建、配置读写。
- Webview 调试入口：提供仅开发环境使用的模拟 VS Code 消息桥和浏览器预览页，便于手工冒烟测试外观、翻页、潜水等交互。
- 手工冒烟清单：四种格式各一本、中文/英文混排、改字号和窗口宽度后不丢位置、同一本书同时开在侧边栏和编辑器、关闭重开恢复、超大 TXT、扫描版/大纲 PDF、损坏文件。

## 10. 实施里程碑

1. **M0 脚手架**：扩展激活、命令、三个入口占位、Vite 构建、消息协议、测试配置。
2. **M1 阅读壳与文本格式**：阅读界面、外观浮层、TXT/MD 引擎与分页层、滚轮/键盘/点击翻页、进度与潜水。
3. **M2 EPUB**：`foliate-js` 集成、目录、主题覆盖、位置恢复、章末衔接、图片灯箱。
4. **M3 PDF**：`pdfjs-dist` 集成、分页/滚动、缩放、大纲、页码进度。
5. **M4 收尾**：书架扫描、最近阅读、按书覆盖、多视图同步、快捷键帮助、中英文界面、错误状态、测试与打包。

## 11. 依赖与许可

- `foliate-js`（MIT）
- `pdfjs-dist`（Apache-2.0）
- `markdown-it`（MIT）
- `DOMPurify`（Apache-2.0 / MPL-2.0）
- 打包时保留第三方许可声明；不复制原 Book Reader 项目的代码，只参考其交互思路。
