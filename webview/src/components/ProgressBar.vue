<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import type { UiLanguage } from '../../../src/shared/protocol'
import { createTranslator } from '../i18n'

const props = defineProps<{
  fraction: number
  chapter?: string
  page?: number
  pages?: number
  language: UiLanguage
}>()

const emit = defineEmits<{
  (event: 'seek', fraction: number): void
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

function onInput(event: Event): void {
  local.value = Number((event.target as HTMLInputElement).value)
}

function onChange(event: Event): void {
  const value = Number((event.target as HTMLInputElement).value)
  emit('seek', value / 1000)
}
</script>

<template>
  <footer class="fp-progress">
    <div class="fp-progress-info">
      <span class="fp-progress-chapter" :title="chapter">{{ chapter || '' }}</span>
      <span class="fp-progress-meta">
        <span v-if="page && pages" class="fp-progress-pages">{{ t('progress.pageOf', { page, pages }) }}</span>
        <span class="fp-progress-percent">{{ t('progress.percent', { percent }) }}</span>
      </span>
    </div>
    <div class="fp-progress-track">
      <div class="fp-progress-fill" :style="{ width: `${percent}%` }"></div>
      <input
        class="fp-progress-range"
        type="range"
        min="0"
        max="1000"
        :value="local"
        :aria-label="t('progress.seek')"
        @input="onInput"
        @change="onChange"
      />
    </div>
  </footer>
</template>
