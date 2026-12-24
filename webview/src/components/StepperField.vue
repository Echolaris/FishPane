<script setup lang="ts">
const props = defineProps<{
  label: string
  modelValue: number
  min: number
  max: number
  step: number
  display: string
  overridden: boolean
  resetTitle: string
}>()

const emit = defineEmits<{
  (event: 'update:modelValue', value: number): void
  (event: 'reset'): void
}>()

function clamp(value: number): number {
  return Math.min(props.max, Math.max(props.min, value))
}

function stepBy(delta: number): void {
  const next = Math.round((props.modelValue + delta) / props.step) * props.step
  emit('update:modelValue', clamp(Number(next.toFixed(4))))
}

function onInput(event: Event): void {
  const value = Number((event.target as HTMLInputElement).value)
  if (Number.isFinite(value)) emit('update:modelValue', clamp(value))
}
</script>

<template>
  <section class="fp-field">
    <div class="fp-field-header">
      <span class="fp-field-label">{{ label }}</span>
      <div class="fp-field-value">
        <span>{{ display }}</span>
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
      </div>
    </div>
    <div class="fp-stepper">
      <button
        class="fp-stepper-btn"
        type="button"
        :disabled="modelValue <= min"
        :aria-label="`${label} -`"
        @click="stepBy(-step)"
      >
        −
      </button>
      <input
        class="fp-slider"
        type="range"
        :min="min"
        :max="max"
        :step="step"
        :value="modelValue"
        :aria-label="label"
        @input="onInput"
      />
      <button
        class="fp-stepper-btn"
        type="button"
        :disabled="modelValue >= max"
        :aria-label="`${label} +`"
        @click="stepBy(step)"
      >
        +
      </button>
    </div>
  </section>
</template>
