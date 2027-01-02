<script setup lang="ts">
import ReaderDrawer from './ReaderDrawer.vue'
import Codicon from './Codicon.vue'
import { computed, ref, watch } from 'vue'
import type { BookDescriptor, BookshelfEntry } from '../../../src/shared/bookTypes'
import type { UiLanguage } from '../../../src/shared/protocol'
import { createTranslator } from '../i18n'

const props = defineProps<{
  open: boolean
  books: BookshelfEntry[]
  loading: boolean
  removing: boolean
  failed: boolean
  currentBookId?: string
  language: UiLanguage
}>()

const emit = defineEmits<{
  (event: 'remove-selected', ids: string[]): void
  (event: 'select', entry: BookshelfEntry): void
  (event: 'remove', book: BookDescriptor): void
  (event: 'relocate', book: BookDescriptor): void
  (event: 'refresh'): void
  (event: 'add-file'): void
  (event: 'add-folder'): void
  (event: 'close'): void
}>()

const t = computed(() => createTranslator(props.language))

const managing = ref(false)
const confirming = ref(false)
const query = ref('')
const selected = ref(new Set<string>())
const visible = computed(() => {
  const text = query.value.trim().toLowerCase()
  const filtered = text ? props.books.filter(({ book }) => book.title.toLowerCase().includes(text)) : props.books
  if (managing.value) return filtered
  const current = filtered.find(entry => entry.book.id === props.currentBookId)
  return current ? [current, ...filtered.filter(entry => entry !== current)] : filtered
})
const allVisible = computed(() => visible.value.length > 0 && visible.value.every(e => selected.value.has(e.book.id)))

function reset(): void {
  confirming.value = false
  managing.value = false
  selected.value.clear()
  query.value = ''
}

watch(() => props.open, reset)
watch(() => props.books, books => {
  const ids = new Set(books.map(e => e.book.id))
  for (const id of selected.value) if (!ids.has(id)) selected.value.delete(id)
  confirming.value = false
  if (!books.length) reset()
})
watch(() => props.removing, busy => {
  if (!busy && !props.failed) reset()
})

function toggle(id: string): void {
  if (selected.value.has(id)) selected.value.delete(id)
  else selected.value.add(id)
}

function toggleVisible(): void {
  const clear = allVisible.value
  for (const { book } of visible.value) {
    if (clear) selected.value.delete(book.id)
    else selected.value.add(book.id)
  }
}

function confirmRemoval(): void {
  confirming.value = false
  emit('remove-selected', [...selected.value])
}

function closeMenu(event: Event): void {
  const menu = (event.currentTarget as HTMLElement).closest('details')
  if (!menu?.open) return
  menu.open = false
  menu.querySelector('summary')?.focus()
}

function onEscape(event: KeyboardEvent): void {
  if (!(event.currentTarget as HTMLDetailsElement).open) return
  event.preventDefault()
  event.stopPropagation()
  closeMenu(event)
}

function leaveMenu(event: FocusEvent): void {
  const menu = event.currentTarget as HTMLDetailsElement
  if (!menu.contains(event.relatedTarget as Node | null)) menu.open = false
}

function percent(value: number): string {
  const clamped = Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0))
  return `${Math.round(clamped * 100)}%`
}
</script>

<template>
  <ReaderDrawer
    v-if="open"
    class="fp-bookshelf-drawer"
    :title="t('bookshelf.title')"
    :close-label="t('toolbar.close')"
    @close="$emit('close')"
  >
    <div v-if="!managing && books.length" class="fp-toc-search">
      <input
        v-model="query"
        type="search"
        :aria-label="t('batch.filter')"
        :placeholder="t('batch.filter')"
        @keydown.enter.prevent="visible[0] && !$event.isComposing && !loading && $emit('select', visible[0])"
      />
    </div>
    <div v-if="!managing" class="fp-bookshelf-actions">
      <button type="button" @click="$emit('add-file')"><Codicon name="new-file" />{{ t('bookshelf.addFile') }}</button>
      <button type="button" @click="$emit('add-folder')"><Codicon name="new-folder" />{{ t('bookshelf.addFolder') }}</button>
      <button v-if="books.length" class="fp-manage" :disabled="loading || removing" @click="managing = true">
        {{ t('batch.manage') }}
      </button>
      <button type="button" :title="t('bookshelf.refresh')" :aria-label="t('bookshelf.refresh')" @click="$emit('refresh')">
        <Codicon name="refresh" />
      </button>
    </div>
    <div v-if="managing || removing || failed" class="fp-batch">
      <template v-if="managing && !removing">
        <template v-if="confirming">
          <p role="alert">{{ t('batch.confirm', { count: selected.size }) }}</p>
          <button @click="confirming = false">{{ t('batch.cancel') }}</button>
          <button class="fp-confirm" @click="confirmRemoval">{{ t('bookshelf.remove') }}</button>
        </template>
        <template v-else>
          <input v-model="query" type="search" :aria-label="t('batch.filter')" :placeholder="t('batch.filter')" />
          <button :disabled="!visible.length" @click="toggleVisible">{{ t(allVisible ? 'batch.none' : 'batch.all') }}</button>
          <button @click="reset">{{ t('batch.cancel') }}</button>
          <button :disabled="loading" @click="$emit('refresh')">{{ t('bookshelf.refresh') }}</button>
          <button class="fp-remove" :disabled="!selected.size || loading" @click="confirming = true">
            {{ t('batch.remove', { count: selected.size }) }}
          </button>
        </template>
      </template>
      <span v-if="removing" role="status">{{ t('batch.busy') }}</span>
      <span v-else-if="failed" role="alert">{{ t('batch.failed') }}</span>
    </div>
    <div class="fp-bookshelf-list" :inert="confirming || removing || loading">
      <p v-if="loading" class="fp-toc-empty">{{ t('bookshelf.loading') }}</p>
      <p v-else-if="books.length === 0" class="fp-toc-empty">{{ t('bookshelf.empty') }}</p>
      <p v-else-if="!visible.length" class="fp-toc-empty">{{ t('toc.noResults') }}</p>
      <div
        v-for="entry in visible"
        :key="entry.book.id"
        class="fp-book-row"
        :class="{ 'is-missing': entry.book.missing, 'is-current': entry.book.id === currentBookId }"
      >
        <input
          v-if="managing"
          v-model="selected"
          type="checkbox"
          :value="entry.book.id"
          :aria-label="entry.book.path"
        />
        <button
          class="fp-book-main"
          :tabindex="managing ? -1 : 0"
          type="button"
          :title="entry.book.path"
          @click="managing ? toggle(entry.book.id) : $emit('select', entry)"
        >
          <span v-if="!managing && entry.book.id === currentBookId" class="fp-reading-label">{{ t('bookshelf.current') }}</span>
          <span class="fp-book-title">{{ entry.book.title }}</span>
          <span class="fp-book-meta">
            {{ entry.book.format.toUpperCase() }} ·
            {{ entry.book.missing ? t('bookshelf.missing') : percent(entry.fraction) }}
          </span>
          <span v-if="!entry.book.missing && (entry.fraction > 0 || entry.book.id === currentBookId)" class="fp-book-progress" aria-hidden="true">
            <span class="fp-book-progress-fill" :style="{ width: percent(entry.fraction) }"></span>
          </span>
        </button>
        <details v-if="!managing" class="fp-book-actions" name="book-actions" @focusout="leaveMenu" @keydown.esc="onEscape">
          <summary class="fp-icon-btn" :title="t('toolbar.more')" :aria-label="entry.book.title + ' · ' + t('toolbar.more')">
            <Codicon name="ellipsis" />
          </summary>
          <div class="fp-book-options" @click="closeMenu">
            <button v-if="entry.book.missing" type="button" @click="$emit('relocate', entry.book)">
              {{ t('bookshelf.relocate') }}
            </button>
            <button type="button" @click="$emit('remove', entry.book)">{{ t('bookshelf.remove') }}</button>
          </div>
        </details>
      </div>
    </div>
  </ReaderDrawer>
</template>
