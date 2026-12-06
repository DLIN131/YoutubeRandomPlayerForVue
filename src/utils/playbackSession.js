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

// ---- 接下來播放（插隊的歌、電台排的歌）----
// 重新整理網頁後還在；只存 YouTube 影片（Audius 的串流網址會過期）

const UP_NEXT_KEY = 'upNextQueue_v1'
const MAX_UP_NEXT = 300

// 只留播放需要的欄位，存起來比較小
export const compactItem = (item) => {
  const videoId = item?.snippet?.resourceId?.videoId
  if (!videoId || item.source === 'audius') return null
  const compact = {
    id: item.id ?? videoId,
    snippet: {
      title: item.snippet.title || '',
      resourceId: { videoId },
      thumbnails: { medium: { url: item.snippet.thumbnails?.medium?.url || `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg` } }
    }
  }
  if (item.radio) compact.radio = true
  if (item.channel) compact.channel = item.channel
  if (item.channelTitle) compact.channelTitle = item.channelTitle
  if (item.sourceId) compact.sourceId = item.sourceId
  return compact
}

export const loadUpNext = () => {
  try {
    const saved = JSON.parse(localStorage.getItem(UP_NEXT_KEY))
    if (!saved || !Array.isArray(saved.items)) return { items: [], radioSeed: null }
    return {
      items: saved.items.map(compactItem).filter(Boolean),
      radioSeed: saved.radioSeed ? compactItem(saved.radioSeed) : null
    }
  } catch {
    return { items: [], radioSeed: null }
  }
}

export const saveUpNext = ({ items, radioSeed }) => {
  if (isRestoring()) return
  try {
    const compactItems = items.map(compactItem).filter(Boolean).slice(0, MAX_UP_NEXT)
    const seed = radioSeed ? compactItem(radioSeed) : null
    if (compactItems.length === 0 && !seed) {
      localStorage.removeItem(UP_NEXT_KEY)
      return
    }
    localStorage.setItem(UP_NEXT_KEY, JSON.stringify({ items: compactItems, radioSeed: seed }))
  } catch (error) {
    console.log('save up next failed', error)
  }
}
