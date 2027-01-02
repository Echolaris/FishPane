<script setup lang="ts">
import Codicon from './Codicon.vue'
import { computed } from 'vue'
import type { UiLanguage } from '../../../src/shared/protocol'
import { ENCODING_OPTIONS } from '../engines/decode'
import { createTranslator } from '../i18n'

const props = defineProps<{
  title: string
  chapter?: string
  language: UiLanguage
  tocOpen: boolean
  appearanceOpen: boolean
  moreOpen: boolean
  isText: boolean
  encoding: string
}>()

const emit = defineEmits<{
  (event: 'search'): void
  (event: 'toggle-toc'): void
  (event: 'toggle-appearance'): void
  (event: 'update:moreOpen', open: boolean): void
  (event: 'set-encoding', encoding: string): void
  (event: 'shortcuts'): void
  (event: 'about'): void
}>()

const t = computed(() => createTranslator(props.language))

function closeMenu(): void {
  emit('update:moreOpen', false)
}

function onEncodingChange(event: Event): void {
  emit('set-encoding', (event.target as HTMLSelectElement).value)
  closeMenu()
}
</script>

<template>
  <header class="fp-header">
    <div class="fp-header-titles">
      <span class="fp-header-title" :title="title">{{ title }}</span>
      <button
        v-if="chapter"
        class="fp-header-chapter"
        type="button"
        :title="chapter ? `${chapter} — ${t('toolbar.toc')}` : t('toolbar.toc')"
        @click="$emit('toggle-toc')"
      >
        {{ chapter }}
      </button>
    </div>

    <div class="fp-header-actions">
      <button
        class="fp-icon-btn"
        type="button"
        :title="t('toolbar.search')"
        :aria-label="t('toolbar.search')"
        @click="$emit('search')"
      >
        <Codicon name="search" />
      </button>
      <button
        class="fp-icon-btn"
        :class="{ 'is-active': tocOpen }"
        type="button"
        :title="t('toolbar.toc')"
        :aria-label="t('toolbar.toc')"
        :aria-pressed="tocOpen"
        @click="$emit('toggle-toc')"
      >
        <Codicon name="list-flat" />
      </button>
      <button
        class="fp-icon-btn fp-icon-btn--text"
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
        class="fp-icon-btn"
        :class="{ 'is-active': moreOpen }"
        type="button"
        :title="t('toolbar.more')"
        :aria-label="t('toolbar.more')"
        :aria-expanded="moreOpen"
        @click="$emit('update:moreOpen', !moreOpen)"
      >
        <Codicon name="ellipsis" />
      </button>
    </div>

    <template v-if="moreOpen">
      <div class="fp-menu-backdrop" @click="closeMenu"></div>
      <div class="fp-menu" role="menu">
        <label v-if="isText" class="fp-menu-field">
          <span>{{ t('menu.encoding') }}</span>
          <select :value="encoding || 'auto'" @change="onEncodingChange">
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
