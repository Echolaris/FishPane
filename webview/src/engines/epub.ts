import { EPUB } from 'foliate-js/epub.js'
import type { EpubTocItem } from 'foliate-js/epub.js'
import type { TocItem } from '../../../src/shared/bookTypes'
import type { AppearanceSettings } from '../../../src/shared/configuration'
import { EngineError } from './errors'

const ALLOWED_ENCRYPTION = new Set([
  'http://www.idpf.org/2008/embedding',
  'http://ns.adobe.com/pdf/enc#RC',
])

const EPUB_CONTENT_CSP = [
  "default-src 'none'",
  "img-src blob: data:",
  "style-src blob: data: 'unsafe-inline'",
  'font-src blob: data:',
  'media-src blob: data:',
  "script-src 'none'",
  "object-src 'none'",
  "frame-src 'none'",
  "connect-src 'none'",
].join('; ')

export interface OpenedEpub {
  book: EPUB
  close(): Promise<void>
}

export function hasUnsupportedEncryption(xml: string): boolean {
  if (!xml.trim()) return false
  let document: Document
  try {
    document = new DOMParser().parseFromString(xml, 'application/xml')
  } catch {
    return false
  }
  if (document.querySelector('parsererror')) return false
  const methods = Array.from(document.getElementsByTagName('*')).filter(
    (element) => element.localName === 'EncryptionMethod',
  )
  return methods.some((element) => {
    const algorithm = element.getAttribute('Algorithm')?.trim()
    return !algorithm || !ALLOWED_ENCRYPTION.has(algorithm)
  })
}

export function toToc(items: EpubTocItem[] | undefined): TocItem[] {
  if (!Array.isArray(items)) return []
  const result: TocItem[] = []
  for (const item of items) {
    if (!item || typeof item !== 'object') continue
    const href = typeof item.href === 'string' ? item.href : ''
    const label = typeof item.label === 'string' && item.label.trim() ? item.label.trim() : href || 'Untitled'
    if (!href && !item.subitems?.length) continue
    const children = toToc(item.subitems)
    result.push({ label, href, children: children.length > 0 ? children : undefined })
  }
  return result
}

export function sanitizeEpubContent(content: string, mediaType: string): string {
  const isHtml = mediaType === 'application/xhtml+xml' || mediaType === 'text/html'
  const isSvg = mediaType === 'image/svg+xml'
  if (!isHtml && !isSvg) return content
  if (!content.trim()) return content
  let document: Document
  try {
    document = new DOMParser().parseFromString(content, mediaType)
  } catch {
    return content
  }
  if (mediaType !== 'text/html' && document.querySelector('parsererror')) return content

  for (const element of Array.from(document.querySelectorAll('script, iframe, object, embed, base'))) {
    element.remove()
  }
  for (const element of Array.from(document.querySelectorAll('meta'))) {
    if ((element.getAttribute('http-equiv') ?? '').toLowerCase() === 'refresh') element.remove()
  }
  for (const element of Array.from(document.querySelectorAll('*'))) {
    for (const attribute of Array.from(element.attributes)) {
      const name = attribute.name.toLowerCase()
      if (name.startsWith('on')) {
        element.removeAttribute(attribute.name)
      } else if (
        (name === 'href' || name === 'src' || name === 'xlink:href') &&
        /^\s*(?:javascript|vbscript):/i.test(attribute.value)
      ) {
        element.removeAttribute(attribute.name)
      }
    }
  }

  if (isHtml) {
    try {
      const namespace = document.documentElement.namespaceURI ?? 'http://www.w3.org/1999/xhtml'
      let head: Element | null = document.head ?? document.getElementsByTagName('head')[0] ?? null
      if (!head) {
        head = document.createElementNS(namespace, 'head')
        document.documentElement.insertBefore(head, document.documentElement.firstChild)
      }
      const meta = document.createElementNS(namespace, 'meta')
      meta.setAttribute('http-equiv', 'Content-Security-Policy')
      meta.setAttribute('content', EPUB_CONTENT_CSP)
      head.insertBefore(meta, head.firstChild)
    } catch {
      return content
    }
  }

  return new XMLSerializer().serializeToString(document)
}

export function installEpubSanitizer(book: EPUB): void {
  const target = book.transformTarget
  if (!target) return
  target.addEventListener('data', (event) => {
    const detail = (event as CustomEvent<{ type?: string; data?: unknown }>).detail
    if (
      !detail ||
      (detail.type !== 'application/xhtml+xml' &&
        detail.type !== 'text/html' &&
        detail.type !== 'image/svg+xml')
    ) {
      return
    }
    const mediaType = detail.type
    detail.data = Promise.resolve(detail.data).then((data) =>
      typeof data === 'string' ? sanitizeEpubContent(data, mediaType) : data,
    )
  })
}

export async function openEpubFile(resourceUri: string): Promise<OpenedEpub> {
  let response: Response
  try {
    response = await fetch(resourceUri, { signal: AbortSignal.timeout(30000) })
  } catch (error) {
    throw new EngineError('FILE_UNREADABLE', error)
  }
  if (!response.ok) {
    throw new EngineError(response.status === 404 ? 'FILE_MISSING' : 'FILE_UNREADABLE')
  }
  let buffer: ArrayBuffer
  try {
    buffer = await response.arrayBuffer()
  } catch {
    throw new EngineError('FILE_UNREADABLE')
  }
  if (buffer.byteLength < 4) throw new EngineError('EPUB_INVALID')

  const zip = await import('foliate-js/vendor/zip.js')
  zip.configure({ useWebWorkers: false })
  let reader: InstanceType<typeof zip.ZipReader> | undefined
  let book: EPUB | undefined
  try {
    reader = new zip.ZipReader(new zip.BlobReader(new File([buffer], 'book.epub')))
    const entries = await reader.getEntries()
    const map = new Map(entries.map((entry) => [entry.filename, entry]))
    const loadText = async (name: string): Promise<string | null> => {
      const entry = map.get(name)
      if (!entry) return null
      const value = await entry.getData(new zip.TextWriter())
      return typeof value === 'string' ? value : String(value ?? '')
    }
    const loadBlob = async (name: string): Promise<Blob | null> => {
      const entry = map.get(name)
      if (!entry) return null
      return (await entry.getData(new zip.BlobWriter())) as Blob
    }
    const getSize = (name: string): number => map.get(name)?.uncompressedSize ?? 0

    const encryption = await loadText('META-INF/encryption.xml')
    if (encryption && hasUnsupportedEncryption(encryption)) throw new EngineError('EPUB_DRM')

    book = await new EPUB({ loadText, loadBlob, getSize }).init()
    if (!Array.isArray(book.sections) || book.sections.length === 0) {
      throw new EngineError('EPUB_INVALID')
    }
    installEpubSanitizer(book)
    return {
      book,
      close: async () => {
        try {
          book?.destroy()
        } finally {
          await reader?.close().catch(() => {})
        }
      },
    }
  } catch (error) {
    try {
      book?.destroy()
    } catch {
      // ignore cleanup failures
    }
    await reader?.close().catch(() => {})
    if (error instanceof EngineError) throw error
    throw new EngineError('EPUB_INVALID', error)
  }
}

export interface EpubThemeColors {
  background: string
  foreground: string
  surface: string
  border: string
  muted: string
  accent: string
  link: string
}

export function buildEpubStyles(
  settings: AppearanceSettings,
  colors: EpubThemeColors,
  fontFamily: string,
): string {
  const align = settings.textAlign
  return [
    '@namespace epub "http://www.idpf.org/2007/ops";',
    `html, body { background: ${colors.background} !important; color: ${colors.foreground} !important; }`,
    `body { font-family: ${fontFamily} !important; font-size: ${settings.fontSize}px !important; line-height: ${settings.lineHeight} !important; letter-spacing: ${settings.letterSpacing}em !important; text-align: ${align} !important; overflow-wrap: break-word; line-break: strict; }`,
    `p, li, blockquote, dd, dt, figcaption { line-height: ${settings.lineHeight} !important; letter-spacing: ${settings.letterSpacing}em !important; text-align: ${align} !important; }`,
    `p { margin-bottom: ${settings.paragraphSpacing}em !important; }`,
    `a { color: ${colors.link} !important; }`,
    'img, svg, image { max-width: 100% !important; height: auto !important; }',
    'pre { white-space: pre-wrap !important; }',
    `blockquote { border-left: 3px solid ${colors.border}; padding-left: 0.8em; color: ${colors.muted}; }`,
    `hr { border-color: ${colors.border}; }`,
    `::selection { background: color-mix(in srgb, ${colors.accent} 35%, transparent); }`,
  ].join('\n')
}

export function resolveFrameColors(baseTheme: EpubThemeColors): EpubThemeColors {
  const element = document.createElement('span')
  element.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none;border-top:1px solid transparent'
  document.body.appendChild(element)
  try {
    element.style.color = baseTheme.foreground
    const foreground = window.getComputedStyle(element).color || baseTheme.foreground
    element.style.color = foreground
    const resolveBorder = (value: string): string => {
      element.style.borderTopColor = value
      return window.getComputedStyle(element).borderTopColor || value
    }
    const resolveBackground = (value: string): string => {
      element.style.backgroundColor = value
      return window.getComputedStyle(element).backgroundColor || value
    }
    const resolveColor = (value: string): string => {
      element.style.color = value
      return window.getComputedStyle(element).color || value
    }
    return {
      background: resolveBackground(baseTheme.background),
      foreground,
      surface: resolveBackground(baseTheme.surface),
      border: resolveBorder(baseTheme.border),
      muted: resolveColor(baseTheme.muted),
      accent: resolveColor(baseTheme.accent),
      link: resolveColor(baseTheme.link),
    }
  } finally {
    element.remove()
  }
}

export function resolveEpubFontFamily(fontFamily: string): string {
  const bodyFont = window.getComputedStyle(document.body).fontFamily || 'sans-serif'
  const editorFont =
    window.getComputedStyle(document.documentElement).getPropertyValue('--vscode-editor-font-family') ||
    '"Cascadia Mono", Consolas, monospace'
  return fontFamily
    .replaceAll('var(--vscode-font-family)', bodyFont)
    .replaceAll('var(--vscode-editor-font-family)', editorFont)
}
