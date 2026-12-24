import { randomBytes } from 'node:crypto'
import * as fs from 'node:fs'
import * as vscode from 'vscode'

export function webviewRoot(extensionUri: vscode.Uri): vscode.Uri {
  return vscode.Uri.joinPath(extensionUri, 'dist', 'webview')
}

export function getWebviewHtml(webview: vscode.Webview, extensionUri: vscode.Uri): string {
  const root = webviewRoot(extensionUri)
  const indexFile = vscode.Uri.joinPath(root, 'index.html').fsPath
  let html: string
  try {
    html = fs.readFileSync(indexFile, 'utf8')
  } catch {
    return `<!doctype html><html><body><p>FishPane webview assets are missing. Run the build first.</p></body></html>`
  }

  const baseUri = webview.asWebviewUri(root).toString().replace(/\/$/, '')
  const rewritten = html.replace(/(src|href)="\.\/([^"]+)"/g, (_match, attr: string, relative: string) => `${attr}="${baseUri}/${relative}"`)
  const nonce = randomBytes(16).toString('base64').replace(/=+$/, '')
  const csp = [
    "default-src 'none'",
    `img-src ${webview.cspSource} blob: data:`,
    `media-src ${webview.cspSource} blob: data:`,
    `font-src ${webview.cspSource} blob: data:`,
    `style-src ${webview.cspSource} blob: 'unsafe-inline'`,
    `frame-src blob: data:`,
    `script-src 'nonce-${nonce}' ${webview.cspSource}`,
    `connect-src ${webview.cspSource} blob: data:`,
    `worker-src ${webview.cspSource} blob: data:`,
  ].join('; ')

  return rewritten
    .replace('<head>', `<head><meta http-equiv="Content-Security-Policy" content="${csp}">`)
    .replace(/<script /g, `<script nonce="${nonce}" `)
}
