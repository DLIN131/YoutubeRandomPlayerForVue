// 歌詞：LRCLIB（https://lrclib.net）免費、不需帳號或 API 金鑰，支援同步歌詞。
// 自動配對規則和 Flutter 版相同：整理 YouTube 標題後搜尋，歌名必須在標題裡，
// 而且歌手或長度也要吻合才採用，寧可找不到也不要配到同名別首歌。

const API = 'https://lrclib.net/api'
const CHOICES_KEY = 'lyricsChoices_v1'

// 這次開著網頁期間的結果（null 表示找不到）
const cache = new Map()
const pending = new Map()

const toLyrics = (json) => ({
  id: json.id,
  trackName: json.trackName || '',
  artistName: json.artistName || '',
  duration: Number(json.duration) || 0,
  instrumental: !!json.instrumental,
  plainLyrics: json.plainLyrics || '',
  syncedLyrics: json.syncedLyrics || '',
  get isSynced () { return !!this.syncedLyrics.trim() },
  get hasText () { return !!(this.syncedLyrics.trim() || this.plainLyrics.trim()) }
})

// "[01:23.45] 歌詞" → [{ time: 83.45, text }]；一行可以有多個時間標記
export const parseLrc = (lrc) => {
  if (!lrc || !lrc.trim()) return []
  const stamp = /\[(\d+):(\d{1,2})(?:[.:](\d{1,3}))?\]/g
  const lines = []
  for (const raw of lrc.split(/\r?\n/)) {
    const matches = [...raw.matchAll(stamp)]
    if (matches.length === 0) continue
    const last = matches[matches.length - 1]
    const text = raw.slice(last.index + last[0].length).trim()
    for (const m of matches) {
      const fraction = Number((m[3] || '0').padEnd(3, '0')) / 1000
      lines.push({ time: Number(m[1]) * 60 + Number(m[2]) + fraction, text })
    }
  }
  return lines.sort((a, b) => a.time - b.time)
}

// 只留字母與數字（全形英數轉半形），比對時不受空白、括號、標點影響
// 全形英數（U+FF01–U+FF5E）轉半形、全形空白（U+3000）轉一般空白
const FULL_WIDTH = new RegExp(`[${String.fromCharCode(0xFF01)}-${String.fromCharCode(0xFF5E)}]`, 'g')
const IDEOGRAPHIC_SPACE = new RegExp(String.fromCharCode(0x3000), 'g')

export const normalizeForMatch = (text) => text
  .replace(FULL_WIDTH, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0))
  .replace(IDEOGRAPHIC_SPACE, ' ')
  .toLowerCase()
  .replace(/[^\p{L}\p{N}]/gu, '')

const NOISE = /official\s*(music\s*)?(video|audio|mv|lyric\s*video)|music\s*video|lyrics?\s*video|\bmv\b|\bpv\b|\bfull\b|\bhd\b|\b4k\b|フル|公式|歌詞付き|ミュージックビデオ/gi

// 去掉 YouTube 標題的裝飾，猜出歌名與歌手
export const guessFromTitle = (title) => {
  let text = title
  text = text.replace(/【[^】]*】|\[[^\]]*\]/g, ' ')
  text = text.replace(/[(（][^)）]*[)）]/g, ' ')
  let song = null
  let artist = null
  const quoted = text.match(/[「『]([^」』]+)[」』]/)
  if (quoted) {
    song = quoted[1].trim()
    const before = text.slice(0, quoted.index).trim()
    if (before) artist = before
  }
  text = text.replace(/[「『」』]/g, ' ').replace(NOISE, ' ')
  if (song === null) {
    const parts = text.split(/\s+[-–—/／|]\s+|\s*／\s*/)
    if (parts.length >= 2) {
      artist = parts[0].trim()
      song = parts.slice(1).join(' ').trim()
    }
  }
  const query = text.replace(/\s+[-–—/／|]\s+|／/g, ' ').replace(/\s+/g, ' ').trim()
  return {
    query,
    song: song ? song.replace(NOISE, ' ').trim() : null,
    artist: artist ? artist.replace(NOISE, ' ').trim() : null
  }
}

// 別的版本（英文版、伴奏、Remix…）：影片標題沒提到就扣分，避免配到同一首的其他版本
const VERSION_WORDS = ['english', 'instrumental', 'inst', 'remix', 'cover', 'acoustic', 'tvsize', 'karaoke', 'offvocal']

// 從搜尋結果挑出真的是這首歌的，沒有就回傳 null
export const pickBestLyrics = (candidates, videoTitle, videoDuration) => {
  const title = normalizeForMatch(videoTitle)
  let best = null
  let bestScore = -1
  for (const c of candidates) {
    if (c.instrumental || !c.hasText) continue
    const guess = guessFromTitle(c.trackName)
    const core = normalizeForMatch(guess.song || guess.query)
    if (!core || !title.includes(core)) continue
    const artistMatch = c.artistName
      .split(/[,、&＆×/／]|\sfeat\.?\s|\sx\s/i)
      .map(normalizeForMatch)
      .some((name) => name.length >= 2 && title.includes(name))
    const diff = !videoDuration || c.duration <= 0 ? null : Math.abs(videoDuration - c.duration)
    if (!artistMatch && (diff === null || diff > 3)) continue
    let score = 0
    if (c.isSynced) score += 3
    if (artistMatch) score += 3
    if (diff !== null) score += diff <= 3 ? 3 : diff <= 10 ? 2 : diff <= 30 ? 1 : 0
    const track = normalizeForMatch(c.trackName)
    if (VERSION_WORDS.some((word) => track.includes(word) && !title.includes(word))) score -= 4
    if (score > bestScore) {
      best = c
      bestScore = score
    }
  }
  return best
}

const get = async (path, query) => {
  const url = new URL(API + path)
  Object.entries(query || {}).forEach(([key, value]) => url.searchParams.set(key, value))
  const res = await fetch(url)
  if (res.status === 404) return null
  if (res.status === 429) throw new Error('LRCLIB 查詢太頻繁，請稍後再試')
  if (!res.ok) throw new Error(`LRCLIB ${res.status}`)
  return res.json()
}

export const searchLyrics = async (query) => {
  const data = await get('/search', { q: query })
  return Array.isArray(data) ? data.map(toLyrics) : []
}

export const lyricsById = async (id) => {
  const data = await get(`/get/${id}`)
  return data ? toLyrics(data) : null
}

const loadChoices = () => {
  try {
    return JSON.parse(localStorage.getItem(CHOICES_KEY) || '{}')
  } catch {
    return {}
  }
}

// 使用者手動選的歌詞，下次直接用
export const chooseLyrics = (videoId, lyrics) => {
  const choices = loadChoices()
  choices[videoId] = lyrics.id
  try {
    localStorage.setItem(CHOICES_KEY, JSON.stringify(choices))
  } catch (error) {
    console.log('save lyrics choice failed', error)
  }
  cache.set(videoId, lyrics)
}

const find = async (videoId, title, duration) => {
  const chosen = loadChoices()[videoId]
  if (chosen) return lyricsById(chosen)
  const guess = guessFromTitle(title)
  const queries = new Set()
  if (guess.query) queries.add(guess.query)
  if (guess.song) {
    queries.add([guess.song, guess.artist].filter(Boolean).join(' '))
    queries.add(guess.song)
  }
  for (const query of queries) {
    const match = pickBestLyrics(await searchLyrics(query), title, duration)
    if (match) return match
  }
  return null
}

// 找這首歌的歌詞；同一首在開著網頁期間只查一次
export const lyricsFor = (videoId, title, duration) => {
  if (cache.has(videoId)) return Promise.resolve(cache.get(videoId))
  if (!pending.has(videoId)) {
    pending.set(videoId, find(videoId, title, duration)
      .then((lyrics) => {
        cache.set(videoId, lyrics)
        return lyrics
      })
      .finally(() => pending.delete(videoId)))
  }
  return pending.get(videoId)
}

export const cachedLyrics = (videoId) => cache.get(videoId)
