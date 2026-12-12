<template>
  <canvas ref="canvas" class="theme-particles" aria-hidden="true"></canvas>
</template>

<script setup>
// 主題粒子特效的畫布（設定頁「粒子特效」開著才會掛上）。
// 系統開了「減少動態效果」時不畫。
import { ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { useSettingsStore } from '../stores'
import { startParticles } from '../utils/particleEffects'
import { themeById } from '../utils/theme'

const settings = useSettingsStore()
const canvas = ref(null)
let engine = null

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

const start = () => {
  if (engine || reducedMotion.matches || !canvas.value) return
  engine = startParticles(canvas.value, { theme: themeById(settings.theme).id, quality: settings.fxQuality })
}

const stop = () => {
  engine?.destroy()
  engine = null
  const ctx = canvas.value?.getContext('2d')
  ctx?.clearRect(0, 0, canvas.value.width, canvas.value.height)
}

const onMotionChange = () => (reducedMotion.matches ? stop() : start())

watch(() => settings.theme, (id) => engine?.setTheme(themeById(id).id))
watch(() => settings.fxQuality, (quality) => engine?.setQuality(quality))

onMounted(() => {
  start()
  reducedMotion.addEventListener('change', onMotionChange)
})

onBeforeUnmount(() => {
  reducedMotion.removeEventListener('change', onMotionChange)
  stop()
})
</script>

<style scoped>
/* 在所有內容下面（.layout-container-modern 是獨立的堆疊層） */
.theme-particles {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: -1;
  pointer-events: none;
}
</style>
