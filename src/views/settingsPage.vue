<template>
  <div class="h-full overflow-y-auto p-4 md:p-6 pb-24">
    <div class="max-w-3xl flex flex-col gap-6">
      <div>
        <h2 class="text-2xl font-bold text-white">Settings</h2>
        <p class="text-sm text-gray-400 mt-1">設定、自訂背景、清理失效影片、備份與還原</p>
      </div>

      <!-- 播放 -->
      <section class="card">
        <h3 class="card-title">播放</h3>
        <div class="flex flex-col divide-y divide-white/5">
          <label class="setting-row">
            <span class="min-w-0">
              <span class="setting-name">聰明隨機</span>
              <span class="setting-desc">依播放記錄加權：最近聽過的往後排、常跳過的少出現，常聽與沒聽過的稍微優先</span>
            </span>
            <input v-model="settings.smartShuffle" type="checkbox" role="switch" class="switch">
          </label>
          <label class="setting-row">
            <span class="min-w-0">
              <span class="setting-name">跳過非音樂片段</span>
              <span class="setting-desc">用 SponsorBlock 社群資料跳過 MV 的劇情、對白、業配；只送出影片 ID 雜湊的前 4 碼</span>
            </span>
            <input v-model="settings.skipSegments" type="checkbox" role="switch" class="switch">
          </label>
          <label class="setting-row">
            <span class="min-w-0">
              <span class="setting-name">清單播完後自動播放相似歌曲</span>
              <span class="setting-desc">「不循環」模式播完清單，或單獨播一首歌時，接著用 YouTube 合輯一直播相似的歌（不花 quota）</span>
            </span>
            <input v-model="settings.autoplayRadio" type="checkbox" role="switch" class="switch">
          </label>
        </div>
      </section>

      <!-- 相似歌曲（Last.fm） -->
      <section class="card">
        <h3 class="card-title">相似歌曲推薦（Last.fm）</h3>
        <p class="text-sm text-gray-400 mb-3">
          播放頁的 Similar 分頁會依正在播的歌，從清單裡挑相似的歌，也推薦清單外的新歌。需要一組免費的 Last.fm API key：登入 Last.fm 後到
          <a href="https://www.last.fm/api/account/create" target="_blank" rel="noopener noreferrer" class="text-indigo-300 hover:text-indigo-200 underline underline-offset-2">建立 API 帳號</a>，
          只要填 Application name 和描述，複製頁面上的「API key」貼到下面（不需要 Shared secret）。
        </p>
        <form class="flex flex-wrap gap-2" @submit.prevent="saveLastfmKey">
          <input
            v-model="lastfmKeyInput"
            type="text"
            autocomplete="off"
            spellcheck="false"
            class="flex-1 min-w-[220px] h-10 rounded-xl bg-white/5 border border-white/10 px-3 text-sm text-white font-mono placeholder:text-gray-500 placeholder:font-sans outline-none focus:border-indigo-400/60"
            placeholder="貼上 32 碼的 API key"
            aria-label="Last.fm API key"
          >
          <button type="submit" class="btn-primary" :disabled="checkingKey || !lastfmKeyInput.trim() || lastfmKeyInput.trim() === settings.lastfmApiKey">
            {{ checkingKey ? '檢查中…' : '儲存' }}
          </button>
          <button v-if="settings.lastfmApiKey" type="button" class="btn-secondary" @click="clearLastfmKey">移除</button>
        </form>
        <p v-if="settings.lastfmApiKey" class="text-xs text-emerald-300/90 mt-2 flex items-center gap-1.5">
          <uiIcon name="checkCircle" :size="14" /> 已設定，只存在這個瀏覽器（備份檔裡也會有）
        </p>
      </section>

      <!-- 主題特效 -->
      <section class="card">
        <h3 class="card-title">主題特效</h3>
        <div class="flex flex-col divide-y divide-white/5">
          <label class="setting-row">
            <span class="min-w-0">
              <span class="setting-name">背景動畫</span>
              <span class="setting-desc">每個主題的背景光霧、光束、夕陽、極光、網格慢慢流動；關掉後背景停在原地</span>
            </span>
            <input v-model="settings.fxBackground" type="checkbox" role="switch" class="switch">
          </label>
          <label class="setting-row">
            <span class="min-w-0">
              <span class="setting-name">粒子特效</span>
              <span class="setting-desc">櫻花瓣、螢火蟲、火光與飛鳥、星空流星、數位雨…會跟著滑鼠躲開或靠近，點一下會噴出光點。最耗效能的一項</span>
            </span>
            <input v-model="settings.fxParticles" type="checkbox" role="switch" class="switch">
          </label>
          <label class="setting-row">
            <span class="min-w-0">
              <span class="setting-name">介面動效</span>
              <span class="setting-desc">播放鍵光環、正在播放的歌發光與流光、標題漸層流動、按鈕光澤</span>
            </span>
            <input v-model="settings.fxInterface" type="checkbox" role="switch" class="switch">
          </label>
          <div class="setting-row" :class="{ 'opacity-40 pointer-events-none': !settings.fxParticles }">
            <span class="min-w-0">
              <span class="setting-name">粒子強度</span>
              <span class="setting-desc">省電：粒子少、每秒 30 張；華麗：粒子多、畫面更細緻</span>
            </span>
            <div class="seg shrink-0" role="radiogroup" aria-label="粒子強度">
              <button
                v-for="option in fxQualityOptions"
                :key="option.value"
                type="button"
                role="radio"
                :aria-checked="settings.fxQuality === option.value"
                :class="['seg-option', { 'is-active': settings.fxQuality === option.value }]"
                @click="settings.fxQuality = option.value"
              >
                {{ option.label }}
              </button>
            </div>
          </div>
          <p v-if="reducedMotion" class="pt-3 text-xs text-amber-300/90">系統已開啟「減少動態效果」，所以這些動畫目前不會播放。</p>
        </div>
      </section>

      <!-- 自訂背景 -->
      <section class="card">
        <h3 class="card-title">自訂背景</h3>
        <div class="flex flex-col sm:flex-row gap-4">
          <div class="bg-preview">
            <img v-if="backgroundImage" :src="backgroundImage" alt="目前的背景圖" class="w-full h-full object-cover" :style="{ opacity: settings.backgroundOpacity }">
            <span v-else class="text-xs text-gray-500">沒有背景圖</span>
          </div>
          <div class="flex-1 flex flex-col gap-3 min-w-0">
            <div class="flex flex-wrap gap-2">
              <button class="btn-primary" @click="bgInput.click()">
                <uiIcon name="image" :size="16" /> {{ backgroundImage ? '更換圖片' : '選擇圖片' }}
              </button>
              <button v-if="backgroundImage" class="btn-secondary" @click="removeBackground">移除背景</button>
              <input ref="bgInput" type="file" accept="image/*" class="hidden" @change="onPickBackground">
            </div>
            <div class="flex items-center gap-3" :class="{ 'opacity-40 pointer-events-none': !backgroundImage }">
              <span class="text-xs text-gray-400 shrink-0">透明度</span>
              <input
                v-model.number="settings.backgroundOpacity"
                type="range"
                min="0.05"
                max="1"
                step="0.01"
                class="flex-1"
                aria-label="Background opacity"
              >
              <span class="w-10 text-right text-xs font-semibold text-gray-300 tabular-nums">{{ Math.round(settings.backgroundOpacity * 100) }}%</span>
            </div>
            <p class="text-xs text-gray-500">圖片只存在這台裝置的瀏覽器裡，會先縮小以節省空間。</p>
          </div>
        </div>
      </section>

      <!-- 清理失效影片 -->
      <section class="card">
        <h3 class="card-title">清理失效影片</h3>
        <p class="text-sm text-gray-400 mb-3">
          目前清單：<span class="text-gray-200 font-semibold">{{ youtubeStore.currentListName || '（尚未載入）' }}</span>
        </p>

        <div class="sub-card">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p class="text-sm font-semibold text-gray-100">已刪除或私人影片：<span class="tabular-nums">{{ skippedCount }}</span> 首</p>
              <p class="text-xs text-gray-500 mt-0.5">這些項目已經播不了，載入清單時會自動略過。</p>
            </div>
            <button class="btn-secondary" :disabled="skippedCount === 0 || removingSkipped" @click="removeSkipped">
              {{ removingSkipped ? '移除中…' : '從 YouTube 清單移除' }}
            </button>
          </div>
          <p v-if="isMix" class="text-xs text-gray-500 mt-2">混合清單請個別載入原本的清單來清理。</p>
        </div>

        <div class="mt-4">
          <p class="text-sm font-semibold text-gray-100 mb-2">播放時載入失敗的歌：<span class="tabular-nums">{{ failedVideos.length }}</span> 首</p>
          <p v-if="failedVideos.length === 0" class="text-xs text-gray-500">目前沒有。播放失敗的歌會自動記在這裡。</p>
          <ul class="flex flex-col gap-1.5">
            <li v-for="video in failedVideos" :key="video.videoId" class="failed-row">
              <div class="min-w-0 flex-1">
                <p class="text-[13px] font-semibold text-gray-100 truncate select-text" :title="video.title">{{ video.title }}</p>
                <p class="text-[11px] text-amber-300/90">{{ failureReason(video.code) }}</p>
              </div>
              <button class="row-btn" title="搜尋其他版本" @click="searchAlternative(video)">找替代</button>
              <button v-if="video.itemId" class="row-btn is-danger" title="從 YouTube 清單移除" @click="removeFailed(video)">移除</button>
              <button class="row-btn" title="不再顯示" aria-label="Dismiss" @click="dismissFailure(video.videoId)"><uiIcon name="x" :size="14" /></button>
            </li>
          </ul>
        </div>
      </section>

      <!-- 備份與還原 -->
      <section class="card">
        <h3 class="card-title">備份與還原</h3>
        <p class="text-sm text-gray-400 mb-3">
          把播放記錄、設定、Quick History、上次播放位置、歌詞選擇、已選 OP/ED、不想聽的歌、各清單的本機資料與背景圖存成一個檔案，換電腦或清掉瀏覽器資料後可以還原。不含 Google 登入。
        </p>
        <div class="flex flex-wrap gap-2">
          <button class="btn-primary" :disabled="exporting" @click="doExport">
            <uiIcon name="save" :size="16" /> {{ exporting ? '準備中…' : '下載備份檔' }}
          </button>
          <button class="btn-secondary" @click="restoreInput.click()">
            <uiIcon name="upload" :size="16" /> 從備份還原
          </button>
          <input ref="restoreInput" type="file" accept="application/json,.json" class="hidden" @change="onPickBackup">
        </div>
      </section>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage, ElMessageBox } from 'element-plus'
import 'element-plus/es/components/message/style/css'
import 'element-plus/es/components/message-box/style/css'
import uiIcon from '../components/uiIcon.vue'
import { useSettingsStore, useYoutubeDataStore, useUserStore } from '../stores'
import { isMixId } from '../stores/modules/youtubeData'
import { backgroundImage, setBackgroundFromFile, removeBackground } from '../utils/appBackground'
import { failedVideos, failureReason, dismissFailure } from '../utils/failedVideos'
import { exportBackup, readBackupFile, applyBackup } from '../utils/backup'
import { requestYoutubeToken } from '../utils/youtubeAuth'
import { checkLastfmKey } from '../utils/similarSongs'

const settings = useSettingsStore()
const youtubeStore = useYoutubeDataStore()
const userStore = useUserStore()
const router = useRouter()

const bgInput = ref(null)
const restoreInput = ref(null)

// ---- 主題特效 ----
const fxQualityOptions = [
  { value: 'low', label: '省電' },
  { value: 'normal', label: '標準' },
  { value: 'high', label: '華麗' }
]
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

// ---- Last.fm ----
const lastfmKeyInput = ref(settings.lastfmApiKey)
const checkingKey = ref(false)
const saveLastfmKey = async () => {
  const key = lastfmKeyInput.value.trim()
  if (!key) return
  checkingKey.value = true
  try {
    if (!(await checkLastfmKey(key))) {
      ElMessage.error('這組 API key 無效，請確認複製的是「API key」')
      return
    }
    settings.lastfmApiKey = key
    lastfmKeyInput.value = key
    ElMessage.success('已儲存 Last.fm API key')
  } catch (error) {
    console.error('check lastfm key failed', error)
    ElMessage.error('連不上 Last.fm，稍後再試')
  } finally {
    checkingKey.value = false
  }
}
const clearLastfmKey = () => {
  settings.lastfmApiKey = ''
  lastfmKeyInput.value = ''
}

// ---- 背景 ----
const onPickBackground = async (event) => {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  try {
    await setBackgroundFromFile(file)
    ElMessage.success('已設定背景')
  } catch (error) {
    ElMessage.error(error.message || '設定背景失敗')
  }
}

// ---- 失效影片 ----
const isMix = computed(() => isMixId(youtubeStore.currentPlaylistId))
const skippedCount = ref(0)
const refreshSkipped = () => {
  skippedCount.value = youtubeStore.getSkippedIds().length
}
// 清單可能還在從本機快取載入，載入完或換清單時再算一次
watch(() => [youtubeStore.lastSync.version, youtubeStore.currentPlaylistId, youtubeStore.isFetching], refreshSkipped, { immediate: true })

const ensureOauthToken = async () => {
  if (userStore.oauthToken) return true
  try {
    const token = await requestYoutubeToken()
    userStore.setOauthToken(token)
    await userStore.getUserInfo(token)
    return true
  } catch (error) {
    console.log('google oauth login failed', error)
    return false
  }
}

const removingSkipped = ref(false)
const removeSkipped = async () => {
  const ids = youtubeStore.getSkippedIds()
  try {
    await ElMessageBox.confirm(`從 YouTube 清單「${youtubeStore.currentListName}」移除 ${ids.length} 個已刪除或私人的項目？`, '清理失效影片', {
      confirmButtonText: '移除',
      cancelButtonText: '取消',
      type: 'warning'
    })
  } catch {
    return
  }
  if (!(await ensureOauthToken())) {
    ElMessage.warning('需要登入 Google 帳號才能修改清單')
    return
  }
  removingSkipped.value = true
  try {
    const removed = await youtubeStore.removeSkippedItems(ids)
    ElMessage[removed === ids.length ? 'success' : 'warning'](`已移除 ${removed} / ${ids.length} 個項目`)
  } finally {
    removingSkipped.value = false
    refreshSkipped()
  }
}

const removeFailed = async (video) => {
  if (!(await ensureOauthToken())) {
    ElMessage.warning('需要登入 Google 帳號才能修改清單')
    return
  }
  const result = await youtubeStore.deleteItem(video.itemId)
  if (result === true) {
    dismissFailure(video.videoId)
    ElMessage.success('已從清單移除')
  } else if (result === 'unauthorized') {
    ElMessage.error('授權已過期，請再按一次重新授權')
  } else {
    ElMessage.error('移除失敗，可能已經不在清單裡')
  }
}

const searchAlternative = (video) => {
  router.push({ path: '/player', query: { q: video.title } })
}

// ---- 備份 ----
const exporting = ref(false)
const doExport = async () => {
  exporting.value = true
  try {
    const summary = await exportBackup()
    ElMessage.success(`已下載備份（${summary.playlists} 個清單）`)
  } catch (error) {
    ElMessage.error(error.message || '備份失敗')
  } finally {
    exporting.value = false
  }
}

const onPickBackup = async (event) => {
  const file = event.target.files?.[0]
  event.target.value = ''
  if (!file) return
  let info
  try {
    info = await readBackupFile(file)
  } catch (error) {
    ElMessage.error(error.message)
    return
  }
  const when = info.exportedAt ? new Date(info.exportedAt).toLocaleString('zh-TW') : '未知時間'
  try {
    await ElMessageBox.confirm(
      `備份時間：${when}，包含 ${info.playlists} 個清單${info.hasHistory ? '與播放記錄' : ''}${info.hasBackground ? '、背景圖' : ''}。目前這台裝置上的同類資料會被取代，完成後網頁會重新整理。`,
      '從備份還原？',
      { confirmButtonText: '還原', cancelButtonText: '取消', type: 'warning' }
    )
  } catch {
    return
  }
  await applyBackup(info.backup)
}
</script>

<style scoped>
.card {
  @apply p-5 rounded-2xl bg-white/[0.04] border border-white/[0.08];
}

.card-title {
  @apply text-base font-bold text-white mb-3;
}

.sub-card {
  @apply p-3 rounded-xl bg-black/20 border border-white/5;
}

.setting-row {
  @apply flex items-center justify-between gap-4 py-3 cursor-pointer;
}

.setting-name {
  @apply block text-sm font-semibold text-gray-100;
}

.setting-desc {
  @apply block text-xs text-gray-400 mt-0.5;
}

/* 三段選擇（粒子強度） */
.seg {
  @apply inline-flex p-1 rounded-xl bg-black/30 border border-white/5;
}

.seg-option {
  @apply h-8 px-3 rounded-lg text-xs font-semibold text-gray-400 transition-colors duration-150 hover:text-white;
}

.seg-option.is-active {
  @apply bg-indigo-500 text-white;
}

/* 開關 */
.switch {
  @apply relative shrink-0 w-11 h-6 rounded-full appearance-none cursor-pointer bg-white/[0.15] transition-colors duration-150;
}

.switch::after {
  content: '';
  @apply absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white transition-transform duration-150;
}

.switch:checked {
  @apply bg-indigo-500;
}

.switch:checked::after {
  transform: translateX(1.25rem);
}

.bg-preview {
  @apply w-full sm:w-48 aspect-video rounded-xl overflow-hidden bg-[#020617] border border-white/10 flex items-center justify-center shrink-0;
}

.btn-primary,
.btn-secondary {
  @apply h-10 px-4 rounded-xl inline-flex items-center gap-2 text-sm font-semibold transition-colors duration-150;
}

.btn-primary {
  @apply bg-indigo-500 text-white hover:bg-indigo-400;
}

.btn-secondary {
  @apply bg-white/5 text-gray-200 border border-white/10 hover:bg-white/10;
}

.btn-primary:disabled,
.btn-secondary:disabled {
  @apply opacity-40 cursor-not-allowed;
}

.failed-row {
  @apply flex items-center gap-2 p-2 pl-3 rounded-xl bg-white/[0.04] border border-white/5;
}

.row-btn {
  @apply h-8 px-2.5 shrink-0 rounded-lg text-xs font-semibold text-gray-300 bg-white/5 hover:bg-white/10 transition-colors duration-150 inline-flex items-center;
}

.row-btn.is-danger:hover {
  @apply bg-red-500 text-white;
}

input[type='range'] {
  @apply h-1.5 rounded-full cursor-pointer appearance-none bg-white/10 accent-indigo-500;
}
</style>
