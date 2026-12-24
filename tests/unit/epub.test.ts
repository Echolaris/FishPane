import { describe, expect, it } from 'vitest'
import { DEFAULT_APPEARANCE } from '../../src/shared/configuration'
import {
  buildEpubStyles,
  hasUnsupportedEncryption,
  installEpubSanitizer,
  resolveEpubFontFamily,
  sanitizeEpubContent,
  toToc,
} from '../../webview/src/engines/epub'

const COLORS = {
  background: '#ffffff',
  foreground: '#111111',
  surface: '#f4f4f4',
  border: '#cccccc',
  muted: '#666666',
  accent: '#0066cc',
  link: '#0044aa',
}

describe('EPUB helpers', () => {
  it('allows standard EPUB font obfuscation and flags unknown encryption', () => {
    expect(hasUnsupportedEncryption('')).toBe(false)
    expect(hasUnsupportedEncryption(`
      <encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
        <EncryptedData>
          <EncryptionMethod Algorithm="http://www.idpf.org/2008/embedding" />
          <EncryptionMethod Algorithm="http://ns.adobe.com/pdf/enc#RC" />
        </EncryptedData>
      </encryption>
    `)).toBe(false)
    expect(hasUnsupportedEncryption(`
      <encryption xmlns="urn:oasis:names:tc:opendocument:xmlns:container">
        <EncryptedData>
          <EncryptionMethod Algorithm="http://www.w3.org/2001/04/xmlenc#aes128-cbc" />
        </EncryptedData>
      </encryption>
    `)).toBe(true)
  })

  it('converts nested EPUB TOC entries into TocItem trees', () => {
    const toc = toToc([
      { label: ' Chapter 1 ', href: 'chapter1.xhtml' },
      {
        href: 'part2.xhtml',
        subitems: [
          { label: 'Section 2.1', href: 'chapter2.xhtml#s1' },
          { label: '', href: '' },
        ],
      },
    ])
    expect(toc).toEqual([
      { label: 'Chapter 1', href: 'chapter1.xhtml', children: undefined },
      {
        label: 'part2.xhtml',
        href: 'part2.xhtml',
        children: [{ label: 'Section 2.1', href: 'chapter2.xhtml#s1', children: undefined }],
      },
    ])
  })

  it('removes scripts, event handlers and dangerous URLs and injects a CSP', () => {
    const dirty = `<?xml version="1.0" encoding="UTF-8"?>
      <html xmlns="http://www.w3.org/1999/xhtml">
        <head><title>Test</title><script>alert(1)</script></head>
        <body onload="alert(2)">
          <p onclick="alert(3)"><a href="javascript:alert(4)">bad</a><img src="cover.png" alt="cover"/></p>
          <iframe src="https://example.com"></iframe>
          <meta http-equiv="refresh" content="0;url=https://example.com"/><base href="https://example.com/"/>
        </body>
      </html>`
    const clean = sanitizeEpubContent(dirty, 'application/xhtml+xml')
    expect(clean).toContain('Content-Security-Policy')
    expect(clean).toContain("script-src 'none'")
    expect(clean).toContain('cover.png')
    expect(clean).not.toContain('<script')
    expect(clean).not.toContain('<iframe')
    expect(clean).not.toContain('http-equiv="refresh"')
    expect(clean).not.toContain('<base')
    expect(clean).not.toContain('onload')
    expect(clean).not.toContain('onclick')
    expect(clean).not.toContain('javascript:')
  })

  it('leaves CSS resources untouched', () => {
    const css = 'body { color: red; }'
    expect(sanitizeEpubContent(css, 'text/css')).toBe(css)
  })

  it('strips active content from SVG resources', () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)">
      <script>alert(2)</script>
      <a href="javascript:alert(3)"><text>bad</text></a>
      <rect width="10" height="10"/>
    </svg>`
    const clean = sanitizeEpubContent(svg, 'image/svg+xml')
    expect(clean).toContain('<rect')
    expect(clean).not.toContain('<script')
    expect(clean).not.toContain('onload')
    expect(clean).not.toContain('javascript:')
  })

  it('transforms XHTML data through the book transform target', async () => {
    const target = new EventTarget()
    installEpubSanitizer({ transformTarget: target } as Parameters<typeof installEpubSanitizer>[0])
    const detail: { type: string; data: unknown } = {
      type: 'application/xhtml+xml',
      data: '<html xmlns="http://www.w3.org/1999/xhtml"><body><script>bad()</script><p>Hi</p></body></html>',
    }
    target.dispatchEvent(new CustomEvent('data', { detail }))
    const result = await (detail.data as Promise<string>)
    expect(result).toContain('Content-Security-Policy')
    expect(result).not.toContain('<script')
    expect(result).toContain('Hi')
  })

  it('builds injected styles from appearance settings', () => {
    const styles = buildEpubStyles(
      { ...DEFAULT_APPEARANCE, fontSize: 22, lineHeight: 1.9, letterSpacing: 0.02, textAlign: 'justify' },
      COLORS,
      '"Test Font", serif',
    )
    expect(styles).toContain('font-size: 22px !important')
    expect(styles).toContain('line-height: 1.9 !important')
    expect(styles).toContain('letter-spacing: 0.02em !important')
    expect(styles).toContain('text-align: justify !important')
    expect(styles).toContain('font-family: "Test Font", serif !important')
    expect(styles).toContain('#ffffff !important')
    expect(styles).not.toContain('footnote')
  })

  it('replaces VS Code font variables for the frame document', () => {
    const resolved = resolveEpubFontFamily(
      'var(--vscode-font-family), "PingFang SC", sans-serif',
    )
    expect(resolved).not.toContain('var(--vscode-font-family)')
    expect(resolved).toContain('sans-serif')
  })
})
