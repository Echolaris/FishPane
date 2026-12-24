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
    <section class="fp-modal fp-shortcuts-modal" role="dialog" :aria-label="t('shortcuts.title')">
      <div class="fp-popover-header">
        <h2>{{ t('shortcuts.title') }}</h2>
        <button class="fp-icon-btn fp-icon-btn--close" type="button" :aria-label="t('toolbar.close')" @click="emit('close')">×</button>
      </div>
      <div class="fp-shortcuts-grid">
        <h3>{{ t('shortcuts.paging') }}</h3>
        <span>{{ t('shortcuts.next') }}</span><kbd>{{ t('shortcuts.nextKeys') }}</kbd>
        <span>{{ t('shortcuts.prev') }}</span><kbd>{{ t('shortcuts.prevKeys') }}</kbd>
        <h3>{{ t('shortcuts.history') }}</h3>
        <span>{{ t('shortcuts.back') }}</span><kbd>{{ t('shortcuts.backKeys') }}</kbd>
        <span>{{ t('shortcuts.forward') }}</span><kbd>{{ t('shortcuts.forwardKeys') }}</kbd>
        <h3>{{ t('shortcuts.view') }}</h3>
        <span>{{ t('shortcuts.search') }}</span><kbd>{{ t('shortcuts.searchKeys') }}</kbd>
        <span>{{ t('shortcuts.dive') }}</span><kbd>{{ t('shortcuts.diveKeys') }}</kbd>
        <span>{{ t('shortcuts.help') }}</span><kbd>{{ t('shortcuts.helpKeys') }}</kbd>
        <h3>{{ t('shortcuts.mouse') }}</h3>
        <span>{{ t('shortcuts.wheel') }}</span><kbd>{{ t('shortcuts.wheelKeys') }}</kbd>
        <span>{{ t('shortcuts.clickZones') }}</span><kbd>{{ t('shortcuts.clickZonesKeys') }}</kbd>
      </div>
      <p class="fp-shortcuts-tip">{{ t('shortcuts.tip') }}</p>
    </section>
  </template>
</template>
