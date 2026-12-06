// 和某首歌相似的歌（電台、每日推薦用）：不需要 API key、不花 quota。
// Flutter 版用 YouTube Music 的內部 API，網頁版被瀏覽器的 CORS 擋住，所以改成：
// 1. 用一個看不到的 YouTube 播放器載入這首歌的「合輯」（Mix，清單 ID 是 RD + 影片 ID），
//    取出裡面的影片 ID（約 50 首）
// 2. 用 YouTube oEmbed（允許跨網域）查標題與頻道；不能嵌入播放的影片查不到，正好排除

import YouTubePlayer from 'youtube-player'

const META_KEY = 'videoMeta_v1'
const MAX_META = 3000
const KEEP_MS = 6 * 3600 * 1000
const TITLE_LIMIT = 40
const OEMBED_CONCURRENCY = 6
// 合輯裡常混進合集、作業用 BGM、長時間直播，不適合當成一首歌
const NOT_A_SONG = /full\s*album|作業用|playlist|non-?stop|メドレー|medley|24\/7|\b\d+\s*hours?\b|\d+時間|live\s*stream/i

// ---- 標題與頻道（存在 localStorage）----
let meta = null
const loadMeta = () => {
  if (meta) return meta
  try {
    meta = JSON.parse(localStorage.getItem(META_KEY)) || {}
  } catch {
    meta = {}
  }
  return meta
}
let saveTimer = null
const saveMeta = () => {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    const keys = Object.keys(meta)
    if (keys.length > MAX_META) keys.slice(0, keys.length - MAX_META).forEach((key) => delete meta[key])
    try {
      localStorage.setItem(META_KEY, JSON.stringify(meta))
    } catch {
      // 空間不夠就不記
    }
  }, 1000)
}

// { title, channel }；不能播放時回傳 null；網路錯誤時丟出例外
const fetchMeta = async (videoId) => {
  const cached = loadMeta()[videoId]
  if (cached) return cached.x ? null : { title: cached.t, channel: cached.a }
  const url = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(`https://www.youtube.com/watch?v=${videoId}`)}`
  const res = await fetch(url)
  if (res.status === 401 || res.status === 403 || res.status === 404) {
    meta[videoId] = { x: 1 }
    saveMeta()
    return null
  }
  if (!res.ok) throw new Error(`oEmbed ${res.status}`)
  const data = await res.json()
  meta[videoId] = { t: data.title, a: data.author_name || '' }
  saveMeta()
  return { title: data.title, channel: data.author_name || '' }
}

// ---- 看不到的播放器：一次只查一首，每次用新的播放器，不會讀到上一首的合輯 ----
let chain = Promise.resolve()

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const mixIds = async (videoId) => {
  const el = document.createElement('div')
  el.setAttribute('aria-hidden', 'true')
  el.style.cssText = 'position:fixed;left:-10000px;top:0;width:200px;height:120px;pointer-events:none;'
  const holder = document.createElement('div')
  el.appendChild(holder)
  document.body.appendChild(el)
  const player = YouTubePlayer(holder, {
    width: 200,
    height: 120,
    playerVars: { autoplay: 0, controls: 0, mute: 1, listType: 'playlist', list: `RD${videoId}` }
  })
  try {
    for (let i = 0; i < 30; i++) {
      await wait(400)
      const list = await player.getPlaylist()
      if (Array.isArray(list) && list.length) return list
    }
    return []
  } finally {
    player.destroy().catch(() => {})
    el.remove()
  }
}

const queuedMixIds = (videoId) => {
  const run = chain.then(() => mixIds(videoId))
  chain = run.catch(() => {})
  return run
}

// ---- 對外 ----
const cache = new Map()
const pending = new Map()

const lookUp = async (videoId) => {
  const ids = (await queuedMixIds(videoId)).filter((id) => id !== videoId).slice(0, TITLE_LIMIT)
  const songs = new Array(ids.length).fill(null)
  let next = 0
  const worker = async () => {
    while (next < ids.length) {
      const index = next++
      try {
        const info = await fetchMeta(ids[index])
        if (info && !NOT_A_SONG.test(info.title)) songs[index] = { videoId: ids[index], ...info }
      } catch {
        // 這首查不到就略過
      }
    }
  }
  await Promise.all(Array.from({ length: OEMBED_CONCURRENCY }, worker))
  return songs.filter(Boolean)
}

// 相似的歌，越相似越前面（不含這首自己）；找不到回傳空陣列
export const relatedTo = (videoId) => {
  const cached = cache.get(videoId)
  if (cached && Date.now() - cached.at < KEEP_MS) return Promise.resolve(cached.songs)
  if (pending.has(videoId)) return pending.get(videoId)
  const run = lookUp(videoId)
    .catch((error) => {
      console.log('related songs failed', error)
      return []
    })
    .then((songs) => {
      if (songs.length) {
        cache.set(videoId, { at: Date.now(), songs })
        if (cache.size > 100) cache.delete(cache.keys().next().value)
      }
      return songs
    })
    .finally(() => pending.delete(videoId))
  pending.set(videoId, run)
  return run
}

// 轉成播放清單項目格式；radio 標記電台排進來的歌
export const toRadioItem = (song) => ({
  id: song.videoId,
  radio: true,
  channel: song.channel,
  snippet: {
    title: song.title,
    resourceId: { videoId: song.videoId },
    thumbnails: { medium: { url: `https://i.ytimg.com/vi/${song.videoId}/mqdefault.jpg` } }
  }
})
