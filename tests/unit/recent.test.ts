// @vitest-environment node
import { expect, it, vi } from 'vitest'
import type * as vscode from 'vscode'
import { SessionManager } from '../../src/extension/readerSession'
import type { SettingsStore } from '../../src/extension/storage/settingsStore'
import type { StateStore } from '../../src/extension/storage/stateStore'
import type { ProgressStore } from '../../src/extension/storage/progressStore'
import type { BookshelfProvider } from '../../src/extension/providers/bookshelfProvider'

vi.mock('vscode', () => ({
  Uri: {
    file: (path: string) => 'file://' + path,
    parse: (uri: string) => ({ scheme: new URL(uri).protocol.slice(0, -1), fsPath: new URL(uri).pathname }),
    joinPath: () => '/dist/webview',
  },
  FileType: { File: 1 },
  workspace: { fs: { stat: async (uri: string) => {
    if (uri.endsWith('missing.txt')) throw new Error('missing')
    return { type: 1, size: 16, mtime: 1 }
  } } },
}))

it('resumes a directly opened book without a library scan and skips unavailable entries', async () => {
  const recentBooks = ['file:///missing.txt', 'file:///hidden.txt', 'file:///direct.txt']
  const state = {
    get: () => ({ recentBooks, hiddenBooks: ['file:///hidden.txt'] }),
    addRecent: vi.fn().mockResolvedValue(undefined),
    setLastSidebarBook: vi.fn().mockResolvedValue(undefined),
  } as unknown as StateStore
  const shelf = { getBooks: vi.fn() } as unknown as BookshelfProvider
  const progress = { get: () => ({ location: { fraction: 0.4 } }) } as unknown as ProgressStore
  const settings = { getLibraryFolders: () => [] } as unknown as SettingsStore
  const postMessage = vi.fn()
  const manager = new SessionManager({} as vscode.Uri, settings, progress, state, shelf, {} as vscode.OutputChannel)
  const session = manager.registerWebview({ postMessage } as unknown as vscode.Webview, 'sidebar')
  await manager.handleWebviewMessage(session, { type: 'list-recent' })
  const entries = postMessage.mock.calls[0]?.[0].entries
  expect(entries).toMatchObject([{ book: { title: 'direct' }, fraction: 0.4 }])
  await manager.handleWebviewMessage(session, { type: 'open-book-request', recent: true, bookId: entries[0].book.id })
  expect(session.book?.title).toBe('direct')
  expect(shelf.getBooks).not.toHaveBeenCalled()
})
