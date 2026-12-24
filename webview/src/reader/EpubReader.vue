<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import type { BookDescriptor, BookLocation, TocItem } from '../../../src/shared/bookTypes'
import type { AppearanceSettings, FlowMode, NavigationSettings } from '../../../src/shared/configuration'
import { fontFamilyValue, resolveTheme } from '../../../src/shared/configuration'
import type { UiLanguage } from '../../../src/shared/protocol'
import {
  buildEpubStyles,
  openEpubFile,
  resolveEpubFontFamily,
  resolveFrameColors,
  toToc,
} from '../engines/epub'
import type { OpenedEpub } from '../engines/epub'
import type { FishPaneErrorCode } from '../../../src/shared/errors'
import { EngineError } from '../engines/errors'
import type { FlowStatus, SearchMatch } from '../engines/types'
import { createTranslator } from '../i18n'

interface FoliateRelocateDetail {
  cfi?: string
  fraction?: number
  tocItem?: { label?: string; href?: string }
  location?: { current?: number; total?: number }
}

interface FoliateLoadDetail {
  doc: Document
  index: number
}

interface FoliateHistory extends EventTarget {
  canGoBack: boolean
  canGoForward: boolean
  back(): void
  forward(): void
}

interface FoliateRenderer extends HTMLElement {
  setStyles?(styles: string | [string, string]): void
  goTo?(target: unknown): Promise<void>
}

interface FoliateViewElement extends HTMLElement {
  open(book: unknown): Promise<void>
  init(options: { lastLocation?: string; showTextStart?: boolean }): Promise<void>
  next(distance?: number): Promise<void>
  prev(distance?: number): Promise<void>
  goTo(target: unknown): Promise<unknown>
  goToFraction(fraction: number): Promise<void>
  resolveNavigation(target: unknown): unknown
  search?(options: { query: string }): AsyncIterable<unknown>
  clearSearch?(): void
  close(): void
  lastLocation?: FoliateRelocateDetail
  renderer?: FoliateRenderer
  history: FoliateHistory
}

const props = defineProps<{
  book: BookDescriptor
  resourceUri: string
  flow: FlowMode
  appearance: AppearanceSettings
  navigation: NavigationSettings
  language: UiLanguage
  initialLocation?: BookLocation
  blocked: boolean
  keyHandler?: (event: KeyboardEvent) => void
}>()

const emit = defineEmits<{
  (event: 'status', status: FlowStatus): void
  (event: 'history', state: { canBack: boolean; canForward: boolean }): void
  (event: 'image', payload: { src: string; alt: string }): void
  (event: 'external', url: string): void
  (event: 'toc', items: TocItem[]): void
  (event: 'error', payload: { code?: FishPaneErrorCode; message?: string }): void
}>()

const hostRef = ref<HTMLElement>()
const loading = ref(true)
const t = computed(() => createTranslator(props.language))

let view: FoliateViewElement | undefined
let opened: OpenedEpub | undefined
let resizeObserver: ResizeObserver | undefined
let disposed = false
let wheelAccum = 0
let wheelDir = 0
let lastWheelTime = 0

let foliateReady: Promise<void> | undefined
function ensureFoliateView(): Promise<void> {
  if (!foliateReady) {
    foliateReady = import('foliate-js/view.js').then(() => {
      if (!customElements.get('foliate-view')) {
        throw new Error('foliate-view element is not registered')
      }
    })
  }
  return foliateReady
}

function clampFraction(value: number): number {
  if (!Number.isFinite(value)) return 0
  return Math.min(1, Math.max(0, value))
}

function emitHistory(): void {
  const history = view?.history
  emit('history', {
    canBack: history?.canGoBack ?? false,
    canForward: history?.canGoForward ?? false,
  })
}

interface ChapterRange {
  start: number
  end: number
}

const chapterRanges = ref<ChapterRange[]>([])

interface EpubSectionLike {
  id?: unknown
  size?: unknown
  linear?: unknown
}

interface EpubTocLike {
  href?: unknown
  subitems?: EpubTocLike[]
}

interface EpubBookLike {
  sections?: EpubSectionLike[]
  toc?: EpubTocLike[]
  splitTOCHref?: (href: string) => unknown
}

function buildChapterRanges(book: EpubBookLike | undefined): ChapterRange[] {
  if (!book || !Array.isArray(book.sections)) return []
  const sections = book.sections
  const sizes = sections.map((section) =>
    section && section.linear !== 'no' && typeof section.size === 'number' && section.size > 0 ? section.size : 0,
  )
  const total = sizes.reduce((sum, size) => sum + size, 0)
  if (total <= 0) return []
  const sectionStarts: number[] = []
  let cursor = 0
  for (const size of sizes) {
    sectionStarts.push(cursor / total)
    cursor += size
  }
  const items: EpubTocLike[] = []
  const collect = (list: EpubTocLike[] | undefined): void => {
    if (!Array.isArray(list)) return
    for (const item of list) {
      if (!item) continue
      items.push(item)
      collect(item.subitems)
    }
  }
  collect(book.toc)
  const split = typeof book.splitTOCHref === 'function' ? book.splitTOCHref.bind(book) : (href: string) => href.split('#')
  const starts: number[] = []
  for (const item of items) {
    if (typeof item.href !== 'string') continue
    const parts = split(item.href)
    const id = Array.isArray(parts) ? parts[0] : undefined
    if (typeof id !== 'string') continue
    const index = sections.findIndex((section) => section && section.id === id)
    if (index < 0) continue
    const start = sectionStarts[index] ?? 0
    if (!starts.some((value) => Math.abs(value - start) < 0.000001)) starts.push(start)
  }
  starts.sort((a, b) => a - b)
  const ranges: ChapterRange[] = []
  for (let index = 0; index < starts.length; index += 1) {
    const start = starts[index] ?? 0
    const end = index + 1 < starts.length ? (starts[index + 1] ?? 1) : 1
    if (end - start > 0.000001) ranges.push({ start, end })
  }
  return ranges
}

function chapterRangeFor(fraction: number): ChapterRange | undefined {
  let current: ChapterRange | undefined
  for (const range of chapterRanges.value) {
    if (fraction >= range.start - 0.000001) current = range
    else break
  }
  return current
}

function emitStatusFromLocation(detail: FoliateRelocateDetail | undefined): void {
  if (!detail?.cfi) return
  const fraction = clampFraction(typeof detail.fraction === 'number' ? detail.fraction : 0)
  const tocItem = detail.tocItem
  const status: FlowStatus = {
    location: { type: 'epub', cfi: detail.cfi, fraction },
    fraction,
    chapter: tocItem?.label,
    tocHref: tocItem?.href,
    atStart: fraction <= 0.0001,
    atEnd: fraction >= 0.9999,
  }
  const current = detail.location?.current
  const total = detail.location?.total
  if (typeof current === 'number' && typeof total === 'number' && total > 0) {
    status.page = Math.min(total, Math.max(1, Math.round(current) + 1))
    status.pages = Math.round(total)
  }
  const range = chapterRangeFor(fraction)
  if (range) {
    status.chapterFraction = clampFraction((fraction - range.start) / Math.max(0.000001, range.end - range.start))
  }
  emit('status', status)
}

function applyStyles(): void {
  const renderer = view?.renderer
  if (!renderer?.setStyles) return
  const settings = props.appearance
  const colors = resolveFrameColors(resolveTheme(settings))
  const fontFamily = resolveEpubFontFamily(fontFamilyValue(settings))
  renderer.setStyles(buildEpubStyles(settings, colors, fontFamily))
}

function applyLayout(): void {
  const host = hostRef.value
  const renderer = view?.renderer
  if (!host || !renderer) return
  const width = host.clientWidth || 320
  const height = host.clientHeight || 480
  const settings = props.appearance
  const margin = Math.min(settings.pageMargin, Math.max(6, Math.floor(Math.min(width, height) * 0.055)))
  const maxInline = Math.max(120, Math.min(settings.readingWidth, width - margin * 2))
  const maxBlock = Math.max(200, height - margin * 2)
  renderer.setAttribute('flow', props.flow)
  renderer.setAttribute('gap', '6%')
  renderer.setAttribute('margin', `${margin}px`)
  renderer.setAttribute('max-inline-size', `${maxInline}px`)
  renderer.setAttribute('max-block-size', `${maxBlock}px`)
  renderer.setAttribute('max-column-count', '1')
}

function attachDocumentListeners(doc: Document): void {
  doc.addEventListener('pointerdown', () => {
    window.dispatchEvent(new Event('pointerdown'))
  })

  doc.addEventListener('keydown', (event) => {
    const key = event.key
    if (key === 'ArrowRight' || key === 'ArrowDown' || key === 'PageDown' || key === ' '
      || key === 'ArrowLeft' || key === 'ArrowUp' || key === 'PageUp' || key === 'Backspace') {
      const selection = doc.defaultView?.getSelection()
      if (selection && !selection.isCollapsed && selection.toString().length > 0) return
    }
    props.keyHandler?.(event)
  })

  doc.addEventListener('wheel', (event) => {
    if (props.blocked || props.flow !== 'paginated') return
    if (event.ctrlKey || event.metaKey) return
    if (!props.navigation.wheel) return
    event.preventDefault()
    const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 800 : 1
    const delta = (Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX) * unit
    if (delta === 0) return
    const dir = delta > 0 ? 1 : -1
    const now = performance.now()
    if (dir !== wheelDir) {
      wheelDir = dir
      wheelAccum = 0
    }
    wheelAccum += Math.abs(delta)
    if (wheelAccum < props.navigation.wheelThreshold) return
    wheelAccum = 0
    if (now - lastWheelTime < props.navigation.wheelCooldownMs) return
    lastWheelTime = now
    const forward = props.navigation.wheelDirection === 'down' ? dir > 0 : dir < 0
    if (forward) void nextPage()
    else void prevPage()
  }, { passive: false })

  doc.addEventListener('click', (event) => {
    if (props.blocked) return
    const target = event.target as Element | null
    if (!target?.closest) return
    if (target.closest('a')) return
    const image = target.closest('img')
    if (image) {
      event.preventDefault()
      const imageElement = image as HTMLImageElement
      emit('image', {
        src: imageElement.currentSrc || imageElement.getAttribute('src') || '',
        alt: imageElement.getAttribute('alt') ?? '',
      })
      return
    }
    if (!props.navigation.clickZones) return
    const selection = doc.defaultView?.getSelection()
    if (selection && !selection.isCollapsed && selection.toString().length > 0) return
    const win = doc.defaultView
    if (!win) return
    const width = win.innerWidth
    if (width <= 0) return
    const x = event.clientX
    if (x < width / 3) void prevPage()
    else if (x > (width * 2) / 3) void nextPage()
  })
}

async function initView(): Promise<void> {
  const host = hostRef.value
  if (!host) return
  try {
    await ensureFoliateView()
    const file = await openEpubFile(props.resourceUri)
    if (disposed) {
      await file.close()
      return
    }
    opened = file
    const element = document.createElement('foliate-view') as FoliateViewElement
    element.className = 'fp-foliate-view'
    view = element
    host.appendChild(element)

    element.addEventListener('external-link', (event) => {
      event.preventDefault()
      const href = (event as CustomEvent<{ href?: string }>).detail?.href
      if (href) emit('external', href)
    })
    let gotRelocate = false
    element.addEventListener('relocate', (event) => {
      gotRelocate = true
      emitStatusFromLocation((event as CustomEvent<FoliateRelocateDetail>).detail)
      emitHistory()
    })
    element.addEventListener('load', (event) => {
      const detail = (event as CustomEvent<FoliateLoadDetail>).detail
      if (detail?.doc) attachDocumentListeners(detail.doc)
    })
    element.history.addEventListener('index-change', emitHistory)

    await element.open(file.book)
    if (disposed) return
    chapterRanges.value = buildChapterRanges(file.book as unknown as EpubBookLike)
    emit('toc', toToc(file.book.toc))
    applyLayout()
    applyStyles()
    emitHistory()

    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver(() => applyLayout())
      resizeObserver.observe(host)
    }

    const lastLocation =
      props.initialLocation?.type === 'epub' && props.initialLocation.cfi
        ? props.initialLocation.cfi
        : undefined
    try {
      await element.init({
        lastLocation,
        showTextStart: !lastLocation,
      })
    } catch {
      await element.init({ showTextStart: true })
    }
    if (disposed) return
    if (!gotRelocate) emitStatusFromLocation(element.lastLocation)
    applyLayout()
    addEventListener('resize', applyLayout)
    loading.value = false
    emitHistory()
  } catch (error) {
    if (disposed) return
    loading.value = false
    if (error instanceof EngineError) {
      emit('error', { code: error.code })
    } else {
      emit('error', { message: error instanceof Error ? error.message : String(error) })
    }
  }
}

async function nextPage(): Promise<void> {
  if (!view) return
  await view.next()
}

async function prevPage(): Promise<void> {
  if (!view) return
  await view.prev()
}

async function goToHref(href: string): Promise<void> {
  if (!view || !href) return
  await view.goTo(href)
}

async function seekFraction(fraction: number): Promise<void> {
  if (!view) return
  await view.goToFraction(clampFraction(fraction))
}

interface FoliateSearchExcerpt {
  pre?: unknown
  match?: unknown
  post?: unknown
}

interface FoliateSearchSubitem {
  cfi?: unknown
  excerpt?: FoliateSearchExcerpt
}

interface FoliateSearchItem extends FoliateSearchSubitem {
  label?: unknown
  subitems?: FoliateSearchSubitem[]
}

function toSearchMatch(item: FoliateSearchSubitem, section: string | undefined, fallback: string): SearchMatch | undefined {
  if (typeof item.cfi !== 'string' || !item.cfi) return undefined
  const excerpt = item.excerpt ?? {}
  return {
    cfi: item.cfi,
    section,
    pre: typeof excerpt.pre === 'string' ? excerpt.pre : '',
    match: typeof excerpt.match === 'string' ? excerpt.match : fallback,
    post: typeof excerpt.post === 'string' ? excerpt.post : '',
  }
}

async function search(query: string): Promise<SearchMatch[]> {
  const trimmed = query.trim()
  if (!view || !trimmed || !view.search) return []
  const results: SearchMatch[] = []
  try {
    for await (const raw of view.search({ query: trimmed })) {
      if (!raw || typeof raw !== 'object') continue
      const item = raw as FoliateSearchItem
      const section = typeof item.label === 'string' && item.label.trim() ? item.label.trim() : undefined
      const list = Array.isArray(item.subitems) ? item.subitems : [item]
      for (const subitem of list) {
        const match = toSearchMatch(subitem, section, trimmed)
        if (match) results.push(match)
        if (results.length >= 200) break
      }
      if (results.length >= 200) break
    }
  } catch (error) {
    console.error('FishPane: EPUB search failed', error)
  }
  return results
}

async function goToSearchMatch(match: SearchMatch): Promise<void> {
  if (!view || !match.cfi) return
  await view.goTo(match.cfi)
}

function clearSearch(): void {
  try {
    view?.clearSearch?.()
  } catch {
    // 忽略清理错误
  }
}

async function applyLocation(location: BookLocation): Promise<void> {
  if (!view || location.type !== 'epub' || !location.cfi) return
  const resolved = view.resolveNavigation(location.cfi)
  if (!resolved) return
  await view.goTo(resolved)
}

async function goBack(): Promise<void> {
  if (!view) return
  view.history.back()
  emitHistory()
}

async function goForward(): Promise<void> {
  if (!view) return
  view.history.forward()
  emitHistory()
}

watch(
  () => props.appearance,
  () => {
    applyLayout()
    applyStyles()
  },
  { deep: true },
)

watch(
  () => props.flow,
  () => applyLayout(),
)

onMounted(() => {
  void nextTick().then(initView)
})

onBeforeUnmount(() => {
  disposed = true
  removeEventListener('resize', applyLayout)
  resizeObserver?.disconnect()
  resizeObserver = undefined
  if (view) {
    try {
      view.close()
      view.remove()
    } catch {
      // ignore cleanup failures
    }
    view = undefined
  }
  const file = opened
  opened = undefined
  if (file) void file.close().catch(() => {})
})

defineExpose({
  nextPage,
  prevPage,
  goToHref,
  seekFraction,
  applyLocation,
  search,
  goToSearchMatch,
  clearSearch,
  goBack,
  goForward,
})
</script>

<template>
  <div class="fp-reader fp-reader--epub" :class="[`fp-reader--${flow}`]">
    <div ref="hostRef" class="fp-epub-host"></div>
    <div v-if="loading" class="fp-state fp-epub-loading">
      <div class="fp-spinner" aria-hidden="true"></div>
      <p>{{ t('loading') }}</p>
    </div>
  </div>
</template>
