// 網站主題：在 <html> 加上 theme-<id> 的 class，src/styles/theme-*.css 依 class 換掉配色與樣式。
// 新增主題：在 THEMES 加一筆，再新增對應的 CSS 檔並在 main.js 匯入。

export const THEMES = [
  {
    id: 'default',
    name: '預設',
    description: '深藍玻璃質感',
    // 選單裡的色塊預覽
    swatch: ['#020617', '#6366f1', '#22d3ee']
  },
  {
    id: 'cyber',
    name: '賽博風',
    description: '霓虹、掃描線、網格',
    swatch: ['#07030f', '#ff1fc8', '#00f0ff'],
    // 這個主題要用的 Google Fonts（免費），選到時才下載
    fonts: 'https://fonts.googleapis.com/css2?family=Orbitron:wght@500;700;900&family=Rajdhani:wght@500;600;700&display=swap',
    // 手機瀏覽器網址列的顏色
    themeColor: '#07030f',
    // 切換過來時的開機掃描動畫長度（毫秒）
    bootAnimation: 1100
  }
]

export const DEFAULT_THEME = 'default'

export const themeById = (id) => THEMES.find((theme) => theme.id === id) || THEMES[0]

const loadFonts = (href) => {
  if (!href || document.querySelector(`link[data-theme-fonts="${href}"]`)) return
  const link = document.createElement('link')
  link.rel = 'stylesheet'
  link.href = href
  link.dataset.themeFonts = href
  document.head.appendChild(link)
}

const setThemeColor = (color) => {
  let meta = document.querySelector('meta[name="theme-color"]')
  if (!meta) {
    meta = document.createElement('meta')
    meta.name = 'theme-color'
    document.head.appendChild(meta)
  }
  meta.content = color
}

let bootTimer = null

// animate：使用者在選單切換時播放主題的開場動畫（開網頁時不播）
export const applyTheme = (id, { animate = false } = {}) => {
  const theme = themeById(id)
  const root = document.documentElement
  clearTimeout(bootTimer)
  root.classList.remove('theme-booting')
  if (animate && theme.bootAnimation) {
    // 先拿掉 class 並強制重新排版，連續切換時動畫才會從頭播
    root.getBoundingClientRect()
    root.classList.add('theme-booting')
    bootTimer = setTimeout(() => root.classList.remove('theme-booting'), theme.bootAnimation)
  }
  THEMES.forEach((item) => root.classList.toggle(`theme-${item.id}`, item.id === theme.id))
  root.dataset.theme = theme.id
  loadFonts(theme.fonts)
  setThemeColor(theme.themeColor || '#020617')
  return theme
}
