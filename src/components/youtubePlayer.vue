<template>
  <div class="w-full h-full">
    <div :id="'youtube-' + id" class="w-full h-full"></div>
  </div>
</template>

<script setup>
import { watch, onMounted, onBeforeUnmount } from 'vue'
import YouTubePlayer from 'youtube-player'
import { claimPlayback, releasePlayback } from '../utils/playbackFocus'

const props = defineProps({
  id: { type: Number, default: 0 },
  vid: { type: String, required: true, default: '' },
  width: { type: [Number, String], default: '100%' },
  height: { type: [Number, String], default: '100%' },
  title: { type: String, default: '' },
  // 從第幾秒開始播（重開網頁接續上次的位置）；換歌後只用一次
  start: { type: Number, default: 0 }
})

// error：影片無法播放（已刪除、私人、禁止嵌入等），帶 YouTube 的錯誤碼
const emit = defineEmits(['changeState', 'changeVolume', 'error'])

onMounted(async () => {
  try {
    await initPlayer() // 等待初始化完成
    await loadPlayer() // 等待影片載入
    addStateChange() // 最後才綁定狀態監聽
  } catch (error) {
    console.error('播放器啟動失敗:', error)
  }
})

onBeforeUnmount(() => {
  releasePlayback(pause)
  player && player.destroy()
  removeStateChange()
})

const getVideoId = () => {
  try {
    const videoId = props.vid
    return videoId
  } catch (error) {
    return ''
  }
}

let player = null
const initPlayer = () => {
  return new Promise((resolve, reject) => {
    try {
      player = YouTubePlayer(`youtube-${props.id}`, {
        host: 'https://www.youtube.com',
        width: props.width,
        height: props.height,
        videoId: getVideoId(),
        playerVars: {
          playsinline: 1,
          rel: 0
        }
      })

      // 監聽播放器準備好了沒
      player.on('ready', () => {
        console.log('Player Ready')
        resolve()
      })
    } catch (error) {
      reject(error)
    }
  })
}

const loadPlayer = async () => {
  if (!player) return
  try {
    await player.mute()
    const startSeconds = Math.max(0, Math.floor(props.start || 0))
    await player.loadVideoById(startSeconds > 0 ? { videoId: getVideoId(), startSeconds } : getVideoId())
    // 取消靜音
    await player.unMute()
    // await player.cueVideoById(getVideoId())
  } catch (error) {
    console.log('載入影片錯誤', error)
  }
}

const play = () => player && player.playVideo()
const pause = () => player && player.pauseVideo()
const seekTo = (seconds) => player && player.seekTo(seconds)
const getCurrentTime = () => player && player.getCurrentTime()
const getVolume = () => player && player.getVolume()
const getDuration = () => player && player.getDuration()
const setVolume = (volume) => player && player.setVolume(volume)

// -1（未开始）0（已结束）1（正在播放）2（已暂停）3（正在缓冲）5（视频已插入）
let stateChangeListener
let errorListener
const addStateChange = () => {
  stateChangeListener = player?.on('stateChange', (event) => {
    if (event.data === 1) claimPlayback(pause)
    emit('changeState', event)
  })
  // 2 參數錯誤、5 HTML5 錯誤、100 找不到／私人、101/150 擁有者禁止嵌入
  errorListener = player?.on('error', (event) => emit('error', event.data))
}
const removeStateChange = () => {
  if (stateChangeListener && player) player.off(stateChangeListener)
  if (errorListener && player) player.off(errorListener)
}

watch(
  () => props.vid,
  () => loadPlayer()
)

defineExpose({ play, pause, seekTo, getCurrentTime, getDuration, getVolume, setVolume })
</script>
