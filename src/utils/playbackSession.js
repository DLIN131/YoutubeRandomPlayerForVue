// 記住上次播到哪：清單、哪一首、播到第幾秒、是否隨機與隨機後的順序。
// 重開網頁時從這裡接著播。

import { isRestoring } from './restoreGuard'

const KEY = 'playbackSession_v1'

export const loadSession = () => {
  try {
    const raw = localStorage.getItem(KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export const saveSession = (session) => {
  if (isRestoring()) return
  try {
    localStorage.setItem(KEY, JSON.stringify(session))
  } catch (error) {
    console.log('save playback session failed', error)
  }
}
