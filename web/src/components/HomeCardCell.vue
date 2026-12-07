<script setup>
import { computed, inject } from 'vue'

const props = defineProps({
  cardKey: { type: String, required: true },
  order: { type: Number, default: 0 },
  wide: { type: Boolean, default: false },
  span: { type: Number, default: 0 }
})

const drag = inject('homeCardDrag', null)
const effectiveSpan = computed(() => props.span || (drag?.spanOf ? drag.spanOf(props.cardKey) : 1))
</script>

<template>
  <div
    class="grid-cell"
    :class="{ 'is-drag-source': drag?.state.key === cardKey, 'is-drop-target': drag?.state.over === cardKey }"
    :data-wide="wide ? 'true' : undefined"
    :data-span="effectiveSpan === 2 ? '2' : undefined"
    :style="{ order }"
    @dragover.prevent="drag && drag.over(cardKey)"
    @dragleave="drag && drag.leave(cardKey)"
    @drop.prevent="drag && drag.drop(cardKey)"
  >
    <span
      class="drag-handle"
      draggable="true"
      title="拖动调整位置"
      @dragstart="drag && drag.start(cardKey, $event)"
      @dragend="drag && drag.end()"
    >⠿</span>
    <slot />
  </div>
</template>

<style scoped>
.grid-cell { position: relative; min-width: 0; }
.grid-cell[data-wide="true"] { grid-column: 1 / -1; }
@media (min-width: 1200px) {
  .grid-cell[data-span="2"] { grid-column: span 2; }
}
.drag-handle {
  position: absolute;
  top: -8px;
  right: -8px;
  z-index: 5;
  width: 18px;
  height: 18px;
  line-height: 18px;
  text-align: center;
  font-size: 13px;
  color: var(--text-3);
  background: var(--bg-card);
  border: 1px solid var(--border);
  border-radius: 50%;
  cursor: grab;
  opacity: 0;
  transition: opacity .18s;
  user-select: none;
}
.grid-cell:hover .drag-handle { opacity: 1; }
.drag-handle:active { cursor: grabbing; }
.grid-cell.is-drag-source { opacity: .4; }
.grid-cell.is-drop-target {
  outline: 2px solid var(--brand-500);
  outline-offset: 2px;
  border-radius: var(--r-md);
}
@media (max-width: 767px) {
  .grid-cell[data-wide="true"] { grid-column: auto; }
  .drag-handle { opacity: 1; }
}
</style>