<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import type { BookDescriptor, BookshelfEntry, BookLocation, TocItem } from '../../src/shared/bookTypes'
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
import BookshelfDrawer from './components/BookshelfDrawer.vue'
import ImageLightbox from './components/ImageLightbox.vue'
import ProgressBar from './components/ProgressBar.vue'
import ReaderToolbar from './components/ReaderToolbar.vue'
import ShortcutHelp from './components/ShortcutHelp.vue'
import TocDrawer from './components/TocDrawer.vue'
import { EngineError } from './engines/errors'
import { loadFlowDocument, openFlowDocument } from './engines/loader'
import type { FlowBlock, FlowDocument, FlowDocumentSession, FlowStatus } from './engines/types'
import { createTranslator, translateError } from './i18n'
import EpubReader from './reader/EpubReader.vue'
import FlowReader from './reader/FlowReader.vue'
import { onHostMessage, postToHost } from './state/vscodeBridge'

interface FlowReaderHandle {
  nextPage(): Promise<void>
  prevPage(): Promise<void>
  goToHref(href: string): Promise<void>
  seekFraction(fraction: number): Promise<void>
  goBack(): Promise<void>
  goForward(): Promise<void>
}

const surface = ref<'sidebar'>('sidebar')
const language = ref<UiLanguage>('en')
const globalAppearance = ref<AppearanceSettings>({ ...DEFAULT_APPEARANCE })
const overrides = ref<Partial<AppearanceSettings>>({})
const navigation = ref<NavigationSettings>({ ...DEFAULT_NAVIGATION })

const book = ref<BookDescriptor | undefined>(undefined)
const resourceUri = ref('')
const initialLocation = ref<BookLocation | undefined>(undefined)
const encoding = ref('auto')
const chapterPattern = ref('')
const flow = ref<FlowMode>('paginated')
const LONG_TEXT_BLOCKS = 5000
const documentModel = ref<FlowDocument | undefined>(undefined)
const documentKey = ref(0)
const engineKey = ref(0)
const engineToc = ref<TocItem[]>([])
const loading = ref(false)
const error = ref<{ code?: FishPaneErrorCode; message?: string } | undefined>(undefined)
const currentLocation = ref<BookLocation | undefined>(undefined)
const status = reactive<{
  fraction: number
  chapter?: string
  tocHref?: string
  page?: number
  pages?: number
}>({ fraction: 0 })

const tocOpen = ref(false)
const bookshelfOpen = ref(false)
const bookshelfLoading = ref(false)
const bookshelfEntries = ref<BookshelfEntry[]>([])
const appearanceOpen = ref(false)
const moreOpen = ref(false)
const shortcutsOpen = ref(false)
const aboutOpen = ref(false)
const lightbox = ref<{ src: string; alt: string } | null>(null)
const dive = ref(false)
const canBack = ref(false)
const canForward = ref(false)
const flowRef = ref<FlowReaderHandle>()

let disposeMessageListener: (() => void) | undefined
let loadToken = 0
let flowSession: FlowDocumentSession | undefined
let flowExplicit = false
let progressSaveTimer: number | undefined
let pendingProgressSave: { bookId: string; location: BookLocation } | undefined
let appearanceSaveTimer: number | undefined
let pendingAppearanceSave: { bookId: string; overrides: Partial<AppearanceSettings> } | undefined

const t = computed(() => createTranslator(language.value))
const appearance = computed(() => mergeAppearance(globalAppearance.value, overrides.value))
const isText = computed(() => book.value?.format === 'txt')
const toc = computed<TocItem[]>(() =>
  book.value?.format === 'epub' ? engineToc.value : documentModel.value?.toc ?? [],
)
const hasReader = computed(
  () => !!documentModel.value || (book.value?.format === 'epub' && !error.value),
)
const overlayOpen = computed(
  () =>
    bookshelfOpen.value ||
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
  return session.loadBlocks(upToCount)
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

function closeAllPanels(): void {
  bookshelfOpen.value = false
  appearanceOpen.value = false
  tocOpen.value = false
  moreOpen.value = false
  shortcutsOpen.value = false
  aboutOpen.value = false
  lightbox.value = null
}

function requestBooks(rescan: boolean): void {
  bookshelfLoading.value = true
  postToHost({ type: rescan ? 'refresh-books' : 'list-books' })
}

function toggleBookshelf(): void {
  const next = !bookshelfOpen.value
  closeAllPanels()
  bookshelfOpen.value = next
  if (next) requestBooks(false)
}

function onBookshelfSelect(entry: BookshelfEntry): void {
  if (entry.book.missing) {
    postToHost({ type: 'relocate-book', bookId: entry.book.id })
    return
  }
  postToHost({ type: 'open-book-request', bookId: entry.book.id })
  bookshelfOpen.value = false
}

function onBookshelfRemove(book: BookDescriptor): void {
  postToHost({ type: 'remove-book', bookId: book.id })
}

function onBookshelfRelocate(book: BookDescriptor): void {
  postToHost({ type: 'relocate-book', bookId: book.id })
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

function toggleDive(): void {
  if (overlayOpen.value) {
    closeAllPanels()
    return
  }
  if (!book.value) return
  dive.value = !dive.value
}

function toggleFlow(): void {
  if (!book.value) return
  setFlow(flow.value === 'paginated' ? 'scrolled' : 'paginated')
}

function setFlow(next: FlowMode): void {
  const currentBook = book.value
  if (!currentBook) return
  flowExplicit = true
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
  status.fraction = next.fraction
  status.chapter = next.chapter
  status.tocHref = next.tocHref
  status.page = next.page
  status.pages = next.pages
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
    dive.value = false
    engineKey.value += 1
    return
  }
  if (currentBook.format !== 'txt' && currentBook.format !== 'md') {
    loading.value = false
    documentModel.value = undefined
    engineToc.value = []
    error.value = {
      message: `${currentBook.format.toUpperCase()} support is coming in the next update for this build.`,
    }
    return
  }
  const token = ++loadToken
  disposeFlowSession()
  loading.value = true
  error.value = undefined
  documentModel.value = undefined
  dive.value = false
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
            doc.blocks.push(...blocks)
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
      const totalBlocks = loaded.totalBlocks ?? loaded.blocks.length
      if (!flowExplicit && totalBlocks > LONG_TEXT_BLOCKS) flow.value = 'scrolled'
      documentModel.value = loaded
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
  book.value = message.book
  resourceUri.value = message.resourceUri
  initialLocation.value = message.initialLocation
  currentLocation.value = message.initialLocation
  encoding.value = message.encoding ?? 'auto'
  chapterPattern.value = message.chapterPattern ?? ''
  flow.value = message.flow ?? 'paginated'
  flowExplicit = message.flowStored === true
  disposeFlowSession()
  documentModel.value = undefined
  engineToc.value = []
  error.value = undefined
  loading.value = false
  dive.value = false
  status.fraction = 0
  status.chapter = undefined
  status.tocHref = undefined
  status.page = undefined
  status.pages = undefined
  canBack.value = false
  canForward.value = false
  await nextTick()
  await loadBookDocument(message.initialLocation)
}

function handleCloseBook(): void {
  closeAllPanels()
  flushProgressSave()
  flushAppearanceSave()
  clearTimers()
  loadToken += 1
  disposeFlowSession()
  flowExplicit = false
  book.value = undefined
  resourceUri.value = ''
  documentModel.value = undefined
  engineToc.value = []
  initialLocation.value = undefined
  currentLocation.value = undefined
  error.value = undefined
  loading.value = false
  dive.value = false
  canBack.value = false
  canForward.value = false
  status.fraction = 0
  status.chapter = undefined
  status.tocHref = undefined
  status.page = undefined
  status.pages = undefined
}

function handleHostCommand(command: HostCommand): void {
  switch (command) {
    case 'next':
      void flowRef.value?.nextPage()
      return
    case 'prev':
      void flowRef.value?.prevPage()
      return
    case 'toggle-flow':
      toggleFlow()
      return
    case 'toggle-dive':
      toggleDive()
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
    case 'books':
      bookshelfEntries.value = message.books
      bookshelfLoading.value = false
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
}

function onSaveGlobalAppearance(): void {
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

function onKeyDown(event: KeyboardEvent): void {
  if (event.defaultPrevented) return
  const key = event.key
  const editable = isTextInputTarget(event.target)
  if (key === 'Escape') {
    if (overlayOpen.value) {
      closeAllPanels()
      event.preventDefault()
      return
    }
    if (editable) return
    toggleDive()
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
  if (dive.value) return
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
  window.addEventListener('keydown', onKeyDown)
  window.addEventListener('pagehide', onPageHide)
  window.addEventListener('pointerdown', onPointerDown)
  postToHost({ type: 'ready' })
})

onBeforeUnmount(() => {
  disposeMessageListener?.()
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
    <ReaderToolbar
      v-if="book"
      :title="book.title"
      :language="language"
      :flow="flow"
      :dive="dive"
      :toc-open="tocOpen"
      :appearance-open="appearanceOpen"
      :more-open="moreOpen"
      :can-back="canBack"
      :can-forward="canForward"
      :is-text="isText"
      :encoding="encoding"
      :bookshelf-open="bookshelfOpen"
      @toggle-bookshelf="toggleBookshelf"
      @toggle-toc="toggleToc"
      @toggle-appearance="toggleAppearance"
      @toggle-flow="toggleFlow"
      @toggle-dive="toggleDive"
      @update:more-open="toggleMore"
      @back="flowRef?.goBack()"
      @forward="flowRef?.goForward()"
      @set-encoding="onSetEncodingFromMenu"
      @shortcuts="openShortcuts"
      @about="openAbout"
    />

    <main class="fp-stage">
      <div v-if="!book" class="fp-empty">
        <div class="fp-empty-mark" aria-hidden="true">FishPane</div>
        <h1>{{ t('welcome.title') }}</h1>
        <p>{{ t('welcome.description') }}</p>
        <div class="fp-empty-actions">
          <button class="fp-button fp-button--primary" type="button" @click="invokeHostCommand('openFile')">
            {{ t('welcome.openFile') }}
          </button>
          <button class="fp-button" type="button" @click="invokeHostCommand('addFile')">
            {{ t('welcome.addFile') }}
          </button>
          <button class="fp-button" type="button" @click="invokeHostCommand('addLibraryFolder')">
            {{ t('welcome.addLibraryFolder') }}
          </button>
          <button class="fp-button" type="button" @click="toggleBookshelf">
            {{ t('welcome.bookshelf') }}
          </button>
        </div>
        <p class="fp-empty-hint">{{ t('welcome.shortcutHint') }}</p>
      </div>

      <div v-else-if="loading" class="fp-state">
        <div class="fp-spinner" aria-hidden="true"></div>
        <p>{{ t('loading') }}</p>
      </div>

      <div v-else-if="error" class="fp-state fp-state--error">
        <h2>{{ t('error.title') }}</h2>
        <p>{{ errorMessage }}</p>
        <button class="fp-button fp-button--primary" type="button" @click="onRetry">
          {{ t('error.retry') }}
        </button>
      </div>

      <EpubReader
        v-else-if="book.format === 'epub'"
        ref="flowRef"
        :key="`epub-${engineKey}`"
        :book="book"
        :resource-uri="resourceUri"
        :flow="flow"
        :appearance="appearance"
        :navigation="navigation"
        :language="language"
        :initial-location="initialLocation"
        :dive="dive"
        :blocked="interactionBlocked"
        :key-handler="onKeyDown"
        @status="onStatus"
        @history="onHistory"
        @image="onImage"
        @external="onExternal"
        @exit-dive="dive = false"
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
        :navigation="navigation"
        :language="language"
        :initial-location="initialLocation"
        :dive="dive"
        :blocked="interactionBlocked"
        :load-blocks="loadMoreBlocks"
        @status="onStatus"
        @history="onHistory"
        @image="onImage"
        @external="onExternal"
        @exit-dive="dive = false"
      />
    </main>

    <ProgressBar
      v-if="book && hasReader && !loading && !error"
      :class="{ 'is-hidden': dive }"
      :fraction="status.fraction"
      :chapter="status.chapter"
      :page="status.page"
      :pages="status.pages"
      :language="language"
      @seek="onSeek"
    />

    <TocDrawer
      v-if="book && hasReader"
      :open="tocOpen"
      :toc="toc"
      :current-href="currentTocHref"
      :language="language"
      @select="onTocSelect"
      @close="tocOpen = false"
    />

    <BookshelfDrawer
      :open="bookshelfOpen"
      :books="bookshelfEntries"
      :loading="bookshelfLoading"
      :language="language"
      @select="onBookshelfSelect"
      @remove="onBookshelfRemove"
      @relocate="onBookshelfRelocate"
      @refresh="requestBooks(true)"
      @add-file="invokeHostCommand('addFile')"
      @add-folder="invokeHostCommand('addLibraryFolder')"
      @close="bookshelfOpen = false"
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
      @close="appearanceOpen = false"
    />

    <ShortcutHelp :open="shortcutsOpen" :language="language" @close="shortcutsOpen = false" />
    <AboutDialog :open="aboutOpen" :language="language" @close="aboutOpen = false" />
    <ImageLightbox :image="lightbox" :language="language" @close="lightbox = null" />
  </div>
</template>
