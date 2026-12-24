import * as os from 'node:os'
import * as path from 'node:path'
import * as vscode from 'vscode'
import type { BookLocation, BookmarkEntry, BookProgress } from '../../shared/bookTypes'
import { normalizeAppearance, normalizeAppearanceOverrides, normalizeNavigation, type AppearanceSettings, type FlowMode, type NavigationSettings } from '../../shared/configuration'
import type { UiLanguage } from '../../shared/protocol'
import { locationEquals, normalizeProgress, progressFraction } from '../../shared/progress'

const KEY_OVERRIDES = 'fishpane.appearanceOverrides'
const KEY_ENCODINGS = 'fishpane.textEncodings'
const KEY_FLOWS = 'fishpane.flows'
const KEY_BOOKMARKS = 'fishpane.bookmarks'

type OverrideMap = Record<string, Partial<AppearanceSettings>>
type EncodingMap = Record<string, string>
type FlowMap = Record<string, FlowMode>
type BookmarkMap = Record<string, BookmarkEntry[]>

export class SettingsStore {
  constructor(private readonly context: vscode.ExtensionContext) {}

  private get configuration(): vscode.WorkspaceConfiguration {
    return vscode.workspace.getConfiguration('fishpane')
  }

  getGlobalAppearance(): AppearanceSettings {
    return normalizeAppearance(this.configuration.get('appearance'))
  }

  async setGlobalAppearance(appearance: unknown): Promise<AppearanceSettings> {
    const normalized = normalizeAppearance(appearance)
    await this.configuration.update('appearance', normalized, vscode.ConfigurationTarget.Global)
    return normalized
  }

  getNavigation(): NavigationSettings {
    return normalizeNavigation(this.configuration.get('navigation'))
  }

  getChapterPattern(): string {
    const value = this.configuration.get('txtChapterPattern', '')
    return typeof value === 'string' ? value : ''
  }

  getLibraryFolders(): string[] {
    const raw = this.configuration.get<unknown>('libraryFolders', [])
    if (!Array.isArray(raw)) return []
    return raw
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .map((item) => {
        const expanded = item.startsWith('~') ? path.join(os.homedir(), item.slice(1)) : item
        return path.resolve(expanded)
      })
  }

  getLanguage(): UiLanguage {
    const configured = this.configuration.get<unknown>('language', 'auto')
    if (configured === 'zh-CN' || configured === 'en') return configured
    return vscode.env.language.toLowerCase().startsWith('zh') ? 'zh-CN' : 'en'
  }

  private overrideMap(): OverrideMap {
    const stored = this.context.globalState.get<OverrideMap>(KEY_OVERRIDES, {})
    return stored && typeof stored === 'object' ? stored : {}
  }

  getOverrides(bookId: string): Partial<AppearanceSettings> {
    return normalizeAppearanceOverrides(this.overrideMap()[bookId])
  }

  getEffectiveAppearance(bookId: string | null): AppearanceSettings {
    const global = this.getGlobalAppearance()
    if (!bookId) return global
    return { ...global, ...this.getOverrides(bookId) }
  }

  async setOverrides(bookId: string, overrides: unknown): Promise<Partial<AppearanceSettings>> {
    const normalized = normalizeAppearanceOverrides(overrides)
    const map = { ...this.overrideMap() }
    if (Object.keys(normalized).length === 0) {
      delete map[bookId]
    } else {
      map[bookId] = normalized
    }
    await this.context.globalState.update(KEY_OVERRIDES, map)
    return normalized
  }

  getEncoding(bookId: string): string | undefined {
    const map = this.context.globalState.get<EncodingMap>(KEY_ENCODINGS, {})
    const value = map?.[bookId]
    return typeof value === 'string' ? value : undefined
  }

  async setEncoding(bookId: string, encoding: string): Promise<void> {
    const map = { ...this.context.globalState.get<EncodingMap>(KEY_ENCODINGS, {}) }
    map[bookId] = encoding
    await this.context.globalState.update(KEY_ENCODINGS, map)
  }

  async moveBook(fromBookId: string, toBookId: string): Promise<void> {
    if (fromBookId === toBookId) return
    const overrides = { ...this.overrideMap() }
    if (overrides[fromBookId] && !overrides[toBookId]) overrides[toBookId] = overrides[fromBookId]
    delete overrides[fromBookId]
    await this.context.globalState.update(KEY_OVERRIDES, overrides)

    const encodings = { ...this.context.globalState.get<EncodingMap>(KEY_ENCODINGS, {}) }
    if (encodings[fromBookId] && !encodings[toBookId]) encodings[toBookId] = encodings[fromBookId]
    delete encodings[fromBookId]
    await this.context.globalState.update(KEY_ENCODINGS, encodings)

    const flows = { ...this.context.globalState.get<FlowMap>(KEY_FLOWS, {}) }
    if (flows[fromBookId] && !flows[toBookId]) flows[toBookId] = flows[fromBookId]
    delete flows[fromBookId]
    await this.context.globalState.update(KEY_FLOWS, flows)

    const bookmarks = { ...this.context.globalState.get<BookmarkMap>(KEY_BOOKMARKS, {}) }
    if (bookmarks[fromBookId] && !bookmarks[toBookId]) bookmarks[toBookId] = bookmarks[fromBookId]
    delete bookmarks[fromBookId]
    await this.context.globalState.update(KEY_BOOKMARKS, bookmarks)
  }

  async removeBook(bookId: string): Promise<void> {
    const overrides = { ...this.overrideMap() }
    if (bookId in overrides) {
      delete overrides[bookId]
      await this.context.globalState.update(KEY_OVERRIDES, overrides)
    }

    const encodings = { ...this.context.globalState.get<EncodingMap>(KEY_ENCODINGS, {}) }
    if (bookId in encodings) {
      delete encodings[bookId]
      await this.context.globalState.update(KEY_ENCODINGS, encodings)
    }

    const flows = { ...this.context.globalState.get<FlowMap>(KEY_FLOWS, {}) }
    if (bookId in flows) {
      delete flows[bookId]
      await this.context.globalState.update(KEY_FLOWS, flows)
    }

    const bookmarks = { ...this.context.globalState.get<BookmarkMap>(KEY_BOOKMARKS, {}) }
    if (bookId in bookmarks) {
      delete bookmarks[bookId]
      await this.context.globalState.update(KEY_BOOKMARKS, bookmarks)
    }
  }

  getBookmarks(bookId: string): BookmarkEntry[] {
    const map = this.context.globalState.get<BookmarkMap>(KEY_BOOKMARKS, {})
    const list = map?.[bookId]
    if (!Array.isArray(list)) return []
    const result: BookmarkEntry[] = []
    for (const item of list) {
      if (!item || typeof item !== 'object') continue
      const location = normalizeProgress(item.location)
      if (!location) continue
      result.push({
        id: typeof item.id === 'string' ? item.id.slice(0, 80) : `${Date.now()}`,
        label: typeof item.label === 'string' ? item.label.slice(0, 200) : '',
        createdAt: typeof item.createdAt === 'number' ? item.createdAt : 0,
        location,
      })
    }
    return result.slice(0, 200)
  }

  async setBookmarks(bookId: string, bookmarks: unknown): Promise<BookmarkEntry[]> {
    const map = { ...this.context.globalState.get<BookmarkMap>(KEY_BOOKMARKS, {}) }
    const normalized: BookmarkEntry[] = []
    if (Array.isArray(bookmarks)) {
      for (const item of bookmarks.slice(0, 200)) {
        if (!item || typeof item !== 'object') continue
        const source = item as Record<string, unknown>
        const location = normalizeProgress(source.location)
        if (!location) continue
        normalized.push({
          id: typeof source.id === 'string' ? source.id.slice(0, 80) : `${Date.now()}-${normalized.length}`,
          label: typeof source.label === 'string' ? source.label.slice(0, 200) : '',
          createdAt: typeof source.createdAt === 'number' ? source.createdAt : 0,
          location,
        })
      }
    }
    if (normalized.length > 0) map[bookId] = normalized
    else delete map[bookId]
    await this.context.globalState.update(KEY_BOOKMARKS, map)
    return normalized
  }

  getFlow(bookId: string): FlowMode {
    const map = this.context.globalState.get<FlowMap>(KEY_FLOWS, {})
    return map?.[bookId] === 'scrolled' ? 'scrolled' : 'paginated'
  }

  hasFlow(bookId: string): boolean {
    const map = this.context.globalState.get<FlowMap>(KEY_FLOWS, {})
    return map?.[bookId] !== undefined
  }

  async setFlow(bookId: string, flow: FlowMode): Promise<void> {
    const map = { ...this.context.globalState.get<FlowMap>(KEY_FLOWS, {}) }
    map[bookId] = flow === 'scrolled' ? 'scrolled' : 'paginated'
    await this.context.globalState.update(KEY_FLOWS, map)
  }
}

export { locationEquals, normalizeProgress, progressFraction }
