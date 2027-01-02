// 通过生产 Webview 的入口操作合成书库，不接触 VS Code 用户数据。
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { readdirSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

const [, , root, library] = process.argv
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright')
const origin = 'https://reader.test'
const books = readdirSync(library, { recursive: true }).map(p => p.replaceAll('\\', '/')).filter(p => /\.(txt|md|epub)$/.test(p)).map(path => ({
  book: { path, id: path, title: path.split('/').at(-1), format: path.split('.').at(-1) }, fraction: 0.33,
}))
const hash = () => books.map(({ book }) => createHash('sha256').update(readFileSync(join(library, book.path))).digest('hex'))
const before = hash()
const browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL })
try {
  const page = await browser.newPage({ viewport: { width: 220, height: 600 } })
  page.setDefaultTimeout(5000)
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  let fail = true
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    const path = url.pathname.slice(1)
    if (url.origin !== origin) return route.abort()
    if (path === '30000.txt' && fail) {
      fail = false
      return route.fulfill({ status: 404 })
    }
    return route.fulfill({ path: join(books.some(e => e.book.path === path) ? library : root, path) })
  })
  await page.addInitScript(() => {
    window.sent = []
    window.acquireVsCodeApi = () => ({ postMessage: data => window.sent.push(structuredClone(data)) })
  })
  await page.goto(origin + '/index.html')
  const send = data => page.evaluate(data => window.dispatchEvent(new MessageEvent('message', { data })), data)
  const open = (path, flow = 'scrolled', encoding) => send({
    type: 'open-book', book: books.find(e => e.book.path === path).book, resourceUri: origin + '/' + path, flow, encoding,
  })
  const el = selector => page.locator(selector)
  const click = selector => el(selector).click()
  const key = k => page.keyboard.press(k)
  await send({ type: 'locale-updated', language: 'zh-CN' })
  await click('.fp-empty-actions .fp-link-button')
  await send({ type: 'books', books })
  await send({ type: 'command', command: 'find' })
  const filter = el('.fp-bookshelf-drawer input[type=search]')
  assert.ok(await filter.evaluate(n => n === document.activeElement))
  await filter.fill('note-1.')
  assert.equal(await el('.fp-book-main').count(), 4)
  await filter.fill('')
  await click('.fp-manage')
  const checks = el('.fp-book-row input')
  await checks.first().focus()
  await key('Space')
  await checks.last().scrollIntoViewIfNeeded()
  await send({ type: 'books', books: [...books].reverse() })
  assert.ok(await checks.last().isChecked())
  await el('.fp-batch input').fill('note-1.')
  assert.equal(await checks.count(), 4)
  await el('.fp-batch button').first().click()
  assert.equal(await el('.fp-book-row :checked').count(), 4)
  await el('.fp-batch button').first().click()
  await el('.fp-batch input').fill('')
  await el('.fp-batch button').first().click()
  await send({ type: 'books', books: books.slice(1) })
  assert.equal(await el('.fp-book-row :checked').count(), books.length - 1)
  await click('.fp-remove')
  assert.match(await el('.fp-batch p').innerText(), /保留磁盘原书/)
  await el('.fp-batch button').first().click()
  assert.ok(!await page.evaluate(() => window.sent.some(m => m.type === 'remove-books')))
  await click('.fp-remove')
  await click('.fp-confirm')
  const removal = await page.evaluate(() => window.sent.at(-1))
  assert.deepEqual(removal.bookIds.sort(), books.slice(1).map(e => e.book.id).sort())
  await send({ type: 'remove-result', requestId: removal.requestId - 1, ok: true })
  await el('.fp-batch [role=status]').waitFor()
  await send({ type: 'remove-result', requestId: removal.requestId, ok: false })
  await el('.fp-batch [role=alert]').waitFor()
  await click('.fp-remove')
  await click('.fp-confirm')
  await send({ type: 'remove-result', requestId: removal.requestId + 1, ok: true })
  await send({ type: 'books', books: [] })
  await el('.fp-bookshelf-list .fp-toc-empty').waitFor()
  await key('Escape')
  console.log('batch OK', books.length)
  await open('30000.txt')
  await el('.fp-state--error .fp-link-button').click()
  await el('.fp-block').first().waitFor()
  console.log('retry OK')
  const at = async index => {
    await page.waitForFunction(index => {
      const n = document.querySelector('[data-block-index="' + index + '"]')
      if (!n) return false
      const r = n.getBoundingClientRect()
      return r.left < 220 && r.right > 0 && r.top < 560 && r.bottom > 30
    }, index)
    assert.ok(await el('.fp-block').count() <= 720)
  }
  for (const flow of ['paginated', 'scrolled']) {
    await open('30000.txt', flow)
    await el('.fp-reader--' + flow).waitFor()
    await key('Control+f')
    await el('.fp-search-panel input').fill('027123')
    await el('.fp-search-item').first().waitFor()
    await key('Enter')
    await at(27123)
    await key('Backspace')
    await at(0)
    await key('Shift+Backspace')
    await at(27123)
    await el('.fp-footer-row button').nth(3).click()
    await click('.fp-bookmarks-drawer .fp-bookshelf-actions button')
    assert.ok(await el('.fp-bookmarks-drawer .fp-bookshelf-actions button').isDisabled())
    const mark = await page.evaluate(() => window.sent.filter(m => m.type === 'set-bookmarks').at(-1)?.bookmarks[0].location)
    assert.ok(mark, 'Bookmark must reach the host through structured cloning')
    assert.equal(mark.block, 27123)
    assert.equal(mark.offset, 4)
    await key('Escape')
    await el('.fp-header-actions button').nth(1).click()
    await el('.fp-toc-item').nth(1).click()
    await at(5000)
    await el('.fp-footer-row button').nth(3).click()
    await click('.fp-bookmark-main')
    await at(27123)
    await el('.fp-header-actions button').last().click()
    await el('.fp-menu select').selectOption('utf-8')
    await at(27123)
    console.log(flow, 'search, TOC, bookmark, encoding OK')
  }
  // 反向跨窗口滚动，再前进，不能卡在窗口边界。
  const edge = () => el('.fp-block').first().evaluate(n => Number(n.dataset.blockIndex))
  const start = await edge()
  await el('.fp-viewport').evaluate(n => { n.scrollTop = 0 })
  await page.waitForFunction(i => Number(document.querySelector('.fp-block').dataset.blockIndex) < i, start)
  await el('.fp-viewport').evaluate(n => { n.scrollTop = n.scrollHeight })
  await page.waitForFunction(i => Number(document.querySelector('.fp-block').dataset.blockIndex) >= i, start)
  for (const enc of ['utf-8', 'utf-16', 'utf-16-be', 'gb18030', 'big5', 'shift_jis']) {
    await open(enc + '.txt', 'scrolled', enc.replace('16-be', '16be').replace(/^utf-16$/, 'utf-16le'))
    await el('.fp-block').first().waitFor()
    assert.match(await el('.fp-flow').innerText(), enc === 'shift_jis' ? /青い波/ : /海風/)
  }
  await open('line.txt')
  await el('.fp-block').first().waitFor()
  for (const file of ['empty.txt', 'broken.epub']) {
    await open(file)
    await el('.fp-state--error').waitFor()
  }
  await open('dawn.epub')
  await el('.fp-footer-chapter-percent').waitFor()
  const section = page.frames().find(f => f.url().startsWith('blob:'))
  assert.ok(section)
  await section.waitForFunction(() => document.querySelector('img')?.naturalWidth > 0)
  const chapter = await el('.fp-header-chapter').innerText()
  await el('.fp-footer-row button').nth(3).click()
  await click('.fp-bookmarks-drawer .fp-bookshelf-actions button')
  await key('Escape')
  await section.locator('a').first().click()
  await page.waitForFunction(() => document.querySelector('.fp-header-chapter')?.innerText.includes('High tide'))
  await el('.fp-footer-row button').nth(3).click()
  await click('.fp-bookmark-main')
  await page.waitForFunction(name => document.querySelector('.fp-header-chapter')?.innerText === name, chapter)
  console.log('EPUB image, internal chapter link and bookmark return OK')
  assert.deepEqual(errors, [])
  assert.deepEqual(hash(), before)
  console.log('encodings, long line, error recovery, hashes OK')
} finally {
  await browser.close()
}
