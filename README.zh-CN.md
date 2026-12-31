# FishPane Reader

工作间隙，随手翻两页书，去别处逛一会儿。

[从插件市场安装](https://marketplace.visualstudio.com/items?itemName=fishpane.fishpane) · [下载 VSIX](https://github.com/Echolaris/FishPane/releases/latest) · [使用指南](docs/GUIDE.zh-CN.md) · [English](README.md)

![在 VS Code 侧边栏读《潮汐来信》，右侧是正在编辑的 TypeScript 文件](docs/media/tide/reading.png)

## 开始阅读

在 VS Code 的命令面板（`Ctrl+Shift+P`）里选「FishPane: 打开文件...」，就能读本地的 EPUB、TXT 和 Markdown。也可以在资源管理器里右键点击文件，选「FishPane: 在侧边栏打开」。

按空格翻页。习惯滚动阅读的话，点右上角的 **Aa**，在「布局」里选「滚动」。

![从书架打开《潮汐来信》，换成纸张主题，搜索「海图」，再切回资源管理器](docs/media/tide/demo.gif)

## 书架和阅读设置

点底部的书架图标就能换书。选「添加目录」，可以把整个文件夹里的书一起加进来。

| 书架 | 目录 |
| --- | --- |
| ![书架里的书名、格式和阅读进度](docs/media/shelf.png) | ![高亮当前章的目录和章名搜索框](docs/media/contents.png) |
| **排版** | **全文搜索** |
| ![为当前这本书选择主题和字体](docs/media/appearance.png) | ![搜索「海图」找到四处原文](docs/media/search.png) |

每本书可以用不同的字体和配色。按 `Ctrl+F` 搜正文，点搜索结果就能跳到原文。

## 格式与隐私

TXT 出现乱码时，可以手动切换编码。章名没识别出来，可以[自定义分章规则](docs/GUIDE.zh-CN.md#txt)。EPUB 支持书内链接和插图放大，无法打开受 DRM 保护的书。Markdown 支持表格、任务列表、代码块和本地图片。

FishPane 不支持 PDF。整页缩到侧边栏里，字太小，放大了又得左右拖着读。

FishPane 把进度和书签保存在本机，不改原文件。阅读无需登录，插件不联网，也不收集使用数据。

## 安装

需要 VS Code 1.88 或更高版本。在扩展面板搜索 `@id:fishpane.fishpane`，点击「安装」。如果已下载 VSIX，从扩展面板的「…」菜单选择「从 VSIX 安装」。

阅读时按 `?` 查看快捷键。更多用法见[中文使用指南](docs/GUIDE.zh-CN.md)。

[更新记录](CHANGELOG.md) · [反馈问题](https://github.com/Echolaris/FishPane/issues) · [MIT 许可证](LICENSE) · [第三方许可](THIRD_PARTY_NOTICES.md)
