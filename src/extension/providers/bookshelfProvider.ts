import type { BookDescriptor } from '../../shared/bookTypes'
import { scanLibraryAndImported } from '../books/library'
import type { SettingsStore } from '../storage/settingsStore'
import type { StateStore } from '../storage/stateStore'

export interface BookNode {
  type: 'book'
  book: BookDescriptor
}

export class BookshelfProvider {
  private cache: BookDescriptor[] | undefined
  private loading: Promise<void> | undefined

  constructor(
    private readonly settings: SettingsStore,
    private readonly state: StateStore,
  ) {}

  refresh(rescan = true): void {
    if (rescan) this.cache = undefined
  }

  private async load(): Promise<void> {
    if (this.cache) return
    if (this.loading) return this.loading
    this.loading = (async () => {
      try {
        this.cache = await scanLibraryAndImported(
          this.settings.getLibraryFolders(),
          this.state.getImportedBooks(),
        )
      } finally {
        this.loading = undefined
      }
    })()
    return this.loading
  }

  async getBooks(): Promise<BookDescriptor[]> {
    await this.load()
    const hidden = new Set(this.state.getHiddenBooks())
    return (this.cache ?? []).filter((book) => !hidden.has(book.uri))
  }
}
