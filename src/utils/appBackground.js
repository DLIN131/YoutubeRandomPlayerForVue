// 自訂背景：使用者選一張圖片當整個網站的背景，透明度在設定頁調整。
// 圖片先縮小到長邊 1920px 的 JPEG，存在 IndexedDB，重開網頁後保留。

import { ref } from 'vue'
import { kvGet, kvSet, kvDelete } from './kvStore'

const KEY = 'appBackground'
const MAX_SIDE = 1920

// data URL；沒有背景時為空字串
export const backgroundImage = ref('')

kvGet(KEY).then((value) => {
  if (typeof value === 'string') backgroundImage.value = value
})

const readAsImage = (file) => new Promise((resolve, reject) => {
  const url = URL.createObjectURL(file)
  const img = new Image()
  img.onload = () => {
    URL.revokeObjectURL(url)
    resolve(img)
  }
  img.onerror = () => {
    URL.revokeObjectURL(url)
    reject(new Error('無法讀取這張圖片'))
  }
  img.src = url
})

export const setBackgroundFromFile = async (file) => {
  if (!file || !file.type.startsWith('image/')) throw new Error('請選擇圖片檔')
  const img = await readAsImage(file)
  const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(img.naturalWidth * scale)
  canvas.height = Math.round(img.naturalHeight * scale)
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
  const dataUrl = canvas.toDataURL('image/jpeg', 0.85)
  await kvSet(KEY, dataUrl)
  backgroundImage.value = dataUrl
}

export const setBackgroundDataUrl = async (dataUrl) => {
  if (dataUrl) {
    await kvSet(KEY, dataUrl)
  } else {
    await kvDelete(KEY)
  }
  backgroundImage.value = dataUrl || ''
}

export const removeBackground = () => setBackgroundDataUrl('')
