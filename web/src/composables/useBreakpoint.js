import { ref } from 'vue'

// 三档断点（与计划一致）：手机 <768、平板 768–1199、桌面 ≥1200；模块级单例，全局共享监听
const isMobile = ref(false)
const isTablet = ref(false)
const isDesktop = ref(true)
let bound = false

function update() {
  isMobile.value = mqM.matches
  isTablet.value = mqT.matches
  isDesktop.value = !mqM.matches && !mqT.matches
}

let mqM, mqT

export function useBreakpoint() {
  if (!bound && typeof window !== 'undefined') {
    mqM = window.matchMedia('(max-width: 767px)')
    mqT = window.matchMedia('(min-width: 768px) and (max-width: 1199px)')
    mqM.addEventListener('change', update)
    mqT.addEventListener('change', update)
    update()
    bound = true
  }
  return { isMobile, isTablet, isDesktop }
}