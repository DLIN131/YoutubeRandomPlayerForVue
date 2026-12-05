// 播放時載入失敗的影片（已刪除、私人、地區限制、禁止嵌入），給「清理失效影片」用

import { reactive } from 'vue'

const KEY = 'failedVideos_v1'
const MAX = 500

const load = () => {
  try {
    const data = JSON.parse(localStorage.getItem(KEY) || '[]')
    return Array.isArray(data) ? data : []
  } catch {
    return []
  }
}

// [{ videoId, title, itemId, playlistId, code, at }]
export const failedVideos = reactive(load())

const save = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(failedVideos))
  } catch (error) {
    console.log('save failed videos failed', error)
  }
}

export const failureReason = (code) => ({
  100: '影片已刪除或設為私人',
  101: '擁有者不允許在其他網站播放',
  150: '擁有者不允許在其他網站播放，或有地區限制',
  5: '瀏覽器無法播放',
  2: '影片 ID 無效'
})[code] || '無法播放'

export const recordFailure = (entry) => {
  const index = failedVideos.findIndex((video) => video.videoId === entry.videoId)
  if (index !== -1) failedVideos.splice(index, 1)
  failedVideos.unshift({ ...entry, at: Date.now() })
  if (failedVideos.length > MAX) failedVideos.splice(MAX)
  save()
}

export const dismissFailure = (videoId) => {
  const index = failedVideos.findIndex((video) => video.videoId === videoId)
  if (index !== -1) failedVideos.splice(index, 1)
  save()
}
