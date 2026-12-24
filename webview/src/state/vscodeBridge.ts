import type { HostToWebview, WebviewToHost } from '../../../src/shared/protocol'

interface VsCodeApi {
  postMessage(message: unknown): void
  getState(): unknown
  setState(state: unknown): void
}

declare function acquireVsCodeApi(): VsCodeApi

let api: VsCodeApi | undefined

function getApi(): VsCodeApi | undefined {
  if (api) return api
  if (typeof acquireVsCodeApi !== 'function') return undefined
  api = acquireVsCodeApi()
  return api
}

export function postToHost(message: WebviewToHost): void {
  const target = getApi()
  if (!target) return
  try {
    target.postMessage(message)
  } catch (error) {
    console.error('FishPane: failed to post message to host', error)
  }
}

export function onHostMessage(handler: (message: HostToWebview) => void): () => void {
  const listener = (event: MessageEvent): void => {
    const data: unknown = event.data
    if (!data || typeof data !== 'object' || typeof (data as { type?: unknown }).type !== 'string') return
    handler(data as HostToWebview)
  }
  window.addEventListener('message', listener)
  return () => window.removeEventListener('message', listener)
}

export function saveWebviewState(state: unknown): void {
  const target = getApi()
  if (!target) return
  try {
    target.setState(state)
  } catch (error) {
    console.error('FishPane: failed to save webview state', error)
  }
}

export function loadWebviewState<T>(): T | undefined {
  const target = getApi()
  if (!target) return undefined
  try {
    return target.getState() as T | undefined
  } catch {
    return undefined
  }
}
