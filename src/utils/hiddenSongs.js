// 「不想聽這首」：隨機播放、自動下一首、電台都不會播到；不會從 YouTube 清單刪除，
// 自己點還是可以播。存在 localStorage，隨時可以恢復。

import { reactive, computed } from 'vue'
import { isRestoring } from './restoreGuard'

const KEY = 'hiddenSongs_v1'

const load = () => {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) || '[]')
    return Array.isArray(data) ? data.filter((song) => song?.videoId) : []
  } catch {
    return []
  }
}

// [{ videoId, title, thumbnail, at }]，新的在後面
export const hiddenSongs = reactive(load())

const save = () => {
  if (isRestoring()) return
  try {
    localStorage.setItem(KEY, JSON.stringify(hiddenSongs))
  } catch (error) {
    console.log('save hidden songs failed', error)
  }
}

export const hiddenIds = computed(() => new Set(hiddenSongs.map((song) => song.videoId)))

export const isHidden = (videoId) => hiddenIds.value.has(videoId)

export const hideSong = ({ videoId, title, thumbnail = '' }) => {
  if (!videoId) return
  const index = hiddenSongs.findIndex((song) => song.videoId === videoId)
  if (index !== -1) hiddenSongs.splice(index, 1)
  hiddenSongs.push({ videoId, title, thumbnail, at: Date.now() })
  save()
}

export const unhideSong = (videoId) => {
  const index = hiddenSongs.findIndex((song) => song.videoId === videoId)
  if (index === -1) return
  hiddenSongs.splice(index, 1)
  save()
}
