<script setup lang="ts">
import { computed } from 'vue'
import type { UiLanguage } from '../../../src/shared/protocol'
import { createTranslator } from '../i18n'

const props = defineProps<{
  image: { src: string; alt: string } | null
  language: UiLanguage
}>()

const emit = defineEmits<{ (event: 'close'): void }>()
const t = computed(() => createTranslator(props.language))
</script>

<template>
  <div v-if="image" class="fp-lightbox" role="dialog" :aria-label="image.alt || t('lightbox.close')" @click="emit('close')">
    <button class="fp-lightbox-close" type="button" :aria-label="t('lightbox.close')" @click.stop="emit('close')">×</button>
    <img :src="image.src" :alt="image.alt" @click.stop />
    <p v-if="image.alt" class="fp-lightbox-caption">{{ image.alt }}</p>
  </div>
</template>
