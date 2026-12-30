import type { TocItem } from '../../../src/shared/bookTypes'
import type { FishPaneErrorCode } from '../../../src/shared/errors'
import { decodeText } from './decode'
import { EngineError } from './errors'
import { renderMarkdownDocument } from './markdown'
import { buildTextDocument } from './text'
import type { FlowBlock, FlowDocument, FlowDocumentSession, FlowLoadInput, FlowLoadOptions, SearchMatch } from './types'
import TextWorker from './textWorker?worker&inline'

const FIRST_CHUNK = 240

interface BlocksMessage {
  type: 'blocks'
  id: number
  blocks: FlowBlock[]
  toc?: TocItem[]
  totalBlocks: number
  loadedBlocks: number
  done: boolean
  encoding?: string
}

interface ErrorMessage {
  type: 'error'
  id: number
  code?: string
  message: string
}

interface SearchResultsMessage {
  type: 'search-results'
  id: number
  matches: SearchMatch[]
}

type WorkerMessage = BlocksMessage | { type: 'toc'; toc: TocItem[] } | ErrorMessage | SearchResultsMessage

type WorkerReply = BlocksMessage | SearchResultsMessage

function toEngineError(message: ErrorMessage): Error {
  if (message.code) return new EngineError(message.code as FishPaneErrorCode)
  return new Error(message.message)
}

async function readBytes(resourceUri: string): Promise<ArrayBuffer> {
  try {
    const response = await fetch(resourceUri, { signal: AbortSignal.timeout(30000) })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    return await response.arrayBuffer()
  } catch (error) {
    throw new EngineError('FILE_UNREADABLE', error)
  }
}

function searchBlocks(blocks: FlowBlock[], query: string): SearchMatch[] {
  const trimmed = query.trim()
  if (!trimmed) return []
  const needle = trimmed.toLocaleLowerCase()
  const matches: SearchMatch[] = []
  for (const block of blocks) {
    const text = block.text
    if (!text) continue
    const haystack = text.toLocaleLowerCase()
    let from = 0
    while (matches.length < 200) {
      const position = haystack.indexOf(needle, from)
      if (position < 0) break
      const end = position + trimmed.length
      matches.push({
        block: block.index,
        offset: position,
        pre: text.slice(Math.max(0, position - 30), position),
        match: text.slice(position, end),
        post: text.slice(end, end + 30),
      })
      from = position + Math.max(1, needle.length)
    }
    if (matches.length >= 200) break
  }
  return matches
}

function createFallbackSession(buffer: ArrayBuffer, input: FlowLoadInput): FlowDocumentSession {
  const decoded = decodeText(buffer, input.encoding)
  const document = buildTextDocument(decoded.text, {
    chapterPattern: input.chapterPattern,
    title: input.title,
  })
  document.encoding = decoded.encoding
  document.totalBlocks = document.blocks.length
  return {
    document,
    loadedBlocks: () => document.blocks.length,
    loadBlocks: async () => {},
    search: async (query: string) => searchBlocks(document.blocks, query),
    dispose: () => {},
  }
}

function openWorkerSession(
  buffer: ArrayBuffer,
  input: FlowLoadInput,
  options: FlowLoadOptions,
): Promise<FlowDocumentSession> {
  return new Promise((resolve, reject) => {
    let worker: Worker
    try {
      worker = new TextWorker()
    } catch {
      try {
        resolve(createFallbackSession(buffer, input))
      } catch (error) {
        reject(error)
      }
      return
    }

    let disposed = false
    let loadedBlocks = 0
    let totalBlocks = 0
    let pendingLoad: Promise<void> | undefined
    let nextId = 1
    const pending = new Map<number, { resolve: (message: WorkerReply) => void; reject: (error: unknown) => void }>()

    const rejectAll = (error: unknown): void => {
      for (const entry of pending.values()) entry.reject(error)
      pending.clear()
    }

    // 超时后终止此解析会话，避免迟到的分块造成段号错位。
    const track = (id: number, entry: { resolve: (reply: WorkerReply) => void; reject: (error: unknown) => void }): void => {
      const timer = setTimeout(() => {
        disposed = true
        worker.terminate()
        rejectAll(new EngineError('FILE_UNREADABLE'))
      }, 30000)
      pending.set(id, {
        resolve(reply) {
          clearTimeout(timer)
          entry.resolve(reply)
        },
        reject(error) {
          clearTimeout(timer)
          entry.reject(error)
        },
      })
    }

    const sendLoad = (upTo: number): Promise<BlocksMessage> =>
      new Promise<BlocksMessage>((resolveRequest, rejectRequest) => {
        if (disposed) {
          rejectRequest(new Error('Session disposed'))
          return
        }
        const id = nextId++
        track(id, { resolve: (message) => resolveRequest(message as BlocksMessage), reject: rejectRequest })
        worker.postMessage({ type: 'load', id, upTo })
      })

    worker.onmessage = (event: MessageEvent<WorkerMessage>): void => {
      const message = event.data
      if (message.type === 'toc') {
        if (!disposed) options.onToc?.(message.toc)
        return
      }
      const entry = pending.get(message.id)
      if (!entry) return
      pending.delete(message.id)
      if (message.type === 'error') {
        entry.reject(toEngineError(message))
        return
      }
      entry.resolve(message)
    }

    worker.onerror = (event: ErrorEvent): void => {
      disposed = true
      worker.terminate()
      rejectAll(new Error(event.message || 'Text worker error'))
    }

    const session: FlowDocumentSession = {
      document: { format: 'txt', title: input.title, blocks: [], toc: [] },
      loadedBlocks: () => loadedBlocks,
      loadBlocks: async (upToCount: number): Promise<void> => {
        if (disposed) return
        const target = Math.min(totalBlocks, Math.max(0, Math.floor(upToCount)))
        while (!disposed && loadedBlocks < target) {
          if (pendingLoad) {
            await pendingLoad.catch(() => {})
            continue
          }
          pendingLoad = (async () => {
            const response = await sendLoad(target)
            loadedBlocks = response.loadedBlocks
            totalBlocks = response.totalBlocks
            session.document.totalBlocks = totalBlocks
            if (response.blocks.length > 0) options.onBlocks?.(response.blocks, totalBlocks)
          })().finally(() => {
            pendingLoad = undefined
          })
          await pendingLoad
        }
      },
      search: (query: string): Promise<SearchMatch[]> =>
        new Promise<SearchMatch[]>((resolveSearch, rejectSearch) => {
          if (disposed) {
            resolveSearch([])
            return
          }
          const id = nextId++
          track(id, {
            resolve: (message) => {
              if ('matches' in message) resolveSearch(message.matches)
              else resolveSearch([])
            },
            reject: rejectSearch,
          })
          worker.postMessage({ type: 'search', id, query })
        }),
      dispose: (): void => {
        if (disposed) return
        disposed = true
        worker.terminate()
        rejectAll(new Error('Session disposed'))
      },
    }

    const openId = nextId++
    const initialBlocks = Math.max(FIRST_CHUNK, (options.initialBlock ?? 0) + 1)
    track(openId, {
      resolve: (reply) => {
        if (disposed || !('blocks' in reply)) return
        const message = reply
        loadedBlocks = message.loadedBlocks
        totalBlocks = message.totalBlocks
        const document: FlowDocument = {
          format: 'txt',
          title: input.title,
          blocks: message.blocks,
          toc: message.toc ?? [],
          encoding: message.encoding,
          totalBlocks: message.totalBlocks,
        }
        session.document = document
        resolve(session)
      },
      reject: (error) => {
        worker.terminate()
        reject(error)
      },
    })
    worker.postMessage(
      {
        type: 'open',
        id: openId,
        buffer,
        encoding: input.encoding,
        chapterPattern: input.chapterPattern,
        title: input.title,
        initialBlocks,
      },
      [buffer],
    )
  })
}

export async function openFlowDocument(
  input: FlowLoadInput,
  options: FlowLoadOptions = {},
): Promise<FlowDocumentSession> {
  const buffer = await readBytes(input.resourceUri)
  return openWorkerSession(buffer, input, options)
}

export async function loadFlowDocument(input: FlowLoadInput): Promise<FlowDocument> {
  const buffer = await readBytes(input.resourceUri)
  const decoded = decodeText(buffer, input.encoding)
  const document =
    input.format === 'md'
      ? renderMarkdownDocument(decoded.text, input.resourceUri, input.title)
      : buildTextDocument(decoded.text, { chapterPattern: input.chapterPattern, title: input.title })
  document.encoding = decoded.encoding
  return document
}
