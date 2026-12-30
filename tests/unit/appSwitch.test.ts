import { shallowMount, flushPromises } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import App from '../../webview/src/App.vue'
import EpubReader from '../../webview/src/reader/EpubReader.vue'
import AppearancePopover from '../../webview/src/components/AppearancePopover.vue'

it('sends both pending saves before acknowledging a switch, without duplicates', async () => {
  const postMessage = vi.fn()
  vi.stubGlobal('acquireVsCodeApi', () => ({ postMessage }))
  const wrapper = shallowMount(App)
  const send = (data: unknown) => window.dispatchEvent(new MessageEvent('message', { data }))
  try {
    send({
      type: 'open-book',
      book: { id: 'a', title: 'A', format: 'epub' },
      resourceUri: 'file:///a.epub',
      flow: 'paginated',
    })
    await flushPromises()
    const location = { type: 'epub', cfi: 'epubcfi(/6/2)', fraction: 0.3 }
    const overrides = { fontSize: 22 }
    postMessage.mockClear()
    wrapper.getComponent(EpubReader).vm.$emit('status', { location, fraction: 0.3 })
    wrapper.getComponent(AppearancePopover).vm.$emit('update-overrides', overrides)
    expect(postMessage).not.toHaveBeenCalled()
    send({ type: 'flush-book', requestId: 7 })
    window.dispatchEvent(new Event('pagehide'))
    expect(postMessage.mock.calls.map(([message]) => message)).toEqual([
      { type: 'save-progress', bookId: 'a', location },
      { type: 'set-appearance-overrides', bookId: 'a', overrides },
      { type: 'book-flushed', requestId: 7 },
    ])
  } finally {
    wrapper.unmount()
    vi.unstubAllGlobals()
  }
})
