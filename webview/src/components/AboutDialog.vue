<script setup lang="ts">
import { computed } from 'vue'
import type { UiLanguage } from '../../../src/shared/protocol'
import { createTranslator } from '../i18n'

const props = defineProps<{
  open: boolean
  language: UiLanguage
}>()

const emit = defineEmits<{ (event: 'close'): void }>()
const t = computed(() => createTranslator(props.language))
</script>

<template>
  <template v-if="open">
    <div class="fp-modal-backdrop" @click="emit('close')"></div>
    <section class="fp-modal fp-about-modal" role="dialog" :aria-label="t('about.title')">
      <div class="fp-popover-header">
        <h2>{{ t('about.title') }}</h2>
        <button class="fp-icon-btn fp-icon-btn--close" type="button" :aria-label="t('toolbar.close')" @click="emit('close')">×</button>
      </div>
      <p class="fp-about-name">{{ t('appName') }}</p>
      <p>{{ t('about.description') }}</p>
      <p class="fp-about-meta">{{ t('about.version') }} · {{ t('about.license') }}</p>
    </section>
  </template>
</template>
