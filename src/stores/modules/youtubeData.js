import { defineStore } from 'pinia'
import {
  fetchPlaylistPage,
  fetchPlaylistPageIds,
  fetchPlayListName,
  deleteListItem,
  fetchMyPlaylists,
  searchYoutube,
  fetchPopularMusic,
  insertListItem,
  checkVideoInPlaylist
} from '../../api/fetchYoutubeData'
import { useUserStore } from './user'
import { ref } from 'vue'
import { API_KEY } from '../../config/env'
import { loadPlaylistCache, savePlaylistCache } from '../../utils/playlistCache'
import { createTtlCache, normalizeQuery } from '../../utils/apiCache'

// 搜尋一次 100 quota：同一個關鍵字一天內再搜直接用上次的結果
const searchCache = createTtlCache('search', { ttl: 24 * 3600 * 1000, max: 60 })
// 熱門音樂一次 1 quota，排行變化不快，6 小時內共用
const popularCache = createTtlCache('popular', { ttl: 6 * 3600 * 1000, max: 3 })
// user module token and setToken removeToken

// 混合清單的 id：'mix:' 加上各清單 id
export const MIX_PREFIX = 'mix:'
export const isMixId = (id) => typeof id === 'string' && id.startsWith(MIX_PREFIX)
export const mixIdOf = (ids) => MIX_PREFIX + ids.join(',')
export const parseMixId = (id) => id.slice(MIX_PREFIX.length).split(',').filter(Boolean)

// 把 playlistItems API 的項目轉成清單用的精簡格式；已刪除、私人影片回傳 null
const toQueueItem = (item) => {
  const title = item.snippet?.title
  const videoId = item.snippet?.resourceId?.videoId
  if (title === 'Deleted video' || title === 'Private video' || !videoId) return null
  return {
    id: item.id,
    // 加入清單的時間（「最近加入的歌」用）
    addedAt: item.snippet.publishedAt || null,
    snippet: {
      position: item.snippet.position,
      resourceId: {
        videoId
      },
      thumbnails: {
        medium: {
          url: item.snippet.thumbnails?.medium?.url || item.snippet.thumbnails?.default?.url || ''
        }
      },
      title
    }
  }
}

// 抓一頁清單；itemIds 包含已刪除、私人的項目
const fetchPage = async (playlistId, pageToken = '') => {
  const res = await fetchPlaylistPage(playlistId, pageToken)
  const items = res.data?.items ?? []
  return {
    videos: items.map(toQueueItem).filter(Boolean),
    itemIds: items.map((item) => item.id),
    nextPageToken: res.data?.nextPageToken,
    total: res.data?.pageInfo?.totalResults ?? 0
  }
}

// 從上次的最後一頁（startToken）讀到結尾。
// 這一頁已經沒有任何已知的歌，或 token 失效（400），代表清單變動太大，回傳 null 改用掃描。
const readTail = async (playlistId, startToken, known, seen) => {
  const videos = []
  const tailSeen = new Set()
  let pageToken = startToken
  let lastPageToken = null
  let first = true
  try {
    while (pageToken) {
      const page = await fetchPage(playlistId, pageToken)
      if (first && page.itemIds.length > 0 && !page.itemIds.some((itemId) => known.has(itemId))) {
        return null
      }
      first = false
      for (const video of page.videos) {
        if (!seen.has(video.id) && !tailSeen.has(video.id)) videos.push(video)
        tailSeen.add(video.id)
      }
      page.itemIds.forEach((itemId) => tailSeen.add(itemId))
      lastPageToken = pageToken
      pageToken = page.nextPageToken
    }
  } catch (error) {
    if (error.response?.status === 400) return null
    throw error
  }
  tailSeen.forEach((itemId) => seen.add(itemId))
  return { videos, lastPageToken }
}

export const useYoutubeDataStore = defineStore('data', () => {
  // state
  const snippetData = ref([])
  const listNameData = ref([])
  const latestIndex = ref(0)
  const isLoaded = ref(true)
  const isFetching = ref(false)
  const fetchedCount = ref(0)
  const totalCount = ref(0)
  const currentPlaylistId = ref('')
  const currentListName = ref('')
  const myPlaylistData = ref([])
  // YouTube 搜尋分頁：搜尋結果，以及沒有搜尋時顯示的日本熱門音樂
  const searchResults = ref([])
  const popularVideos = ref([])
  // 清單最後一頁的 pageToken，「更新歌曲」從這裡接著讀
  const resumeToken = ref(null)
  // true：正在「更新歌曲」（只檢查新歌）；false：完整載入
  const isUpdating = ref(false)
  // 每次清單內容變動 version 就加一，播放頁依 mode 決定整份換掉還是合併
  // mode: 'full' 完整載入、'update' 新增歌曲、'restore' 從快取切換清單、'resume' 開網頁時接續上次
  const lastSync = ref({ version: 0, playlistId: '', mode: '', added: [] })
  // 清單裡已刪除、私人影片的 item id。不會出現在 snippetData，但要記住，
  // 「更新歌曲」才不會把有這些項目的頁面當成有新歌而重新下載
  let skippedIds = []
  const userStore = useUserStore()

  // 混合播放載入各個來源清單時，中間的變動不通知播放頁，最後合併完才通知一次
  let suppressSync = false

  // methods
  const markSynced = (mode, added = []) => {
    if (suppressSync) return
    lastSync.value = {
      version: lastSync.value.version + 1,
      playlistId: currentPlaylistId.value,
      mode,
      added
    }
  }

  const saveCurrentCache = () => savePlaylistCache(currentPlaylistId.value, {
    items: snippetData.value,
    resumeToken: resumeToken.value,
    skippedIds
  })

  // seen 裡所有 id 扣掉目前清單的歌，就是已刪除、私人的項目
  const collectSkippedIds = (seen) => {
    const playable = new Set(snippetData.value.map((item) => item.id))
    return [...seen].filter((itemId) => !playable.has(itemId))
  }

  // 完整載入：全部歌曲重抓，可反映刪除與排序變更。成功回傳 true
  const getSnippetData = async (id) => {
    if (isMixId(id)) return !!(await loadMix(parseMixId(id), 'full'))
    const buffer = []
    const seen = new Set()
    let pageToken = ''
    let lastPageToken = null
    isLoaded.value = false
    isFetching.value = true
    isUpdating.value = false
    fetchedCount.value = 0
    totalCount.value = 0
    try {
      do {
        const page = await fetchPage(id, pageToken)
        if (page.total) totalCount.value = page.total
        buffer.push(...page.videos)
        page.itemIds.forEach((itemId) => seen.add(itemId))
        fetchedCount.value = buffer.length
        lastPageToken = pageToken || null
        pageToken = page.nextPageToken
      } while (pageToken)
    } catch (err) {
      // 失敗時保留原本的清單
      console.log(err)
      alert('抓取清單發生錯誤')
      return false
    } finally {
      isLoaded.value = true
      isFetching.value = false
    }
    currentPlaylistId.value = id
    snippetData.value = buffer
    resumeToken.value = lastPageToken
    skippedIds = collectSkippedIds(seen)
    markSynced('full')
    await saveCurrentCache()
    return true
  }

  // 從本機快取讀出清單，不打任何 API
  const restoreFromCache = async (id, mode) => {
    const cache = await loadPlaylistCache(id)
    if (!cache?.items?.length) return false
    // 等待讀取期間已經載入了其他清單，就不要覆蓋
    if (mode === 'resume' && snippetData.value.length > 0) return false
    currentPlaylistId.value = id
    snippetData.value = cache.items
    resumeToken.value = cache.resumeToken ?? null
    skippedIds = cache.skippedIds ?? []
    isLoaded.value = true
    markSynced(mode)
    return true
  }

  // 開網頁時接續上次的清單
  const restoreLastPlaylist = async () => {
    if (snippetData.value.length > 0 || !currentPlaylistId.value) return false
    return restoreFromCache(currentPlaylistId.value, 'resume')
  }

  // 「更新歌曲」：只抓上次載入之後新增的歌曲。
  // 新歌可能在清單最上方（設定成新增到頂端的清單）或最後面：
  // 1. 從第一頁讀到出現已知的歌為止，前面的就是加在最上方的新歌
  // 2. 從上次的最後一頁接著讀到結尾
  // 3. 接不上時，只用 id 掃描剩下的頁，有新 id 的頁才完整下載
  // 中間插入、刪除、排序變更偵測不到，要用完整載入。
  // 回傳 { mode, added }，失敗回傳 null
  const updateSnippetData = async (id) => {
    if (isMixId(id)) return loadMix(parseMixId(id), 'update')
    if (isFetching.value) return null
    if (id !== currentPlaylistId.value || snippetData.value.length === 0) {
      const restored = await restoreFromCache(id, 'restore')
      if (!restored) {
        // 沒有快取可以接續，改做完整載入
        const ok = await getSnippetData(id)
        return ok ? { mode: 'full', added: snippetData.value.length } : null
      }
    }

    const known = new Set([...snippetData.value.map((item) => item.id), ...skippedIds])
    const seen = new Set(known)
    const atTop = []
    const atEnd = []
    let checked = 0
    const addProgress = (count, total) => {
      checked += count
      fetchedCount.value = checked
      totalCount.value = Math.max(totalCount.value, total, checked)
    }

    isFetching.value = true
    isUpdating.value = true
    fetchedCount.value = 0
    totalCount.value = 0
    try {
      // 1. 清單最上方
      let pageToken = ''
      let lastPageToken = null
      let reachedKnown = false
      let page
      while (true) {
        page = await fetchPage(id, pageToken)
        addProgress(page.itemIds.length, page.total)
        for (const video of page.videos) {
          if (known.has(video.id)) {
            reachedKnown = true
          } else if (!seen.has(video.id)) {
            // 第一首已知的歌之前：加在最上方；之後（同一頁）：加在後面
            (reachedKnown ? atEnd : atTop).push(video)
          }
          seen.add(video.id)
        }
        page.itemIds.forEach((itemId) => seen.add(itemId))
        lastPageToken = pageToken || null
        if (reachedKnown || !page.nextPageToken) break
        pageToken = page.nextPageToken
      }

      if (page.nextPageToken) {
        // 2. 從上次的最後一頁接著讀
        const tail = resumeToken.value
          ? await readTail(id, resumeToken.value, known, seen)
          : null
        if (tail) {
          atEnd.push(...tail.videos)
          lastPageToken = tail.lastPageToken
          fetchedCount.value = totalCount.value
        } else {
          // 3. 只用 id 掃描剩下的頁
          pageToken = page.nextPageToken
          while (pageToken) {
            const res = await fetchPlaylistPageIds(id, pageToken)
            const itemIds = (res.data?.items ?? []).map((item) => item.id)
            addProgress(itemIds.length, res.data?.pageInfo?.totalResults ?? 0)
            if (itemIds.some((itemId) => !seen.has(itemId))) {
              const full = await fetchPage(id, pageToken)
              for (const video of full.videos) {
                if (!seen.has(video.id)) atEnd.push(video)
                seen.add(video.id)
              }
              full.itemIds.forEach((itemId) => seen.add(itemId))
            }
            lastPageToken = pageToken
            pageToken = res.data?.nextPageToken
          }
        }
      }

      const added = [...atTop, ...atEnd]
      if (added.length > 0) {
        snippetData.value = [...atTop, ...snippetData.value, ...atEnd]
        snippetData.value.forEach((item, index) => {
          item.snippet.position = index
        })
      }
      resumeToken.value = lastPageToken ?? resumeToken.value
      skippedIds = collectSkippedIds(seen)
      if (added.length > 0) markSynced('update', added)
      await saveCurrentCache()
      return { mode: 'update', added: added.length }
    } catch (err) {
      console.log(err)
      alert('更新清單發生錯誤')
      return null
    } finally {
      isFetching.value = false
      isUpdating.value = false
    }
  }

  // refresh：已經知道名字也重新問 YouTube（完整載入時，清單可能改過名字）
  const getListName = async (listId, { refresh = false } = {}) => {
    // 混合清單的名字由 loadMix 設定
    if (isMixId(listId)) return
    // 已經記得的清單名字直接用，不再花 quota
    const known = listNameData.value.find((item) => item.value === listId)?.name ||
      myPlaylistData.value.find((item) => item.value === listId)?.name
    if (known && !refresh) {
      currentListName.value = known
      if (!listNameData.value.some((item) => item.value === listId)) {
        listNameData.value.push({ name: known, value: listId })
      }
      return
    }
    const params = ref({
      part: 'snippet',
      id: listId,
      key: API_KEY
    })
    try {
      const res = await fetchPlayListName('/playlists', params.value)
      const name = res.data.items?.[0]?.snippet?.title
      if (!name) return
      currentListName.value = name // 儲存最近的一次清單名字資料
      const existing = listNameData.value.find((item) => item.value === listId)
      if (existing) {
        existing.name = name
      } else {
        listNameData.value.push({ name, value: listId })
      }
    } catch (err) {
      console.log(err)
    }
  }

  const getCompleteData = () => {
    return isLoaded.value ? snippetData.value : []
  }

  const deleteItem = async (id) => {
    try {
      const res = await deleteListItem('/playlistItems', id)
      if (res) {
        const removeIndex = snippetData.value.findIndex((item) => item.id === id)
        if (removeIndex !== -1) {
          const [removed] = snippetData.value.splice(removeIndex, 1)
          saveCurrentCache()
          // 混合清單：也從原本那個清單的本機資料移除，下次合併不會又出現
          if (removed.sourceId) removeFromSourceCache(removed.sourceId, id)
        }
        return true
      }
      return false
    } catch (error) {
      console.log('delete item error', error)
      // 授權過期：清掉 token，讓呼叫端重新授權後再試
      if (error.response?.status === 401) {
        userStore.clearOauthToken()
        return 'unauthorized'
      }
      return false
    }
  }

  const getMyPlaylistData = async (oauthToken) => {
    if (!oauthToken) {
      myPlaylistData.value = []
      return
    }
    const playlistBuffer = []
    let pageToken = ''
    do {
      try {
        const res = await fetchMyPlaylists(oauthToken, pageToken)
        res.data.items.forEach((item) => {
          // 私人清單只有登入才讀得到，清單內容是用 API key 讀的，所以不列；公開、不公開的都可以讀
          if (item.status?.privacyStatus === 'private') return
          playlistBuffer.push({
            name: item.snippet.title,
            value: item.id
          })
        })
        pageToken = res.data.nextPageToken
      } catch (error) {
        console.log('fetch my youtube playlists failed', error)
        myPlaylistData.value = []
        if (error.response?.status === 401) {
          return 401
        }
        return
      }
    } while (pageToken !== undefined)
    myPlaylistData.value = playlistBuffer
  }

  // search API 回傳的標題是 HTML 跳脫過的（&quot;、&amp;…），轉回一般文字
  const decodeHtml = (text = '') => {
    const el = document.createElement('textarea')
    el.innerHTML = text
    return el.value
  }

  // 搜尋或熱門影片轉成清單用的格式
  const toSearchItem = (videoId, snippet) => ({
    id: videoId,
    channelTitle: decodeHtml(snippet.channelTitle),
    snippet: {
      title: decodeHtml(snippet.title),
      thumbnails: {
        medium: {
          url: snippet.thumbnails?.medium?.url || snippet.thumbnails?.default?.url || ''
        }
      },
      resourceId: {
        videoId
      }
    }
  })

  // YouTube 搜尋（每次 100 quota）。成功回傳 true，用了快取（沒花 quota）回傳 'cache'，失敗回傳 false
  // 連續搜尋時，較早送出的搜尋晚回來也不會蓋掉最新的結果
  let searchId = 0
  const searchVideos = async (query) => {
    const current = ++searchId
    const key = normalizeQuery(query)
    try {
      const cached = await searchCache.get(key)
      if (cached) {
        if (current === searchId) searchResults.value = cached
        return 'cache'
      }
      const res = await searchYoutube(query, 25)
      const items = (res.data?.items ?? [])
        .filter((item) => item.id?.videoId)
        .map((item) => toSearchItem(item.id.videoId, item.snippet))
      searchCache.set(key, items)
      if (current !== searchId) return true
      searchResults.value = items
      return true
    } catch (error) {
      console.error('Search youtube failed', error)
      if (current === searchId) searchResults.value = []
      return false
    }
  }

  // 日本地區的熱門音樂（動畫歌、J-POP 為主）。成功回傳 true
  const getPopularMusic = async () => {
    try {
      const cached = await popularCache.get('JP')
      if (cached) {
        popularVideos.value = cached
        return true
      }
      const res = await fetchPopularMusic('JP')
      const items = (res.data?.items ?? []).map((item) => toSearchItem(item.id, item.snippet))
      // 存原始陣列（不是 Vue 的 proxy），IndexedDB 才複製得了
      popularCache.set('JP', items)
      popularVideos.value = items
      return true
    } catch (error) {
      console.error('Fetch popular music failed', error)
      popularVideos.value = []
      return false
    }
  }

  // 影片是否已在清單裡：目前開著的清單、本機已經有的直接回答，其他的問 YouTube（只查這一支）
  // 回傳 true / false；查詢失敗回傳 null
  const isVideoInPlaylist = async (playlistId, videoId) => {
    if (playlistId === currentPlaylistId.value &&
      snippetData.value.some((song) => song.snippet.resourceId.videoId === videoId)) return true
    try {
      const res = await checkVideoInPlaylist(playlistId, videoId)
      return (res.data?.items?.length ?? 0) > 0
    } catch (error) {
      console.error('Check playlist item failed', error)
      return null
    }
  }

  // silent：批次加入時不要每首都跳出 alert
  // checked：呼叫前已經確認過不在清單裡（批次加入先一起查過），不用再查
  const addVideoToPlaylist = async (item, targetId, { silent = false, checked = false } = {}) => {
    const playlistId = targetId || currentPlaylistId.value
    if (!playlistId) {
      return false
    }

    try {
      if (!checked && await isVideoInPlaylist(playlistId, item.id)) {
        return 'exists'
      }

      const res = await insertListItem(playlistId, item.id)
      const isCurrentPlaylist = playlistId === currentPlaylistId.value
      if (res.data && isCurrentPlaylist) {
        // Add to local state (Queue)
        const newItem = {
          id: res.data.id,
          addedAt: res.data.snippet.publishedAt || new Date().toISOString(),
          snippet: {
            position: 0,
            title: res.data.snippet.title,
            thumbnails: {
              medium: {
                url: res.data.snippet.thumbnails?.medium?.url || res.data.snippet.thumbnails?.default?.url || ''
              }
            },
            resourceId: {
              videoId: res.data.snippet.resourceId.videoId
            }
          }
        }
        // YouTube 會依清單的設定把新歌放在最上面或最後面，本機清單要放在同一邊
        const addedAtTop = res.data.snippet.position === 0 && snippetData.value.length > 0
        snippetData.value = addedAtTop
          ? [newItem, ...snippetData.value]
          : [...snippetData.value, newItem]
        snippetData.value.forEach((video, index) => {
          video.snippet.position = index
        })
        markSynced('update', [newItem])
        saveCurrentCache()
      }
      return true
    } catch (error) {
      console.error('Add to playlist failed', error)
      if (error.response?.status === 401) {
        userStore.clearOauthToken()
        if (!silent) alert('認證已過期，請重新點擊側邊欄 Connect Account')
      } else if (!silent) {
        alert('加入清單失敗')
      }
      return false
    }
  }

  // ---- 多清單混合播放 ----
  // 合併幾個清單一起隨機播放，同一首歌只出現一次；id 為 'mix:清單1,清單2'
  const nameOfList = (id) => listNameData.value.find((item) => item.value === id)?.name ||
    myPlaylistData.value.find((item) => item.value === id)?.name || ''

  const loadMix = async (ids, mode = 'update') => {
    const mixId = mixIdOf(ids)
    const before = mixId === currentPlaylistId.value
      ? snippetData.value
      : ((await loadPlaylistCache(mixId))?.items || [])
    const beforeIds = new Set(before.map((item) => item.snippet.resourceId.videoId))

    const sources = []
    suppressSync = true
    try {
      for (const id of ids) {
        const ok = mode === 'full' ? await getSnippetData(id) : !!(await updateSnippetData(id))
        if (!ok) continue
        if (!nameOfList(id)) await getListName(id)
        sources.push({ id, items: [...snippetData.value] })
      }
    } finally {
      suppressSync = false
    }
    if (sources.length === 0) return null

    const seen = new Set()
    const merged = []
    for (const source of sources) {
      for (const item of source.items) {
        const videoId = item.snippet.resourceId.videoId
        if (seen.has(videoId)) continue
        seen.add(videoId)
        merged.push({ ...item, sourceId: source.id })
      }
    }

    const name = `Mix: ${sources.map((source) => nameOfList(source.id) || source.id).join(' + ')}`
    currentPlaylistId.value = mixId
    currentListName.value = name
    snippetData.value = merged
    resumeToken.value = null
    skippedIds = []
    isLoaded.value = true
    const existing = listNameData.value.find((item) => item.value === mixId)
    if (existing) {
      existing.name = name
    } else {
      listNameData.value.push({ name, value: mixId })
    }
    const added = merged.filter((item) => !beforeIds.has(item.snippet.resourceId.videoId))
    markSynced(before.length > 0 ? 'update' : 'full', added)
    await saveCurrentCache()
    return before.length > 0 ? { mode: 'update', added: added.length } : { mode: 'full', added: merged.length }
  }

  const removeFromSourceCache = async (sourceId, itemId) => {
    const cache = await loadPlaylistCache(sourceId)
    if (!cache) return
    await savePlaylistCache(sourceId, { ...cache, items: cache.items.filter((item) => item.id !== itemId) })
  }

  // ---- 失效影片（已刪除、私人）----
  const getSkippedIds = () => [...skippedIds]

  // 從 YouTube 清單移除已刪除、私人的項目；回傳成功移除的數量
  const removeSkippedItems = async (ids) => {
    let removed = 0
    for (const itemId of ids) {
      try {
        await deleteListItem('/playlistItems', itemId)
        removed += 1
        skippedIds = skippedIds.filter((skipped) => skipped !== itemId)
      } catch (error) {
        console.log('remove unavailable item failed', error)
        if (error.response?.status === 401) {
          userStore.clearOauthToken()
          break
        }
      }
    }
    await saveCurrentCache()
    return removed
  }

  // return
  return {
    currentListName,
    listNameData,
    myPlaylistData,
    getListName,
    snippetData,
    getSnippetData,
    updateSnippetData,
    restoreLastPlaylist,
    lastSync,
    getMyPlaylistData,
    latestIndex,
    isLoaded,
    isFetching,
    isUpdating,
    fetchedCount,
    totalCount,
    getCompleteData,
    deleteItem,
    searchResults,
    popularVideos,
    searchVideos,
    getPopularMusic,
    currentPlaylistId,
    addVideoToPlaylist,
    isVideoInPlaylist,
    loadMix,
    getSkippedIds,
    removeSkippedItems
  }
}, {
  // pinia-plugin-persistedstate v3 的寫法；清單本身存在 IndexedDB（utils/playlistCache.js）
  persist: {
    storage: localStorage,
    paths: ['listNameData', 'latestIndex', 'currentListName', 'currentPlaylistId'],
    // 舊版會把整個 state 存起來（包含載入中的狀態），還原後重設
    afterRestore: ({ store }) => {
      store.isFetching = false
      store.isUpdating = false
      store.isLoaded = true
    }
  }
})
