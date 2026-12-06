<template>
  <div class="flex flex-col h-full overflow-hidden">
    <!-- Search box -->
    <div class="relative mb-3 px-2 shrink-0">
      <input
        v-model="keyword"
        type="text"
        placeholder="Search YouTube..."
        class="w-full h-10 bg-white/5 border border-white/10 rounded-xl px-4 pr-20 text-sm focus:border-indigo-500/50 focus:bg-white/10 outline-none transition-all"
        @keydown.stop
        @keyup.enter="search"
      >
      <button
        v-if="keyword"
        @click="clearSearch"
        class="absolute right-12 top-1 bottom-1 w-8 flex items-center justify-center text-gray-500 hover:text-white transition-all"
        title="Clear search"
      >
        <el-icon><Close /></el-icon>
      </button>
      <button
        @click="search"
        class="absolute right-3 top-1 bottom-1 w-9 flex items-center justify-center rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white transition-all"
        title="Search"
      >
        <el-icon :class="{ 'is-loading': loading }"><Loading v-if="loading" /><Search v-else /></el-icon>
      </button>
    </div>

    <p class="px-2 mb-2 text-[11px] font-bold text-gray-500 uppercase tracking-widest truncate shrink-0">
      {{ searchedQuery ? `Results: ${searchedQuery}` : 'Trending music in Japan' }}
      <span v-if="searchedQuery && fromCache" class="normal-case tracking-normal font-semibold text-emerald-400/80" title="24 小時內搜尋過同一個關鍵字，直接用上次的結果，不花 YouTube API 額度"> · 已快取</span>
    </p>

    <!-- Results -->
    <virtualList
      class="flex-1"
      container-class="virtual-list flex-1 -mx-2 px-2"
      :max-height="maxHeight"
      :items="results"
      :item-height="96"
      :item-key="(item) => item.id"
    >
      <template #empty>
        <div class="py-20 flex flex-col items-center justify-center text-gray-500 gap-4">
          <el-icon v-if="loading" class="is-loading text-4xl text-indigo-400"><Loading /></el-icon>
          <el-icon v-else class="text-5xl opacity-10"><Search /></el-icon>
          <p class="text-sm font-medium opacity-50">
            {{ loading ? 'Loading...' : errorMessage || 'No videos found' }}
          </p>
        </div>
      </template>

      <template #default="{ item }">
        <div class="pb-2">
          <div
            @click="$emit('loadVideo', item, -1)"
            :class="[
              'group relative flex gap-3 p-2 rounded-xl border transition-all duration-300 cursor-pointer h-[88px]',
              item.id === playingVideoId
                ? 'bg-indigo-500/10 border-indigo-500/30'
                : 'bg-white/5 border-white/5 hover:bg-white/10 hover:border-white/10'
            ]"
          >
            <div class="relative w-24 h-16 flex-shrink-0 self-center">
              <img
                :src="item.snippet.thumbnails.medium.url"
                :alt="`Video thumbnail: ${item.snippet.title}`"
                loading="lazy"
                decoding="async"
                class="w-full h-full object-cover rounded-lg shadow-lg"
              >
              <div class="absolute inset-0 bg-indigo-600/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center rounded-lg">
                <el-icon class="text-white text-xl"><VideoPlay /></el-icon>
              </div>
            </div>

            <div class="flex flex-col justify-center min-w-0 flex-1">
              <p :class="['text-xs font-bold leading-tight line-clamp-2', item.id === playingVideoId ? 'text-indigo-300' : 'text-gray-200']">
                {{ item.snippet.title }}
              </p>
              <p class="text-[10px] text-gray-500 mt-1 truncate">
                <span v-if="playlistVideoIds.has(item.id)" class="mr-1 px-1 py-px rounded bg-emerald-500/20 text-emerald-300 font-bold">✓ 已在目前的清單</span>{{ item.channelTitle }}
              </p>
            </div>

            <div class="flex flex-col gap-1.5 self-center shrink-0">
              <button
                v-if="pickable"
                @click.stop="$emit('pick', item)"
                :class="[
                  'w-8 h-8 flex items-center justify-center rounded-lg transition-all',
                  pickedIds.has(item.id) ? 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500 hover:text-white' : 'bg-white/5 text-gray-400 hover:bg-indigo-500 hover:text-white'
                ]"
                :title="pickedIds.has(item.id) ? '取消選取' : '選取（之後一次加入清單）'"
                :aria-label="pickedIds.has(item.id) ? `Unpick ${item.snippet.title}` : `Pick ${item.snippet.title}`"
                :aria-pressed="pickedIds.has(item.id)"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <template v-if="pickedIds.has(item.id)"><circle cx="12" cy="12" r="10" /><path d="m9 12 2 2 4-4" /></template>
                  <template v-else><circle cx="12" cy="12" r="10" /><path d="M8 12h8" /><path d="M12 8v8" /></template>
                </svg>
              </button>
              <button
                v-if="showPlayNext"
                @click.stop="$emit('playNext', item)"
                class="search-action"
                title="Play next"
                :aria-label="`Play ${item.snippet.title} next`"
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 12H3" /><path d="M16 6H3" /><path d="M16 18H3" /><path d="M18 9v6" /><path d="M21 12h-6" /></svg>
              </button>
              <button
                @click.stop="addDialog.open(item)"
                class="search-action"
                :title="`Add ${item.snippet.title} to playlist`"
                :aria-label="`Add ${item.snippet.title} to playlist`"
              >
                <el-icon><Plus /></el-icon>
              </button>
            </div>
          </div>
        </div>
      </template>
    </virtualList>

    <addToPlaylistDialog ref="addDialog" />
  </div>
</template>

<script setup>
// YouTube 搜尋分頁：沒有搜尋時顯示日本地區的熱門音樂
import { ref, computed, watch, onMounted } from 'vue'
import { storeToRefs } from 'pinia'
import { useYoutubeDataStore } from '../stores'
import virtualList from './virtualList.vue'
import addToPlaylistDialog from './addToPlaylistDialog.vue'
import { Search, Close, Loading, VideoPlay, Plus } from '@element-plus/icons-vue'

const props = defineProps({
  // 從其他頁面帶進來的搜尋關鍵字（例如動畫 OP/ED 頁）
  query: { type: String, default: '' },
  // 正在播放的影片 id，用來標示清單中的項目
  playingVideoId: { type: String, default: '' },
  // 結果清單的最大高度；傳空字串表示由外層容器決定高度
  maxHeight: { type: String, default: 'calc(100vh - 230px)' },
  // 顯示「下一首播放」按鈕（播放頁）
  showPlayNext: { type: Boolean, default: false },
  // 顯示「選取」按鈕（動畫 OP/ED 頁邊聽邊選歌）；pickedIds 是已選的 videoId
  pickable: { type: Boolean, default: false },
  pickedIds: { type: Object, default: () => new Set() }
})

defineEmits(['loadVideo', 'playNext', 'pick'])

const youtubeStore = useYoutubeDataStore()
const { searchResults, popularVideos } = storeToRefs(youtubeStore)

// 目前載入的清單裡有的影片，搜尋結果標上「已在目前的清單」
const playlistVideoIds = computed(() => new Set(youtubeStore.snippetData.map((song) => song.snippet.resourceId.videoId)))

const addDialog = ref(null)
const keyword = ref('')
// 目前顯示的是哪個關鍵字的結果；空字串代表顯示熱門音樂
const searchedQuery = ref('')
const loading = ref(false)
const errorMessage = ref('')
// 這次的搜尋結果是快取（沒有花 API 額度）
const fromCache = ref(false)

const results = computed(() => (searchedQuery.value ? searchResults.value : popularVideos.value))

// 連續搜尋時只有最後一次會更新畫面狀態
let runId = 0
const run = async (action) => {
  const current = ++runId
  loading.value = true
  errorMessage.value = ''
  fromCache.value = false
  const ok = await action()
  if (current !== runId) return
  if (!ok) errorMessage.value = 'YouTube 載入失敗'
  fromCache.value = ok === 'cache'
  loading.value = false
}

const search = async () => {
  const text = keyword.value.trim()
  if (!text) return clearSearch()
  searchedQuery.value = text
  searchResults.value = []
  await run(() => youtubeStore.searchVideos(text))
}

const clearSearch = async () => {
  keyword.value = ''
  searchedQuery.value = ''
  if (popularVideos.value.length === 0) {
    await run(() => youtubeStore.getPopularMusic())
  } else {
    // 取消還在進行中的搜尋
    runId++
    loading.value = false
    errorMessage.value = ''
  }
}

const applyQuery = (text) => {
  keyword.value = text
  search()
}

watch(() => props.query, (text) => {
  if (text) applyQuery(text)
})

onMounted(() => {
  props.query ? applyQuery(props.query) : clearSearch()
})

// 讓外層直接指定關鍵字搜尋（同一個關鍵字也會重新搜尋）
defineExpose({ searchFor: applyQuery })
</script>

<style scoped>
.search-action {
  @apply w-8 h-8 flex items-center justify-center rounded-lg bg-white/5 text-gray-400 transition-all;
}

.search-action:hover {
  @apply bg-indigo-500 text-white;
}

/* 有滑鼠時滑過才顯示；觸控裝置一直顯示 */
@media (hover: hover) {
  .search-action {
    opacity: 0;
  }

  .group:hover .search-action,
  .group:focus-within .search-action {
    opacity: 1;
  }
}

.virtual-list {
  scrollbar-gutter: stable;
}
</style>
