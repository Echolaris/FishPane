export type BookFormat = 'epub' | 'pdf' | 'txt' | 'md'

export interface BookDescriptor {
  id: string
  uri: string
  path: string
  name: string
  title: string
  format: BookFormat
  size: number
  mtime: number
  missing?: boolean
}

export interface TocItem {
  label: string
  href: string
  children?: TocItem[]
}

export type BookLocation =
  | { type: 'epub'; cfi: string; fraction: number }
  | { type: 'pdf'; page: number; offset: number; fraction: number }
  | { type: 'text'; block: number; offset: number; fraction: number }

export interface BookProgress {
  location: BookLocation
  updatedAt: number
}

export interface ReaderStatus {
  chapter?: string
  page?: number
  pages?: number
  fraction: number
}

export interface StoredAppState {
  importedBooks: string[]
  recentBooks: string[]
  lastSidebarBook?: string
}

export function flattenToc(items: TocItem[], depth = 0): { item: TocItem; depth: number }[] {
  const result: { item: TocItem; depth: number }[] = []
  for (const item of items) {
    result.push({ item, depth })
    if (item.children?.length) {
      result.push(...flattenToc(item.children, depth + 1))
    }
  }
  return result
}

export function isValidLocation(value: unknown): value is BookLocation {
  if (!value || typeof value !== 'object') return false
  const location = value as Record<string, unknown>
  if (typeof location.fraction !== 'number' || !Number.isFinite(location.fraction)) return false
  if (location.fraction < 0 || location.fraction > 1) return false
  if (location.type === 'epub') return typeof location.cfi === 'string'
  if (location.type === 'pdf') {
    return (
      typeof location.page === 'number' &&
      Number.isInteger(location.page) &&
      location.page >= 1 &&
      typeof location.offset === 'number' &&
      Number.isFinite(location.offset)
    )
  }
  if (location.type === 'text') {
    return (
      typeof location.block === 'number' &&
      Number.isInteger(location.block) &&
      location.block >= 0 &&
      typeof location.offset === 'number' &&
      Number.isFinite(location.offset) &&
      location.offset >= 0
    )
  }
  return false
}
