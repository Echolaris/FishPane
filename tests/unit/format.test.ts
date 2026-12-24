import { describe, expect, it } from 'vitest'
import { formatFromPath, isSupportedBookPath, viewTypeForFormat } from '../../src/shared/format'

describe('format helpers', () => {
  it('maps supported extensions case-insensitively', () => {
    expect(formatFromPath('/books/a.EPUB')).toBe('epub')
    expect(formatFromPath('/books/a.pdf')).toBe('pdf')
    expect(formatFromPath('/books/a.txt')).toBe('txt')
    expect(formatFromPath('/books/a.markdown')).toBe('md')
    expect(formatFromPath('/books/a.docx')).toBeUndefined()
    expect(formatFromPath('/books/noext')).toBeUndefined()
  })

  it('reports supported paths and editor view types', () => {
    expect(isSupportedBookPath('x.md')).toBe(true)
    expect(isSupportedBookPath('x.png')).toBe(false)
    expect(viewTypeForFormat('epub')).toBe('fishpane.epub')
    expect(viewTypeForFormat('pdf')).toBe('fishpane.pdf')
    expect(viewTypeForFormat('txt')).toBe('fishpane.text')
    expect(viewTypeForFormat('md')).toBe('fishpane.text')
  })
})
