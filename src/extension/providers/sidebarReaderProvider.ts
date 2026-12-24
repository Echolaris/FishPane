import * as vscode from 'vscode'
import { getWebviewHtml } from '../webviewHtml'
import type { SessionManager } from '../readerSession'

export class SidebarReaderProvider implements vscode.WebviewViewProvider {
  constructor(
    private readonly extensionUri: vscode.Uri,
    private readonly manager: SessionManager,
  ) {}

  resolveWebviewView(webviewView: vscode.WebviewView): void {
    const webview = webviewView.webview
    webview.options = {
      enableScripts: true,
      localResourceRoots: this.manager.getInitialResourceRoots(),
    }
    webview.html = getWebviewHtml(webview, this.extensionUri)

    const session = this.manager.registerWebview(webview, 'sidebar')
    const messageSubscription = webview.onDidReceiveMessage((message: unknown) => {
      void this.manager.handleWebviewMessage(session, message)
    })
    if (webviewView.visible) this.manager.setActive(session)

    webviewView.onDidChangeVisibility(() => {
      if (webviewView.visible) this.manager.setActive(session)
    })
    webviewView.onDidDispose(() => {
      messageSubscription.dispose()
      this.manager.unregisterSession(session)
    })
  }
}
