// 跳過非音樂片段：用 SponsorBlock 社群資料（免費、不需 API 金鑰）。
// music_offtopic 是 MV 裡的劇情、對白、片頭片尾；另外也跳過業配與自我宣傳。
// 只送出影片 ID 的 SHA-256 前 4 碼，SponsorBlock 不會知道正在播哪首歌。

const API = 'https://sponsor.ajay.app/api/skipSegments'
const CATEGORIES = ['music_offtopic', 'sponsor', 'selfpromo']
const KEY = 'sponsorSegments_v1'
const MAX_SAVED = 3000
const RECHECK_EMPTY_MS = 7 * 86400000
const RECHECK_MS = 30 * 86400000

const load = () => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}')
  } catch {
    return {}
  }
}

// { [videoId]: { t: 查詢時間(ms), s: [[開始秒, 結束秒, 類別], ...] } }
const known = load()
const pending = new Map()
let saveTimer = null

const save = () => {
  saveTimer = null
  const ids = Object.keys(known)
  for (const id of ids.slice(0, Math.max(0, ids.length - MAX_SAVED))) delete known[id]
  try {
    localStorage.setItem(KEY, JSON.stringify(known))
  } catch (error) {
    console.log('save skip segments failed', error)
  }
}

const toSegments = (entry) => entry.s.map(([start, end, category]) => ({ start, end, category }))

export const segmentLabel = (category) => ({
  sponsor: '業配片段',
  selfpromo: '自我宣傳片段'
})[category] || '非音樂片段'

const hashPrefix = async (videoId) => {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(videoId))
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 4)
}

const fetchSegments = async (videoId) => {
  const url = new URL(`${API}/${await hashPrefix(videoId)}`)
  url.searchParams.set('categories', JSON.stringify(CATEGORIES))
  url.searchParams.set('actionTypes', JSON.stringify(['skip']))
  const res = await fetch(url)
  // 404：這個前綴的影片都沒有片段
  if (res.status === 404) return []
  if (!res.ok) throw new Error(`SponsorBlock ${res.status}`)
  const data = await res.json()
  const video = Array.isArray(data) ? data.find((item) => item.videoID === videoId) : null
  return (video?.segments || [])
    .filter((item) => Array.isArray(item.segment) && item.segment[1] > item.segment[0])
    .map((item) => ({ start: item.segment[0], end: item.segment[1], category: item.category }))
    .sort((a, b) => a.start - b.start)
}

// 這部影片要跳過的片段；查不到或失敗時回傳空陣列
export const segmentsFor = async (videoId) => {
  if (!videoId || !crypto?.subtle) return []
  const entry = known[videoId]
  const age = entry ? Date.now() - entry.t : Infinity
  if (entry && age < (entry.s.length ? RECHECK_MS : RECHECK_EMPTY_MS)) return toSegments(entry)
  if (!pending.has(videoId)) {
    pending.set(videoId, fetchSegments(videoId)
      .then((segments) => {
        delete known[videoId]
        known[videoId] = { t: Date.now(), s: segments.map((s) => [s.start, s.end, s.category]) }
        if (!saveTimer) saveTimer = setTimeout(save, 5000)
        return segments
      })
      .catch((error) => {
        console.log('SponsorBlock lookup failed', error)
        return entry ? toSegments(entry) : []
      })
      .finally(() => pending.delete(videoId)))
  }
  return pending.get(videoId)
}
