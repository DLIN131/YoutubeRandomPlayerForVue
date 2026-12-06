<template>
  <el-dialog
    v-model="visible"
    :title="`已選 ${picks.length} 首`"
    width="520px"
    class="modern-dialog"
    append-to-body
    :close-on-click-modal="!adding"
    :show-close="!adding"
  >
    <p v-if="picks.length === 0" class="text-sm text-gray-500 py-6 text-center">還沒有選歌：在搜尋結果或正在播放的歌旁邊按 ⊕ 選取。</p>
    <ul v-else class="flex flex-col gap-1.5 max-h-72 overflow-y-auto pr-1">
      <li v-for="pick in picks" :key="pick.videoId" class="pick-row">
        <button class="flex items-center gap-3 min-w-0 flex-1 text-left" :title="`試聽 ${pick.title}`" @click="$emit('preview', pick)">
          <img :src="pick.thumbnail || `https://i.ytimg.com/vi/${pick.videoId}/mqdefault.jpg`" alt="" class="w-16 h-9 rounded-md object-cover bg-white/5 shrink-0">
          <span class="min-w-0">
            <span class="block text-[13px] font-semibold text-gray-100 line-clamp-2 leading-snug">{{ pick.title }}</span>
            <span v-if="duplicateOf(pick)" class="block text-[10px] text-amber-300/90 truncate mt-0.5" :title="duplicateOf(pick).snippet.title">
              {{ duplicateOf(pick).snippet.resourceId.videoId === pick.videoId ? '已在目前的清單' : `可能重複：${duplicateOf(pick).snippet.title}` }}
            </span>
          </span>
        </button>
        <button class="w-8 h-8 shrink-0 rounded-lg flex items-center justify-center text-gray-400 hover:bg-red-500 hover:text-white" :aria-label="`Remove ${pick.title}`" :disabled="adding" @click="removePick(pick.videoId)">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18" /><path d="m6 6 12 12" /></svg>
        </button>
      </li>
    </ul>

    <div v-if="picks.length" class="mt-4 flex flex-col gap-2">
      <label class="text-xs font-semibold text-gray-400" for="pick-target">加入到</label>
      <div class="flex gap-2">
        <select
          id="pick-target"
          v-model="target"
          class="flex-1 h-10 rounded-xl bg-[#0f172a] border border-white/10 px-3 text-sm text-white outline-none focus:border-indigo-400/60"
          :disabled="adding"
        >
          <option value="" disabled>{{ youtubeStore.myPlaylistData.length ? '選擇一個 YouTube 播放清單' : '登入後選擇清單' }}</option>
          <option v-for="list in youtubeStore.myPlaylistData" :key="list.value" :value="list.value">{{ list.name }}</option>
        </select>
        <button v-if="!youtubeStore.myPlaylistData.length" class="h-10 px-3 rounded-xl bg-white/10 text-sm font-semibold text-gray-100 hover:bg-white/[0.15]" @click="loadPlaylists">登入並載入清單</button>
      </div>
      <p v-if="adding" class="text-xs text-indigo-300 tabular-nums">加入中… {{ progress.done }} / {{ progress.total }}</p>
    </div>

    <template #footer>
      <div class="flex justify-end gap-2">
        <button class="h-10 px-4 rounded-xl text-sm font-semibold text-gray-300 hover:text-white" :disabled="adding" @click="visible = false">關閉</button>
        <button
          class="h-10 px-4 rounded-xl text-sm font-semibold bg-indigo-500 hover:bg-indigo-400 text-white disabled:opacity-40 disabled:cursor-not-allowed"
          :disabled="!picks.length || !target || adding"
          @click="addAll"
        >
          {{ adding ? '加入中…' : `全部加入（${picks.length} 首）` }}
        </button>
      </div>
    </template>
  </el-dialog>
</template>

<script setup>
import { ref, reactive, computed } from 'vue'
import { createPlaylistMatcher } from '../utils/playlistMatch'
import { guessFromTitle } from '../utils/lyrics'
import { ElMessage } from 'element-plus'
import 'element-plus/es/components/message/style/css'
import { useYoutubeDataStore, useUserStore } from '../stores'
import { picks, removePick, addPicksToPlaylist } from '../utils/songPicks'
import { requestYoutubeToken } from '../utils/youtubeAuth'

defineEmits(['preview'])

const youtubeStore = useYoutubeDataStore()
const userStore = useUserStore()

// 已選的歌在目前清單裡已經有（同一支影片，或標題看起來是同一首）
const matcher = computed(() => createPlaylistMatcher(youtubeStore.snippetData))
const duplicates = computed(() => {
  const map = new Map()
  for (const pick of picks) {
    let song = matcher.value.byVideoId(pick.videoId)
    if (!song) {
      const guess = guessFromTitle(pick.title)
      if (guess.song) song = matcher.value.bySongTitle([guess.song], { artists: guess.artist ? [guess.artist] : [] })
    }
    if (song) map.set(pick.videoId, song)
  }
  return map
})
const duplicateOf = (pick) => duplicates.value.get(pick.videoId)

const visible = ref(false)
const adding = ref(false)
const target = ref('')
const progress = reactive({ done: 0, total: 0 })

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

const loadPlaylists = async () => {
  if (!(await ensureOauthToken())) {
    ElMessage.warning('需要登入 Google 帳號才能加入清單')
    return
  }
  await youtubeStore.getMyPlaylistData(userStore.oauthToken)
}

const open = () => {
  visible.value = true
  if (userStore.oauthToken && youtubeStore.myPlaylistData.length === 0) youtubeStore.getMyPlaylistData(userStore.oauthToken)
}

const addAll = async () => {
  if (!(await ensureOauthToken())) {
    ElMessage.warning('需要登入 Google 帳號才能加入清單')
    return
  }
  adding.value = true
  try {
    const playlistId = target.value
    progress.done = 0
    progress.total = picks.length
    const result = await addPicksToPlaylist(
      {
        check: (pick) => youtubeStore.isVideoInPlaylist(playlistId, pick.videoId),
        add: (pick, checked) => youtubeStore.addVideoToPlaylist({ id: pick.videoId }, playlistId, { silent: true, checked })
      },
      (done, total) => {
        progress.done = done
        progress.total = total
      }
    )
    const parts = [`加入 ${result.added} 首`]
    if (result.existed) parts.push(`${result.existed} 首原本就在清單裡`)
    if (result.failed) parts.push(`${result.failed} 首失敗（留在已選）`)
    ElMessage[result.failed ? 'warning' : 'success'](parts.join('，'))
    if (!picks.length) visible.value = false
  } finally {
    adding.value = false
  }
}

defineExpose({ open })
</script>

<style scoped>
.pick-row {
  @apply flex items-center gap-2 p-1.5 pr-2 rounded-xl bg-white/[0.04] border border-white/5;
}
</style>
