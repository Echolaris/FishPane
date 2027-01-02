<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowReactive, shallowRef, watch } from 'vue'
import type { BookDescriptor, BookmarkEntry, BookshelfEntry, BookLocation, TocItem } from '../../src/shared/bookTypes'
import { flattenToc } from '../../src/shared/bookTypes'
import type { AppearanceSettings, FlowMode, NavigationSettings } from '../../src/shared/configuration'
import {
  DEFAULT_APPEARANCE,
  DEFAULT_NAVIGATION,
  fontFamilyValue,
  mergeAppearance,
  resolveTheme,
} from '../../src/shared/configuration'
import type { FishPaneErrorCode } from '../../src/shared/errors'
import type { HostCommand, HostToWebview, UiLanguage } from '../../src/shared/protocol'
import AboutDialog from './components/AboutDialog.vue'
import AppearancePopover from './components/AppearancePopover.vue'
import BookmarksDrawer from './components/BookmarksDrawer.vue'
import BookshelfDrawer from './components/BookshelfDrawer.vue'
import ImageLightbox from './components/ImageLightbox.vue'
import ReaderFooter from './components/ReaderFooter.vue'
import ReaderHeader from './components/ReaderHeader.vue'
import SearchPanel from './components/SearchPanel.vue'
import ShortcutHelp from './components/ShortcutHelp.vue'
import TocDrawer from './components/TocDrawer.vue'
import { EngineError } from './engines/errors'
import { loadFlowDocument, openFlowDocument } from './engines/loader'
import type { FlowBlock, FlowDocument, FlowDocumentSession, FlowStatus, SearchMatch } from './engines/types'
import { createTranslator, translateError } from './i18n'
import EpubReader from './reader/EpubReader.vue'
import FlowReader from './reader/FlowReader.vue'
import { onHostMessage, postToHost } from './state/vscodeBridge'

interface FlowReaderHandle {
  nextPage(): Promise<void>
  prevPage(): Promise<void>
  goToHref(href: string): Promise<void>
  seekFraction(fraction: number): Promise<void>
  applyLocation(location: BookLocation): Promise<void>
  search?(query: string): Promise<SearchMatch[]>
  goToSearchMatch(match: SearchMatch): Promise<void>
  clearSearch?(): void
  goBack(): Promise<void>
  goForward(): Promise<void>
}

const surface = ref<'sidebar'>('sidebar')
const language = ref<UiLanguage>('en')
const globalAppearance = ref<AppearanceSettings>({ ...DEFAULT_APPEARANCE })
const overrides = ref<Partial<AppearanceSettings>>({})
const navigation = ref<NavigationSettings>({ ...DEFAULT_NAVIGATION })

const book = ref<BookDescriptor | undefined>(undefined)
let pendingOpenId: number | undefined
let focusOnReady = false
const resourceUri = ref('')
const initialLocation = ref<BookLocation | undefined>(undefined)
const encoding = ref('auto')
const chapterPattern = ref('')
const flow = ref<FlowMode>('paginated')
const documentModel = shallowRef<FlowDocument | undefined>(undefined)
const documentKey = ref(0)
const engineKey = ref(0)
const engineToc = ref<TocItem[]>([])
const loading = ref(false)
const error = ref<{ code?: FishPaneErrorCode; message?: string } | undefined>(undefined)
const currentLocation = ref<BookLocation | undefined>(undefined)
const status = reactive<{
  fraction: number
  chapter?: string
  chapterFraction?: number
  tocHref?: string
}>({ fraction: 0 })

const tocOpen = ref(false)
const removing = ref(false)
const removalFailed = ref(false)
let removalId = 0
let removalTimer: number | undefined

function removeSelected(bookIds: string[]): void {
  if (removing.value || !bookIds.length) return
  removing.value = true
  removalFailed.value = false
  const requestId = ++removalId
  removalTimer = window.setTimeout(() => {
    removalId++
    removing.value = false
    removalFailed.value = true
    requestBooks(true)
  }, 10000)
  postToHost({ type: 'remove-books', bookIds, requestId })
}

const bookshelfOpen = ref(false)
const bookshelfLoading = ref(false)
const bookshelfEntries = ref<BookshelfEntry[]>([])
const bookmarksOpen = ref(false)
const bookmarks = ref<BookmarkEntry[]>([])
const searchOpen = ref(false)
const searchQuery = ref('')
const searchResults = ref<SearchMatch[]>([])
const searchIndex = ref(-1)
const searchSearching = ref(false)
const recentEntries = ref<BookshelfEntry[]>([])
const appearanceOpen = ref(false)
const moreOpen = ref(false)
const shortcutsOpen = ref(false)
const aboutOpen = ref(false)
const lightbox = ref<{ src: string; alt: string } | null>(null)
const canBack = ref(false)
const canForward = ref(false)
const flowRef = ref<FlowReaderHandle>()

let disposeMessageListener: (() => void) | undefined
let loadToken = 0
let flowSession: FlowDocumentSession | undefined
let searchTimer: number | undefined
let searchToken = 0
const MAX_SEARCH_RESULTS = 200
let progressSaveTimer: number | undefined
let pendingProgressSave: { bookId: string; location: BookLocation } | undefined
let appearanceSaveTimer: number | undefined
let pendingAppearanceSave: { bookId: string; overrides: Partial<AppearanceSettings> } | undefined

const t = computed(() => createTranslator(language.value))
const resumeEntry = computed(() => recentEntries.value[0])
const appearance = computed(() => mergeAppearance(globalAppearance.value, overrides.value))
const useDefaultMargin = computed(
  () => overrides.value.pageMargin === undefined && globalAppearance.value.pageMargin === DEFAULT_APPEARANCE.pageMargin,
)
const isText = computed(() => book.value?.format === 'txt')
const toc = computed<TocItem[]>(() =>
  book.value?.format === 'epub' ? engineToc.value : documentModel.value?.toc ?? [],
)
const hasReader = computed(
  () => !!documentModel.value || (book.value?.format === 'epub' && !error.value),
)
const overlayOpen = computed(
  () =>
    searchOpen.value ||
    bookshelfOpen.value ||
    bookmarksOpen.value ||
    tocOpen.value ||
    appearanceOpen.value ||
    moreOpen.value ||
    shortcutsOpen.value ||
    aboutOpen.value ||
    lightbox.value !== null,
)
const interactionBlocked = computed(() => overlayOpen.value || loading.value || !!error.value)
const currentTocHref = computed(() => {
  const location = currentLocation.value
  if (!location) return undefined
  if (location.type === 'epub') return status.tocHref
  if (location.type !== 'text') return undefined
  let current: string | undefined
  for (const { item } of flattenToc(toc.value)) {
    const match = /^#block-(\d+)$/.exec(item.href)
    if (!match) continue
    if (Number(match[1]) <= location.block) current = item.href
  }
  return current
})
const errorMessage = computed(() => {
  const current = error.value
  if (!current) return ''
  if (current.code) return translateError(current.code, language.value)
  return current.message ?? translateError('FILE_UNREADABLE', language.value)
})

function applyAppearance(): void {
  const settings = appearance.value
  const theme = resolveTheme(settings)
  const root = document.documentElement.style
  root.setProperty('--fp-bg', theme.background)
  root.setProperty('--fp-fg', theme.foreground)
  root.setProperty('--fp-surface', theme.surface)
  root.setProperty('--fp-border', theme.border)
  root.setProperty('--fp-muted', theme.muted)
  root.setProperty('--fp-accent', theme.accent)
  root.setProperty('--fp-link', theme.link)
  root.setProperty('--fp-font-family', fontFamilyValue(settings))
  root.setProperty('--fp-font-size', `${settings.fontSize}px`)
  root.setProperty('--fp-line-height', String(settings.lineHeight))
  root.setProperty('--fp-letter-spacing', `${settings.letterSpacing}em`)
  root.setProperty('--fp-paragraph-spacing', `${settings.paragraphSpacing}em`)
  root.setProperty('--fp-reading-width', `${settings.readingWidth}px`)
  root.setProperty('--fp-page-margin', `${settings.pageMargin}px`)
  root.setProperty('--fp-text-align', settings.textAlign)
}

watch(appearance, applyAppearance, { deep: true, immediate: true })

function disposeFlowSession(): void {
  const session = flowSession
  flowSession = undefined
  session?.dispose()
}

function loadMoreBlocks(upToCount: number): Promise<void> {
  const session = flowSession
  if (!session) return Promise.resolve()
  return session.loadBlocks(upToCount).catch(() => {
    if (session === flowSession) onEngineError({ code: 'FILE_UNREADABLE' })
  })
}

function clearTimers(): void {
  if (progressSaveTimer !== undefined) {
    window.clearTimeout(progressSaveTimer)
    progressSaveTimer = undefined
  }
  pendingProgressSave = undefined
  if (appearanceSaveTimer !== undefined) {
    window.clearTimeout(appearanceSaveTimer)
    appearanceSaveTimer = undefined
  }
  pendingAppearanceSave = undefined
}

function flushAppearanceSave(): void {
  if (appearanceSaveTimer !== undefined) {
    window.clearTimeout(appearanceSaveTimer)
    appearanceSaveTimer = undefined
  }
  const payload = pendingAppearanceSave
  pendingAppearanceSave = undefined
  if (payload) {
    postToHost({ type: 'set-appearance-overrides', bookId: payload.bookId, overrides: payload.overrides })
  }
}

function scheduleProgressSave(location: BookLocation): void {
  const currentBook = book.value
  if (!currentBook) return
  pendingProgressSave = { bookId: currentBook.id, location }
  if (progressSaveTimer !== undefined) window.clearTimeout(progressSaveTimer)
  progressSaveTimer = window.setTimeout(() => {
    progressSaveTimer = undefined
    const payload = pendingProgressSave
    pendingProgressSave = undefined
    if (payload) postToHost({ type: 'save-progress', bookId: payload.bookId, location: payload.location })
  }, 300)
}

function flushProgressSave(): void {
  if (progressSaveTimer !== undefined) {
    window.clearTimeout(progressSaveTimer)
    progressSaveTimer = undefined
  }
  const payload = pendingProgressSave
  pendingProgressSave = undefined
  if (payload) postToHost({ type: 'save-progress', bookId: payload.bookId, location: payload.location })
}

function searchBlocks(blocks: FlowBlock[], query: string): SearchMatch[] {
  const trimmed = query.trim()
  if (!trimmed) return []
  const needle = trimmed.toLocaleLowerCase()
  const matches: SearchMatch[] = []
  for (const block of blocks) {
    const text = block.text
    if (!text) continue
    const haystack = text.toLocaleLowerCase()
    let from = 0
    while (matches.length < MAX_SEARCH_RESULTS) {
      const position = haystack.indexOf(needle, from)
      if (position < 0) break
      const end = position + trimmed.length
      matches.push({
        block: block.index,
        offset: position,
        pre: text.slice(Math.max(0, position - 30), position),
        match: text.slice(position, end),
        post: text.slice(end, end + 30),
      })
      from = position + Math.max(1, needle.length)
    }
    if (matches.length >= MAX_SEARCH_RESULTS) break
  }
  return matches
}

function clearSearchState(): void {
  if (searchTimer !== undefined) {
    window.clearTimeout(searchTimer)
    searchTimer = undefined
  }
  searchToken += 1
  searchOpen.value = false
  searchQuery.value = ''
  searchResults.value = []
  searchIndex.value = -1
  searchSearching.value = false
  flowRef.value?.clearSearch?.()
}

function focusReader(): void {
  const target = document.querySelector<HTMLElement>('.fp-viewport, .fp-epub-host')
  target?.focus({ preventScroll: true })
}

function closeAllPanels(restoreFocus = false): void {
  const hadOverlay = overlayOpen.value && !bookshelfOpen.value && !tocOpen.value && !bookmarksOpen.value
  clearSearchState()
  bookshelfOpen.value = false
  bookmarksOpen.value = false
  appearanceOpen.value = false
  tocOpen.value = false
  moreOpen.value = false
  shortcutsOpen.value = false
  aboutOpen.value = false
  lightbox.value = null
  if (restoreFocus && hadOverlay && book.value) void nextTick(focusReader)
}

function requestBooks(rescan: boolean): void {
  bookshelfLoading.value = true
  postToHost({ type: rescan ? 'refresh-books' : 'list-books' })
}

function requestRecent(): void {
  postToHost({ type: 'list-recent' })
}

function percentOf(value: number): number {
  const clamped = Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0))
  return Math.round(clamped * 100)
}

function toggleBookshelf(): void {
  const next = !bookshelfOpen.value
  closeAllPanels()
  bookshelfOpen.value = next
  if (next) requestBooks(false)
}

function onBookshelfSelect(entry: BookshelfEntry, recent = false): void {
  if (entry.book.missing) {
    postToHost({ type: 'relocate-book', bookId: entry.book.id })
    return
  }
  postToHost({ type: 'open-book-request', bookId: entry.book.id, recent })
  bookshelfOpen.value = false
}

function onBookshelfRemove(book: BookDescriptor): void {
  postToHost({ type: 'remove-book', bookId: book.id })
}

function onBookshelfRelocate(book: BookDescriptor): void {
  postToHost({ type: 'relocate-book', bookId: book.id })
}

function toggleBookmarks(): void {
  const next = !bookmarksOpen.value
  closeAllPanels()
  bookmarksOpen.value = next
}

function bookmarkLabel(): string {
  const percentValue = Math.round(Math.min(1, Math.max(0, status.fraction)) * 100)
  return status.chapter ? `${status.chapter} · ${percentValue}%` : `${percentValue}%`
}

function persistBookmarks(next: BookmarkEntry[]): void {
  const currentBook = book.value
  if (!currentBook) return
  bookmarks.value = next
  // VS Code 的消息通道无法复制 Vue 代理，已有书签和当前位置都要转为普通对象。
  const entries = next.map(entry => ({ ...entry, location: { ...entry.location } }))
  postToHost({ type: 'set-bookmarks', bookId: currentBook.id, bookmarks: entries })
}

const alreadyBookmarked = computed(() => {
  const current = currentLocation.value
  if (!current) return false
  return bookmarks.value.some(({ location }) => location.type === 'epub'
    ? current.type === 'epub' && current.cfi === location.cfi
    : current.type === 'text' && current.block === location.block && current.offset === location.offset)
})

function addBookmark(): void {
  const location = currentLocation.value
  if (!location || alreadyBookmarked.value) return
  const id = typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `bm-${Date.now()}-${bookmarks.value.length}`
  persistBookmarks([
    ...bookmarks.value,
    { id, label: bookmarkLabel(), createdAt: Date.now(), location },
  ])
}

function removeBookmark(entry: BookmarkEntry): void {
  persistBookmarks(bookmarks.value.filter((item) => item.id !== entry.id))
}

function onBookmarkSelect(entry: BookmarkEntry): void {
  bookmarksOpen.value = false
  void flowRef.value?.applyLocation(entry.location)
  void nextTick(focusReader)
}

function toggleToc(): void {
  const next = !tocOpen.value
  closeAllPanels()
  tocOpen.value = next
}

function toggleAppearance(): void {
  const next = !appearanceOpen.value
  closeAllPanels()
  appearanceOpen.value = next
}

function openShortcuts(): void {
  closeAllPanels()
  shortcutsOpen.value = true
}

function openAbout(): void {
  closeAllPanels()
  aboutOpen.value = true
}

function toggleMore(open: boolean): void {
  if (open) closeAllPanels()
  moreOpen.value = open
}

function onBossKey(): void {
  if (overlayOpen.value) {
    closeAllPanels(true)
    return
  }
  postToHost({ type: 'boss-key' })
}

function toggleFlow(): void {
  if (!book.value) return
  setFlow(flow.value === 'paginated' ? 'scrolled' : 'paginated')
}

function setFlow(next: FlowMode): void {
  const currentBook = book.value
  if (!currentBook) return
  flow.value = next
  postToHost({ type: 'set-flow', bookId: currentBook.id, flow: next })
}

function updateOverrides(next: Partial<AppearanceSettings>): void {
  overrides.value = { ...next }
  const currentBook = book.value
  if (!currentBook) return
  pendingAppearanceSave = { bookId: currentBook.id, overrides: { ...overrides.value } }
  if (appearanceSaveTimer !== undefined) window.clearTimeout(appearanceSaveTimer)
  appearanceSaveTimer = window.setTimeout(() => {
    flushAppearanceSave()
  }, 260)
}

function onStatus(next: FlowStatus): void {
  if (!book.value || error.value) return
  if (pendingOpenId !== undefined) {
    postToHost({ type: 'book-opened', bookId: book.value.id, openId: pendingOpenId })
    pendingOpenId = undefined
  }
  if (focusOnReady) {
    focusOnReady = false
    if (!overlayOpen.value) void nextTick(focusReader)
  }
  status.fraction = next.fraction
  status.chapter = next.chapter
  status.chapterFraction = next.chapterFraction
  status.tocHref = next.tocHref
  currentLocation.value = next.location
  scheduleProgressSave(next.location)
}

function onEngineToc(items: TocItem[]): void {
  engineToc.value = items
}

function onEngineError(payload: { code?: FishPaneErrorCode; message?: string }): void {
  loading.value = false
  documentModel.value = undefined
  engineToc.value = []
  clearSearchState()
  error.value = payload.code ? { code: payload.code } : { message: payload.message }
}

function onHistory(state: { canBack: boolean; canForward: boolean }): void {
  canBack.value = state.canBack
  canForward.value = state.canForward
}

function onImage(payload: { src: string; alt: string }): void {
  closeAllPanels()
  lightbox.value = payload
}

function onExternal(url: string): void {
  postToHost({ type: 'open-external', url })
}

function invokeHostCommand(command: 'openFile' | 'addFile' | 'addLibraryFolder'): void {
  postToHost({ type: 'invoke-command', command })
}

async function loadBookDocument(preserveLocation?: BookLocation): Promise<void> {
  const currentBook = book.value
  if (!currentBook) return
  const target = preserveLocation ?? initialLocation.value
  if (target) initialLocation.value = target
  if (currentBook.format === 'epub') {
    loading.value = false
    error.value = undefined
    documentModel.value = undefined
    engineToc.value = []
    engineKey.value += 1
    return
  }
  const token = ++loadToken
  disposeFlowSession()
  loading.value = true
  error.value = undefined
  documentModel.value = undefined
  try {
    if (currentBook.format === 'txt') {
      const initialBlock = target?.type === 'text' ? target.block : 0
      const session = await openFlowDocument(
        {
          format: 'txt',
          title: currentBook.title,
          resourceUri: resourceUri.value,
          encoding: encoding.value === 'auto' ? undefined : encoding.value,
          chapterPattern: chapterPattern.value,
        },
        {
          initialBlock,
          onBlocks: (blocks: FlowBlock[], totalBlocks: number) => {
            if (token !== loadToken) return
            const doc = documentModel.value
            if (!doc) return
            for (const block of blocks) doc.blocks.push(block)
            doc.totalBlocks = totalBlocks
          },
          onToc: (nextToc: TocItem[]) => {
            if (token !== loadToken) return
            const doc = documentModel.value
            if (doc) doc.toc = nextToc
          },
        },
      )
      if (token !== loadToken) {
        session.dispose()
        return
      }
      flowSession = session
      const loaded = session.document
      documentModel.value = shallowReactive(loaded)
      documentKey.value += 1
      loading.value = false
      return
    }
    const loaded = await loadFlowDocument({
      format: currentBook.format,
      title: currentBook.title,
      resourceUri: resourceUri.value,
      encoding: encoding.value === 'auto' ? undefined : encoding.value,
      chapterPattern: chapterPattern.value,
    })
    if (token !== loadToken) return
    documentModel.value = loaded
    documentKey.value += 1
    loading.value = false
  } catch (caught) {
    if (token !== loadToken) return
    loading.value = false
    documentModel.value = undefined
    if (caught instanceof EngineError) {
      error.value = { code: caught.code }
    } else {
      error.value = { message: caught instanceof Error ? caught.message : String(caught) }
    }
  }
}

async function handleOpenBook(message: Extract<HostToWebview, { type: 'open-book' }>): Promise<void> {
  closeAllPanels()
  flushProgressSave()
  flushAppearanceSave()
  clearTimers()
  loadToken += 1
  pendingOpenId = message.openId
  focusOnReady = true
  book.value = message.book
  resourceUri.value = message.resourceUri
  initialLocation.value = message.initialLocation
  currentLocation.value = message.initialLocation
  encoding.value = message.encoding ?? 'auto'
  chapterPattern.value = message.chapterPattern ?? ''
  flow.value = message.flow ?? 'paginated'
  bookmarks.value = Array.isArray(message.bookmarks) ? [...message.bookmarks] : []
  disposeFlowSession()
  documentModel.value = undefined
  engineToc.value = []
  error.value = undefined
  loading.value = false
  status.fraction = 0
  status.chapter = undefined
  status.chapterFraction = undefined
  status.tocHref = undefined
  canBack.value = false
  canForward.value = false
  await loadBookDocument(message.initialLocation)
}

function handleCloseBook(): void {
  pendingOpenId = undefined
  focusOnReady = false
  closeAllPanels()
  flushProgressSave()
  flushAppearanceSave()
  clearTimers()
  loadToken += 1
  disposeFlowSession()
  book.value = undefined
  bookmarks.value = []
  resourceUri.value = ''
  documentModel.value = undefined
  engineToc.value = []
  initialLocation.value = undefined
  currentLocation.value = undefined
  error.value = undefined
  loading.value = false
  canBack.value = false
  canForward.value = false
  status.fraction = 0
  status.chapter = undefined
  status.chapterFraction = undefined
  status.tocHref = undefined
  requestRecent()
}

function handleHostCommand(command: HostCommand): void {
  switch (command) {
    case 'find':
      findInReader()
      return
    case 'next':
      void flowRef.value?.nextPage()
      return
    case 'prev':
      void flowRef.value?.prevPage()
      return
    case 'toggle-flow':
      toggleFlow()
      return
    case 'go-back':
      void flowRef.value?.goBack()
      return
    case 'go-forward':
      void flowRef.value?.goForward()
      return
    case 'show-shortcuts':
      openShortcuts()
      return
    default:
      return
  }
}

function handleMessage(message: HostToWebview): void {
  switch (message.type) {
    case 'init':
      surface.value = message.surface
      language.value = message.language
      globalAppearance.value = { ...message.appearance }
      overrides.value = { ...message.overrides }
      navigation.value = { ...message.navigation }
      applyAppearance()
      return
    case 'flush-book':
      flushProgressSave()
      flushAppearanceSave()
      postToHost({ type: 'book-flushed', requestId: message.requestId })
      return
    case 'open-book':
      void handleOpenBook(message)
      return
    case 'close-book':
      handleCloseBook()
      return
    case 'appearance-updated':
      globalAppearance.value = { ...message.globalAppearance }
      if (message.bookId === null || !book.value || message.bookId === book.value.id) {
        overrides.value = { ...message.overrides }
      }
      applyAppearance()
      return
    case 'navigation-updated':
      navigation.value = { ...message.navigation }
      return
    case 'locale-updated':
      language.value = message.language
      return
    case 'remove-result':
      if (message.requestId !== removalId || !removing.value) return
      window.clearTimeout(removalTimer)
      removing.value = false
      removalFailed.value = !message.ok
      return
    case 'books':
      bookshelfEntries.value = message.books
      bookshelfLoading.value = false
      return
    case 'recent':
      recentEntries.value = message.entries
      return
    case 'command':
      handleHostCommand(message.command)
      return
    default:
      return
  }
}

function onTocSelect(href: string): void {
  tocOpen.value = false
  void flowRef.value?.goToHref(href)
  void nextTick(focusReader)
}

async function runSearch(query: string, token: number): Promise<void> {
  const currentBook = book.value
  if (!currentBook) return
  try {
    let matches: SearchMatch[] = []
    if (currentBook.format === 'epub') {
      matches = (await flowRef.value?.search?.(query)) ?? []
    } else if (currentBook.format === 'md') {
      matches = searchBlocks(documentModel.value?.blocks ?? [], query)
    } else if (flowSession) {
      matches = await flowSession.search(query)
    } else {
      matches = searchBlocks(documentModel.value?.blocks ?? [], query)
    }
    if (token !== searchToken) return
    if (currentBook.format !== 'epub') {
      // 文本结果按块顺序返回，单次扫描即可补全章节。
      const headings = flattenToc(toc.value).flatMap(({ item }) => {
        const block = /^#block-(\d+)$/.exec(item.href)
        return block ? [{ index: Number(block[1]), label: item.label }] : []
      })
      let chapter = -1
      for (const match of matches) {
        if (match.block === undefined) continue
        while ((headings[chapter + 1]?.index ?? Infinity) <= match.block) chapter++
        match.section = headings[chapter]?.label
      }
    }
    searchResults.value = matches
    searchIndex.value = matches.length > 0 ? 0 : -1
    searchSearching.value = false
  } catch (error) {
    if (token !== searchToken) return
    searchSearching.value = false
    if (currentBook.format === 'txt') {
      closeSearch()
      onEngineError({ code: 'FILE_UNREADABLE' })
    }
    console.error('FishPane: search failed', error)
  }
}

function onSearchQuery(query: string): void {
  searchQuery.value = query
  if (searchTimer !== undefined) {
    window.clearTimeout(searchTimer)
    searchTimer = undefined
  }
  const token = ++searchToken
  const trimmed = query.trim()
  searchResults.value = []
  searchIndex.value = -1
  if (!trimmed) {
    searchSearching.value = false
    flowRef.value?.clearSearch?.()
    return
  }
  searchSearching.value = true
  searchTimer = window.setTimeout(() => {
    searchTimer = undefined
    void runSearch(trimmed, token)
  }, 180)
}

function findInReader(): void {
  if (bookshelfOpen.value || tocOpen.value || searchOpen.value) {
    document.querySelector<HTMLInputElement>('.fp-drawer[open] input[type="search"], .fp-search-panel input')?.focus()
  } else if (!overlayOpen.value) openSearch()
}

function openSearch(): void {
  if (!hasReader.value || error.value || loading.value) return
  closeAllPanels()
  searchOpen.value = true
}

function closeSearch(): void {
  clearSearchState()
  if (book.value) void nextTick(focusReader)
}

function selectSearchResult(index: number): void {
  const total = searchResults.value.length
  if (total === 0) return
  const normalized = ((index % total) + total) % total
  searchIndex.value = normalized
  const match = searchResults.value[normalized]
  if (match) {
    closeSearch()
    void flowRef.value?.goToSearchMatch(match)
  }
}

function nextSearchResult(): void {
  if (searchResults.value.length) searchIndex.value = (searchIndex.value + 1) % searchResults.value.length
}

function prevSearchResult(): void {
  const count = searchResults.value.length
  if (count) searchIndex.value = (searchIndex.value + count - 1) % count
}

function onSaveGlobalAppearance(): void {
  flushAppearanceSave()
  postToHost({ type: 'set-global-appearance', appearance: { ...appearance.value } })
}

function onSeek(fraction: number): void {
  void flowRef.value?.seekFraction(fraction)
}

function onEncodingChange(nextEncoding: string): void {
  const currentBook = book.value
  if (!currentBook || currentBook.format !== 'txt') return
  encoding.value = nextEncoding
  postToHost({ type: 'set-encoding', bookId: currentBook.id, encoding: nextEncoding })
  const target = currentLocation.value ?? initialLocation.value
  void loadBookDocument(target)
}

function onRetry(): void {
  focusOnReady = true
  void loadBookDocument(currentLocation.value ?? initialLocation.value)
}

function onSetEncodingFromMenu(nextEncoding: string): void {
  onEncodingChange(nextEncoding)
}

function isTextInputTarget(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null
  if (!element) return false
  if (element.isContentEditable) return true
  const tag = element.tagName?.toLowerCase()
  return tag === 'input' || tag === 'textarea' || tag === 'select'
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  const element = target as HTMLElement | null
  if (!element) return false
  return !!element.closest('button, a, input, textarea, select, [role="button"], [role="textbox"], [contenteditable="true"]')
}

function hasSelection(): boolean {
  const selection = window.getSelection()
  return !!selection && !selection.isCollapsed && selection.toString().length > 0
}

// VS Code 在冒泡阶段把查找键转发给编辑器。仅在阅读视图内提前处理普通查找。
function captureFind(event: KeyboardEvent): void {
  if (event.defaultPrevented || event.isComposing || event.altKey || event.shiftKey) return
  if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'f') return
  event.preventDefault()
  event.stopPropagation()
  findInReader()
}

function onKeyDown(event: KeyboardEvent): void {
  // EPUB 内页有独立的 document，由阅读引擎转交按键。
  captureFind(event)
  if (event.defaultPrevented || event.isComposing) return
  const key = event.key
  const editable = isTextInputTarget(event.target)
  if (bookshelfOpen.value || tocOpen.value || bookmarksOpen.value) return
  if (key === 'Escape') {
    if (searchOpen.value) {
      closeSearch()
      event.preventDefault()
      return
    }
    if (overlayOpen.value) {
      closeAllPanels(true)
      event.preventDefault()
      return
    }
    if (editable) return
    onBossKey()
    event.preventDefault()
    return
  }
  if (key === '?') {
    if (event.ctrlKey || event.metaKey || event.altKey || editable || overlayOpen.value) return
    event.preventDefault()
    openShortcuts()
    return
  }
  if (overlayOpen.value || editable) return
  if (event.ctrlKey || event.metaKey || event.altKey) return
  if (key === ' ' && isInteractiveTarget(event.target)) return
  if (hasSelection()) return
  switch (key) {
    case 'ArrowRight':
    case 'ArrowDown':
    case 'PageDown':
      event.preventDefault()
      void flowRef.value?.nextPage()
      return
    case 'ArrowLeft':
    case 'ArrowUp':
    case 'PageUp':
      event.preventDefault()
      void flowRef.value?.prevPage()
      return
    case ' ':
      event.preventDefault()
      if (event.shiftKey) void flowRef.value?.prevPage()
      else void flowRef.value?.nextPage()
      return
    case 'Backspace':
      event.preventDefault()
      if (event.shiftKey) void flowRef.value?.goForward()
      else void flowRef.value?.goBack()
      return
    default:
      return
  }
}

function onPageHide(): void {
  flushProgressSave()
  flushAppearanceSave()
}

function onPointerDown(): void {
  postToHost({ type: 'focus' })
}

onMounted(() => {
  disposeMessageListener = onHostMessage(handleMessage)
  window.addEventListener('keydown', captureFind, true)
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('pagehide', onPageHide)
  window.addEventListener('pointerdown', onPointerDown)
  postToHost({ type: 'ready' })
  requestRecent()
})

onBeforeUnmount(() => {
  window.clearTimeout(removalTimer)
  disposeMessageListener?.()
  window.removeEventListener('keydown', captureFind, true)
  window.removeEventListener('keydown', onKeyDown)
  window.removeEventListener('pagehide', onPageHide)
  window.removeEventListener('pointerdown', onPointerDown)
  flushProgressSave()
  flushAppearanceSave()
  clearTimers()
  disposeFlowSession()
})
</script>

<template>
  <div class="fp-app" :class="[`fp-app--${surface}`]">
    <ReaderHeader
      v-if="book && !error && !loading"
      :title="book.title"
      :chapter="status.chapter === book.title ? undefined : status.chapter"
      :language="language"
      :toc-open="tocOpen"
      :appearance-open="appearanceOpen"
      :more-open="moreOpen"
      :is-text="isText"
      :encoding="encoding"
      @search="openSearch"
      @toggle-toc="toggleToc"
      @toggle-appearance="toggleAppearance"
      @update:more-open="toggleMore"
      @set-encoding="onSetEncodingFromMenu"
      @shortcuts="openShortcuts"
      @about="openAbout"
    />

    <main class="fp-stage">
      <div v-if="!book" class="fp-empty">
        <template v-if="!resumeEntry">
          <h1>{{ t('welcome.title') }}</h1>
          <p>{{ t('welcome.description') }}</p>
        </template>
        <button v-else class="fp-resume" type="button" @click="onBookshelfSelect(resumeEntry, true)">
          <strong>{{ t('welcome.continue') }}</strong>
          <span>{{ resumeEntry.book.title }}</span>
          <small>{{ resumeEntry.book.format.toUpperCase() }} · {{ percentOf(resumeEntry.fraction) }}%</small>
        </button>
        <div class="fp-empty-actions">
          <button class="fp-button" :class="{ 'fp-button--primary': !resumeEntry }" type="button" @click="invokeHostCommand('openFile')">
            {{ t('welcome.openFile') }}
          </button>
          <button class="fp-link-button" type="button" @click="toggleBookshelf">
            {{ t('welcome.bookshelf') }}
          </button>
        </div>
        <p class="fp-empty-hint">{{ t('welcome.shortcutHint') }}</p>
        <div v-if="recentEntries.length > 1" class="fp-recent">
          <h2 class="fp-recent-title">{{ t('welcome.recent') }}</h2>
          <button
            v-for="entry in recentEntries.slice(1)"
            :key="entry.book.id"
            class="fp-recent-item"
            type="button"
            @click="onBookshelfSelect(entry, true)"
          >
            <span class="fp-recent-book">{{ entry.book.title }}</span>
            <span class="fp-recent-meta">{{ entry.book.format.toUpperCase() }} · {{ percentOf(entry.fraction) }}%</span>
          </button>
        </div>
      </div>

      <div v-else-if="loading" class="fp-state">
        <div class="fp-spinner" aria-hidden="true"></div>
        <p>{{ t('loading') }}</p>
      </div>

      <div v-else-if="error" class="fp-state fp-state--error">
        <h2>{{ t('error.title') }}</h2>
        <p role="alert">{{ errorMessage }}</p>
        <div class="fp-error-actions">
          <button class="fp-button fp-button--primary" type="button" @click="toggleBookshelf">
            {{ t('welcome.bookshelf') }}
          </button>
          <button class="fp-button" type="button" @click="invokeHostCommand('openFile')">
            {{ t('welcome.openFile') }}
          </button>
          <button class="fp-link-button" type="button" @click="onRetry">
            {{ t('error.retry') }}
          </button>
        </div>
      </div>

      <EpubReader
        v-else-if="book.format === 'epub'"
        ref="flowRef"
        :key="`epub-${engineKey}`"
        :book="book"
        :resource-uri="resourceUri"
        :flow="flow"
        :appearance="appearance"
        :use-default-margin="useDefaultMargin"
        :navigation="navigation"
        :language="language"
        :initial-location="initialLocation"
          :blocked="interactionBlocked"
        :key-handler="onKeyDown"
        @status="onStatus"
        @history="onHistory"
        @image="onImage"
        @external="onExternal"
        @toc="onEngineToc"
        @error="onEngineError"
      />

      <FlowReader
        v-else-if="documentModel"
        ref="flowRef"
        :key="documentKey"
        :document="documentModel"
        :flow="flow"
        :appearance="appearance"
        :use-default-margin="useDefaultMargin"
        :navigation="navigation"
        :language="language"
        :initial-location="initialLocation"
          :blocked="interactionBlocked"
        :load-blocks="loadMoreBlocks"
        @status="onStatus"
        @history="onHistory"
        @image="onImage"
        @external="onExternal"
      />
    <TocDrawer
      v-if="book && hasReader"
      :open="tocOpen"
      :toc="toc"
      :current-href="currentTocHref"
      :language="language"
      @select="onTocSelect"
      @close="closeAllPanels(true)"
    />

    <SearchPanel
      :open="searchOpen"
      :query="searchQuery"
      :results="searchResults"
      :active-index="searchIndex"
      :searching="searchSearching"
      :language="language"
      @update:query="onSearchQuery"
      @next="nextSearchResult"
      @prev="prevSearchResult"
      @select="selectSearchResult"
      @close="closeSearch"
    />

    <BookmarksDrawer
      :open="bookmarksOpen"
      :bookmarks="bookmarks"
      :already-bookmarked="alreadyBookmarked"
      :language="language"
      @add="addBookmark"
      @select="onBookmarkSelect"
      @remove="removeBookmark"
      @close="closeAllPanels(true)"
    />

    <BookshelfDrawer
      :open="bookshelfOpen"
      :books="bookshelfEntries"
      :loading="bookshelfLoading"
      :removing="removing"
      :failed="removalFailed"
      @remove-selected="removeSelected"
      :current-book-id="error ? undefined : book?.id"
      :language="language"
      @select="onBookshelfSelect"
      @remove="onBookshelfRemove"
      @relocate="onBookshelfRelocate"
      @refresh="requestBooks(true)"
      @add-file="invokeHostCommand('addFile')"
      @add-folder="invokeHostCommand('addLibraryFolder')"
      @close="closeAllPanels(true)"
    />

    <AppearancePopover
      v-if="book"
      :open="appearanceOpen"
      :language="language"
      :appearance="appearance"
      :overrides="overrides"
      :flow="flow"
      @update-overrides="updateOverrides"
      @set-flow="setFlow"
      @save-global="onSaveGlobalAppearance"
      @close="closeAllPanels(true)"
    />

    <ShortcutHelp :open="shortcutsOpen" :language="language" @close="closeAllPanels(true)" />
    <AboutDialog :open="aboutOpen" :language="language" @close="closeAllPanels(true)" />
    </main>

    <ReaderFooter
      v-if="book && hasReader && !loading && !error"
      :fraction="status.fraction"
      :chapter-fraction="status.chapterFraction"
      :show-percent="appearance.showPercent"
      :show-chapter-percent="appearance.showChapterPercent"
      :can-back="canBack"
      :can-forward="canForward"
      :bookshelf-open="bookshelfOpen"
      :bookmarks-open="bookmarksOpen"
      :language="language"
      @seek="onSeek"
      @back="flowRef?.goBack()"
      @forward="flowRef?.goForward()"
      @toggle-bookshelf="toggleBookshelf"
      @toggle-bookmarks="toggleBookmarks"
      @dive="onBossKey"
    />

    <ImageLightbox :image="lightbox" :language="language" @close="lightbox = null" />
  </div>
</template>
