import { expect, it, vi } from 'vitest'
import { openFlowDocument } from '../../webview/src/engines/loader'

const terminate = vi.hoisted(() => vi.fn())
vi.mock('../../webview/src/engines/textWorker?worker&inline', () => ({
  default: class SilentWorker {
    postMessage() {}
    terminate = terminate
  },
}))

it('rejects an unresponsive TXT worker instead of leaving the reader loading', async () => {
  vi.useFakeTimers()
  vi.stubGlobal('fetch', async () => new Response('Harbor'))
  try {
    const loading = openFlowDocument({ format: 'txt', resourceUri: 'file:///harbor.txt' })
    const rejected = expect(loading).rejects.toMatchObject({ code: 'FILE_UNREADABLE' })
    await vi.advanceTimersByTimeAsync(31000)
    await rejected
    expect(terminate).toHaveBeenCalled()
  } finally {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  }
})
