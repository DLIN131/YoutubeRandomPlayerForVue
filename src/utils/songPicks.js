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

const CHECK_CONCURRENCY = 6

// 1. 先查每首是否已在清單（每首一個小請求，6 首同時查；目前開著的清單直接用本機資料）
// 2. 不在清單的再一首一首加入（YouTube 同時寫入同一個清單容易失敗）
// 成功或清單裡已經有的從已選移除，失敗的留著
// check(pick) → true / false / null（查不到）；add(pick, checked) → true / 'exists' / false
export const addPicksToPlaylist = async ({ check, add }, onProgress) => {
  const result = { added: 0, existed: 0, failed: 0 }
  const queue = [...picks]
  const total = queue.length
  let done = 0
  const step = () => onProgress?.(++done, total)

  const status = new Array(total)
  let next = 0
  const worker = async () => {
    while (next < total) {
      const index = next++
      status[index] = await check(queue[index])
    }
  }
  await Promise.all(Array.from({ length: Math.min(CHECK_CONCURRENCY, total) }, worker))

  for (const [index, pick] of queue.entries()) {
    if (status[index] === true) {
      result.existed += 1
      removePick(pick.videoId)
      step()
    }
  }
  for (const [index, pick] of queue.entries()) {
    if (status[index] === true) continue
    // 查詢失敗（null）時讓 add 自己再查一次
    const outcome = await add(pick, status[index] === false)
    step()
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
