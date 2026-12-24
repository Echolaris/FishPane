import { describe, expect, it } from 'vitest'
import { decodeText, encodingLabel } from '../../webview/src/engines/decode'
import { EngineError } from '../../webview/src/engines/errors'

function bytesToBuffer(bytes: number[]): ArrayBuffer {
  return new Uint8Array(bytes).buffer
}

describe('decodeText', () => {
  it('decodes UTF-8 with and without BOM', () => {
    const utf8 = new TextEncoder().encode('你好，FishPane').buffer
    expect(decodeText(utf8)).toEqual({ text: '你好，FishPane', encoding: 'utf-8' })
    const withBom = new Uint8Array([0xef, 0xbb, 0xbf, ...new Uint8Array(utf8)])
    expect(decodeText(withBom.buffer)).toEqual({ text: '你好，FishPane', encoding: 'utf-8' })
  })

  it('decodes GB18030 automatically', () => {
    const gb = bytesToBuffer([0xd6, 0xd0, 0xce, 0xc4, 0xb2, 0xe2, 0xca, 0xd4])
    const decoded = decodeText(gb)
    expect(decoded.encoding).toBe('gb18030')
    expect(decoded.text).toBe('中文测试')
  })

  it('supports UTF-16 LE BOM', () => {
    const buffer = bytesToBuffer([0xff, 0xfe, 0x2d, 0x4e, 0x87, 0x65])
    expect(decodeText(buffer)).toEqual({ text: '中文', encoding: 'utf-16le' })
  })

  it('honors a manual encoding override', () => {
    const gb = bytesToBuffer([0xd6, 0xd0, 0xce, 0xc4])
    expect(decodeText(gb, 'gbk')).toEqual({ text: '中文', encoding: 'gb18030' })
    expect(decodeText(gb, 'auto')).toEqual({ text: '中文', encoding: 'gb18030' })
  })

  it('throws TXT_DECODE when the manual encoding is invalid for the bytes', () => {
    const invalidUtf8 = bytesToBuffer([0xff, 0xff, 0xff])
    expect(() => decodeText(invalidUtf8, 'utf-8')).toThrowError(EngineError)
    try {
      decodeText(invalidUtf8, 'utf-8')
    } catch (error) {
      expect((error as EngineError).code).toBe('TXT_DECODE')
    }
  })

  it('returns empty text for empty input', () => {
    expect(decodeText(new ArrayBuffer(0))).toEqual({ text: '', encoding: 'utf-8' })
  })

  it('labels encodings', () => {
    expect(encodingLabel(undefined)).toBe('Auto')
    expect(encodingLabel('gb18030')).toBe('GB18030')
    expect(encodingLabel('utf-16be')).toBe('UTF-16 BE')
  })
})
