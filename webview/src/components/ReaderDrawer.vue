<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import Codicon from './Codicon.vue'

defineProps<{ title: string; closeLabel: string }>()
defineEmits<{ close: [] }>()
const panel = ref<HTMLDialogElement>()

// 原生模态层隔离键盘焦点，关闭时交还给打开抽屉的按钮。
onMounted(() => panel.value?.showModal())
onBeforeUnmount(() => panel.value?.close())
</script>

<template>
  <dialog
    ref="panel"
    class="fp-drawer"
    :aria-label="title"
    @cancel.prevent="$emit('close')"
    @keydown.esc.prevent="$emit('close')"
  >
    <div class="fp-popover-header">
      <h2>{{ title }}</h2>
      <button class="fp-icon-btn" type="button" :title="closeLabel" :aria-label="closeLabel" @click="$emit('close')">
        <Codicon name="close" />
      </button>
    </div>
    <slot />
  </dialog>
</template>
