<template>
  <div class="tt-grid-wrap">
    <div class="tt-axis">
      <div class="axis-month">节次</div>
      <div v-for="(p, i) in periods" :key="i" class="axis-cell" :style="{ height: rowH + 'px' }">
        <span class="period-label">
          <span class="period-label__no">{{ i + 1 }}</span>
          <span class="period-label__time">{{ p.start }}</span>
        </span>
      </div>
    </div>
    <div class="tt-days-grid">
      <div class="tt-date-row">
        <div v-for="(wd, di) in weekDates" :key="di" class="date-cell" :class="{ today: di + 1 === todayWeekday }">
          <div class="date-dow">{{ DOW[di] }}</div>
          <div class="date-num">{{ wd.month }}<span class="date-num__sep">/</span><span class="date-num__day">{{ wd.dateNum }}</span></div>
        </div>
      </div>
      <div class="tt-cols" :style="{ height: periods.length * rowH + 'px' }">
        <div
          v-for="d in 7"
          :key="d"
          class="tt-col"
          :class="{ today: d === todayWeekday }"
          @contextmenu.prevent="onBlank($event, d)"
        >
          <div
            v-for="c in positionedByDay(d)"
            :key="c.id + '-' + (c.sectionIndex ?? 0)"
            class="course-card"
            :data-course-id="c.id"
            :style="cardStyle(c)"
            :class="{ 'is-skip': c._skip, 'is-search-hit': highlightIds.includes(Number(c.id)) }"
            @click="onCardClick(c)"
            @contextmenu.prevent.stop="onCardCtx($event, c)"
          >
            <div class="course-card__body">
              <div class="course-card__name">{{ c.name }}</div>
              <div class="course-card__room">{{ c._room || c.classroom || '教室待定' }}</div>
              <div class="course-card__meta">{{ c.start_time }}–{{ c.end_time }}<template v-if="c.teacher"> · {{ c.teacher }}</template></div>
            </div>
            <slot name="card-footer" :course="c" />
          </div>
        </div>
        <div class="tt-overlay"><slot name="overlay" /></div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { gridLayout } from '../utils/grid-layout'

const props = defineProps({
  courses: { type: Array, default: () => [] },
  periods: { type: Array, default: () => [] },
  weekDates: { type: Array, default: () => [] },
  todayWeekday: { type: Number, default: 0 },
  rowH: { type: Number, default: 84 },
  readonly: { type: Boolean, default: false },
  highlightIds: { type: Array, default: () => [] }
})
const emit = defineEmits(['card-click', 'card-context', 'blank-context'])

const DOW = ['一', '二', '三', '四', '五', '六', '日']
const TONES = [
  { bg: '#EEF2FF', rgb: '99,102,241', line: 'var(--brand-500)' },
  { bg: '#ECFDF3', rgb: '16,185,129', line: 'var(--ok-500)' },
  { bg: '#FFFBEB', rgb: '245,158,11', line: 'var(--warn-500)' },
  { bg: '#FEF2F2', rgb: '239,68,68', line: 'var(--danger-500)' },
  { bg: '#F5F3FF', rgb: '139,92,246', line: '#8B5CF6' },
  { bg: '#ECFEFF', rgb: '6,182,212', line: '#06B6D4' }
]

function toneOf(c) {
  const s = String(c?.name || '')
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0
  return h % TONES.length
}

function cardStyle(c) {
  const tone = TONES[toneOf(c)]
  return {
    top: c.top + 'px',
    height: c.height + 'px',
    left: c.leftPct + '%',
    width: c.widthPct + '%',
    '--tone-bg': tone.bg,
    '--tone-rgb': tone.rgb,
    '--tone-line': tone.line
  }
}

const periodsRows = computed(() => props.periods.map(p => [p.start, p.end]))

function byDay(d) {
  return props.courses.filter(c => Number(c.weekday) === d)
}

function positionedByDay(d) {
  return gridLayout(byDay(d), periodsRows.value, props.rowH)
}

function onCardClick(c) {
  if (!props.readonly) emit('card-click', c)
}

function onCardCtx(e, c) {
  e.stopPropagation()
  if (props.readonly) emit('card-context', c, e)
}

function onBlank(e, d) {
  const rect = e.currentTarget.getBoundingClientRect()
  const x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 100
  const y = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 100
  emit('blank-context', {
    weekday: d,
    event: e,
    x: Math.min(96, Math.max(0, x)),
    y: Math.min(96, Math.max(0, y))
  })
}
</script>

<style scoped>
.tt-grid-wrap { display: flex; gap: var(--s-2); align-items: flex-start; min-width: 640px; }
.tt-axis { width: 56px; flex-shrink: 0; }
.axis-month {
  height: 56px; box-sizing: border-box; display: flex; align-items: flex-end; justify-content: center;
  font-size: var(--fs-12); font-weight: 700; color: var(--text-2); padding-bottom: var(--s-2);
}
.axis-cell {
  box-sizing: border-box; border-top: 1px solid var(--grid-line-h, #EDF0F5);
  display: flex; align-items: center; justify-content: center;
}
.period-label {
  display: flex; flex-direction: column; align-items: center; gap: 1px;
  background: var(--bg-subtle); border-radius: 6px; padding: 3px 8px;
}
.period-label__no { font-size: var(--fs-12); font-weight: 700; color: var(--text-1); line-height: 1.2; }
.period-label__time { font-size: var(--fs-11); color: var(--text-3); line-height: 1.2; }

.tt-days-grid { flex: 1; min-width: 0; }
.tt-date-row {
  display: grid; grid-template-columns: repeat(7, 1fr); gap: var(--s-1);
  margin-bottom: var(--s-1); height: 56px; align-items: end;
}
.date-cell { text-align: center; padding: 4px 0 6px; border-radius: var(--r-sm); }
.date-cell.today { background: var(--brand-500); }
.date-cell.today .date-dow { color: rgba(255, 255, 255, .82); }
.date-cell.today .date-num, .date-cell.today .date-num__sep { color: #fff; }
.date-dow { font-size: 11px; font-weight: 600; color: var(--text-3); letter-spacing: .04em; }
.date-num { font-size: var(--fs-14); font-weight: 700; color: var(--text-1); }
.date-num__sep { font-size: .8em; font-weight: 500; color: var(--text-3); margin: 0 1px; }
.date-num__day { font-size: var(--fs-16); font-weight: 700; }

.tt-cols { display: grid; grid-template-columns: repeat(7, 1fr); gap: var(--s-1); position: relative; }
.tt-col { position: relative; border-left: 1px solid var(--grid-line-v, #F2F5FA); min-width: 0; }
.tt-col:last-child { border-right: 1px solid var(--grid-line-v, #F2F5FA); }
.tt-col.today { background: rgba(91, 124, 250, .03); }

.course-card {
  position: absolute; box-sizing: border-box; overflow: hidden; z-index: 1;
  display: flex; padding: 0;
  border-radius: var(--r-md);
  border: 1px solid var(--border);
  border-left: 3px solid var(--tone-line, var(--brand-500));
  background: var(--tone-bg, #F7F8FC);
  color: var(--text-1);
  cursor: pointer;
  transition: box-shadow var(--t-fast), transform var(--t-fast);
}
.course-card:hover { transform: translateY(-1px); box-shadow: var(--sh-card); z-index: 5; }
.course-card.is-skip { opacity: .45; }
.course-card.is-skip .course-card__name { text-decoration: line-through; }
.course-card.is-search-hit { outline: 2px solid var(--warn-500); outline-offset: -2px; animation: hit-pulse .9s ease 2; }
@keyframes hit-pulse { 50% { box-shadow: 0 0 0 3px rgba(245, 158, 11, .35); } }
.course-card__body {
  flex: 1; min-width: 0; display: flex; flex-direction: column; justify-content: space-between;
  gap: 2px; padding: 9px 10px;
}
.course-card__name {
  font-size: clamp(12px, 1.02vw, 15px); font-weight: 700; line-height: 1.25;
  display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
}
.course-card__room { font-size: 12.5px; font-weight: 600; color: var(--text-1); opacity: .92; }
.course-card__meta {
  font-size: 10.5px; color: var(--text-3);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}

.tt-overlay { position: absolute; inset: 0; pointer-events: none; }
</style>