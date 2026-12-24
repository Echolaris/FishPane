import { decodeText } from './decode'
import { EngineError } from './errors'
import { renderMarkdownDocument } from './markdown'
import { buildTextDocument } from './text'
import type { FlowDocument, FlowLoadInput } from './types'

export async function loadFlowDocument(input: FlowLoadInput): Promise<FlowDocument> {
  let buffer: ArrayBuffer
  try {
    const response = await fetch(input.resourceUri)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    buffer = await response.arrayBuffer()
  } catch (error) {
    throw new EngineError('FILE_UNREADABLE', error)
  }

  const decoded = decodeText(buffer, input.encoding)
  const document =
    input.format === 'md'
      ? renderMarkdownDocument(decoded.text, input.resourceUri, input.title)
      : buildTextDocument(decoded.text, { chapterPattern: input.chapterPattern, title: input.title })
  document.encoding = decoded.encoding
  return document
}
