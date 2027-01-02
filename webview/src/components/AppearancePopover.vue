<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import type { AppearanceSettings, FlowMode } from '../../../src/shared/configuration'
import {
  APPEARANCE_FIELDS,
  DEFAULT_APPEARANCE,
  resolveTheme,
} from '../../../src/shared/configuration'
import type { UiLanguage } from '../../../src/shared/protocol'
import { createTranslator } from '../i18n'
import StepperField from './StepperField.vue'
import SwitchRow from './SwitchRow.vue'
import { onHostMessage, postToHost } from '../state/vscodeBridge'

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
  (event: 'save-global'): void
  (event: 'close'): void
}>()

const t = computed(() => createTranslator(props.language))

const themes = ['vscode', 'paper', 'sepia', 'eye', 'night', 'custom'] as const
const fonts = ['system', 'serif', 'sans', 'kai', 'fangsong', 'mono', 'custom'] as const
const aligns = ['start', 'justify', 'center', 'left', 'right'] as const
const tabs = [
  { id: 'theme' },
  { id: 'typography' },
  { id: 'layout' },
] as const
type AppearanceTab = (typeof tabs)[number]['id']
const activeTab = ref<AppearanceTab>('theme')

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

function onFontChange(event: Event): void {
  const selected = (event.target as HTMLSelectElement).value
  const font = fonts.find(item => item === selected)
  if (font) setField('fontFamily', font)
}

function resetAll(): void {
  emit('update-overrides', {})
}

function onColorInput(key: 'customBackground' | 'customForeground', event: Event): void {
  setField(key, (event.target as HTMLInputElement).value)
}

const MAX_LOCAL_FONT_OPTIONS = 200
let cachedLocalFonts: string[] | undefined
const localFonts = ref<string[]>(cachedLocalFonts ?? [])
const localFontsState = ref<'idle' | 'loading' | 'ready' | 'unavailable'>(cachedLocalFonts ? 'ready' : 'idle')
const localFontFilter = ref('')
let hostFontTimer: number | undefined
let disposeFontListener: (() => void) | undefined
let fontRequestSeq = 0

const filteredLocalFonts = computed(() => {
  const keyword = localFontFilter.value.trim().toLowerCase()
  const source = localFonts.value
  const matched = keyword ? source.filter((family) => family.toLowerCase().includes(keyword)) : source
  return matched.slice(0, MAX_LOCAL_FONT_OPTIONS)
})

function previewFontFamily(family: string): string {
  return `"${family.replace(/["'\\]/g, '')}", sans-serif`
}

function normalizeLocalFonts(values: unknown[]): string[] {
  const seen = new Set<string>()
  const families: string[] = []
  for (const value of values) {
    if (typeof value !== 'string') continue
    const trimmed = value.trim()
    if (!trimmed) continue
    const key = trimmed.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    families.push(trimmed)
  }
  return families.sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' })).slice(0, 5000)
}

function clearHostFontTimer(): void {
  if (hostFontTimer !== undefined) {
    window.clearTimeout(hostFontTimer)
    hostFontTimer = undefined
  }
}

function applyLocalFonts(values: unknown[]): boolean {
  const families = normalizeLocalFonts(values)
  if (families.length === 0) return false
  clearHostFontTimer()
  cachedLocalFonts = families
  localFonts.value = families
  localFontsState.value = 'ready'
  return true
}

function loadLocalFonts(): void {
  if (cachedLocalFonts) {
    localFonts.value = cachedLocalFonts
    localFontsState.value = 'ready'
    return
  }
  const seq = ++fontRequestSeq
  localFontsState.value = 'loading'
  clearHostFontTimer()
  postToHost({ type: 'list-local-fonts' })

  const query = (window as unknown as { queryLocalFonts?: () => Promise<{ family?: unknown }[]> }).queryLocalFonts
  if (typeof query === 'function') {
    try {
      const request = query.call(window)
      request
        .then((list) => {
          if (seq === fontRequestSeq) applyLocalFonts(list.map((item) => item?.family))
        })
        .catch(() => {})
    } catch {
      // 浏览器不支持时等待宿主返回
    }
  }

  hostFontTimer = window.setTimeout(() => {
    hostFontTimer = undefined
    if (seq === fontRequestSeq && localFontsState.value === 'loading') localFontsState.value = 'unavailable'
  }, 2500)
}

onMounted(() => {
  disposeFontListener = onHostMessage((message) => {
    if (message.type === 'local-fonts') applyLocalFonts(message.fonts)
  })
})

onBeforeUnmount(() => {
  disposeFontListener?.()
  clearHostFontTimer()
})

function selectInstalledFont(family: string): void {
  emit('update-overrides', { ...props.overrides, fontFamily: 'custom', customFontFamily: family })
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
          <button class="fp-icon-btn fp-icon-btn--close" type="button" :aria-label="t('toolbar.close')" @click="$emit('close')">×</button>
        </div>
      </div>

      <div class="fp-tabs" role="tablist">
        <button
          v-for="tab in tabs"
          :key="tab.id"
          class="fp-tab"
          :class="{ 'is-active': activeTab === tab.id }"
          type="button"
          role="tab"
          :aria-selected="activeTab === tab.id"
          @click="activeTab = tab.id"
        >
          {{ t(`appearance.tab.${tab.id}`) }}
        </button>
      </div>

      <div v-show="activeTab === 'theme'" class="fp-tab-panel" role="tabpanel">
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
          <span class="fp-field-label">{{ t('appearance.font') }}</span>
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
          class="fp-input"
          :aria-label="t('appearance.font')"
          :value="appearance.fontFamily"
          @change="onFontChange"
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
        <template v-if="appearance.fontFamily === 'custom'">
          <button
            v-if="localFontsState === 'idle'"
            class="fp-local-font-load"
            type="button"
            @click="loadLocalFonts"
          >
            {{ t('appearance.loadLocalFonts') }}
          </button>
          <p v-else-if="localFontsState === 'loading'" class="fp-font-hint">
            {{ t('appearance.localFontsLoading') }}
          </p>
          <p v-else-if="localFontsState === 'unavailable'" class="fp-font-hint">
            {{ t('appearance.localFontUnavailable') }}
          </p>
          <template v-else>
            <input
              v-model="localFontFilter"
              class="fp-input fp-font-search"
              type="search"
              :placeholder="t('appearance.localFontSearch')"
              :aria-label="t('appearance.localFontSearch')"
            />
            <p v-if="filteredLocalFonts.length === 0" class="fp-font-hint">
              {{ t('appearance.localFontEmpty') }}
            </p>
            <div v-else class="fp-font-list" role="listbox" :aria-label="t('appearance.loadLocalFonts')">
              <button
                v-for="family in filteredLocalFonts"
                :key="family"
                class="fp-font-item"
                :class="{ 'is-active': appearance.customFontFamily === family }"
                type="button"
                role="option"
                :aria-selected="appearance.customFontFamily === family"
                :style="{ fontFamily: previewFontFamily(family) }"
                @click="selectInstalledFont(family)"
              >
                {{ family }}
              </button>
            </div>
          </template>
        </template>
      </section>
      </div>

      <div v-show="activeTab === 'typography'" class="fp-tab-panel" role="tabpanel">
      <StepperField
        :label="t('appearance.fontSize')"
        :model-value="appearance.fontSize"
        :min="10"
        :max="48"
        :step="1"
        :display="`${appearance.fontSize}px`"
        :overridden="isOverridden('fontSize')"
        :reset-title="t('appearance.resetField')"
        @update:model-value="setField('fontSize', $event)"
        @reset="resetField('fontSize')"
      />
      <StepperField
        :label="t('appearance.lineHeight')"
        :model-value="appearance.lineHeight"
        :min="1.2"
        :max="2.6"
        :step="0.05"
        :display="appearance.lineHeight.toFixed(2)"
        :overridden="isOverridden('lineHeight')"
        :reset-title="t('appearance.resetField')"
        @update:model-value="setField('lineHeight', $event)"
        @reset="resetField('lineHeight')"
      />
      <StepperField
        :label="t('appearance.letterSpacing')"
        :model-value="appearance.letterSpacing"
        :min="-0.05"
        :max="0.3"
        :step="0.01"
        :display="`${appearance.letterSpacing.toFixed(2)}em`"
        :overridden="isOverridden('letterSpacing')"
        :reset-title="t('appearance.resetField')"
        @update:model-value="setField('letterSpacing', $event)"
        @reset="resetField('letterSpacing')"
      />
      <StepperField
        :label="t('appearance.paragraphSpacing')"
        :model-value="appearance.paragraphSpacing"
        :min="0"
        :max="3"
        :step="0.05"
        :display="`${appearance.paragraphSpacing.toFixed(2)}em`"
        :overridden="isOverridden('paragraphSpacing')"
        :reset-title="t('appearance.resetField')"
        @update:model-value="setField('paragraphSpacing', $event)"
        @reset="resetField('paragraphSpacing')"
      />
      <StepperField
        :label="t('appearance.readingWidth')"
        :model-value="appearance.readingWidth"
        :min="320"
        :max="1400"
        :step="10"
        :display="`${appearance.readingWidth}px`"
        :overridden="isOverridden('readingWidth')"
        :reset-title="t('appearance.resetField')"
        @update:model-value="setField('readingWidth', $event)"
        @reset="resetField('readingWidth')"
      />
      <StepperField
        :label="t('appearance.pageMargin')"
        :model-value="appearance.pageMargin"
        :min="0"
        :max="120"
        :step="2"
        :display="`${appearance.pageMargin}px`"
        :overridden="isOverridden('pageMargin')"
        :reset-title="t('appearance.resetField')"
        @update:model-value="setField('pageMargin', $event)"
        @reset="resetField('pageMargin')"
      />
      <p class="fp-font-hint">{{ t('appearance.autoFit') }}</p>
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
      </div>

      <div v-show="activeTab === 'layout'" class="fp-tab-panel" role="tabpanel">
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
      <section class="fp-field">
        <span class="fp-field-label">{{ t('appearance.progressDisplay') }}</span>
        <div class="fp-switch-list">
          <SwitchRow
            :label="t('appearance.showPercent')"
            :model-value="appearance.showPercent"
            :overridden="isOverridden('showPercent')"
            :reset-title="t('appearance.resetField')"
            @update:model-value="setField('showPercent', $event)"
            @reset="resetField('showPercent')"
          />
          <SwitchRow
            :label="t('appearance.showChapterPercent')"
            :model-value="appearance.showChapterPercent"
            :overridden="isOverridden('showChapterPercent')"
            :reset-title="t('appearance.resetField')"
            @update:model-value="setField('showChapterPercent', $event)"
            @reset="resetField('showChapterPercent')"
          />
        </div>
      </section>
      </div>

      <section class="fp-field fp-appearance-footer">
        <p class="fp-font-hint">{{ t('appearance.bookOverride') }}</p>
        <div class="fp-default-actions">
          <button class="fp-link-button" :disabled="!hasOverrides" type="button" @click="resetAll">
            {{ t('appearance.followAll') }}
          </button>
          <button class="fp-link-button" type="button" :title="t('appearance.saveGlobalHint')" @click="$emit('save-global')">
            {{ t('appearance.saveGlobal') }}
          </button>
        </div>
      </section>
    </aside>
  </template>
</template>
