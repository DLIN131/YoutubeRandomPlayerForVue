<script setup>
import { watch } from 'vue'
import { useSettingsStore } from './stores'
import { applyTheme } from './utils/theme'

// 套用使用者選的主題；設定改變時立刻換
const settings = useSettingsStore()
let firstApply = true
watch(() => settings.theme, (id) => {
  applyTheme(id, { animate: !firstApply })
  firstApply = false
}, { immediate: true })
</script>

<template>
    <router-view></router-view>
</template>

<style scoped></style>
