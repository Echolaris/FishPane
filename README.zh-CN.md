# FishPane Reader

**在 VS Code 侧边栏读小说和笔记，代码留在原来的编辑器里。** 支持 EPUB、TXT 和 Markdown，每本书都能单独记住阅读进度、字体和配色。

[从插件市场安装](https://marketplace.visualstudio.com/items?itemName=fishpane.fishpane) · [下载离线安装包](https://github.com/Echolaris/FishPane/releases/latest) · [使用指南](docs/GUIDE.zh-CN.md) · [English](README.md)

![深色主题下，左侧阅读《潮汐来信》，右侧编辑 TypeScript 文件](docs/media/reading.png)

## 打开第一本书

1. 在 VS Code 1.88 或更高版本的扩展面板搜索 `@id:fishpane.fishpane`，点击「安装」。已下载 VSIX 的用户也可以从扩展面板的「…」菜单选择「从 VSIX 安装」。
2. 在资源管理器里右键点击书籍，选择「FishPane: 在侧边栏打开」。书在工作区外时，从命令面板运行「FishPane: 打开文件...」。
3. 按空格翻页。需要查看项目文件时，按 `Alt+Shift+H` 切换到资源管理器，再按一次回到刚才读的位置。

**完全离线。** 无需登录，插件不发起网络请求、不采集遥测，也不会改写原书。

## 看一遍实际操作

从书架打开《潮汐来信》，翻页、查看目录、切换纸张主题，再搜索「海图」，最后用潜水模式切回资源管理器。

![FishPane 侧边栏实录，从打开书架到切回资源管理器](docs/media/demo.gif)

| 书架 | 目录 |
| --- | --- |
| ![书架显示书名、格式和阅读进度](docs/media/shelf.png) | ![目录高亮当前章节，顶部可搜索章名](docs/media/contents.png) |
| 添加单本书或整个目录，按书名筛选，批量移除书架记录时保留磁盘原书。 | TXT 自动分章，EPUB 使用书内目录，Markdown 按标题层级导航。 |
| **每本书的外观** | **全文搜索** |
| ![打开外观菜单，选择主题和字体](docs/media/appearance.png) | ![纸张主题下搜索海图，列出四处匹配](docs/media/search.png) |
| 给小说选宋体和纸张主题，让技术笔记跟随编辑器配色。分页和滚动可以切换。 | 按 `Ctrl+F` 搜索正文，点选结果跳到原文。想重读的段落可以加书签。 |

## 阅读小技巧

- **TXT** 遇到乱码时可手动切换 GB18030、Big5、Shift_JIS 等编码。章名格式特殊时可以自定义分章规则。
- **EPUB** 支持书内链接和图片放大，暂不支持受 DRM 保护的书籍。
- **Markdown** 支持表格、任务列表、代码块和本地图片。
- **为什么不支持 PDF？** PDF 的固定版面在窄栏中通常需要来回缩放，FishPane 专注于能随栏宽重新排版的格式。

阅读时按 `?` 查看快捷键。更多设置、分章规则和开发说明见[中文使用指南](docs/GUIDE.zh-CN.md)。

[更新记录](CHANGELOG.md) · [反馈问题](https://github.com/Echolaris/FishPane/issues) · [MIT 许可证](LICENSE) · [第三方许可](THIRD_PARTY_NOTICES.md)
