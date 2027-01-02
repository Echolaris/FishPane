import * as path from 'node:path'
import * as vscode from 'vscode'
import { describeBook } from './books/scan'
import type { BookNode } from './providers/bookshelfProvider'
import type { BookshelfProvider } from './providers/bookshelfProvider'
import type { SessionManager } from './readerSession'
import type { ProgressStore } from './storage/progressStore'
import type { SettingsStore } from './storage/settingsStore'
import type { StateStore } from './storage/stateStore'
import type { BookDescriptor } from '../shared/bookTypes'
import { SUPPORTED_EXTENSIONS } from '../shared/format'

function isBookNode(value: unknown): value is BookNode {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as { type?: unknown }).type === 'book' &&
    typeof (value as { book?: { path?: unknown } }).book?.path === 'string'
  )
}

function pathFromArgument(arg: unknown): string | undefined {
  if (typeof arg === 'string') {
    if (arg.startsWith('file:')) {
      try {
        return vscode.Uri.parse(arg).fsPath
      } catch {
        return undefined
      }
    }
    return arg
  }
  if (typeof arg !== 'object' || arg === null) return undefined
  const candidate = arg as { fsPath?: unknown; path?: unknown }
  if (typeof candidate.fsPath === 'string') return candidate.fsPath
  if (typeof candidate.path === 'string') return candidate.path
  return undefined
}

export class CommandController {
  constructor(
    private readonly manager: SessionManager,
    private readonly bookshelf: BookshelfProvider,
    private readonly settings: SettingsStore,
    private readonly state: StateStore,
    private readonly progress: ProgressStore,
    private readonly output: vscode.OutputChannel,
  ) {}

  private t(en: string, zh: string): string {
    return this.settings.getLanguage() === 'zh-CN' ? zh : en
  }

  private bookFilters(): Record<string, string[]> {
    return { [this.t('Books', '书籍')]: SUPPORTED_EXTENSIONS.map((extension) => extension.slice(1)) }
  }

  private async resolveBook(arg: unknown): Promise<BookNode['book'] | undefined> {
    if (isBookNode(arg)) return arg.book
    let filePath = pathFromArgument(arg)
    if (!filePath) {
      const picked = await vscode.window.showOpenDialog({
        canSelectMany: false,
        canSelectFiles: true,
        canSelectFolders: false,
        title: this.t('Open Book', '打开书籍'),
        filters: this.bookFilters(),
      })
      filePath = picked?.[0]?.fsPath
      if (!filePath) return undefined
    }
    const book = await describeBook(filePath)
    if (!book) throw new Error(`${this.t('Unsupported book file: ', '不支持的文件：')}${filePath}`)
    return book
  }

  private reportError(error: unknown): void {
    const message = error instanceof Error ? error.message : String(error)
    this.output.appendLine(`[command] ${message}`)
    void vscode.window.showErrorMessage(`FishPane: ${message}`)
  }

  async openInSidebar(arg?: unknown): Promise<void> {
    const book = await this.resolveBook(arg)
    if (!book) return
    await this.manager.openInSidebar(book)
  }

  async openFile(): Promise<void> {
    await this.openInSidebar()
  }

  async addFile(): Promise<void> {
    const picked = await vscode.window.showOpenDialog({
      canSelectMany: true,
      canSelectFiles: true,
      canSelectFolders: false,
      title: this.t('Add Books to Bookshelf', '添加书籍到书架'),
      filters: this.bookFilters(),
    })
    if (!picked?.length) return
    let added = 0
    for (const uri of picked) {
      const book = await describeBook(uri.fsPath)
      if (!book) {
        this.output.appendLine(`[addFile] unsupported file: ${uri.fsPath}`)
        continue
      }
      await this.state.addImportedBook(book.uri)
      added += 1
    }
    if (added > 0) this.bookshelf.refresh(true)
  }

  async removeBook(arg?: unknown): Promise<void> {
    let book: BookDescriptor | undefined = isBookNode(arg)
      ? arg.book
      : await (async () => {
          const filePath = pathFromArgument(arg)
          return filePath ? describeBook(filePath) : undefined
        })()
    if (!book) {
      const books = await this.bookshelf.getBooks()
      if (books.length === 0) return
      const picked = await vscode.window.showQuickPick(
        books.map((item) => ({
          label: item.title,
          description: item.missing ? `${item.format.toUpperCase()} · ${this.t('Missing', '文件缺失')}` : `${item.format.toUpperCase()} · ${item.name}`,
          book: item,
        })),
        { title: this.t('Remove from Bookshelf', '从书架移除') },
      )
      if (!picked) return
      book = picked.book
    }
    await this.manager.removeBooks([book])
  }

  async relocateBook(arg?: unknown): Promise<void> {
    const oldBook = isBookNode(arg)
      ? arg.book
      : await (async () => {
          const filePath = pathFromArgument(arg)
          return filePath ? describeBook(filePath) : undefined
        })()
    if (!oldBook) return
    const picked = await vscode.window.showOpenDialog({
      canSelectMany: false,
      canSelectFiles: true,
      canSelectFolders: false,
      title: this.t('Relocate Book', '重新定位书籍'),
      filters: this.bookFilters(),
    })
    const uri = picked?.[0]
    if (!uri) return
    const replacement = await describeBook(uri.fsPath)
    if (!replacement) {
      void vscode.window.showErrorMessage(`FishPane: ${this.t('Unsupported book file: ', '不支持的文件：')}${uri.fsPath}`)
      return
    }
    await this.state.replaceBookReference(oldBook.uri, replacement.uri)
    if (replacement.id !== oldBook.id) {
      if (replacement.format === oldBook.format) {
        await this.progress.move(oldBook.id, replacement.id)
      }
      await this.settings.moveBook(oldBook.id, replacement.id)
    }
    this.bookshelf.refresh(true)
    this.output.appendLine(`[relocate] ${oldBook.path} -> ${replacement.path}`)
  }

  async addLibraryFolder(): Promise<void> {
    const picked = await vscode.window.showOpenDialog({
      canSelectMany: false,
      canSelectFiles: false,
      canSelectFolders: true,
      title: this.t('Add Library Folder', '添加书库目录'),
    })
    if (!picked?.[0]) return
    const folder = path.resolve(picked[0].fsPath)
    const existing = this.settings.getLibraryFolders()
    if (existing.includes(folder)) {
      void vscode.window.showInformationMessage(this.t('FishPane: This folder is already in the library.', 'FishPane: 该目录已经在书库中。'))
      return
    }
    const config = vscode.workspace.getConfiguration('fishpane')
    const raw = config.get<unknown>('libraryFolders', [])
    const folders = Array.isArray(raw)
      ? raw.filter((item): item is string => typeof item === 'string')
      : []
    await config.update('libraryFolders', [...folders, folder], vscode.ConfigurationTarget.Global)
    this.bookshelf.refresh(true)
  }

  async refreshBooks(): Promise<void> {
    this.bookshelf.refresh(true)
    await this.manager.broadcastBooks()
  }

  bind(): vscode.Disposable[] {
    const register = (command: string, handler: (...args: unknown[]) => unknown): vscode.Disposable =>
      vscode.commands.registerCommand(command, async (...args: unknown[]) => {
        try {
          await handler(...args)
        } catch (error) {
          this.reportError(error)
        }
      })

    return [
      register('fishpane.openFile', () => this.openFile()),
      register('fishpane.addFile', () => this.addFile()),
      register('fishpane.addLibraryFolder', () => this.addLibraryFolder()),
      register('fishpane.refreshBooks', () => this.refreshBooks()),
      register('fishpane.removeBook', (arg) => this.removeBook(arg)),
      register('fishpane.relocateBook', (arg) => this.relocateBook(arg)),
      register('fishpane.openInSidebar', (arg) => this.openInSidebar(arg)),
      register('fishpane.focusReader', () => this.manager.focusSidebarReader()),
      register('fishpane.find', () => this.manager.handleCommand('find')),
      register('fishpane.nextPage', () => this.manager.handleCommand('next')),
      register('fishpane.previousPage', () => this.manager.handleCommand('prev')),
      register('fishpane.toggleFlow', () => this.manager.handleCommand('toggle-flow')),
      register('fishpane.toggleDive', () => this.manager.toggleBossKey()),
      register('fishpane.goBack', () => this.manager.handleCommand('go-back')),
      register('fishpane.goForward', () => this.manager.handleCommand('go-forward')),
    ]
  }
}
