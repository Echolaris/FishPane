# FishPane 0.1.3 代码验收

## 环境与复现

2026-12-30，WSL 2 Ubuntu 6.18.33.2，i7-12650H，Node 24.22.0，pnpm 12.18.0，Chromium 161.0.8219.4。使用已有 Playwright Chromium 环境，模块位于项目外时将 PLAYWRIGHT_PATH 设为模块目录。基准固定为 320 × 600 px，滚动布局。生成器无随机输入，按序号生成正文，ZIP 元数据固定。生成目标必须是新目录。

在仓库根目录运行以下命令。WEB 指向本次生产构建的 webview 目录。如需复测旧版，可把 WEB 指向 0.1.2 VSIX 中解出的 extension/dist/webview。两个版本都用同一套新脚本和书库。

```bash
corepack pnpm typecheck
corepack pnpm test
corepack pnpm build
WEB=dist/webview
LIB=test/library-replay
python3 tests/library.py "$LIB"
cmp tests/fixtures/dawn.epub "$LIB/dawn.epub"
node tests/browser/sidebar.mjs "$WEB"
node tests/browser/stability.mjs "$WEB" "$LIB"
for n in 30000 30000 30000 120000; do
  node tests/browser/performance.mjs "$WEB" "$LIB" "$n"
done
```

sidebar 和 stability 针对新版运行。旧版只做性能对照。生产 Webview 通过浏览器路由读取本地文件，宿主消息由测试替身提供。真实 VS Code 窗口、用户配置及磁盘写入由此隔离。单测直接读取新生成的 dawn.epub，保留原两章节元数据、目录、加载失败和文件缺失断言。旧样本保留，测试不再引用它。

书库有 128 本分层重名短书、两本长 TXT、六种编码、超长行、空文件、异常字节、Markdown、含图片及双向链接的自制 EPUB 和损坏副本，共 142 本。missing.uri 指向刻意不存在的文件。自动化覆盖范围包括翻页、滚动、前后跨窗口、定位与筛选、确认和失败重试。旧版的缺失文件与同名路径场景通过独立状态测试或模拟宿主检查，未在 Windows 中操作真实文件选择框。

## 结果

3 万段取三次独立 Chromium 进程的中位数。打开与跳转计至目标块挂载并等待两次动画帧，字号从 18 改到 22，计至两次动画帧。滚动连续 12 次推进至当前已渲染内容末尾，每轮等四帧。切书使用同一负载、十个不同 ID，计入重新读取与渲染，未计入 VS Code 消息往返。内存为 CDP 请求回收后页面 JS 堆，不含 Worker、浏览器进程和原生布局内存。

| 指标 | 0.1.2 | 0.1.3 |
|---|---:|---:|
| 首屏 ms | 362 | 359 |
| 滚动后正文块 | 3120 | 720 |
| 滚动后堆 MiB | 7.22 | 4.28 |
| 跳至 90% ms | 878 | 97 |
| 跳转后正文块 | 27120 | 720 |
| 跳转后堆 MiB | 37.06 | 12.76 |
| 字号重排 ms | 815 | 65 |
| 连续打开十次 ms | 1169 | 1115 |
| 十次后堆 MiB | 5.30 | 4.09 |

目标为跳转后最多 1000 个正文块，跳转和字号重排耗时各减少至少一半。三项目标均达到。首屏与切书只做观察，三次采样不足以判断小幅差异。

12 万段压力测试各跑一次。旧版首屏 473 ms，跳转等待第 108000 段超过 30 秒，停止后续测量。新版首屏 480 ms，跳转 216 ms，重排 57 ms，十次打开 2716 ms。跳转后 720 块，页面堆 41.84 MiB。窗口限制只约束 DOM，Worker 仍解码全书，主线程保存已解析段落，内存仍随书长和已加载位置增长。
