<template>
  <div class="relative flex flex-col min-h-0">
    <div
      ref="containerRef"
      :class="containerClass"
      :style="containerStyle"
      @scroll="handleScroll"
    >
      <slot v-if="!items.length" name="empty" />
      <div v-else :style="{ height: `${totalHeight}px`, position: 'relative' }">
        <div
          v-for="item in visibleItems"
          :key="getItemKey(item.item, item.index)"
          :style="getItemStyle(item.index)"
        >
          <slot :item="item.item" :index="item.index" />
        </div>
      </div>
    </div>

    <!-- 回到頂端／跳到底端：離邊緣夠遠才出現 -->
    <div class="edge-buttons" aria-label="Scroll list">
      <transition name="edge">
        <button v-if="showToTop" class="edge-btn" aria-label="Back to top" title="Back to top" @click="scrollToEdge('top')">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m17 11-5-5-5 5" /><path d="m17 18-5-5-5 5" /></svg>
        </button>
      </transition>
      <transition name="edge">
        <button v-if="showToBottom" class="edge-btn" aria-label="Jump to bottom" title="Jump to bottom" @click="scrollToEdge('bottom')">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m7 6 5 5 5-5" /><path d="m7 13 5 5 5-5" /></svg>
        </button>
      </transition>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'

const props = defineProps({
  items: {
    type: Array,
    default: () => []
  },
  itemHeight: {
    type: Number,
    required: true
  },
  overscan: {
    type: Number,
    default: 5
  },
  containerClass: {
    type: String,
    default: ''
  },
  maxHeight: {
    type: String,
    default: ''
  },
  itemKey: {
    type: Function,
    default: null
  }
})

const emit = defineEmits(['rangeChange'])

const containerRef = ref(null)
const scrollTop = ref(0)
const viewportHeight = ref(0)

const containerStyle = computed(() => ({
  overflowY: 'auto',
  maxHeight: props.maxHeight || undefined
}))

const totalHeight = computed(() => props.items.length * props.itemHeight)

const visibleCount = computed(() => {
  if (!viewportHeight.value) return props.overscan * 2 + 1
  return Math.ceil(viewportHeight.value / props.itemHeight)
})

const startIndex = computed(() => Math.max(0, Math.floor(scrollTop.value / props.itemHeight) - props.overscan))
const endIndex = computed(() => Math.min(
  props.items.length,
  startIndex.value + visibleCount.value + props.overscan * 2
))

const visibleItems = computed(() => props.items
  .slice(startIndex.value, endIndex.value)
  .map((item, offset) => ({
    item,
    index: startIndex.value + offset
  })))

const getItemStyle = (index) => ({
  position: 'absolute',
  top: `${index * props.itemHeight}px`,
  left: '0',
  right: '0',
  height: `${props.itemHeight}px`
})

const getItemKey = (item, index) => {
  if (props.itemKey) return props.itemKey(item, index)
  return item?.id ?? index
}

const updateViewportHeight = () => {
  viewportHeight.value = containerRef.value?.clientHeight ?? 0
}

const handleScroll = (event) => {
  scrollTop.value = event.target.scrollTop
}

const scrollToIndex = async (index, align = 'center') => {
  if (!containerRef.value) return
  await nextTick()
  const maxScrollTop = Math.max(0, totalHeight.value - containerRef.value.clientHeight)
  let nextScrollTop = index * props.itemHeight

  if (align === 'center') {
    nextScrollTop -= Math.max(0, (containerRef.value.clientHeight - props.itemHeight) / 2)
  } else if (align === 'end') {
    nextScrollTop -= Math.max(0, containerRef.value.clientHeight - props.itemHeight)
  }

  containerRef.value.scrollTop = Math.min(maxScrollTop, Math.max(0, nextScrollTop))
  scrollTop.value = containerRef.value.scrollTop
}

// 離頂端／底端超過兩個畫面高才顯示按鈕
const edgeDistance = computed(() => Math.max(viewportHeight.value * 2, 600))
const showToTop = computed(() => scrollTop.value > edgeDistance.value)
const showToBottom = computed(() =>
  totalHeight.value - scrollTop.value - viewportHeight.value > edgeDistance.value)

// 長清單先跳到離目標一個畫面的地方，再平滑捲過去
const scrollToEdge = (edge) => {
  const el = containerRef.value
  if (!el) return
  const target = edge === 'top' ? 0 : el.scrollHeight - el.clientHeight
  if (Math.abs(el.scrollTop - target) > el.clientHeight * 2) {
    el.scrollTop = edge === 'top' ? el.clientHeight : target - el.clientHeight
  }
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  el.scrollTo({ top: target, behavior: reduceMotion ? 'auto' : 'smooth' })
}

watch([startIndex, endIndex], ([start, end]) => {
  emit('rangeChange', { start, end })
}, { immediate: true })

// 用 ResizeObserver 追蹤清單高度：除了視窗縮放，清單從隱藏變成顯示（切換分頁、手機抽屜）、
// 旁邊的歌詞面板打開時高度也會變，只聽 window resize 會算錯要畫幾列
let resizeObserver = null
onMounted(() => {
  updateViewportHeight()
  if (typeof ResizeObserver === 'function' && containerRef.value) {
    resizeObserver = new ResizeObserver(updateViewportHeight)
    resizeObserver.observe(containerRef.value)
  } else {
    window.addEventListener('resize', updateViewportHeight)
  }
})

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  window.removeEventListener('resize', updateViewportHeight)
})

defineExpose({
  scrollToIndex,
  containerRef
})
</script>

<style scoped>
.edge-buttons {
  position: absolute;
  right: 0.75rem;
  bottom: 0.75rem;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  pointer-events: none;
  z-index: 5;
}

.edge-btn {
  pointer-events: auto;
  width: 2.5rem;
  height: 2.5rem;
  border-radius: 9999px;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #e0e7ff;
  background: rgba(30, 27, 75, 0.9);
  border: 1px solid rgba(129, 140, 248, 0.35);
  box-shadow: 0 8px 20px rgba(0, 0, 0, 0.5);
  transition: background-color 0.15s ease;
}

.edge-btn:hover {
  background: rgba(79, 70, 229, 0.95);
}

.edge-enter-active,
.edge-leave-active {
  transition: opacity 0.15s ease, transform 0.15s ease;
}

.edge-enter-from,
.edge-leave-to {
  opacity: 0;
  transform: translateY(6px);
}
</style>
