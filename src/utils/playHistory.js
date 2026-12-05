// 播放記錄（和 Flutter 版規則相同）
// - 實際聽滿 30 秒（短歌為一半長度）才算一次播放；暫停不計時，單曲循環每一輪都算
// - 手動換歌時已聽 3 秒以上但未滿門檻，記一次「跳過」
// - 依日期與小時累計聽歌時間（保留約兩年），給聽歌回顧用
// 資料存在 localStorage，寫入會延遲合併，關閉頁面時立即寫入。

import { reactive } from 'vue'
import { isRestoring } from './restoreGuard'

const KEY = 'playHistory_v1'
const MAX_PLAYS = 10000
const KEEP_DAYS = 730
const SKIP_MIN_SECONDS = 3

const empty = () => ({ stats: {}, plays: [], listening: {} })

const load = () => {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return empty()
    const data = JSON.parse(raw)
    return { stats: data.stats || {}, plays: data.plays || [], listening: data.listening || {} }
  } catch {
    return empty()
  }
}

// stats: { [videoId]: { title, playCount, skipCount, lastPlayedAt, lastSkippedAt, firstPlayedAt } }
// plays: [{ videoId, title, at }]（時間由舊到新）
// listening: { 'YYYY-MM-DD': [24 個小時的秒數] }
export const history = reactive(load())

let saveTimer = null
const saveNow = () => {
  clearTimeout(saveTimer)
  saveTimer = null
  if (isRestoring()) return
  try {
    localStorage.setItem(KEY, JSON.stringify(history))
  } catch (error) {
    console.log('save play history failed', error)
  }
}
const scheduleSave = () => {
  if (!saveTimer) saveTimer = setTimeout(saveNow, 3000)
}
window.addEventListener('pagehide', () => { if (saveTimer) saveNow() })

export const dateKey = (date) => {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

const pruneListening = () => {
  const cutoff = dateKey(new Date(Date.now() - KEEP_DAYS * 86400000))
  for (const day of Object.keys(history.listening)) {
    if (day < cutoff) delete history.listening[day]
  }
}

const statsOf = (videoId, title) => {
  if (!history.stats[videoId]) {
    history.stats[videoId] = { title, playCount: 0, skipCount: 0, lastPlayedAt: 0, lastSkippedAt: 0, firstPlayedAt: 0 }
  }
  const stats = history.stats[videoId]
  if (title) stats.title = title
  return stats
}

const recordPlay = (videoId, title) => {
  const now = Date.now()
  const stats = statsOf(videoId, title)
  stats.playCount += 1
  stats.lastPlayedAt = now
  if (!stats.firstPlayedAt) stats.firstPlayedAt = now
  history.plays.push({ videoId, title, at: now })
  if (history.plays.length > MAX_PLAYS) history.plays.splice(0, history.plays.length - MAX_PLAYS)
  scheduleSave()
}

const recordSkip = (videoId, title) => {
  const stats = statsOf(videoId, title)
  stats.skipCount += 1
  stats.lastSkippedAt = Date.now()
  scheduleSave()
}

const addListening = (seconds) => {
  const now = new Date()
  const day = dateKey(now)
  if (!history.listening[day]) {
    history.listening[day] = new Array(24).fill(0)
    pruneListening()
  }
  history.listening[day][now.getHours()] += seconds
  scheduleSave()
}

// ---- 播放頁呼叫的追蹤介面 ----
let current = null

const threshold = (duration) => (duration > 0 ? Math.min(30, duration / 2) : 30)

export const tracker = {
  // 換到新的一首（YouTube 影片才記錄）
  start (videoId, title) {
    current = videoId ? { videoId, title, listened: 0, counted: false } : null
  },
  // 播放中每隔 seconds 秒呼叫一次
  tick (seconds, duration) {
    if (!current) return
    current.listened += seconds
    addListening(seconds)
    if (!current.counted && current.listened >= threshold(duration)) {
      current.counted = true
      recordPlay(current.videoId, current.title)
    }
  },
  // 單曲循環重新開始，下一輪重新計算
  restart () {
    if (current) {
      current.listened = 0
      current.counted = false
    }
  },
  // 離開目前這首；manual 表示使用者自己換歌
  end (manual) {
    if (current && manual && !current.counted && current.listened >= SKIP_MIN_SECONDS) {
      recordSkip(current.videoId, current.title)
    }
    current = null
  }
}

// ---- 查詢 ----
export const statsFor = (videoId) => history.stats[videoId] || null

export const removeFromHistory = (videoId) => {
  history.plays = history.plays.filter((play) => play.videoId !== videoId)
  delete history.stats[videoId]
  saveNow()
}

export const clearHistory = () => {
  history.stats = {}
  history.plays = []
  history.listening = {}
  saveNow()
}

// 最常聽：days 為 null 時看全部（用每首歌的總次數）
export const mostPlayed = (days, limit = 100) => {
  const counts = new Map()
  if (days == null) {
    for (const [videoId, stats] of Object.entries(history.stats)) {
      if (stats.playCount > 0) counts.set(videoId, { videoId, title: stats.title, count: stats.playCount })
    }
  } else {
    const since = Date.now() - days * 86400000
    for (const play of history.plays) {
      if (play.at < since) continue
      const entry = counts.get(play.videoId) || { videoId: play.videoId, title: play.title, count: 0 }
      entry.count += 1
      counts.set(play.videoId, entry)
    }
  }
  return [...counts.values()].sort((a, b) => b.count - a.count).slice(0, limit)
}

// 好久沒聽：以前聽過 minPlays 次以上、但已經 gapDays 天沒播的歌。
// 聽得越多、隔得越久的排越前面
export const forgottenSongs = (gapDays, { minPlays = 3, limit = 200 } = {}) => {
  const now = Date.now()
  const gap = gapDays * 86400000
  const list = []
  for (const [videoId, stats] of Object.entries(history.stats)) {
    if (stats.playCount < minPlays || !stats.lastPlayedAt) continue
    const away = now - stats.lastPlayedAt
    if (away < gap) continue
    list.push({
      videoId,
      title: stats.title,
      count: stats.playCount,
      lastPlayedAt: stats.lastPlayedAt,
      score: stats.playCount * (1 + Math.log2(away / gap))
    })
  }
  return list.sort((a, b) => b.score - a.score).slice(0, limit)
}

// ---- 聰明隨機（Efraimidis–Spirakis 加權隨機，和 Flutter 版相同的權重）----
export const shuffleWeight = (stats, now = Date.now()) => {
  if (!stats) return 1.1
  let weight = 1
  if (stats.playCount > 0) {
    const hours = (now - stats.lastPlayedAt) / 3600000
    weight *= 0.1 + 0.9 * Math.min(Math.max(hours / 48, 0), 1)
    weight *= 1 + 0.5 * Math.min(stats.playCount, 20) / 20
  } else {
    weight *= 1.1
  }
  if (stats.skipCount > 0) {
    const ratio = stats.skipCount / (stats.playCount + stats.skipCount + 1)
    weight *= 1 - 0.75 * ratio
    if (stats.lastSkippedAt && now - stats.lastSkippedAt < 7 * 86400000) weight *= 0.6
  }
  return Math.max(weight, 0.02)
}

export const smartShuffle = (songs, videoIdOf) => {
  const now = Date.now()
  return songs
    .map((song) => ({ song, key: Math.random() ** (1 / shuffleWeight(statsFor(videoIdOf(song)), now)) }))
    .sort((a, b) => b.key - a.key)
    .map((entry) => entry.song)
}
