import { EngineError } from './errors'

export const ENCODING_OPTIONS: { value: string; label: string }[] = [
  { value: 'auto', label: 'Auto' },
  { value: 'utf-8', label: 'UTF-8' },
  { value: 'gb18030', label: 'GB18030' },
  { value: 'utf-16le', label: 'UTF-16 LE' },
  { value: 'utf-16be', label: 'UTF-16 BE' },
  { value: 'big5', label: 'Big5' },
  { value: 'shift_jis', label: 'Shift_JIS' },
]

export interface DecodedText {
  text: string
  encoding: string
}

function canonicalEncoding(encoding: string): string {
  const lower = encoding.trim().toLowerCase()
  if (lower === 'utf8' || lower === 'utf-8') return 'utf-8'
  if (lower === 'gbk' || lower === 'gb2312' || lower === 'gb18030') return 'gb18030'
  if (lower === 'utf16le' || lower === 'utf-16le') return 'utf-16le'
  if (lower === 'utf16be' || lower === 'utf-16be') return 'utf-16be'
  if (lower === 'big5') return 'big5'
  if (lower === 'shift_jis' || lower === 'sjis') return 'shift_jis'
  return lower
}

function tryDecode(bytes: Uint8Array, encoding: string, fatal: boolean): string | undefined {
  try {
    return new TextDecoder(encoding, { fatal }).decode(bytes)
  } catch {
    return undefined
  }
}

export function decodeText(buffer: ArrayBuffer, encoding?: string): DecodedText {
  const bytes = new Uint8Array(buffer)
  if (bytes.length === 0) return { text: '', encoding: 'utf-8' }

  const requested = encoding && encoding !== 'auto' ? canonicalEncoding(encoding) : undefined
  if (requested) {
    const text = tryDecode(bytes, requested, true)
    if (text !== undefined) return { text, encoding: requested }
    throw new EngineError('TXT_DECODE')
  }

  if (bytes.length >= 3 && bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
    return { text: new TextDecoder('utf-8').decode(bytes.subarray(3)), encoding: 'utf-8' }
  }
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    return { text: new TextDecoder('utf-16le').decode(bytes.subarray(2)), encoding: 'utf-16le' }
  }
  if (bytes.length >= 2 && bytes[0] === 0xfe && bytes[1] === 0xff) {
    return { text: new TextDecoder('utf-16be').decode(bytes.subarray(2)), encoding: 'utf-16be' }
  }

  const utf8 = tryDecode(bytes, 'utf-8', true)
  if (utf8 !== undefined) return { text: utf8, encoding: 'utf-8' }

  const gb18030 = tryDecode(bytes, 'gb18030', true)
  if (gb18030 !== undefined) return { text: gb18030, encoding: 'gb18030' }

  const fallback = tryDecode(bytes, 'utf-8', false)
  if (fallback !== undefined) return { text: fallback, encoding: 'utf-8' }
  throw new EngineError('TXT_DECODE')
}

export function encodingLabel(encoding: string | undefined): string {
  if (!encoding) return 'Auto'
  const found = ENCODING_OPTIONS.find((option) => option.value === encoding)
  return found?.label ?? encoding.toUpperCase()
}
