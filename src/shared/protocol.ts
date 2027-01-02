import type { AppearanceSettings, FlowMode, NavigationSettings } from './configuration'
import type { BookDescriptor, BookmarkEntry, BookshelfEntry, BookLocation, TocItem } from './bookTypes'

export const PROTOCOL_VERSION = 1

export type Surface = 'sidebar'
export type UiLanguage = 'zh-CN' | 'en'
export type HostCommand =
  | 'find'
  | 'next'
  | 'prev'
  | 'toggle-flow'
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
      openId?: number
      book: BookDescriptor
      resourceUri: string
      initialLocation?: BookLocation
      encoding?: string
      chapterPattern?: string
      flow: FlowMode
      bookmarks?: BookmarkEntry[]
    }
  | { type: 'flush-book'; requestId: number }
  | { type: 'remove-result'; requestId: number; ok: boolean }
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
  | { type: 'books'; books: BookshelfEntry[] }
  | { type: 'recent'; entries: BookshelfEntry[] }
  | { type: 'command'; command: HostCommand }

export type WebviewToHost =
  | { type: 'ready' }
  | { type: 'book-flushed'; requestId: number }
  | { type: 'focus' }
  | { type: 'book-opened'; bookId: string; openId: number }
  | { type: 'save-progress'; bookId: string; location: BookLocation }
  | { type: 'set-appearance-overrides'; bookId: string; overrides: Partial<AppearanceSettings> }
  | { type: 'set-encoding'; bookId: string; encoding: string }
  | { type: 'set-flow'; bookId: string; flow: FlowMode }
  | { type: 'invoke-command'; command: 'openFile' | 'addFile' | 'addLibraryFolder' }
  | { type: 'open-external'; url: string }
  | { type: 'list-local-fonts' }
  | { type: 'set-global-appearance'; appearance: AppearanceSettings }
  | { type: 'boss-key' }
  | { type: 'set-bookmarks'; bookId: string; bookmarks: BookmarkEntry[] }
  | { type: 'list-books' }
  | { type: 'list-recent' }
  | { type: 'refresh-books' }
  | { type: 'open-book-request'; bookId: string; recent?: boolean }
  | { type: 'remove-books'; requestId: number; bookIds: string[] }
  | { type: 'remove-book'; bookId: string }
  | { type: 'relocate-book'; bookId: string }

export interface OpenBookData {
  book: BookDescriptor
  resourceUri: string
  initialLocation?: BookLocation
  encoding?: string
  chapterPattern?: string
  toc?: TocItem[]
}
