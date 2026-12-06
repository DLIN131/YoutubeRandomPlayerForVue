// 下載 MP3（播放頁、下載頁共用）
// - 用 videoId 記錄下載中，清單重新排序、刪歌後轉圈圈不會跑到別首
// - 同一首下載中再按不會重複下載
// - 伺服器回錯誤時不會把錯誤頁存成 .mp3

import { reactive } from 'vue'
import { ElMessage } from 'element-plus'
import 'element-plus/es/components/message/style/css'
import { downloadData } from '../api/downloadData'

const downloading = reactive(new Set())

export const isDownloadingVideo = (videoId) => downloading.has(videoId)

// 檔名不能有的字元換掉
const safeFileName = (name) => [...(name || 'audio')].map((ch) => (ch.charCodeAt(0) < 32 ? ' ' : ch)).join('').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 150) || 'audio'

export const downloadMp3 = async (item) => {
  const videoId = item?.snippet?.resourceId?.videoId
  if (!videoId || downloading.has(videoId)) return false
  downloading.add(videoId)
  try {
    const res = await downloadData(videoId)
    if (!res.ok) throw new Error(`download server ${res.status}`)
    const blob = await res.blob()
    if (blob.size === 0) throw new Error('empty file')
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${safeFileName(item.snippet.title)}.mp3`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    // 立刻釋放有些瀏覽器會中斷下載，等一下再釋放
    setTimeout(() => URL.revokeObjectURL(url), 30000)
    return true
  } catch (error) {
    console.error('Download error:', error)
    ElMessage.error(`下載失敗：${item.snippet.title}（下載伺服器可能在休眠，稍等一下再試）`)
    return false
  } finally {
    downloading.delete(videoId)
  }
}
