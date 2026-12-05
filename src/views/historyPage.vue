<template>
  <div class="h-full flex flex-col gap-5 p-4 md:p-6 overflow-hidden">
    <div class="flex flex-wrap items-end justify-between gap-3 shrink-0">
      <div>
        <h2 class="text-2xl font-bold text-white">Play History</h2>
        <p class="text-sm text-gray-400 mt-1">聽滿 30 秒（短歌為一半長度）才算一次播放</p>
      </div>
      <button v-if="history.plays.length" class="text-xs font-semibold text-gray-400 hover:text-red-300 px-3 h-9 rounded-lg bg-white/5 border border-white/10" @click="confirmClear">
        清除全部記錄
      </button>
    </div>

    <div class="flex flex-wrap items-center gap-2 shrink-0" role="tablist" aria-label="History views">
      <button
        v-for="tab in tabs"
        :key="tab.key"
        role="tab"
        :aria-selected="activeTab === tab.key"
        :class="['tab-pill', { 'is-active': activeTab === tab.key }]"
        @click="activeTab = tab.key"
      >
        {{ tab.label }}
      </button>
      <template v-if="activeTab === 'top'">
        <span class="w-px h-5 bg-white/10 mx-1"></span>
        <button
          v-for="range in topRanges"
          :key="range.label"
          :class="['tab-pill is-small', { 'is-active': topRange === range.days }]"
          @click="topRange = range.days"
        >
          {{ range.label }}
        </button>
      </template>
      <template v-if="activeTab === 'forgotten'">
        <span class="w-px h-5 bg-white/10 mx-1"></span>
        <button
          v-for="range in forgottenRanges"
          :key="range.days"
          :class="['tab-pill is-small', { 'is-active': forgottenGap === range.days }]"
          @click="forgottenGap = range.days"
        >
          {{ range.label }}
        </button>
      </template>
      <template v-if="activeTab === 'recap'">
        <span class="w-px h-5 bg-white/10 mx-1"></span>
        <button
          v-for="period in recapPeriods"
          :key="period.key"
          :class="['tab-pill is-small', { 'is-active': recapPeriod === period.key }]"
          @click="recapPeriod = period.key"
        >
          {{ period.label }}
        </button>
      </template>
    </div>

    <div class="flex-1 min-h-0 overflow-y-auto -mx-2 px-2 pb-6">
      <div v-if="history.plays.length === 0" class="h-full flex flex-col items-center justify-center gap-2 text-center py-20">
        <uiIcon name="history" :size="36" class="text-gray-600" />
        <p class="text-sm font-semibold text-gray-300">還沒有播放記錄</p>
        <p class="text-xs text-gray-500">一首歌聽滿 30 秒就會出現在這裡。</p>
      </div>

      <!-- 最近播放：依日期分組 -->
      <div v-else-if="activeTab === 'recent'" class="flex flex-col gap-5">
        <section v-for="group in recentGroups" :key="group.day">
          <h3 class="text-xs font-bold uppercase tracking-[0.16em] text-gray-400 mb-2">{{ group.label }}</h3>
          <ul class="flex flex-col gap-1.5">
            <li v-for="play in group.plays" :key="`${play.videoId}-${play.at}`">
              <songRow :video-id="play.videoId" :title="play.title" :meta="formatTime(play.at)" @play="play_(play)" @next="next_(play)" @add="add_(play)" @remove="remove_(play)" />
            </li>
          </ul>
        </section>
        <p v-if="recentLimit < history.plays.length" class="text-center">
          <button class="text-xs font-semibold text-indigo-300 hover:text-indigo-200" @click="recentLimit += 200">顯示更多</button>
        </p>
      </div>

      <!-- 最常聽 -->
      <ol v-else-if="activeTab === 'top'" class="flex flex-col gap-1.5">
        <li v-if="topSongs.length === 0" class="text-sm text-gray-500 py-10 text-center">這段期間沒有播放記錄</li>
        <li v-for="(song, index) in topSongs" :key="song.videoId" class="flex items-center gap-3">
          <span :class="['w-7 text-right text-sm font-bold tabular-nums shrink-0', index < 3 ? 'text-indigo-300' : 'text-gray-500']">{{ index + 1 }}</span>
          <songRow class="flex-1 min-w-0" :video-id="song.videoId" :title="song.title" :meta="`${song.count} 次`" @play="play_(song)" @next="next_(song)" @add="add_(song)" @remove="remove_(song)" />
        </li>
      </ol>

      <!-- 好久沒聽：以前常聽、最近沒播的歌 -->
      <div v-else-if="activeTab === 'forgotten'" class="flex flex-col gap-3">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <p class="text-xs text-gray-400">以前聽過 3 次以上、超過{{ forgottenRangeLabel }}沒播的歌；聽越多、隔越久的排越前面。</p>
          <button v-if="forgotten.length" class="play-all" @click="playForgotten">
            <uiIcon name="shuffle" :size="15" /> 隨機播放 {{ Math.min(forgotten.length, PLAY_ALL_LIMIT) }} 首
          </button>
        </div>
        <p v-if="forgotten.length === 0" class="text-sm text-gray-500 py-10 text-center">沒有符合的歌，換個較短的時間試試。</p>
        <ol class="flex flex-col gap-1.5">
          <li v-for="song in forgotten" :key="song.videoId">
            <songRow :video-id="song.videoId" :title="song.title" :meta="`聽過 ${song.count} 次 · 上次 ${timeAgo(song.lastPlayedAt)}`" @play="play_(song)" @next="next_(song)" @add="add_(song)" @remove="remove_(song)" />
          </li>
        </ol>
      </div>

      <!-- 聽歌回顧 -->
      <div v-else class="flex flex-col gap-6">
        <div class="grid grid-cols-2 md:grid-cols-5 gap-3">
          <div v-for="card in recapCards" :key="card.label" class="stat-card">
            <p class="text-[11px] font-semibold text-gray-400">{{ card.label }}</p>
            <p class="text-xl font-bold text-white mt-1 tabular-nums">{{ card.value }}</p>
          </div>
        </div>

        <div class="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <section>
            <h3 class="section-title">最常聽的歌</h3>
            <p v-if="recap.topSongs.length === 0" class="text-sm text-gray-500">這段期間沒有播放記錄</p>
            <ol class="flex flex-col gap-1.5">
              <li v-for="(song, index) in recap.topSongs" :key="song.videoId" class="flex items-center gap-3">
                <span class="w-5 text-right text-sm font-bold text-indigo-300 tabular-nums shrink-0">{{ index + 1 }}</span>
                <songRow class="flex-1 min-w-0" :video-id="song.videoId" :title="song.title" :meta="`${song.count} 次`" @play="play_(song)" @next="next_(song)" @add="add_(song)" @remove="remove_(song)" />
              </li>
            </ol>
          </section>
          <section>
            <h3 class="section-title">新發現的歌</h3>
            <p v-if="recap.newSongs.length === 0" class="text-sm text-gray-500">這段期間沒有第一次聽的歌</p>
            <ul class="flex flex-col gap-1.5">
              <li v-for="song in recap.newSongs" :key="song.videoId">
                <songRow :video-id="song.videoId" :title="song.title" :meta="formatDate(song.firstPlayedAt)" @play="play_(song)" @next="next_(song)" @add="add_(song)" @remove="remove_(song)" />
              </li>
            </ul>
          </section>
        </div>

        <div class="grid grid-cols-1 xl:grid-cols-2 gap-6">
          <section>
            <h3 class="section-title">
              24 小時分布
              <span v-if="recap.peakHour >= 0" class="text-gray-500 normal-case tracking-normal font-medium">· 最常在 {{ recap.peakHour }}:00 聽</span>
            </h3>
            <div class="bar-chart" role="img" :aria-label="`聽歌時間依小時分布，最多在 ${recap.peakHour} 點`">
              <div v-for="(seconds, hour) in recap.hours" :key="hour" class="bar-col" :title="`${hour}:00 · ${formatDuration(seconds)}`">
                <div :class="['bar', { 'is-peak': hour === recap.peakHour }]" :style="{ height: barHeight(seconds, recap.hours) }"></div>
                <span class="bar-label">{{ hour % 6 === 0 ? hour : '' }}</span>
              </div>
            </div>
          </section>
          <section>
            <h3 class="section-title">
              星期分布
              <span v-if="recap.peakWeekday >= 0" class="text-gray-500 normal-case tracking-normal font-medium">· 最常在{{ weekdayNames[recap.peakWeekday] }}</span>
            </h3>
            <div class="bar-chart" role="img" aria-label="聽歌時間依星期分布">
              <div v-for="(seconds, day) in recap.weekdays" :key="day" class="bar-col" :title="`${weekdayNames[day]} · ${formatDuration(seconds)}`">
                <div :class="['bar', { 'is-peak': day === recap.peakWeekday }]" :style="{ height: barHeight(seconds, recap.weekdays) }"></div>
                <span class="bar-label">{{ weekdayNames[day].slice(-1) }}</span>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>

    <addToPlaylistDialog ref="addDialog" />
  </div>
</template>

<script setup>
import { ref, computed, h } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessageBox, ElMessage } from 'element-plus'
import 'element-plus/es/components/message-box/style/css'
import 'element-plus/es/components/message/style/css'
import uiIcon from '../components/uiIcon.vue'
import addToPlaylistDialog from '../components/addToPlaylistDialog.vue'
import { history, mostPlayed, forgottenSongs, removeFromHistory, clearHistory, dateKey } from '../utils/playHistory'
import { recapPeriods, buildRecap, formatDuration } from '../utils/listeningRecap'
import { playerBus, toPlayableItem } from '../utils/playerBus'

const tabs = [
  { key: 'recent', label: '最近播放' },
  { key: 'top', label: '最常聽' },
  { key: 'forgotten', label: '好久沒聽' },
  { key: 'recap', label: '回顧' }
]
const topRanges = [
  { label: '近 7 天', days: 7 },
  { label: '近 30 天', days: 30 },
  { label: '全部', days: null }
]
const forgottenRanges = [
  { label: '1 個月', days: 30 },
  { label: '3 個月', days: 90 },
  { label: '半年', days: 180 }
]
const PLAY_ALL_LIMIT = 50
const weekdayNames = ['週一', '週二', '週三', '週四', '週五', '週六', '週日']

const activeTab = ref('recent')
const topRange = ref(30)
const recapPeriod = ref('week')
const recentLimit = ref(200)
const forgottenGap = ref(30)
const addDialog = ref(null)
const router = useRouter()

// 一首歌的列：縮圖、標題、說明與操作按鈕
const songRow = (props, { emit, attrs }) => h('div', { class: ['song-row', attrs.class] }, [
  h('button', { class: 'flex items-center gap-3 min-w-0 flex-1 text-left', title: `Play ${props.title}`, onClick: () => emit('play') }, [
    h('img', { src: `https://i.ytimg.com/vi/${props.videoId}/mqdefault.jpg`, alt: '', loading: 'lazy', class: 'w-20 h-[45px] rounded-md object-cover bg-white/5 shrink-0' }),
    h('span', { class: 'min-w-0' }, [
      h('span', { class: 'block text-[13px] font-semibold text-gray-100 line-clamp-2 leading-snug select-text' }, props.title),
      h('span', { class: 'block text-[11px] text-gray-500 mt-0.5 tabular-nums' }, props.meta)
    ])
  ]),
  h('div', { class: 'row-actions flex items-center gap-1 shrink-0' }, [
    h('button', { class: 'row-action', title: 'Play next', 'aria-label': `Play ${props.title} next`, onClick: () => emit('next') }, h(uiIcon, { name: 'playNext', size: 15 })),
    h('button', { class: 'row-action', title: 'Add to a YouTube playlist', 'aria-label': `Add ${props.title} to a playlist`, onClick: () => emit('add') }, h(uiIcon, { name: 'plus', size: 15 })),
    h('button', { class: 'row-action is-danger', title: 'Remove from history', 'aria-label': `Remove ${props.title} from history`, onClick: () => emit('remove') }, h(uiIcon, { name: 'x', size: 15 }))
  ])
])
songRow.props = ['videoId', 'title', 'meta']
songRow.emits = ['play', 'next', 'add', 'remove']
songRow.inheritAttrs = false

const formatTime = (at) => new Date(at).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit' })
const formatDate = (at) => new Date(at).toLocaleDateString('zh-TW', { month: 'numeric', day: 'numeric' })

const dayLabel = (day) => {
  const today = dateKey(new Date())
  const yesterday = dateKey(new Date(Date.now() - 86400000))
  if (day === today) return '今天'
  if (day === yesterday) return '昨天'
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('zh-TW', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'short' })
}

const recentGroups = computed(() => {
  const groups = []
  const recent = history.plays.slice(-recentLimit.value).reverse()
  for (const play of recent) {
    const day = dateKey(new Date(play.at))
    let group = groups[groups.length - 1]
    if (!group || group.day !== day) {
      group = { day, label: dayLabel(day), plays: [] }
      groups.push(group)
    }
    group.plays.push(play)
  }
  return groups
})

const topSongs = computed(() => mostPlayed(topRange.value))

const forgotten = computed(() => forgottenSongs(forgottenGap.value))
const forgottenRangeLabel = computed(() => forgottenRanges.find((range) => range.days === forgottenGap.value)?.label || '')

const timeAgo = (at) => {
  const days = Math.floor((Date.now() - at) / 86400000)
  if (days < 60) return `${days} 天前`
  if (days < 730) return `${Math.floor(days / 30)} 個月前`
  return `${Math.floor(days / 365)} 年前`
}

const recap = computed(() => buildRecap(recapPeriod.value))
const recapCards = computed(() => [
  { label: '聽歌時間', value: formatDuration(recap.value.totalSeconds) },
  { label: '播放次數', value: recap.value.playCount },
  { label: '不同的歌', value: recap.value.distinctSongs },
  { label: '聽歌天數', value: `${recap.value.daysListened} 天` },
  { label: '最長連續', value: `${recap.value.longestStreak} 天` }
])

const barHeight = (seconds, list) => {
  const max = Math.max(...list)
  return max > 0 ? `${Math.max(4, Math.round((seconds / max) * 100))}%` : '4%'
}

const itemOf = (song) => toPlayableItem({ videoId: song.videoId, title: song.title })
const play_ = (song) => playerBus.play(itemOf(song))
const next_ = (song) => playerBus.playNext(itemOf(song))
const add_ = (song) => addDialog.value?.open(itemOf(song))
const remove_ = (song) => removeFromHistory(song.videoId)

// 隨機挑最多 50 首：第一首馬上播，其餘排進「下一首播放」
const playForgotten = () => {
  const list = [...forgotten.value]
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[list[i], list[j]] = [list[j], list[i]]
  }
  const items = list.slice(0, PLAY_ALL_LIMIT).map(itemOf)
  playerBus.playAll(items)
  ElMessage.success(items.length > 1 ? `開始播放，另外 ${items.length - 1} 首排在「下一首播放」` : '開始播放')
  router.push('/player')
}

const confirmClear = async () => {
  try {
    await ElMessageBox.confirm('所有播放記錄、次數與聽歌時間都會刪除，無法復原。', '清除全部記錄？', {
      confirmButtonText: '清除',
      cancelButtonText: '取消',
      type: 'warning'
    })
    clearHistory()
  } catch {
    // 取消
  }
}
</script>

<style scoped>
.tab-pill {
  @apply h-9 px-4 rounded-lg text-sm font-semibold text-gray-400 bg-white/5 border border-white/5 transition-colors duration-150;
}

.tab-pill:hover {
  @apply text-white;
}

.tab-pill.is-small {
  @apply h-8 px-3 text-xs;
}

.tab-pill.is-active {
  @apply bg-indigo-500/25 text-indigo-100 border-indigo-400/30;
}

:deep(.song-row) {
  @apply flex items-center gap-2 p-1.5 pr-2 rounded-xl bg-white/[0.04] border border-white/5 transition-colors duration-150;
}

:deep(.song-row:hover) {
  @apply bg-white/[0.08];
}

:deep(.row-action) {
  @apply w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 transition-colors duration-150;
}

:deep(.row-action:hover) {
  @apply bg-indigo-500 text-white;
}

:deep(.row-action.is-danger:hover) {
  @apply bg-red-500;
}

@media (hover: hover) {
  :deep(.row-actions) {
    opacity: 0;
    transition: opacity 0.15s ease;
  }

  :deep(.song-row:hover .row-actions),
  :deep(.song-row:focus-within .row-actions) {
    opacity: 1;
  }
}

.play-all {
  @apply h-9 px-4 rounded-lg inline-flex items-center gap-2 text-sm font-semibold bg-indigo-500 text-white hover:bg-indigo-400 transition-colors duration-150;
}

.stat-card {
  @apply p-4 rounded-xl bg-white/[0.04] border border-white/5;
}

.section-title {
  @apply text-xs font-bold uppercase tracking-[0.16em] text-gray-300 mb-3;
}

.bar-chart {
  @apply flex items-end gap-1 h-36 p-3 rounded-xl bg-white/[0.04] border border-white/5;
}

.bar-col {
  @apply flex-1 h-full flex flex-col justify-end items-center gap-1 min-w-0;
}

.bar {
  @apply w-full rounded-t bg-indigo-400/50;
}

.bar.is-peak {
  @apply bg-indigo-300;
}

.bar-label {
  @apply h-3 text-[10px] leading-3 text-gray-500 tabular-nums;
}
</style>
