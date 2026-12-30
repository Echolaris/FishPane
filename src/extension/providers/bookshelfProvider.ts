import type { BookDescriptor } from '../../shared/bookTypes'
import { scanLibraryAndImported } from '../books/library'
import type { SettingsStore } from '../storage/settingsStore'
import type { StateStore } from '../storage/stateStore'

export interface BookNode {
  type: 'book'
  book: BookDescriptor
}

export class BookshelfProvider {
  private cache: Promise<BookDescriptor[]> | undefined

  constructor(
    private readonly settings: SettingsStore,
    private readonly state: StateStore,
  ) {}

  refresh(rescan = true): void {
    if (rescan) this.cache = undefined
  }

  async getBooks(): Promise<BookDescriptor[]> {
    // 同一轮请求共享扫描，刷新后旧请求也只返回最新一轮的结果。
    while (true) {
      this.cache ??= scanLibraryAndImported(
        this.settings.getLibraryFolders(),
        this.state.getImportedBooks(),
      )
      const scan = this.cache
      let books: BookDescriptor[]
      try {
        books = await scan
      } catch (error) {
        if (scan !== this.cache) continue
        this.cache = undefined
        throw error
      }
      if (scan !== this.cache) continue
      const hidden = new Set(this.state.getHiddenBooks())
      return books.filter((book) => !hidden.has(book.uri))
    }
  }
}
