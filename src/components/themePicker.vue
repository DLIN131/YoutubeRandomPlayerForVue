<template>
  <el-dropdown trigger="click" :placement="placement" class="theme-picker" @command="choose">
    <button type="button" class="theme-trigger" :aria-label="`網站主題：${current.name}`">
      <span class="swatch" aria-hidden="true">
        <i v-for="color in current.swatch" :key="color" :style="{ background: color }"></i>
      </span>
      <span class="flex flex-col items-start min-w-0 flex-1 text-left">
        <span class="text-[10px] font-bold uppercase tracking-widest text-gray-500">Theme</span>
        <span class="text-sm font-semibold text-gray-100 truncate">{{ current.name }}</span>
      </span>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="text-gray-400 shrink-0" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
    </button>
    <template #dropdown>
      <el-dropdown-menu class="theme-menu">
        <el-dropdown-item v-for="theme in THEMES" :key="theme.id" :command="theme.id">
          <div class="flex items-center gap-3 py-1 min-w-[200px]">
            <span class="swatch" aria-hidden="true">
              <i v-for="color in theme.swatch" :key="color" :style="{ background: color }"></i>
            </span>
            <span class="flex flex-col min-w-0 flex-1">
              <span class="text-sm font-semibold">{{ theme.name }}</span>
              <span class="text-[11px] text-gray-400">{{ theme.description }}</span>
            </span>
            <svg v-if="theme.id === current.id" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" class="text-indigo-300 shrink-0" aria-label="目前的主題"><path d="M20 6 9 17l-5-5" /></svg>
          </div>
        </el-dropdown-item>
      </el-dropdown-menu>
    </template>
  </el-dropdown>
</template>

<script setup>
// 網站主題下拉選單（側邊欄、手機選單）。選了之後整個網站立刻換樣式，下次開網頁也會記得。
import { computed } from 'vue'
import { useSettingsStore } from '../stores'
import { THEMES, themeById } from '../utils/theme'

defineProps({
  // 下拉選單出現的位置（Element Plus 的 placement）
  placement: { type: String, default: 'top-start' }
})

const settings = useSettingsStore()
const current = computed(() => themeById(settings.theme))

const choose = (id) => {
  settings.theme = id
}
</script>

<style scoped>
.theme-picker {
  @apply w-full;
}

.theme-trigger {
  @apply w-full flex items-center gap-3 px-3 py-2 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 hover:border-white/20 transition-colors duration-150;
}

.swatch {
  @apply inline-flex shrink-0 overflow-hidden rounded-md border border-white/20;
}

.swatch i {
  @apply block w-3 h-6;
}
</style>
