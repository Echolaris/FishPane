import * as vscode from 'vscode'
import { describeBook } from '../books/scan'
import type { SessionManager } from '../readerSession'
import { getWebviewHtml } from '../webviewHtml'

export class BookEditorProvider implements vscode.CustomReadonlyEditorProvider {
  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly manager: SessionManager,
    private readonly output: vscode.OutputChannel,
  ) {}

  openCustomDocument(uri: vscode.Uri): vscode.CustomDocument {
    return {
      uri,
      dispose: () => {},
    }
  }

  async resolveCustomEditor(
    document: vscode.CustomDocument,
    webviewPanel: vscode.WebviewPanel,
  ): Promise<void> {
    const webview = webviewPanel.webview
    webview.options = {
      enableScripts: true,
      localResourceRoots: this.manager.getInitialResourceRoots(),
    }
    webview.html = getWebviewHtml(webview, this.extensionUri)

    const session = this.manager.registerWebview(webview, 'editor')
    const messageSubscription = webview.onDidReceiveMessage((message: unknown) => {
      void this.manager.handleWebviewMessage(session, message)
    })
    if (webviewPanel.active) this.manager.setActive(session)

    const viewStateSubscription = webviewPanel.onDidChangeViewState((event) => {
      if (event.webviewPanel.active) this.manager.setActive(session)
    })
    webviewPanel.onDidDispose(() => {
      messageSubscription.dispose()
      viewStateSubscription.dispose()
      this.manager.unregisterSession(session)
    })

    const book = await describeBook(document.uri.fsPath)
    if (!book) {
      this.output.appendLine(`[editor] unsupported or missing book: ${document.uri.fsPath}`)
      void vscode.window.showErrorMessage(`FishPane Reader: ${document.uri.fsPath}`)
      webviewPanel.dispose()
      return
    }
    this.manager.setBook(session, book)
  }
}
