import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { openEpubFile } from '../../webview/src/engines/epub'
import { EngineError } from '../../webview/src/engines/errors'

const fixture = resolve(process.cwd(), 'tests/fixtures/minimal.epub')

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('EPUB loading', () => {
  it('loads a minimal EPUB, its metadata, TOC and sections', async () => {
    const bytes = readFileSync(fixture)
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(bytes)))
    const opened = await openEpubFile('https://example.test/book.epub')
    try {
      expect(opened.book.sections).toHaveLength(2)
      expect(opened.book.toc?.map((item) => item.label)).toEqual(['Chapter One', 'Chapter Two'])
      expect(opened.book.metadata?.title).toBe('Fixture Book')
    } finally {
      await opened.close()
    }
  })

  it('maps a missing resource to FILE_MISSING', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 404 })))
    await expect(openEpubFile('https://example.test/missing.epub')).rejects.toMatchObject({
      code: 'FILE_MISSING',
    })
  })

  it('surfaces invalid EPUB data as EPUB_INVALID', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response(new Uint8Array([1, 2, 3, 4, 5]))),
    )
    const result = openEpubFile('https://example.test/broken.epub')
    await expect(result).rejects.toBeInstanceOf(EngineError)
    await expect(result).rejects.toMatchObject({ code: 'EPUB_INVALID' })
  })
})
