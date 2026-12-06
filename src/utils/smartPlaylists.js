// 「為你推薦」頁：依播放記錄自動整理的智慧清單，以及每日推薦（和 Flutter 版相同規則）

import { history, mostPlayed, statsFor, dateKey } from './playHistory'
import { isHidden } from './hiddenSongs'
import { relatedTo } from './relatedSongs'
import { toPlayableItem } from './playerBus'

const DAY = 86400000

// 每天固定的亂數（同一天打開順序一樣，隔天換一批）
const daySeed = (date) => date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate()
const seededRandom = (seed) => () => {
  seed = (seed + 0x6D2B79F5) | 0
  let t = seed
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const shuffle = (list, random) => {
  const copy = [...list]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

const videoIdOf = (song) => song.snippet.resourceId.videoId

// 智慧清單；songs 是目前載入的清單。空的清單不列出
export const buildSmartPlaylists = (songs, { now = new Date(), limit = 50 } = {}) => {
  // 清單裡有的歌用清單的項目（播放時對得上清單位置）
  const entries = new Map()
  for (const song of songs) {
    if (!entries.has(videoIdOf(song))) entries.set(videoIdOf(song), song)
  }
  const entryFor = (videoId, title) => entries.get(videoId) || toPlayableItem({ videoId, title })
  const visible = (videoId) => !isHidden(videoId)
  const ranked = (list) => list
    .filter((song) => visible(song.videoId))
    .slice(0, limit)
    .map((song) => ({ item: entryFor(song.videoId, song.title), meta: `${song.count} 次` }))

  const lists = [
    { id: 'top', title: '最常聽', description: '播放次數最多的歌', songs: ranked(mostPlayed(null, limit * 2)) },
    { id: 'month', title: '最近 30 天常聽', description: '這個月的愛歌', songs: ranked(mostPlayed(30, limit * 2)) }
  ]

  const unique = [...entries.values()].filter((song) => visible(videoIdOf(song)))

  const added = unique
    .filter((song) => song.addedAt)
    .sort((a, b) => (a.addedAt < b.addedAt ? 1 : -1))
    .slice(0, limit)
  lists.push({
    id: 'new',
    title: '最近加入的歌',
    description: '清單裡最新加入的歌',
    songs: added.map((item) => ({ item, meta: `${new Date(item.addedAt).toLocaleDateString('zh-TW')} 加入` }))
  })

  const forgottenBefore = now.getTime() - 60 * DAY
  const forgotten = []
  const neverPlayed = []
  const skipped = []
  for (const song of unique) {
    const stats = statsFor(videoIdOf(song))
    if (!stats || stats.playCount === 0) neverPlayed.push(song)
    else if (stats.lastPlayedAt < forgottenBefore) forgotten.push({ song, last: stats.lastPlayedAt })
    if ((stats?.skipCount ?? 0) >= 2) skipped.push({ song, skips: stats.skipCount })
  }
  forgotten.sort((a, b) => a.last - b.last)
  lists.push({
    id: 'forgotten',
    title: '很久沒聽的歌',
    description: '超過 2 個月沒聽了',
    songs: forgotten.slice(0, limit).map(({ song, last }) => ({
      item: song,
      meta: `上次 ${new Date(last).toLocaleDateString('zh-TW')}`
    }))
  })
  lists.push({
    id: 'never',
    title: '還沒聽過的歌',
    description: '清單裡從來沒播過的歌（每天換一批）',
    songs: shuffle(neverPlayed, seededRandom(daySeed(now))).slice(0, limit).map((item) => ({ item, meta: '' }))
  })
  skipped.sort((a, b) => b.skips - a.skips)
  lists.push({
    id: 'skipped',
    title: '常跳過的歌',
    description: '聽膩了？可以選「不想聽這首」',
    songs: skipped.slice(0, limit).map(({ song, skips }) => ({ item: song, meta: `跳過 ${skips} 次` }))
  })

  return lists.filter((list) => list.songs.length > 0)
}

// ---- 每日推薦：和最近愛歌相似、但不在清單裡也沒聽過的 30 首 ----
const MIX_KEY = 'dailyMix_v1'
const MIX_SIZE = 30
const SEEDS = 6

export const savedDailyMix = () => {
  try {
    const mix = JSON.parse(localStorage.getItem(MIX_KEY))
    return mix && Array.isArray(mix.songs) ? mix : null
  } catch {
    return null
  }
}

export const isToday = (mix, now = new Date()) => !!mix && mix.day === dateKey(now) && mix.songs.length > 0

// 有沒有足夠的播放記錄可以做推薦
export const canMakeDailyMix = () => Object.values(history.stats).some((stats) => stats.playCount > 0)

// refresh：手動「換一批」，挑不同的種子歌
export const makeDailyMix = async (songs, { refresh = false, onProgress } = {}) => {
  const now = new Date()
  let candidates = mostPlayed(30, 20)
  if (candidates.length < SEEDS) {
    for (const song of mostPlayed(null, 20)) {
      if (!candidates.some((c) => c.videoId === song.videoId)) candidates.push(song)
    }
  }
  candidates = candidates.filter((song) => !isHidden(song.videoId))
  const random = seededRandom(daySeed(now) + (refresh ? Date.now() % 100000 : 0))
  const seeds = shuffle(candidates, random).slice(0, SEEDS)

  const known = new Set([...songs.map(videoIdOf), ...seeds.map((song) => song.videoId)])
  const scores = new Map()
  const found = new Map()
  const firstSeed = new Map()
  for (const [s, seed] of seeds.entries()) {
    onProgress?.(s + 1, seeds.length)
    const related = await relatedTo(seed.videoId)
    related.forEach((song, i) => {
      const id = song.videoId
      if (known.has(id) || isHidden(id) || (statsFor(id)?.playCount ?? 0) > 0) return
      if (!found.has(id)) found.set(id, song)
      if (!firstSeed.has(id)) firstSeed.set(id, s)
      // 在電台越前面越相似；被好幾首種子推薦的排更前面
      scores.set(id, (scores.get(id) || 0) + 1 + 1 / (1 + i))
    })
  }
  // 輪流從每首種子挑，避免同一位歌手佔滿
  const maxPerSeed = Math.ceil(MIX_SIZE / Math.max(1, seeds.length)) + 2
  const perSeed = new Map()
  const picked = []
  for (const id of [...scores.keys()].sort((a, b) => scores.get(b) - scores.get(a))) {
    const seed = firstSeed.get(id)
    if ((perSeed.get(seed) || 0) >= maxPerSeed) continue
    perSeed.set(seed, (perSeed.get(seed) || 0) + 1)
    picked.push(found.get(id))
    if (picked.length >= MIX_SIZE) break
  }

  const mix = { day: dateKey(now), songs: picked, basedOn: seeds.map((song) => song.title) }
  if (picked.length) {
    try {
      localStorage.setItem(MIX_KEY, JSON.stringify(mix))
    } catch {
      // 存不下就只用這一次
    }
  }
  return mix
}
