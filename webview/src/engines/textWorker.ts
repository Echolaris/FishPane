import type { TocItem } from '../../../src/shared/bookTypes'
import { decodeText } from './decode'
import { EngineError } from './errors'
import { compileChapterMatcher, parseTextLinesChunk } from './text'
import type { FlowBlock, SearchMatch } from './types'

interface OpenRequest {
  type: 'open'
  id: number
  buffer: ArrayBuffer
  encoding?: string
  chapterPattern?: string
  title?: string
  initialBlocks: number
}

interface LoadRequest {
  type: 'load'
  id: number
  upTo: number
}

interface SearchRequest {
  type: 'search'
  id: number
  query: string
}

type WorkerRequest = OpenRequest | LoadRequest | SearchRequest

type WorkerResponse =
  | {
      type: 'blocks'
      id: number
      blocks: FlowBlock[]
      toc?: TocItem[]
      totalBlocks: number
      loadedBlocks: number
      done: boolean
      encoding?: string
    }
  | { type: 'toc'; toc: TocItem[] }
  | { type: 'search-results'; id: number; matches: SearchMatch[] }
  | { type: 'error'; id: number; code?: string; message: string }

interface ParseState {
  lines: string[]
  matcher: (line: string) => boolean
  title?: string
  lineIndex: number
  blockIndex: number
  totalBlocks: number
  currentChapter?: string
  done: boolean
}

const scope = self as unknown as {
  postMessage(message: WorkerResponse): void
  onmessage: ((event: MessageEvent<WorkerRequest>) => void) | null
}

let state: ParseState | undefined

function send(message: WorkerResponse): void {
  scope.postMessage(message)
}

function countBlocks(lines: string[]): number {
  let total = 0
  for (const raw of lines) {
    if (raw.trim()) total += 1
  }
  return total
}

function parseUntil(current: ParseState, upTo: number): { blocks: FlowBlock[]; toc: TocItem[] } {
  const blocks: FlowBlock[] = []
  const toc: TocItem[] = []
  while (!current.done && current.blockIndex < upTo) {
    const endLine = Math.min(current.lines.length, current.lineIndex + 1024)
    const chunk = parseTextLinesChunk(current.lines, {
      chapterMatcher: current.matcher,
      title: current.title,
      startLine: current.lineIndex,
      endLine,
      startIndex: current.blockIndex,
      currentChapter: current.currentChapter,
    })
    blocks.push(...chunk.blocks)
    toc.push(...chunk.toc)
    current.lineIndex = chunk.nextLine
    current.blockIndex = chunk.nextIndex
    current.currentChapter = chunk.currentChapter
    if (current.lineIndex >= current.lines.length) current.done = true
  }
  return { blocks, toc }
}

function scheduleTocScan(current: ParseState): void {
  setTimeout(() => {
    if (state !== current) return
    const toc: TocItem[] = []
    let index = 0
    for (const raw of current.lines) {
      const line = raw.trim()
      if (!line) continue
      if (current.matcher(line)) toc.push({ label: line, href: `#block-${index}` })
      index += 1
    }
    send({ type: 'toc', toc })
  }, 0)
}

function handleOpen(request: OpenRequest): void {
  try {
    const decoded = decodeText(request.buffer, request.encoding)
    const lines = decoded.text.replace(/\r\n?/g, '\n').split('\n')
    const totalBlocks = countBlocks(lines)
    if (totalBlocks === 0) throw new EngineError('BOOK_EMPTY')
    const current: ParseState = {
      lines,
      matcher: compileChapterMatcher(request.chapterPattern),
      title: request.title,
      lineIndex: 0,
      blockIndex: 0,
      totalBlocks,
      currentChapter: request.title,
      done: false,
    }
    state = current
    const upTo = Math.min(totalBlocks, Math.max(1, request.initialBlocks))
    const parsed = parseUntil(current, upTo)
    send({
      type: 'blocks',
      id: request.id,
      blocks: parsed.blocks,
      toc: parsed.toc,
      totalBlocks,
      loadedBlocks: current.blockIndex,
      done: current.done,
      encoding: decoded.encoding,
    })
    scheduleTocScan(current)
  } catch (error) {
    send({
      type: 'error',
      id: request.id,
      code: error instanceof EngineError ? error.code : undefined,
      message: error instanceof Error ? error.message : String(error),
    })
  }
}

const MAX_SEARCH_RESULTS = 200
const SNIPPET_CONTEXT = 30

function handleSearch(request: SearchRequest): void {
  const query = request.query.trim()
  if (!state || !query) {
    send({ type: 'search-results', id: request.id, matches: [] })
    return
  }
  const needle = query.toLocaleLowerCase()
  const matches: SearchMatch[] = []
  let blockIndex = 0
  for (const raw of state.lines) {
    const text = raw.trim()
    if (!text) continue
    const haystack = text.toLocaleLowerCase()
    let from = 0
    while (matches.length < MAX_SEARCH_RESULTS) {
      const position = haystack.indexOf(needle, from)
      if (position < 0) break
      const end = position + query.length
      matches.push({
        block: blockIndex,
        offset: position,
        pre: text.slice(Math.max(0, position - SNIPPET_CONTEXT), position),
        match: text.slice(position, end),
        post: text.slice(end, end + SNIPPET_CONTEXT),
      })
      from = position + Math.max(1, needle.length)
    }
    if (matches.length >= MAX_SEARCH_RESULTS) break
    blockIndex += 1
  }
  send({ type: 'search-results', id: request.id, matches })
}

function handleLoad(request: LoadRequest): void {
  if (!state) {
    send({ type: 'error', id: request.id, message: 'Document is not open' })
    return
  }
  try {
    const parsed = parseUntil(state, request.upTo)
    send({
      type: 'blocks',
      id: request.id,
      blocks: parsed.blocks,
      totalBlocks: state.totalBlocks,
      loadedBlocks: state.blockIndex,
      done: state.done,
    })
  } catch (error) {
    send({
      type: 'error',
      id: request.id,
      code: error instanceof EngineError ? error.code : undefined,
      message: error instanceof Error ? error.message : String(error),
    })
  }
}

scope.onmessage = (event: MessageEvent<WorkerRequest>): void => {
  const request = event.data
  if (request.type === 'open') handleOpen(request)
  else if (request.type === 'load') handleLoad(request)
  else if (request.type === 'search') handleSearch(request)
}
