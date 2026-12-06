<template>
  <div class="h-full overflow-y-auto p-4 md:p-6 pb-24">
    <div class="max-w-4xl flex flex-col gap-6">
      <div>
        <h2 class="text-2xl font-bold text-white">For You</h2>
        <p class="text-sm text-gray-400 mt-1">每日推薦、依播放記錄自動整理的清單，以及不想聽的歌</p>
      </div>

      <!-- 每日推薦 -->
      <section class="card">
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div class="min-w-0">
            <h3 class="card-title flex items-center gap-2"><uiIcon name="sparkles" :size="18" class="text-indigo-300" /> 每日推薦</h3>
            <p class="text-xs text-gray-400 -mt-2">每天找 {{ MIX_SIZE }} 首和你常聽的歌相似、但還沒聽過的歌（不花 quota）</p>
          </div>
          <div class="flex flex-wrap gap-2">
            <button v-if="mix?.songs.length" class="btn-primary" @click="playSongs(mixItems)"><uiIcon name="play" :size="15" /> 播放</button>
            <button v-if="mix?.songs.length" class="btn-secondary" @click="playSongs(mixItems, true)"><uiIcon name="shuffle" :size="15" /> 隨機</button>
            <button class="btn-secondary" :disabled="making || !hasHistory" title="換一批" @click="makeMix(true)">
              <el-icon :class="{ 'is-loading': making }"><Refresh /></el-icon> {{ making ? '尋找中…' : '換一批' }}
            </button>
          </div>
        </div>

        <p v-if="!hasHistory" class="text-sm text-gray-500 py-6 text-center">多聽幾首歌（每首聽滿 30 秒）後，這裡就會為你推薦。</p>
        <p v-else-if="making && !mix" class="text-sm text-indigo-300 py-6 text-center tabular-nums">正在找相似的歌… {{ progress.done }} / {{ progress.total }}</p>
        <p v-else-if="mixError" class="text-sm text-amber-300 py-6 text-center">{{ mixError }}</p>
        <template v-else-if="mix">
          <p class="text-[11px] text-gray-500 mt-3 mb-2 truncate" :title="mix.basedOn.join('\n')">
            根據 {{ mix.basedOn.slice(0, 3).map((t) => `「${t}」`).join('、') }}{{ mix.basedOn.length > 3 ? ' 等' : '' }}
            <span v-if="making" class="text-indigo-300 tabular-nums"> · 換一批中… {{ progress.done }} / {{ progress.total }}</span>
          </p>
          <ul class="flex flex-col gap-1.5">
            <li v-for="item in (mixExpanded ? mixItems : mixItems.slice(0, 8))" :key="item.id">
              <songListRow :item="item" :meta="item.channel" :hidden="hiddenIds.has(item.id)" v-on="rowHandlers(item, mixItems)" />
            </li>
          </ul>
          <button v-if="mixItems.length > 8" class="mt-2 text-xs font-semibold text-indigo-300 hover:text-indigo-200" @click="mixExpanded = !mixExpanded">
            {{ mixExpanded ? '收起' : `顯示全部 ${mixItems.length} 首` }}
          </button>
        </template>
      </section>

      <!-- 智慧清單 -->
      <section class="card">
        <h3 class="card-title flex items-center gap-2"><uiIcon name="layers" :size="18" class="text-indigo-300" /> 智慧清單</h3>
        <p v-if="smartLists.length === 0" class="text-sm text-gray-500 py-4">先載入清單、多聽幾首歌後，這裡會自動整理出你的清單。</p>
        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            v-for="list in smartLists"
            :key="list.id"
            :class="['smart-card', { 'is-open': openList === list.id }]"
            :aria-expanded="openList === list.id"
            @click="openList = openList === list.id ? null : list.id"
          >
            <span class="min-w-0 text-left">
              <span class="block text-sm font-semibold text-gray-100">{{ list.title }}</span>
              <span class="block text-[11px] text-gray-500 truncate">{{ list.songs.length }} 首 · {{ list.description }}</span>
            </span>
            <span
              class="w-9 h-9 shrink-0 rounded-full bg-indigo-500 text-white flex items-center justify-center hover:bg-indigo-400"
              role="button"
              :aria-label="`Play ${list.title}`"
              title="播放"
              @click.stop="playSongs(list.songs.map((song) => song.item))"
            >
              <uiIcon name="play" :size="15" />
            </span>
          </button>
        </div>

        <div v-if="openSmartList" class="mt-4">
          <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
            <p class="text-sm font-semibold text-gray-200">{{ openSmartList.title }} <span class="text-gray-500 font-normal">· {{ openSmartList.songs.length }} 首</span></p>
            <div class="flex gap-2">
              <button class="btn-secondary !h-8 !px-3 !text-xs" @click="playSongs(openSmartList.songs.map((song) => song.item))"><uiIcon name="play" :size="14" /> 播放全部</button>
              <button class="btn-secondary !h-8 !px-3 !text-xs" @click="playSongs(openSmartList.songs.map((song) => song.item), true)"><uiIcon name="shuffle" :size="14" /> 隨機播放</button>
            </div>
          </div>
          <ul class="flex flex-col gap-1.5">
            <li v-for="song in openSmartList.songs" :key="song.item.id">
              <songListRow :item="song.item" :meta="song.meta" :hidden="hiddenIds.has(song.item.snippet.resourceId.videoId)" v-on="rowHandlers(song.item, openSmartList.songs.map((s) => s.item))" />
            </li>
          </ul>
        </div>
      </section>

      <!-- 不想聽的歌 -->
      <section class="card">
        <h3 class="card-title flex items-center gap-2"><uiIcon name="eyeOff" :size="18" class="text-indigo-300" /> 不想聽的歌</h3>
        <p class="text-xs text-gray-400 -mt-2 mb-3">隨機播放、自動下一首和電台都不會播到；不會從 YouTube 清單刪除，自己點還是可以播。</p>
        <p v-if="hiddenSongs.length === 0" class="text-sm text-gray-500 py-2">沒有不想聽的歌。在清單或正在播放的「更多」選單選「不想聽這首」。</p>
        <ul class="flex flex-col gap-1.5">
          <li v-for="song in [...hiddenSongs].reverse()" :key="song.videoId" class="hidden-row">
            <img :src="song.thumbnail || `https://i.ytimg.com/vi/${song.videoId}/mqdefault.jpg`" alt="" loading="lazy" class="w-16 h-9 rounded-md object-cover bg-white/5 shrink-0 opacity-60">
            <span class="flex-1 min-w-0 text-[13px] text-gray-300 truncate" :title="song.title">{{ song.title }}</span>
            <button class="btn-secondary !h-8 !px-3 !text-xs shrink-0" @click="unhide(song)">恢復</button>
          </li>
        </ul>
      </section>
    </div>

    <addToPlaylistDialog ref="addDialog" />
  </div>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import 'element-plus/es/components/message/style/css'
import { Refresh } from '@element-plus/icons-vue'
import uiIcon from '../components/uiIcon.vue'
import songListRow from '../components/songListRow.vue'
import addToPlaylistDialog from '../components/addToPlaylistDialog.vue'
import { useYoutubeDataStore } from '../stores'
import { playerBus } from '../utils/playerBus'
import { hiddenSongs, hiddenIds, unhideSong } from '../utils/hiddenSongs'
import { toRadioItem } from '../utils/relatedSongs'
import { buildSmartPlaylists, savedDailyMix, isToday, canMakeDailyMix, makeDailyMix } from '../utils/smartPlaylists'

const MIX_SIZE = 30

const youtubeStore = useYoutubeDataStore()
const router = useRouter()
const addDialog = ref(null)

// ---- 每日推薦 ----
const mix = ref(savedDailyMix())
const making = ref(false)
const mixError = ref('')
const mixExpanded = ref(false)
const progress = reactive({ done: 0, total: 0 })
const hasHistory = computed(() => canMakeDailyMix())

// 每日推薦的歌不在清單裡，不用 radio 標記（播放時不算電台）
const mixItems = computed(() => (mix.value?.songs ?? []).map((song) => ({ ...toRadioItem(song), radio: false })))

const makeMix = async (refresh = false) => {
  if (making.value || !hasHistory.value) return
  making.value = true
  mixError.value = ''
  try {
    const result = await makeDailyMix(youtubeStore.snippetData, {
      refresh,
      onProgress: (done, total) => {
        progress.done = done
        progress.total = total
      }
    })
    if (result.songs.length) {
      mix.value = result
      mixExpanded.value = false
    } else if (!mix.value) {
      mixError.value = '還做不出今天的推薦：多聽幾首歌，並確認網路連線後再試'
    } else {
      ElMessage.warning('這次沒有找到新的推薦，稍後再試')
    }
  } finally {
    making.value = false
  }
}

// ---- 智慧清單 ----
const smartLists = computed(() => buildSmartPlaylists(youtubeStore.snippetData))
const openList = ref(null)
const openSmartList = computed(() => smartLists.value.find((list) => list.id === openList.value) || null)

// ---- 播放 ----
const shuffled = (list) => {
  const copy = [...list]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

// 第一首馬上播，其餘排進「下一首播放」；不想聽的歌不排
const playSongs = (items, random = false) => {
  const list = (random ? shuffled(items) : items).filter((item) => !hiddenIds.value.has(item.snippet.resourceId.videoId))
  if (list.length === 0) return
  playerBus.playAll(list)
  ElMessage.success(list.length > 1 ? `開始播放，另外 ${list.length - 1} 首排在「下一首播放」` : '開始播放')
  router.push('/player')
}

const rowHandlers = (item) => ({
  play: () => playerBus.play(item),
  next: () => playerBus.playNext(item),
  radio: () => {
    playerBus.startRadio(item)
    router.push('/player')
  },
  add: () => addDialog.value?.open({ ...item, id: item.snippet.resourceId.videoId }),
  hide: () => {
    if (hiddenIds.value.has(item.snippet.resourceId.videoId)) unhide({ videoId: item.snippet.resourceId.videoId, title: item.snippet.title })
    else playerBus.hide(item)
  }
})

const unhide = (song) => {
  unhideSong(song.videoId)
  ElMessage.success(`「${song.title}」會再自動播放了`)
}

onMounted(() => {
  if (!isToday(mix.value)) makeMix()
})
</script>

<style scoped>
.card {
  @apply p-5 rounded-2xl bg-white/[0.04] border border-white/[0.08];
}

.card-title {
  @apply text-base font-bold text-white mb-3;
}

.btn-primary,
.btn-secondary {
  @apply h-9 px-4 rounded-xl inline-flex items-center gap-2 text-sm font-semibold transition-colors duration-150;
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

.smart-card {
  @apply flex items-center justify-between gap-3 p-3 rounded-xl bg-white/[0.04] border border-white/5 transition-colors duration-150;
}

.smart-card:hover {
  @apply bg-white/[0.08];
}

.smart-card.is-open {
  @apply bg-indigo-500/[0.15] border-indigo-400/30;
}

.hidden-row {
  @apply flex items-center gap-3 p-1.5 pr-2 rounded-xl bg-white/[0.04] border border-white/5;
}
</style>
