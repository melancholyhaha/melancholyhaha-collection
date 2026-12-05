import { ref, onMounted, onBeforeUnmount } from 'vue'

export function useBreakpoint() {
  const isMobile = ref(false)
  const isTablet = ref(false)
  const isDesktop = ref(true)

  function update() {
    if (typeof window === 'undefined') return
    const w = window.innerWidth
    isMobile.value = w < 768
    isTablet.value = w >= 768 && w < 1200
    isDesktop.value = w >= 1200
  }

  function onChange() { update() }

  let mqMobile
  let mqTablet

  onMounted(() => {
    update()
    mqMobile = window.matchMedia('(max-width: 767px)')
    mqTablet = window.matchMedia('(min-width: 768px) and (max-width: 1199px)')
    mqMobile.addEventListener('change', onChange)
    mqTablet.addEventListener('change', onChange)
  })

  onBeforeUnmount(() => {
    mqMobile?.removeEventListener('change', onChange)
    mqTablet?.removeEventListener('change', onChange)
  })

  return { isMobile, isTablet, isDesktop }
}