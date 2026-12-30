<script setup lang="ts">
import Codicon from './Codicon.vue'
import { computed, ref, watch } from 'vue'
import type { UiLanguage } from '../../../src/shared/protocol'
import { createTranslator } from '../i18n'

const props = defineProps<{
  fraction: number
  chapterFraction?: number
  showPercent: boolean
  showChapterPercent: boolean
  canBack: boolean
  canForward: boolean
  bookshelfOpen: boolean
  bookmarksOpen: boolean
  language: UiLanguage
}>()

const emit = defineEmits<{
  (event: 'seek', fraction: number): void
  (event: 'back'): void
  (event: 'forward'): void
  (event: 'toggle-bookshelf'): void
  (event: 'toggle-bookmarks'): void
  (event: 'dive'): void
}>()

const t = computed(() => createTranslator(props.language))
const local = ref(Math.round(props.fraction * 1000))

watch(
  () => props.fraction,
  (value) => {
    local.value = Math.round(value * 1000)
  },
)

const percent = computed(() => Math.round(Math.min(1, Math.max(0, local.value / 1000)) * 100))
const chapterPercent = computed(() =>
  typeof props.chapterFraction === 'number'
    ? Math.round(Math.min(1, Math.max(0, props.chapterFraction)) * 100)
    : undefined,
)

function onInput(event: Event): void {
  local.value = Number((event.target as HTMLInputElement).value)
}

function onChange(event: Event): void {
  emit('seek', Number((event.target as HTMLInputElement).value) / 1000)
}
</script>

<template>
  <footer class="fp-footer">
    <div class="fp-footer-progress">
      <div class="fp-footer-progress-fill" :style="{ width: `${percent}%` }"></div>
      <input
        class="fp-footer-progress-range"
        type="range"
        min="0"
        max="1000"
        :value="local"
        :aria-label="t('progress.seek')"
        @input="onInput"
        @change="onChange"
      />
    </div>
    <div class="fp-footer-row">
      <button
        class="fp-icon-btn"
        type="button"
        :title="t('toolbar.back')"
        :aria-label="t('toolbar.back')"
        :disabled="!canBack"
        @click="$emit('back')"
      >
        <Codicon name="chevron-left" />
      </button>
      <button
        class="fp-icon-btn"
        type="button"
        :title="t('toolbar.forward')"
        :aria-label="t('toolbar.forward')"
        :disabled="!canForward"
        @click="$emit('forward')"
      >
        <Codicon name="chevron-right" />
      </button>

      <span class="fp-footer-status">
        <span v-if="showChapterPercent && chapterPercent !== undefined" class="fp-footer-chapter-percent">
          {{ t('progress.chapterPercent', { percent: chapterPercent }) }}
        </span>
        <span v-if="showPercent" class="fp-footer-percent">{{ t('progress.percent', { percent }) }}</span>
      </span>

      <span class="fp-footer-spacer"></span>

      <button
        class="fp-icon-btn"
        :class="{ 'is-active': bookshelfOpen }"
        type="button"
        :title="t('toolbar.bookshelf')"
        :aria-label="t('toolbar.bookshelf')"
        :aria-pressed="bookshelfOpen"
        @click="$emit('toggle-bookshelf')"
      >
        <Codicon name="library" />
      </button>
      <button
        class="fp-icon-btn"
        :class="{ 'is-active': bookmarksOpen }"
        type="button"
        :title="t('toolbar.bookmarks')"
        :aria-label="t('toolbar.bookmarks')"
        :aria-pressed="bookmarksOpen"
        @click="$emit('toggle-bookmarks')"
      >
        <Codicon name="bookmark" />
      </button>
      <button
        class="fp-icon-btn"
        type="button"
        :title="t('toolbar.dive')"
        :aria-label="t('toolbar.dive')"
        @click="$emit('dive')"
      >
        <Codicon name="eye-closed" />
      </button>
    </div>
  </footer>
</template>
