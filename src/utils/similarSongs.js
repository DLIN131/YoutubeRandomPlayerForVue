// 相似歌曲：用 Last.fm 的「相似歌曲／相似歌手」資料（需要使用者自己的 API key，存在設定裡）。
// 1. 從 YouTube 標題猜歌手與歌名，查 track.getSimilar；查不到就先 track.search 校正名稱
// 2. 另外查 artist.getSimilar，拿來在目前清單裡找「相似歌手」的歌（不花 YouTube quota）
// 3. 清單外的推薦要播放時才用 YouTube 搜尋找影片（100 quota），找過的會記住

import { guessFromTitle, normalizeForMatch } from './lyrics'
import { searchYoutube } from '../api/fetchYoutubeData'

const API = 'https://ws.audioscrobbler.com/2.0/'
const VIDEO_CACHE_KEY = 'similarVideoIds_v1'
const MAX_VIDEO_CACHE = 500

export class LastfmError extends Error {
  constructor (code, message) {
    super(message)
    this.code = code
  }
}

const lastfm = async (method, params, apiKey) => {
  const url = new URL(API)
  url.search = new URLSearchParams({ method, api_key: apiKey, format: 'json', ...params }).toString()
  const res = await fetch(url)
  const data = await res.json().catch(() => null)
  if (!data) throw new LastfmError(0, `Last.fm 回應錯誤（${res.status}）`)
  if (data.error) throw new LastfmError(data.error, data.message || 'Last.fm error')
  return data
}

// 10 = key 錯誤、26 = key 被停用
export const isKeyError = (error) => error instanceof LastfmError && (error.code === 10 || error.code === 26)

export const checkLastfmKey = async (apiKey) => {
  try {
    await lastfm('chart.getTopArtists', { limit: 1 }, apiKey)
    return true
  } catch (error) {
    if (isKeyError(error)) return false
    throw error
  }
}

const asArray = (value) => (Array.isArray(value) ? value : value ? [value] : [])

const getSimilarTracks = async (artist, track, apiKey) => {
  try {
    const data = await lastfm('track.getSimilar', { artist, track, autocorrect: 1, limit: 60 }, apiKey)
    return asArray(data.similartracks?.track).map((item) => ({
      name: item.name,
      artist: item.artist?.name || '',
      match: Number(item.match) || 0,
      url: item.url
    }))
  } catch (error) {
    if (isKeyError(error)) throw error
    return [] // 6 = 找不到這首歌
  }
}

const getSimilarArtists = async (artist, apiKey) => {
  try {
    const data = await lastfm('artist.getSimilar', { artist, autocorrect: 1, limit: 40 }, apiKey)
    return asArray(data.similarartists?.artist).map((item) => ({ name: item.name, match: Number(item.match) || 0 }))
  } catch (error) {
    if (isKeyError(error)) throw error
    return []
  }
}

const getTopTracks = async (artist, apiKey, limit) => {
  try {
    const data = await lastfm('artist.getTopTracks', { artist, autocorrect: 1, limit }, apiKey)
    return asArray(data.toptracks?.track).map((item) => ({
      name: item.name,
      artist: item.artist?.name || artist,
      match: 0,
      url: item.url
    }))
  } catch (error) {
    if (isKeyError(error)) throw error
    return []
  }
}

const searchTrack = async (query, apiKey) => {
  try {
    const data = await lastfm('track.search', { track: query, limit: 5 }, apiKey)
    const first = asArray(data.results?.trackmatches?.track)[0]
    return first ? { artist: first.artist, track: first.name } : null
  } catch (error) {
    if (isKeyError(error)) throw error
    return null
  }
}

// 這次開著網頁期間的結果
const cache = new Map()

// 回傳 { seed: { artist, track } | null, tracks, artists }
export const findSimilar = async (title, apiKey) => {
  const cacheKey = title
  if (cache.has(cacheKey)) return cache.get(cacheKey)

  const guess = guessFromTitle(title)
  let seed = null
  let tracks = []

  const candidates = []
  if (guess.artist && guess.song) {
    candidates.push({ artist: guess.artist, track: guess.song })
    // 有些標題是「歌名 / 歌手」
    candidates.push({ artist: guess.song, track: guess.artist })
  }
  for (const candidate of candidates) {
    tracks = await getSimilarTracks(candidate.artist, candidate.track, apiKey)
    if (tracks.length) {
      seed = candidate
      break
    }
  }
  if (!seed) {
    const found = await searchTrack(guess.query || title, apiKey)
    if (found) {
      seed = found
      tracks = await getSimilarTracks(found.artist, found.track, apiKey)
    }
  }

  const seedArtist = seed?.artist || guess.artist
  const artists = seedArtist ? await getSimilarArtists(seedArtist, apiKey) : []

  // 冷門歌沒有相似歌曲時，改用相似歌手的熱門歌
  if (tracks.length === 0 && artists.length) {
    const lists = await Promise.all(artists.slice(0, 6).map((artist) => getTopTracks(artist.name, apiKey, 5)))
    tracks = lists.flat()
  }

  const result = { seed, seedArtist: seedArtist || '', tracks, artists }
  cache.set(cacheKey, result)
  return result
}

// ---- 在目前清單裡找 ----
// CJK 名稱兩個字就夠；英文名 4 個字以上直接比對，較短的（Ado、Eve、Go）要是完整的單字才算
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u
const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

const titleCache = new WeakMap()
const titleOf = (song) => {
  let value = titleCache.get(song)
  if (value === undefined) {
    const raw = song.snippet?.title || ''
    value = { norm: normalizeForMatch(raw), lower: raw.toLowerCase() }
    titleCache.set(song, value)
  }
  return value
}

// 回傳 (song) => boolean；名稱太短不能用時回傳 null
const makeMatcher = (name) => {
  const norm = normalizeForMatch(name || '')
  if (!norm) return null
  if (CJK.test(norm) ? norm.length >= 2 : norm.length >= 4) return (song) => titleOf(song).norm.includes(norm)
  if (norm.length < 2) return null
  const word = new RegExp(`(^|[^\\p{L}\\p{N}])${escapeRegExp(name.trim().toLowerCase())}($|[^\\p{L}\\p{N}])`, 'u')
  return (song) => word.test(titleOf(song).lower)
}

// 歌名和歌手都要出現在標題裡
const trackMatcher = (track) => {
  const name = makeMatcher(track.name)
  const artist = makeMatcher(track.artist)
  return name && artist ? (song) => name(song) && artist(song) : null
}

// 回傳 [{ song, reason }]，相似歌曲在前、相似歌手在後
export const matchInPlaylist = (songs, result, currentVideoId, limit = 40) => {
  const picked = new Map()
  const add = (song, reason) => {
    const videoId = song.snippet?.resourceId?.videoId
    if (!videoId || videoId === currentVideoId || picked.has(videoId)) return false
    picked.set(videoId, { song, reason })
    return true
  }

  // 1. 相似歌曲
  for (const track of result.tracks) {
    if (picked.size >= limit) break
    const matches = trackMatcher(track)
    if (!matches) continue
    for (const song of songs) {
      if (matches(song)) add(song, '相似歌曲')
    }
  }

  // 2. 同一位歌手和相似歌手的其他歌，每位最多 5 首
  const artistNames = [
    ...(result.seedArtist ? [{ name: result.seedArtist, label: '同歌手' }] : []),
    ...result.artists.map((artist) => ({ name: artist.name, label: `相似歌手：${artist.name}` }))
  ]
  for (const artist of artistNames) {
    if (picked.size >= limit) break
    const matches = makeMatcher(artist.name)
    if (!matches) continue
    let perArtist = 0
    for (const song of songs) {
      if (perArtist >= 5 || picked.size >= limit) break
      if (matches(song) && add(song, artist.label)) perArtist++
    }
  }

  return [...picked.values()]
}

// 清單裡已經有的歌不再列在「清單外」
export const outsidePlaylist = (result, songs, limit = 50) => result.tracks
  .filter((track) => {
    const matches = trackMatcher(track)
    return !matches || !songs.some(matches)
  })
  .slice(0, limit)

// ---- 清單外的歌：用 YouTube 搜尋找影片 ----
const loadVideoCache = () => {
  try {
    return JSON.parse(localStorage.getItem(VIDEO_CACHE_KEY)) || {}
  } catch {
    return {}
  }
}

const trackKey = (track) => `${track.artist}|${track.name}`.toLowerCase()

export const cachedVideoFor = (track) => loadVideoCache()[trackKey(track)] || null

export const videoFor = async (track) => {
  const cached = cachedVideoFor(track)
  if (cached) return cached
  const res = await searchYoutube(`${track.artist} ${track.name}`, 1)
  const item = res.data?.items?.[0]
  if (!item) return null
  const video = {
    videoId: item.id.videoId,
    title: item.snippet.title,
    thumbnail: item.snippet.thumbnails?.medium?.url || ''
  }
  const all = loadVideoCache()
  all[trackKey(track)] = video
  const keys = Object.keys(all)
  if (keys.length > MAX_VIDEO_CACHE) keys.slice(0, keys.length - MAX_VIDEO_CACHE).forEach((key) => delete all[key])
  try {
    localStorage.setItem(VIDEO_CACHE_KEY, JSON.stringify(all))
  } catch {
    // 空間不夠就不記
  }
  return video
}
