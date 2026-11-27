<template>
  <div>
    <div class="page-title">{{ name }}</div>
    <el-empty description="该模块开发中（对应阶段见 DEVELOPMENT-PLAN.md）" />
  </div>
</template>

<script setup>
defineProps({ name: { type: String, default: '模块' } })
</script>