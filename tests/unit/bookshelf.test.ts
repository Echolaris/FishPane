import { describe, expect, it, vi } from 'vitest'
import { BookshelfProvider } from '../../src/extension/providers/bookshelfProvider'
import { scanLibraryAndImported } from '../../src/extension/books/library'
import type { BookDescriptor } from '../../src/shared/bookTypes'
import type { SettingsStore } from '../../src/extension/storage/settingsStore'
import type { StateStore } from '../../src/extension/storage/stateStore'

vi.mock('../../src/extension/books/library', () => ({ scanLibraryAndImported: vi.fn() }))

describe('bookshelf refresh', () => {
  it.each(['old', 'new'])('keeps the latest scan when the %s scan finishes first', async (firstDone) => {
    const settings = { getLibraryFolders: () => [] } as unknown as SettingsStore
    const state = { getImportedBooks: () => [], getHiddenBooks: () => [] } as unknown as StateStore
    const shelf = new BookshelfProvider(settings, state)
    const latest = [{ uri: 'file:///new.txt' }] as BookDescriptor[]
    const oldScan = Promise.withResolvers<BookDescriptor[]>()
    const newScan = Promise.withResolvers<BookDescriptor[]>()
    const scan = vi.mocked(scanLibraryAndImported).mockReset()
    scan.mockReturnValueOnce(oldScan.promise).mockReturnValueOnce(newScan.promise)
    const first = shelf.getBooks()
    shelf.refresh()
    const second = shelf.getBooks()
    const third = shelf.getBooks()
    if (firstDone === 'new') {
      newScan.resolve(latest)
      oldScan.resolve([])
    } else {
      oldScan.resolve([])
      newScan.resolve(latest)
    }
    expect(await Promise.all([first, second, third])).toEqual([latest, latest, latest])
    expect(await shelf.getBooks()).toEqual(latest)
    expect(scan).toHaveBeenCalledTimes(2)
  })
})
