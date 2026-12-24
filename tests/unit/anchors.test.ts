import { describe, expect, it } from 'vitest'
import { anchorFromFraction, anchorFromRange, findTextRange, fractionFromAnchor, normalizeTextAnchor } from '../../webview/src/reader/anchors'
import type { FlowBlock } from '../../webview/src/engines/types'

const blocks: FlowBlock[] = [
  { index: 0, id: 'block-0', html: '<p>hello world</p>', text: 'hello world', kind: 'paragraph' },
  { index: 1, id: 'block-1', html: '<p>second block</p>', text: 'second block', kind: 'paragraph' },
  { index: 2, id: 'block-2', html: '<p></p>', text: '', kind: 'image' },
  { index: 3, id: 'block-3', html: '<p>last</p>', text: 'last', kind: 'paragraph' },
]

describe('anchors', () => {
  it('converts between fraction and anchor', () => {
    const middle = anchorFromFraction(0.5, blocks)
    expect(middle.type).toBe('text')
    if (middle.type === 'text') {
      expect(middle.block).toBe(2)
      expect(middle.offset).toBe(0)
    }
    const start = anchorFromFraction(0, blocks)
    if (start.type === 'text') {
      expect(start.block).toBe(0)
      expect(start.offset).toBe(0)
    }
    const end = anchorFromFraction(1, blocks)
    if (end.type === 'text') {
      expect(end.block).toBe(3)
      expect(end.offset).toBe(4)
    }
  })

  it('computes fraction from block and character offset', () => {
    const fraction = fractionFromAnchor({ type: 'text', block: 1, offset: 6, fraction: 0 }, blocks)
    expect(fraction).toBeCloseTo(1.5 / blocks.length)
  })

  it('clamps and normalizes text anchors', () => {
    const normalized = normalizeTextAnchor({ type: 'text', block: 99, offset: 999, fraction: 0 }, blocks)
    expect(normalized).toEqual({ type: 'text', block: 3, offset: 4, fraction: 1 })
    expect(normalizeTextAnchor({ type: 'epub', cfi: 'x', fraction: 0 }, blocks)).toBeUndefined()
    expect(normalizeTextAnchor({ type: 'text', block: -5, offset: -2, fraction: 0 }, blocks)).toEqual({
      type: 'text',
      block: 0,
      offset: 0,
      fraction: 0,
    })
  })

  it('uses the total block count for progressively loaded documents', () => {
    const partial = blocks.slice(0, 2)
    expect(fractionFromAnchor({ type: 'text', block: 1, offset: 0, fraction: 0 }, partial, 100)).toBeCloseTo(0.01)
    const target = anchorFromFraction(0.5, partial, 100)
    expect(target.type).toBe('text')
    if (target.type === 'text') {
      expect(target.block).toBe(50)
      expect(target.offset).toBe(0)
      expect(target.fraction).toBeCloseTo(0.5)
    }
    const normalized = normalizeTextAnchor({ type: 'text', block: 1, offset: 0, fraction: 0 }, partial, 100)
    expect(normalized?.fraction).toBeCloseTo(0.01)
    expect(normalizeTextAnchor({ type: 'text', block: 99, offset: 0, fraction: 0 }, partial, 100)).toBeUndefined()
  })

  it('locates text ranges and recovers anchors from ranges', () => {
    const element = document.createElement('div')
    element.innerHTML = '<p>hello <strong>world</strong></p>'
    document.body.appendChild(element)
    const range = findTextRange(element, 8, 'hello world'.length)
    expect(range.startContainer.textContent).toBe('world')
    expect(range.startOffset).toBe(2)

    const back = anchorFromRange(range, element, 0, 'hello world'.length)
    expect(back.type).toBe('text')
    if (back.type === 'text') {
      expect(back.block).toBe(0)
      expect(back.offset).toBeGreaterThanOrEqual(7)
      expect(back.offset).toBeLessThanOrEqual(9)
    }
    element.remove()
  })

  it('handles empty blocks', () => {
    const element = document.createElement('div')
    element.innerHTML = '<img src="x.png">'
    const range = findTextRange(element, 0, 0)
    expect(range.collapsed).toBe(true)
  })
})
