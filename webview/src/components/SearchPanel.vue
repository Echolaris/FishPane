<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import type { SearchMatch } from '../engines/types'
import type { UiLanguage } from '../../../src/shared/protocol'
import { createTranslator } from '../i18n'

const props = defineProps<{
  open: boolean
  query: string
  results: SearchMatch[]
  activeIndex: number
  searching: boolean
  language: UiLanguage
}>()

const emit = defineEmits<{
  (event: 'update:query', query: string): void
  (event: 'next'): void
  (event: 'prev'): void
  (event: 'select', index: number): void
  (event: 'close'): void
}>()

const t = computed(() => createTranslator(props.language))
const inputRef = ref<HTMLInputElement>()

watch(
  () => props.open,
  (open) => {
    if (open) void nextTick(() => inputRef.value?.focus())
  },
)

watch(() => props.activeIndex, () => {
  void nextTick(() => document.querySelector('.fp-search-item.is-active')?.scrollIntoView?.({ block: 'nearest' }))
})

function onInput(event: Event): void {
  emit('update:query', (event.target as HTMLInputElement).value)
}

function onKeyDown(event: KeyboardEvent): void {
  if (event.isComposing) return
  if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
    event.preventDefault()
    if (event.key === 'ArrowDown') emit('next')
    else emit('prev')
  } else if (event.key === 'Enter') {
    event.preventDefault()
    if (props.activeIndex >= 0 && !props.searching) emit('select', props.activeIndex)
  } else if (event.key === 'Escape') {
    event.preventDefault()
    emit('close')
  }
}
</script>

<template>
  <div v-if="open" class="fp-search-panel" role="dialog" :aria-label="t('search.title')">
    <div class="fp-search-header">
      <input
        ref="inputRef"
        class="fp-input"
        type="search"
        :value="query"
        :placeholder="t('search.placeholder')"
        :aria-label="t('search.placeholder')"
        @input="onInput"
        @keydown="onKeyDown"
      />
      <button class="fp-icon-btn fp-icon-btn--close" type="button" :aria-label="t('toolbar.close')" @click="$emit('close')">×</button>
    </div>
    <div class="fp-search-status">
      <span v-if="searching">{{ t('search.searching') }}</span>
      <span v-else-if="query.trim() && results.length === 0">{{ t('search.noResults') }}</span>
      <span v-else-if="results.length > 0">
        {{ t('search.count', { current: activeIndex + 1, total: results.length }) }}
      </span>
      <span v-else></span>
      <div class="fp-search-nav">
        <button type="button" :disabled="results.length === 0" :title="t('search.prev')" @click="$emit('prev')">↑</button>
        <button type="button" :disabled="results.length === 0" :title="t('search.next')" @click="$emit('next')">↓</button>
      </div>
    </div>
    <div v-if="results.length > 0" class="fp-search-results">
      <button
        v-for="(result, index) in results"
        :key="index"
        :aria-current="index === activeIndex ? 'true' : undefined"
        class="fp-search-item"
        :class="{ 'is-active': index === activeIndex }"
        type="button"
        @click="$emit('select', index)"
      >
        <span v-if="result.section" class="fp-search-section">{{ result.section }}</span>
        <span class="fp-search-excerpt">{{ result.pre }}<mark>{{ result.match }}</mark>{{ result.post }}</span>
      </button>
    </div>
    <div v-if="results.length" class="fp-search-help">{{ t('search.keys') }}</div>
  </div>
</template>
