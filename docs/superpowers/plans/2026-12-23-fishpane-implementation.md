# FishPane 实现计划

日期：2026-12-23
对应设计：`docs/superpowers/specs/2026-12-23-fishpane-design.md`

> 后续变更：PDF 支持已移除（原因见设计说明与 README），本计划中的 M3 PDF 及相关内容仅作历史记录。
> 同时已移除自定义编辑器与多视图同步，阅读仅在侧边栏进行。

目标：按里程碑实现一个轻量、侧边栏优先的 VS Code 多格式阅读器（EPUB/PDF/TXT/MD），保持依赖和功能克制。

## 技术基线

- 包管理：pnpm，单仓库。
- 扩展宿主：TypeScript，esbuild 打包为 `dist/extension.js`（`platform: node`，`format: cjs`，external `vscode`）。
- Webview：Vue 3 + Vite，输出到 `dist/webview`，不引入 UI 组件库。
- 测试：Vitest（单元/组件/引擎逻辑），`@vscode/test-electron`（扩展集成）。
- 运行时依赖全部打包进产物：`vue`、`foliate-js`、`pdfjs-dist`、`markdown-it`、`dompurify`。
- 开发依赖：`typescript`、`@types/vscode`、`@types/node`、`esbuild`、`vite`、`@vitejs/plugin-vue`、`vitest`、`happy-dom`、`@vue/test-utils`、`@vscode/test-cli`、`@vscode/test-electron`、`@vscode/vsce`。

## 计划目录

```
fishpane/
  package.json
  tsconfig.json
  tsconfig.webview.json
  esbuild.mjs
  vite.config.ts
  vitest.config.ts
  scripts/
    build.mjs
  src/
    extension/
      activate.ts
      commands.ts
      webviewHtml.ts
      readerSession.ts
      providers/
        sidebarReaderProvider.ts
        bookshelfProvider.ts
        bookEditorProvider.ts
      storage/
        progressStore.ts
        settingsStore.ts
        stateStore.ts
      books/
        scan.ts
        bookId.ts
    shared/
      protocol.ts
      configuration.ts
      bookTypes.ts
      format.ts
      errors.ts
  webview/
    index.html
    src/
      main.ts
      App.vue
      dev/
        mockBridge.ts
      reader/
        ReaderShell.vue
        Toolbar.vue
        TocDrawer.vue
        AppearancePopover.vue
        ProgressBar.vue
        DiveOverlay.vue
        ShortcutHelp.vue
        ImageLightbox.vue
        EmptyState.vue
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
      plans/
```

## M0 脚手架

### 任务

1. 初始化 pnpm 项目和 TypeScript 配置：
   - `package.json` 声明扩展元信息、`main`、`contributes`（命令、活动栏容器、两个视图、自定义编辑器、配置项、keybindings）。
   - 添加 `esbuild.mjs`、`vite.config.ts`、`scripts/build.mjs`：先构建 Webview，再构建扩展宿主。
   - 配置 `vsce` 忽略源码与测试，只打包 `dist`、`package.json`、README、LICENSE、图标。
2. 建立共享类型与消息协议：
   - `src/shared/protocol.ts`：`HostToWebview`、`WebviewToHost` 可辨识联合类型 + 协议版本。
   - `src/shared/configuration.ts`：配置键、默认值、校验、全局与按书覆盖合并函数。
   - `src/shared/bookTypes.ts`：书籍、进度、位置、目录节点类型。
   - `src/shared/errors.ts`：统一错误码与用户文案映射键。
3. 扩展宿主最小实现：
   - `activate.ts` 注册命令：`openFile`、`addLibraryFolder`、`refreshBooks`、`nextPage`、`previousPage`、`toggleFlow`、`toggleDive`、`openInEditor`、`openInSidebar`、`focusReader`、`goBack`、`goForward`。
   - 活动栏容器与视图声明，`SidebarReaderProvider`、`BookshelfProvider`、`BookEditorProvider` 占位实现。
   - `webviewHtml.ts`：读取构建后的 HTML，注入 CSP、nonce 和资源 URI。
4. Webview 最小页面：Vue 挂载、握手消息、模拟桥（开发预览用）。
5. 测试与调试配置：Vitest、`.vscode/launch.json`、`@vscode/test-cli`。

### 验证

- `pnpm build` 成功生成 `dist/extension.js` 和 `dist/webview/index.html`。
- 按 F5 启动扩展开发宿主，能看到 FishPane 活动栏图标、书架视图和阅读视图，命令面板能找到全部命令。
- 在 Webview 开发条目中能打开模拟阅读壳。

## M1 阅读壳、TXT/MD 与交互

### 任务

1. **共享模型**
   - `bookId.ts`：规范化路径哈希；附带文件大小和修改时间用于变更检测。
   - `settings.ts`：默认外观、配置合并、按书覆盖、字段重置；写单元测试。
   - `progress.ts`：位置/进度类型和校验；序列化与降级恢复；写单元测试。
2. **宿主存储与消息**
   - `settingsStore.ts`：读写 `fishpane.*` 配置与按书覆盖，监听配置变化并通知 Webview。
   - `progressStore.ts`：读写进度、最近阅读、防抖保存。
   - `stateStore.ts`：导入/手动添加的书目。
   - `ReaderSession`：会话状态、书籍 URI、命令转发、多视图进度广播。
   - `SidebarReaderProvider`：按需更新 `localResourceRoots`，加载 Webview，处理打开/关闭/恢复。
3. **TXT 引擎**
   - `decodeText`：UTF-8（含 BOM）、GB18030 自动识别与手动覆盖；写测试（中文样本）。
   - 章节切分：默认中英文章节正则 + 配置覆盖；保留前言/尾部；写测试。
   - 文本按块结构输出，供分页和锚点使用。
4. **MD 引擎**
   - `markdown-it` 渲染 GFM，`DOMPurify` 清洗；禁止原始 HTML 脚本执行。
   - 标题提取目录（含层级）、代码块语言标记、图片地址解析为 Webview 资源。
   - 写渲染和目录测试。
5. **重排 HTML 分页层**
   - `reflow.ts`：滚动/分页切换；CSS 多列分页；视口或字号变化后重排并恢复块锚点。
   - 章节/固定块分批挂载，当前页优先渲染。
   - 块锚点（块索引 + 块内字符偏移）恢复与总体比例计算；写单元测试。
6. **阅读壳与交互**
   - `vscodeBridge.ts`：消息请求/响应、事件订阅、类型收窄。
   - `ReaderShell`：工具栏、内容区、底部进度；窄宽度折叠。
   - `AppearancePopover`：主题预设、字体、字号、行高、字距、段距、阅读宽度、边距、对齐；实时预览、防抖持久化、按书覆盖开关和重置。
   - `TocDrawer`：目录列表、过滤、当前章节高亮。
   - `ProgressBar`：章节/百分比、可拖动跨章跳转。
   - `DiveOverlay`：切换潜水、恢复位置。
   - `ShortcutHelp`：`?` 打开按键说明。
   - `ImageLightbox`：点击图片放大与关闭。
   - `EmptyState`：首次打开引导。
   - `history.ts`：跳转历史后退/前进。
7. **导航**
   - 翻页控制器：分页模式滚轮翻页（累计阈值、冷却、方向、可关闭）；点击左右区域翻页（可关闭，忽略选区和浮层）；键盘事件只作用于阅读区聚焦且非输入/非选区/无修饰键。
   - 章末自动接下一章（TXT/MD 本身就是连续文档）。
   - `commands.ts`：把宿主命令转发给当前活跃会话。
8. **样式**
   - `tokens.css` 使用 `--vscode-*` 变量跟随主题；自定义主题变量；中文字体回退栈；高对比度与 `prefers-reduced-motion`。

### 验证

- 打开 TXT（UTF-8/GBK 各一）与 MD，可正常分章、生成目录、切换分页/滚动。
- 外观浮层改主题/字体/字号/行高/宽度即时生效；改字号和窗口宽度后仍回到原句。
- 鼠标滚轮、键盘、点击分区翻页正常；选区和输入框不误触；章末无缝进入下一章。
- 潜水隐藏与恢复不丢位置；`?` 快捷键帮助可开关。
- 关闭重开、重载 Webview 后自动恢复上次的书和位置。
- 单元测试全部通过，`pnpm build` 通过。

## M2 EPUB

### 任务

1. 打包 `foliate-js`，确认在 Webview CSP 下可加载 EPUB 文件 URI。
2. `epub.ts` 实现 `BookEngine`：
   - 加载与解析、目录、CFI 位置读取与恢复。
   - 排版覆盖（字体、字号、行高、字距、段距、宽度、对齐、主题颜色），关闭或覆盖书籍自带样式时的行为要明确。
   - 内部链接、脚注跳转、跳转历史；图片点击通过共享灯箱展示。
   - 分页/滚动模式切换；章末衔接下一章并预加载相邻章节。
3. 进度接入：CFI + 比例保存到 `progressStore`；重开恢复。
4. 错误处理：损坏包、加密/DRM 明确提示，不绕过。

### 验证

- 打开含目录、图片、脚注、内链的 EPUB，目录跳转和返回正常。
- 外观设置对 EPUB 生效；改字号后 CFI 位置不丢。
- 翻页跨章正常；重开恢复位置。
- 加密 EPUB 显示明确错误。
- EPUB 引擎测试与故障反馈测试通过。

## M3 PDF

### 任务

1. 打包 `pdfjs-dist` 与 worker，确认 Webview CSP 与 worker 加载路径正确。
2. `pdf.ts` 实现 `BookEngine`：
   - 加载文档、页数和 PDF 大纲目录。
   - Canvas 页面渲染 + 文本层；只渲染视口附近页面，离开的页面释放资源。
   - 滚动模式连续加载；分页模式按页翻页。
   - 适应宽度、适应页面、缩放比例预设；窗口尺寸变化时重新排版。
   - 文本选择与复制（通过文本层）。
   - 进度：页码 + 页内偏移 + 全书比例。
3. 错误处理：加密 PDF 提示密码/不支持说明；解析失败给出错误页；大文件显示加载进度。

### 验证

- 打开普通 PDF、带大纲 PDF、大文件 PDF、加密 PDF（错误提示）。
- 滚动/分页切换、缩放、窗口调整正常；只渲染可视区域。
- 重开恢复页码和页内位置；复制文本可用。
- PDF 引擎逻辑测试通过。

## M4 书架、多视图同步与发布准备

### 任务

1. **书架**
   - 扫描 `fishpane.libraryFolders` 中的 EPUB/PDF/TXT/MD；支持手动添加文件。
   - TreeView 显示标题、格式、进度百分比；视图标题按钮添加目录/添加文件/刷新；右键菜单打开到侧边栏、在编辑器中打开、移除、重新定位。
   - 文件删除/移动后的失效处理和提示。
2. **自定义编辑器**
   - `.epub`、`.pdf` 默认注册；`.txt`、`.md` 使用 `option` 优先级，不抢占默认编辑器。
   - 与侧边栏共用 `BookSession`，支持在侧边栏/编辑器之间打开同一本书。
3. **同步与覆盖**
   - 同一本书多视图进度/外观变更广播、去抖、版本比较。
   - 按书外观覆盖的读取、修改、重置。
   - 最近阅读与上次恢复。
4. **合规与文案**
   - 中英文界面（跟随 VS Code 语言或 `fishpane.language`）。
   - `package.nls.json`、`package.nls.zh-cn.json` 命令和设置文案。
   - OutputChannel `FishPane` 日志；错误本地化。
5. **图标与资源**
   - 活动栏图标（单色 SVG，能在浅色/深色主题显示）、扩展图标（小鱼的 PNG）。
   - README 中英文功能、快捷键、隐私声明、灵感来源致谢；LICENSE 和第三方声明。
6. **测试与打包**
   - 单元测试覆盖全部共享逻辑、TXT/MD、重排分页、锚点、配置合并、滚轮/键盘控制器。
   - 扩展集成测试：激活、命令注册、书架、配置、自定义编辑器、侧边栏视图。
   - Webview 开发预览环境手工冒烟清单执行。
   - `pnpm build`、`pnpm test`、`vsce package` 通过；检查 VSIX 不包含源码、测试和 node_modules。
   - 可选发布到 VS Code Marketplace 与 Open VSX（发布动作需用户明确确认）。

### 验证

- 四格式各打开一本，通过侧边栏和编辑器两种形态阅读，进度同步。
- 重启 VS Code 后恢复上次书籍/位置/外观；按书覆盖正确生效。
- 书架目录增删、添加文件和失效提示正常。
- 中文/英文切换正常；VSIX 可本地安装。
- 全部测试和构建检查通过。

## 手工冒烟清单（发布前）

1. EPUB：目录、图片、脚注、内链、主题覆盖、字体/字号变化、跨章翻页、位置恢复。
2. PDF：滚动/分页、缩放、大纲、文本复制、大文件流畅度、位置恢复、加密提示。
3. TXT：UTF-8、GBK、章节识别、自定义章节正则、超长文本分块。
4. MD：表格、任务列表、代码块、图片、标题目录、目录过滤。
5. 交互：滚轮翻页、方向键/空格/PageUp/PageDown、点击分区、跳转历史、潜水、快捷键帮助、图片灯箱。
6. 跨视图：同一本书同时开在侧边栏和编辑器，进度和外观互相同步。
7. 主题：跟随 VS Code 浅色/深色/高对比度，自定义配色。
8. 可靠性：重载窗口、Webview 崩溃恢复、删除正在阅读的文件、错误文件提示。
