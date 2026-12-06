<template>
  <div :class="['song-row', { 'is-hidden': hidden }]">
    <button class="flex items-center gap-3 min-w-0 flex-1 text-left" :title="`Play ${title}`" @click="$emit('play')">
      <img :src="thumbnail" alt="" loading="lazy" decoding="async" class="w-20 h-[45px] rounded-md object-cover bg-white/5 shrink-0">
      <span class="min-w-0">
        <span class="block text-[13px] font-semibold text-gray-100 line-clamp-2 leading-snug select-text">{{ title }}</span>
        <span v-if="meta || hidden" class="block text-[11px] text-gray-500 mt-0.5 truncate tabular-nums">
          <template v-if="hidden">不想聽 · 不會自動播放<template v-if="meta"> · </template></template>{{ meta }}
        </span>
      </span>
    </button>
    <div class="row-actions flex items-center gap-1 shrink-0">
      <button class="row-action" title="下一首播放" :aria-label="`Play ${title} next`" @click="$emit('next')"><uiIcon name="playNext" :size="15" /></button>
      <button class="row-action" title="以這首開電台" :aria-label="`Start a radio from ${title}`" @click="$emit('radio')"><uiIcon name="radio" :size="15" /></button>
      <button class="row-action" title="加入 YouTube 播放清單" :aria-label="`Add ${title} to a playlist`" @click="$emit('add')"><uiIcon name="listPlus" :size="15" /></button>
      <button
        :class="['row-action', { 'is-on': hidden }]"
        :title="hidden ? '恢復播放這首' : '不想聽這首（不會自動播放）'"
        :aria-label="hidden ? `Play ${title} automatically again` : `Don't play ${title} automatically`"
        @click="$emit('hide')"
      >
        <uiIcon name="eyeOff" :size="15" />
      </button>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import uiIcon from './uiIcon.vue'

// item 是清單項目格式 { snippet: { title, resourceId: { videoId }, thumbnails } }
const props = defineProps({
  item: { type: Object, required: true },
  meta: { type: String, default: '' },
  hidden: { type: Boolean, default: false }
})

defineEmits(['play', 'next', 'radio', 'add', 'hide'])

const title = computed(() => props.item.snippet.title)
const thumbnail = computed(() => props.item.snippet.thumbnails?.medium?.url ||
  `https://i.ytimg.com/vi/${props.item.snippet.resourceId.videoId}/mqdefault.jpg`)
</script>

<style scoped>
.song-row {
  @apply flex items-center gap-2 p-1.5 pr-2 rounded-xl bg-white/[0.04] border border-white/5 transition-colors duration-150;
}

.song-row:hover {
  @apply bg-white/[0.08];
}

.song-row.is-hidden img {
  @apply opacity-40;
}

.row-action {
  @apply w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 transition-colors duration-150;
}

.row-action:hover {
  @apply bg-indigo-500 text-white;
}

.row-action.is-on {
  @apply text-amber-200 bg-amber-500/20;
}

@media (hover: hover) {
  .row-actions {
    opacity: 0;
    transition: opacity 0.15s ease;
  }

  .song-row:hover .row-actions,
  .song-row:focus-within .row-actions {
    opacity: 1;
  }
}
</style>
