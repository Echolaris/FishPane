import { DEFAULT_APPEARANCE, DEFAULT_NAVIGATION } from '../../../src/shared/configuration'
import type { BookDescriptor, BookLocation } from '../../../src/shared/bookTypes'
import type { HostToWebview, Surface, UiLanguage, WebviewToHost } from '../../../src/shared/protocol'

interface VsCodeApi {
  postMessage(message: unknown): void
  getState(): unknown
  setState(state: unknown): void
}

const SAMPLE_TEXT = [
  '第一章 海边的小屋',
  '海风从窗户吹进来，带着一点咸味。桌上的台灯亮着，光落在摊开的书页上。',
  '在这里写下你想阅读的正文。这个开发预览使用模拟的 VS Code 消息桥，不会连接扩展宿主。',
  '',
  '第二章 夜晚的灯',
  '夜色渐深，远处的灯塔每隔几秒扫过一次。代码编辑器里还留着未提交的改动。',
  '你可以测试外观浮层、目录跳转、分页与滚动切换、键盘翻页、点击分区和潜水模式。',
  '',
  'Chapter 3 The Quiet Morning',
  'The morning was quiet. A single bird landed on the windowsill and looked inside.',
  'Use the arrow keys, space, or the wheel in paginated mode to turn pages.',
].join('\n')

const SAMPLE_MARKDOWN = [
  '# FishPane Dev Preview',
  '',
  '这是一个用于浏览器手工冒烟的 Markdown 示例。',
  '',
  '## 功能',
  '',
  '- 目录与标题层级',
  '- 表格与任务列表',
  '- [x] 已完成',
  '- [ ] 待完成',
  '',
  '| 设置 | 说明 |',
  '| --- | --- |',
  '| 主题 | 跟随 VS Code / 预设 |',
  '| 布局 | 分页 / 滚动 |',
  '',
  '## 代码',
  '',
  '```ts',
  'const answer = 42',
  'console.log(answer)',
  '```',
  '',
  '> 选中文字时不会触发快捷键翻页。',
  '',
  '## English Section',
  '',
  'A short paragraph to verify English typography and line wrapping in the preview.',
].join('\n')

function queryParam(name: string): string | undefined {
  return new URLSearchParams(window.location.search).get(name) ?? undefined
}

export function installMockHost(): void {
  if (typeof window === 'undefined') return
  const existing = (globalThis as unknown as { acquireVsCodeApi?: unknown }).acquireVsCodeApi
  if (typeof existing === 'function') return

  const surface: Surface = 'sidebar'
  const language: UiLanguage = queryParam('lang') === 'en' ? 'en' : 'zh-CN'
  const format = queryParam('format') === 'md' ? 'md' : 'txt'
  const content = format === 'md' ? SAMPLE_MARKDOWN : SAMPLE_TEXT
  const blobUrl = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }))
  const title = format === 'md' ? 'FishPane Dev Preview' : language === 'zh-CN' ? '示例书籍' : 'Sample Book'
  const book: BookDescriptor = {
    id: 'dev-preview-book',
    uri: `file:///dev-preview/sample.${format}`,
    path: `/dev-preview/sample.${format}`,
    name: `sample.${format}`,
    title,
    format,
    size: content.length,
    mtime: Date.now(),
  }

  const state: {
    appearance: typeof DEFAULT_APPEARANCE
    overrides: Record<string, unknown>
    navigation: typeof DEFAULT_NAVIGATION
    flow: 'paginated' | 'scrolled'
    encoding: string
    location?: BookLocation
  } = {
    appearance: { ...DEFAULT_APPEARANCE },
    overrides: {},
    navigation: { ...DEFAULT_NAVIGATION },
    flow: 'paginated',
    encoding: 'auto',
  }

  const postToWebview = (message: HostToWebview): void => {
    window.postMessage(message, '*')
  }

  const sendOpenBook = (): void => {
    postToWebview({
      type: 'open-book',
      book,
      resourceUri: blobUrl,
      initialLocation: state.location,
      encoding: state.encoding,
      chapterPattern: '',
      flow: state.flow,
    })
    postToWebview({
      type: 'appearance-updated',
      bookId: book.id,
      globalAppearance: state.appearance,
      overrides: state.overrides,
    })
  }

  const handleMessage = (raw: WebviewToHost): void => {
    switch (raw.type) {
      case 'ready':
        postToWebview({
          type: 'init',
          version: 1,
          surface,
          language,
          appearance: state.appearance,
          overrides: state.overrides,
          navigation: state.navigation,
        })
        sendOpenBook()
        return
      case 'save-progress':
        state.location = raw.location
        return
      case 'set-appearance-overrides':
        state.overrides = { ...raw.overrides }
        postToWebview({
          type: 'appearance-updated',
          bookId: book.id,
          globalAppearance: state.appearance,
          overrides: state.overrides,
        })
        return
      case 'set-encoding':
        state.encoding = raw.encoding
        return
      case 'set-flow':
        state.flow = raw.flow
        return
      case 'invoke-command':
        console.info('[FishPane dev host]', raw)
        return
      case 'list-books':
      case 'refresh-books':
        postToWebview({ type: 'books', books: [{ book, fraction: 0 }] })
        return
      case 'open-book-request':
        sendOpenBook()
        return
      case 'remove-book':
      case 'relocate-book':
        postToWebview({ type: 'books', books: [] })
        return
      case 'list-local-fonts':
        postToWebview({
          type: 'local-fonts',
          fonts: ['LXGW WenKai', 'Microsoft YaHei', 'Noto Sans CJK SC', 'SimSun'],
        })
        return
      case 'open-external':
        console.info('[FishPane dev host] opening external URL', raw.url)
        return
      case 'focus':
        return
      default:
        return
    }
  }

  const api: VsCodeApi = {
    postMessage(message: unknown): void {
      if (message && typeof message === 'object' && typeof (message as { type?: unknown }).type === 'string') {
        handleMessage(message as WebviewToHost)
      }
    },
    getState(): unknown {
      return state
    },
    setState(next: unknown): void {
      if (next && typeof next === 'object') Object.assign(state, next)
    },
  }
  ;(globalThis as unknown as { acquireVsCodeApi: () => VsCodeApi }).acquireVsCodeApi = () => api
  window.addEventListener('pagehide', () => URL.revokeObjectURL(blobUrl), { once: true })
}
