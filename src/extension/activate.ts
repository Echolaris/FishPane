import * as vscode from 'vscode'
import { BookshelfProvider } from './providers/bookshelfProvider'
import { BookEditorProvider } from './providers/bookEditorProvider'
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
  const bookshelf = new BookshelfProvider(settings, state, progress)
  const manager = new SessionManager(context.extensionUri, settings, progress, state, output)
  const sidebarProvider = new SidebarReaderProvider(context.extensionUri, manager)
  const editorProvider = new BookEditorProvider(context.extensionUri, manager, output)
  const controller = new CommandController(manager, bookshelf, settings, state, progress, output)

  manager.onProgressChanged = () => bookshelf.refresh(false)

  const webviewOptions = { webviewOptions: { retainContextWhenHidden: true } }
  context.subscriptions.push(
    output,
    { dispose: () => manager.dispose() },
    vscode.window.registerWebviewViewProvider('fishpane.reader', sidebarProvider, webviewOptions),
    vscode.window.createTreeView('fishpane.books', { treeDataProvider: bookshelf }),
    vscode.window.registerCustomEditorProvider('fishpane.epub', editorProvider, webviewOptions),
    vscode.window.registerCustomEditorProvider('fishpane.pdf', editorProvider, webviewOptions),
    vscode.window.registerCustomEditorProvider('fishpane.text', editorProvider, webviewOptions),
    ...controller.bind(),
    vscode.workspace.onDidChangeConfiguration((event) => {
      if (!event.affectsConfiguration('fishpane')) return
      manager.refreshFromConfiguration()
      if (event.affectsConfiguration('fishpane.libraryFolders')) bookshelf.refresh(true)
    }),
  )
}

export function deactivate(): void {}
