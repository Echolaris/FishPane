<script setup lang="ts">
import { computed } from 'vue'
import type { AppearanceSettings, FlowMode } from '../../../src/shared/configuration'
import {
  APPEARANCE_FIELDS,
  DEFAULT_APPEARANCE,
  resolveTheme,
} from '../../../src/shared/configuration'
import type { UiLanguage } from '../../../src/shared/protocol'
import { createTranslator } from '../i18n'

const props = defineProps<{
  open: boolean
  language: UiLanguage
  appearance: AppearanceSettings
  overrides: Partial<AppearanceSettings>
  flow: FlowMode
}>()

const emit = defineEmits<{
  (event: 'update-overrides', overrides: Partial<AppearanceSettings>): void
  (event: 'set-flow', flow: FlowMode): void
  (event: 'close'): void
}>()

const t = computed(() => createTranslator(props.language))

const themes = ['vscode', 'paper', 'sepia', 'eye', 'night', 'custom'] as const
const fonts = ['system', 'serif', 'sans', 'mono', 'custom'] as const
const aligns = ['start', 'justify', 'center', 'left', 'right'] as const

function isOverridden(key: keyof AppearanceSettings): boolean {
  return props.overrides[key] !== undefined
}

function setField<K extends keyof AppearanceSettings>(key: K, value: AppearanceSettings[K]): void {
  emit('update-overrides', { ...props.overrides, [key]: value })
}

function resetField(key: keyof AppearanceSettings): void {
  resetFields([key])
}

function resetFields(keys: (keyof AppearanceSettings)[]): void {
  const next = { ...props.overrides }
  for (const key of keys) delete next[key]
  emit('update-overrides', next)
}

function resetAll(): void {
  emit('update-overrides', {})
}

function onNumberInput(key: keyof AppearanceSettings, event: Event): void {
  const value = Number((event.target as HTMLInputElement).value)
  if (!Number.isFinite(value)) return
  setField(key, value as AppearanceSettings[typeof key])
}

function onColorInput(key: 'customBackground' | 'customForeground', event: Event): void {
  setField(key, (event.target as HTMLInputElement).value)
}

function themeSwatch(theme: (typeof themes)[number]): Record<string, string> {
  const colors = resolveTheme({ ...DEFAULT_APPEARANCE, ...props.appearance, theme })
  return {
    background: colors.background,
    color: colors.foreground,
    borderColor: colors.border,
  }
}

const hasOverrides = computed(() => APPEARANCE_FIELDS.some((field) => props.overrides[field] !== undefined))
</script>

<template>
  <template v-if="open">
    <div class="fp-popover-backdrop" @click="$emit('close')"></div>
    <aside class="fp-appearance-popover" role="dialog" :aria-label="t('appearance.title')">
      <div class="fp-popover-header">
        <h2>{{ t('appearance.title') }}</h2>
        <div class="fp-popover-actions">
          <button
            v-if="hasOverrides"
            class="fp-link-button"
            type="button"
            @click="resetAll"
          >
            {{ t('appearance.followAll') }}
          </button>
          <button class="fp-icon-button" type="button" :aria-label="t('toolbar.close')" @click="$emit('close')">×</button>
        </div>
      </div>
      <p class="fp-popover-hint">{{ t('appearance.bookOverride') }}</p>

      <section class="fp-field">
        <div class="fp-field-header">
          <span class="fp-field-label">{{ t('appearance.theme') }}</span>
          <button
            v-if="isOverridden('theme')"
            class="fp-reset-button"
            type="button"
            :title="t('appearance.resetField')"
            :aria-label="t('appearance.resetField')"
            @click="resetField('theme')"
          >
            ↺
          </button>
        </div>
        <div class="fp-theme-grid">
          <button
            v-for="theme in themes"
            :key="theme"
            class="fp-theme-swatch"
            :class="{ 'is-active': appearance.theme === theme }"
            type="button"
            :style="themeSwatch(theme)"
            :title="t(`appearance.theme.${theme}`)"
            @click="setField('theme', theme)"
          >
            <span>{{ t(`appearance.theme.${theme}`) }}</span>
          </button>
        </div>
      </section>

      <section v-if="appearance.theme === 'custom'" class="fp-field fp-field-row">
        <label class="fp-color-field">
          <span>{{ t('appearance.customBackground') }}</span>
          <input
            type="color"
            :value="appearance.customBackground"
            @input="onColorInput('customBackground', $event)"
          />
        </label>
        <label class="fp-color-field">
          <span>{{ t('appearance.customForeground') }}</span>
          <input
            type="color"
            :value="appearance.customForeground"
            @input="onColorInput('customForeground', $event)"
          />
        </label>
      </section>

      <section class="fp-field">
        <div class="fp-field-header">
          <label class="fp-field-label" for="fp-font-select">{{ t('appearance.font') }}</label>
          <button
            v-if="isOverridden('fontFamily') || isOverridden('customFontFamily')"
            class="fp-reset-button"
            type="button"
            :title="t('appearance.resetField')"
            :aria-label="t('appearance.resetField')"
            @click="resetFields(['fontFamily', 'customFontFamily'])"
          >
            ↺
          </button>
        </div>
        <select
          id="fp-font-select"
          class="fp-select"
          :value="appearance.fontFamily"
          @change="setField('fontFamily', ($event.target as HTMLSelectElement).value as AppearanceSettings['fontFamily'])"
        >
          <option v-for="font in fonts" :key="font" :value="font">{{ t(`appearance.font.${font}`) }}</option>
        </select>
        <input
          v-if="appearance.fontFamily === 'custom'"
          class="fp-input"
          type="text"
          :value="appearance.customFontFamily"
          :placeholder="t('appearance.customFontPlaceholder')"
          :aria-label="t('appearance.customFont')"
          @input="setField('customFontFamily', ($event.target as HTMLInputElement).value)"
        />
      </section>

      <section class="fp-field">
        <div class="fp-field-header">
          <label class="fp-field-label" for="fp-font-size">{{ t('appearance.fontSize') }}</label>
          <div class="fp-field-value">
            <span>{{ appearance.fontSize }}px</span>
            <button
              v-if="isOverridden('fontSize')"
              class="fp-reset-button"
              type="button"
              :title="t('appearance.resetField')"
              :aria-label="t('appearance.resetField')"
              @click="resetField('fontSize')"
            >
              ↺
            </button>
          </div>
        </div>
        <input
          id="fp-font-size"
          class="fp-range"
          type="range"
          min="10"
          max="48"
          step="1"
          :value="appearance.fontSize"
          @input="onNumberInput('fontSize', $event)"
        />
      </section>

      <section class="fp-field">
        <div class="fp-field-header">
          <label class="fp-field-label" for="fp-line-height">{{ t('appearance.lineHeight') }}</label>
          <div class="fp-field-value">
            <span>{{ appearance.lineHeight.toFixed(2) }}</span>
            <button
              v-if="isOverridden('lineHeight')"
              class="fp-reset-button"
              type="button"
              :title="t('appearance.resetField')"
              :aria-label="t('appearance.resetField')"
              @click="resetField('lineHeight')"
            >
              ↺
            </button>
          </div>
        </div>
        <input
          id="fp-line-height"
          class="fp-range"
          type="range"
          min="1.2"
          max="2.6"
          step="0.05"
          :value="appearance.lineHeight"
          @input="onNumberInput('lineHeight', $event)"
        />
      </section>

      <section class="fp-field">
        <div class="fp-field-header">
          <label class="fp-field-label" for="fp-letter-spacing">{{ t('appearance.letterSpacing') }}</label>
          <div class="fp-field-value">
            <span>{{ appearance.letterSpacing.toFixed(2) }}em</span>
            <button
              v-if="isOverridden('letterSpacing')"
              class="fp-reset-button"
              type="button"
              :title="t('appearance.resetField')"
              :aria-label="t('appearance.resetField')"
              @click="resetField('letterSpacing')"
            >
              ↺
            </button>
          </div>
        </div>
        <input
          id="fp-letter-spacing"
          class="fp-range"
          type="range"
          min="-0.05"
          max="0.3"
          step="0.01"
          :value="appearance.letterSpacing"
          @input="onNumberInput('letterSpacing', $event)"
        />
      </section>

      <section class="fp-field">
        <div class="fp-field-header">
          <label class="fp-field-label" for="fp-paragraph-spacing">{{ t('appearance.paragraphSpacing') }}</label>
          <div class="fp-field-value">
            <span>{{ appearance.paragraphSpacing.toFixed(2) }}em</span>
            <button
              v-if="isOverridden('paragraphSpacing')"
              class="fp-reset-button"
              type="button"
              :title="t('appearance.resetField')"
              :aria-label="t('appearance.resetField')"
              @click="resetField('paragraphSpacing')"
            >
              ↺
            </button>
          </div>
        </div>
        <input
          id="fp-paragraph-spacing"
          class="fp-range"
          type="range"
          min="0"
          max="3"
          step="0.05"
          :value="appearance.paragraphSpacing"
          @input="onNumberInput('paragraphSpacing', $event)"
        />
      </section>

      <section class="fp-field">
        <div class="fp-field-header">
          <label class="fp-field-label" for="fp-reading-width">{{ t('appearance.readingWidth') }}</label>
          <div class="fp-field-value">
            <span>{{ appearance.readingWidth }}px</span>
            <button
              v-if="isOverridden('readingWidth')"
              class="fp-reset-button"
              type="button"
              :title="t('appearance.resetField')"
              :aria-label="t('appearance.resetField')"
              @click="resetField('readingWidth')"
            >
              ↺
            </button>
          </div>
        </div>
        <input
          id="fp-reading-width"
          class="fp-range"
          type="range"
          min="320"
          max="1400"
          step="10"
          :value="appearance.readingWidth"
          @input="onNumberInput('readingWidth', $event)"
        />
      </section>

      <section class="fp-field">
        <div class="fp-field-header">
          <label class="fp-field-label" for="fp-page-margin">{{ t('appearance.pageMargin') }}</label>
          <div class="fp-field-value">
            <span>{{ appearance.pageMargin }}px</span>
            <button
              v-if="isOverridden('pageMargin')"
              class="fp-reset-button"
              type="button"
              :title="t('appearance.resetField')"
              :aria-label="t('appearance.resetField')"
              @click="resetField('pageMargin')"
            >
              ↺
            </button>
          </div>
        </div>
        <input
          id="fp-page-margin"
          class="fp-range"
          type="range"
          min="0"
          max="120"
          step="2"
          :value="appearance.pageMargin"
          @input="onNumberInput('pageMargin', $event)"
        />
      </section>

      <section class="fp-field">
        <div class="fp-field-header">
          <span class="fp-field-label">{{ t('appearance.textAlign') }}</span>
          <button
            v-if="isOverridden('textAlign')"
            class="fp-reset-button"
            type="button"
            :title="t('appearance.resetField')"
            :aria-label="t('appearance.resetField')"
            @click="resetField('textAlign')"
          >
            ↺
          </button>
        </div>
        <div class="fp-segmented">
          <button
            v-for="align in aligns"
            :key="align"
            class="fp-segment"
            :class="{ 'is-active': appearance.textAlign === align }"
            type="button"
            @click="setField('textAlign', align)"
          >
            {{ t(`appearance.align.${align}`) }}
          </button>
        </div>
      </section>

      <section class="fp-field">
        <span class="fp-field-label">{{ t('appearance.layout') }}</span>
        <div class="fp-segmented">
          <button
            class="fp-segment"
            :class="{ 'is-active': flow === 'paginated' }"
            type="button"
            @click="$emit('set-flow', 'paginated')"
          >
            {{ t('appearance.paginated') }}
          </button>
          <button
            class="fp-segment"
            :class="{ 'is-active': flow === 'scrolled' }"
            type="button"
            @click="$emit('set-flow', 'scrolled')"
          >
            {{ t('appearance.scrolled') }}
          </button>
        </div>
      </section>
    </aside>
  </template>
</template>
