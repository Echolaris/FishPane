<script setup lang="ts">
defineProps<{
  label: string
  modelValue: boolean
  overridden: boolean
  resetTitle: string
}>()

defineEmits<{
  (event: 'update:modelValue', value: boolean): void
  (event: 'reset'): void
}>()
</script>

<template>
  <div class="fp-switch-row">
    <span class="fp-switch-label">{{ label }}</span>
    <span class="fp-switch-controls">
      <button
        class="fp-switch"
        :class="{ 'is-on': modelValue }"
        type="button"
        role="switch"
        :aria-checked="modelValue"
        :aria-label="label"
        @click="$emit('update:modelValue', !modelValue)"
      >
        <span class="fp-switch-knob"></span>
      </button>
      <button
        v-if="overridden"
        class="fp-reset-button"
        type="button"
        :title="resetTitle"
        :aria-label="resetTitle"
        @click="$emit('reset')"
      >
        ↺
      </button>
    </span>
  </div>
</template>
