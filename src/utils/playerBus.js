// 播放頁一直掛著（homePage 裡），其他頁（播放記錄、動畫 OP/ED…）透過這裡請它播歌。
// 播放頁掛載時用 registerPlayer 註冊實際的處理函式。

const handlers = {}

export const registerPlayer = (next) => Object.assign(handlers, next)

export const playerBus = {
  // 立刻播放；item 是清單項目格式 { id, snippet: { title, resourceId: { videoId }, thumbnails } }
  play: (item) => handlers.play?.(item),
  // 排進「下一首播放」
  playNext: (item) => handlers.playNext?.(item),
  // 播第一首，其餘排進「下一首播放」（好久沒聽一次播一批用）
  playAll: (items) => handlers.playAll?.(items),
  // 以這首開電台：馬上播，接著一直播相似的歌
  startRadio: (item) => handlers.startRadio?.(item),
  // 不想聽這首（正在播就跳下一首）
  hide: (item) => handlers.hide?.(item),
  // 把目前清單整個重新隨機後從第一首開始（混合播放用）
  shuffleAll: () => handlers.shuffleAll?.()
}

// 把只有 videoId 和標題的資料轉成清單項目格式（id 用 videoId，加入 YouTube 清單時要用）
export const toPlayableItem = ({ videoId, title, thumbnail, id }) => ({
  id: id || videoId,
  snippet: {
    title,
    resourceId: { videoId },
    thumbnails: { medium: { url: thumbnail || `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg` } }
  }
})
