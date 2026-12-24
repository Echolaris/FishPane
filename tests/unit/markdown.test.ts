import { describe, expect, it } from 'vitest'
import { EngineError } from '../../webview/src/engines/errors'
import { renderMarkdownDocument } from '../../webview/src/engines/markdown'

const resourceUri = 'https://file+.vscode-resource.vscode-cdn.net/home/me/book/chapter.md'

describe('Markdown rendering', () => {
  it('renders GFM blocks, headings, tables, tasks, code and images', () => {
    const markdown = [
      '# Book Title',
      '',
      'Intro paragraph with a [link](https://example.com).',
      '',
      '## Chapter One',
      '',
      '- [ ] todo',
      '- [x] done',
      '',
      '| A | B |',
      '| - | - |',
      '| 1 | 2 |',
      '',
      '```ts',
      'const value = 1',
      '```',
      '',
      '![cover](./images/cover.png)',
      '',
      '### Section',
      '',
      'Text.',
    ].join('\n')
    const doc = renderMarkdownDocument(markdown, resourceUri)
    expect(doc.title).toBe('Book Title')
    expect(doc.toc).toHaveLength(1)
    expect(doc.toc[0]?.label).toBe('Book Title')
    expect(doc.toc[0]?.children?.map((item) => item.label)).toEqual(['Chapter One'])
    expect(doc.toc[0]?.children?.[0]?.children?.[0]?.label).toBe('Section')
    const html = doc.blocks.map((block) => block.html).join('\n')
    expect(html).toContain('<table>')
    expect(html).toContain('fp-task-box')
    expect(html).toContain('language-ts')
    expect(html).toContain('https://file+.vscode-resource.vscode-cdn.net/home/me/book/images/cover.png')
    expect(html).not.toContain('<script')
  })

  it('sanitizes raw HTML and dangerous links', () => {
    const markdown = 'Hello <script>alert(1)</script> <img src=x onerror=alert(1)> [bad](javascript:alert(1))'
    const doc = renderMarkdownDocument(markdown, resourceUri)
    const html = doc.blocks.map((block) => block.html).join('\n')
    expect(html).toContain('&lt;script&gt;')
    expect(html).not.toContain('<script')
    expect(html).not.toContain('<img')
    expect(html).not.toContain('href="javascript:')
  })

  it('throws BOOK_EMPTY for blank Markdown', () => {
    expect(() => renderMarkdownDocument('  \n', resourceUri)).toThrowError(EngineError)
  })
})
