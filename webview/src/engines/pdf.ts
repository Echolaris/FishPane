import workerSrc from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import type { PDFDocumentProxy } from 'pdfjs-dist'
import type { BookLocation, TocItem } from '../../../src/shared/bookTypes'
import { EngineError } from './errors'

export interface OpenedPdf {
  pdf: PDFDocumentProxy
  destroy(): Promise<void>
}

export interface PdfOutlineNode {
  title?: string
  dest?: unknown
  items?: PdfOutlineNode[]
}

export type PdfProgress = (progress: number) => void

async function fetchPdfBytes(resourceUri: string, onProgress?: PdfProgress): Promise<Uint8Array> {
  let response: Response
  try {
    response = await fetch(resourceUri)
  } catch (error) {
    throw new EngineError('FILE_UNREADABLE', error)
  }
  if (!response.ok) {
    throw new EngineError(response.status === 404 ? 'FILE_MISSING' : 'FILE_UNREADABLE')
  }
  const total = Number(response.headers.get('content-length')) || 0
  if (!response.body) {
    try {
      const buffer = await response.arrayBuffer()
      onProgress?.(1)
      return new Uint8Array(buffer)
    } catch (error) {
      throw new EngineError('FILE_UNREADABLE', error)
    }
  }
  try {
    const reader = response.body.getReader()
    const chunks: Uint8Array[] = []
    let loaded = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      if (value) {
        chunks.push(value)
        loaded += value.byteLength
        if (total > 0) onProgress?.(Math.min(0.95, loaded / total))
        else onProgress?.(0)
      }
    }
    const result = new Uint8Array(loaded)
    let offset = 0
    for (const chunk of chunks) {
      result.set(chunk, offset)
      offset += chunk.byteLength
    }
    onProgress?.(1)
    return result
  } catch (error) {
    throw new EngineError('FILE_UNREADABLE', error)
  }
}

function pdfErrorCode(error: unknown): 'PDF_PASSWORD' | 'PDF_INVALID' {
  const name = error && typeof error === 'object' ? (error as { name?: unknown }).name : undefined
  if (name === 'PasswordException') return 'PDF_PASSWORD'
  return 'PDF_INVALID'
}

export async function loadPdfDocument(resourceUri: string, onProgress?: PdfProgress): Promise<OpenedPdf> {
  const data = await fetchPdfBytes(resourceUri, onProgress)
  if (data.byteLength === 0) throw new EngineError('PDF_INVALID')
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = workerSrc
  const task = pdfjs.getDocument({
    data,
    useSystemFonts: true,
    verbosity: 0,
  })
  task.onProgress = ({ loaded, total }: { loaded: number; total: number }) => {
    if (total > 0) onProgress?.(Math.min(1, 0.95 + (loaded / total) * 0.05))
  }
  let pdf: PDFDocumentProxy
  try {
    pdf = await task.promise
  } catch (error) {
    await task.destroy().catch(() => {})
    throw new EngineError(pdfErrorCode(error), error)
  }
  return {
    pdf,
    destroy: async () => {
      try {
        await task.destroy()
      } catch {
        // 忽略销毁阶段的取消错误
      }
    },
  }
}

export async function pdfOutlineToToc(
  outline: PdfOutlineNode[] | null | undefined,
  resolveHref: (dest: unknown) => Promise<string | undefined>,
): Promise<TocItem[]> {
  if (!Array.isArray(outline)) return []
  const result: TocItem[] = []
  for (const item of outline) {
    if (!item || typeof item !== 'object') continue
    const label = typeof item.title === 'string' && item.title.trim() ? item.title.trim() : 'Untitled'
    const href = await resolveHref(item.dest)
    const children = await pdfOutlineToToc(item.items, resolveHref)
    if (!href && children.length === 0) continue
    result.push({ label, href: href ?? '', children: children.length > 0 ? children : undefined })
  }
  return result
}

export async function getPdfToc(pdf: PDFDocumentProxy): Promise<TocItem[]> {
  let outline: PdfOutlineNode[] | null
  try {
    outline = (await pdf.getOutline()) as PdfOutlineNode[] | null
  } catch {
    return []
  }
  return pdfOutlineToToc(outline, async (dest) => {
    try {
      let explicit = dest
      if (typeof dest === 'string') explicit = await pdf.getDestination(dest)
      if (!Array.isArray(explicit) || explicit.length === 0) return undefined
      const first = explicit[0] as unknown
      let pageIndex: number | null = null
      if (typeof first === 'number') {
        pageIndex = Math.floor(first)
      } else if (first && typeof first === 'object' && 'num' in first) {
        pageIndex = await pdf.getPageIndex(first as { num: number; gen: number })
      }
      if (pageIndex === null || !Number.isFinite(pageIndex) || pageIndex < 0 || pageIndex >= pdf.numPages) {
        return undefined
      }
      return `#page-${pageIndex + 1}`
    } catch {
      return undefined
    }
  })
}

export function makePdfLocation(page: number, offset: number, pageCount: number): BookLocation {
  const pages = Math.max(1, Math.floor(Number.isFinite(pageCount) ? pageCount : 1))
  const safePage = Math.min(pages, Math.max(1, Math.floor(Number.isFinite(page) ? page : 1)))
  const safeOffset = Math.min(1, Math.max(0, Number.isFinite(offset) ? offset : 0))
  const fraction = Math.min(1, Math.max(0, (safePage - 1 + safeOffset) / pages))
  return { type: 'pdf', page: safePage, offset: safeOffset, fraction }
}

export function pdfLocationFromFraction(fraction: number, pageCount: number): BookLocation {
  const pages = Math.max(1, Math.floor(Number.isFinite(pageCount) ? pageCount : 1))
  const safeFraction = Math.min(1, Math.max(0, Number.isFinite(fraction) ? fraction : 0))
  if (safeFraction >= 1) return makePdfLocation(pages, 1, pages)
  const position = safeFraction * pages
  const page = Math.min(pages, Math.floor(position) + 1)
  const offset = Math.min(1, Math.max(0, position - (page - 1)))
  return makePdfLocation(page, offset, pages)
}

export function normalizePdfLocation(location: BookLocation, pageCount: number): BookLocation {
  if (location.type !== 'pdf') return makePdfLocation(1, 0, pageCount)
  return makePdfLocation(location.page, location.offset, pageCount)
}

export function parsePdfHref(href: string): number | undefined {
  const match = /^#page-(\d+)$/.exec(href)
  if (!match) return undefined
  const page = Number(match[1])
  return Number.isInteger(page) && page >= 1 ? page : undefined
}
