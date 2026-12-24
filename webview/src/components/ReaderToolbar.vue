<script setup lang="ts">
import { computed, ref } from 'vue'
import type { FlowMode } from '../../../src/shared/configuration'
import type { UiLanguage } from '../../../src/shared/protocol'
import { ENCODING_OPTIONS } from '../engines/decode'
import { createTranslator } from '../i18n'

const props = defineProps<{
  title: string
  language: UiLanguage
  flow: FlowMode
  tocOpen: boolean
  appearanceOpen: boolean
  moreOpen: boolean
  canBack: boolean
  canForward: boolean
  isText: boolean
  encoding: string
  bookshelfOpen: boolean
  bookmarksOpen: boolean
}>()

const emit = defineEmits<{
  (event: 'toggle-toc'): void
  (event: 'search'): void
  (event: 'toggle-bookshelf'): void
  (event: 'toggle-bookmarks'): void
  (event: 'toggle-appearance'): void
  (event: 'toggle-flow'): void
  (event: 'boss-key'): void
  (event: 'update:moreOpen', open: boolean): void
  (event: 'back'): void
  (event: 'forward'): void
  (event: 'set-encoding', encoding: string): void
  (event: 'shortcuts'): void
  (event: 'about'): void
}>()

const t = computed(() => createTranslator(props.language))
const encodingSelect = ref<HTMLSelectElement>()

function closeMenu(): void {
  emit('update:moreOpen', false)
}

function onEncodingChange(event: Event): void {
  const value = (event.target as HTMLSelectElement).value
  emit('set-encoding', value)
  closeMenu()
}
</script>

<template>
  <header class="fp-toolbar">
    <div class="fp-toolbar-group fp-toolbar-group--start">
      <button
        class="fp-toolbar-btn fp-toolbar-btn--optional"
        type="button"
        :title="t('toolbar.back')"
        :aria-label="t('toolbar.back')"
        :disabled="!canBack"
        @click="$emit('back')"
      >
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M10 3 5 8l5 5" /></svg>
      </button>
      <button
        class="fp-toolbar-btn fp-toolbar-btn--optional"
        type="button"
        :title="t('toolbar.forward')"
        :aria-label="t('toolbar.forward')"
        :disabled="!canForward"
        @click="$emit('forward')"
      >
        <svg viewBox="0 0 16 16" aria-hidden="true"><path d="m6 3 5 5-5 5" /></svg>
      </button>
      <span class="fp-toolbar-title" :title="title">{{ title }}</span>
    </div>

    <div class="fp-toolbar-group fp-toolbar-group--end">
      <button
        class="fp-toolbar-btn"
        type="button"
        :title="t('toolbar.search')"
        :aria-label="t('toolbar.search')"
        @click="$emit('search')"
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="7" cy="7" r="4" />
          <path d="m10.2 10.2 3.3 3.3" />
        </svg>
      </button>
      <button
        class="fp-toolbar-btn"
        :class="{ 'is-active': bookshelfOpen }"
        type="button"
        :title="t('toolbar.bookshelf')"
        :aria-label="t('toolbar.bookshelf')"
        :aria-pressed="bookshelfOpen"
        @click="$emit('toggle-bookshelf')"
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3 3h4v10H3zM9 4.5h4M9 7.5h4M9 10.5h4" />
        </svg>
      </button>
      <button
        class="fp-toolbar-btn"
        :class="{ 'is-active': bookmarksOpen }"
        type="button"
        :title="t('toolbar.bookmarks')"
        :aria-label="t('toolbar.bookmarks')"
        :aria-pressed="bookmarksOpen"
        @click="$emit('toggle-bookmarks')"
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M4 2.5h8v11l-4-3-4 3z" />
        </svg>
      </button>
      <button
        class="fp-toolbar-btn"
        :class="{ 'is-active': tocOpen }"
        type="button"
        :title="t('toolbar.toc')"
        :aria-label="t('toolbar.toc')"
        :aria-pressed="tocOpen"
        @click="$emit('toggle-toc')"
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3 4h10M3 8h10M3 12h6" />
        </svg>
      </button>
      <button
        class="fp-toolbar-btn fp-toolbar-btn--text"
        :class="{ 'is-active': appearanceOpen }"
        type="button"
        :title="t('toolbar.appearance')"
        :aria-label="t('toolbar.appearance')"
        :aria-pressed="appearanceOpen"
        @click="$emit('toggle-appearance')"
      >
        Aa
      </button>
      <button
        class="fp-toolbar-btn fp-toolbar-btn--flow"
        type="button"
        :title="`${t('toolbar.toggleFlow')}: ${flow === 'paginated' ? t('toolbar.paginated') : t('toolbar.scrolled')}`"
        :aria-label="t('toolbar.toggleFlow')"
        @click="$emit('toggle-flow')"
      >
        <svg v-if="flow === 'paginated'" viewBox="0 0 16 16" aria-hidden="true">
          <path d="M2.5 3.5h4v9h-4zM9.5 3.5h4v9h-4z" />
        </svg>
        <svg v-else viewBox="0 0 16 16" aria-hidden="true">
          <path d="M3 3v10M6 4h7M6 8h7M6 12h5" />
        </svg>
        <span class="fp-toolbar-label">{{ flow === 'paginated' ? t('toolbar.paginated') : t('toolbar.scrolled') }}</span>
      </button>
      <button
        class="fp-toolbar-btn"
        type="button"
        :title="t('toolbar.dive')"
        :aria-label="t('toolbar.dive')"
        @click="$emit('boss-key')"
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <path d="M2 8s2.4-4 6-4 6 4 6 4-2.4 4-6 4-6-4-6-4Z" />
          <circle cx="8" cy="8" r="1.6" />
        </svg>
      </button>
      <button
        class="fp-toolbar-btn"
        :class="{ 'is-active': moreOpen }"
        type="button"
        :title="t('toolbar.more')"
        :aria-label="t('toolbar.more')"
        :aria-expanded="moreOpen"
        @click="$emit('update:moreOpen', !moreOpen)"
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="3" cy="8" r="1" fill="currentColor" stroke="none" />
          <circle cx="8" cy="8" r="1" fill="currentColor" stroke="none" />
          <circle cx="13" cy="8" r="1" fill="currentColor" stroke="none" />
        </svg>
      </button>
    </div>

    <template v-if="moreOpen">
      <div class="fp-menu-backdrop" @click="closeMenu"></div>
      <div class="fp-menu" role="menu">
        <label v-if="isText" class="fp-menu-field">
          <span>{{ t('menu.encoding') }}</span>
          <select ref="encodingSelect" :value="encoding || 'auto'" @change="onEncodingChange">
            <option v-for="option in ENCODING_OPTIONS" :key="option.value" :value="option.value">
              {{ option.value === 'auto' ? t('encoding.auto') : option.label }}
            </option>
          </select>
        </label>
        <div v-if="isText" class="fp-menu-divider"></div>
        <button class="fp-menu-item" type="button" role="menuitem" @click="emit('shortcuts'); closeMenu()">
          {{ t('menu.shortcuts') }}
        </button>
        <button class="fp-menu-item" type="button" role="menuitem" @click="emit('about'); closeMenu()">
          {{ t('menu.about') }}
        </button>
      </div>
    </template>
  </header>
</template>
