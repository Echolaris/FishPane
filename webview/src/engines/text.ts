import type { TocItem } from '../../../src/shared/bookTypes'
import { EngineError } from './errors'
import type { FlowBlock, FlowDocument } from './types'

const DEFAULT_CHAPTER_PATTERN = String.raw`^(?:第[0-9０-９零〇一二三四五六七八九十百千万两]+[章节回卷部篇集]|序章|序言|前言|引子|楔子|尾声|后记|番外[0-9一二三四五六七八九十]*)(?:[\s:：、.．\-—]+.*)?$|^(?:chapter|part|book|volume|section|prologue|epilogue|preface|introduction|afterword)\b(?:\s+(?:[0-9]+|[ivxlcdm]+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve))?(?:\s*[:：.\-—–]\s*.*)?$`

export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

export function compileChapterMatcher(customPattern?: string): (line: string) => boolean {
  let matcher: RegExp | undefined
  if (customPattern && customPattern.trim()) {
    try {
      matcher = new RegExp(customPattern)
    } catch {
      matcher = undefined
    }
  }
  const defaultMatcher = new RegExp(DEFAULT_CHAPTER_PATTERN, 'i')
  const maxLength = matcher ? 160 : 80
  return (line: string): boolean => {
    if (line.length > maxLength) return false
    if (matcher) {
      matcher.lastIndex = 0
      return matcher.test(line)
    }
    return defaultMatcher.test(line)
  }
}

export interface ParsedTextDocument {
  blocks: FlowBlock[]
  toc: TocItem[]
}

export interface TextChunkOptions {
  chapterMatcher: (line: string) => boolean
  title?: string
  startLine: number
  endLine: number
  startIndex: number
  currentChapter?: string
}

export interface TextChunkResult extends ParsedTextDocument {
  currentChapter?: string
  nextLine: number
  nextIndex: number
}

export function parseTextLinesChunk(lines: string[], options: TextChunkOptions): TextChunkResult {
  const { chapterMatcher, startLine, endLine, startIndex } = options
  const blocks: FlowBlock[] = []
  const toc: TocItem[] = []
  let currentChapter = options.currentChapter ?? options.title
  const limit = Math.min(lines.length, Math.max(startLine, endLine))

  for (let lineIndex = startLine; lineIndex < limit; lineIndex += 1) {
    const line = (lines[lineIndex] ?? '').trim()
    if (!line) continue
    const index = startIndex + blocks.length
    if (chapterMatcher(line)) {
      currentChapter = line
      blocks.push({
        index,
        id: `block-${index}`,
        html: `<h2>${escapeHtml(line)}</h2>`,
        text: line,
        kind: 'heading',
        headingLevel: 2,
        chapterStart: true,
        chapterTitle: line,
      })
      toc.push({ label: line, href: `#block-${index}` })
    } else {
      blocks.push({
        index,
        id: `block-${index}`,
        html: `<p>${escapeHtml(line)}</p>`,
        text: line,
        kind: 'paragraph',
        chapterTitle: currentChapter,
      })
    }
  }

  return {
    blocks,
    toc,
    currentChapter,
    nextLine: limit,
    nextIndex: startIndex + blocks.length,
  }
}

export function parseTextDocument(text: string, options: { chapterPattern?: string; title?: string } = {}): ParsedTextDocument {
  const normalized = text.replace(/\r\n?/g, '\n')
  const lines = normalized.split('\n')
  const chapterMatcher = compileChapterMatcher(options.chapterPattern)
  const result = parseTextLinesChunk(lines, {
    chapterMatcher,
    title: options.title,
    startLine: 0,
    endLine: lines.length,
    startIndex: 0,
    currentChapter: options.title,
  })
  return { blocks: result.blocks, toc: result.toc }
}

export function buildTextDocument(text: string, options: { chapterPattern?: string; title?: string } = {}): FlowDocument {
  const { blocks, toc } = parseTextDocument(text, options)
  if (blocks.length === 0) throw new EngineError('BOOK_EMPTY')
  return { format: 'txt', title: options.title, blocks, toc }
}
