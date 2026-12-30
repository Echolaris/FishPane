import type { BookLocation } from '../../../src/shared/bookTypes'
import type { FlowBlock } from '../engines/types'

export function clampFraction(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(1, Math.max(0, value))
}

export function fractionFromAnchor(
  anchor: BookLocation,
  blocks: FlowBlock[],
  totalBlocks: number = blocks.length,
): number {
  const total = Math.max(blocks.length, totalBlocks)
  if (anchor.type !== 'text' || total === 0) return 0
  const index = Math.min(total - 1, Math.max(0, Math.floor(anchor.block)))
  const block = blocks[index]
  const length = block?.text.length ?? 0
  const ratio = length > 0 ? clampFraction(anchor.offset / length) : 0
  return clampFraction((index + ratio) / total)
}

export function anchorFromFraction(
  fraction: number,
  blocks: FlowBlock[],
  totalBlocks: number = blocks.length,
): BookLocation {
  const total = Math.max(blocks.length, totalBlocks)
  if (total === 0) return { type: 'text', block: 0, offset: 0, fraction: 0 }
  const clamped = clampFraction(fraction)
  const position = clamped * total
  const blockIndex = Math.min(total - 1, Math.max(0, Math.floor(position)))
  const block = blocks[blockIndex]
  const within = clampFraction(position - blockIndex)
  const offset = block ? Math.round(within * block.text.length) : 0
  const anchor: BookLocation = { type: 'text', block: blockIndex, offset, fraction: clamped }
  return { ...anchor, fraction: fractionFromAnchor(anchor, blocks, total) }
}

export function normalizeTextAnchor(
  anchor: BookLocation,
  blocks: FlowBlock[],
  totalBlocks: number = blocks.length,
): Extract<BookLocation, { type: 'text' }> | undefined {
  const total = Math.max(blocks.length, totalBlocks)
  if (anchor.type !== 'text' || total === 0) return undefined
  const blockIndex = Math.min(total - 1, Math.max(0, Math.floor(anchor.block)))
  const block = blocks[blockIndex]
  if (!block) return undefined
  const offset = Math.min(block.text.length, Math.max(0, Math.round(anchor.offset)))
  const normalized: BookLocation = { type: 'text', block: blockIndex, offset, fraction: 0 }
  return { ...normalized, fraction: fractionFromAnchor(normalized, blocks, total) }
}

export function findTextRange(blockElement: Element, offset: number, normalizedLength: number): Range {
  const range = document.createRange()
  const total = blockElement.textContent?.length ?? 0
  if (total === 0) {
    range.setStart(blockElement, 0)
    range.collapse(true)
    return range
  }
  const ratio = normalizedLength > 0 ? clampFraction(offset / normalizedLength) : 0
  const target = Math.min(total, Math.max(0, Math.round(ratio * total)))
  const walker = document.createTreeWalker(blockElement, NodeFilter.SHOW_TEXT)
  let consumed = 0
  let node = walker.nextNode()
  while (node) {
    const length = node.textContent?.length ?? 0
    if (consumed + length >= target) {
      range.setStart(node, Math.max(0, target - consumed))
      range.collapse(true)
      return range
    }
    consumed += length
    node = walker.nextNode()
  }
  range.selectNodeContents(blockElement)
  range.collapse(false)
  return range
}

export function anchorFromRange(
  range: Range,
  blockElement: Element,
  blockIndex: number,
  normalizedLength: number,
): BookLocation {
  const startRange = document.createRange()
  startRange.selectNodeContents(blockElement)
  startRange.setEnd(range.startContainer, range.startOffset)
  const actualTotal = (blockElement.textContent ?? '').length
  const actualOffset = startRange.toString().length
  const ratio = actualTotal > 0 ? clampFraction(actualOffset / actualTotal) : 0
  const offset = Math.round(ratio * normalizedLength)
  const anchor: BookLocation = { type: 'text', block: blockIndex, offset, fraction: 0 }
  return anchor
}

export function blockElementForRange(range: Range, flow: Element): Element | undefined {
  const container = range.startContainer
  const element =
    container.nodeType === Node.ELEMENT_NODE
      ? (container as Element)
      : container.parentElement
  const block = element?.closest('[data-block-index]')
  if (block && flow.contains(block)) return block
  return undefined
}
