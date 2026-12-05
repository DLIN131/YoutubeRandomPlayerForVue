<template>
  <div class="flex flex-col h-full min-h-0 overflow-hidden">
    <div class="flex items-center justify-between mb-3 px-1 shrink-0">
      <h3 class="text-sm font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2">
        Similar
        <span class="px-1.5 py-px rounded bg-white/10 text-[10px] font-semibold normal-case tracking-normal text-gray-400">Last.fm</span>
      </h3>
      <button
        class="text-xs flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-indigo-500/10 text-indigo-300 hover:bg-indigo-500 hover:text-white transition-colors border border-indigo-500/20 disabled:opacity-40"
        :disabled="loading || !settings.lastfmApiKey || !title"
        @click="load(true)"
      >
        <el-icon :class="{ 'is-loading': loading }"><Refresh /></el-icon>
        <span>{{ loading ? 'Finding…' : 'Refresh' }}</span>
      </button>
    </div>

    <!-- 還沒設定 API key -->
    <div v-if="!settings.lastfmApiKey" class="flex-1 flex flex-col items-center justify-center text-center gap-3 px-6 py-16">
      <uiIcon name="sparkles" :size="32" class="text-gray-600" />
      <p class="text-sm font-semibold text-gray-200">設定 Last.fm API key 後就能找相似歌曲</p>
      <p class="text-xs text-gray-500 leading-relaxed">依正在播的歌，從你的清單裡挑出相似的歌，也推薦清單外的新歌。</p>
      <router-link to="/settings" class="h-9 px-4 rounded-xl bg-indigo-500 hover:bg-indigo-400 text-white text-sm font-semibold inline-flex items-center">前往設定</router-link>
    </div>

    <div v-else-if="!title" class="flex-1 flex items-center justify-center text-sm text-gray-500 py-16">先播一首歌</div>

    <div v-else-if="loading && !result" class="flex-1 flex flex-col items-center justify-center gap-3 py-16 text-gray-400">
      <el-icon class="is-loading text-3xl text-indigo-400"><Loading /></el-icon>
      <p class="text-sm">尋找相似歌曲…</p>
    </div>

    <div v-else-if="errorMessage" class="flex-1 flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
      <p class="text-sm text-amber-300">{{ errorMessage }}</p>
      <router-link v-if="keyInvalid" to="/settings" class="text-xs font-semibold text-indigo-300 hover:text-indigo-200">檢查設定</router-link>
    </div>

    <div v-else-if="result" class="flex-1 min-h-0 overflow-y-auto -mx-2 px-2 pb-4 similar-scroll">
      <p class="text-[11px] text-gray-500 px-1 mb-3 truncate">
        <template v-if="result.seed">根據 <span class="text-gray-300">{{ result.seed.artist }} — {{ result.seed.track }}</span></template>
        <template v-else-if="result.seedArtist">找不到這首歌，改用歌手 <span class="text-gray-300">{{ result.seedArtist }}</span></template>
        <template v-else>Last.fm 上找不到這首歌</template>
      </p>

      <!-- 清單裡 -->
      <section class="mb-5">
        <h4 class="section-title">你的清單裡 <span class="text-gray-500 tabular-nums">· {{ inPlaylist.length }}</span></h4>
        <p v-if="inPlaylist.length === 0" class="text-xs text-gray-500 px-1">目前清單裡沒有找到相似的歌。</p>
        <ul class="flex flex-col gap-1.5">
          <li v-for="entry in inPlaylist" :key="entry.song.id" class="similar-row group">
            <button class="flex items-center gap-2.5 min-w-0 flex-1 text-left" :title="`Play ${entry.song.snippet.title}`" @click="$emit('playSong', entry.song)">
              <img :src="entry.song.snippet.thumbnails.medium.url" alt="" loading="lazy" class="w-[72px] h-[40px] rounded-md object-cover bg-white/5 shrink-0">
              <span class="min-w-0">
                <span class="block text-xs font-semibold text-gray-100 line-clamp-2 leading-snug">{{ entry.song.snippet.title }}</span>
                <span class="block text-[10px] text-indigo-300/80 mt-0.5 truncate">{{ entry.reason }}</span>
              </span>
            </button>
            <button class="row-action" title="Play next" :aria-label="`Play ${entry.song.snippet.title} next`" @click="$emit('playNext', entry.song)">
              <uiIcon name="playNext" :size="14" />
            </button>
          </li>
        </ul>
      </section>

      <!-- 清單外 -->
      <section>
        <h4 class="section-title">清單外的推薦 <span class="text-gray-500 tabular-nums">· {{ outside.length }}</span></h4>
        <p class="text-[10px] text-gray-500 px-1 mb-2">第一次播放某首時會用 YouTube 搜尋找影片（約 100 quota），找過的會記住。</p>
        <p v-if="outside.length === 0" class="text-xs text-gray-500 px-1">沒有其他推薦。</p>
        <ul class="flex flex-col gap-1.5">
          <li v-for="track in outside" :key="`${track.artist}|${track.name}`" class="similar-row group">
            <button class="flex items-center gap-2.5 min-w-0 flex-1 text-left" :disabled="!!busy" :title="`Play ${track.artist} — ${track.name}`" @click="playTrack(track, false)">
              <span class="w-9 h-9 rounded-md bg-white/5 shrink-0 flex items-center justify-center text-gray-500">
                <el-icon v-if="busy === keyOf(track)" class="is-loading text-indigo-300"><Loading /></el-icon>
                <svg v-else width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l12-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="18" cy="16" r="3" /></svg>
              </span>
              <span class="min-w-0">
                <span class="block text-xs font-semibold text-gray-100 truncate">{{ track.name }}</span>
                <span class="block text-[10px] text-gray-400 truncate">
                  {{ track.artist }}<template v-if="track.match"> · {{ Math.round(track.match * 100) }}%</template>
                </span>
              </span>
            </button>
            <button class="row-action" :disabled="!!busy" title="Play next" :aria-label="`Play ${track.name} next`" @click="playTrack(track, true)">
              <uiIcon name="playNext" :size="14" />
            </button>
            <a
              v-if="track.url"
              :href="track.url"
              target="_blank"
              rel="noopener noreferrer"
              class="row-action"
              title="Open on Last.fm"
              :aria-label="`Open ${track.name} on Last.fm`"
            >
              <el-icon size="14"><Link /></el-icon>
            </a>
          </li>
        </ul>
      </section>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch } from 'vue'
import { ElMessage } from 'element-plus'
import 'element-plus/es/components/message/style/css'
import { Refresh, Loading, Link } from '@element-plus/icons-vue'
import uiIcon from './uiIcon.vue'
import { useSettingsStore } from '../stores'
import { findSimilar, matchInPlaylist, outsidePlaylist, videoFor, isKeyError } from '../utils/similarSongs'
import { toPlayableItem } from '../utils/playerBus'

const props = defineProps({
  title: { type: String, default: '' },
  videoId: { type: String, default: '' },
  // 目前清單（播放頁的 snippetData）
  songs: { type: Array, default: () => [] },
  // 分頁是不是打開的；沒打開時不查，換歌後打開才查
  active: { type: Boolean, default: false }
})

const emit = defineEmits(['playSong', 'playVideo', 'playNext'])

const settings = useSettingsStore()

const loading = ref(false)
const result = ref(null)
const errorMessage = ref('')
const keyInvalid = ref(false)
const busy = ref('')
let loadedFor = ''
let requestId = 0

const inPlaylist = computed(() => (result.value ? matchInPlaylist(props.songs, result.value, props.videoId) : []))
const outside = computed(() => (result.value ? outsidePlaylist(result.value, props.songs) : []))

const load = async (force = false) => {
  const key = settings.lastfmApiKey.trim()
  if (!key || !props.title) return
  const target = `${props.videoId}|${props.title}`
  if (!force && target === loadedFor) return
  loadedFor = target
  const current = ++requestId
  loading.value = true
  errorMessage.value = ''
  keyInvalid.value = false
  try {
    const found = await findSimilar(props.title, key)
    if (current !== requestId) return
    result.value = found
  } catch (error) {
    if (current !== requestId) return
    console.error('find similar songs failed', error)
    result.value = null
    loadedFor = ''
    keyInvalid.value = isKeyError(error)
    errorMessage.value = keyInvalid.value ? 'Last.fm API key 無效，請到設定檢查' : '連不上 Last.fm，稍後再試'
  } finally {
    if (current === requestId) loading.value = false
  }
}

watch(() => [props.active, props.videoId, props.title, settings.lastfmApiKey], () => {
  if (props.active) load()
}, { immediate: true })

const keyOf = (track) => `${track.artist}|${track.name}`

const playTrack = async (track, asNext) => {
  busy.value = keyOf(track)
  try {
    const video = await videoFor(track)
    if (!video) {
      ElMessage.warning('YouTube 上找不到這首歌')
      return
    }
    const item = toPlayableItem(video)
    emit(asNext ? 'playNext' : 'playVideo', item)
  } catch (error) {
    console.error('search youtube failed', error)
    ElMessage.error(error.response?.status === 403 ? 'YouTube 搜尋額度用完了，明天再試' : 'YouTube 搜尋失敗')
  } finally {
    busy.value = ''
  }
}
</script>

<style scoped>
.section-title {
  @apply text-[11px] font-bold uppercase tracking-[0.16em] text-indigo-300 px-1 mb-2;
}

.similar-row {
  @apply flex items-center gap-1.5 p-1.5 rounded-xl bg-white/[0.04] border border-white/5 transition-colors duration-150;
}

.similar-row:hover {
  @apply bg-white/[0.08];
}

.row-action {
  @apply w-8 h-8 shrink-0 rounded-lg flex items-center justify-center text-gray-400 transition-colors duration-150;
}

.row-action:hover:not(:disabled) {
  @apply bg-indigo-500 text-white;
}

.row-action:disabled {
  @apply opacity-40;
}

.similar-scroll {
  scrollbar-gutter: stable;
}

@media (hover: hover) {
  .similar-row .row-action {
    opacity: 0;
  }

  .similar-row:hover .row-action,
  .similar-row:focus-within .row-action {
    opacity: 1;
  }
}
</style>
