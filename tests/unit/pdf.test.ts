import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  makePdfLocation,
  normalizePdfLocation,
  parsePdfHref,
  pdfLocationFromFraction,
  pdfOutlineToToc,
} from '../../webview/src/engines/pdf'
import { EngineError } from '../../webview/src/engines/errors'

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('PDF helpers', () => {
  it('builds and normalizes page locations with fractions', () => {
    expect(makePdfLocation(1, 0, 10)).toEqual({ type: 'pdf', page: 1, offset: 0, fraction: 0 })
    expect(makePdfLocation(10, 1, 10)).toEqual({ type: 'pdf', page: 10, offset: 1, fraction: 1 })
    expect(makePdfLocation(99, 5, 10)).toEqual({ type: 'pdf', page: 10, offset: 1, fraction: 1 })
    expect(makePdfLocation(3, 0.5, 10).fraction).toBeCloseTo(0.25)
    expect(normalizePdfLocation({ type: 'text', block: 0, offset: 0, fraction: 0 }, 10)).toEqual({
      type: 'pdf',
      page: 1,
      offset: 0,
      fraction: 0,
    })
  })

  it('maps fractions back to page and intra-page offset', () => {
    expect(pdfLocationFromFraction(0, 10)).toEqual({ type: 'pdf', page: 1, offset: 0, fraction: 0 })
    expect(pdfLocationFromFraction(0.25, 10)).toEqual({ type: 'pdf', page: 3, offset: 0.5, fraction: 0.25 })
    expect(pdfLocationFromFraction(0.5, 10)).toEqual({ type: 'pdf', page: 6, offset: 0, fraction: 0.5 })
    expect(pdfLocationFromFraction(1, 10)).toEqual({ type: 'pdf', page: 10, offset: 1, fraction: 1 })
  })

  it('parses page anchors', () => {
    expect(parsePdfHref('#page-7')).toBe(7)
    expect(parsePdfHref('#page-0')).toBeUndefined()
    expect(parsePdfHref('https://example.com')).toBeUndefined()
  })

  it('converts outline trees and resolves destination hrefs', async () => {
    const toc = await pdfOutlineToToc(
      [
        { title: 'Chapter 1', dest: 'ch1' },
        {
          title: 'Part 2',
          dest: 'ch2',
          items: [{ title: 'Missing destination', dest: null }, { title: 'Section', dest: 'sec' }],
        },
        { title: 'No destination' },
      ],
      async (dest) => {
        if (dest === 'ch1') return '#page-1'
        if (dest === 'ch2') return '#page-5'
        if (dest === 'sec') return '#page-6'
        return undefined
      },
    )
    expect(toc).toEqual([
      { label: 'Chapter 1', href: '#page-1', children: undefined },
      {
        label: 'Part 2',
        href: '#page-5',
        children: [{ label: 'Section', href: '#page-6', children: undefined }],
      },
    ])
  })

  it('maps a missing PDF resource to FILE_MISSING before parsing', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 404 })))
    const { loadPdfDocument } = await import('../../webview/src/engines/pdf')
    const result = loadPdfDocument('https://example.test/missing.pdf')
    await expect(result).rejects.toBeInstanceOf(EngineError)
    await expect(result).rejects.toMatchObject({ code: 'FILE_MISSING' })
  })
})
