<template>
  <div class="relative h-full lg:flex lg:gap-6 p-4 md:p-6">
    <!-- Player Section -->
    <section class="player-column h-full flex-1 min-w-0 overflow-y-auto pb-24 lg:pb-2" aria-label="Player">
      <div class="w-full max-w-4xl mx-auto flex flex-col gap-4">
        <div class="player-container w-full aspect-video rounded-2xl overflow-hidden shadow-2xl border border-white/5 bg-black" ref="playerContainerRef" :style="{ opacity: playerOpacity }">
          <audioPlayer
            v-if="isPrepare && audioTrack"
            :src="audioTrack.streamUrl"
            :cover="audioTrack.cover"
            :title="title"
            :initial-volume="lastVolume"
            ref="playerRef"
            @changeState="getPlayerState"
          />
          <youtubePlayer
            v-else-if="isPrepare"
            :width="'100%'"
            :height="'100%'"
            :vid="videoId"
            :title="title"
            :id="id"
            :start="startAt"
            ref="playerRef"
            @changeState="getPlayerState"
            @error="onPlayerError"
          />
          <!-- 載入中 -->
          <div v-else-if="useYoutubeData.isFetching" class="empty-stage">
            <el-icon class="text-5xl is-loading text-indigo-400"><Loading /></el-icon>
            <p class="text-base font-semibold text-indigo-200">{{ useYoutubeData.isUpdating ? 'Checking new songs…' : 'Fetching playlist…' }}</p>
            <p class="text-sm font-mono text-indigo-300/80 tabular-nums">
              {{ useYoutubeData.fetchedCount }}{{ useYoutubeData.totalCount ? ` / ${useYoutubeData.totalCount}` : '' }}
            </p>
          </div>
          <!-- 清單已載入但還沒開始播 -->
          <div v-else-if="snippetData.length > 0" class="empty-stage">
            <div class="w-14 h-14 rounded-2xl bg-indigo-500/[0.15] text-indigo-300 flex items-center justify-center">
              <uiIcon name="music" :size="28" />
            </div>
            <div class="text-center">
              <p class="text-lg font-bold text-white">{{ useYoutubeData.currentListName || 'Playlist ready' }}</p>
              <p class="text-sm text-gray-400 tabular-nums">{{ snippetData.length }} songs</p>
            </div>
            <div class="flex flex-wrap justify-center gap-3">
              <button class="cta-primary" @click="playFromStart">
                <uiIcon name="play" :size="18" /> Play
              </button>
              <button class="cta-secondary" @click="setRandomPlay">
                <uiIcon name="shuffle" :size="18" /> Shuffle
              </button>
            </div>
          </div>
          <!-- 還沒有清單 -->
          <div v-else class="empty-stage px-6 text-center">
            <div class="w-14 h-14 rounded-2xl bg-white/5 text-gray-400 flex items-center justify-center">
              <uiIcon name="list" :size="26" />
            </div>
            <p class="text-lg font-bold text-white">No playlist loaded</p>
            <p class="text-sm text-gray-400 max-w-sm">
              Paste a YouTube playlist URL at the top, or pick one from Quick History.
              You can also browse Genres or Search on the right.
            </p>
          </div>
        </div>

        <!-- Now playing + controls -->
        <div v-if="isPrepare" id="controlArea" class="control-card w-full p-4 sm:p-5 rounded-2xl flex flex-col gap-4">
          <div class="min-w-0">
            <div class="flex items-center justify-between gap-2">
              <p class="now-label min-w-0 truncate text-[11px] font-bold uppercase tracking-[0.18em] text-indigo-300/90 tabular-nums">
                Now playing<span v-if="queuePositionLabel" class="text-gray-500"> · {{ queuePositionLabel }}</span>
              </p>
              <div class="flex items-center gap-1 shrink-0">
              <button
                v-if="!audioTrack"
                :class="['copy-btn', { 'is-on': settings.showLyrics }]"
                :aria-label="settings.showLyrics ? 'Hide lyrics' : 'Show lyrics'"
                :aria-pressed="settings.showLyrics"
                :title="settings.showLyrics ? 'Hide lyrics' : 'Show lyrics'"
                @click="settings.showLyrics = !settings.showLyrics"
              >
                <uiIcon name="lyrics" :size="16" />
              </button>
              <button
                class="copy-btn"
                :class="{ 'is-copied': copied }"
                :aria-label="copied ? 'Title copied' : 'Copy song title'"
                :title="copied ? 'Copied' : 'Copy title'"
                @click="copyTitle"
              >
                <uiIcon :name="copied ? 'check' : 'copy'" :size="16" />
              </button>
              <!-- 睡眠定時器 -->
              <el-dropdown trigger="click" @command="setSleepTimer">
                <button
                  :class="['copy-btn', { 'is-on': sleepActive }]"
                  :aria-label="sleepActive ? `Sleep timer: ${sleepText}` : 'Sleep timer'"
                  :title="sleepActive ? `Sleep timer: ${sleepText}` : 'Sleep timer'"
                >
                  <uiIcon name="moon" :size="16" />
                </button>
                <template #dropdown>
                  <el-dropdown-menu>
                    <el-dropdown-item v-for="minutes in [15, 30, 45, 60, 90]" :key="minutes" :command="minutes">{{ minutes }} 分鐘後停止</el-dropdown-item>
                    <el-dropdown-item command="custom">自訂時間…</el-dropdown-item>
                    <el-dropdown-item command="afterSong">播完這首後停止</el-dropdown-item>
                    <el-dropdown-item v-if="sleepActive" command="cancel" divided>取消睡眠定時</el-dropdown-item>
                  </el-dropdown-menu>
                </template>
              </el-dropdown>
              <!-- 加入 YouTube 播放清單；電台播放時亮起，方便收藏喜歡的歌 -->
              <button
                v-if="!audioTrack"
                :class="['copy-btn', { 'is-on': radioSeed }]"
                aria-label="Add this song to a YouTube playlist"
                title="加入 YouTube 播放清單"
                @click="addToPlaylist(currentItem)"
              >
                <uiIcon name="listPlus" :size="16" />
              </button>
              <el-dropdown v-if="!audioTrack" trigger="click" @command="onMoreCommand">
                <button class="copy-btn" aria-label="More options" title="更多">
                  <uiIcon name="more" :size="16" />
                </button>
                <template #dropdown>
                  <el-dropdown-menu>
                    <el-dropdown-item command="radio">以這首開電台</el-dropdown-item>
                    <el-dropdown-item v-if="radioSeed" command="stopRadio">關閉電台</el-dropdown-item>
                    <el-dropdown-item command="add">加入 YouTube 播放清單</el-dropdown-item>
                    <el-dropdown-item command="hide" divided>{{ hiddenIds.has(videoId) ? '恢復播放這首' : '不想聽這首' }}</el-dropdown-item>
                  </el-dropdown-menu>
                </template>
              </el-dropdown>
              </div>
            </div>
            <h2 class="mt-1.5 text-lg sm:text-xl font-bold text-white leading-snug line-clamp-2 select-text" :title="title">{{ title }}</h2>
            <!-- 睡眠定時、跳過片段的狀態 -->
            <div v-if="radioSeed || sleepActive || activeSegments.length" class="mt-2 flex flex-wrap gap-2">
              <span v-if="radioSeed" class="status-chip max-w-full" :title="`「${radioSeed.snippet.title}」電台：接下來一直播放相似的歌`">
                <uiIcon name="radio" :size="13" class="shrink-0" />
                <span class="truncate">「{{ radioSeed.snippet.title }}」電台</span>
                <button class="status-chip-x" aria-label="Stop radio" @click="stopRadio(true)"><uiIcon name="x" :size="12" /></button>
              </span>
              <span v-if="sleepActive" class="status-chip">
                <uiIcon name="moon" :size="13" />
                <span class="tabular-nums">{{ sleepText }}</span>
                <button class="status-chip-x" aria-label="Cancel sleep timer" @click="cancelSleep(true)"><uiIcon name="x" :size="12" /></button>
              </span>
              <span v-if="activeSegments.length" class="status-chip" :title="activeSegments.map((s) => `${formatClock(s.start)}–${formatClock(s.end)} ${segmentLabel(s.category)}`).join('\n')">
                <uiIcon name="scissors" :size="13" />
                會跳過 {{ activeSegments.length }} 段非音樂片段
              </span>
            </div>
          </div>

          <div class="flex flex-col items-center gap-4">
            <!-- 上一首 / 播放 / 下一首 -->
            <div class="flex items-center gap-5">
              <button class="transport-btn" title="Previous (W)" aria-label="Previous song" @click="changeToPrev">
                <uiIcon name="prev" :size="20" />
              </button>
              <button
                :class="['play-btn', { 'is-playing': isPlaying }]"
                :title="isPlaying ? 'Pause (Space)' : 'Play (Space)'"
                :aria-label="isPlaying ? 'Pause' : 'Play'"
                @click="isPlaying ? pauseVideo() : playVideo()"
              >
                <uiIcon :name="isPlaying ? 'pause' : 'play'" :size="28" />
              </button>
              <button class="transport-btn" title="Next (S)" aria-label="Next song" @click="changeToNext">
                <uiIcon name="next" :size="20" />
              </button>
            </div>

            <!-- 播放順序、在清單裡找歌 -->
            <div class="w-full flex flex-wrap items-center justify-between gap-3">
              <div class="flex items-center gap-2">
              <div class="mode-toggle" role="radiogroup" aria-label="Play order">
                <button
                  role="radio"
                  :aria-checked="!isShuffled"
                  :class="['mode-option', { 'is-active': !isShuffled }]"
                  :disabled="snippetData.length === 0"
                  title="Play in playlist order"
                  @click="setOrderPlay"
                >
                  <uiIcon name="ordered" :size="16" /> <span>Order</span>
                </button>
                <button
                  role="radio"
                  :aria-checked="isShuffled"
                  :class="['mode-option', { 'is-active': isShuffled }]"
                  :disabled="!useYoutubeData.isLoaded || snippetData.length === 0"
                  title="Shuffle the playlist"
                  @click="setRandomPlay"
                >
                  <uiIcon name="shuffle" :size="16" /> <span>Shuffle</span>
                </button>
              </div>
              <!-- 聰明隨機：依播放記錄加權 -->
              <button
                :class="['chip-btn !w-9 !px-0 justify-center', { 'is-on': settings.smartShuffle }]"
                :title="settings.smartShuffle ? 'Smart shuffle on: recently played songs come later, often-skipped songs less often' : 'Smart shuffle off'"
                :aria-label="settings.smartShuffle ? 'Turn smart shuffle off' : 'Turn smart shuffle on'"
                :aria-pressed="settings.smartShuffle"
                @click="toggleSmartShuffle"
              >
                <uiIcon name="sparkles" :size="16" />
              </button>
              <!-- 跳過 MV 的劇情、對白、業配（SponsorBlock） -->
              <button
                :class="['chip-btn !w-9 !px-0 justify-center', { 'is-on': settings.skipSegments }]"
                :title="settings.skipSegments ? 'Skipping non-music parts (SponsorBlock)' : 'Not skipping non-music parts'"
                :aria-label="settings.skipSegments ? 'Stop skipping non-music parts' : 'Skip non-music parts'"
                :aria-pressed="settings.skipSegments"
                @click="settings.skipSegments = !settings.skipSegments"
              >
                <uiIcon name="scissors" :size="16" />
              </button>
              <!-- 循環模式：清單循環 → 單曲循環 → 不循環 -->
              <button
                :class="['chip-btn !w-9 !px-0 justify-center', { 'is-on': settings.repeatMode !== 'off' }]"
                :title="repeatLabel"
                :aria-label="repeatLabel"
                @click="cycleRepeat"
              >
                <uiIcon :name="repeatIcon" :size="16" />
              </button>
              </div>
              <button class="chip-btn" :disabled="snippetData.length === 0" title="Find a song in this playlist" @click="showSearching(true)">
                <uiIcon name="search" :size="16" /> <span>Find in list</span>
              </button>
            </div>
          </div>

          <!-- 音量、影片透明度 -->
          <div class="grid grid-cols-1 xl:grid-cols-2 gap-x-6 gap-y-3 pt-3 border-t border-white/5">
            <div class="slider-row">
              <button
                type="button"
                class="slider-icon"
                :aria-label="Number(volumeRange) === 0 ? 'Unmute' : 'Mute'"
                @click="toggleMute"
              >
                <uiIcon :name="Number(volumeRange) === 0 ? 'mute' : 'volume'" :size="18" />
              </button>
              <input v-model="volumeRange" @input="handleVolumeChange" type="range" min="0" max="100" class="flex-1" aria-label="Volume">
              <span class="slider-value">{{ volumeRange }}%</span>
            </div>
            <div class="slider-row" title="Dim the video">
              <span class="slider-icon" aria-hidden="true"><uiIcon name="eye" :size="18" /></span>
              <input v-model="playerOpacity" type="range" min="0" max="1" step="0.01" class="flex-1" aria-label="Video opacity">
              <span class="slider-value">{{ Math.round(playerOpacity * 100) }}%</span>
            </div>
          </div>
        </div>

        <lyricsPanel
          v-if="isPrepare && settings.showLyrics && !audioTrack"
          :video-id="videoId"
          :title="title"
          :position="position"
          :duration="durationSec"
          @seek="seekToTime"
        />
      </div>
    </section>

    <!-- Playlist Section (Desktop Side Panel / Mobile Slide-Over Drawer) -->
    <aside
      id="playlistScrollContainer"
      :class="[
        'fixed inset-y-0 right-0 w-full max-w-sm glass-panel z-40 lg:static lg:max-w-none lg:w-[340px] xl:w-[400px] lg:shrink-0 lg:bg-transparent lg:border-none lg:translate-x-0 lg:backdrop-blur-none lg:shadow-none transition-transform duration-300 flex flex-col',
        isMobilePlaylistOpen ? 'translate-x-0 shadow-2xl' : 'translate-x-full'
      ]"
      aria-label="Playlist"
    >
      <div class="p-4 lg:p-0 h-full flex flex-col">
        <div class="flex items-center gap-2 mb-4 shrink-0">
          <div class="panel-tabs" role="tablist" aria-label="Playlist panel">
            <button
              v-for="tab in panelTabs"
              :key="tab.key"
              role="tab"
              :aria-selected="activeTab === tab.key"
              :class="['panel-tab', { 'is-active': activeTab === tab.key }]"
              @click="selectTab(tab.key)"
            >
              {{ tab.label }}
              <span v-if="tab.key === 'queue'" class="panel-tab-count tabular-nums">
                {{ useYoutubeData.isFetching ? useYoutubeData.fetchedCount : snippetData.length }}
              </span>
            </button>
          </div>

          <!-- Mobile Close Button for Playlist Drawer -->
          <button
            @click="isMobilePlaylistOpen = false"
            class="lg:hidden w-10 h-10 shrink-0 flex items-center justify-center rounded-xl bg-white/5 hover:bg-white/10 text-gray-300 hover:text-white transition-colors"
            aria-label="Close playlist"
          >
            <el-icon size="18"><Close /></el-icon>
          </button>
        </div>

        <template v-if="activeTab === 'queue'">
          <div v-if="useYoutubeData.isFetching && snippetData.length === 0" class="flex-1 flex flex-col items-center justify-center py-20 text-gray-400 gap-3">
            <el-icon class="is-loading text-4xl text-indigo-400"><Loading /></el-icon>
            <p class="text-sm font-semibold text-gray-300">Fetching videos…</p>
            <p class="text-xs text-indigo-300 font-mono tabular-nums">
              {{ useYoutubeData.fetchedCount }} {{ useYoutubeData.totalCount ? `/ ${useYoutubeData.totalCount}` : 'items' }}
            </p>
          </div>
          <div v-else-if="snippetData.length === 0" class="flex-1 flex flex-col items-center justify-center py-20 px-6 text-center gap-2">
            <uiIcon name="list" :size="32" class="text-gray-600" />
            <p class="text-sm font-semibold text-gray-300">This list is empty</p>
            <p class="text-xs text-gray-500">Load a playlist to see its songs here.</p>
          </div>
          <!-- 接下來播放：插隊的歌，播完接回清單原本的位置 -->
          <div v-if="upNext.length > 0" class="up-next shrink-0 mb-3">
            <div class="flex items-center justify-between px-1 mb-2">
              <p class="text-[11px] font-bold uppercase tracking-[0.16em] text-indigo-300 min-w-0 truncate">
                Up next <span class="text-gray-500 tabular-nums">· {{ upNext.length }}</span>
                <span v-if="radioSeed" class="normal-case tracking-normal font-semibold text-gray-400"> · 電台</span>
              </p>
              <div class="flex items-center gap-3 shrink-0">
                <button v-if="radioSeed" class="text-[11px] font-semibold text-gray-400 hover:text-white" @click="stopRadio(true)">Stop radio</button>
                <button class="text-[11px] font-semibold text-gray-400 hover:text-white" @click="clearUpNext">Clear</button>
              </div>
            </div>
            <ol class="up-next-list">
              <li v-for="(item, index) in upNext" :key="`${item.id}-${index}`" class="up-next-item">
                <button class="flex items-center gap-2 min-w-0 flex-1 text-left" :title="`Play ${item.snippet.title} now`" @click="playFromUpNext(index)">
                  <span class="w-5 text-[11px] text-gray-500 tabular-nums text-right shrink-0">{{ index + 1 }}</span>
                  <img :src="item.snippet.thumbnails.medium.url" alt="" class="w-12 h-7 rounded object-cover shrink-0 bg-white/5">
                  <span class="text-xs font-semibold text-gray-100 truncate">{{ item.snippet.title }}</span>
                </button>
                <button class="mini-icon" title="加入 YouTube 播放清單" :aria-label="`Add ${item.snippet.title} to a YouTube playlist`" @click="addToPlaylist(item)"><uiIcon name="listPlus" :size="14" /></button>
                <button class="mini-icon" :disabled="index === 0" aria-label="Move up" @click="moveUpNext(index, -1)"><uiIcon name="arrowUp" :size="14" /></button>
                <button class="mini-icon" :disabled="index === upNext.length - 1" aria-label="Move down" @click="moveUpNext(index, 1)"><uiIcon name="arrowDown" :size="14" /></button>
                <button class="mini-icon hover:!text-red-300" aria-label="Remove from up next" @click="removeUpNext(index)"><uiIcon name="x" :size="14" /></button>
              </li>
            </ol>
          </div>
          <virtualList
            v-if="snippetData.length > 0"
            ref="scrollRef"
            class="flex-1 min-h-0"
            container-class="virtual-list flex-1 -mx-2 px-2"
            max-height="calc(100vh - 150px)"
            :items="snippetData"
            :item-height="96"
            :item-key="getQueueItemKey"
          >
            <template #default="{ item, index }">
              <div class="pb-2">
                <div
                  role="button"
                  tabindex="0"
                  :aria-current="clickIndex === index ? 'true' : undefined"
                  @click="loadVideo(item, index)"
                  @keydown.enter.self="loadVideo(item, index)"
                  :class="[
                    'queue-item group',
                    clickIndex === index ? 'is-playing' : ''
                  ]"
                >
                  <div class="relative w-[104px] h-[58px] flex-shrink-0 rounded-lg overflow-hidden bg-white/5">
                    <img
                      :src="item.snippet.thumbnails.medium.url"
                      alt=""
                      loading="lazy"
                      decoding="async"
                      class="w-full h-full object-cover"
                    >
                    <div v-if="clickIndex === index" class="absolute inset-0 bg-black/[0.55] flex items-center justify-center" aria-hidden="true">
                      <span :class="['eq', { 'is-paused': !isPlaying }]"><i></i><i></i><i></i></span>
                    </div>
                  </div>

                  <div class="flex flex-col justify-center min-w-0 flex-1">
                    <p :class="['text-[13px] font-semibold leading-snug line-clamp-2', clickIndex === index ? 'text-indigo-200' : 'text-gray-100']">
                      {{ item.snippet.title }}
                    </p>
                    <p class="text-[11px] text-gray-500 mt-1 tabular-nums">
                      #{{ index + 1 }}
                      <span v-if="upNextIds.has(item.id)" class="ml-1.5 px-1.5 py-px rounded bg-indigo-500/20 text-indigo-200 font-semibold">Up next</span>
                      <span v-if="hiddenIds.has(item.snippet.resourceId.videoId)" class="ml-1.5 px-1.5 py-px rounded bg-white/10 text-gray-400 font-semibold" title="不會自動播放，自己點還是可以播">不想聽</span>
                    </p>
                  </div>

                  <div class="item-actions grid grid-cols-2 content-center gap-1.5">
                    <button
                      @click.stop="playNext(item)"
                      class="item-action"
                      :aria-label="`Play ${item.snippet.title} next`"
                      title="Play next"
                    >
                      <uiIcon name="playNext" :size="14" />
                    </button>
                    <button
                      @click.stop="downloadMp3(item)"
                      :class="['item-action', isDownloadingVideo(item.snippet.resourceId.videoId) ? 'is-busy' : '']"
                      :aria-label="`Download ${item.snippet.title}`"
                      title="Download MP3"
                    >
                      <el-icon size="14" v-if="!isDownloadingVideo(item.snippet.resourceId.videoId)"><Download /></el-icon>
                      <el-icon size="14" v-else class="is-loading"><Loading /></el-icon>
                    </button>
                    <button
                      @click.stop="toggleHidden(item)"
                      :class="['item-action', { 'is-on': hiddenIds.has(item.snippet.resourceId.videoId) }]"
                      :aria-label="hiddenIds.has(item.snippet.resourceId.videoId) ? `Play ${item.snippet.title} automatically again` : `Don't play ${item.snippet.title} automatically`"
                      :title="hiddenIds.has(item.snippet.resourceId.videoId) ? '恢復播放這首' : '不想聽這首（不會自動播放，不會從 YouTube 刪除）'"
                    >
                      <uiIcon name="eyeOff" :size="14" />
                    </button>
                    <button
                      @click.stop="deleteVideo(item.id)"
                      class="item-action is-danger"
                      :aria-label="`Remove ${item.snippet.title} from playlist`"
                      title="Remove from YouTube playlist"
                    >
                      <el-icon size="14"><Delete /></el-icon>
                    </button>
                  </div>
                </div>
              </div>
            </template>
          </virtualList>
        </template>

        <template v-else-if="activeTab === 'discovery'">
          <similarSongs
            :title="audioTrack ? '' : title"
            :video-id="videoId"
            :songs="snippetData"
            :active="activeTab === 'discovery'"
            @playSong="playSongFromList"
            @playVideo="(item) => loadVideo(item, -1)"
            @playNext="playNext"
          />
        </template>

        <!-- 第一次打開才載入，之後切換分頁保留搜尋結果 -->
        <genreExplore
          v-if="genresVisited"
          v-show="activeTab === 'genres'"
          :playing-id="audioTrack?.id ?? ''"
          @playTracks="playExploreTracks"
        />

        <youtubeSearch
          v-if="searchVisited"
          v-show="activeTab === 'search'"
          :query="searchQuery"
          :playing-video-id="audioTrack ? '' : videoId"
          show-play-next
          @loadVideo="loadVideo"
          @playNext="playNext"
        />
      </div>
    </aside>

    <!-- Mobile Playlist Backdrop Overlay -->
    <transition name="fade">
      <div
        v-if="isMobilePlaylistOpen"
        @click="isMobilePlaylistOpen = false"
        class="fixed inset-0 bg-black/70 backdrop-blur-sm z-30 lg:hidden"
      ></div>
    </transition>

    <searchCard v-if="isSearching" @handleClose="showSearching(false)" @loadVideo="loadVideo" :dataArr="snippetData" />
    <addToPlaylistDialog ref="addDialog" />

    <!-- 手機版：打開清單的按鈕 -->
    <button
      v-show="!isMobilePlaylistOpen"
      @click="isMobilePlaylistOpen = true"
      class="mobile-list-btn lg:hidden"
      aria-label="Open playlist"
    >
      <uiIcon name="list" :size="18" />
      <span>List</span>
      <span v-if="snippetData.length" class="text-indigo-200/80 tabular-nums">{{ snippetData.length }}</span>
    </button>

    <!-- 在其他頁時的迷你播放列：音樂繼續播，可以控制或回到播放頁 -->
    <Teleport to="body">
      <transition name="mini">
        <div v-if="showMiniPlayer" class="mini-player" role="region" aria-label="Now playing">
          <button class="flex items-center gap-3 min-w-0 flex-1 text-left rounded-xl" @click="router.push('/player')" title="Open player">
            <img :src="nowPlayingCover" alt="" class="w-11 h-11 rounded-lg object-cover bg-white/5 shrink-0">
            <span class="min-w-0">
              <span class="block text-[10px] font-bold uppercase tracking-[0.16em] text-indigo-300">{{ isPlaying ? 'Now playing' : 'Paused' }}</span>
              <span class="block text-sm font-semibold text-white truncate">{{ title }}</span>
            </span>
          </button>
          <button class="mini-btn" aria-label="Previous song" @click="changeToPrev"><uiIcon name="prev" :size="16" /></button>
          <button :class="['mini-btn is-main', { 'is-playing': isPlaying }]" :aria-label="isPlaying ? 'Pause' : 'Play'" @click="isPlaying ? pauseVideo() : playVideo()">
            <uiIcon :name="isPlaying ? 'pause' : 'play'" :size="18" />
          </button>
          <button class="mini-btn" aria-label="Next song" @click="changeToNext"><uiIcon name="next" :size="16" /></button>
        </div>
      </transition>
    </Teleport>
  </div>
</template>

<script setup>
import { useYoutubeDataStore, usePlaylistStore, useUserStore, useSettingsStore } from '../stores'
import { registerPlayer } from '../utils/playerBus'
import { loadSession, saveSession, loadUpNext, saveUpNext, compactItem } from '../utils/playbackSession'
import { tracker, smartShuffle } from '../utils/playHistory'
import { recordFailure } from '../utils/failedVideos'
import { hiddenIds, isHidden, hideSong, unhideSong } from '../utils/hiddenSongs'
import { relatedTo, toRadioItem } from '../utils/relatedSongs'
import addToPlaylistDialog from '../components/addToPlaylistDialog.vue'
import { ref, computed, nextTick, onBeforeUnmount, onMounted, watch, defineAsyncComponent } from 'vue'
import youtubePlayer from '../components/youtubePlayer.vue'
import audioPlayer from '../components/audioPlayer.vue'
import { useRoute, useRouter } from 'vue-router'
import uiIcon from '../components/uiIcon.vue'
import { segmentsFor, segmentLabel } from '../utils/sponsorBlock'
import { createMediaSession } from '../utils/mediaSession'
import { ElMessageBox, ElMessage } from 'element-plus'
import 'element-plus/es/components/message-box/style/css'
import virtualList from '../components/virtualList.vue'
import { downloadMp3, isDownloadingVideo } from '../utils/downloadMp3'
import { requestYoutubeToken } from '../utils/youtubeAuth'
import { Download, Close, Loading, Delete } from '@element-plus/icons-vue'
import 'element-plus/es/components/message/style/css'

// 用到才載入的面板（歌詞、相似歌曲、Genres、YouTube 搜尋、清單內搜尋），首頁開啟時少下載一些程式
const lyricsPanel = defineAsyncComponent(() => import('../components/lyricsPanel.vue'))
const similarSongs = defineAsyncComponent(() => import('../components/similarSongs.vue'))
const genreExplore = defineAsyncComponent(() => import('../components/genreExplore.vue'))
const youtubeSearch = defineAsyncComponent(() => import('../components/youtubeSearch.vue'))
const searchCard = defineAsyncComponent(() => import('../components/searchCard.vue'))

const props = defineProps({
  // 目前是不是在播放頁；在其他頁時播放頁只是隱藏，音樂繼續播
  active: { type: Boolean, default: true }
})

// 迷你播放列出現時通知外層，讓其他頁底部留出空間不被擋住
const emit = defineEmits(['miniPlayerChange'])

const useYoutubeData = useYoutubeDataStore()
const usePlaylist = usePlaylistStore()
const userStore = useUserStore()
const settings = useSettingsStore()

// 接下來播放（插隊）：播完目前這首先播這些，播完再接回清單原本的位置
const upNext = ref([])
const upNextIds = computed(() => new Set(upNext.value.map((item) => item.id)))

const playNext = (item) => {
  upNext.value = [...upNext.value, item]
  ElMessage.success(`下一首播放：${item.snippet.title}`)
}

const moveUpNext = (index, step) => {
  const list = [...upNext.value]
  const [item] = list.splice(index, 1)
  list.splice(index + step, 0, item)
  upNext.value = list
}

const removeUpNext = (index) => {
  upNext.value = upNext.value.filter((_, i) => i !== index)
}

const clearUpNext = () => {
  upNext.value = []
}

// 相似歌曲分頁點了目前清單裡的歌：照清單位置播，之後接著往下
const playSongFromList = (song) => {
  const index = snippetData.value.indexOf(song)
  loadVideo(song, index)
}

const playFromUpNext = (index) => {
  const item = upNext.value[index]
  removeUpNext(index)
  keepRadio = true
  loadVideo(item, -1)
}

// 循環模式
const repeatIcon = computed(() => ({ all: 'repeat', one: 'repeatOne', off: 'repeatOff' })[settings.repeatMode])
const repeatLabel = computed(() => ({
  all: 'Repeat playlist',
  one: 'Repeat this song',
  off: 'No repeat (stop after the last song)'
})[settings.repeatMode])
const cycleRepeat = () => settings.cycleRepeatMode()

// 重開網頁時從上次的秒數開始；只用在接下來這次載入
const startAt = ref(0)
let pendingStart = 0

const snippetData = ref([])
// 播放器回報音量之前先當作 100，避免還沒開始播就按靜音時被當成「取消靜音」
const volumeRange = ref(100)
// 最近一次在這個網頁改音量的時間：YouTube 回報的音量會慢一點才更新，剛改完不要被舊的值蓋回去
let volumeChangedAt = 0
const title = ref('')
const videoId = ref('')
const id = ref(0)
const isPrepare = ref(false)
const isPlaying = ref(false)
const playerRef = ref(null)
const playerContainerRef = ref(null)
const scrollRef = ref(null)
const clickIndex = ref(-1)
let timeOut = null
const next = ref({
  prevItem: null,
  prevIndex: -1,
  nextItem: null,
  nextIndex: -1
})
const isSearching = ref(false)
const playerOpacity = ref(1)
const playerState = ref(-1) // -1: unstarted, 1: playing, 2: paused, 3: buffering
const activeTab = ref('queue')
const isMobilePlaylistOpen = ref(false)
const isShuffled = ref(false)
// 目前清單（snippetData）是哪個 YouTube 播放清單；伺服器存的清單為空字串
const queuePlaylistId = ref('')

// 正在播放的非 YouTube 歌曲（Genres 分頁的 Audius 歌曲）；播 YouTube 影片時為 null
const audioTrack = ref(null)
// 從 Genres 分頁開始播放時的清單，上一首／下一首在這個清單裡移動
const exploreQueue = ref([])
const exploreIndex = ref(-1)
const genresVisited = ref(false)
// 最近一次的音量，換播放器時沿用
const lastVolume = ref(100)

// 網址上的 ?q=（從動畫 OP/ED 頁點歌曲過來）會直接打開搜尋分頁並搜尋
const route = useRoute()
const router = useRouter()
const searchVisited = ref(false)
const searchQuery = ref('')

const openSearch = () => {
  searchVisited.value = true
  activeTab.value = 'search'
}

const openSearchFromRoute = () => {
  const text = typeof route.query.q === 'string' ? route.query.q.trim() : ''
  if (!text) return
  searchQuery.value = text
  openSearch()
  // 手機版清單是側邊抽屜，要一起打開才看得到結果
  isMobilePlaylistOpen.value = true
}

const openGenres = () => {
  genresVisited.value = true
  activeTab.value = 'genres'
}

const panelTabs = [
  { key: 'queue', label: 'List' },
  { key: 'discovery', label: 'Similar' },
  { key: 'genres', label: 'Genres' },
  { key: 'search', label: 'Search' }
]

const selectTab = (key) => {
  if (key === 'genres') return openGenres()
  if (key === 'search') return openSearch()
  activeTab.value = key
}

// 「第 3 / 120 首」之類的位置說明
const queuePositionLabel = computed(() => {
  if (audioTrack.value && exploreQueue.value.length > 0) {
    return `Genres ${exploreIndex.value + 1} / ${exploreQueue.value.length}`
  }
  if (clickIndex.value >= 0) return `${clickIndex.value + 1} / ${snippetData.value.length}`
  return ''
})

const nowPlayingCover = computed(() => audioTrack.value?.cover ||
  (videoId.value ? `https://i.ytimg.com/vi/${videoId.value}/mqdefault.jpg` : ''))

const playFromStart = () => loadVideo(snippetData.value[0], 0)

// 複製目前的歌名；Clipboard API 不能用或被拒絕時（非 https、嵌入的頁面）改用舊的 execCommand
const copied = ref(false)
let copiedTimer = null
const copyWithExecCommand = (text) => {
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.style.position = 'fixed'
  area.style.opacity = '0'
  document.body.appendChild(area)
  area.select()
  const ok = document.execCommand('copy')
  document.body.removeChild(area)
  if (!ok) throw new Error('execCommand copy failed')
}
const copyTitle = async () => {
  const text = title.value
  if (!text) return
  try {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      copyWithExecCommand(text)
    }
    copied.value = true
    clearTimeout(copiedTimer)
    copiedTimer = setTimeout(() => { copied.value = false }, 1500)
    ElMessage.success('已複製歌名')
  } catch (error) {
    console.log('copy title failed', error)
    ElMessage.error('複製失敗，請直接選取歌名複製')
  }
}

const showMiniPlayer = computed(() => !props.active && isPrepare.value)
watch(showMiniPlayer, (visible) => emit('miniPlayerChange', visible), { immediate: true })

// 離開播放頁時收起手機版清單抽屜
watch(() => props.active, (active) => {
  if (!active) isMobilePlaylistOpen.value = false
})

const playExploreTracks = (tracks, index) => {
  exploreQueue.value = tracks
  exploreIndex.value = index
  loadVideo(tracks[index], -1)
}

// 這次換歌是不是自動的（播完、無法播放）；手動換歌才可能記為「跳過」
let nextChangeIsAuto = false
// 這次換歌是「下一首播放」輪到的歌，不要關掉電台
let keepRadio = false

const loadVideo = async (item, index) => {
  if (!item) return
  clearTimeout(timeOut)
  unstartedRetried = false
  tracker.end(!nextChangeIsAuto)
  nextChangeIsAuto = false
  // 自己點了別的歌（不是電台排的、也不是「下一首播放」輪到的）就關掉電台
  if (radioSeed.value && !item.radio && !keepRadio) stopRadio()
  keepRadio = false
  const isAudio = item.source === 'audius'
  if (!isAudio) exploreQueue.value = []
  audioTrack.value = isAudio ? item : null
  startAt.value = pendingStart
  pendingStart = 0
  position.value = startAt.value
  durationSec.value = 0
  currentItem.value = item
  id.value = index
  title.value = isAudio && item.artist ? `${item.snippet.title} — ${item.artist}` : item.snippet.title
  isPrepare.value = true
  videoId.value = item.snippet.resourceId.videoId
  tracker.start(isAudio ? null : videoId.value, item.snippet.title)
  loadSegments(isAudio ? '' : videoId.value)
  if (radioSeed.value && item.radio) topUpRadio(item)

  if (index !== -1) {
    changeIsPlayingItemBg(index)
    modifyListItemPos(index)
    next.value.prevIndex = index - 1
    next.value.prevItem = snippetData.value[index - 1]
    next.value.nextIndex = index + 1
    next.value.nextItem = snippetData.value[index + 1]
  } else {
    // Standalone playback from recommendations
    clickIndex.value = -1 // Deselect from queue
    // Leave next/prev as they are or reset them?
    // Usually better to leave them so 'Next' still plays from the original queue if user wants.
  }
  persistSession()
}

const changeIsPlayingItemBg = (newIndex) => {
  clickIndex.value = newIndex
  useYoutubeData.latestIndex = newIndex
}

// 清單可能剛換成新資料還沒畫出來，等下一個 tick 再捲
const modifyListItemPos = (index) => {
  nextTick(() => scrollRef.value?.scrollToIndex(index))
}

const showSearching = (state) => {
  isSearching.value = state === true
}

// 在 Genres 的清單裡往前或往後一首，到底就繞回另一端
const stepExplore = (step) => {
  const length = exploreQueue.value.length
  exploreIndex.value = (exploreIndex.value + step + length) % length
  loadVideo(exploreQueue.value[exploreIndex.value], -1)
}

// 下一首：先播「接下來播放」，再回到清單。auto 表示是歌曲播完自動換的，
// 「不循環」模式下播完清單最後一首就停；按下一首按鈕則一律往下。
// 「不想聽這首」的歌不會自動播到（自己點還是可以播）
// 清單播完（不循環）或單獨播一首歌播完時，開著「自動播放相似歌曲」就接著開電台
const advance = (auto) => {
  nextChangeIsAuto = auto
  while (upNext.value.length > 0) {
    const [item, ...rest] = upNext.value
    upNext.value = rest
    if (isHidden(item.snippet.resourceId.videoId)) continue
    keepRadio = true
    loadVideo(item, -1)
    return
  }
  if (audioTrack.value && exploreQueue.value.length > 0) return stepExplore(1)
  const songs = snippetData.value
  const playable = (index) => !isHidden(songs[index].snippet.resourceId.videoId)
  let nextIdx = Math.max(next.value.nextIndex, 0)
  while (nextIdx < songs.length && !playable(nextIdx)) nextIdx++
  const atEnd = nextIdx > songs.length - 1
  if (atEnd && (songs.length === 0 || (auto && settings.repeatMode === 'off'))) {
    if (settings.autoplayRadio && currentItem.value && !audioTrack.value) {
      continueWithRadio(currentItem.value)
      return
    }
    if (auto) {
      isPlaying.value = false
      ElMessage.info('已播完清單')
    }
    return
  }
  if (atEnd) {
    nextIdx = 0
    while (nextIdx < songs.length && !playable(nextIdx)) nextIdx++
    if (nextIdx >= songs.length) return
  }
  loadVideo(songs[nextIdx], nextIdx)
}

// ---- 電台：一直播放和某首歌相似的歌 ----
// 相似的歌來自 YouTube 的合輯（utils/relatedSongs.js），排在「下一首播放」，快播完時自動補
const radioSeed = ref(null)
const radioSeen = new Set()
let toppingUp = false
let radioRun = 0

const videoIdOf = (item) => item.snippet.resourceId.videoId

const moreRadioSongs = async (from) => {
  const songs = await relatedTo(videoIdOf(from))
  return songs
    .filter((song) => !isHidden(song.videoId) && !radioSeen.has(song.videoId))
    .slice(0, 25)
    .map((song) => {
      radioSeen.add(song.videoId)
      return toRadioItem(song)
    })
}

// play：馬上播這首（否則只排好相似的歌）。找不到相似的歌回傳 false
const startRadio = async (seed, { play = true, message } = {}) => {
  const run = ++radioRun
  radioSeen.clear()
  radioSeen.add(videoIdOf(seed))
  const loading = ElMessage({ message: `正在找和「${seed.snippet.title}」相似的歌…`, duration: 0 })
  let songs = []
  try {
    songs = await moreRadioSongs(seed)
  } finally {
    loading.close()
  }
  if (run !== radioRun) return false
  if (songs.length === 0) {
    ElMessage.warning(`找不到和「${seed.snippet.title}」相似的歌，請確認網路後再試`)
    return false
  }
  // 電台排的歌取代原本電台的歌；自己排的「下一首播放」留在電台的歌前面
  upNext.value = [...upNext.value.filter((item) => !item.radio), ...songs]
  radioSeed.value = { ...seed, radio: true }
  ElMessage.success(message || `已開啟「${seed.snippet.title}」電台`)
  if (play) loadVideo(radioSeed.value, -1)
  return true
}

const stopRadio = (notify = false) => {
  radioRun++
  radioSeed.value = null
  upNext.value = upNext.value.filter((item) => !item.radio)
  if (notify) ElMessage.info('已關閉電台，回到原本的清單')
}

// 電台的歌快播完時再補一批（從正在播的這首找）
const topUpRadio = async (from) => {
  if (!radioSeed.value || toppingUp || upNext.value.filter((item) => item.radio).length >= 5) return
  toppingUp = true
  const run = radioRun
  try {
    const songs = await moreRadioSongs(from)
    if (run === radioRun && radioSeed.value && songs.length) upNext.value = [...upNext.value, ...songs]
  } finally {
    toppingUp = false
  }
}

const continueWithRadio = async (from) => {
  const started = await startRadio(from, {
    play: false,
    message: `清單播完了，接著播放和「${from.snippet.title}」相似的歌`
  })
  if (started) advance(true)
  else isPlaying.value = false
}

// ---- 不想聽這首 ----
const hideItem = (item) => {
  const id = videoIdOf(item)
  hideSong({ videoId: id, title: item.snippet.title, thumbnail: item.snippet.thumbnails?.medium?.url || '' })
  upNext.value = upNext.value.filter((song) => videoIdOf(song) !== id)
  ElMessage.success(`之後不會自動播放「${item.snippet.title}」（可在「為你推薦」恢復）`)
  if (id === videoId.value && !audioTrack.value) advance(false)
}

const unhideItem = (item) => {
  unhideSong(videoIdOf(item))
  ElMessage.success(`「${item.snippet.title}」會再自動播放了`)
}

const toggleHidden = (item) => (isHidden(videoIdOf(item)) ? unhideItem(item) : hideItem(item))

// ---- 加入 YouTube 播放清單（正在播的歌、下一首播放裡的歌）----
const addDialog = ref(null)
const addToPlaylist = (item) => addDialog.value?.open({ ...item, id: videoIdOf(item) })

// 正在播的歌的「更多」選單
const onMoreCommand = (command) => {
  const item = currentItem.value
  if (!item) return
  if (command === 'radio') startRadio(item, { play: false })
  else if (command === 'stopRadio') stopRadio(true)
  else if (command === 'add') addToPlaylist(item)
  else if (command === 'hide') toggleHidden(item)
}

const changeToNext = () => advance(false)

// 歌曲播完：單曲循環就從頭再播，否則換下一首
const onEnded = () => {
  if (sleepAfterSong.value) {
    finishSleep()
    return
  }
  if (settings.repeatMode === 'one') {
    tracker.restart()
    playerRef.value?.seekTo(0)
    playerRef.value?.play()
    return
  }
  advance(true)
}

// 影片無法播放（已刪除、私人、禁止嵌入）：記下來給「清理失效影片」，直接跳下一首，單曲循環也跳過
const onPlayerError = (code) => {
  clearTimeout(timeOut)
  const item = currentItem.value
  if (item && !audioTrack.value) {
    const inList = clickIndex.value >= 0
    recordFailure({
      videoId: item.snippet.resourceId.videoId,
      title: item.snippet.title,
      itemId: inList ? item.id : null,
      playlistId: inList ? (item.sourceId || queuePlaylistId.value) : null,
      code
    })
  }
  autoSkip()
}

const changeToPrev = () => {
  if (audioTrack.value && exploreQueue.value.length > 0) return stepExplore(-1)
  const prevIdx = next.value.prevIndex < 0 ? snippetData.value.length - 1 : next.value.prevIndex
  loadVideo(snippetData.value[prevIdx], prevIdx)
}

const getPlayerState = (state) => {
  playerState.value = state.data
  // 同步在 YouTube 播放器裡直接調的音量；剛在這裡改過音量就以這裡為準
  if (Date.now() - volumeChangedAt > 1500 && fadeBase === null) {
    const reported = Number(state.target.getVolume())
    if (Number.isFinite(reported)) {
      volumeRange.value = reported
      lastVolume.value = reported
    }
  }
  clearTimeout(timeOut)
  if (state.data === 0) {
    onEnded()
  } else if (state.data === 1) {
    isPlaying.value = true
    autoSkipsInARow = 0
    autoplayBlockedShown = false
  } else if (state.data === 2) {
    isPlaying.value = false
    persistSession()
  } else if (state.data === -1) {
    timeOut = setTimeout(onStuckUnstarted, 2500)
  }
}

// ---- 影片一直停在「未開始」(-1) ----
// 這有兩種可能，要分開處理：
// 1. 瀏覽器擋了自動播放：使用者還沒在頁面上點過任何東西（例如剛打開網站、接續上次的歌），
//    或分頁是在背景打開的。這時影片沒有壞，跳下一首也一樣會被擋，以前會因此一路跳下去都不播。
//    → 停在這首，提示按播放鍵。
// 2. 影片真的載不起來：先再叫它播一次，還是不動才跳下一首。
// 另外連續自動跳過太多首（一首都沒播起來）就停下來，避免整個清單被跳完。
const MAX_AUTO_SKIPS = 6
let autoSkipsInARow = 0
let unstartedRetried = false
let autoplayBlockedShown = false

const autoplayBlocked = () => document.hidden || navigator.userActivation?.hasBeenActive === false

const showAutoplayBlocked = () => {
  isPlaying.value = false
  if (autoplayBlockedShown) return
  autoplayBlockedShown = true
  ElMessage.info({ message: '瀏覽器擋住了自動播放，按播放鍵就會開始', duration: 5000 })
}

// 自動跳下一首（影片無法播放時）；連續太多首就停
const autoSkip = () => {
  autoSkipsInARow++
  if (autoSkipsInARow > MAX_AUTO_SKIPS) {
    autoSkipsInARow = 0
    isPlaying.value = false
    ElMessage.warning(`連續 ${MAX_AUTO_SKIPS} 首都無法播放，已先停下來。請確認網路後按播放鍵再試`)
    return
  }
  advance(true)
}

const onStuckUnstarted = () => {
  if (playerState.value !== -1 || audioTrack.value) return
  if (autoplayBlocked()) {
    showAutoplayBlocked()
    return
  }
  if (!unstartedRetried) {
    unstartedRetried = true
    playVideo()
    timeOut = setTimeout(onStuckUnstarted, 3000)
    return
  }
  autoSkip()
}

// 背景分頁切回來時，被擋著的那首再試著播
const onVisibilityResume = () => {
  if (!document.hidden && playerState.value === -1 && currentItem.value && !audioTrack.value) playVideo()
}
document.addEventListener('visibilitychange', onVisibilityResume)

// 每 0.5 秒讀一次播放位置；播放記錄、歌詞、跳過片段、睡眠定時都靠它
const position = ref(0)
const durationSec = ref(0)
const currentItem = ref(null)
const tickHandlers = []
let lastSessionSave = 0
let tickBusy = false
const onTick = async () => {
  if (tickBusy || !isPlaying.value || !playerRef.value) return
  tickBusy = true
  try {
    position.value = Number(await playerRef.value.getCurrentTime()) || 0
    durationSec.value = Number(await playerRef.value.getDuration?.()) || durationSec.value
    for (const handler of tickHandlers) handler(0.5)
    if (Date.now() - lastSessionSave > 10000) persistSession()
  } finally {
    tickBusy = false
  }
}
const tickTimer = setInterval(onTick, 500)

// 顯示歌詞時更頻繁地讀位置，歌詞亮起的時間比較準
const lyricsTimer = setInterval(async () => {
  // 歌詞看不到時（在其他頁、分頁在背景）不用讀
  if (!settings.showLyrics || !props.active || document.hidden || !isPlaying.value || !playerRef.value || audioTrack.value) return
  position.value = Number(await playerRef.value.getCurrentTime()) || position.value
}, 250)

const seekToTime = (seconds) => {
  playerRef.value?.seekTo(seconds)
  position.value = seconds
}

const formatClock = (seconds) => {
  const s = Math.max(0, Math.round(seconds))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

// ---- 跳過非音樂片段（SponsorBlock）----
const segments = ref([])
const segmentsVideoId = ref('')
const activeSegments = computed(() => (settings.skipSegments && segmentsVideoId.value === videoId.value ? segments.value : []))
let announcedSegments = new Set()

const loadSegments = async (vid) => {
  segments.value = []
  segmentsVideoId.value = ''
  announcedSegments = new Set()
  if (!vid || !settings.skipSegments) return
  const found = await segmentsFor(vid)
  if (videoId.value !== vid) return
  segments.value = found
  segmentsVideoId.value = vid
}

watch(() => settings.skipSegments, (on) => {
  if (on && !audioTrack.value) loadSegments(videoId.value)
})

tickHandlers.push(() => {
  const list = activeSegments.value
  if (list.length === 0) return
  const time = position.value
  const segment = list.find((s) => time >= s.start && time < s.end - 0.5)
  if (!segment) return
  if (!announcedSegments.has(segment.start)) {
    announcedSegments.add(segment.start)
    ElMessage.info(`已跳過${segmentLabel(segment.category)}`)
  }
  // 片段一路到影片結尾：當作播完，直接接下一首（單曲循環、睡眠定時照常處理）
  if (durationSec.value > 0 && segment.end >= durationSec.value - 1) {
    onEnded()
  } else {
    seekToTime(segment.end)
  }
})

// ---- 睡眠定時器：時間到前 10 秒慢慢降低音量再暫停 ----
const sleepEndsAt = ref(0)
const sleepAfterSong = ref(false)
const sleepLeft = ref(0)
let fadeBase = null
const sleepActive = computed(() => sleepEndsAt.value > 0 || sleepAfterSong.value)
const sleepText = computed(() => (sleepAfterSong.value ? '播完這首後停止' : `${formatClock(sleepLeft.value)} 後停止`))

const restoreVolume = (volume) => {
  volumeChangedAt = Date.now()
  playerRef.value?.setVolume(volume)
  volumeRange.value = volume
  lastVolume.value = volume
}

const cancelSleep = (restore) => {
  if (restore && fadeBase !== null) restoreVolume(fadeBase)
  fadeBase = null
  sleepEndsAt.value = 0
  sleepAfterSong.value = false
}

const finishSleep = () => {
  const base = fadeBase
  cancelSleep(false)
  pauseVideo()
  // 暫停後把音量調回來，下次播放是原本的音量
  if (base !== null) setTimeout(() => restoreVolume(base), 400)
  ElMessage.info('睡眠定時器：已暫停播放')
}

const setSleepTimer = async (command) => {
  if (command === 'cancel') return cancelSleep(true)
  if (command === 'afterSong') {
    cancelSleep(true)
    sleepAfterSong.value = true
    ElMessage.success('播完這首後停止')
    return
  }
  let minutes = command
  if (command === 'custom') {
    try {
      const { value } = await ElMessageBox.prompt('幾分鐘後停止播放？', '睡眠定時器', {
        confirmButtonText: '開始',
        cancelButtonText: '取消',
        inputPattern: /^\d{1,3}$/,
        inputErrorMessage: '請輸入 1–999 的分鐘數',
        inputValue: '20'
      })
      minutes = Number(value)
    } catch {
      return
    }
  }
  if (!minutes) return
  cancelSleep(true)
  sleepEndsAt.value = Date.now() + minutes * 60000
  sleepLeft.value = minutes * 60
  ElMessage.success(`${minutes} 分鐘後停止播放`)
}

const sleepTimer = setInterval(() => {
  let left = null
  if (sleepEndsAt.value) {
    left = (sleepEndsAt.value - Date.now()) / 1000
  } else if (sleepAfterSong.value && durationSec.value > 0) {
    left = durationSec.value - position.value
  }
  if (left === null) return
  sleepLeft.value = Math.max(0, left)
  if (left <= 10 && isPlaying.value) {
    if (fadeBase === null) fadeBase = Number(volumeRange.value) || lastVolume.value || 100
    playerRef.value?.setVolume(Math.round(fadeBase * Math.max(left, 0) / 10))
  }
  if (sleepEndsAt.value && left <= 0) finishSleep()
}, 1000)
tickHandlers.push((seconds) => tracker.tick(seconds, durationSec.value))

// 記住目前的清單、歌曲、秒數與隨機順序
const persistSession = () => {
  lastSessionSave = Date.now()
  const item = currentItem.value
  if (!item || audioTrack.value) return
  saveSession({
    playlistId: queuePlaylistId.value,
    itemId: item.id,
    videoId: item.snippet.resourceId.videoId,
    // 不在清單裡的歌（電台、搜尋、下一首播放）：記下整首，重開網頁也能接著播這首
    item: clickIndex.value < 0 ? compactItem(item) : null,
    position: Math.floor(position.value),
    shuffled: isShuffled.value,
    order: isShuffled.value ? snippetData.value.map((song) => song.id) : null
  })
}

const onPageHide = () => {
  persistSession()
  clearTimeout(upNextSaveTimer)
  saveUpNext({ items: upNext.value, radioSeed: radioSeed.value })
}

const pauseVideo = () => {
  playerRef.value?.pause()
}

const playVideo = () => {
  playerRef.value?.play()
}

const seekTo = async (seconds) => {
  if (!playerRef.value) return
  let currentTime = await playerRef.value.getCurrentTime()
  currentTime += seconds
  playerRef.value.seekTo(currentTime)
}

// 方向鍵調音量：以畫面上的音量為基準（YouTube 回報的音量會慢一點更新，連按時會算錯）
const setVolume = (volume) => {
  if (!playerRef.value) return
  const currentVolume = Math.min(100, Math.max(0, Number(volumeRange.value) + volume))
  volumeChangedAt = Date.now()
  volumeRange.value = currentVolume
  lastVolume.value = currentVolume
  playerRef.value.setVolume(currentVolume)
}

const handleVolumeChange = () => {
  volumeChangedAt = Date.now()
  lastVolume.value = Number(volumeRange.value)
  playerRef.value?.setVolume(Number(volumeRange.value))
}

// 靜音／取消靜音，取消時回到靜音前的音量
let volumeBeforeMute = 100
const toggleMute = () => {
  if (Number(volumeRange.value) > 0) {
    volumeBeforeMute = Number(volumeRange.value)
    volumeRange.value = 0
  } else {
    volumeRange.value = volumeBeforeMute || 100
  }
  handleVolumeChange()
}

// 聰明隨機開著時依播放記錄加權，否則一般隨機
const shuffleInPlace = (arr) => {
  if (settings.smartShuffle) return smartShuffle(arr, (song) => song.snippet.resourceId.videoId)
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

// 切換聰明隨機；正在隨機播放就把接下來的歌重新排
const toggleSmartShuffle = () => {
  settings.smartShuffle = !settings.smartShuffle
  ElMessage.info(settings.smartShuffle ? '聰明隨機：已開啟' : '聰明隨機：已關閉')
  if (!isShuffled.value || clickIndex.value < 0) return
  const done = snippetData.value.slice(0, clickIndex.value + 1)
  const rest = shuffleInPlace(snippetData.value.slice(clickIndex.value + 1))
  snippetData.value = [...done, ...rest]
  relinkPlaying(snippetData.value[clickIndex.value].id)
}

// 隨機播放：正在播清單裡的歌時，這首留在第一個繼續播，其餘打亂；還沒播就打亂後從第一首開始
const setRandomPlay = () => {
  const current = clickIndex.value >= 0 ? snippetData.value[clickIndex.value] : null
  if (current) {
    const rest = snippetData.value.filter((_, index) => index !== clickIndex.value)
    snippetData.value = [current, ...shuffleInPlace(rest)]
    isShuffled.value = true
    relinkPlaying(current.id)
    modifyListItemPos(0)
    return
  }
  snippetData.value = shuffleInPlace([...snippetData.value])
  isShuffled.value = true
  loadVideo(snippetData.value[0], 0)
}

// 依序播放：回到清單原本的順序，正在播的歌不中斷，對到它在清單裡的位置
const setOrderPlay = () => {
  if (!isShuffled.value && clickIndex.value >= 0) return
  const current = clickIndex.value >= 0 ? snippetData.value[clickIndex.value] : null
  snippetData.value = [...useYoutubeData.snippetData]
  queuePlaylistId.value = useYoutubeData.currentPlaylistId
  isShuffled.value = false
  if (current) {
    relinkPlaying(current.id)
    if (clickIndex.value >= 0) modifyListItemPos(clickIndex.value)
    return
  }
  loadVideo(snippetData.value[0], 0)
}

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

const deleteVideo = async (id) => {
  if (!confirm('Delete this track from YouTube playlist?')) return
  if (!await ensureOauthToken()) return

  let result = await useYoutubeData.deleteItem(id)
  // 授權過期：重新授權一次再試
  if (result === 'unauthorized') {
    if (!await ensureOauthToken()) return
    result = await useYoutubeData.deleteItem(id)
  }
  if (result !== true) {
    ElMessage.error(result === 'unauthorized' ? '授權已過期，請重新連結 YouTube 帳號' : '刪除失敗，請稍後再試')
    return
  }
  removeFromQueue(id)
  ElMessage.success('已從 YouTube 播放清單刪除')
}

// 從播放佇列拿掉一首，正在播的歌、上一首、下一首維持正確的位置
const removeFromQueue = (itemId) => {
  const index = snippetData.value.findIndex((item) => item.id === itemId)
  upNext.value = upNext.value.filter((item) => item.id !== itemId)
  if (index === -1) return
  const playingIndex = clickIndex.value
  const playingItemId = playingIndex >= 0 ? snippetData.value[playingIndex]?.id : null
  snippetData.value.splice(index, 1)
  if (playingIndex < 0) {
    // 沒有在播清單裡的歌：下一首的位置跟著往前
    if (next.value.nextIndex > index) next.value.nextIndex -= 1
    return
  }
  if (index === playingIndex) {
    // 刪掉的是正在播的歌：繼續播完，下一首是補到這個位置的歌
    clickIndex.value = -1
    id.value = -1
    next.value.prevIndex = index - 1
    next.value.prevItem = snippetData.value[index - 1]
    next.value.nextIndex = index
    next.value.nextItem = snippetData.value[index]
    return
  }
  relinkPlaying(playingItemId)
}

// 正在輸入文字（網址、搜尋框、滑桿）時不要觸發快捷鍵
const isEditableTarget = (el) => el instanceof HTMLElement &&
  (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName))

const handleGlobalKeyDown = (e) => {
  if (!props.active || isSearching.value || !isPrepare.value) return
  if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || isEditableTarget(e.target)) return
  // 用實體按鍵位置（e.code）判斷：切到注音、日文等輸入法或其他鍵盤配置時快捷鍵一樣有效
  const key = e.code
  // 焦點在按鈕上時，空白鍵交給按鈕本身
  if (key === 'Space' && e.target instanceof HTMLElement && e.target.closest('button, [role="button"], a')) return
  // 按住不放時，換歌、靜音不要連續觸發
  if (e.repeat && ['KeyW', 'KeyS', 'KeyM', 'Space'].includes(key)) {
    if (key === 'Space') e.preventDefault()
    return
  }
  switch (key) {
    case 'KeyW':
      changeToPrev()
      break
    case 'KeyS':
      changeToNext()
      break
    case 'KeyA':
    case 'ArrowLeft':
      seekTo(-5)
      break
    case 'KeyD':
    case 'ArrowRight':
      seekTo(5)
      break
    case 'KeyM':
      toggleMute()
      break
    case 'Space':
      e.preventDefault()
      isPlaying.value ? pauseVideo() : playVideo()
      break
    case 'ArrowUp':
      e.preventDefault()
      setVolume(5)
      break
    case 'ArrowDown':
      e.preventDefault()
      setVolume(-5)
      break
  }
}

const getQueueItemKey = (item, index) => item?.id ?? `${item?.snippet?.resourceId?.videoId ?? 'video'}-${index}`

// 重開網頁：接續上次的歌、秒數與隨機順序；沒有記錄就從 latestIndex 開始
const resumeLatest = () => {
  const songs = [...useYoutubeData.snippetData]
  queuePlaylistId.value = useYoutubeData.currentPlaylistId
  isShuffled.value = false
  const session = loadSession()
  const sameList = session && session.playlistId === queuePlaylistId.value

  if (sameList && session.shuffled && Array.isArray(session.order)) {
    // 照上次的隨機順序排；之後才加進清單的歌放到最後
    const byId = new Map(songs.map((song) => [song.id, song]))
    const ordered = session.order.map((songId) => byId.get(songId)).filter(Boolean)
    const orderedIds = new Set(ordered.map((song) => song.id))
    snippetData.value = [...ordered, ...songs.filter((song) => !orderedIds.has(song.id))]
    isShuffled.value = true
  } else {
    snippetData.value = songs
  }
  if (snippetData.value.length === 0) return

  // 重開網頁接著播，不算是「自己點了別的歌」，電台不要關
  keepRadio = true
  const listIndex = Math.min(useYoutubeData.latestIndex || 0, snippetData.value.length - 1)
  // 上次播的是清單外的歌（電台、搜尋）：接著播那首，播完回到清單上次的位置
  if (sameList && session.item) {
    const item = compactItem(session.item)
    if (item) {
      pendingStart = Math.max(0, (session.position || 0) - 2)
      next.value.prevIndex = listIndex
      next.value.prevItem = snippetData.value[listIndex]
      next.value.nextIndex = listIndex + 1
      next.value.nextItem = snippetData.value[listIndex + 1]
      loadVideo(item, -1)
      return
    }
  }
  let index = -1
  if (sameList) {
    index = snippetData.value.findIndex((song) => song.id === session.itemId)
    if (index === -1) index = snippetData.value.findIndex((song) => song.snippet.resourceId.videoId === session.videoId)
  }
  if (index === -1) {
    index = listIndex
  } else {
    pendingStart = Math.max(0, (session.position || 0) - 2)
  }
  loadVideo(snippetData.value[index], index)
}

// 換成另一個清單：維持原本的行為，不自動播放，下一首從第一首開始
const replaceQueue = (playlistId) => {
  snippetData.value = [...useYoutubeData.snippetData]
  queuePlaylistId.value = playlistId
  isShuffled.value = false
  clickIndex.value = -1
  next.value.nextIndex = 0
  next.value.prevIndex = -1
  useYoutubeData.latestIndex = 0
}

// 清單內容換了但正在播的歌不中斷：重新對到正在播的那首，修正高亮與上下首
const relinkPlaying = (playingItemId) => {
  if (id.value === -1 || clickIndex.value === -1) return
  let playingIndex = snippetData.value.findIndex((item) => item.id === playingItemId)
  if (playingIndex === -1) {
    playingIndex = snippetData.value.findIndex((item) => item.snippet.resourceId.videoId === videoId.value)
  }
  clickIndex.value = playingIndex
  id.value = playingIndex
  if (playingIndex === -1) return
  useYoutubeData.latestIndex = playingIndex
  next.value.prevIndex = playingIndex - 1
  next.value.prevItem = snippetData.value[playingIndex - 1]
  next.value.nextIndex = playingIndex + 1
  next.value.nextItem = snippetData.value[playingIndex + 1]
}

const handleSync = ({ playlistId, mode, added }) => {
  const isSameQueue = playlistId === queuePlaylistId.value && snippetData.value.length > 0

  if (mode === 'resume') {
    isPrepare.value ? replaceQueue(playlistId) : resumeLatest()
    return
  }
  if (!isSameQueue) {
    replaceQueue(playlistId)
    return
  }

  const playingItemId = snippetData.value[clickIndex.value]?.id

  if (mode === 'update' && isShuffled.value) {
    // 隨機播放：新歌隨機插進目前這首之後，還沒播到的部分
    const arr = [...snippetData.value]
    const start = clickIndex.value + 1
    added.forEach((video) => {
      const at = start + Math.floor(Math.random() * (arr.length - start + 1))
      arr.splice(at, 0, video)
    })
    snippetData.value = arr
  } else {
    // 依序播放的更新，或同一個清單的完整載入：換成 store 的新順序
    snippetData.value = [...useYoutubeData.snippetData]
    isShuffled.value = false
  }
  relinkPlaying(playingItemId)
}

watch(() => route.query.q, openSearchFromRoute)

// 其他頁（播放記錄等）透過 playerBus 請播放頁播歌；在目前清單裡的歌接著清單播
const playFromAnywhere = (item) => {
  const index = snippetData.value.findIndex((song) => song.id === item.id ||
    song.snippet.resourceId.videoId === item.snippet.resourceId.videoId)
  loadVideo(index === -1 ? item : snippetData.value[index], index)
}

// ---- 系統媒體控制（媒體鍵、通知列、鎖定畫面）與分頁標題 ----
const mediaSession = createMediaSession({
  play: () => playVideo(),
  pause: () => pauseVideo(),
  previous: () => isPrepare.value && changeToPrev(),
  next: () => isPrepare.value && changeToNext(),
  seekBy: (seconds) => seekTo(seconds),
  seekTo: (seconds) => seekToTime(seconds)
})

watch([currentItem, audioTrack, () => useYoutubeData.currentListName, clickIndex], () => {
  const item = currentItem.value
  if (!isPrepare.value || !item) {
    mediaSession.setMetadata()
    return
  }
  if (audioTrack.value) {
    const cover = audioTrack.value.cover
    mediaSession.setMetadata({
      title: item.snippet.title,
      artist: audioTrack.value.artist || '',
      album: 'Genres',
      artwork: cover ? [{ src: cover, sizes: '480x480' }] : []
    })
    return
  }
  const vid = videoIdOf(item)
  mediaSession.setMetadata({
    title: item.snippet.title,
    artist: item.channelTitle || item.channel || '',
    album: clickIndex.value >= 0 ? useYoutubeData.currentListName : (radioSeed.value ? '電台' : ''),
    artwork: [
      { src: `https://i.ytimg.com/vi/${vid}/mqdefault.jpg`, sizes: '320x180', type: 'image/jpeg' },
      { src: `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`, sizes: '480x360', type: 'image/jpeg' }
    ]
  })
})
watch(isPlaying, (playing) => mediaSession.setPlaying(playing))
// 播 Audius 時頁面本身就有 <audio>，不需要無聲的 anchor
watch(audioTrack, (track) => mediaSession.setAnchorEnabled(!track), { immediate: true })
tickHandlers.push(() => mediaSession.setPosition({ duration: durationSec.value, position: position.value }))

// 分頁標題顯示正在播的歌，切到別的分頁也看得到
const baseTitle = document.title
watch([isPrepare, isPlaying, title], () => {
  document.title = isPrepare.value && title.value
    ? `${isPlaying.value ? '▶ ' : ''}${title.value} · YT Player`
    : baseTitle
}, { immediate: true })

// 接下來播放、電台：變動後存起來，重新整理網頁後接著用
const restoreUpNext = () => {
  const saved = loadUpNext()
  upNext.value = saved.items
  if (saved.radioSeed) {
    radioSeed.value = { ...saved.radioSeed, radio: true }
    radioSeen.add(videoIdOf(saved.radioSeed))
    saved.items.forEach((item) => radioSeen.add(videoIdOf(item)))
  }
}
restoreUpNext()

let upNextSaveTimer = null
watch([upNext, radioSeed], () => {
  clearTimeout(upNextSaveTimer)
  upNextSaveTimer = setTimeout(() => saveUpNext({ items: upNext.value, radioSeed: radioSeed.value }), 300)
})

onMounted(() => {
  window.addEventListener('keydown', handleGlobalKeyDown)
  window.addEventListener('pagehide', onPageHide)
  registerPlayer({
    play: playFromAnywhere,
    playNext,
    // 一次播一批（好久沒聽）：第一首馬上播，其餘排在「下一首播放」最前面，播完接回清單
    playAll: (items) => {
      if (!items.length) return
      if (radioSeed.value) stopRadio()
      upNext.value = [...items.slice(1), ...upNext.value]
      loadVideo(items[0], -1)
    },
    startRadio: (item) => startRadio(item),
    hide: hideItem,
    // 混合播放：從頭重新隨機
    shuffleAll: () => {
      clickIndex.value = -1
      setRandomPlay()
    }
  })
  openSearchFromRoute()
  if (useYoutubeData.snippetData.length > 0) {
    resumeLatest()
  } else {
    // 重新整理網頁後，從本機快取接續上次的清單（完成時由 handleSync 接著播）
    useYoutubeData.restoreLastPlaylist()
  }
})

onBeforeUnmount(() => {
  window.removeEventListener('keydown', handleGlobalKeyDown)
  window.removeEventListener('pagehide', onPageHide)
  document.removeEventListener('visibilitychange', onVisibilityResume)
  clearTimeout(timeOut)
  clearInterval(tickTimer)
  clearInterval(lyricsTimer)
  clearInterval(sleepTimer)
  clearTimeout(upNextSaveTimer)
  mediaSession.destroy()
  document.title = baseTitle
})

watch(
  () => useYoutubeData.lastSync.version,
  () => handleSync(useYoutubeData.lastSync)
)

watch(
  () => usePlaylist.playlist,
  (newPlaylist) => {
    if (newPlaylist) {
      snippetData.value = [...newPlaylist]
      queuePlaylistId.value = ''
      isShuffled.value = false
    }
  }
)
</script>

<style scoped>
.player-column {
  scrollbar-gutter: stable;
}

.player-container {
  transition: opacity 0.2s ease;
}

/* 播放器還沒開始時的畫面 */
.empty-stage {
  @apply w-full h-full flex flex-col items-center justify-center gap-4 text-gray-400;
  background: radial-gradient(120% 90% at 50% 0%, rgba(99, 102, 241, 0.12), transparent 60%), #000;
}

.cta-primary,
.cta-secondary {
  @apply h-11 px-5 rounded-xl inline-flex items-center gap-2 text-sm font-semibold transition-colors duration-150;
}

.cta-primary {
  @apply bg-indigo-500 text-white hover:bg-indigo-400 active:bg-indigo-600;
}

.cta-secondary {
  @apply bg-white/10 text-gray-100 border border-white/10 hover:bg-white/[0.15] active:bg-white/5;
}

/* 正在播放 + 控制 */
.control-card {
  background: rgba(30, 41, 59, 0.55);
  border: 1px solid rgba(255, 255, 255, 0.08);
  box-shadow: 0 20px 40px -20px rgba(0, 0, 0, 0.6);
}

.mode-toggle {
  @apply inline-flex p-1 rounded-xl bg-black/30 border border-white/5;
}

.mode-option {
  @apply h-9 px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold text-gray-400 transition-colors duration-150;
}

.mode-option:not(:disabled):hover {
  @apply text-white;
}

.mode-option.is-active {
  @apply bg-indigo-500/25 text-indigo-100;
}

.mode-option:disabled {
  @apply opacity-40 cursor-not-allowed;
}

.transport-btn {
  @apply w-12 h-12 rounded-full flex items-center justify-center text-gray-200 bg-white/5 border border-white/10 transition-colors duration-150;
}

.transport-btn:hover {
  @apply bg-white/10 text-white;
}

.transport-btn:active,
.play-btn:active,
.mini-btn:active {
  transform: scale(0.94);
}

.play-btn {
  @apply w-16 h-16 rounded-full flex items-center justify-center text-white transition-[filter,transform] duration-150;
  background: linear-gradient(145deg, #6366f1, #4f46e5);
  box-shadow: 0 10px 30px -8px rgba(99, 102, 241, 0.6), inset 0 1px 1px rgba(255, 255, 255, 0.25);
}

.play-btn:hover {
  filter: brightness(1.1);
}

.chip-btn {
  @apply h-9 px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold text-gray-300 bg-white/5 border border-white/10 transition-colors duration-150;
}

.chip-btn:not(:disabled):hover {
  @apply bg-white/10 text-white;
}

.chip-btn:disabled {
  @apply opacity-40 cursor-not-allowed;
}

.chip-btn.is-on {
  @apply text-indigo-200 border-indigo-400/30 bg-indigo-500/20;
}

/* 接下來播放 */
.up-next {
  @apply p-2 rounded-xl bg-indigo-500/[0.07] border border-indigo-400/20;
}

.up-next-list {
  @apply flex flex-col gap-1 max-h-48 overflow-y-auto;
}

.up-next-item {
  @apply flex items-center gap-1 pr-1 rounded-lg hover:bg-white/5 transition-colors duration-150;
}

.mini-icon {
  @apply w-7 h-7 shrink-0 rounded-md flex items-center justify-center text-gray-400 transition-colors duration-150;
}

.mini-icon:not(:disabled):hover {
  @apply bg-white/10 text-white;
}

.mini-icon:disabled {
  @apply opacity-30 cursor-not-allowed;
}

.copy-btn {
  @apply w-9 h-9 shrink-0 rounded-lg flex items-center justify-center text-gray-400 bg-white/5 border border-white/10 transition-colors duration-150;
}

.copy-btn:hover {
  @apply bg-white/10 text-white;
}

.status-chip {
  @apply inline-flex items-center gap-1.5 h-7 pl-2.5 pr-1.5 rounded-full text-[11px] font-semibold text-indigo-100 bg-indigo-500/[0.15] border border-indigo-400/25;
}

.status-chip-x {
  @apply w-5 h-5 rounded-full flex items-center justify-center text-indigo-200 hover:bg-white/10;
}

.copy-btn.is-on {
  @apply text-indigo-200 border-indigo-400/30 bg-indigo-500/20;
}

.copy-btn.is-copied {
  @apply text-emerald-300 border-emerald-400/30 bg-emerald-500/10;
}

.slider-row {
  @apply flex items-center gap-3 min-w-0;
}

.slider-icon {
  @apply w-9 h-9 shrink-0 rounded-lg flex items-center justify-center text-gray-400 transition-colors duration-150;
}

button.slider-icon:hover {
  @apply bg-white/5 text-white;
}

.slider-value {
  @apply w-11 text-right text-xs font-semibold text-gray-400 tabular-nums;
}

input[type='range'] {
  @apply h-1.5 rounded-full cursor-pointer appearance-none bg-white/10 accent-indigo-500;
}

/* 右側分頁 */
.panel-tabs {
  @apply flex-1 min-w-0 flex gap-1 p-1 rounded-xl bg-white/5 border border-white/5 overflow-x-auto;
  scrollbar-width: none;
}

.panel-tabs::-webkit-scrollbar {
  display: none;
}

.panel-tab {
  @apply shrink-0 h-9 px-3 rounded-lg inline-flex items-center gap-1.5 text-xs font-semibold text-gray-400 whitespace-nowrap transition-colors duration-150;
}

.panel-tab:hover {
  @apply text-white;
}

.panel-tab.is-active {
  @apply bg-indigo-500/25 text-indigo-100;
}

.panel-tab-count {
  @apply px-1.5 py-px rounded-md bg-black/30 text-[10px] text-gray-300;
}

/* 清單項目 */
.queue-item {
  @apply relative flex items-center gap-3 p-2 pr-2.5 rounded-xl border cursor-pointer h-[88px] bg-white/[0.04] border-white/5 transition-colors duration-150;
}

.queue-item:hover {
  @apply bg-white/[0.08] border-white/10;
}

.queue-item.is-playing {
  @apply bg-indigo-500/[0.15] border-indigo-400/30;
}

.item-action {
  @apply w-8 h-8 flex items-center justify-center rounded-lg text-gray-400 bg-white/5 transition-colors duration-150;
}

.item-action:hover {
  @apply bg-indigo-500 text-white;
}

.item-action.is-danger:hover {
  @apply bg-red-500 text-white;
}

.item-action.is-busy {
  @apply bg-emerald-500 text-white;
}

.item-action.is-on {
  @apply bg-amber-500/20 text-amber-200;
}

/* 有滑鼠的裝置：滑過或鍵盤聚焦才顯示；觸控裝置一直顯示 */
@media (hover: hover) {
  .item-actions {
    opacity: 0;
    transition: opacity 0.15s ease;
  }

  .queue-item:hover .item-actions,
  .queue-item:focus-within .item-actions {
    opacity: 1;
  }
}

/* 正在播放的跳動音量條 */
.eq {
  @apply flex items-end gap-[3px] h-4;
}

.eq i {
  @apply block w-[3px] rounded-full bg-indigo-300;
  height: 100%;
  animation: eq 0.9s ease-in-out infinite;
}

.eq i:nth-child(2) { animation-delay: -0.3s; }
.eq i:nth-child(3) { animation-delay: -0.6s; }

.eq.is-paused i {
  animation-play-state: paused;
  height: 40%;
}

@keyframes eq {
  0%, 100% { transform: scaleY(0.35); transform-origin: bottom; }
  50% { transform: scaleY(1); transform-origin: bottom; }
}

/* 手機版清單按鈕 */
.mobile-list-btn {
  @apply fixed right-4 z-30 h-12 px-4 rounded-full inline-flex items-center gap-2 text-sm font-semibold text-white bg-indigo-600 border border-white/10 transition-colors duration-150;
  bottom: calc(1rem + env(safe-area-inset-bottom));
  box-shadow: 0 12px 30px -8px rgba(79, 70, 229, 0.7);
}

.mobile-list-btn:active {
  @apply bg-indigo-700;
}

@media (min-width: 1024px) {
  .mobile-list-btn {
    display: none;
  }
}

/* 其他頁的迷你播放列 */
.mini-player {
  @apply fixed z-[60] left-1/2 flex items-center gap-2 p-2 pr-3 rounded-2xl border border-white/10;
  bottom: calc(1rem + env(safe-area-inset-bottom));
  width: min(560px, calc(100vw - 2rem));
  transform: translateX(-50%);
  background: rgba(15, 23, 42, 0.92);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
  box-shadow: 0 20px 50px rgba(0, 0, 0, 0.6);
}

.mini-btn {
  @apply w-10 h-10 shrink-0 rounded-full flex items-center justify-center text-gray-200 hover:bg-white/10 hover:text-white transition-colors duration-150;
}

.mini-btn.is-main {
  @apply bg-indigo-500 text-white hover:bg-indigo-400;
}

.mini-enter-active,
.mini-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.mini-enter-from,
.mini-leave-to {
  opacity: 0;
  transform: translate(-50%, 12px);
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.2s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

.virtual-list {
  scrollbar-gutter: stable;
}

@media (prefers-reduced-motion: reduce) {
  .eq i {
    animation: none;
  }
}
</style>
