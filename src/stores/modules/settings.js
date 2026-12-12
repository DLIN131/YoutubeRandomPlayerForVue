import { defineStore } from 'pinia'
import { ref } from 'vue'

// 播放相關的使用者設定，存在 localStorage，重開網頁後保留
export const useSettingsStore = defineStore('settings', () => {
  // 'all' 清單循環（預設）、'one' 單曲循環、'off' 播完最後一首就停
  const repeatMode = ref('all')
  // 聰明隨機：依播放記錄加權（最近聽過的往後、常跳過的少出現）
  const smartShuffle = ref(true)
  // 用 SponsorBlock 跳過 MV 裡的劇情、對白、業配
  const skipSegments = ref(true)
  // 自訂背景的透明度（0.05–1）；圖片本身存在 IndexedDB
  const backgroundOpacity = ref(0.35)
  // 播放頁顯示歌詞
  const showLyrics = ref(false)
  // Last.fm API key（相似歌曲推薦用），只存在這個瀏覽器
  const lastfmApiKey = ref('')
  // 清單播完後自動接著播相似的歌（電台）
  const autoplayRadio = ref(true)
  // 網站主題（utils/theme.js 的 THEMES）
  const theme = ref('default')
  // 主題特效（為了效能可以分開關）：背景動畫、粒子特效、介面動效，以及特效強度 low / normal / high
  const fxBackground = ref(true)
  const fxParticles = ref(true)
  const fxInterface = ref(true)
  const fxQuality = ref('normal')

  const cycleRepeatMode = () => {
    const order = ['all', 'one', 'off']
    repeatMode.value = order[(order.indexOf(repeatMode.value) + 1) % order.length]
  }

  return { repeatMode, smartShuffle, skipSegments, backgroundOpacity, showLyrics, lastfmApiKey, autoplayRadio, theme, fxBackground, fxParticles, fxInterface, fxQuality, cycleRepeatMode }
}, {
  persist: {
    storage: localStorage,
    paths: ['repeatMode', 'smartShuffle', 'skipSegments', 'backgroundOpacity', 'showLyrics', 'lastfmApiKey', 'autoplayRadio', 'theme', 'fxBackground', 'fxParticles', 'fxInterface', 'fxQuality']
  }
})
