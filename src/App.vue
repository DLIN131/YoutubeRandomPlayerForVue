<script setup>
import { watch, watchEffect } from 'vue'
import { useSettingsStore } from './stores'
import { applyTheme } from './utils/theme'

// 套用使用者選的主題；設定改變時立刻換
const settings = useSettingsStore()
let firstApply = true
watch(() => settings.theme, (id) => {
  applyTheme(id, { animate: !firstApply })
  firstApply = false
}, { immediate: true })

// 特效開關：在 <html> 加 class，CSS 依此關掉對應的動畫（src/styles/theme-effects.css）
watchEffect(() => {
  const root = document.documentElement
  root.classList.toggle('fx-no-bg', !settings.fxBackground)
  root.classList.toggle('fx-no-ui', !settings.fxInterface)
  root.classList.toggle('fx-particles', settings.fxParticles)
  root.dataset.fxQuality = settings.fxQuality
})
</script>

<template>
    <router-view></router-view>
</template>

<style scoped></style>
