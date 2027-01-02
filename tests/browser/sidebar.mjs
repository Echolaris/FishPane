// 使用本机 Playwright 运行生产构建，所有请求由内存中的宿主模拟器处理。
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright')
const root = process.argv[2] || 'dist/webview'
const origin = 'https://fishpane.test'
const chapter = '第一章 ' + '春日里的一场漫长旅行'.repeat(4)
const paragraph = '岸边的小船摇晃着，灯塔亮了吗？（测试中文排版）'
const txt = [chapter, ...Array(60).fill(paragraph), '第二章 归途', ...Array(60).fill(paragraph)].join('\n')
const epub = execFileSync(process.platform === 'win32' ? 'python' : 'python3', ['tests/library.py'])
const files = { '/a.txt': txt, '/a.epub': epub, '/a.md': '# Hello\n\n**FishPane**\n\n|A|B|\n|---|---|\n|1|2|\n\n<script>bad()</script>' }
files['/broken.epub'] = 'not an EPUB'
const reader = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL })
const errors = []
try {
  console.log('Chromium', reader.version())
  for (const width of [220, 320, 480]) {
    for (const dark of [false, true]) {
      const page = await reader.newPage({ viewport: { width, height: 580 }, colorScheme: dark ? 'dark' : 'light' })
      page.setDefaultTimeout(4000)
      page.on('pageerror', error => { console.error(error.stack); errors.push(error.message) })
      await page.route('**/*', route => {
        const url = new URL(route.request().url())
        if (url.origin !== origin) return route.abort()
        const path = url.pathname
        if (Object.hasOwn(files, path)) return route.fulfill({ body: files[path] })
        if (!/^\/(index\.html|assets\/[\w.-]+)$/.test(path)) return route.abort()
        return route.fulfill({ path: join(root, path) })
      })
      await page.addInitScript(() => {
        window.sent = []
        // 模拟 VS Code Webview 先注册的冒泡监听器。
        window.addEventListener('keydown', event => {
          if (event.ctrlKey && event.key.toLowerCase() === 'f') {
            event.preventDefault()
            window.forwardedFind = true
          }
        })
        window.acquireVsCodeApi = () => ({ postMessage: message => window.sent.push(message) })
      })
      await page.goto(origin + '/index.html')
      await page.evaluate(dark => {
        const style = document.documentElement.style
        for (const key of ['editor-background', 'sideBar-background']) style.setProperty('--vscode-' + key, dark ? '#222' : '#fff')
        for (const key of ['editor-foreground', 'descriptionForeground', 'textLink-foreground']) style.setProperty('--vscode-' + key, dark ? '#ddd' : '#222')
      }, dark)
      const send = data => page.evaluate(message => window.dispatchEvent(new MessageEvent('message', { data: message })), data)
      const el = selector => page.locator(selector)
      const key = value => page.keyboard.press(value)
      const book = { id: 'a', title: chapter, format: 'txt', path: '/a.txt' }
      const entry = { book, fraction: 0.42 }
      await send({ type: 'locale-updated', language: 'zh-CN' })
      await send({ type: 'recent', entries: [entry] })
      await el('.fp-resume').click()
      assert.deepEqual(await page.evaluate(() => window.sent.at(-1)), {
        type: 'open-book-request', bookId: 'a', recent: true,
      })
      const checkWidth = async selector => {
        const bad = await el(selector).evaluateAll(nodes => nodes.filter(n => n.scrollWidth > n.clientWidth + 1).map(n => n.className))
        assert.deepEqual(bad, [], '横向溢出 ' + bad.join(','))
      }
      const checkDrawer = async () => {
        assert.deepEqual(await el('dialog[open]').boundingBox(), { x: 0, y: 0, width, height: 580 })
        assert.equal(await el('dialog').evaluate(n => getComputedStyle(n).backgroundColor), dark ? 'rgb(34, 34, 34)' : 'rgb(255, 255, 255)')
      }
      console.log(width, dark ? 'dark' : 'light', 'broken epub recovery')
      const broken = {
        type: 'open-book', openId: 41, book: { id: 'broken', title: '坏书', format: 'epub', path: '/broken.epub' },
        resourceUri: origin + '/broken.epub', flow: 'paginated',
      }
      await send(broken)
      const failure = el('.fp-state--error')
      await failure.waitFor()
      assert.equal(await el('.fp-header-actions').count(), 0)
      await send({ type: 'command', command: 'find' })
      assert.equal(await el('.fp-search-panel').count(), 0)
      assert.match(await failure.innerText(), /无法解析这个 EPUB/)
      assert.equal(await failure.getByRole('button', { name: '书架' }).count(), 1)
      await failure.getByRole('button', { name: '重试' }).click()
      await failure.waitFor()
      await checkWidth('.fp-state--error, .fp-error-actions')
      const recoverShelf = failure.getByRole('button', { name: '书架' })
      await recoverShelf.click()
      assert.equal(await page.evaluate(() => window.sent.at(-1).type), 'list-books')
      await send({ type: 'books', books: [entry] })
      await checkDrawer()
      await key('Escape')
      await el('dialog').waitFor({ state: 'hidden' })
      assert.ok(await recoverShelf.evaluate(n => n === document.activeElement))
      await key('Enter')
      await send({ type: 'books', books: [entry] })
      await el('.fp-book-main').click()
      assert.deepEqual(await page.evaluate(() => window.sent.at(-1)), {
        type: 'open-book-request', bookId: 'a', recent: false,
      })
      await send({ type: 'open-book', openId: 42, book, resourceUri: origin + '/a.txt', flow: 'paginated' })
      await el('.fp-reader--txt .fp-viewport').waitFor()
      await el('.fp-footer-chapter-percent').waitFor()
      await send({ type: 'command', command: 'find' })
      assert.deepEqual(await page.evaluate(() => window.sent.filter(m => m.type === 'book-opened')), [
        { type: 'book-opened', openId: 42, bookId: 'a' },
      ])
      await key('Escape')
      await key('Control+f')
      assert.equal(await page.evaluate(() => !!window.forwardedFind), false)
      const input = el('.fp-search-panel input')
      await input.fill('灯塔')
      await el('.fp-search-item').first().waitFor()
      await key('ArrowDown')
      assert.equal(await el('.fp-search-item.is-active').count(), 1)
      assert.ok(await el('.fp-search-item').nth(1).evaluate(n => n.classList.contains('is-active')))
      await input.fill('第二章')
      await el('.fp-search-item').first().waitFor()
      assert.equal(await el('.fp-footer-progress-range').inputValue(), '0')
      assert.match(await el('.fp-search-section').first().innerText(), /归途/)
      await key('Escape')
      assert.equal(await el('.fp-footer-progress-range').inputValue(), '0')
      await el('.fp-header-actions button').nth(2).click()
      await checkWidth('.fp-appearance-popover, .fp-theme-swatch, .fp-default-actions')
      await el('.fp-appearance-popover select').selectOption('serif')
      await key('Escape')
      await send(broken)
      await failure.getByRole('button', { name: '打开文件' }).click()
      assert.deepEqual(await page.evaluate(() => window.sent.at(-1)), {
        type: 'invoke-command', command: 'openFile',
      })
      await send({ type: 'open-book', book: { ...book, format: 'epub' }, resourceUri: origin + '/a.epub', flow: 'paginated' })
      await el('.fp-footer-chapter-percent').waitFor()
      assert.equal(await failure.count(), 0)
      for (const format of ['txt', 'epub', 'md']) {
        for (const flow of format === 'md' ? ['scrolled'] : ['paginated', 'scrolled']) {
          console.log(width, dark ? 'dark' : 'light', format, flow)
          await page.evaluate(() => { window.sent.length = 0 })
          await send({ type: 'open-book', book: { ...book, format }, resourceUri: origin + '/a.' + format, flow })
          await el('.fp-reader--' + flow).waitFor()
          if (format === 'md') {
            await el('.fp-block table').waitFor()
            assert.equal(await el('.fp-block strong').innerText(), 'FishPane')
            assert.equal(await el('.fp-block script').count(), 0)
            continue
          }
          await el('.fp-footer-chapter-percent').waitFor()
          assert.match(await el('.fp-footer-status').innerText(), /本章[\s\S]*全书/)
          await checkWidth('.fp-header, .fp-footer-row, .fp-footer-status')
          const position = () => el('.fp-footer-progress-range').inputValue()
          await page.waitForFunction(() => window.sent.at(-1)?.type === 'save-progress')
          await page.evaluate(() => { window.sent.length = 0 })
          const start = await position()
          await key('PageDown')
          await page.waitForFunction(old => document.querySelector('.fp-footer-progress-range').value !== old, start)
          await page.waitForFunction(() => window.sent.at(-1)?.type === 'save-progress')
          const after = await position()
          const trigger = el('.fp-header-actions button').nth(1)
          await trigger.click()
          await checkDrawer()
          await el('.fp-toc-item.is-current').waitFor()
          if (format === 'txt') {
            assert.ok(await el('.fp-toc-item').first().evaluate(n => n.clientHeight > 32 && n.scrollHeight <= n.clientHeight))
            assert.equal(await el('.fp-flow').evaluate(n => getComputedStyle(n).lineBreak), 'strict')
          }
          assert.ok(await el('.fp-toc-search input').evaluate(n => n === document.activeElement))
          await el('.fp-toc-search input').fill(format === 'txt' ? '归途' : 'High tide')
          assert.equal(await el('.fp-toc-item').count(), 1)
          await key('Escape')
          await el('dialog').waitFor({ state: 'hidden' })
          assert.ok(await trigger.evaluate(n => n === document.activeElement))
          assert.equal(await position(), after)
          const shelf = el('.fp-footer-row button').nth(2)
          await shelf.click()
          await send({ type: 'books', books: [entry] })
          await checkDrawer()
          await checkWidth('.fp-book-row, .fp-bookshelf-actions')
          assert.equal(await el('.fp-reading-label').count(), 1)
          assert.ok(await el('.fp-book-progress').evaluate(n => n.clientWidth > 20))
          await el('summary').focus()
          await key('Enter')
          await key('Tab')
          assert.ok(await el('.fp-book-options button').evaluate(n => n === document.activeElement))
          await key('Escape')
          assert.ok(await el('summary').evaluate(n => n === document.activeElement))
          await key('Escape')
          await el('dialog').waitFor({ state: 'hidden' })
          assert.ok(await shelf.evaluate(n => n === document.activeElement))
          assert.equal(await position(), after)
        }
      }
      // 重新打开带有单书覆盖的 TXT，确认窄栏没有替换用户选择。
      await send({ type: 'open-book', book, resourceUri: origin + '/a.txt', flow: 'paginated' })
      await send({
        type: 'appearance-updated', bookId: 'a',
        globalAppearance: {
          fontFamily: 'system', theme: 'vscode', pageMargin: 24, fontSize: 18, lineHeight: 1.8,
          textAlign: 'start', letterSpacing: 0, paragraphSpacing: 0.8, readingWidth: 760,
          showPercent: true, showChapterPercent: true,
        },
        overrides: { fontSize: 21, pageMargin: 11, showChapterPercent: false },
      })
      await page.waitForFunction(() => document.querySelector('.fp-viewport')?.style.getPropertyValue('--fp-pad-x') === '11px')
      assert.equal(await el('.fp-flow').evaluate(n => getComputedStyle(n).fontSize), '21px')
      assert.equal(await el('.fp-footer-chapter-percent').count(), 0)
      assert.equal(await el('.fp-footer-percent').count(), 1)
      await page.close()
    }
  }
  assert.deepEqual(errors, [])
} finally {
  await reader.close()
}
