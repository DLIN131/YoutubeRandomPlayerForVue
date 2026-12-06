// 備份與還原：播放記錄、設定、Quick History、上次播放位置、歌詞選擇、已選 OP/ED、
// 失效影片記錄、各清單的本機資料與自訂背景，存成一個 JSON 檔。
// 不含 Google 登入資訊。還原後重新整理網頁，讓所有資料重新載入。

import { loadAllPlaylistCaches, savePlaylistCache } from './playlistCache'
import { kvGet, kvSet, kvDelete } from './kvStore'
import { markRestoring } from './restoreGuard'

const APP = 'YoutubeRandomPlayer-vue'
const VERSION = 1

// localStorage 裡要備份的鍵（settings、data 是 pinia 存的設定與 Quick History）
const KEYS = [
  'playHistory_v1',
  'lyricsChoices_v1',
  'playbackSession_v1',
  'upNextQueue_v1',
  'animePicks_v1',
  'failedVideos_v1',
  'hiddenSongs_v1',
  'dailyMix_v1',
  'settings',
  'data'
]

const stamp = () => {
  const d = new Date()
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}`
}

export const exportBackup = async () => {
  const storage = {}
  for (const key of KEYS) {
    const value = localStorage.getItem(key)
    if (value !== null) storage[key] = value
  }
  const backup = {
    app: APP,
    version: VERSION,
    exportedAt: new Date().toISOString(),
    storage,
    playlists: await loadAllPlaylistCaches(),
    background: (await kvGet('appBackground')) || null
  }
  const blob = new Blob([JSON.stringify(backup)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `youtube-random-player-backup-${stamp()}.json`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return { songs: backup.playlists.reduce((sum, list) => sum + (list.items?.length || 0), 0), playlists: backup.playlists.length }
}

// 先檢查檔案內容，回傳摘要給使用者確認
export const readBackupFile = async (file) => {
  let backup
  try {
    backup = JSON.parse(await file.text())
  } catch {
    throw new Error('這不是有效的備份檔（無法解析 JSON）')
  }
  if (backup?.app !== APP || typeof backup.storage !== 'object') {
    throw new Error('這不是 YT Player 的備份檔')
  }
  return {
    backup,
    exportedAt: backup.exportedAt,
    playlists: Array.isArray(backup.playlists) ? backup.playlists.length : 0,
    hasHistory: !!backup.storage.playHistory_v1,
    hasBackground: !!backup.background
  }
}

export const applyBackup = async (backup) => {
  markRestoring()
  for (const key of KEYS) {
    if (typeof backup.storage[key] === 'string') {
      localStorage.setItem(key, backup.storage[key])
    } else {
      localStorage.removeItem(key)
    }
  }
  for (const list of backup.playlists || []) {
    if (list?.playlistId) await savePlaylistCache(list.playlistId, list)
  }
  if (backup.background) {
    await kvSet('appBackground', backup.background)
  } else {
    await kvDelete('appBackground')
  }
  location.reload()
}
