import type * as vscode from 'vscode'
import type { BookLocation, BookProgress } from '../../shared/bookTypes'
import { locationEquals, normalizeProgress } from '../../shared/progress'

const KEY_PROGRESS = 'fishpane.progress'

export class ProgressStore {
  private progressMap: Record<string, BookProgress>

  constructor(private readonly context: vscode.ExtensionContext) {
    const stored = context.globalState.get<Record<string, BookProgress>>(KEY_PROGRESS, {})
    this.progressMap = stored && typeof stored === 'object' ? { ...stored } : {}
  }

  get(bookId: string): BookProgress | undefined {
    const record = this.progressMap[bookId]
    if (!record || typeof record !== 'object') return undefined
    const location = normalizeProgress(record.location)
    if (!location) return undefined
    return { location, updatedAt: typeof record.updatedAt === 'number' ? record.updatedAt : 0 }
  }

  getLocation(bookId: string): BookLocation | undefined {
    return this.get(bookId)?.location
  }

  async set(bookId: string, location: BookLocation): Promise<boolean> {
    const normalized = normalizeProgress(location)
    if (!normalized) return false
    const previous = this.progressMap[bookId]
    if (previous && locationEquals(previous.location, normalized)) return false
    this.progressMap = {
      ...this.progressMap,
      [bookId]: { location: normalized, updatedAt: Date.now() },
    }
    await this.context.globalState.update(KEY_PROGRESS, this.progressMap)
    return true
  }

  async move(fromBookId: string, toBookId: string): Promise<void> {
    if (fromBookId === toBookId) return
    const source = this.progressMap[fromBookId]
    if (!source) return
    const next = { ...this.progressMap }
    delete next[fromBookId]
    if (!next[toBookId]) next[toBookId] = source
    this.progressMap = next
    await this.context.globalState.update(KEY_PROGRESS, this.progressMap)
  }

  async remove(input: string | string[]): Promise<void> {
    const next = { ...this.progressMap }
    for (const id of typeof input === 'string' ? [input] : input) delete next[id]
    this.progressMap = next
    await this.context.globalState.update(KEY_PROGRESS, this.progressMap)
  }
}
