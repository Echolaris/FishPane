<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import type { TocItem } from '../../../src/shared/bookTypes'
import { flattenToc } from '../../../src/shared/bookTypes'
import type { UiLanguage } from '../../../src/shared/protocol'
import { createTranslator } from '../i18n'

const props = defineProps<{
  open: boolean
  toc: TocItem[]
  currentHref?: string
  language: UiLanguage
}>()

const emit = defineEmits<{
  (event: 'select', href: string): void
  (event: 'close'): void
}>()

const t = computed(() => createTranslator(props.language))
const query = ref('')
const listRef = ref<HTMLElement>()
const searchRef = ref<HTMLInputElement>()

const items = computed(() => {
  const keyword = query.value.trim().toLowerCase()
  const flat = flattenToc(props.toc)
  if (!keyword) return flat
  return flat.filter(({ item }) => item.label.toLowerCase().includes(keyword))
})

function select(href: string): void {
  emit('select', href)
}

watch(
  () => props.open,
  (open) => {
    if (open) {
      query.value = ''
      void nextTick(() => {
        scrollCurrent()
        searchRef.value?.focus()
      })
    }
  },
)

watch(
  () => props.currentHref,
  () => {
    if (props.open) void nextTick(() => scrollCurrent())
  },
)

function scrollCurrent(): void {
  const container = listRef.value
  if (!container) return
  const active = container.querySelector<HTMLElement>('.fp-toc-item.is-current')
  active?.scrollIntoView({ block: 'nearest' })
}
</script>

<template>
  <template v-if="open">
    <div class="fp-popover-backdrop" @click="$emit('close')"></div>
    <aside class="fp-toc-drawer" role="dialog" :aria-label="t('toc.title')">
      <div class="fp-popover-header">
        <h2>{{ t('toc.title') }}</h2>
        <button class="fp-icon-btn fp-icon-btn--close" type="button" :aria-label="t('toolbar.close')" @click="$emit('close')">×</button>
      </div>
      <div class="fp-toc-search">
        <input
          ref="searchRef"
          v-model="query"
          type="search"
          :placeholder="t('toc.searchPlaceholder')"
          :aria-label="t('toc.searchPlaceholder')"
        />
      </div>
      <div ref="listRef" class="fp-toc-list">
        <p v-if="toc.length === 0" class="fp-toc-empty">{{ t('toc.empty') }}</p>
        <p v-else-if="items.length === 0" class="fp-toc-empty">{{ t('toc.noResults') }}</p>
        <button
          v-for="entry in items"
          :key="entry.item.href"
          class="fp-toc-item"
          :class="{ 'is-current': entry.item.href === currentHref }"
          type="button"
          :style="{ paddingLeft: `${12 + entry.depth * 14}px` }"
          @click="select(entry.item.href)"
        >
          {{ entry.item.label }}
        </button>
      </div>
    </aside>
  </template>
</template>
