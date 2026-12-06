// 找出「目前清單裡已經有的歌」：同一支影片直接比 videoId；
// 只知道歌名的（例如動畫 OP/ED）比對標題，忽略大小寫、全半形、空白與符號，
// 不同人上傳的同一首歌也找得到（和 Flutter 版 PlaylistMatcher 相同規則）。

import { normalizeForMatch } from './lyrics'

const normalized = (text) => normalizeForMatch(text || '')

export const createPlaylistMatcher = (songs) => {
  const byVideoId = new Map()
  const titles = []
  for (const song of songs) {
    const videoId = song.snippet?.resourceId?.videoId
    if (!videoId) continue
    if (!byVideoId.has(videoId)) byVideoId.set(videoId, song)
    titles.push({ song, title: normalized(song.snippet.title) })
  }

  return {
    isEmpty: byVideoId.size === 0,
    // 清單裡同一支影片
    byVideoId: (videoId) => byVideoId.get(videoId) || null,
    // 標題裡要有歌名（任一個，例如日文名或羅馬拼音），而且要有歌手或 context（動畫名）；
    // 歌名夠長（6 個字以上）時單獨就算
    bySongTitle: (songTitles, { artists = [], context = [] } = {}) => {
      const names = [...new Set(songTitles.map(normalized).filter((name) => name.length >= 2))]
      if (names.length === 0) return null
      const hints = [...artists, ...context].map(normalized).filter((hint) => hint.length >= 2)
      for (const entry of titles) {
        for (const name of names) {
          if (!entry.title.includes(name)) continue
          if (name.length >= 6 || hints.some((hint) => entry.title.includes(hint))) return entry.song
        }
      }
      return null
    }
  }
}
