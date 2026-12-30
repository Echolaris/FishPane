import { createRequire } from 'node:module'
import { join } from 'node:path'
import { readFileSync } from 'node:fs'
import { cpus, release } from 'node:os'
import assert from 'node:assert/strict'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright')
const [, , root, library, size = '30000'] = process.argv
const bytes = readFileSync(join(library, size + '.txt'))
const browser = await chromium.launch()
try {
  console.log(browser.version(), process.version, release(), cpus()[0].model, root, size)
  const page = await browser.newPage({ viewport: { width: 320, height: 600 } })
  const cdp = await page.context().newCDPSession(page)
  const errors = []
  page.on('pageerror', e => errors.push(e.message))
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin !== 'https://reader.test') return route.abort()
    if (url.pathname === '/book.txt') return route.fulfill({ body: bytes })
    return route.fulfill({ path: join(root, url.pathname) })
  })
  await page.addInitScript(() => {
    window.acquireVsCodeApi = () => ({ postMessage(m) {
      if (m.type === 'save-progress') window.last = m.location
    } })
    window.send = data => window.dispatchEvent(new MessageEvent('message', { data }))
    window.openText = id => window.send({
      type: 'open-book', resourceUri: location.origin + '/book.txt', flow: 'scrolled',
      book: { id, title: id, format: 'txt' },
    })
    window.framesDone = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())))
  })
  await page.goto('https://reader.test/index.html')
  await page.evaluate(() => document.documentElement.style.setProperty('--vscode-font-family', 'sans-serif'))
  async function sample(label) {
    await cdp.send('HeapProfiler.collectGarbage')
    const heap = await cdp.send('Runtime.getHeapUsage')
    console.log(label, await page.locator('.fp-block').count(), 'blocks', (heap.usedSize / 1048576).toFixed(2), 'MiB')
  }
  const measure = async (action, selector) => {
    const start = performance.now()
    await page.evaluate(action)
    await page.locator(selector).first().waitFor({ state: 'attached' })
    await page.evaluate(() => window.framesDone())
    return Math.round(performance.now() - start)
  }
  console.log('first ms', await measure(() => window.openText('a'), '.fp-block'))
  await sample('first')
  await page.evaluate(async () => {
    const v = document.querySelector('.fp-viewport')
    for (let i = 0; i < 12; i++) {
      v.scrollTop = v.scrollHeight
      await window.framesDone()
      await window.framesDone()
    }
  })
  await sample('scroll')
  console.log('seek ms', await measure(() => {
    const slider = document.querySelector('input[type=range]')
    slider.value = 900
    slider.dispatchEvent(new Event('change'))
  }, '[data-block-index="' + Math.floor(Number(size) * 0.9) + '"]'))
  await sample('90%')
  console.log('resize ms', await measure(() => window.send({
    type: 'appearance-updated', bookId: 'a', overrides: { fontSize: 22 },
    globalAppearance: { theme: 'vscode', fontFamily: 'system', fontSize: 18, pageMargin: 24, readingWidth: 760,
      lineHeight: 1.8, letterSpacing: 0, paragraphSpacing: 0.8, textAlign: 'start', showPercent: true, showChapterPercent: true },
  }), '.fp-block'))
  await page.waitForFunction(() => window.last?.fraction > 0.89 && window.last.fraction < 0.91)
  const start = performance.now()
  for (let i = 0; i < 10; i++) {
    await page.evaluate(i => window.openText(String(i)), i)
    await page.locator('.fp-block').first().waitFor()
    await page.evaluate(() => window.framesDone())
  }
  console.log('10 opens ms', Math.round(performance.now() - start))
  await sample('after')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
