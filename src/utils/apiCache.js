// 會花 YouTube API quota 的查詢結果快取（存在 IndexedDB，有效期限＋數量上限）。
// 同一個關鍵字在有效期限內再查一次，直接用上次的結果，不再花 quota。
// IndexedDB 不能用時（私密模式等）只留在記憶體，重開網頁就沒了。

import { kvGet, kvSet } from './kvStore'

export const createTtlCache = (name, { ttl, max }) => {
  const storeKey = `apiCache:${name}`
  // { key: { t: 存入時間, v: 值 } }，物件的順序就是存入順序，超過上限時刪最舊的
  let entries = null
  let loading = null

  const load = async () => {
    if (entries) return entries
    if (!loading) {
      loading = kvGet(storeKey).then((saved) => {
        entries = saved && typeof saved === 'object' ? saved : {}
        return entries
      })
    }
    return loading
  }

  const persist = () => kvSet(storeKey, entries)

  // 鍵前面加上前綴，避免純數字的鍵被 JavaScript 排到物件最前面，打亂存入順序
  const keyOf = (key) => `k:${key}`

  const get = async (key) => {
    const all = await load()
    const entry = all[keyOf(key)]
    if (!entry) return null
    if (Date.now() - entry.t > ttl) {
      delete all[keyOf(key)]
      persist()
      return null
    }
    return entry.v
  }

  const set = async (key, value) => {
    const all = await load()
    delete all[keyOf(key)]
    all[keyOf(key)] = { t: Date.now(), v: value }
    const keys = Object.keys(all)
    if (keys.length > max) keys.slice(0, keys.length - max).forEach((old) => delete all[old])
    await persist()
  }

  return { get, set }
}

// 關鍵字正規化：大小寫、前後空白、連續空白都視為同一個搜尋
export const normalizeQuery = (text = '') => text.trim().replace(/\s+/g, ' ').toLowerCase()
