import * as vscode from 'vscode'
import type { BookDescriptor } from '../../shared/bookTypes'
import { progressFraction } from '../../shared/progress'
import type { ProgressStore } from '../storage/progressStore'
import { scanLibraryAndImported } from '../books/library'
import type { SettingsStore } from '../storage/settingsStore'
import type { StateStore } from '../storage/stateStore'

export interface BookNode {
  type: 'book'
  book: BookDescriptor
  imported: boolean
}

export class BookshelfProvider implements vscode.TreeDataProvider<BookNode> {
  private readonly emitter = new vscode.EventEmitter<BookNode | undefined | void>()
  readonly onDidChangeTreeData = this.emitter.event
  private cache: BookDescriptor[] | undefined
  private loading: Promise<void> | undefined

  constructor(
    private readonly settings: SettingsStore,
    private readonly state: StateStore,
    private readonly progress: ProgressStore,
  ) {}

  refresh(rescan = true): void {
    if (rescan) this.cache = undefined
    this.emitter.fire()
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
        this.emitter.fire()
      }
    })()
    return this.loading
  }

  async getChildren(element?: BookNode): Promise<BookNode[]> {
    if (element) return []
    await this.load()
    const imported = new Set(this.state.getImportedBooks())
    return (this.cache ?? []).map((book) => ({ type: 'book', book, imported: imported.has(book.uri) }))
  }

  getTreeItem(node: BookNode): vscode.TreeItem {
    const book = node.book
    const percent = Math.round(progressFraction(this.progress.get(book.id)) * 100)
    const item = new vscode.TreeItem(book.title, vscode.TreeItemCollapsibleState.None)
    item.id = `book:${book.id}`
    if (book.missing) {
      const missing = this.settings.getLanguage() === 'zh-CN' ? '文件缺失' : 'Missing'
      item.description = `${book.format.toUpperCase()} · ${missing}`
      item.tooltip = new vscode.MarkdownString(
        `**${book.title}**\n\n${missing}\n\n${book.path}`,
      )
      item.iconPath = new vscode.ThemeIcon('warning')
      item.contextValue = 'fishpane.book.missing'
      item.command = {
        command: 'fishpane.relocateBook',
        title: 'Relocate Book',
        arguments: [node],
      }
      return item
    }
    item.description = `${book.format.toUpperCase()} · ${percent}%`
    item.tooltip = new vscode.MarkdownString(
      `**${book.title}**\n\n${book.format.toUpperCase()} · ${percent}% · ${book.name}\n\n${book.path}`,
    )
    item.iconPath = new vscode.ThemeIcon('book')
    item.contextValue = node.imported ? 'fishpane.book.imported' : 'fishpane.book'
    item.command = {
      command: 'fishpane.openInSidebar',
      title: 'Open in Sidebar',
      arguments: [node],
    }
    return item
  }

  findNode(bookId: string): BookNode | undefined {
    const book = this.cache?.find((item) => item.id === bookId)
    return book ? { type: 'book', book, imported: this.state.getImportedBooks().includes(book.uri) } : undefined
  }
}
