import { describe, expect, it } from 'vitest'
import { EngineError } from '../../webview/src/engines/errors'
import { buildTextDocument, compileChapterMatcher, parseTextDocument, parseTextLinesChunk } from '../../webview/src/engines/text'

describe('TXT parsing', () => {
  it('splits Chinese chapters and keeps preface and tail content', () => {
    const text = [
      '这是一段前言。',
      '第一章 初见',
      '第一章正文。',
      '第二行正文。',
      '第2章 再见',
      '结尾内容。',
      '后记',
      '写在后记里。',
    ].join('\n')
    const { blocks, toc } = parseTextDocument(text)
    expect(toc.map((item) => item.label)).toEqual(['第一章 初见', '第2章 再见', '后记'])
    expect(blocks.map((block) => block.kind)).toEqual(['paragraph', 'heading', 'paragraph', 'paragraph', 'heading', 'paragraph', 'heading', 'paragraph'])
    expect(blocks[0]?.chapterTitle).toBeUndefined()
    expect(blocks[2]?.chapterTitle).toBe('第一章 初见')
    expect(blocks[5]?.chapterTitle).toBe('第2章 再见')
    expect(blocks[7]?.chapterTitle).toBe('后记')
    expect(toc[0]?.href).toBe('#block-1')
  })

  it('recognizes English chapter headings but not ordinary sentences', () => {
    const text = ['Part of me wanted to stay.', 'Chapter 1: The Beginning', 'It was a dark night.', 'Chapter 2 - Morning', 'Done.'].join('\n')
    const { toc } = parseTextDocument(text)
    expect(toc.map((item) => item.label)).toEqual(['Chapter 1: The Beginning', 'Chapter 2 - Morning'])
  })

  it('uses a custom chapter regex', () => {
    const text = ['[1] Start', 'some text', '[2] Next', 'more text'].join('\n')
    const { toc } = parseTextDocument(text, { chapterPattern: String.raw`^\[\d+\].*$` })
    expect(toc.map((item) => item.label)).toEqual(['[1] Start', '[2] Next'])
  })

  it('falls back to the default regex when a custom one is invalid', () => {
    const { toc } = parseTextDocument('第一章\n正文', { chapterPattern: '[' })
    expect(toc).toHaveLength(1)
  })

  it('normalizes CRLF and escapes HTML', () => {
    const { blocks } = parseTextDocument('<script>alert(1)</script>\r\n第二行')
    expect(blocks[0]?.html).toBe('<p>&lt;script&gt;alert(1)&lt;/script&gt;</p>')
    expect(blocks[1]?.text).toBe('第二行')
  })

  it('parses the same content in chunks as in one pass', () => {
    const text = ['前言', '第一章 开始', '正文一', '', '正文二', '第二章 继续', '正文三'].join('\n')
    const full = parseTextDocument(text)
    const lines = text.split('\n')
    const matcher = compileChapterMatcher()
    const first = parseTextLinesChunk(lines, { chapterMatcher: matcher, startLine: 0, endLine: 3, startIndex: 0 })
    const second = parseTextLinesChunk(lines, {
      chapterMatcher: matcher,
      startLine: 3,
      endLine: lines.length,
      startIndex: first.nextIndex,
      currentChapter: first.currentChapter,
    })
    expect([...first.blocks, ...second.blocks]).toEqual(full.blocks)
    expect([...first.toc, ...second.toc]).toEqual(full.toc)
  })

  it('throws BOOK_EMPTY for blank input', () => {
    expect(() => buildTextDocument(' \n \n')).toThrowError(EngineError)
  })
})
