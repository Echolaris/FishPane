# FishPane Reader

工作间隙，随手翻两页书，去别处逛一会儿。

[从插件市场安装](https://marketplace.visualstudio.com/items?itemName=fishpane.fishpane) · [下载 VSIX](https://github.com/Echolaris/FishPane/releases/latest) · [使用指南](docs/GUIDE.zh-CN.md) · [English](README.md)

![在 VS Code 侧边栏读《潮汐来信》，右侧是正在编辑的 TypeScript 文件](docs/media/reading.png)

## 怎么打开一本书？

在 VS Code 里按 `Ctrl+Shift+P`，输入 `FishPane: 打开文件...`，选一本书就能读。如果文件就在左边的资源管理器里，右键选「FishPane: 在侧边栏打开」也行。

喜欢一页一页读就按空格翻页，习惯滚动阅读就点右上角的 **Aa**，在「布局」里选「滚动」。想换本书，点底部的书架图标。

![从书架打开《潮汐来信》，换成纸张主题，搜索「海图」，再切回资源管理器](docs/media/demo.gif)

| 书架 | 目录 |
| --- | --- |
| ![书架里的书名、格式和阅读进度](docs/media/shelf.png) | ![高亮当前章的目录和章名搜索框](docs/media/contents.png) |
| 可以一次把整个文件夹加到书架，再按书名筛选。批量移除书籍时，原文件还在。 | TXT 小说会按章名自动分章。EPUB 用书里的目录，Markdown 则按标题层级列出。 |
| **排版** | **全文搜索** |
| ![为当前这本书选择主题和字体](docs/media/appearance.png) | ![搜索「海图」找到四处原文](docs/media/search.png) |
| 小说用宋体、米白底，笔记跟着编辑器用深色。每本书的字号、配色和翻页方式都可以单独设。 | 比如想找书里第一次提到海图的地方，按 `Ctrl+F` 搜「海图」，点第一条结果就能跳过去。想留个记号，可以加书签。 |

## 常见问题

**TXT 打开全是乱码，怎么办？** 试试手动切换编码，比如 GB18030、Big5 或 Shift_JIS。如果文字正常但分章不对，可以[自定义分章规则](docs/GUIDE.zh-CN.md#txt)。

**能看带图的书吗？** EPUB 里的插图可以点开放大，书内链接也能跳转。带 DRM 保护的 EPUB 暂时打不开。Markdown 支持本地图片、表格、任务列表和代码块。

**为什么不支持 PDF？** PDF 的版面通常是固定的。把一整页缩到侧边栏那么宽，字就太小了，放大后又得左右拖着读。

**书会上传吗？** 不会。FishPane 在本地读书，不需要账号，不联网，也不收集使用数据。进度和书签另存，不改原文件。

## 安装

需要 VS Code 1.88 或更高版本。在扩展面板搜索 `@id:fishpane.fishpane`，点击「安装」。如果已经下载了 VSIX，打开扩展面板右上角的「…」菜单，选择「从 VSIX 安装」。

阅读时按 `?` 查看快捷键。完整设置和开发说明见[中文使用指南](docs/GUIDE.zh-CN.md)。

[更新记录](CHANGELOG.md) · [反馈问题](https://github.com/Echolaris/FishPane/issues) · [MIT 许可证](LICENSE) · [第三方许可](THIRD_PARTY_NOTICES.md)
