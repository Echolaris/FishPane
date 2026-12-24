import * as vscode from 'vscode'
import { BookshelfProvider } from './providers/bookshelfProvider'
import { CommandController } from './commands'
import { SidebarReaderProvider } from './providers/sidebarReaderProvider'
import { SessionManager } from './readerSession'
import { ProgressStore } from './storage/progressStore'
import { SettingsStore } from './storage/settingsStore'
import { StateStore } from './storage/stateStore'

export function activate(context: vscode.ExtensionContext): void {
  const output = vscode.window.createOutputChannel('FishPane')
  const settings = new SettingsStore(context)
  const state = new StateStore(context)
  const progress = new ProgressStore(context)
  const bookshelf = new BookshelfProvider(settings, state)
  const manager = new SessionManager(context.extensionUri, settings, progress, state, bookshelf, output)
  const sidebarProvider = new SidebarReaderProvider(context.extensionUri, manager)
  const controller = new CommandController(manager, bookshelf, settings, state, progress, output)

  const webviewOptions = { webviewOptions: { retainContextWhenHidden: true } }
  context.subscriptions.push(
    output,
    { dispose: () => manager.dispose() },
    vscode.window.registerWebviewViewProvider('fishpane.reader', sidebarProvider, webviewOptions),
    ...controller.bind(),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (!event.affectsConfiguration('fishpane')) return
      manager.refreshFromConfiguration()
      if (event.affectsConfiguration('fishpane.libraryFolders')) {
        bookshelf.refresh(true)
        void manager.broadcastBooks()
      }
    }),
  )
}

export function deactivate(): void {}
