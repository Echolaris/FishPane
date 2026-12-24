import type * as vscode from 'vscode'
import type { StoredAppState } from '../../shared/bookTypes'

const KEY_APP = 'fishpane.app'
const MAX_RECENT = 20

const EMPTY_STATE: StoredAppState = {
  importedBooks: [],
  recentBooks: [],
}

export class StateStore {
  private state: StoredAppState

  constructor(private readonly context: vscode.ExtensionContext) {
    const stored = context.globalState.get<StoredAppState>(KEY_APP, EMPTY_STATE)
    this.state = {
      importedBooks: Array.isArray(stored?.importedBooks) ? [...stored.importedBooks] : [],
      recentBooks: Array.isArray(stored?.recentBooks) ? [...stored.recentBooks] : [],
      lastSidebarBook: typeof stored?.lastSidebarBook === 'string' ? stored.lastSidebarBook : undefined,
    }
  }

  get(): StoredAppState {
    return this.state
  }

  getImportedBooks(): string[] {
    return [...this.state.importedBooks]
  }

  getLastSidebarBook(): string | undefined {
    return this.state.lastSidebarBook
  }

  private async persist(): Promise<void> {
    await this.context.globalState.update(KEY_APP, this.state)
  }

  async addImportedBook(uri: string): Promise<void> {
    if (this.state.importedBooks.includes(uri)) return
    this.state = { ...this.state, importedBooks: [...this.state.importedBooks, uri] }
    await this.persist()
  }

  async removeBookReferences(uri: string): Promise<void> {
    this.state = {
      ...this.state,
      importedBooks: this.state.importedBooks.filter((item) => item !== uri),
      recentBooks: this.state.recentBooks.filter((item) => item !== uri),
      lastSidebarBook: this.state.lastSidebarBook === uri ? undefined : this.state.lastSidebarBook,
    }
    await this.persist()
  }

  async replaceBookReference(oldUri: string, newUri: string): Promise<void> {
    if (oldUri === newUri) return
    const importedBooks = this.state.importedBooks.filter((item) => item !== oldUri)
    if (!importedBooks.includes(newUri)) importedBooks.push(newUri)
    const recentBooks = this.state.recentBooks
      .filter((item) => item !== oldUri)
      .filter((item, index, list) => item !== newUri || list.indexOf(item) === index)
    if (!recentBooks.includes(newUri) && this.state.recentBooks.includes(oldUri)) {
      recentBooks.unshift(newUri)
    }
    const lastSidebarBook = this.state.lastSidebarBook === oldUri ? newUri : this.state.lastSidebarBook
    this.state = { ...this.state, importedBooks, recentBooks, lastSidebarBook }
    await this.persist()
  }

  async addRecent(uri: string): Promise<void> {
    const recentBooks = [uri, ...this.state.recentBooks.filter((item) => item !== uri)].slice(0, MAX_RECENT)
    this.state = { ...this.state, recentBooks }
    await this.persist()
  }

  async setLastSidebarBook(uri: string): Promise<void> {
    if (this.state.lastSidebarBook === uri) return
    this.state = { ...this.state, lastSidebarBook: uri }
    await this.persist()
  }

  async clearLastSidebarBook(): Promise<void> {
    if (!this.state.lastSidebarBook) return
    this.state = { ...this.state, lastSidebarBook: undefined }
    await this.persist()
  }
}
