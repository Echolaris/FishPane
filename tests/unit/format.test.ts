import { describe, expect, it } from 'vitest'
import { formatFromPath, isSupportedBookPath } from '../../src/shared/format'

describe('format helpers', () => {
  it('maps supported extensions case-insensitively', () => {
    expect(formatFromPath('/books/a.EPUB')).toBe('epub')
    expect(formatFromPath('/books/a.pdf')).toBeUndefined()
    expect(formatFromPath('/books/a.txt')).toBe('txt')
    expect(formatFromPath('/books/a.markdown')).toBe('md')
    expect(formatFromPath('/books/a.docx')).toBeUndefined()
    expect(formatFromPath('/books/noext')).toBeUndefined()
  })

  it('reports supported paths', () => {
    expect(isSupportedBookPath('x.md')).toBe(true)
    expect(isSupportedBookPath('x.png')).toBe(false)
    expect(isSupportedBookPath('x.pdf')).toBe(false)
  })
})
