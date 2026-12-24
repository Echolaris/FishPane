import * as os from 'node:os'
import * as path from 'node:path'
import * as vscode from 'vscode'
import type { BookLocation, BookProgress } from '../../shared/bookTypes'
import { normalizeAppearance, normalizeAppearanceOverrides, normalizeNavigation, type AppearanceSettings, type FlowMode, type NavigationSettings } from '../../shared/configuration'
import type { UiLanguage } from '../../shared/protocol'
import { locationEquals, normalizeProgress, progressFraction } from '../../shared/progress'

const KEY_OVERRIDES = 'fishpane.appearanceOverrides'
const KEY_ENCODINGS = 'fishpane.textEncodings'
const KEY_FLOWS = 'fishpane.flows'

type OverrideMap = Record<string, Partial<AppearanceSettings>>
type EncodingMap = Record<string, string>
type FlowMap = Record<string, FlowMode>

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
