<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import type { BookLocation } from '../../../src/shared/bookTypes'
import type { AppearanceSettings, FlowMode, NavigationSettings } from '../../../src/shared/configuration'
import type { UiLanguage } from '../../../src/shared/protocol'
import type { FlowBlock, FlowDocument, FlowStatus, SearchMatch } from '../engines/types'
import { createTranslator } from '../i18n'
import {
  anchorFromFraction,
  anchorFromRange,
  blockElementForRange,
  clampFraction,
  findTextRange,
  fractionFromAnchor,
  normalizeTextAnchor,
} from './anchors'

const props = defineProps<{
  document: FlowDocument
  flow: FlowMode
  appearance: AppearanceSettings
  useDefaultMargin: boolean
  navigation: NavigationSettings
  language: UiLanguage
  initialLocation?: BookLocation
  blocked: boolean
  loadBlocks?: (upToCount: number) => Promise<void>
}>()

const emit = defineEmits<{
  (event: 'status', status: FlowStatus): void
  (event: 'history', state: { canBack: boolean; canForward: boolean }): void
  (event: 'image', payload: { src: string; alt: string }): void
  (event: 'external', url: string): void
}>()

const viewportRef = ref<HTMLElement>()
const flowRef = ref<HTMLElement>()
const currentPage = ref(0)
const pageCount = ref(1)
const lastLocation = ref<BookLocation | undefined>(undefined)
const t = computed(() => createTranslator(props.language))

const layout = reactive({
  width: 0,
  height: 0,
  availableWidth: 0,
  availableHeight: 0,
  flowWidth: 0,
  gap: 0,
  marginX: 24,
  marginY: 24,
})

const viewportStyle = computed(() => ({
  '--fp-pad-x': `${layout.marginX}px`,
  '--fp-pad-y': `${layout.marginY}px`,
  '--fp-page-height': `${layout.availableHeight}px`,
}))

const flowStyle = computed(() => {
  if (props.flow === 'paginated') {
    return {
      width: `${layout.flowWidth}px`,
      height: `${layout.availableHeight}px`,
      columnWidth: `${layout.flowWidth}px`,
      columnGap: `${layout.gap}px`,
      transform: `translateX(-${currentPage.value * layout.availableWidth}px)`,
    }
  }
  return { width: `${layout.flowWidth}px` }
})

const CHUNK_SIZE = 240
const allBlocks = computed(() => props.document.blocks)
const totalBlocks = computed(() => {
  const total = props.document.totalBlocks
  return typeof total === 'number' && total > 0 ? Math.max(total, allBlocks.value.length) : allBlocks.value.length
})
function initialMountedCount(): number {
  const total = totalBlocks.value
  if (total <= CHUNK_SIZE) return total
  const initial =
    props.initialLocation?.type === 'text'
      ? normalizeTextAnchor(props.initialLocation, allBlocks.value, total)
      : undefined
  const block = initial?.block ?? 0
  return Math.min(total, Math.max(CHUNK_SIZE, Math.ceil((block + 1) / CHUNK_SIZE) * CHUNK_SIZE))
}
const mountedCount = ref(Math.min(initialMountedCount(), allBlocks.value.length))
// 保留绝对段号和锚点，只让长 TXT 的三个相邻分块进入布局。
const windowStart = computed(() => props.document.format === 'txt'
  ? Math.max(0, mountedCount.value - 3 * CHUNK_SIZE)
  : 0)
const blocks = computed(() => allBlocks.value.slice(windowStart.value, mountedCount.value))
let navigationId = 0
const hasMoreBlocks = computed(() => mountedCount.value < totalBlocks.value)

let resizeObserver: ResizeObserver | undefined
let resizeRaf = 0
let scrollRaf = 0
let restoredScrollTop: number | undefined
let imageRelayoutTimer: number | undefined
let wheelAccum = 0
let wheelDir = 0
let lastWheelTime = 0
let disposed = false

const history: BookLocation[] = []
let historyPos = -1

function sameLocation(a: BookLocation | undefined, b: BookLocation | undefined): boolean {
  if (!a || !b || a.type !== 'text' || b.type !== 'text') return a === b
  return a.block === b.block && a.offset === b.offset
}

function measureLayout(): void {
  const viewport = viewportRef.value
  if (!viewport) return
  const width = viewport.clientWidth || 320
  const height = viewport.clientHeight || 480
  const settings = props.appearance
  const ratio = props.useDefaultMargin && width < 300 ? 0.04 : 0.055
  const marginX = Math.min(settings.pageMargin, Math.max(6, Math.floor(width * ratio)))
  const marginY = Math.min(settings.pageMargin, Math.max(8, Math.floor(height * 0.055)))
  const availableWidth = Math.max(80, width - marginX * 2)
  const availableHeight = Math.max(80, height - marginY * 2)
  const flowWidth = Math.max(80, Math.min(settings.readingWidth, availableWidth))
  layout.width = width
  layout.height = height
  layout.marginX = marginX
  layout.marginY = marginY
  layout.availableWidth = availableWidth
  layout.availableHeight = availableHeight
  layout.flowWidth = flowWidth
  layout.gap = Math.max(0, availableWidth - flowWidth)
}

function computePageCount(): number {
  const flow = flowRef.value
  if (!flow) return 1
  const step = Math.max(1, layout.availableWidth)
  if (props.flow !== 'paginated') return 1
  const total = flow.scrollWidth
  if (total <= step) return 1
  return Math.max(1, Math.ceil((total + layout.gap - 0.5) / step))
}

function rangeForAnchor(anchor: BookLocation): Range | undefined {
  if (anchor.type !== 'text') return undefined
  const flow = flowRef.value
  if (!flow || allBlocks.value.length === 0) return undefined
  const index = Math.min(allBlocks.value.length - 1, Math.max(0, anchor.block))
  const block = allBlocks.value[index]
  if (!block) return undefined
  const element = flow.querySelector<HTMLElement>(`[data-block-index="${index}"]`)
  if (!element) return undefined
  return findTextRange(element, anchor.offset, block.text.length)
}

function caretRangeAt(x: number, y: number): Range | undefined {
  const doc = document as Document & {
    caretRangeFromPoint?: (px: number, py: number) => Range | null
    caretPositionFromPoint?: (px: number, py: number) => { offsetNode: Node; offset: number } | null
  }
  if (typeof doc.caretRangeFromPoint === 'function') {
    const range = doc.caretRangeFromPoint(x, y)
    if (range) return range
  }
  if (typeof doc.caretPositionFromPoint === 'function') {
    const position = doc.caretPositionFromPoint(x, y)
    if (position) {
      const range = document.createRange()
      range.setStart(position.offsetNode, position.offset)
      range.collapse(true)
      return range
    }
  }
  return undefined
}

function anchorFromViewPoint(): BookLocation | undefined {
  const flow = flowRef.value
  const viewport = viewportRef.value
  if (!flow || !viewport) return undefined
  const flowRect = flow.getBoundingClientRect()
  const viewportRect = viewport.getBoundingClientRect()
  let x: number
  let y: number
  if (props.flow === 'paginated') {
    x = flowRect.left + currentPage.value * layout.availableWidth + 2
    y = viewportRect.top + layout.marginY + 2
  } else {
    x = flowRect.left + 2
    y = viewportRect.top + layout.marginY + 2
  }
  const range = caretRangeAt(x, y)
  if (range) {
    const blockElement = blockElementForRange(range, flow)
    if (blockElement) {
      const blockIndex = Number(blockElement.getAttribute('data-block-index'))
      const block = allBlocks.value[blockIndex]
      if (block) {
        const raw = anchorFromRange(range, blockElement, blockIndex, block.text.length)
        const normalized = normalizeTextAnchor(raw, allBlocks.value, totalBlocks.value)
        if (normalized) return normalized
      }
    }
  }
  const fraction =
    props.flow === 'paginated'
      ? currentPage.value / Math.max(1, pageCount.value)
      : viewport.scrollTop / Math.max(1, viewport.scrollHeight - viewport.clientHeight)
  const absolute = (windowStart.value + fraction * blocks.value.length) / Math.max(1, totalBlocks.value)
  return anchorFromFraction(absolute, allBlocks.value, totalBlocks.value)
}

function currentChapter(anchor: BookLocation): string | undefined {
  if (anchor.type !== 'text') return undefined
  return allBlocks.value[anchor.block]?.chapterTitle ?? props.document.title
}

function chapterFractionFor(anchor: BookLocation): number | undefined {
  if (anchor.type !== 'text') return undefined
  const starts: number[] = []
  for (const item of props.document.toc) {
    const match = /^#block-(\d+)$/.exec(item.href)
    if (match) starts.push(Number(match[1]))
  }
  starts.sort((a, b) => a - b)
  if (starts.length === 0) return undefined
  let start: number | undefined
  let end: number | undefined
  for (const index of starts) {
    if (index <= anchor.block) start = index
    else {
      end = index
      break
    }
  }
  if (start === undefined) return undefined
  const rangeEnd = end ?? totalBlocks.value
  const block = allBlocks.value[anchor.block]
  const ratio = block && block.text.length > 0 ? clampFraction(anchor.offset / block.text.length) : 0
  const span = Math.max(1, rangeEnd - start)
  return clampFraction((anchor.block - start + ratio) / span)
}

function emitStatus(anchor: BookLocation): void {
  const location = normalizeTextAnchor(anchor, allBlocks.value, totalBlocks.value) ?? anchor
  const viewport = viewportRef.value
  const atStart = windowStart.value === 0 && (
    props.flow === 'paginated'
      ? currentPage.value <= 0
      : !viewport || viewport.scrollTop <= 1)
  const atEnd =
    props.flow === 'paginated'
      ? currentPage.value >= pageCount.value - 1 && !hasMoreBlocks.value
      : !viewport || (viewport.scrollTop >= viewport.scrollHeight - viewport.clientHeight - 1 && !hasMoreBlocks.value)
  const status: FlowStatus = {
    location,
    fraction: fractionFromAnchor(location, allBlocks.value, totalBlocks.value),
    chapter: currentChapter(location),
    chapterFraction: chapterFractionFor(location),
    atStart,
    atEnd,
  }
  emit('status', status)
}

function emitHistory(): void {
  emit('history', {
    canBack: historyPos > 0,
    canForward: historyPos >= 0 && historyPos < history.length - 1,
  })
}

function pushHistoryPoint(point: BookLocation | undefined): void {
  if (!point) return
  const top = historyPos >= 0 ? history[historyPos] : undefined
  if (top && sameLocation(top, point)) return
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

function syncLocationFromView(): void {
  const anchor = anchorFromViewPoint()
  if (!anchor) return
  lastLocation.value = anchor
  emitStatus(anchor)
  maybePreloadBlocks()
}

let appendPromise: Promise<boolean> | undefined

async function ensureLoaded(upToBlock: number): Promise<void> {
  const desired = Math.min(totalBlocks.value, Math.max(0, Math.floor(upToBlock)) + 1)
  if (allBlocks.value.length >= desired) return
  if (!props.loadBlocks) return
  try {
    await props.loadBlocks(desired)
  } catch (error) {
    console.error('FishPane: failed to load more text blocks', error)
  }
}

async function appendMoreBlocks(): Promise<boolean> {
  if (appendPromise) return appendPromise
  if (disposed || !hasMoreBlocks.value) return false
  appendPromise = (async () => {
    const id = navigationId
    const loadedBefore = allBlocks.value.length
    const desired = Math.min(totalBlocks.value, mountedCount.value + CHUNK_SIZE)
    if (desired > loadedBefore) {
      if (!props.loadBlocks) return false
      await ensureLoaded(desired - 1)
      if (disposed) return false
    }
    if (id !== navigationId) return false
    const anchor = lastLocation.value
    const loaded = allBlocks.value.length
    const nextMounted = Math.min(totalBlocks.value, mountedCount.value + CHUNK_SIZE, loaded)
    if (nextMounted <= mountedCount.value) return false
    mountedCount.value = nextMounted
    await nextTick()
    if (disposed) return false
    bindImages()
    await relayout(anchor)
    return true
  })().finally(() => {
    appendPromise = undefined
  })
  return appendPromise
}

function prependBlocks(): void {
  if (!windowStart.value || appendPromise || disposed) return
  const anchor = lastLocation.value
  mountedCount.value = Math.max(3 * CHUNK_SIZE, mountedCount.value - CHUNK_SIZE)
  appendPromise = relayout(anchor).then(() => true).finally(() => {
    appendPromise = undefined
  })
}

function maybePreloadBlocks(): void {
  if (disposed || appendPromise) return
  const nearStart = props.flow === 'paginated'
    ? currentPage.value <= 1
    : (viewportRef.value?.scrollTop ?? Infinity) < layout.availableHeight
  if (windowStart.value && nearStart) return prependBlocks()
  if (!hasMoreBlocks.value) return
  if (props.flow === 'paginated') {
    if (currentPage.value >= pageCount.value - 2) void appendMoreBlocks()
    return
  }
  const viewport = viewportRef.value
  if (!viewport) return
  if (viewport.scrollTop + viewport.clientHeight * 2 >= viewport.scrollHeight - 1) {
    void appendMoreBlocks()
  }
}

async function relayout(target?: BookLocation): Promise<void> {
  if (disposed) return
  const viewport = viewportRef.value
  const flow = flowRef.value
  if (!viewport || !flow) return
  const desired =
    target && target.type === 'text' ? normalizeTextAnchor(target, allBlocks.value, totalBlocks.value) : lastLocation.value
  if (desired?.type === 'text' && (desired.block < windowStart.value || desired.block >= mountedCount.value)) {
    mountedCount.value = Math.min(
      totalBlocks.value,
      allBlocks.value.length,
      Math.max(CHUNK_SIZE, Math.ceil((desired.block + 1) / CHUNK_SIZE) * CHUNK_SIZE),
    )
  }
  measureLayout()
  await nextTick()
  if (disposed) return
  if (props.flow === 'paginated') {
    pageCount.value = computePageCount()
    let page = 0
    if (desired) {
      const range = rangeForAnchor(desired)
      if (range) {
        const rangeRect = range.getBoundingClientRect()
        const flowRect = flow.getBoundingClientRect()
        const step = Math.max(1, layout.availableWidth)
        page = Math.floor((rangeRect.left - flowRect.left + 0.5) / step)
      } else {
        page = Math.floor(clampFraction(desired.fraction) * pageCount.value)
      }
    }
    currentPage.value = Math.min(pageCount.value - 1, Math.max(0, page))
    await nextTick()
    if (disposed) return
    if (desired) {
      lastLocation.value = desired
      emitStatus(desired)
    } else {
      syncLocationFromView()
    }
    initHistory()
    maybePreloadBlocks()
    return
  }

  if (desired) {
    const range = rangeForAnchor(desired)
    if (range) {
      const rect = range.getBoundingClientRect()
      const viewportRect = viewport.getBoundingClientRect()
      const top = viewport.scrollTop + (rect.top - viewportRect.top) - layout.marginY - 4
      viewport.scrollTop = Math.max(0, top)
      restoredScrollTop = viewport.scrollTop
    }
    lastLocation.value = desired
    emitStatus(desired)
  } else {
    syncLocationFromView()
  }
  initHistory()
  maybePreloadBlocks()
}

let relayoutRaf = 0
function scheduleRelayout(): void {
  if (disposed || relayoutRaf) return
  relayoutRaf = requestAnimationFrame(() => {
    relayoutRaf = 0
    void relayout(lastLocation.value)
  })
}

async function nextPage(): Promise<void> {
  const viewport = viewportRef.value
  if (!viewport) return
  if (props.flow === 'paginated') {
    if (currentPage.value >= pageCount.value - 1) {
      if (hasMoreBlocks.value) await appendMoreBlocks()
      if (currentPage.value >= pageCount.value - 1) return
    }
    currentPage.value += 1
    await nextTick()
    syncLocationFromView()
    return
  }
  const max = viewport.scrollHeight - viewport.clientHeight
  if (viewport.scrollTop >= max - 1) {
    if (!hasMoreBlocks.value) return
    await appendMoreBlocks()
    if (disposed) return
    const nextMax = viewport.scrollHeight - viewport.clientHeight
    if (viewport.scrollTop >= nextMax - 1) return
  }
  viewport.scrollBy({ top: Math.max(40, Math.round(viewport.clientHeight * 0.86)), behavior: 'auto' })
  syncLocationFromView()
}

async function prevPage(): Promise<void> {
  const viewport = viewportRef.value
  if (!viewport) return
  if (props.flow === 'paginated') {
    if (currentPage.value <= 0) return
    currentPage.value -= 1
    await nextTick()
    syncLocationFromView()
    return
  }
  if (viewport.scrollTop <= 1) return
  viewport.scrollBy({ top: -Math.max(40, Math.round(viewport.clientHeight * 0.86)), behavior: 'auto' })
  syncLocationFromView()
}

async function goToSearchMatch(match: SearchMatch): Promise<void> {
  if (match.block === undefined) return
  await jumpToAnchor(
    { type: 'text', block: match.block, offset: match.offset ?? 0, fraction: 0 },
    true,
  )
}

async function applyLocation(location: BookLocation): Promise<void> {
  if (location.type !== 'text') return
  await jumpToAnchor(location, true)
}

async function jumpToAnchor(raw: BookLocation, addHistory: boolean): Promise<void> {
  if (raw.type !== 'text') return
  const id = ++navigationId
  await ensureLoaded(raw.block)
  if (disposed || id !== navigationId) return
  const normalized = normalizeTextAnchor(raw, allBlocks.value, totalBlocks.value)
  if (!normalized) return
  if (addHistory) pushHistoryPoint(lastLocation.value)
  lastLocation.value = normalized
  await relayout(normalized)
  if (addHistory) pushHistoryPoint(normalized)
}

async function goToHref(href: string): Promise<void> {
  const match = /^#block-(\d+)$/.exec(href)
  if (!match) return
  const index = Number(match[1])
  if (!Number.isFinite(index)) return
  await jumpToAnchor({ type: 'text', block: index, offset: 0, fraction: 0 }, true)
}

async function seekFraction(fraction: number): Promise<void> {
  const target = anchorFromFraction(fraction, allBlocks.value, totalBlocks.value)
  await jumpToAnchor(target, true)
}

async function goBack(): Promise<void> {
  if (historyPos <= 0) return
  navigationId += 1
  historyPos -= 1
  const target = history[historyPos]
  if (!target) return
  lastLocation.value = target
  await relayout(target)
  emitHistory()
}

async function goForward(): Promise<void> {
  if (historyPos < 0 || historyPos >= history.length - 1) return
  navigationId += 1
  historyPos += 1
  const target = history[historyPos]
  if (!target) return
  lastLocation.value = target
  await relayout(target)
  emitHistory()
}

function hasSelection(): boolean {
  const selection = window.getSelection()
  return !!selection && !selection.isCollapsed && selection.toString().length > 0
}

function onContentClick(event: MouseEvent): void {
  if (props.blocked) return
  const target = event.target as HTMLElement | null
  const anchor = target?.closest('a')
  if (anchor) {
    event.preventDefault()
    const href = anchor.getAttribute('href') ?? ''
    if (href.startsWith('#')) {
      void goToHref(href)
    } else if (/^(https?:|mailto:)/i.test(href)) {
      emit('external', href)
    }
    return
  }
  const image = target?.closest('img')
  if (image) {
    event.preventDefault()
    emit('image', { src: image.currentSrc || image.src, alt: image.alt })
    return
  }
  if (!props.navigation.clickZones) return
  if (hasSelection()) return
  const viewport = viewportRef.value
  if (!viewport) return
  const rect = viewport.getBoundingClientRect()
  if (rect.width <= 0) return
  const x = event.clientX - rect.left
  if (x < rect.width / 3) {
    void prevPage()
  } else if (x > (rect.width * 2) / 3) {
    void nextPage()
  }
}

function onScroll(): void {
  // 程序定位产生的滚动事件不能用浮层下的光标位置覆盖精确锚点。
  if (restoredScrollTop !== undefined) {
    const expected = restoredScrollTop
    restoredScrollTop = undefined
    if (viewportRef.value?.scrollTop === expected) return
  }
  if (props.flow !== 'scrolled' || scrollRaf) return
  scrollRaf = requestAnimationFrame(() => {
    scrollRaf = 0
    if (props.flow === 'scrolled') syncLocationFromView()
  })
}

function onWheel(event: WheelEvent): void {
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
}

function onImageLoad(): void {
  if (imageRelayoutTimer !== undefined) window.clearTimeout(imageRelayoutTimer)
  imageRelayoutTimer = window.setTimeout(() => {
    imageRelayoutTimer = undefined
    void relayout(lastLocation.value)
  }, 30)
}

function bindImages(): void {
  const flow = flowRef.value
  if (!flow) return
  let completed = false
  for (const image of Array.from(flow.querySelectorAll('img'))) {
    if (image.dataset.fpBound === '1') continue
    image.dataset.fpBound = '1'
    image.addEventListener('load', onImageLoad, { once: true })
    image.addEventListener('error', onImageLoad, { once: true })
    if (image.complete) completed = true
  }
  if (completed) onImageLoad()
}

watch(
  () => props.document.toc,
  () => {
    if (lastLocation.value) emitStatus(lastLocation.value)
  },
)

watch(
  () => props.appearance,
  async () => {
    await nextTick()
    void relayout(lastLocation.value)
  },
  { deep: true },
)

watch(
  () => props.flow,
  async () => {
    await nextTick()
    void relayout(lastLocation.value)
  },
)

onMounted(async () => {
  const viewport = viewportRef.value
  if (!viewport) return
  viewport.addEventListener('wheel', onWheel, { passive: false })
  if (typeof ResizeObserver !== 'undefined') {
    resizeObserver = new ResizeObserver(() => {
      if (resizeRaf) return
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = 0
        void relayout(lastLocation.value)
      })
    })
    resizeObserver.observe(viewport)
  }
  const initial =
    props.initialLocation && props.initialLocation.type === 'text'
      ? normalizeTextAnchor(props.initialLocation, allBlocks.value, totalBlocks.value)
      : undefined
  lastLocation.value = initial
  await nextTick()
  await relayout(initial)
  bindImages()
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    document.fonts.ready.then(() => {
      if (!disposed) void relayout(lastLocation.value)
    }).catch(() => {})
  }
})

onBeforeUnmount(() => {
  disposed = true
  resizeObserver?.disconnect()
  if (resizeRaf) cancelAnimationFrame(resizeRaf)
  if (scrollRaf) cancelAnimationFrame(scrollRaf)
  if (relayoutRaf) cancelAnimationFrame(relayoutRaf)
  if (imageRelayoutTimer !== undefined) window.clearTimeout(imageRelayoutTimer)
  viewportRef.value?.removeEventListener('wheel', onWheel)
})

defineExpose({
  nextPage,
  prevPage,
  goToHref,
  seekFraction,
  applyLocation,
  goToSearchMatch,
  goBack,
  goForward,
})
</script>

<template>
  <div class="fp-reader" :class="[`fp-reader--${flow}`, `fp-reader--${document.format}`]">
    <div
      ref="viewportRef"
      class="fp-viewport"
      :style="viewportStyle"
      tabindex="0"
      role="region"
      :aria-label="t('appName')"
      @scroll.passive="onScroll"
      @click="onContentClick"
    >
      <div ref="flowRef" class="fp-flow" :style="flowStyle">
        <div
          v-for="block in blocks"
          :key="block.id"
          class="fp-block"
          :class="[`fp-block--${block.kind}`, { 'fp-block--chapter': block.chapterStart }]"
          :data-block-index="block.index"
          v-html="block.html"
        />
      </div>
    </div>
  </div>
</template>
