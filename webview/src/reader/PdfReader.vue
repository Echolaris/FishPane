<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, shallowRef, watch } from 'vue'
import type { BookDescriptor, BookLocation, TocItem } from '../../../src/shared/bookTypes'
import { flattenToc } from '../../../src/shared/bookTypes'
import type { AppearanceSettings, FlowMode, NavigationSettings } from '../../../src/shared/configuration'
import type { FishPaneErrorCode } from '../../../src/shared/errors'
import type { UiLanguage } from '../../../src/shared/protocol'
import type { PDFDocumentProxy, PageViewport, RenderTask } from 'pdfjs-dist'
import { EngineError } from '../engines/errors'
import {
  getPdfToc,
  loadPdfDocument,
  makePdfLocation,
  normalizePdfLocation,
  parsePdfHref,
  pdfLocationFromFraction,
} from '../engines/pdf'
import type { OpenedPdf } from '../engines/pdf'
import type { FlowStatus } from '../engines/types'
import { createTranslator } from '../i18n'

type ZoomMode = 'auto' | 'fit-width' | 'fit-page' | number

interface PageMetric {
  width: number
  height: number
}

interface TextLayerHandle {
  render(): Promise<void>
  cancel?(): void
}

interface PageRenderState {
  token: number
  cancelled: boolean
  task?: RenderTask
  textLayer?: TextLayerHandle
}

const props = defineProps<{
  book: BookDescriptor
  resourceUri: string
  flow: FlowMode
  appearance: AppearanceSettings
  navigation: NavigationSettings
  language: UiLanguage
  initialLocation?: BookLocation
  dive: boolean
  blocked: boolean
}>()

const emit = defineEmits<{
  (event: 'status', status: FlowStatus): void
  (event: 'history', state: { canBack: boolean; canForward: boolean }): void
  (event: 'exit-dive'): void
  (event: 'toc', items: TocItem[]): void
  (event: 'error', payload: { code?: FishPaneErrorCode; message?: string }): void
}>()

const PAGE_GAP = 16
const viewportRef = ref<HTMLElement>()
const loading = ref(true)
const loadProgress = ref(0)
const pdfDoc = shallowRef<PDFDocumentProxy>()
const pageCount = ref(0)
const pageMetrics = reactive<Record<number, PageMetric>>({})
const layout = reactive({ width: 320, height: 480, margin: 16 })
const currentPage = ref(1)
const currentOffset = ref(0)
const scrolledVisible = ref<Set<number>>(new Set([1]))
const pageErrors = reactive(new Set<number>())
const zoomMode = ref<ZoomMode>('auto')
const localToc = ref<TocItem[]>([])
const lastLocation = ref<BookLocation | undefined>(undefined)
const t = computed(() => createTranslator(props.language))

const history: BookLocation[] = []
let historyPos = -1
let opened: OpenedPdf | undefined
let disposed = false
let loadToken = 0
let resizeObserver: ResizeObserver | undefined
let intersectionObserver: IntersectionObserver | undefined
let scrollRaf = 0
let resizeRaf = 0
let wheelAccum = 0
let wheelDir = 0
let lastWheelTime = 0
let renderSeq = 0
let pdfModulePromise: Promise<typeof import('pdfjs-dist')> | undefined
const renderStates = new Map<number, PageRenderState>()
const renderedPages = new Set<number>()

function loadPdfModule(): Promise<typeof import('pdfjs-dist')> {
  if (!pdfModulePromise) pdfModulePromise = import('pdfjs-dist')
  return pdfModulePromise
}

function clampPage(page: number): number {
  const pages = Math.max(1, pageCount.value)
  if (!Number.isFinite(page)) return 1
  return Math.min(pages, Math.max(1, Math.round(page)))
}

function clampOffset(offset: number): number {
  if (!Number.isFinite(offset)) return 0
  return Math.min(1, Math.max(0, offset))
}

const baseMetric = computed<PageMetric>(() => pageMetrics[1] ?? { width: 612, height: 792 })
const pageNumbers = computed<number[]>(() => Array.from({ length: pageCount.value }, (_value, index) => index + 1))
const effectiveZoom = computed<Exclude<ZoomMode, 'auto'>>(() => {
  if (zoomMode.value === 'auto') return props.flow === 'paginated' ? 'fit-page' : 'fit-width'
  return zoomMode.value
})
const displayedPages = computed<number[]>(() => {
  if (pageCount.value <= 0) return []
  if (props.flow === 'paginated') return [clampPage(currentPage.value)]
  return Array.from(scrolledVisible.value).sort((a, b) => a - b)
})
const templatePages = computed<number[]>(() =>
  props.flow === 'paginated' ? displayedPages.value : pageNumbers.value,
)
const zoomLabel = computed(() => {
  const mode = effectiveZoom.value
  if (mode === 'fit-width') return t.value('pdf.fitWidth')
  if (mode === 'fit-page') return t.value('pdf.fitPage')
  return `${Math.round(mode * 100)}%`
})
const pagesStyle = computed(() => ({
  padding: `${layout.margin}px`,
  gap: `${PAGE_GAP}px`,
}))
const loadingPercent = computed(() => (loadProgress.value > 0 ? `${Math.min(99, Math.round(loadProgress.value * 100))}%` : ''))

function metricFor(page: number): PageMetric {
  return pageMetrics[page] ?? baseMetric.value
}

function scaleFor(page: number): number {
  const metric = metricFor(page)
  const mode = effectiveZoom.value
  if (typeof mode === 'number') return Math.max(0.15, Math.min(5, mode))
  const availableWidth = Math.max(80, layout.width - layout.margin * 2)
  const availableHeight = Math.max(80, layout.height - layout.margin * 2)
  if (mode === 'fit-width') return Math.max(0.15, availableWidth / metric.width)
  return Math.max(0.15, Math.min(availableWidth / metric.width, availableHeight / metric.height))
}

function pageStyleFor(page: number): Record<string, string> {
  const metric = metricFor(page)
  const scale = scaleFor(page)
  return {
    width: `${metric.width * scale}px`,
    height: `${metric.height * scale}px`,
  }
}

function pageElement(page: number): HTMLElement | undefined {
  return viewportRef.value?.querySelector<HTMLElement>(`.fp-pdf-page[data-page="${page}"]`) ?? undefined
}

function measureLayout(): void {
  const viewport = viewportRef.value
  const width = viewport?.clientWidth || 320
  const height = viewport?.clientHeight || 480
  const margin = Math.min(props.appearance.pageMargin, Math.max(8, Math.floor(Math.min(width, height) * 0.055)))
  layout.width = width
  layout.height = height
  layout.margin = margin
}

function currentChapter(page: number): string | undefined {
  let current: string | undefined
  for (const { item } of flattenToc(localToc.value)) {
    const target = parsePdfHref(item.href)
    if (target !== undefined && target <= page) current = item.label
  }
  return current ?? props.book.title
}

function emitStatus(location: BookLocation): void {
  if (pageCount.value <= 0) return
  const status: FlowStatus = {
    location,
    fraction: location.fraction,
    chapter: currentChapter(location.page),
    page: location.page,
    pages: pageCount.value,
    atStart: location.page === 1 && location.offset <= 0.001,
    atEnd: location.page === pageCount.value && (location.offset >= 0.999 || pageCount.value === 1),
  }
  emit('status', status)
}

function setCurrent(location: BookLocation, emitStatusEvent = true): void {
  currentPage.value = location.page
  currentOffset.value = location.offset
  lastLocation.value = location
  if (emitStatusEvent) emitStatus(location)
}

function sameLocation(a: BookLocation | undefined, b: BookLocation | undefined): boolean {
  if (!a || !b || a.type !== 'pdf' || b.type !== 'pdf') return a === b
  return a.page === b.page && Math.abs(a.offset - b.offset) < 0.005
}

function emitHistory(): void {
  emit('history', {
    canBack: historyPos > 0,
    canForward: historyPos >= 0 && historyPos < history.length - 1,
  })
}

function pushHistoryPoint(point: BookLocation | undefined): void {
  if (!point || point.type !== 'pdf') return
  const top = historyPos >= 0 ? history[historyPos] : undefined
  if (sameLocation(top, point)) return
  if (historyPos < history.length - 1) history.splice(historyPos + 1)
  history.push(point)
  historyPos = history.length - 1
  emitHistory()
}

function initHistory(): void {
  if (history.length === 0 && lastLocation.value) {
    history.push(lastLocation.value)
    historyPos = 0
    emitHistory()
  }
}

function locationFromViewport(): BookLocation | undefined {
  const viewport = viewportRef.value
  if (!viewport || pageCount.value <= 0) return undefined
  const viewportRect = viewport.getBoundingClientRect()
  const point = viewportRect.top + layout.margin
  const maxScroll = Math.max(0, viewport.scrollHeight - viewport.clientHeight)
  if (viewport.scrollTop <= 0.5) return makePdfLocation(1, 0, pageCount.value)
  if (maxScroll > 0 && viewport.scrollTop >= maxScroll - 1) {
    return makePdfLocation(pageCount.value, 1, pageCount.value)
  }
  const pages = viewport.querySelectorAll<HTMLElement>('.fp-pdf-page')
  let first: HTMLElement | undefined
  let lastAbove: { page: number; rect: DOMRect } | undefined
  for (const element of pages) {
    if (!first) first = element
    const page = Number(element.dataset.page)
    if (!Number.isFinite(page)) continue
    const rect = element.getBoundingClientRect()
    if (rect.top <= point) lastAbove = { page, rect }
    if (rect.bottom > point && rect.top <= point) {
      const offset = clampOffset((point - rect.top) / Math.max(1, rect.height))
      return makePdfLocation(page, offset, pageCount.value)
    }
  }
  if (lastAbove) {
    return makePdfLocation(
      lastAbove.page,
      clampOffset((point - lastAbove.rect.top) / Math.max(1, lastAbove.rect.height)),
      pageCount.value,
    )
  }
  if (first) {
    return makePdfLocation(Number(first.dataset.page) || 1, 0, pageCount.value)
  }
  return undefined
}

function syncLocationFromScroll(): void {
  const location = locationFromViewport()
  if (!location) return
  if (lastLocation.value && lastLocation.value.type === 'pdf'
    && lastLocation.value.page === location.page
    && Math.abs(lastLocation.value.offset - location.offset) < 0.0005) {
    return
  }
  setCurrent(location, true)
}

function fallbackVisibleFromViewport(): Set<number> {
  const viewport = viewportRef.value
  const visible = new Set<number>()
  if (!viewport) return visible
  const rect = viewport.getBoundingClientRect()
  const buffer = rect.height
  for (const element of viewport.querySelectorAll<HTMLElement>('.fp-pdf-page')) {
    const page = Number(element.dataset.page)
    if (!Number.isFinite(page)) continue
    const pageRect = element.getBoundingClientRect()
    if (pageRect.bottom >= rect.top - buffer && pageRect.top <= rect.bottom + buffer) visible.add(page)
  }
  if (visible.size === 0) visible.add(clampPage(currentPage.value))
  return visible
}

function setupObserver(): void {
  intersectionObserver?.disconnect()
  intersectionObserver = undefined
  if (props.flow !== 'scrolled' || loading.value || typeof IntersectionObserver === 'undefined') return
  const viewport = viewportRef.value
  if (!viewport) return
  const intersecting = new Set<number>()
  const observer = new IntersectionObserver(
    (entries) => {
      let changed = false
      for (const entry of entries) {
        const page = Number((entry.target as HTMLElement).dataset.page)
        if (!Number.isFinite(page)) continue
        if (entry.isIntersecting) {
          if (!intersecting.has(page)) {
            intersecting.add(page)
            changed = true
          }
        } else if (intersecting.delete(page)) {
          changed = true
        }
      }
      if (!changed) return
      const next = new Set(intersecting)
      if (next.size === 0) next.add(clampPage(currentPage.value))
      scrolledVisible.value = next
    },
    { root: viewport, rootMargin: '100% 0px' },
  )
  intersectionObserver = observer
  for (const element of viewport.querySelectorAll<HTMLElement>('.fp-pdf-page')) observer.observe(element)
}

function cancelPage(page: number): void {
  const state = renderStates.get(page)
  if (!state) return
  state.cancelled = true
  try {
    state.task?.cancel()
  } catch {
    // 忽略取消错误
  }
  try {
    state.textLayer?.cancel?.()
  } catch {
    // 忽略取消错误
  }
  renderStates.delete(page)
}

function cleanupPage(page: number): void {
  cancelPage(page)
  renderedPages.delete(page)
  pageErrors.delete(page)
  const element = pageElement(page)
  const canvas = element?.querySelector('canvas')
  if (canvas) {
    canvas.width = 0
    canvas.height = 0
  }
  const textLayer = element?.querySelector<HTMLElement>('.fp-pdf-text-layer')
  if (textLayer) textLayer.replaceChildren()
}

async function ensurePageMetric(page: number): Promise<void> {
  const pdf = pdfDoc.value
  if (!pdf || pageMetrics[page]) return
  try {
    const proxy = await pdf.getPage(page)
    if (disposed) return
    const viewport = proxy.getViewport({ scale: 1 })
    pageMetrics[page] = { width: viewport.width, height: viewport.height }
  } catch {
    // 页面渲染阶段会再次报告错误
  }
}

async function renderPage(page: number): Promise<void> {
  const pdf = pdfDoc.value
  if (!pdf || disposed || loading.value) return
  const element = pageElement(page)
  const canvas = element?.querySelector<HTMLCanvasElement>('canvas')
  const textContainer = element?.querySelector<HTMLDivElement>('.fp-pdf-text-layer')
  if (!element || !canvas || !textContainer) return

  cancelPage(page)
  const state: PageRenderState = { token: ++renderSeq, cancelled: false }
  renderStates.set(page, state)

  try {
    const proxy = await pdf.getPage(page)
    if (state.cancelled || disposed || !renderedPages.has(page)) return
    const base = proxy.getViewport({ scale: 1 })
    const existing = pageMetrics[page]
    if (!existing || Math.abs(existing.width - base.width) > 0.5 || Math.abs(existing.height - base.height) > 0.5) {
      pageMetrics[page] = { width: base.width, height: base.height }
    }
    const viewport = proxy.getViewport({ scale: scaleFor(page) })
    if (state.cancelled || disposed) return
    const pixelRatio = Math.max(1, Math.min(2.5, window.devicePixelRatio || 1))
    canvas.width = Math.max(1, Math.round(viewport.width * pixelRatio))
    canvas.height = Math.max(1, Math.round(viewport.height * pixelRatio))
    canvas.style.width = `${viewport.width}px`
    canvas.style.height = `${viewport.height}px`
    const task = proxy.render({
      canvas,
      viewport,
      ...(pixelRatio !== 1 ? { transform: [pixelRatio, 0, 0, pixelRatio, 0, 0] } : {}),
    })
    state.task = task
    await task.promise
    if (state.cancelled || disposed || !renderedPages.has(page)) return

    textContainer.replaceChildren()
    textContainer.style.setProperty('--total-scale-factor', String(viewport.scale))
    textContainer.style.setProperty('--scale-round-x', '1px')
    textContainer.style.setProperty('--scale-round-y', '1px')
    textContainer.style.width = `${viewport.width}px`
    textContainer.style.height = `${viewport.height}px`
    try {
      const { TextLayer } = await loadPdfModule()
      if (state.cancelled || disposed || !renderedPages.has(page)) return
      const textLayer = new TextLayer({
        textContentSource: proxy.streamTextContent(),
        container: textContainer,
        viewport: viewport as PageViewport,
      })
      state.textLayer = textLayer
      await textLayer.render()
      if (state.cancelled || disposed) return
    } catch (textError) {
      if (state.cancelled || disposed) return
      const name = textError && typeof textError === 'object' ? (textError as { name?: string }).name : undefined
      if (name === 'AbortException' || name === 'RenderingCancelledException') return
      textContainer.replaceChildren()
    }
    pageErrors.delete(page)
  } catch (error) {
    if (state.cancelled || disposed) return
    const name = error && typeof error === 'object' ? (error as { name?: string }).name : undefined
    if (name === 'RenderingCancelledException' || name === 'AbortException') return
    pageErrors.add(page)
  } finally {
    if (renderStates.get(page) === state && !state.cancelled) {
      state.task = undefined
    }
  }
}

async function syncRenderedPages(force = false): Promise<void> {
  if (!pdfDoc.value || loading.value || disposed) return
  await nextTick()
  if (!pdfDoc.value || loading.value || disposed) return
  const desired = new Set(displayedPages.value)
  if (force) {
    for (const page of Array.from(renderStates.keys())) cancelPage(page)
    for (const page of Array.from(renderedPages)) cleanupPage(page)
    renderedPages.clear()
    pageErrors.clear()
  } else {
    for (const page of Array.from(renderedPages)) {
      if (!desired.has(page)) cleanupPage(page)
    }
  }
  for (const page of desired) {
    if (!force && renderedPages.has(page)) continue
    renderedPages.add(page)
    pageErrors.delete(page)
    void renderPage(page)
  }
}

async function goToLocation(location: BookLocation, emitStatusEvent = true): Promise<void> {
  if (pageCount.value <= 0) return
  const normalized = normalizePdfLocation(location, pageCount.value)
  if (props.flow === 'paginated') {
    const pageLocation = makePdfLocation(normalized.page, 0, pageCount.value)
    await ensurePageMetric(pageLocation.page)
    setCurrent(pageLocation, emitStatusEvent)
    return
  }
  await ensurePageMetric(normalized.page)
  await nextTick()
  if (disposed) return
  const viewport = viewportRef.value
  const element = pageElement(normalized.page)
  if (!viewport || !element) {
    setCurrent(normalized, emitStatusEvent)
    return
  }
  const viewportRect = viewport.getBoundingClientRect()
  const elementRect = element.getBoundingClientRect()
  const targetTop =
    viewport.scrollTop + (elementRect.top - viewportRect.top) + normalized.offset * elementRect.height - layout.margin
  viewport.scrollTop = Math.max(0, targetTop)
  setCurrent(normalized, emitStatusEvent)
}

async function nextPage(): Promise<void> {
  const viewport = viewportRef.value
  if (!viewport || loading.value) return
  if (props.flow === 'paginated') {
    if (currentPage.value >= pageCount.value) return
    await goToLocation(makePdfLocation(currentPage.value + 1, 0, pageCount.value), true)
    return
  }
  const max = viewport.scrollHeight - viewport.clientHeight
  if (viewport.scrollTop >= max - 1) return
  viewport.scrollBy({ top: Math.max(40, Math.round(viewport.clientHeight * 0.86)), behavior: 'auto' })
}

async function prevPage(): Promise<void> {
  const viewport = viewportRef.value
  if (!viewport || loading.value) return
  if (props.flow === 'paginated') {
    if (currentPage.value <= 1) return
    await goToLocation(makePdfLocation(currentPage.value - 1, 0, pageCount.value), true)
    return
  }
  if (viewport.scrollTop <= 1) return
  viewport.scrollBy({ top: -Math.max(40, Math.round(viewport.clientHeight * 0.86)), behavior: 'auto' })
}

async function jumpToLocation(location: BookLocation): Promise<void> {
  if (!pdfDoc.value) return
  const target = normalizePdfLocation(location, pageCount.value)
  if (lastLocation.value) pushHistoryPoint(lastLocation.value)
  await goToLocation(target, true)
  if (lastLocation.value) pushHistoryPoint(lastLocation.value)
}

async function goToHref(href: string): Promise<void> {
  const page = parsePdfHref(href)
  if (page === undefined || pageCount.value <= 0) return
  await jumpToLocation(makePdfLocation(page, 0, pageCount.value))
}

async function seekFraction(fraction: number): Promise<void> {
  if (pageCount.value <= 0) return
  await jumpToLocation(pdfLocationFromFraction(fraction, pageCount.value))
}

async function applyLocation(location: BookLocation): Promise<void> {
  if (location.type !== 'pdf') return
  await goToLocation(location, true)
}

async function goBack(): Promise<void> {
  if (historyPos <= 0) return
  historyPos -= 1
  const target = history[historyPos]
  if (!target) return
  await goToLocation(target, true)
  emitHistory()
}

async function goForward(): Promise<void> {
  if (historyPos < 0 || historyPos >= history.length - 1) return
  historyPos += 1
  const target = history[historyPos]
  if (!target) return
  await goToLocation(target, true)
  emitHistory()
}

function currentAnchor(): BookLocation {
  if (lastLocation.value && lastLocation.value.type === 'pdf') return lastLocation.value
  return makePdfLocation(currentPage.value, currentOffset.value, Math.max(1, pageCount.value))
}

function setZoomMode(next: ZoomMode): void {
  if (loading.value || !pdfDoc.value) return
  const anchor = currentAnchor()
  zoomMode.value = next
  void relayout(anchor)
}

function stepZoom(delta: number): void {
  if (loading.value || !pdfDoc.value) return
  const anchor = currentAnchor()
  const current = scaleFor(anchor.type === 'pdf' ? anchor.page : 1)
  const next = Math.max(0.25, Math.min(4, Math.round((current + delta) * 100) / 100))
  zoomMode.value = next
  void relayout(anchor)
}

function zoomIn(): void {
  stepZoom(0.1)
}

function zoomOut(): void {
  stepZoom(-0.1)
}

async function relayout(anchor?: BookLocation): Promise<void> {
  if (!pdfDoc.value || loading.value || disposed) return
  const target = anchor && anchor.type === 'pdf'
    ? normalizePdfLocation(anchor, pageCount.value)
    : currentAnchor()
  measureLayout()
  if (props.flow === 'scrolled') {
    scrolledVisible.value = new Set([clampPage(target.page)])
  } else {
    intersectionObserver?.disconnect()
    intersectionObserver = undefined
  }
  await nextTick()
  if (disposed || !pdfDoc.value) return
  if (props.flow === 'scrolled') setupObserver()
  await syncRenderedPages(true)
  if (disposed) return
  await goToLocation(target, true)
}

function onScroll(): void {
  if (loading.value || props.flow !== 'scrolled' || scrollRaf) return
  scrollRaf = requestAnimationFrame(() => {
    scrollRaf = 0
    if (loading.value || props.flow !== 'scrolled' || disposed) return
    syncLocationFromScroll()
    if (typeof IntersectionObserver === 'undefined') {
      const next = fallbackVisibleFromViewport()
      const previous = scrolledVisible.value
      if (next.size !== previous.size || Array.from(next).some((page) => !previous.has(page))) {
        scrolledVisible.value = next
      }
    }
  })
}

function onWheel(event: WheelEvent): void {
  if (props.blocked || props.dive || props.flow !== 'paginated') return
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
}

function onContentClick(event: MouseEvent): void {
  if (props.blocked || props.dive) return
  if (!props.navigation.clickZones) return
  const selection = window.getSelection()
  if (selection && !selection.isCollapsed && selection.toString().length > 0) return
  const viewport = viewportRef.value
  if (!viewport) return
  const rect = viewport.getBoundingClientRect()
  if (rect.width <= 0) return
  const x = event.clientX - rect.left
  if (x < rect.width / 3) void prevPage()
  else if (x > (rect.width * 2) / 3) void nextPage()
}

async function initDocument(): Promise<void> {
  const token = ++loadToken
  loading.value = true
  loadProgress.value = 0
  try {
    const loaded = await loadPdfDocument(props.resourceUri, (progress) => {
      if (!disposed && token === loadToken) loadProgress.value = progress
    })
    if (disposed || token !== loadToken) {
      await loaded.destroy()
      return
    }
    opened = loaded
    pdfDoc.value = loaded.pdf
    pageCount.value = loaded.pdf.numPages
    if (pageCount.value <= 0) throw new EngineError('PDF_INVALID')

    const toc = await getPdfToc(loaded.pdf).catch(() => [])
    if (disposed || token !== loadToken) return
    localToc.value = toc
    emit('toc', toc)

    const first = await loaded.pdf.getPage(1)
    if (disposed || token !== loadToken) return
    const firstViewport = first.getViewport({ scale: 1 })
    pageMetrics[1] = { width: firstViewport.width, height: firstViewport.height }

    const initial =
      props.initialLocation?.type === 'pdf'
        ? normalizePdfLocation(props.initialLocation, pageCount.value)
        : makePdfLocation(1, 0, pageCount.value)
    currentPage.value = initial.page
    currentOffset.value = initial.offset
    lastLocation.value = initial
    scrolledVisible.value = new Set([clampPage(initial.page)])
    loading.value = false
    await nextTick()
    if (disposed || token !== loadToken) return
    measureLayout()
    await relayout(initial)
    if (disposed || token !== loadToken) return
    initHistory()
  } catch (error) {
    if (disposed || token !== loadToken) return
    loading.value = false
    if (error instanceof EngineError) {
      emit('error', { code: error.code })
    } else {
      emit('error', { message: error instanceof Error ? error.message : String(error) })
    }
  }
}

watch(displayedPages, () => {
  void syncRenderedPages()
})

watch(
  () => props.flow,
  async () => {
    if (loading.value || !pdfDoc.value) return
    await relayout(currentAnchor())
  },
)

watch(
  () => props.appearance.pageMargin,
  async () => {
    if (loading.value || !pdfDoc.value) return
    const anchor = currentAnchor()
    await nextTick()
    await relayout(anchor)
  },
)

onMounted(() => {
  const viewport = viewportRef.value
  if (viewport) viewport.addEventListener('wheel', onWheel, { passive: false })
  if (typeof ResizeObserver !== 'undefined' && viewport) {
    resizeObserver = new ResizeObserver(() => {
      if (loading.value || disposed || resizeRaf) return
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = 0
        if (loading.value || disposed) return
        const anchor = currentAnchor()
        void relayout(anchor)
      })
    })
    resizeObserver.observe(viewport)
  }
  void initDocument()
})

onBeforeUnmount(() => {
  disposed = true
  loadToken += 1
  viewportRef.value?.removeEventListener('wheel', onWheel)
  resizeObserver?.disconnect()
  resizeObserver = undefined
  intersectionObserver?.disconnect()
  intersectionObserver = undefined
  if (scrollRaf) cancelAnimationFrame(scrollRaf)
  if (resizeRaf) cancelAnimationFrame(resizeRaf)
  for (const page of Array.from(renderStates.keys())) cancelPage(page)
  renderedPages.clear()
  pageErrors.clear()
  const current = opened
  opened = undefined
  pdfDoc.value = undefined
  if (current) void current.destroy().catch(() => {})
})

defineExpose({
  nextPage,
  prevPage,
  goToHref,
  seekFraction,
  applyLocation,
  goBack,
  goForward,
})
</script>

<template>
  <div class="fp-reader fp-reader--pdf" :class="[`fp-reader--${flow}`, { 'is-dive': dive }]">
    <div v-if="loading" class="fp-state fp-pdf-loading">
      <div class="fp-spinner" aria-hidden="true"></div>
      <p>{{ t('loading') }} <span v-if="loadingPercent" class="fp-pdf-progress">{{ loadingPercent }}</span></p>
    </div>
    <div
      v-show="!loading"
      ref="viewportRef"
      class="fp-pdf-viewport"
      tabindex="0"
      role="region"
      :aria-label="t('appName')"
      @scroll.passive="onScroll"
      @click="onContentClick"
    >
      <div class="fp-pdf-pages" :style="pagesStyle">
        <div
          v-for="page in templatePages"
          :key="page"
          class="fp-pdf-page"
          :data-page="page"
          :style="pageStyleFor(page)"
        >
          <canvas class="fp-pdf-canvas" />
          <div class="fp-pdf-text-layer"></div>
          <div v-if="pageErrors.has(page)" class="fp-pdf-page-error">{{ t('pdf.pageError') }}</div>
        </div>
      </div>
    </div>
    <div v-if="!loading" class="fp-pdf-controls" @click.stop>
      <button
        class="fp-pdf-control"
        type="button"
        :title="t('pdf.zoomOut')"
        :aria-label="t('pdf.zoomOut')"
        @click="zoomOut"
      >−</button>
      <span class="fp-pdf-zoom">{{ zoomLabel }}</span>
      <button
        class="fp-pdf-control"
        type="button"
        :title="t('pdf.zoomIn')"
        :aria-label="t('pdf.zoomIn')"
        @click="zoomIn"
      >+</button>
      <button
        class="fp-pdf-control fp-pdf-control--text"
        :class="{ 'is-active': effectiveZoom === 'fit-width' }"
        type="button"
        :title="t('pdf.fitWidth')"
        @click="setZoomMode('fit-width')"
      >{{ t('pdf.fitWidth') }}</button>
      <button
        class="fp-pdf-control fp-pdf-control--text"
        :class="{ 'is-active': effectiveZoom === 'fit-page' }"
        type="button"
        :title="t('pdf.fitPage')"
        @click="setZoomMode('fit-page')"
      >{{ t('pdf.fitPage') }}</button>
    </div>
    <div
      v-if="dive"
      class="fp-dive-overlay"
      role="button"
      tabindex="-1"
      :aria-label="t('dive.label')"
      :title="t('dive.label')"
      @click="$emit('exit-dive')"
    />
  </div>
</template>
