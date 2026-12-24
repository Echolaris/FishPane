import { describe, expect, it } from 'vitest'
import { ProgressStore } from '../../src/extension/storage/progressStore'
import { StateStore } from '../../src/extension/storage/stateStore'

function createContext(initial: Record<string, unknown> = {}) {
  const values = new Map<string, unknown>(Object.entries(initial))
  return {
    globalState: {
      get<T>(key: string, fallback?: T): T {
        return (values.has(key) ? values.get(key) : fallback) as T
      },
      async update(key: string, value: unknown): Promise<void> {
        values.set(key, value)
      },
    },
  } as unknown as import('vscode').ExtensionContext
}

describe('state and progress stores', () => {
  it('replaces a missing imported book reference and keeps recent entries unique', async () => {
    const oldUri = 'file:///old/book.epub'
    const newUri = 'file:///new/book.epub'
    const context = createContext({
      'fishpane.app': {
        importedBooks: [oldUri, 'file:///other.epub'],
        recentBooks: [oldUri, 'file:///other.epub'],
        lastSidebarBook: oldUri,
      },
    })
    const store = new StateStore(context)
    await store.replaceBookReference(oldUri, newUri)
    expect(store.getImportedBooks()).toEqual(['file:///other.epub', newUri])
    expect(store.get().recentBooks).toEqual([oldUri, 'file:///other.epub'].map((item) => (item === oldUri ? newUri : item)))
    expect(store.getLastSidebarBook()).toBe(newUri)
    await store.replaceBookReference(oldUri, newUri)
    expect(store.getImportedBooks()).toHaveLength(2)
  })

  it('hides a removed book from the bookshelf and unhides it when added again', async () => {
    const uri = 'file:///books/hidden.epub'
    const context = createContext({
      'fishpane.app': {
        importedBooks: [uri],
        recentBooks: [uri],
        hiddenBooks: [],
        lastSidebarBook: uri,
      },
    })
    const store = new StateStore(context)
    await store.removeBookReferences(uri)
    expect(store.getHiddenBooks()).toEqual([uri])
    expect(store.getImportedBooks()).toEqual([])
    expect(store.getLastSidebarBook()).toBeUndefined()
    await store.addImportedBook(uri)
    expect(store.getHiddenBooks()).toEqual([])
    expect(store.getImportedBooks()).toEqual([uri])
  })

  it('moves stored progress from an old book id to a new one', async () => {
    const location = { type: 'text' as const, block: 2, offset: 4, fraction: 0.2 }
    const context = createContext({
      'fishpane.progress': {
        old: { location, updatedAt: 10 },
      },
    })
    const store = new ProgressStore(context)
    await store.move('old', 'new')
    expect(store.getLocation('old')).toBeUndefined()
    expect(store.getLocation('new')).toEqual(location)
    await store.move('missing', 'target')
    expect(store.getLocation('target')).toBeUndefined()
  })
})
