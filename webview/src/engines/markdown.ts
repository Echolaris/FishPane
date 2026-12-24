import DOMPurify from 'dompurify'
import MarkdownIt from 'markdown-it'
import type { TocItem } from '../../../src/shared/bookTypes'
import { EngineError } from './errors'
import type { FlowBlock, FlowDocument, FlowBlockKind } from './types'

function resolveResourceUrl(raw: string, resourceUri: string): string {
  if (!raw) return raw
  if (/^(?:[a-z][a-z0-9+.-]*:|\/\/)/i.test(raw)) return raw
  try {
    return new URL(raw, resourceUri).toString()
  } catch {
    return raw
  }
}

function renderTaskListMarkers(html: string): string {
  return html.replace(
    /(<li[^>]*>)(<p>)?\[([ xX])\]\s+/g,
    (_match, open: string, paragraph: string | undefined, mark: string) => {
      const checked = mark.toLowerCase() === 'x'
      const box = `<span class="fp-task-box" role="img" aria-label="${checked ? 'checked' : 'unchecked'}">${checked ? '☑' : '☐'}</span> `
      return paragraph ? `${open}${paragraph}${box}` : `${open}${box}`
    },
  )
}

function createMarkdown(resourceUri: string) {
  const md = new MarkdownIt({ html: false, linkify: true, breaks: false, typographer: false })
  const defaultImage =
    md.renderer.rules.image ??
    ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options))
  md.renderer.rules.image = (tokens, idx, options, env, self) => {
    const token = tokens[idx]
    const src = token?.attrGet('src')
    if (typeof src === 'string' && src) token?.attrSet('src', resolveResourceUrl(src, resourceUri))
    token?.attrSet('loading', 'lazy')
    return defaultImage(tokens, idx, options, env, self)
  }
  return md
}

function kindForElement(element: Element): FlowBlockKind {
  const tag = element.tagName
  if (/^H[1-6]$/.test(tag)) return 'heading'
  if (tag === 'PRE') return 'code'
  if (tag === 'BLOCKQUOTE') return 'blockquote'
  if (tag === 'UL' || tag === 'OL') return 'list'
  if (tag === 'TABLE') return 'table'
  if (tag === 'P' && element.querySelector('img') && !(element.textContent ?? '').trim()) return 'image'
  if (tag === 'IMG') return 'image'
  return 'paragraph'
}

function appendTocItem(toc: TocItem[], stack: { level: number; item: TocItem }[], level: number, item: TocItem): void {
  while (stack.length > 0 && (stack[stack.length - 1]?.level ?? 0) >= level) stack.pop()
  const parent = stack[stack.length - 1]
  if (parent) {
    parent.item.children = parent.item.children ?? []
    parent.item.children.push(item)
  } else {
    toc.push(item)
  }
  stack.push({ level, item })
}

export function renderMarkdownDocument(text: string, resourceUri: string, fallbackTitle?: string): FlowDocument {
  if (!text.trim()) throw new EngineError('BOOK_EMPTY')
  const md = createMarkdown(resourceUri)
  let html: string
  try {
    html = renderTaskListMarkers(md.render(text))
  } catch (error) {
    throw new EngineError('MD_RENDER', error)
  }
  const sanitized = DOMPurify.sanitize(html, {
    FORBID_TAGS: ['style', 'script', 'iframe', 'object', 'embed', 'form', 'button', 'textarea', 'select'],
    FORBID_ATTR: ['style', 'tabindex', 'contenteditable'],
    ADD_ATTR: ['loading'],
  })
  const template = document.createElement('template')
  template.innerHTML = String(sanitized)

  const blocks: FlowBlock[] = []
  const toc: TocItem[] = []
  const tocStack: { level: number; item: TocItem }[] = []
  let title: string | undefined = fallbackTitle
  let titleFromHeading = false
  let currentChapter: string | undefined

  for (const child of Array.from(template.content.childNodes)) {
    let element: Element
    if (child.nodeType === Node.TEXT_NODE) {
      const textContent = (child.textContent ?? '').trim()
      if (!textContent) continue
      element = document.createElement('p')
      element.textContent = textContent
    } else if (child.nodeType === Node.ELEMENT_NODE) {
      element = child as Element
    } else {
      continue
    }

    const visibleText = (element.textContent ?? '').replace(/\s+/g, ' ').trim()
    if (!visibleText && !element.querySelector('img')) continue

    const index = blocks.length
    const kind = kindForElement(element)
    const headingLevel = kind === 'heading' ? Number(element.tagName.slice(1)) : undefined
    if (kind === 'heading' && visibleText) {
      currentChapter = visibleText
      const tocItem: TocItem = { label: visibleText, href: `#block-${index}` }
      appendTocItem(toc, tocStack, headingLevel ?? 1, tocItem)
      if (!titleFromHeading && headingLevel === 1) {
        title = visibleText
        titleFromHeading = true
      }
    }
    blocks.push({
      index,
      id: `block-${index}`,
      html: element.outerHTML,
      text: visibleText,
      kind,
      headingLevel,
      chapterTitle: currentChapter,
      chapterStart: kind === 'heading' && (headingLevel ?? 1) <= 2,
    })
  }

  if (blocks.length === 0) throw new EngineError('BOOK_EMPTY')
  return { format: 'md', title, blocks, toc }
}
