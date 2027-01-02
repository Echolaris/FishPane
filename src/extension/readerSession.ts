import * as path from 'node:path'
import * as vscode from 'vscode'
import type { BookDescriptor, BookshelfEntry, BookLocation } from '../shared/bookTypes'
import { isValidLocation } from '../shared/bookTypes'
import type { HostCommand, HostToWebview, Surface } from '../shared/protocol'
import { PROTOCOL_VERSION } from '../shared/protocol'
import { describeBook } from './books/scan'
import { listInstalledFonts } from './fonts'
import { ProgressStore } from './storage/progressStore'
import { SettingsStore } from './storage/settingsStore'
import { normalizeProgress, progressFraction } from '../shared/progress'
import { StateStore } from './storage/stateStore'
import type { BookshelfProvider } from './providers/bookshelfProvider'
import { webviewRoot } from './webviewHtml'

export interface ReaderSession {
  readonly id: string
  readonly surface: Surface
  readonly webview: vscode.Webview
  readonly ready: boolean
  readonly book?: BookDescriptor
}

interface ManagedSession {
  id: string
  surface: Surface
  webview: vscode.Webview
  ready: boolean
  book?: BookDescriptor
  disposed: boolean
  lookup: number
  awaitingOpen?: number
  switchTimer?: NodeJS.Timeout
  pendingSwitch?: { requestId: number; book: BookDescriptor }
  roots: Map<string, vscode.Uri>
}

const INVOKABLE_COMMANDS: Record<string, string> = {
  openFile: 'fishpane.openFile',
  addFile: 'fishpane.addFile',
  addLibraryFolder: 'fishpane.addLibraryFolder',
}

export class SessionManager {
  private readonly sessions = new Map<string, ManagedSession>()
  private activeSessionId: string | undefined
  private pendingSidebarBook: BookDescriptor | undefined
  private nextSessionId = 1
  private nextSwitchId = 1
  private readerVisible = false


  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly settings: SettingsStore,
    private readonly progress: ProgressStore,
    private readonly state: StateStore,
    private readonly bookshelf: BookshelfProvider,
    private readonly output: vscode.OutputChannel,
  ) {}

  getInitialResourceRoots(): vscode.Uri[] {
    const roots = new Map<string, vscode.Uri>()
    const add = (uri: vscode.Uri): void => {
      roots.set(uri.toString(), uri)
    }
    add(webviewRoot(this.extensionUri))
    for (const folder of this.settings.getLibraryFolders()) add(vscode.Uri.file(folder))
    return [...roots.values()]
  }

  registerWebview(webview: vscode.Webview, surface: Surface): ReaderSession {
    const session: ManagedSession = {
      id: `session-${this.nextSessionId++}`,
      surface,
      webview,
      ready: false,
      lookup: 0,
      disposed: false,
      roots: new Map(this.getInitialResourceRoots().map((uri) => [uri.toString(), uri])),
    }
    this.sessions.set(session.id, session)
    return session
  }

  unregisterSession(session: ReaderSession): void {
    const managed = this.sessions.get(session.id)
    if (!managed) return
    clearTimeout(managed.switchTimer)
    managed.disposed = true
    this.sessions.delete(session.id)
    if (this.activeSessionId === session.id) this.activeSessionId = undefined
  }

  dispose(): void {
    for (const session of this.sessions.values()) {
      clearTimeout(session.switchTimer)
      session.disposed = true
    }
    this.sessions.clear()
    this.pendingSidebarBook = undefined
    this.activeSessionId = undefined
  }

  setReaderVisible(visible: boolean): void {
    this.readerVisible = visible
  }

  async toggleBossKey(): Promise<void> {
    if (this.readerVisible) {
      await vscode.commands.executeCommand('workbench.view.explorer')
    } else {
      await this.focusSidebarReader()
    }
  }

  setActive(session: ReaderSession): void {
    const managed = this.sessions.get(session.id)
    if (!managed || managed.disposed) return
    this.activeSessionId = managed.id
  }

  private extendRoots(session: ManagedSession, additions: vscode.Uri[]): void {
    let changed = false
    for (const uri of additions) {
      const key = uri.toString()
      if (!session.roots.has(key)) {
        session.roots.set(key, uri)
        changed = true
      }
    }
    if (!changed) return
    session.webview.options = {
      enableScripts: true,
      localResourceRoots: [...session.roots.values()],
    }
  }

  private post(session: ManagedSession, message: HostToWebview): void {
    if (session.disposed) return
    Promise.resolve(session.webview.postMessage(message)).catch((error: unknown) => {
      this.log('postMessage failed', error)
    })
  }

  private log(context: string, error: unknown): void {
    const detail = error instanceof Error ? error.message : String(error)
    this.output.appendLine(`[session] ${context}: ${detail}`)
  }

  async handleWebviewMessage(session: ReaderSession, raw: unknown): Promise<void> {
    const managed = this.sessions.get(session.id)
    if (!managed || managed.disposed) return
    if (!raw || typeof raw !== 'object') return
    const message = raw as Record<string, unknown>
    try {
      switch (message.type) {
        case 'ready':
          await this.handleReady(managed)
          return
        case 'book-flushed': {
          const pending = managed.pendingSwitch
          if (pending && pending.requestId === message.requestId) this.activateBook(managed, pending.book)
          return
        }
        case 'focus':
          this.activeSessionId = managed.id
          return
        case 'book-opened': {
          const book = managed.book
          if (!book || book.id !== message.bookId || managed.awaitingOpen === undefined
            || message.openId !== managed.awaitingOpen || managed.pendingSwitch) return
          managed.awaitingOpen = undefined
          await this.state.recordOpenedBook(book.uri)
          return
        }
        case 'save-progress': {
          const book = managed.book
          if (!book || message.bookId !== book.id) return
          if (!isValidLocation(message.location)) return
          const location = normalizeProgress(message.location)
          if (!location) return
          const changed = await this.progress.set(book.id, location)
          if (!changed) return
          return
        }
        case 'set-appearance-overrides': {
          const book = managed.book
          if (!book || message.bookId !== book.id) return
          await this.settings.setOverrides(book.id, message.overrides)
          this.broadcastAppearance(book.id)
          return
        }
        case 'set-bookmarks': {
          const book = managed.book
          if (!book || message.bookId !== book.id) return
          await this.settings.setBookmarks(book.id, message.bookmarks)
          return
        }
        case 'set-global-appearance': {
          const book = managed.book
          await this.settings.setGlobalAppearance(message.appearance)
          if (book) await this.settings.setOverrides(book.id, {})
          this.refreshFromConfiguration()
          if (book) this.broadcastAppearance(book.id)
          return
        }
        case 'set-encoding': {
          const book = managed.book
          if (!book || message.bookId !== book.id || typeof message.encoding !== 'string') return
          await this.settings.setEncoding(book.id, message.encoding.slice(0, 64))
          return
        }
        case 'set-flow': {
          const book = managed.book
          if (!book || message.bookId !== book.id) return
          if (message.flow !== 'paginated' && message.flow !== 'scrolled') return
          await this.settings.setFlow(book.id, message.flow)
          return
        }
        case 'invoke-command': {
          if (typeof message.command !== 'string') return
          const command = INVOKABLE_COMMANDS[message.command]
          if (command) {
            await vscode.commands.executeCommand(command)
            await this.sendBooks(managed)
          }
          return
        }
        case 'boss-key': {
          await this.toggleBossKey()
          return
        }
        case 'list-books': {
          await this.sendBooks(managed)
          return
        }
        case 'list-recent': {
          await this.sendRecent(managed)
          return
        }
        case 'refresh-books': {
          this.bookshelf.refresh(true)
          await this.sendBooks(managed)
          return
        }
        case 'open-book-request': {
          if (typeof message.bookId !== 'string') return
          const lookup = ++managed.lookup
          this.cancelSwitch(managed)
          const book = message.recent === true
            ? (await this.recentEntries()).find((entry) => entry.book.id === message.bookId)?.book
            : await this.findBookshelfBook(message.bookId)
          if (lookup !== managed.lookup || !book || book.missing) return
          this.setBook(managed, book)
          this.activeSessionId = managed.id
          return
        }
        case 'remove-books': {
          const { requestId, bookIds } = message
          if (typeof requestId !== 'number' || !Array.isArray(bookIds)) return
          let ok = false
          try {
            const ids = new Set(bookIds)
            const selected = (await this.bookshelf.getBooks()).filter(book => ids.has(book.id))
            if (selected.length && selected.length === ids.size && !managed.disposed) {
              await this.removeBooks(selected)
              ok = true
            }
          } finally {
            this.post(managed, { type: 'remove-result', requestId, ok })
            await this.sendBooks(managed)
            await this.sendRecent(managed)
          }
          return
        }
        case 'remove-book': {
          if (typeof message.bookId !== 'string') return
          const book = await this.findBookshelfBook(message.bookId)
          if (!book) return
          await vscode.commands.executeCommand('fishpane.removeBook', { type: 'book', book })
          await this.sendBooks(managed)
          return
        }
        case 'relocate-book': {
          if (typeof message.bookId !== 'string') return
          const book = await this.findBookshelfBook(message.bookId)
          if (!book) return
          await vscode.commands.executeCommand('fishpane.relocateBook', { type: 'book', book })
          await this.sendBooks(managed)
          return
        }
        case 'list-local-fonts': {
          const fonts = await listInstalledFonts()
          this.post(managed, { type: 'local-fonts', fonts })
          return
        }
        case 'open-external': {
          if (typeof message.url !== 'string') return
          let parsed: URL
          try {
            parsed = new URL(message.url)
          } catch {
            return
          }
          if (!['http:', 'https:', 'mailto:'].includes(parsed.protocol)) return
          await vscode.env.openExternal(vscode.Uri.parse(parsed.toString()))
          return
        }
        default:
          return
      }
    } catch (error) {
      this.log(`message ${String(message.type)} failed`, error)
    }
  }

  private async handleReady(session: ManagedSession): Promise<void> {
    session.ready = true
    this.sendInit(session)
    await this.restoreBook(session)
  }

  private sendInit(session: ManagedSession): void {
    const bookId = session.book?.id ?? null
    this.post(session, {
      type: 'init',
      version: PROTOCOL_VERSION,
      surface: session.surface,
      language: this.settings.getLanguage(),
      appearance: this.settings.getGlobalAppearance(),
      overrides: bookId ? this.settings.getOverrides(bookId) : {},
      navigation: this.settings.getNavigation(),
    })
  }

  private async restoreBook(session: ManagedSession): Promise<void> {
    if (session.pendingSwitch) {
      this.activateBook(session, session.pendingSwitch.book)
      return
    }
    if (session.book) {
      this.sendOpenBook(session, session.book)
      return
    }
    if (session.surface !== 'sidebar') return
    let book: BookDescriptor | undefined
    if (this.pendingSidebarBook) {
      book = this.pendingSidebarBook
      this.pendingSidebarBook = undefined
    } else {
      const lastUri = this.state.getLastSidebarBook()
      if (lastUri) {
        try {
          book = await describeBook(vscode.Uri.parse(lastUri).fsPath)
        } catch {
          book = undefined
        }
        if (!book) await this.state.clearLastSidebarBook()
      }
    }
    if (!book) return
    if (session.disposed || this.sessions.get(session.id) !== session) return
    if (session.book) return
    this.setBook(session, book)
  }

  async removeBooks(books: BookDescriptor[]): Promise<void> {
    const ids = books.map(book => book.id)
    for (const session of this.sessions.values()) {
      session.lookup++
      if (session.pendingSwitch && ids.includes(session.pendingSwitch.book.id)) this.cancelSwitch(session)
      if (session.book && ids.includes(session.book.id)) {
        this.cancelSwitch(session)
        session.book = undefined
        this.post(session, { type: 'close-book' })
      }
    }
    // 每类记录只写一次。清理完成后再隐藏条目，失败可重试。
    await this.progress.remove(ids)
    await this.settings.removeBook(ids)
    await this.state.removeBookReferences(books.map(book => book.uri))
    this.bookshelf.refresh(true)
  }

  private cancelSwitch(session: ManagedSession): void {
    clearTimeout(session.switchTimer)
    session.pendingSwitch = undefined
  }

  setBook(session: ReaderSession, book: BookDescriptor): void {
    const managed = this.sessions.get(session.id)
    if (!managed || managed.disposed) return
    managed.lookup++
    this.cancelSwitch(managed)
    // 保留旧书身份直到收到保存消息，连续切书只响应最后一次请求。
    if (managed.ready && managed.book) {
      const requestId = this.nextSwitchId++
      managed.pendingSwitch = { requestId, book }
      managed.switchTimer = setTimeout(() => {
        if (managed.disposed || managed.pendingSwitch?.requestId !== requestId) return
        this.cancelSwitch(managed)
        void vscode.window.showWarningMessage(this.settings.getLanguage() === 'zh-CN'
          ? '切书超时，已保留当前书籍。请重试。'
          : 'Book switch timed out. The current book is still open. Try again.')
      }, 5000)
      this.post(managed, { type: 'flush-book', requestId })
      return
    }
    this.activateBook(managed, book)
  }

  private activateBook(managed: ManagedSession, book: BookDescriptor): void {
    this.cancelSwitch(managed)
    managed.book = book
    this.extendRoots(managed, [
      vscode.Uri.file(path.dirname(book.path)),
      ...this.settings.getLibraryFolders().map((folder) => vscode.Uri.file(folder)),
    ])
    if (managed.ready) this.sendOpenBook(managed, book)
  }

  private sendOpenBook(session: ManagedSession, book: BookDescriptor): void {
    this.extendRoots(session, [
      vscode.Uri.file(path.dirname(book.path)),
      ...this.settings.getLibraryFolders().map((folder) => vscode.Uri.file(folder)),
    ])
    const resourceUri = session.webview.asWebviewUri(vscode.Uri.file(book.path)).toString()
    // 同一本书也可能连续重开，忽略旧阅读器迟到的确认。
    session.awaitingOpen = this.nextSwitchId++
    this.post(session, {
      type: 'open-book',
      openId: session.awaitingOpen,
      book,
      resourceUri,
      initialLocation: this.progress.getLocation(book.id),
      encoding: this.settings.getEncoding(book.id),
      chapterPattern: this.settings.getChapterPattern(),
      flow: this.settings.getFlow(book.id),
      bookmarks: this.settings.getBookmarks(book.id),
    })
    this.sendAppearance(session)
  }

  private sendAppearance(session: ManagedSession): void {
    const bookId = session.book?.id ?? null
    this.post(session, {
      type: 'appearance-updated',
      bookId,
      globalAppearance: this.settings.getGlobalAppearance(),
      overrides: bookId ? this.settings.getOverrides(bookId) : {},
    })
  }

  private broadcastAppearance(bookId?: string): void {
    for (const session of this.sessions.values()) {
      if (session.disposed) continue
      if (bookId && session.book?.id !== bookId) continue
      this.sendAppearance(session)
    }
  }

  private async bookshelfEntries(): Promise<BookshelfEntry[]> {
    const books = await this.bookshelf.getBooks()
    return books.map((book) => ({
      book,
      fraction: progressFraction(this.progress.get(book.id)),
    }))
  }

  private async sendBooks(session: ManagedSession): Promise<void> {
    const books = await this.bookshelfEntries()
    if (session.disposed) return
    this.post(session, { type: 'books', books })
  }

  private async recentEntries(): Promise<BookshelfEntry[]> {
    // 直接打开过的文件也能继续阅读，首页无需等待整座书库扫描。
    const { recentBooks, hiddenBooks } = this.state.get()
    const entries: BookshelfEntry[] = []
    for (const uri of recentBooks) {
      if (hiddenBooks.includes(uri)) continue
      let book: BookDescriptor | undefined
      try {
        const file = vscode.Uri.parse(uri)
        if (file.scheme !== 'file') continue
        book = await describeBook(file.fsPath)
      } catch {
        continue
      }
      if (!book) continue
      entries.push({ book, fraction: progressFraction(this.progress.get(book.id)) })
      if (entries.length >= 6) break
    }
    return entries
  }

  private async sendRecent(session: ManagedSession): Promise<void> {
    const entries = await this.recentEntries()
    if (session.disposed) return
    this.post(session, { type: 'recent', entries })
  }

  async broadcastBooks(): Promise<void> {
    const books = await this.bookshelfEntries()
    for (const session of this.sessions.values()) {
      if (session.disposed) continue
      this.post(session, { type: 'books', books })
    }
  }

  private async findBookshelfBook(bookId: string): Promise<BookDescriptor | undefined> {
    const books = await this.bookshelf.getBooks()
    return books.find((book) => book.id === bookId)
  }

  refreshFromConfiguration(): void {
    const navigation = this.settings.getNavigation()
    const language = this.settings.getLanguage()
    for (const session of this.sessions.values()) {
      if (session.disposed) continue
      this.post(session, { type: 'navigation-updated', navigation })
      this.post(session, { type: 'locale-updated', language })
      this.sendAppearance(session)
    }
  }

  private async focusSidebarView(): Promise<void> {
    try {
      await vscode.commands.executeCommand('fishpane.reader.focus')
    } catch (error) {
      this.log('focus sidebar failed', error)
    }
  }

  async focusSidebarReader(): Promise<void> {
    await this.focusSidebarView()
  }

  async openInSidebar(book: BookDescriptor): Promise<void> {
    const sidebar = [...this.sessions.values()].find((session) => session.surface === 'sidebar' && !session.disposed)
    if (!sidebar) {
      this.pendingSidebarBook = book
      await this.focusSidebarView()
      return
    }
    this.setBook(sidebar, book)
    await this.focusSidebarView()
  }

  handleCommand(command: HostCommand): void {
    const active = this.activeSessionId ? this.sessions.get(this.activeSessionId) : undefined
    const target =
      active && !active.disposed && active.ready
        ? active
        : [...this.sessions.values()].find((session) => session.ready && !session.disposed && session.book)
    if (!target) return
    this.post(target, { type: 'command', command })
  }
}
