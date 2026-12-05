// 動畫 OP/ED 頁「邊聽邊選歌」：搜尋結果或正在播放的歌可以按 ⊕ 選取，
// 之後一次加入 YouTube 播放清單。已選的歌存在 localStorage，重開網頁也在。

import { reactive, computed } from 'vue'

const KEY = 'animePicks_v1'

const load = () => {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) || '[]')
    return Array.isArray(data) ? data : []
  } catch {
    return []
  }
}

// [{ videoId, title, thumbnail, themeId, addedAt }]
export const picks = reactive(load())

const save = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(picks))
  } catch (error) {
    console.log('save song picks failed', error)
  }
}

export const pickedIds = computed(() => new Set(picks.map((pick) => pick.videoId)))
export const pickedThemeIds = computed(() => new Set(picks.map((pick) => pick.themeId).filter(Boolean)))

export const isPicked = (videoId) => pickedIds.value.has(videoId)

export const togglePick = ({ videoId, title, thumbnail, themeId = null }) => {
  const index = picks.findIndex((pick) => pick.videoId === videoId)
  if (index !== -1) {
    picks.splice(index, 1)
  } else {
    picks.push({ videoId, title, thumbnail, themeId, addedAt: Date.now() })
  }
  save()
  return index === -1
}

export const removePick = (videoId) => {
  const index = picks.findIndex((pick) => pick.videoId === videoId)
  if (index !== -1) picks.splice(index, 1)
  save()
}

// 一首一首加入；成功或清單裡已經有的從已選移除，失敗的留著
export const addPicksToPlaylist = async (playlistId, addOne, onProgress) => {
  const result = { added: 0, existed: 0, failed: 0 }
  const queue = [...picks]
  for (const [index, pick] of queue.entries()) {
    onProgress?.(index + 1, queue.length)
    const outcome = await addOne(pick, playlistId)
    if (outcome === 'exists') {
      result.existed += 1
      removePick(pick.videoId)
    } else if (outcome) {
      result.added += 1
      removePick(pick.videoId)
    } else {
      result.failed += 1
    }
  }
  return result
}
