// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import * as vscode from 'vscode'
import manifest from '../../package.json'
import { CommandController } from '../../src/extension/commands'
import { SessionManager } from '../../src/extension/readerSession'
import { ProgressStore } from '../../src/extension/storage/progressStore'
import { SettingsStore } from '../../src/extension/storage/settingsStore'
import { StateStore } from '../../src/extension/storage/stateStore'
import type { BookshelfProvider } from '../../src/extension/providers/bookshelfProvider'
import type { BookDescriptor } from '../../src/shared/bookTypes'

vi.mock('vscode', () => ({
  Uri: { file: (path: string) => path, joinPath: () => '/dist/webview' },
  workspace: { getConfiguration: () => ({ get: (_: string, value: unknown) => value }) },
  env: { language: 'en' },
  window: { showWarningMessage: vi.fn() },
  commands: { executeCommand: vi.fn(), registerCommand: vi.fn() },
}))

function book(id: string): BookDescriptor {
  return { id, uri: 'file:///' + id, path: '/' + id, name: id, title: id, format: 'txt', size: 1, mtime: 0 }
}

function setup() {
  const values = new Map<string, unknown>()
  const context = {
    globalState: {
      get: (key: string, fallback: unknown) => values.get(key) ?? fallback,
      update: async (key: string, value: unknown) => { values.set(key, value) },
    },
  } as unknown as vscode.ExtensionContext
  const progress = new ProgressStore(context)
  const settings = new SettingsStore(context)
  const shelf = { refresh: vi.fn(), getBooks: async () => [book('b')] } as unknown as BookshelfProvider
  const state = new StateStore(context)
  const output = { appendLine: vi.fn() } as unknown as vscode.OutputChannel
  const manager = new SessionManager(context.extensionUri, settings, progress, state, shelf, output)
  const commands = new CommandController(manager, shelf, settings, state, progress, output)
  const postMessage = vi.fn().mockResolvedValue(true)
  const session = manager.registerWebview({
    postMessage, asWebviewUri: (uri: vscode.Uri) => uri,
  } as unknown as vscode.Webview, 'sidebar')
  const receive = (message: unknown) => manager.handleWebviewMessage(session, message)
  return { manager, session, receive, progress, settings, postMessage, commands, shelf, state }
}

it('limits Find to the FishPane view and forwards it to the ready reader', async () => {
  const { commands, postMessage, receive } = setup()
  const binding = manifest.contributes.keybindings.find(item => item.command === 'fishpane.find')
  expect(binding).toMatchObject({ key: 'ctrl+f', mac: 'cmd+f' })
  expect(binding?.when).toContain('focusedView == fishpane.reader')
  expect(binding?.when).toContain('!editorTextFocus')
  expect(binding?.when).toContain('!terminalFocus')
  await receive({ type: 'ready' })
  await receive({ type: 'focus' })
  commands.bind()
  const find = vi.mocked(vscode.commands.registerCommand).mock.calls.find(([id]) => id === binding?.command)
  expect(find).toBeDefined()
  await find![1]()
  expect(postMessage).toHaveBeenCalledWith({ type: 'command', command: 'find' })
})

describe('switching books', () => {
  it('records only a confirmed opening and ignores stale acknowledgements', async () => {
    const { manager, receive, postMessage, state } = setup()
    await receive({ type: 'ready' })
    const open = async (id: string) => {
      await manager.openInSidebar(book(id))
      const request = postMessage.mock.calls.at(-1)?.[0]
      if (request.type === 'flush-book') await receive({ type: 'book-flushed', requestId: request.requestId })
      return postMessage.mock.calls.map(([m]) => m).filter(m => m.type === 'open-book').at(-1).openId
    }
    const first = await open('a')
    expect(state.getLastSidebarBook()).toBeUndefined()
    await receive({ type: 'book-opened', bookId: 'a', openId: first })
    const failed = await open('b')
    expect(state.getLastSidebarBook()).toBe(book('a').uri)
    expect(state.get().recentBooks).toEqual([book('a').uri])
    const current = await open('c')
    await receive({ type: 'book-opened', bookId: 'b', openId: failed })
    await receive({ type: 'book-opened', bookId: 'c', openId: failed })
    expect(state.getLastSidebarBook()).toBe(book('a').uri)
    await receive({ type: 'book-opened', bookId: 'c', openId: current })
    expect(state.get().recentBooks).toEqual([book('c').uri, book('a').uri])
    expect(state.getLastSidebarBook()).toBe(book('c').uri)
  })

  it.each(['shelf', 'command'])('flushes pending changes before switching via %s', async source => {
    const { manager, session, receive, progress, settings, postMessage } = setup()
    await receive({ type: 'ready' })
    await manager.openInSidebar(book('a'))
    if (source === 'shelf') await receive({ type: 'open-book-request', bookId: 'b' })
    else await manager.openInSidebar(book('b'))
    const location = { type: 'text', block: 12, offset: 4, fraction: 0.5 }
    const request = postMessage.mock.calls.at(-1)?.[0]
    await receive({ type: 'save-progress', bookId: 'a', location })
    await receive({ type: 'set-appearance-overrides', bookId: 'a', overrides: { fontSize: 22 } })
    expect(progress.getLocation('a')).toEqual(location)
    expect(settings.getOverrides('a')).toMatchObject({ fontSize: 22 })
    expect(request.type).toBe('flush-book')
    await receive({ type: 'book-flushed', requestId: request.requestId })
    expect(session.book?.id).toBe('b')
    await receive({ type: 'save-progress', bookId: 'a', location: { ...location, block: 0 } })
    expect(progress.getLocation('a')).toEqual(location)
    expect(progress.getLocation('b')).toBeUndefined()
  })

  it('ignores outdated acknowledgements when switching twice', async () => {
    const { manager, session, receive, postMessage } = setup()
    await receive({ type: 'ready' })
    await manager.openInSidebar(book('a'))
    await manager.openInSidebar(book('b'))
    const first = postMessage.mock.calls.at(-1)?.[0]
    await manager.openInSidebar(book('c'))
    const second = postMessage.mock.calls.at(-1)?.[0]
    await receive({ type: 'book-flushed', requestId: first.requestId })
    expect(session.book?.id).toBe('a')
    await receive({ type: 'book-flushed', requestId: second.requestId })
    expect(session.book?.id).toBe('c')
  })
})

it('updates the open bookshelf when refreshed from the command palette', async () => {
  const { commands, shelf, receive, postMessage } = setup()
  await receive({ type: 'ready' })
  await commands.refreshBooks()
  expect(shelf.refresh).toHaveBeenCalledWith(true)
  expect(postMessage).toHaveBeenCalledWith({
    type: 'books',
    books: [{ book: book('b'), fraction: 0 }],
  })
})

it('rejects expired acknowledgements and allows another switch', async () => {
  vi.useFakeTimers()
  try {
    const { manager, session, postMessage, receive } = setup()
    await receive({ type: 'ready' })
    await manager.openInSidebar(book('a'))
    await manager.openInSidebar(book('b'))
    const requestId = postMessage.mock.calls.at(-1)?.[0].requestId
    vi.advanceTimersByTime(5100)
    await receive({ type: 'book-flushed', requestId })
    expect(session.book?.id).toBe('a')
    await manager.openInSidebar(book('c'))
    await receive({ type: 'book-flushed', requestId: postMessage.mock.calls.at(-1)?.[0].requestId })
    expect(session.book?.id).toBe('c')
  } finally {
    vi.useRealTimers()
  }
})

it('ignores a slow shelf lookup after a newer open command', async () => {
  const { manager, session, receive, shelf } = setup()
  const pending = Promise.withResolvers<BookDescriptor[]>()
  vi.spyOn(shelf, 'getBooks').mockReturnValueOnce(pending.promise)
  const old = receive({ type: 'open-book-request', bookId: 'a' })
  await manager.openInSidebar(book('b'))
  pending.resolve([book('a')])
  await old
  expect(session.book?.id).toBe('b')
})

it('removes only selected records, preserving the other book and its preferences', async () => {
  const { manager, state, settings, progress, session, receive, shelf, postMessage } = setup()
  const books = ['a', 'b', 'c'].map(book)
  vi.spyOn(shelf, 'getBooks').mockImplementation(async () => books.filter(b => !state.getHiddenBooks().includes(b.uri)))
  const location = { type: 'text' as const, block: 5, offset: 0, fraction: 0.25 }
  for (const b of books) {
    await state.addImportedBook(b.uri)
    await progress.set(b.id, location)
    await settings.setOverrides(b.id, { fontSize: 21 })
    await settings.setFlow(b.id, 'scrolled')
    await settings.setEncoding(b.id, 'big5')
    await settings.setBookmarks(b.id, [{ id: 'mark', label: 'Pier', createdAt: 1, location }])
  }
  await manager.openInSidebar(book('a'))
  await receive({ type: 'remove-books', bookIds: ['a', 'missing'], requestId: 1 })
  expect(postMessage).toHaveBeenCalledWith({ type: 'remove-result', requestId: 1, ok: false })
  expect(state.getHiddenBooks()).toEqual([])
  await receive({ type: 'remove-books', bookIds: ['a', 'b', 'a'], requestId: 2 })
  expect(session.book).toBeUndefined()
  expect(state.getImportedBooks()).toEqual([book('c').uri])
  expect(state.getHiddenBooks()).toEqual([book('a').uri, book('b').uri])
  for (const id of ['a', 'b']) {
    expect(progress.getLocation(id)).toBeUndefined()
    expect(settings.getBookmarks(id)).toEqual([])
    expect(settings.getOverrides(id)).toEqual({})
  }
  expect(progress.getLocation('c')).toEqual(location)
  expect(settings.getOverrides('c')).toEqual({ fontSize: 21 })
  expect(settings.getFlow('c')).toBe('scrolled')
  expect(settings.getEncoding('c')).toBe('big5')
  expect(settings.getBookmarks('c')).toHaveLength(1)
})
