import type { TocItem } from '../../../src/shared/bookTypes'
import type { FishPaneErrorCode } from '../../../src/shared/errors'
import { decodeText } from './decode'
import { EngineError } from './errors'
import { renderMarkdownDocument } from './markdown'
import { buildTextDocument } from './text'
import type { FlowBlock, FlowDocument, FlowDocumentSession, FlowLoadInput, FlowLoadOptions } from './types'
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

type WorkerMessage = BlocksMessage | { type: 'toc'; toc: TocItem[] } | ErrorMessage

function toEngineError(message: ErrorMessage): Error {
  if (message.code) return new EngineError(message.code as FishPaneErrorCode)
  return new Error(message.message)
}

async function readBytes(resourceUri: string): Promise<ArrayBuffer> {
  try {
    const response = await fetch(resourceUri)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    return await response.arrayBuffer()
  } catch (error) {
    throw new EngineError('FILE_UNREADABLE', error)
  }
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
    const pending = new Map<number, { resolve: (message: BlocksMessage) => void; reject: (error: unknown) => void }>()

    const rejectAll = (error: unknown): void => {
      for (const entry of pending.values()) entry.reject(error)
      pending.clear()
    }

    const sendLoad = (upTo: number): Promise<BlocksMessage> =>
      new Promise<BlocksMessage>((resolveRequest, rejectRequest) => {
        if (disposed) {
          rejectRequest(new Error('Session disposed'))
          return
        }
        const id = nextId++
        pending.set(id, { resolve: resolveRequest, reject: rejectRequest })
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
      dispose: (): void => {
        if (disposed) return
        disposed = true
        worker.terminate()
        rejectAll(new Error('Session disposed'))
      },
    }

    const openId = nextId++
    const initialBlocks = Math.max(FIRST_CHUNK, (options.initialBlock ?? 0) + 1)
    pending.set(openId, {
      resolve: (message) => {
        if (disposed) return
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
  let buffer: ArrayBuffer
  try {
    const response = await fetch(input.resourceUri)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    buffer = await response.arrayBuffer()
  } catch (error) {
    throw new EngineError('FILE_UNREADABLE', error)
  }

  const decoded = decodeText(buffer, input.encoding)
  const document =
    input.format === 'md'
      ? renderMarkdownDocument(decoded.text, input.resourceUri, input.title)
      : buildTextDocument(decoded.text, { chapterPattern: input.chapterPattern, title: input.title })
  document.encoding = decoded.encoding
  return document
}
