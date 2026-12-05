<template>
  <el-dialog
    v-model="visible"
    title="混合播放多個清單"
    width="480px"
    class="modern-dialog"
    append-to-body
    :close-on-click-modal="!loading"
    :close-on-press-escape="!loading"
    :show-close="!loading"
  >
    <p class="text-sm text-gray-400 mb-3">勾選兩個以上的清單，合在一起隨機播放；重複的歌只會出現一次。之後可以用同步按鈕「更新歌曲」或「完整載入」。</p>

    <form class="flex gap-2 mb-3" @submit.prevent="addFromUrl">
      <input
        v-model="urlText"
        type="text"
        class="flex-1 h-10 rounded-xl bg-white/5 border border-white/10 px-3 text-sm text-white placeholder:text-gray-500 outline-none focus:border-indigo-400/60"
        placeholder="貼上播放清單網址或 ID"
        aria-label="Playlist URL or ID"
      >
      <button type="submit" class="h-10 px-4 rounded-xl bg-white/10 hover:bg-white/[0.15] text-sm font-semibold text-gray-100">加入</button>
    </form>

    <p v-if="options.length === 0" class="text-sm text-gray-500 py-6 text-center">還沒有清單：先載入幾個清單，或貼上網址。</p>
    <ul v-else class="flex flex-col gap-1.5 max-h-72 overflow-y-auto pr-1">
      <li v-for="option in options" :key="option.value">
        <label :class="['mix-option', { 'is-checked': selected.includes(option.value) }]">
          <input v-model="selected" type="checkbox" :value="option.value" class="w-4 h-4 accent-indigo-500 shrink-0">
          <span class="min-w-0 flex-1">
            <span class="block text-sm font-semibold text-gray-100 truncate">{{ option.name }}</span>
            <span class="block text-[11px] text-gray-500">{{ option.source }}</span>
          </span>
        </label>
      </li>
    </ul>

    <p v-if="loading" class="mt-3 text-xs text-indigo-300 tabular-nums">
      載入中… {{ youtubeStore.fetchedCount }}{{ youtubeStore.totalCount ? ` / ${youtubeStore.totalCount}` : '' }}
    </p>

    <template #footer>
      <div class="flex items-center justify-between gap-3">
        <span class="text-xs text-gray-400">已選 {{ selected.length }} 個</span>
        <div class="flex gap-2">
          <button class="h-10 px-4 rounded-xl text-sm font-semibold text-gray-300 hover:text-white" :disabled="loading" @click="visible = false">取消</button>
          <button
            class="h-10 px-4 rounded-xl text-sm font-semibold bg-indigo-500 hover:bg-indigo-400 text-white disabled:opacity-40 disabled:cursor-not-allowed"
            :disabled="selected.length < 2 || loading"
            @click="startMix"
          >
            {{ loading ? '載入中…' : '開始混合播放' }}
          </button>
        </div>
      </div>
    </template>
  </el-dialog>
</template>

<script setup>
import { ref, computed, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import { ElMessage } from 'element-plus'
import 'element-plus/es/components/message/style/css'
import { useYoutubeDataStore } from '../stores'
import { isMixId, parseMixId } from '../stores/modules/youtubeData'
import { playerBus } from '../utils/playerBus'

const youtubeStore = useYoutubeDataStore()
const router = useRouter()

const visible = ref(false)
const loading = ref(false)
const selected = ref([])
const urlText = ref('')
const extra = ref([])

const options = computed(() => {
  const list = []
  const seen = new Set()
  const add = (value, name, source) => {
    if (!value || seen.has(value) || isMixId(value)) return
    seen.add(value)
    list.push({ value, name: name || value, source })
  }
  extra.value.forEach((item) => add(item.value, item.name, '貼上的網址'))
  youtubeStore.listNameData.forEach((item) => add(item.value, item.name, 'Quick History'))
  youtubeStore.myPlaylistData.forEach((item) => add(item.value, item.name, 'My YouTube'))
  return list
})

const open = () => {
  // 目前就是混合清單時，預先勾選它的來源
  selected.value = isMixId(youtubeStore.currentPlaylistId) ? parseMixId(youtubeStore.currentPlaylistId) : []
  visible.value = true
}

const addFromUrl = () => {
  const text = urlText.value.trim()
  if (!text) return
  const id = text.match(/list=([a-zA-Z0-9_-]+)/)?.[1] || (/^[a-zA-Z0-9_-]{10,}$/.test(text) ? text : '')
  if (!id) {
    ElMessage.warning('看不出播放清單 ID，請貼上含有 list= 的網址')
    return
  }
  if (!options.value.some((option) => option.value === id)) extra.value.unshift({ value: id, name: id })
  if (!selected.value.includes(id)) selected.value.push(id)
  urlText.value = ''
}

const startMix = async () => {
  loading.value = true
  try {
    const result = await youtubeStore.loadMix(selected.value, 'update')
    if (!result) {
      ElMessage.error('清單載入失敗')
      return
    }
    visible.value = false
    await router.push('/player')
    // 等播放頁換成新清單後再開始隨機播放
    await nextTick()
    playerBus.shuffleAll()
    ElMessage.success(`混合了 ${youtubeStore.snippetData.length} 首歌`)
  } finally {
    loading.value = false
  }
}

defineExpose({ open })
</script>

<style scoped>
.mix-option {
  @apply flex items-center gap-3 p-3 rounded-xl bg-white/[0.04] border border-white/5 cursor-pointer transition-colors duration-150;
}

.mix-option:hover {
  @apply bg-white/[0.08];
}

.mix-option.is-checked {
  @apply bg-indigo-500/[0.15] border-indigo-400/30;
}
</style>
