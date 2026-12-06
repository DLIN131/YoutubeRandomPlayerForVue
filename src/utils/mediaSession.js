// 系統媒體控制（Media Session API）：鍵盤的播放／上一首／下一首鍵、
// 耳機按鍵、手機通知列與鎖定畫面、Windows／macOS 的媒體浮動視窗，都能控制播放器，並顯示歌名與封面。
//
// YouTube 影片是在 iframe 裡播的，瀏覽器只會把媒體鍵交給「有在播放聲音的畫面」。
// 頁面本身沒有播放器時，媒體鍵會被送進 YouTube 的 iframe，我們設定的上一首／下一首就不會生效。
// 所以播 YouTube 時在頁面上放一個無聲的音訊（anchor）一起播，讓媒體鍵交給這個頁面。
// 暫停時把 anchor 整個拿掉：其他頁（動畫 OP/ED、VTuber）自己的播放器在播時，媒體鍵才會交給它們。
// 不支援 Media Session 的瀏覽器什麼都不做。

const supported = typeof navigator !== 'undefined' && 'mediaSession' in navigator &&
  typeof window !== 'undefined' && typeof window.MediaMetadata === 'function'

// 只在 Chromium 核心的瀏覽器（Chrome、Edge、Android Chrome…）用 anchor：
// 這些瀏覽器確定會把媒體鍵交給 iframe，而且同一頁可以同時播兩個音訊。
// iPhone／iPad 同一頁只能有一個音訊在播，用了反而會把 YouTube 暫停，所以不用。
const anchorAllowed = typeof navigator !== 'undefined' &&
  !!navigator.userAgentData?.brands?.some((item) => /Chromium/i.test(item.brand))

// 產生一段無聲的 WAV（8 位元、單聲道）。
// 長度要超過 5 秒：Chromium 把太短的音訊當成音效，不會交給它媒體控制。
const silentWavUrl = (seconds = 10, sampleRate = 3000) => {
  const samples = seconds * sampleRate
  const buffer = new ArrayBuffer(44 + samples)
  const view = new DataView(buffer)
  const writeText = (offset, text) => [...text].forEach((ch, i) => view.setUint8(offset + i, ch.charCodeAt(0)))
  writeText(0, 'RIFF')
  view.setUint32(4, 36 + samples, true)
  writeText(8, 'WAVE')
  writeText(12, 'fmt ')
  view.setUint32(16, 16, true) // fmt chunk 大小
  view.setUint16(20, 1, true) // PCM
  view.setUint16(22, 1, true) // 單聲道
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate, true) // byte rate
  view.setUint16(32, 1, true) // block align
  view.setUint16(34, 8, true) // 8 位元
  writeText(36, 'data')
  view.setUint32(40, samples, true)
  new Uint8Array(buffer, 44).fill(128) // 8 位元 PCM 的 128 是無聲
  return URL.createObjectURL(new Blob([buffer], { type: 'audio/wav' }))
}

export const createMediaSession = (handlers) => {
  if (!supported) {
    const noop = () => {}
    return { supported: false, setMetadata: noop, setPlaying: noop, setPosition: noop, setAnchorEnabled: noop, destroy: noop }
  }

  const session = navigator.mediaSession
  const actions = {
    play: () => handlers.play(),
    pause: () => handlers.pause(),
    previoustrack: () => handlers.previous(),
    nexttrack: () => handlers.next(),
    seekbackward: (details) => handlers.seekBy(-(details?.seekOffset || 10)),
    seekforward: (details) => handlers.seekBy(details?.seekOffset || 10),
    seekto: (details) => {
      if (Number.isFinite(details?.seekTime)) handlers.seekTo(details.seekTime)
    }
  }
  const setHandlers = (enabled) => {
    for (const [action, handler] of Object.entries(actions)) {
      try {
        session.setActionHandler(action, enabled ? handler : null)
      } catch {
        // 舊瀏覽器不支援某些動作
      }
    }
  }
  setHandlers(true)

  // ---- 無聲音訊 anchor ----
  let anchor = null
  let anchorUrl = ''
  let anchorEnabled = true
  let playing = false

  const startAnchor = () => {
    if (!anchorAllowed) return
    if (!anchorUrl) anchorUrl = silentWavUrl()
    if (!anchor) {
      anchor = new Audio()
      anchor.loop = true
      // 這個音訊是無聲的，不要讓它出現在 AirPlay、Chromecast 之類的選單
      anchor.disableRemotePlayback = true
    }
    if (anchor.getAttribute('src') !== anchorUrl) anchor.src = anchorUrl
    // 沒有使用者操作過頁面時瀏覽器會擋自動播放，之後播放狀態改變會再試
    anchor.play().catch(() => {})
  }

  // 拿掉音源，瀏覽器就不再把這個頁面當成有播放器
  const stopAnchor = () => {
    if (!anchor || !anchor.getAttribute('src')) return
    anchor.pause()
    anchor.removeAttribute('src')
    anchor.load()
  }

  const syncAnchor = () => (anchorEnabled && playing ? startAnchor() : stopAnchor())

  const setMetadata = ({ title = '', artist = '', album = '', artwork = [] } = {}) => {
    try {
      session.metadata = title ? new window.MediaMetadata({ title, artist, album, artwork }) : null
    } catch (error) {
      console.log('media session metadata failed', error)
    }
  }

  const setPlaying = (value) => {
    playing = !!value
    session.playbackState = playing ? 'playing' : 'paused'
    syncAnchor()
  }

  // 系統顯示的進度條
  const setPosition = ({ duration, position }) => {
    if (typeof session.setPositionState !== 'function') return
    try {
      if (!(duration > 0) || !Number.isFinite(duration)) {
        session.setPositionState()
        return
      }
      session.setPositionState({ duration, position: Math.min(Math.max(0, position || 0), duration), playbackRate: 1 })
    } catch {
      // 位置不合法（例如剛換歌）就略過這一次
    }
  }

  // 播一般音檔（Audius）時頁面本身就有播放器，不需要 anchor
  const setAnchorEnabled = (enabled) => {
    anchorEnabled = !!enabled
    syncAnchor()
  }

  const destroy = () => {
    setHandlers(false)
    setMetadata()
    session.playbackState = 'none'
    stopAnchor()
    anchor = null
    if (anchorUrl) URL.revokeObjectURL(anchorUrl)
    anchorUrl = ''
  }

  return { supported: true, setMetadata, setPlaying, setPosition, setAnchorEnabled, destroy }
}
