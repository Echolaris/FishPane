import type { TocItem } from '../../../src/shared/bookTypes'

export type FlowBlockKind = 'heading' | 'paragraph' | 'code' | 'blockquote' | 'list' | 'table' | 'image' | 'other'

export interface FlowBlock {
  index: number
  id: string
  html: string
  text: string
  kind: FlowBlockKind
  headingLevel?: number
  chapterTitle?: string
  chapterStart?: boolean
}

export interface FlowDocument {
  format: 'txt' | 'md'
  title?: string
  blocks: FlowBlock[]
  toc: TocItem[]
  encoding?: string
  warnings?: string[]
  totalBlocks?: number
}

export interface FlowLoadInput {
  format: 'txt' | 'md'
  resourceUri: string
  title?: string
  encoding?: string
  chapterPattern?: string
}

export interface FlowLoadOptions {
  initialBlock?: number
  onBlocks?: (blocks: FlowBlock[], totalBlocks: number) => void
  onToc?: (toc: TocItem[]) => void
}

export interface FlowDocumentSession {
  document: FlowDocument
  loadedBlocks(): number
  loadBlocks(upToCount: number): Promise<void>
  dispose(): void
}

export interface FlowStatus {
  location: import('../../../src/shared/bookTypes').BookLocation
  fraction: number
  chapter?: string
  tocHref?: string
  page?: number
  pages?: number
  atStart: boolean
  atEnd: boolean
}
