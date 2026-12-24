<script setup lang="ts">
import { computed } from 'vue'
import type { BookDescriptor, BookshelfEntry } from '../../../src/shared/bookTypes'
import type { UiLanguage } from '../../../src/shared/protocol'
import { createTranslator } from '../i18n'

const props = defineProps<{
  open: boolean
  books: BookshelfEntry[]
  loading: boolean
  currentBookId?: string
  language: UiLanguage
}>()

defineEmits<{
  (event: 'select', entry: BookshelfEntry): void
  (event: 'remove', book: BookDescriptor): void
  (event: 'relocate', book: BookDescriptor): void
  (event: 'refresh'): void
  (event: 'add-file'): void
  (event: 'add-folder'): void
  (event: 'close'): void
}>()

const t = computed(() => createTranslator(props.language))

function percent(value: number): string {
  const clamped = Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0))
  return `${Math.round(clamped * 100)}%`
}
</script>

<template>
  <template v-if="open">
    <div class="fp-popover-backdrop" @click="$emit('close')"></div>
    <aside class="fp-bookshelf-drawer" role="dialog" :aria-label="t('bookshelf.title')">
      <div class="fp-popover-header">
        <h2>{{ t('bookshelf.title') }}</h2>
        <button class="fp-icon-btn fp-icon-btn--close" type="button" :aria-label="t('toolbar.close')" @click="$emit('close')">×</button>
      </div>
      <div class="fp-bookshelf-actions">
        <button type="button" @click="$emit('refresh')">{{ t('bookshelf.refresh') }}</button>
        <button type="button" @click="$emit('add-file')">{{ t('bookshelf.addFile') }}</button>
        <button type="button" @click="$emit('add-folder')">{{ t('bookshelf.addFolder') }}</button>
      </div>
      <div class="fp-bookshelf-list">
        <p v-if="loading" class="fp-toc-empty">{{ t('bookshelf.loading') }}</p>
        <p v-else-if="books.length === 0" class="fp-toc-empty">{{ t('bookshelf.empty') }}</p>
        <div
          v-for="entry in books"
          :key="entry.book.id"
          class="fp-book-row"
          :class="{ 'is-missing': entry.book.missing, 'is-current': entry.book.id === currentBookId }"
        >
          <button
            class="fp-book-main"
            type="button"
            :title="entry.book.path"
            @click="$emit('select', entry)"
          >
            <span class="fp-book-title">{{ entry.book.title }}</span>
            <span class="fp-book-meta">
              {{ entry.book.format.toUpperCase() }} ·
              {{ entry.book.missing ? t('bookshelf.missing') : percent(entry.fraction) }}
            </span>
            <span v-if="!entry.book.missing" class="fp-book-progress" aria-hidden="true">
              <span class="fp-book-progress-fill" :style="{ width: percent(entry.fraction) }"></span>
            </span>
          </button>
          <div class="fp-book-actions">
            <button
              v-if="entry.book.missing"
              class="fp-book-action"
              type="button"
              @click="$emit('relocate', entry.book)"
            >
              {{ t('bookshelf.relocate') }}
            </button>
            <button class="fp-book-action" type="button" @click="$emit('remove', entry.book)">
              {{ t('bookshelf.remove') }}
            </button>
          </div>
        </div>
      </div>
    </aside>
  </template>
</template>
