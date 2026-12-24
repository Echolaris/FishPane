import type { BookFormat } from './bookTypes'

const EXTENSIONS: Record<string, BookFormat> = {
  '.epub': 'epub',
  '.pdf': 'pdf',
  '.txt': 'txt',
  '.md': 'md',
  '.markdown': 'md',
}

export function formatFromPath(filePath: string): BookFormat | undefined {
  const lower = filePath.toLowerCase()
  const dot = lower.lastIndexOf('.')
  if (dot < 0) return undefined
  return EXTENSIONS[lower.slice(dot)]
}

export function isSupportedBookPath(filePath: string): boolean {
  return formatFromPath(filePath) !== undefined
}

export const SUPPORTED_EXTENSIONS = Object.keys(EXTENSIONS)

export function viewTypeForFormat(format: BookFormat): string {
  if (format === 'epub') return 'fishpane.epub'
  if (format === 'pdf') return 'fishpane.pdf'
  return 'fishpane.text'
}
