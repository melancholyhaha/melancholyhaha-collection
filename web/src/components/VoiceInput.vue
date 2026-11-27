<template>
  <el-tooltip :content="supported ? '语音输入（点一下说话）' : '当前浏览器不支持语音识别，请用 Edge 打开本应用'" placement="top">
    <el-button :type="listening ? 'danger' : 'default'" :circle="circle" size="large" @click="toggle">
      <el-icon v-if="!listening"><component :is="Microphone" /></el-icon>
      <el-icon v-else class="mic-blink"><component :is="Microphone" /></el-icon>
      <span v-if="!circle" style="margin-left: 6px">{{ listening ? '在听…点停止' : '语音' }}</span>
    </el-button>
  </el-tooltip>
</template>

<script setup>
import { ref, onUnmounted } from 'vue'
import { ElMessage } from 'element-plus'
import { Microphone } from '@element-plus/icons-vue'

const props = defineProps({ circle: { type: Boolean, default: false } })
const emit = defineEmits(['result'])

const supported = !!(window.SpeechRecognition || window.webkitSpeechRecognition)
const listening = ref(false)
let rec = null

function toggle() {
  if (!supported) {
    ElMessage.warning('当前浏览器不支持语音识别，请用 Edge 浏览器打开本应用')
    return
  }
  if (listening.value) {
    rec?.stop()
    return
  }
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition
  rec = new SR()
  rec.lang = 'zh-CN'
  rec.interimResults = false
  rec.maxAlternatives = 1
  rec.onresult = (e) => {
    const text = e.results?.[0]?.[0]?.transcript || ''
    if (text) {
      emit('result', text)
      ElMessage.success(`已识别：${text}`)
    }
  }
  rec.onend = () => { listening.value = false }
  rec.onerror = (e) => {
    listening.value = false
    if (e.error === 'not-allowed') ElMessage.error('麦克风权限被拒绝，请在浏览器地址栏允许麦克风')
    else if (e.error === 'network') ElMessage.error('语音识别需要联网')
    else if (e.error !== 'aborted' && e.error !== 'no-speech') ElMessage.error(`语音识别失败：${e.error}`)
  }
  rec.start()
  listening.value = true
}

onUnmounted(() => rec?.stop())
</script>

<style scoped>
.mic-blink { animation: blink 1s infinite; }
@keyframes blink { 50% { opacity: .35; } }
</style>