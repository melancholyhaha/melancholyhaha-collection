<template>
  <div v-loading="loading" class="review">
    <div class="review-head">
      <div>
        <h2 class="review-title">周复盘</h2>
        <p class="muted review-range">
          <template v-if="r.week">{{ r.week.start }} ~ {{ r.week.end }}</template>
          <span v-if="r.week?.number"> · 第 {{ r.week.number }} 教学周</span>
        </p>
      </div>
      <div class="review-nav">
        <el-button size="small" @click="shift(-1)">← 上周</el-button>
        <el-button size="small" :disabled="offset >= 0" @click="shift(1)">下周 →</el-button>
      </div>
    </div>

    <div class="review-grid">
      <div class="review-item card">
        <div class="review-item__emoji">📚</div>
        <div class="review-item__body">
          <div class="review-item__label">课程</div>
          <div class="review-item__main">本周 {{ r.courses?.count || 0 }} 节课</div>
          <div class="muted">{{ r.courses?.days || 0 }} 天有课</div>
        </div>
      </div>

      <div class="review-item card">
        <div class="review-item__emoji">✅</div>
        <div class="review-item__body">
          <div class="review-item__label">待办</div>
          <div class="review-item__main">完成 {{ r.todos?.done || 0 }} 个</div>
          <div class="muted">
            逾期 {{ r.todos?.overdue || 0 }} 个
            <span v-if="r.todos?.deltaOverdue" :class="r.todos.deltaOverdue > 0 ? 'up' : 'down'">
              （比上周{{ r.todos.deltaOverdue > 0 ? '多' : '少' }} {{ Math.abs(r.todos.deltaOverdue) }} 个）
            </span>
          </div>
        </div>
      </div>

      <div class="review-item card">
        <div class="review-item__emoji">💰</div>
        <div class="review-item__body">
          <div class="review-item__label">花销</div>
          <div class="review-item__main">花了 {{ r.money?.spent ?? 0 }} 元</div>
          <div class="muted">
            <template v-if="r.money?.topCategory">最大头是{{ r.money.topCategory }}（{{ r.money.topAmount }} 元）</template>
            <template v-else>本周没有记账</template>
          </div>
        </div>
      </div>

      <div class="review-item card">
        <div class="review-item__emoji">🏃</div>
        <div class="review-item__body">
          <div class="review-item__label">训练</div>
          <div class="review-item__main">练了 {{ r.workouts?.sessions || 0 }} 次</div>
          <div class="muted">共 {{ r.workouts?.sets || 0 }} 组</div>
        </div>
      </div>

      <div class="review-item card">
        <div class="review-item__emoji">⏱️</div>
        <div class="review-item__body">
          <div class="review-item__label">专注</div>
          <div class="review-item__main">{{ r.pomodoro?.minutes || 0 }} 分钟</div>
          <div class="muted">{{ r.pomodoro?.sessions || 0 }} 个番茄钟</div>
        </div>
      </div>

      <div class="review-item card">
        <div class="review-item__emoji">🎵</div>
        <div class="review-item__body">
          <div class="review-item__label">最常回听</div>
          <template v-if="r.music">
            <div class="review-item__main truncate">{{ r.music.title }}</div>
            <div class="muted truncate">{{ r.music.subtitle || '—' }} · 共听过 {{ r.music.play_count }} 次</div>
          </template>
          <div v-else class="muted">还没有收藏</div>
        </div>
      </div>

      <div class="review-item card">
        <div class="review-item__emoji">😊</div>
        <div class="review-item__body">
          <div class="review-item__label">心情</div>
          <div class="review-item__main">均值 {{ r.mood?.avg ?? '—' }}</div>
          <div class="muted">
            <template v-if="r.mood?.bestDay">最好的是{{ r.mood.bestDay }}</template>
            <template v-else>本周还没记录心情</template>
          </div>
        </div>
      </div>
    </div>

    <div class="review-summary card">
      <div class="review-summary__title">一句话总结</div>
      <p class="review-summary__text">{{ summary }}</p>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { get } from '../api'

const offset = ref(0)
const r = ref({})
const loading = ref(false)

async function load() {
  loading.value = true
  try {
    r.value = await get(`/api/review/week?offset=${offset.value}`)
  } finally {
    loading.value = false
  }
}

function shift(n) {
  const next = offset.value + n
  offset.value = next > 0 ? 0 : next
  load()
}

const summary = computed(() => {
  const parts = []
  const c = r.value.courses?.count || 0
  if (c) parts.push(`上了 ${c} 节课`)
  const td = r.value.todos?.done || 0
  if (td) parts.push(`完成 ${td} 个待办`)
  const to = r.value.todos?.overdue || 0
  if (to) parts.push(`其中逾期 ${to} 个`)
  const m = r.value.money?.spent || 0
  if (m) parts.push(`花了 ${m} 元`)
  const w = r.value.workouts?.sessions || 0
  if (w) parts.push(`训练 ${w} 次`)
  const mood = r.value.mood?.avg
  if (mood) parts.push(`心情均值 ${mood}`)
  if (!parts.length) return '这一周安安静静，没有太多记录。'
  return `${parts.join('，')}。`
})

onMounted(load)
</script>

<style scoped>
.review { display: flex; flex-direction: column; gap: var(--s-4); }
.review-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--s-4);
  flex-wrap: wrap;
}
.review-title { margin: 0 0 2px; font-size: var(--fs-22); font-weight: 650; color: var(--text-1); }
.review-range { margin: 0; }
.review-nav { display: flex; gap: var(--s-2); }
.review-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
  gap: var(--s-3);
}
.review-item {
  display: flex;
  gap: var(--s-3);
  align-items: flex-start;
  padding: var(--s-4);
}
.review-item__emoji { font-size: 26px; line-height: 1; }
.review-item__body { min-width: 0; }
.review-item__label { font-size: var(--fs-12); color: var(--text-3); }
.review-item__main { font-size: var(--fs-16); font-weight: 650; color: var(--text-1); margin: 2px 0; }
.review-summary { padding: var(--s-4); }
.review-summary__title { font-weight: 650; color: var(--text-1); margin-bottom: var(--s-2); }
.review-summary__text { margin: 0; color: var(--text-2); line-height: 1.7; }
.up { color: var(--danger-500); }
.down { color: var(--ok-500); }

@media (max-width: 767px) {
  .review-grid { grid-template-columns: 1fr; }
}
</style>