<script setup lang="ts">
import { computed } from 'vue'
import type { BookmarkEntry } from '../../../src/shared/bookTypes'
import type { UiLanguage } from '../../../src/shared/protocol'
import { createTranslator } from '../i18n'

const props = defineProps<{
  open: boolean
  bookmarks: BookmarkEntry[]
  language: UiLanguage
}>()

defineEmits<{
  (event: 'add'): void
  (event: 'select', entry: BookmarkEntry): void
  (event: 'remove', entry: BookmarkEntry): void
  (event: 'close'): void
}>()

const t = computed(() => createTranslator(props.language))

function formatTime(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return ''
  try {
    return new Date(value).toLocaleString(props.language)
  } catch {
    return ''
  }
}
</script>

<template>
  <template v-if="open">
    <div class="fp-popover-backdrop" @click="$emit('close')"></div>
    <aside class="fp-toc-drawer fp-bookmarks-drawer" role="dialog" :aria-label="t('bookmarks.title')">
      <div class="fp-popover-header">
        <h2>{{ t('bookmarks.title') }}</h2>
        <button class="fp-icon-btn fp-icon-btn--close" type="button" :aria-label="t('toolbar.close')" @click="$emit('close')">×</button>
      </div>
      <div class="fp-bookshelf-actions">
        <button type="button" @click="$emit('add')">{{ t('bookmarks.add') }}</button>
      </div>
      <div class="fp-toc-list">
        <p v-if="bookmarks.length === 0" class="fp-toc-empty">{{ t('bookmarks.empty') }}</p>
        <div v-for="entry in bookmarks" :key="entry.id" class="fp-bookmark-row">
          <button class="fp-bookmark-main" type="button" @click="$emit('select', entry)">
            <span class="fp-bookmark-label">{{ entry.label || t('bookmarks.fallbackLabel') }}</span>
            <span class="fp-bookmark-meta">{{ formatTime(entry.createdAt) }}</span>
          </button>
          <button class="fp-book-action" type="button" @click="$emit('remove', entry)">
            {{ t('bookmarks.remove') }}
          </button>
        </div>
      </div>
    </aside>
  </template>
</template>
