import type { AppearanceSettings, FlowMode, NavigationSettings } from './configuration'
import type { BookDescriptor, BookLocation, TocItem } from './bookTypes'

export const PROTOCOL_VERSION = 1

export type Surface = 'sidebar'
export type UiLanguage = 'zh-CN' | 'en'
export type HostCommand =
  | 'next'
  | 'prev'
  | 'toggle-flow'
  | 'toggle-dive'
  | 'go-back'
  | 'go-forward'
  | 'show-shortcuts'

export type HostToWebview =
  | {
      type: 'init'
      version: number
      surface: Surface
      language: UiLanguage
      appearance: AppearanceSettings
      overrides: Partial<AppearanceSettings>
      navigation: NavigationSettings
    }
  | {
      type: 'open-book'
      book: BookDescriptor
      resourceUri: string
      initialLocation?: BookLocation
      encoding?: string
      chapterPattern?: string
      flow: FlowMode
      flowStored?: boolean
    }
  | { type: 'close-book' }
  | {
      type: 'appearance-updated'
      bookId: string | null
      globalAppearance: AppearanceSettings
      overrides: Partial<AppearanceSettings>
    }
  | { type: 'navigation-updated'; navigation: NavigationSettings }
  | { type: 'locale-updated'; language: UiLanguage }
  | { type: 'local-fonts'; fonts: string[] }
  | { type: 'command'; command: HostCommand }

export type WebviewToHost =
  | { type: 'ready' }
  | { type: 'focus' }
  | { type: 'save-progress'; bookId: string; location: BookLocation }
  | { type: 'set-appearance-overrides'; bookId: string; overrides: Partial<AppearanceSettings> }
  | { type: 'set-encoding'; bookId: string; encoding: string }
  | { type: 'set-flow'; bookId: string; flow: FlowMode }
  | { type: 'invoke-command'; command: 'openFile' | 'addFile' | 'addLibraryFolder' }
  | { type: 'open-external'; url: string }
  | { type: 'list-local-fonts' }

export interface OpenBookData {
  book: BookDescriptor
  resourceUri: string
  initialLocation?: BookLocation
  encoding?: string
  chapterPattern?: string
  toc?: TocItem[]
}
