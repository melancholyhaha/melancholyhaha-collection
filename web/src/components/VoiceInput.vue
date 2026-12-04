<template>
  <el-tooltip :content="tooltipText" placement="top">
    <el-button :type="listening ? 'danger' : 'default'" :circle="circle" size="large" @click="toggle">
      <el-icon v-if="!listening"><component :is="Microphone" /></el-icon>
      <el-icon v-else class="mic-blink"><component :is="Microphone" /></el-icon>
      <span v-if="!circle" style="margin-left: 6px">{{ listening ? '在听…点停止' : '语音' }}</span>
    </el-button>
  </el-tooltip>
</template>

<script setup>
import { ref, computed, onUnmounted } from 'vue'
import { ElMessage } from 'element-plus'
import { Microphone } from '@element-plus/icons-vue'
import { get } from '../api'

const props = defineProps({ circle: { type: Boolean, default: false } })
const emit = defineEmits(['result'])

const supported = !!(window.SpeechRecognition || window.webkitSpeechRecognition)
const listening = ref(false)
let rec = null
let serverRec = null
let lastNativeFailed = false
let cachedAsrKey = null

const tooltipText = computed(() => {
  if (listening.value) return '在听…点一下停止'
  if (supported && !lastNativeFailed) return '语音输入（点一下说话）'
  return '语音输入（点一下说话，用服务端转写）'
})

function arrayBufferToBase64(buf) {
  const bytes = new Uint8Array(buf)
  let bin = ''
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i])
  return btoa(bin)
}

async function getAsrKey() {
  if (cachedAsrKey !== null) return cachedAsrKey
  const s = await get('/api/settings')
  cachedAsrKey = String(s.asrKey || '')
  return cachedAsrKey
}

// 服务端 ASR 降级通道：浏览器语音不可用（国内 Chrome 无结果）或本就不支持时，
// 用 MediaRecorder 录音 → base64 → POST /api/ai/asr（后端用 asrKey 转发）
async function startServerRecording() {
  const asrKey = await getAsrKey()
  if (!asrKey) {
    ElMessage.warning('未配置语音识别密钥，可在设置 → AI 服务 中填写')
    return
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    const chunks = []
    const mr = new MediaRecorder(stream)
    mr.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data) }
    mr.onstop = async () => {
      stream.getTracks().forEach(t => t.stop())
      listening.value = false
      try {
        const blob = new Blob(chunks, { type: mr.mimeType || 'audio/webm' })
        const audio = 'data:audio/webm;base64,' + arrayBufferToBase64(await blob.arrayBuffer())
        const r = await fetch('/api/ai/asr', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ audio, mime: mr.mimeType || 'audio/webm' }) })
        const j = await r.json()
        if (!r.ok || !j.text) {
          ElMessage.error(j.error || `语音识别失败（HTTP ${r.status}）`)
          return
        }
        emit('result', j.text)
        ElMessage.success(`已识别：${j.text}`)
      } catch (e) {
        ElMessage.error(`语音识别失败：${String(e.message || e)}`)
      }
    }
    mr.start()
    serverRec = mr
    listening.value = true
  } catch {
    ElMessage.error('无法访问麦克风，请在浏览器地址栏允许麦克风权限')
    listening.value = false
  }
}

function toggle() {
  if (listening.value) {
    if (serverRec) serverRec.stop()
    else rec?.stop()
    return
  }
  // 浏览器原生语音不可用（不支持，或国内 Chrome 走 Google 服务失败过）→ 走服务端转写
  if (!supported || lastNativeFailed) {
    startServerRecording()
    return
  }
  startNativeRecognition()
}

function startNativeRecognition() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition
  rec = new SR()
  rec.lang = 'zh-CN'
  rec.interimResults = false
  rec.maxAlternatives = 1
  rec.onresult = (e) => {
    const text = e.results?.[0]?.[0]?.transcript || ''
    if (text) {
      lastNativeFailed = false
      emit('result', text)
      ElMessage.success(`已识别：${text}`)
    }
  }
  rec.onend = () => { listening.value = false }
  rec.onerror = (e) => {
    listening.value = false
    if (e.error === 'not-allowed') {
      ElMessage.error('麦克风权限被拒绝，请在浏览器地址栏允许麦克风')
    } else if (e.error === 'network' || e.error === 'service-not-allowed') {
      // 国内 Chrome 典型：浏览器语音服务不可达 → 自动降级为服务端转写（录音上传）
      lastNativeFailed = true
      ElMessage.warning('浏览器语音服务不可用，已切换为录音转写模式')
      startServerRecording()
    } else if (e.error !== 'aborted' && e.error !== 'no-speech') {
      ElMessage.error(`语音识别失败：${e.error}`)
    }
  }
  rec.start()
  listening.value = true
}

onUnmounted(() => { rec?.stop(); serverRec?.stop() })
</script>

<style scoped>
.mic-blink { animation: blink 1s infinite; }
@keyframes blink { 50% { opacity: .35; } }
</style>