<script setup lang="ts">
import ReaderDrawer from './ReaderDrawer.vue'
import { computed } from 'vue'
import type { BookmarkEntry } from '../../../src/shared/bookTypes'
import type { UiLanguage } from '../../../src/shared/protocol'
import { createTranslator } from '../i18n'

const props = defineProps<{
  open: boolean
  bookmarks: BookmarkEntry[]
  alreadyBookmarked: boolean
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
  <ReaderDrawer
    v-if="open"
    class="fp-bookmarks-drawer"
    :title="t('bookmarks.title')"
    :close-label="t('toolbar.close')"
    @close="$emit('close')"
  >
    <div class="fp-bookshelf-actions">
      <button type="button" :disabled="alreadyBookmarked" @click="$emit('add')">
        {{ t(alreadyBookmarked ? 'bookmarks.added' : 'bookmarks.add') }}
      </button>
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
  </ReaderDrawer>
</template>
