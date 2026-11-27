<template>
  <el-popover width="330" trigger="click">
    <template #reference>
      <el-badge :value="notice.count" :hidden="notice.count === 0" :max="99">
        <el-button circle :icon="Bell" />
      </el-badge>
    </template>
    <div v-if="!notice.unacked.length" class="empty-tip">暂无待确认提醒</div>
    <div v-for="u in notice.unacked" :key="u.logId" class="notice-item">
      <div class="flex-1">
        <div class="notice-title">{{ u.title }}</div>
        <div class="notice-time">{{ u.fireAt || '' }}</div>
      </div>
      <el-button size="small" type="primary" @click="notice.ack(u.logId)">确认</el-button>
    </div>
  </el-popover>
</template>

<script setup>
import { Bell } from '@element-plus/icons-vue'
import { useNoticeStore } from '../stores/notice'

const notice = useNoticeStore()
</script>

<style scoped>
.empty-tip { color: var(--el-text-color-secondary); text-align: center; padding: 12px 0; }
.notice-item { display: flex; align-items: center; gap: 10px; padding: 8px 0; border-bottom: 1px solid var(--el-border-color-lighter); }
.notice-item:last-child { border-bottom: none; }
.notice-title { font-weight: 600; }
.notice-time { font-size: 12px; color: var(--el-text-color-secondary); }
.flex-1 { flex: 1; }
</style>