<template>
  <section class="lyrics-card rounded-2xl flex flex-col" aria-label="Lyrics">
    <header class="flex items-center justify-between gap-2 px-4 pt-3 pb-2 shrink-0">
      <p class="text-[11px] font-bold uppercase tracking-[0.16em] text-indigo-300 truncate">
        Lyrics
        <span v-if="lyrics" class="text-gray-500 normal-case tracking-normal font-medium">
          · {{ lyrics.trackName }}<template v-if="lyrics.artistName"> — {{ lyrics.artistName }}</template>
        </span>
      </p>
      <button class="text-xs font-semibold text-gray-400 hover:text-white shrink-0" @click="toggleSearch">
        {{ searching ? 'Close search' : (lyrics ? 'Wrong lyrics?' : 'Search lyrics') }}
      </button>
    </header>

    <!-- 手動搜尋歌詞 -->
    <div v-if="searching" class="px-4 pb-3 flex flex-col gap-2 shrink-0">
      <form class="flex gap-2" @submit.prevent="runSearch">
        <input
          v-model="searchText"
          type="search"
          class="flex-1 h-9 rounded-lg bg-white/5 border border-white/10 px-3 text-sm text-white placeholder:text-gray-500 outline-none focus:border-indigo-400/60"
          placeholder="Song and/or artist"
          aria-label="Search lyrics"
        >
        <button type="submit" class="h-9 px-3 rounded-lg bg-indigo-500 hover:bg-indigo-400 text-sm font-semibold text-white">Search</button>
      </form>
      <p v-if="searchState === 'loading'" class="text-xs text-gray-400">Searching…</p>
      <p v-else-if="searchState === 'error'" class="text-xs text-red-300">{{ searchError }}</p>
      <p v-else-if="searchState === 'done' && results.length === 0" class="text-xs text-gray-400">No lyrics found. Try only the song name.</p>
      <ul v-if="results.length" class="max-h-56 overflow-y-auto flex flex-col gap-1">
        <li v-for="result in results" :key="result.id">
          <button class="result-row" @click="pick(result)">
            <span class="min-w-0 flex-1 text-left">
              <span class="block text-sm font-semibold text-gray-100 truncate">{{ result.trackName }}</span>
              <span class="block text-xs text-gray-400 truncate">{{ result.artistName }} · {{ formatLength(result.duration) }}</span>
            </span>
            <span :class="['badge', result.isSynced ? 'is-synced' : '']">{{ result.instrumental ? 'Instrumental' : result.isSynced ? 'Synced' : 'Text' }}</span>
          </button>
        </li>
      </ul>
    </div>

    <div class="relative flex-1 min-h-0">
      <p v-if="state === 'loading'" class="px-4 py-8 text-sm text-gray-400 text-center">Looking for lyrics…</p>
      <div v-else-if="state === 'none'" class="px-4 py-8 text-center">
        <p class="text-sm text-gray-300">No lyrics found for this song.</p>
        <button class="mt-2 text-xs font-semibold text-indigo-300 hover:text-indigo-200" @click="openSearch">Search manually</button>
      </div>
      <p v-else-if="state === 'error'" class="px-4 py-8 text-sm text-red-300 text-center">{{ errorText }}</p>

      <!-- 同步歌詞：目前那行亮起並置中，點一行跳到那個時間 -->
      <ol
        v-else-if="syncedLines.length"
        ref="scrollRef"
        class="lyrics-scroll"
        @wheel.passive="markManualScroll"
        @touchmove.passive="markManualScroll"
      >
        <li v-for="(line, index) in syncedLines" :key="index">
          <button
            :ref="(el) => setActiveEl(el, index)"
            :class="['lyric-line', { 'is-active': index === activeIndex, 'is-past': index < activeIndex }]"
            :aria-current="index === activeIndex ? 'true' : undefined"
            @click="$emit('seek', line.time)"
          >
            {{ line.text || '♪' }}
          </button>
        </li>
      </ol>

      <div v-else-if="lyrics" class="lyrics-scroll whitespace-pre-line text-[15px] leading-8 text-gray-200 select-text px-4">{{ lyrics.plainLyrics }}</div>
    </div>
  </section>
</template>

<script setup>
import { ref, computed, watch, nextTick } from 'vue'
import { lyricsFor, parseLrc, searchLyrics, chooseLyrics, guessFromTitle } from '../utils/lyrics'

const props = defineProps({
  videoId: { type: String, default: '' },
  title: { type: String, default: '' },
  // 秒
  position: { type: Number, default: 0 },
  duration: { type: Number, default: 0 }
})

defineEmits(['seek'])

const state = ref('idle') // idle | loading | ready | none | error
const lyrics = ref(null)
const errorText = ref('')
const scrollRef = ref(null)
let activeEl = null
const setActiveEl = (el, index) => {
  if (index === activeIndex.value) activeEl = el
}

const syncedLines = computed(() => (lyrics.value?.isSynced ? parseLrc(lyrics.value.syncedLyrics) : []))

// 目前唱到的那一行（稍微提早 0.3 秒亮起）
const activeIndex = computed(() => {
  const lines = syncedLines.value
  const time = props.position + 0.3
  let low = 0
  let high = lines.length - 1
  let found = -1
  while (low <= high) {
    const mid = (low + high) >> 1
    if (lines[mid].time <= time) {
      found = mid
      low = mid + 1
    } else {
      high = mid - 1
    }
  }
  return found
})

// 手動捲動後 4 秒內不自動捲
let manualUntil = 0
const markManualScroll = () => {
  manualUntil = Date.now() + 4000
}

watch(activeIndex, async () => {
  if (Date.now() < manualUntil) return
  await nextTick()
  const box = scrollRef.value
  if (!box || !activeEl) return
  const top = activeEl.offsetTop - box.clientHeight / 2 + activeEl.offsetHeight / 2
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  box.scrollTo({ top, behavior: reduceMotion ? 'auto' : 'smooth' })
})

// 換歌時查歌詞；先等一下影片長度（最多 3 秒），配對比較準
let loadToken = 0
const load = async () => {
  const token = ++loadToken
  lyrics.value = null
  searching.value = false
  results.value = []
  if (!props.videoId) {
    state.value = 'idle'
    return
  }
  state.value = 'loading'
  for (let i = 0; i < 6 && !props.duration; i++) await new Promise((resolve) => setTimeout(resolve, 500))
  try {
    const found = await lyricsFor(props.videoId, props.title, props.duration)
    if (token !== loadToken) return
    lyrics.value = found
    state.value = found ? 'ready' : 'none'
    if (scrollRef.value) scrollRef.value.scrollTop = 0
  } catch (error) {
    if (token !== loadToken) return
    state.value = 'error'
    errorText.value = error.message || 'Could not load lyrics'
  }
}

// ---- 手動搜尋 ----
const searching = ref(false)
const searchText = ref('')
const searchState = ref('idle')
const searchError = ref('')
const results = ref([])

const openSearch = () => {
  searching.value = true
  if (!searchText.value) searchText.value = guessFromTitle(props.title).query || props.title
  runSearch()
}

const toggleSearch = () => {
  if (searching.value) {
    searching.value = false
  } else {
    openSearch()
  }
}

const runSearch = async () => {
  const query = searchText.value.trim()
  if (!query) return
  searchState.value = 'loading'
  try {
    results.value = await searchLyrics(query)
    searchState.value = 'done'
  } catch (error) {
    searchState.value = 'error'
    searchError.value = error.message || 'Search failed'
  }
}

const pick = (result) => {
  if (result.instrumental || !result.hasText) return
  chooseLyrics(props.videoId, result)
  lyrics.value = result
  state.value = 'ready'
  searching.value = false
}

// 放在最後：load 會用到上面的 searching、results
watch(() => props.videoId, load, { immediate: true })

const formatLength = (seconds) => {
  if (!seconds) return '–'
  return `${Math.floor(seconds / 60)}:${String(Math.round(seconds % 60)).padStart(2, '0')}`
}
</script>

<style scoped>
.lyrics-card {
  background: rgba(30, 41, 59, 0.55);
  border: 1px solid rgba(255, 255, 255, 0.08);
  min-height: 12rem;
  max-height: 26rem;
}

.lyrics-scroll {
  @apply h-full max-h-[20rem] overflow-y-auto py-3;
  scroll-padding-block: 40%;
}

.lyric-line {
  @apply block w-full text-left px-4 py-1.5 rounded-lg text-[15px] leading-relaxed text-gray-400 transition-colors duration-150;
}

.lyric-line:hover {
  @apply text-gray-100 bg-white/5;
}

.lyric-line.is-past {
  @apply text-gray-500;
}

.lyric-line.is-active {
  @apply text-white font-bold text-base;
}

.result-row {
  @apply w-full flex items-center gap-3 px-3 py-2 rounded-lg bg-white/[0.04] hover:bg-white/10 transition-colors duration-150;
}

.badge {
  @apply shrink-0 px-2 py-0.5 rounded text-[10px] font-bold bg-white/10 text-gray-300;
}

.badge.is-synced {
  @apply bg-indigo-500/25 text-indigo-100;
}
</style>
