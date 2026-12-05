// 簡單的 IndexedDB 鍵值儲存，放比較大的資料（例如自訂背景圖）。
// 失敗時讀取回傳 null、寫入靜默失敗。

const DB_NAME = 'youtube-random-player-kv'
const STORE_NAME = 'kv'

let dbPromise = null

const openDb = () => {
  if (dbPromise) return dbPromise
  dbPromise = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB not supported'))
      return
    }
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE_NAME)
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  dbPromise.catch(() => { dbPromise = null })
  return dbPromise
}

const run = async (mode, action) => {
  const db = await openDb()
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, mode)
    const req = action(tx.objectStore(STORE_NAME))
    tx.oncomplete = () => resolve(req.result)
    tx.onerror = () => reject(tx.error)
    tx.onabort = () => reject(tx.error)
  })
}

export const kvGet = async (key) => {
  try {
    return (await run('readonly', (store) => store.get(key))) ?? null
  } catch {
    return null
  }
}

export const kvSet = async (key, value) => {
  try {
    await run('readwrite', (store) => store.put(value, key))
  } catch (error) {
    console.log('kv save failed', error)
  }
}

export const kvDelete = async (key) => {
  try {
    await run('readwrite', (store) => store.delete(key))
  } catch (error) {
    console.log('kv delete failed', error)
  }
}
