<template>
  <div class="drop-upload" :class="{ drag: isDragging }"
    @click="pick" @dragover.prevent="isDragging = true" @dragleave.prevent="isDragging = false" @drop.prevent="onDrop">
    <input ref="inputRef" type="file" :accept="accept" style="display:none" @change="onPick" />
    <slot>
      <div class="du-inner">{{ isDragging ? '松开即可上传' : '点击选择或将文件拖到此处上传' }}</div>
    </slot>
  </div>
</template>

<script setup>
import { ref } from 'vue'

const props = defineProps({ accept: { type: String, default: 'image/*' } })
const emit = defineEmits(['file', 'bad'])

const inputRef = ref(null)
const isDragging = ref(false)

function pick() { inputRef.value?.click() }

function onPick(e) {
  const f = e.target.files?.[0]
  if (f) emit('file', f)
  e.target.value = ''
}

function onDrop(e) {
  isDragging.value = false
  const f = e.dataTransfer?.files?.[0]
  if (!f) return
  if (props.accept && !f.type.match(props.accept.replace(/\*/g, '.*'))) emit('bad', f)
  else emit('file', f)
}
</script>

<style scoped>
.drop-upload {
  border: 1px dashed var(--el-border-color); border-radius: 8px; padding: 12px;
  cursor: pointer; text-align: center; color: var(--el-text-color-secondary);
  transition: border-color .15s, background .15s;
}
.drop-upload:hover, .drop-upload.drag { border-color: var(--el-color-primary); background: var(--el-color-primary-light-9); }
.du-inner { font-size: 13px; }
</style>