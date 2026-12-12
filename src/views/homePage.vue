<template>
  <div class="layout-container-modern relative h-screen w-screen overflow-hidden flex flex-col bg-[#020617] text-white">
    <!-- 自訂背景（設定頁選圖片、調透明度） -->
    <div
      v-if="backgroundImage"
      class="app-background"
      :style="{ backgroundImage: `url(${backgroundImage})`, opacity: settings.backgroundOpacity }"
      aria-hidden="true"
    ></div>
    <!-- 主題粒子特效（設定頁可以關掉） -->
    <themeParticles v-if="settings.fxParticles" />
    <!-- Full-Screen Mobile Menu Overlay (滿版過渡動畫選單) -->
    <transition name="full-menu">
      <div
        v-if="isMobileMenuOpen"
        class="fixed inset-0 z-[100] bg-[#020617]/95 backdrop-blur-3xl flex flex-col p-5 sm:p-8 overflow-y-auto md:hidden"
      >
        <!-- Mobile Menu Top Header -->
        <div class="flex items-center justify-between pb-4 border-b border-white/10 shrink-0">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 via-indigo-500 to-cyan-400 flex items-center justify-center shadow-lg shadow-indigo-500/25">
              <el-icon class="text-white text-xl"><VideoPlay /></el-icon>
            </div>
            <div>
              <h2 data-text="YT Player" class="brand-title text-xl font-black tracking-tight bg-gradient-to-r from-indigo-400 to-cyan-400 bg-clip-text text-transparent">
                YT Player
              </h2>
              <p class="text-[10px] text-gray-400 uppercase tracking-widest font-semibold">Random Player</p>
            </div>
          </div>
          <button
            @click="isMobileMenuOpen = false"
            class="w-11 h-11 flex items-center justify-center rounded-2xl bg-white/5 hover:bg-white/10 active:scale-95 border border-white/10 text-gray-300 hover:text-white transition-all shadow-lg"
            aria-label="Close menu"
          >
            <el-icon size="20"><Close /></el-icon>
          </button>
        </div>

        <!-- Quick Load Bar in Mobile Menu -->
        <div class="my-5 shrink-0">
          <div class="flex items-center justify-between mb-2">
            <label class="text-xs font-bold text-gray-400 uppercase tracking-wider">Load Playlist</label>
            <span v-if="useYoutubeData.isFetching" class="text-xs text-indigo-400 font-mono animate-pulse">
              {{ useYoutubeData.isUpdating ? 'Checking' : 'Fetching' }}: {{ useYoutubeData.fetchedCount }}{{ useYoutubeData.totalCount ? `/${useYoutubeData.totalCount}` : '' }}
            </span>
          </div>
          <div class="relative group">
            <input
              v-model="listId"
              type="text"
              placeholder="Paste Playlist URL or ID..."
              class="w-full h-12 bg-white/5 border border-white/10 rounded-2xl px-4 pr-24 text-sm focus:border-indigo-500/50 focus:bg-white/10 outline-none text-white transition-all shadow-inner"
              @keyup.enter="handleMobileFetch"
            >
            <button
              @click="handleMobileFetch"
              :disabled="isLoading || useYoutubeData.isFetching"
              class="absolute right-1.5 top-1.5 bottom-1.5 px-4 bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-500 hover:to-indigo-600 disabled:opacity-60 rounded-xl text-sm font-semibold transition-all flex items-center gap-1.5 text-white shadow-md shadow-indigo-600/30 active:scale-95"
            >
              <span v-if="isLoading || useYoutubeData.isFetching" class="font-mono text-xs">
                {{ useYoutubeData.fetchedCount }}{{ useYoutubeData.totalCount ? `/${useYoutubeData.totalCount}` : '' }}
              </span>
              <span v-else>Load</span>
              <el-icon v-if="isLoading || useYoutubeData.isFetching" class="is-loading"><Loading /></el-icon>
            </button>
          </div>

          <!-- 目前清單：更新歌曲 / 完整載入 -->
          <div v-if="useYoutubeData.currentPlaylistId" class="mt-3">
            <p class="text-[11px] text-gray-400 mb-2 truncate">
              Current: <span class="text-gray-200 font-medium">{{ useYoutubeData.currentListName || useYoutubeData.currentPlaylistId }}</span>
            </p>
            <div class="grid grid-cols-2 gap-2">
              <button
                @click="handleMobileSync('update')"
                :disabled="isLoading || useYoutubeData.isFetching"
                class="p-3 rounded-2xl bg-white/5 hover:bg-indigo-600/20 border border-white/10 hover:border-indigo-500/30 text-left transition-all active:scale-95 disabled:opacity-50"
              >
                <span class="text-sm font-semibold text-gray-100 block">更新歌曲</span>
                <span class="text-[10px] text-gray-400">只抓上次之後新增的歌曲</span>
              </button>
              <button
                @click="handleMobileSync('full')"
                :disabled="isLoading || useYoutubeData.isFetching"
                class="p-3 rounded-2xl bg-white/5 hover:bg-indigo-600/20 border border-white/10 hover:border-indigo-500/30 text-left transition-all active:scale-95 disabled:opacity-50"
              >
                <span class="text-sm font-semibold text-gray-100 block">完整載入</span>
                <span class="text-[10px] text-gray-400">全部重抓（含刪除、排序變更）</span>
              </button>
            </div>
          </div>
          <button
            @click="openMix"
            class="mt-3 w-full h-11 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-sm font-semibold text-gray-200 flex items-center justify-center gap-2 transition-all active:scale-[0.99]"
          >
            <el-icon><CopyDocument /></el-icon> 混合播放多個清單
          </button>
        </div>

        <!-- Main Navigation Cards -->
        <div class="grid grid-cols-2 gap-3 mb-6 shrink-0">
          <router-link
            to="/player"
            @click="isMobileMenuOpen = false"
            :class="[
              'p-4 rounded-2xl border flex flex-col gap-2 transition-all duration-200 active:scale-95',
              $route.path === '/player'
                ? 'bg-indigo-600/20 border-indigo-500/50 text-indigo-300 shadow-xl shadow-indigo-500/10'
                : 'bg-white/5 border-white/5 text-gray-300 hover:bg-white/10 hover:border-white/10'
            ]"
          >
            <el-icon size="24"><House /></el-icon>
            <div>
              <span class="font-bold text-sm block">Home Player</span>
              <span class="text-[10px] text-gray-400">Play & Shuffle tracks</span>
            </div>
          </router-link>
          <router-link
            to="/downLoad"
            @click="isMobileMenuOpen = false"
            :class="[
              'p-4 rounded-2xl border flex flex-col gap-2 transition-all duration-200 active:scale-95',
              $route.path === '/downLoad'
                ? 'bg-indigo-600/20 border-indigo-500/50 text-indigo-300 shadow-xl shadow-indigo-500/10'
                : 'bg-white/5 border-white/5 text-gray-300 hover:bg-white/10 hover:border-white/10'
            ]"
          >
            <el-icon size="24"><Download /></el-icon>
            <div>
              <span class="font-bold text-sm block">Download</span>
              <span class="text-[10px] text-gray-400">Download MP3 tracks</span>
            </div>
          </router-link>
          <router-link
            to="/anime"
            @click="isMobileMenuOpen = false"
            :class="[
              'col-span-2 p-4 rounded-2xl border flex items-center gap-3 transition-all duration-200 active:scale-95',
              $route.path === '/anime'
                ? 'bg-indigo-600/20 border-indigo-500/50 text-indigo-300 shadow-xl shadow-indigo-500/10'
                : 'bg-white/5 border-white/5 text-gray-300 hover:bg-white/10 hover:border-white/10'
            ]"
          >
            <el-icon size="24"><Headset /></el-icon>
            <div>
              <span class="font-bold text-sm block">Anime OP / ED</span>
              <span class="text-[10px] text-gray-400">Browse themes by year & season</span>
            </div>
          </router-link>
          <router-link
            to="/vtuber"
            @click="isMobileMenuOpen = false"
            :class="[
              'col-span-2 p-4 rounded-2xl border flex items-center gap-3 transition-all duration-200 active:scale-95',
              $route.path === '/vtuber'
                ? 'bg-indigo-600/20 border-indigo-500/50 text-indigo-300 shadow-xl shadow-indigo-500/10'
                : 'bg-white/5 border-white/5 text-gray-300 hover:bg-white/10 hover:border-white/10'
            ]"
          >
            <el-icon size="24"><Microphone /></el-icon>
            <div>
              <span class="font-bold text-sm block">VTuber Songs</span>
              <span class="text-[10px] text-gray-400">hololive, 彩虹社, VSPO! & 個人勢</span>
            </div>
          </router-link>
          <router-link
            to="/foryou"
            @click="isMobileMenuOpen = false"
            :class="[
              'col-span-2 p-4 rounded-2xl border flex items-center gap-3 transition-all duration-200 active:scale-95',
              $route.path === '/foryou'
                ? 'bg-indigo-600/20 border-indigo-500/50 text-indigo-300 shadow-xl shadow-indigo-500/10'
                : 'bg-white/5 border-white/5 text-gray-300 hover:bg-white/10 hover:border-white/10'
            ]"
          >
            <el-icon size="24"><MagicStick /></el-icon>
            <div>
              <span class="font-bold text-sm block">For You</span>
              <span class="text-[10px] text-gray-400">每日推薦、智慧清單、不想聽的歌</span>
            </div>
          </router-link>
          <router-link
            to="/history"
            @click="isMobileMenuOpen = false"
            :class="[
              'col-span-2 p-4 rounded-2xl border flex items-center gap-3 transition-all duration-200 active:scale-95',
              $route.path === '/history'
                ? 'bg-indigo-600/20 border-indigo-500/50 text-indigo-300 shadow-xl shadow-indigo-500/10'
                : 'bg-white/5 border-white/5 text-gray-300 hover:bg-white/10 hover:border-white/10'
            ]"
          >
            <el-icon size="24"><DataLine /></el-icon>
            <div>
              <span class="font-bold text-sm block">Play History</span>
              <span class="text-[10px] text-gray-400">最近播放、最常聽、聽歌回顧</span>
            </div>
          </router-link>
          <router-link
            to="/settings"
            @click="isMobileMenuOpen = false"
            :class="[
              'col-span-2 p-4 rounded-2xl border flex items-center gap-3 transition-all duration-200 active:scale-95',
              $route.path === '/settings'
                ? 'bg-indigo-600/20 border-indigo-500/50 text-indigo-300 shadow-xl shadow-indigo-500/10'
                : 'bg-white/5 border-white/5 text-gray-300 hover:bg-white/10 hover:border-white/10'
            ]"
          >
            <el-icon size="24"><Setting /></el-icon>
            <div>
              <span class="font-bold text-sm block">Settings</span>
              <span class="text-[10px] text-gray-400">背景、清理失效影片、備份與還原</span>
            </div>
          </router-link>
        </div>

        <!-- Scrollable Lists Container -->
        <div class="flex-1 overflow-y-auto space-y-6 -mx-2 px-2 pb-6">
          <!-- Quick History Section -->
          <div>
            <div class="flex items-center justify-between mb-2.5">
              <span class="text-xs font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2">
                <el-icon class="text-indigo-400"><Clock /></el-icon> Quick History
              </span>
              <span class="text-[10px] text-gray-400 font-mono bg-white/5 border border-white/10 px-2 py-0.5 rounded-full">
                {{ listNames.length }}
              </span>
            </div>
            <div v-if="listNames.length === 0" class="p-4 text-xs text-gray-500 bg-white/5 rounded-2xl text-center border border-white/5">
              No recent playlists
            </div>
            <div v-else class="space-y-2 max-h-52 overflow-y-auto pr-1">
              <div
                v-for="(item, index) in listNames"
                :key="`mob-history-${item.value}-${index}`"
                @click="handleMobileSelectHistory(item.value)"
                class="p-3.5 rounded-2xl bg-white/5 hover:bg-indigo-600/20 border border-white/5 hover:border-indigo-500/30 text-sm text-gray-200 hover:text-white flex items-center justify-between cursor-pointer transition-all active:scale-[0.99]"
              >
                <div class="flex items-center gap-3 min-w-0 pr-2">
                  <el-icon class="text-indigo-400 shrink-0"><Clock /></el-icon>
                  <span class="truncate font-medium">{{ item.name }}</span>
                </div>
                <span class="text-xs text-indigo-400 shrink-0 font-medium">Load</span>
              </div>
            </div>
          </div>

          <!-- Saved Playlists Section -->
          <div>
            <div class="flex items-center justify-between mb-2.5">
              <span class="text-xs font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2">
                <el-icon class="text-cyan-400"><List /></el-icon> Saved Playlists
              </span>
              <el-icon v-if="isfetch" class="is-loading text-cyan-400"><Loading /></el-icon>
              <span v-else class="text-[10px] text-gray-400 font-mono bg-white/5 border border-white/10 px-2 py-0.5 rounded-full">
                {{ playlistStore.listnames?.length || 0 }}
              </span>
            </div>
            <div v-if="!playlistStore.listnames || playlistStore.listnames.length === 0" class="p-4 text-xs text-gray-500 bg-white/5 rounded-2xl text-center border border-white/5">
              No saved playlists
            </div>
            <div v-else class="space-y-2 max-h-52 overflow-y-auto pr-1">
              <div
                v-for="(item, index) in playlistStore.listnames"
                :key="`mob-saved-${index}`"
                @click="handleMobileFetchPlaylist(item)"
                class="p-3.5 rounded-2xl bg-white/5 hover:bg-indigo-600/20 border border-white/5 hover:border-indigo-500/30 text-sm text-gray-200 hover:text-white flex items-center justify-between cursor-pointer transition-all active:scale-[0.99] group"
              >
                <div class="flex items-center gap-3 min-w-0 pr-2">
                  <el-icon class="text-cyan-400 shrink-0"><List /></el-icon>
                  <span class="truncate font-medium">{{ item }}</span>
                </div>
                <button
                  @click.stop="handleDeleteList(item)"
                  class="p-1.5 rounded-lg text-gray-400 hover:text-red-400 hover:bg-red-500/10 transition-all shrink-0"
                  title="Delete playlist"
                >
                  <el-icon size="14"><Close /></el-icon>
                </button>
              </div>
            </div>
          </div>

          <!-- My YouTube Section -->
          <div>
            <div class="flex items-center justify-between mb-2.5">
              <span class="text-xs font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2">
                <el-icon class="text-red-400"><VideoPlay /></el-icon> My YouTube Playlists
              </span>
              <button
                v-if="userStore.oauthToken"
                @click="fetchMyYoutubePlaylists"
                class="text-xs text-indigo-400 hover:underline flex items-center gap-1 font-medium"
              >
                <el-icon :class="{ 'animate-spin': isFetchingMyPlaylist }"><Refresh /></el-icon>
                <span>Refresh</span>
              </button>
            </div>
            <div v-if="!userStore.oauthToken">
              <button
                @click="handleGoogleYoutubeLogin"
                class="w-full p-4 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-sm font-medium text-gray-200 flex items-center justify-center gap-2 transition-all active:scale-[0.99]"
              >
                <el-icon class="text-indigo-400 text-lg"><Connection /></el-icon>
                <span>Connect YouTube Account</span>
              </button>
            </div>
            <div v-else-if="useYoutubeData.myPlaylistData.length === 0" class="p-4 text-xs text-gray-500 bg-white/5 rounded-2xl text-center border border-white/5">
              No YouTube playlists found
            </div>
            <div v-else class="space-y-2 max-h-52 overflow-y-auto pr-1">
              <div
                v-for="(item, index) in useYoutubeData.myPlaylistData"
                :key="`mob-yt-${item.value}-${index}`"
                @click="handleMobileSelectMyPlaylist(item.value)"
                class="p-3.5 rounded-2xl bg-white/5 hover:bg-indigo-600/20 border border-white/5 hover:border-indigo-500/30 text-sm text-gray-200 hover:text-white flex items-center justify-between cursor-pointer transition-all active:scale-[0.99]"
              >
                <div class="flex items-center gap-3 min-w-0 pr-2">
                  <el-icon class="text-red-400 shrink-0"><VideoPlay /></el-icon>
                  <span class="truncate font-medium">{{ item.name }}</span>
                </div>
                <span class="text-xs text-indigo-400 shrink-0 font-medium">Load</span>
              </div>
            </div>
          </div>
        </div>

        <!-- 網站主題 -->
        <div class="pt-4 border-t border-white/10 shrink-0">
          <themePicker placement="top" />
        </div>

        <!-- User Account Footer in Mobile Menu -->
        <div class="pt-4 border-t border-white/10 shrink-0">
          <div v-if="!userStore.accessToken">
            <router-link
              to="/login"
              @click="isMobileMenuOpen = false"
              class="w-full py-3.5 bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-500 hover:to-indigo-600 rounded-2xl text-sm font-bold text-white flex items-center justify-center transition-all shadow-lg shadow-indigo-500/25 active:scale-95"
            >
              Sign In
            </router-link>
          </div>
          <div v-else class="flex items-center justify-between bg-white/5 p-3.5 rounded-2xl border border-white/10">
            <div class="flex items-center gap-3 min-w-0 pr-2">
              <img :src="userStore.userInfo.avatar" alt="avatar" class="w-10 h-10 rounded-full border border-white/10 shrink-0">
              <div class="min-w-0">
                <p class="text-sm font-bold text-white truncate">{{ userStore.userInfo.name }}</p>
                <p class="text-xs text-gray-400">Premium Member</p>
              </div>
            </div>
            <button
              @click="handleUserCommand('logout')"
              class="px-3 py-2 rounded-xl text-red-400 hover:bg-red-500/20 transition-all text-xs font-bold flex items-center gap-1.5 shrink-0"
            >
              <el-icon size="16"><SwitchButton /></el-icon>
              <span>Logout</span>
            </button>
          </div>
        </div>
      </div>
    </transition>

    <!-- Main App Container -->
    <div class="relative z-[1] flex-1 flex overflow-hidden">
      <!-- Desktop Sidebar with Synchronous Width Transition (桌面端側邊欄即時縮放) -->
      <aside
        :class="[
          'hidden md:flex flex-col z-40 glass-panel border-r border-white/5 shrink-0 transition-all duration-300 ease-in-out overflow-hidden',
          notDisplaySideMenu ? '!w-0 !p-0 !border-r-0 opacity-0 pointer-events-none' : 'w-64 opacity-100'
        ]"
      >
        <div class="w-64 p-4 h-full flex flex-col shrink-0">
          <div class="flex items-center justify-between mb-6">
            <div class="flex items-center gap-2">
              <div class="w-8 h-8 rounded-lg bg-gradient-to-tr from-indigo-600 to-cyan-400 flex items-center justify-center shadow-md shadow-indigo-500/20">
                <el-icon class="text-white text-base"><VideoPlay /></el-icon>
              </div>
              <h2 data-text="YT Player" class="brand-title text-xl font-bold bg-gradient-to-r from-indigo-400 to-cyan-400 bg-clip-text text-transparent">
                YT Player
              </h2>
            </div>
            <button
              @click="toggleMenu"
              class="w-9 h-9 flex items-center justify-center rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 transition-all text-gray-400 hover:text-white"
              title="Collapse sidebar"
            >
              <el-icon><Fold /></el-icon>
            </button>
          </div>

          <el-scrollbar class="flex-1 -mx-2 px-2">
            <el-menu router class="side-menu-modern" :default-active="$route.path">
              <el-menu-item index="/player" class="menu-item-modern">
                <el-icon><House /></el-icon>
                <span>Home</span>
              </el-menu-item>
              <el-menu-item index="/downLoad" class="menu-item-modern">
                <el-icon><Download /></el-icon>
                <span>Download</span>
              </el-menu-item>
              <el-menu-item index="/anime" class="menu-item-modern">
                <el-icon><Headset /></el-icon>
                <span>Anime OP / ED</span>
              </el-menu-item>
              <el-menu-item index="/vtuber" class="menu-item-modern">
                <el-icon><Microphone /></el-icon>
                <span>VTuber Songs</span>
              </el-menu-item>
              <el-menu-item index="/foryou" class="menu-item-modern">
                <el-icon><MagicStick /></el-icon>
                <span>For You</span>
              </el-menu-item>
              <el-menu-item index="/history" class="menu-item-modern">
                <el-icon><DataLine /></el-icon>
                <span>Play History</span>
              </el-menu-item>
              <el-menu-item index="/settings" class="menu-item-modern">
                <el-icon><Setting /></el-icon>
                <span>Settings</span>
              </el-menu-item>

              <div class="menu-divider"></div>

              <el-sub-menu index="history" popper-class="modern-submenu-pop">
                <template #title>
                  <div class="flex items-center gap-2">
                    <el-icon><Clock /></el-icon>
                    <span>Quick History</span>
                  </div>
                </template>
                <el-menu-item v-if="listNames.length === 0" disabled class="menu-item-modern !text-gray-500">
                  <span>No history yet</span>
                </el-menu-item>
                <el-menu-item
                  v-for="(item, index) in listNames"
                  :key="`side-history-${item.value}-${index}`"
                  class="menu-item-modern"
                  @click="handleCommand(item.value)"
                >
                  <span class="truncate">{{ item.name }}</span>
                </el-menu-item>
              </el-sub-menu>

              <el-sub-menu index="saved" popper-class="modern-submenu-pop">
                <template #title>
                  <div class="flex items-center gap-2">
                    <el-icon><List /></el-icon>
                    <span>Saved Playlists</span>
                  </div>
                  <el-icon v-if="isfetch" class="is-loading ml-auto"><Loading /></el-icon>
                </template>
                <el-menu-item
                  v-for="(item, index) in playlistStore.listnames"
                  :key="index"
                  class="menu-item-modern group"
                  @click="handlefetchPlaylist(item)"
                >
                  <span class="truncate">{{ item }}</span>
                  <button
                    @click.stop="handleDeleteList(item)"
                    class="ml-auto opacity-0 group-hover:opacity-100 hover:text-red-400 transition-all"
                  >
                    <el-icon size="14"><Close /></el-icon>
                  </button>
                </el-menu-item>
              </el-sub-menu>

              <el-sub-menu index="my-yt" popper-class="modern-submenu-pop">
                <template #title>
                  <div class="flex items-center gap-2">
                    <el-icon><VideoPlay /></el-icon>
                    <span>My YouTube</span>
                  </div>
                  <el-icon v-if="isFetchingMyPlaylist" class="is-loading ml-auto"><Loading /></el-icon>
                </template>
                <el-menu-item v-if="!userStore.oauthToken" @click="handleGoogleYoutubeLogin" class="menu-item-modern">
                  <el-icon><Connection /></el-icon>
                  <span>Connect</span>
                </el-menu-item>
                <template v-else>
                  <el-menu-item @click="fetchMyYoutubePlaylists" class="menu-item-modern">
                    <el-icon><Refresh /></el-icon>
                    <span>Refresh</span>
                  </el-menu-item>
                  <el-menu-item
                    v-for="(item, index) in useYoutubeData.myPlaylistData"
                    :key="`${item.value}-${index}`"
                    @click="handleSelectMyPlaylist(item.value)"
                    class="menu-item-modern"
                  >
                    <span class="truncate">{{ item.name }}</span>
                  </el-menu-item>
                </template>
              </el-sub-menu>
            </el-menu>
          </el-scrollbar>

          <!-- 網站主題 -->
          <div class="pt-3 mt-2 border-t border-white/5 shrink-0">
            <themePicker />
          </div>
        </div>
      </aside>

      <!-- Main Content Area -->
      <div class="flex-1 flex flex-col min-w-0 overflow-hidden relative">
        <!-- Top Header Navigation -->
        <header class="h-[70px] glass-panel flex items-center justify-between px-4 sm:px-6 z-30 border-b border-white/5 shrink-0">
          <div class="flex items-center gap-3 flex-1 min-w-0">
            <!-- Mobile Menu Trigger Button -->
            <button
              @click="isMobileMenuOpen = true"
              class="md:hidden w-10 h-10 flex items-center justify-center rounded-xl bg-white/5 hover:bg-white/10 active:scale-95 border border-white/10 text-gray-300 hover:text-white transition-all shadow-sm shrink-0"
              aria-label="Open menu"
            >
              <el-icon size="18"><Fold /></el-icon>
            </button>

            <!-- Desktop Sidebar Toggle Button (when hidden) -->
            <button
              v-if="notDisplaySideMenu"
              @click="toggleMenu"
              class="hidden md:flex w-10 h-10 items-center justify-center rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 transition-all text-gray-400 hover:text-white shrink-0"
              title="Open sidebar"
            >
              <el-icon><Expand /></el-icon>
            </button>

            <!-- Mobile Brand Title / Active Playlist -->
            <div class="md:hidden flex items-center gap-2 min-w-0">
              <span class="font-bold text-base bg-gradient-to-r from-indigo-400 to-cyan-400 bg-clip-text text-transparent truncate">
                {{ useYoutubeData.currentListName || 'YT Player' }}
              </span>
            </div>

            <!-- Desktop Search & Quick History Bar -->
            <div class="hidden md:flex items-center gap-3 flex-1 max-w-2xl">
              <button
                @click="openMix"
                class="w-10 h-10 shrink-0 flex items-center justify-center rounded-xl bg-white/5 border border-white/10 text-gray-300 hover:bg-white/10 hover:text-white transition-all"
                title="混合播放多個清單"
                aria-label="Mix several playlists"
              >
                <el-icon><CopyDocument /></el-icon>
              </button>
              <el-dropdown @command="handleCommand" trigger="click">
                <button class="flex items-center gap-2 px-3 py-2 rounded-xl bg-white/5 border border-white/10 text-sm hover:bg-white/10 transition-all whitespace-nowrap min-w-[140px]">
                  <el-icon><Clock /></el-icon>
                  <span>Quick History</span>
                  <el-icon class="ml-auto"><CaretBottom /></el-icon>
                </button>
                <template #dropdown>
                  <el-dropdown-menu class="modern-dropdown-menu">
                    <el-dropdown-item v-if="listNames.length === 0" disabled>
                      No history yet
                    </el-dropdown-item>
                    <el-dropdown-item v-for="(item, index) in listNames" :key="index" :command="item.value">
                      {{ item.name }}
                    </el-dropdown-item>
                  </el-dropdown-menu>
                </template>
              </el-dropdown>

              <div class="relative flex-1 group">
                <input
                  v-model="listId"
                  type="text"
                  placeholder="Paste Playlist URL or ID..."
                  class="w-full h-10 bg-white/5 border border-white/10 rounded-xl px-4 text-sm focus:border-indigo-500/50 focus:bg-white/10 outline-none transition-all"
                  @keyup.enter="fetchData()"
                >
                <button
                  @click="fetchData()"
                  :disabled="isLoading || useYoutubeData.isFetching"
                  class="absolute right-1 top-1 bottom-1 px-4 bg-indigo-600 hover:bg-indigo-500 disabled:bg-indigo-700/80 rounded-lg text-sm font-medium transition-all flex items-center gap-2"
                >
                  <span v-if="isLoading || useYoutubeData.isFetching" class="font-mono text-xs">
                    {{ useYoutubeData.isUpdating ? 'Checking' : 'Fetching' }} ({{ useYoutubeData.fetchedCount }}{{ useYoutubeData.totalCount ? `/${useYoutubeData.totalCount}` : '' }})
                  </span>
                  <span v-else>Load</span>
                  <el-icon v-if="isLoading || useYoutubeData.isFetching" class="is-loading"><Loading /></el-icon>
                </button>
              </div>

              <!-- 目前清單：更新歌曲 / 完整載入 -->
              <el-dropdown
                v-if="useYoutubeData.currentPlaylistId"
                @command="syncCurrentPlaylist"
                trigger="click"
                :disabled="isLoading || useYoutubeData.isFetching"
              >
                <button
                  class="w-10 h-10 flex items-center justify-center rounded-xl bg-white/5 border border-white/10 text-gray-300 hover:bg-white/10 hover:text-white transition-all disabled:opacity-50"
                  :disabled="isLoading || useYoutubeData.isFetching"
                  :title="`Sync ${useYoutubeData.currentListName || 'playlist'}`"
                >
                  <el-icon :class="{ 'is-loading': useYoutubeData.isFetching }"><Refresh /></el-icon>
                </button>
                <template #dropdown>
                  <el-dropdown-menu class="modern-dropdown-menu">
                    <el-dropdown-item command="update">
                      <div class="flex flex-col py-1">
                        <span class="text-sm font-semibold">更新歌曲</span>
                        <span class="text-[11px] text-gray-400">只抓上次之後新增的歌曲</span>
                      </div>
                    </el-dropdown-item>
                    <el-dropdown-item command="full">
                      <div class="flex flex-col py-1">
                        <span class="text-sm font-semibold">完整載入</span>
                        <span class="text-[11px] text-gray-400">全部歌曲重新抓取（含刪除、排序變更）</span>
                      </div>
                    </el-dropdown-item>
                  </el-dropdown-menu>
                </template>
              </el-dropdown>
            </div>
          </div>

          <!-- User Account Actions -->
          <div class="flex items-center gap-3 ml-3 shrink-0">
            <router-link
              v-if="!userStore.accessToken"
              to="/login"
              class="px-4 py-2 bg-gradient-to-r from-indigo-600 to-indigo-700 hover:from-indigo-500 hover:to-indigo-600 rounded-xl text-sm font-semibold transition-all shadow-lg shadow-indigo-500/20 active:scale-95"
            >
              Sign In
            </router-link>
            <div v-else class="flex items-center gap-3">
              <div class="text-right hidden sm:block">
                <p class="text-sm font-semibold text-white leading-none">{{ userStore.userInfo.name }}</p>
                <p class="text-[11px] text-gray-400 mt-1">Premium</p>
              </div>
              <el-dropdown trigger="click" @command="handleUserCommand">
                <div class="relative cursor-pointer group">
                  <img :src="userStore.userInfo.avatar" alt="user" class="w-10 h-10 rounded-full border-2 border-white/10 group-hover:border-indigo-500/50 transition-all">
                  <div class="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 bg-green-500 border-2 border-[#020617] rounded-full"></div>
                </div>
                <template #dropdown>
                  <el-dropdown-menu class="modern-dropdown-menu">
                    <el-dropdown-item command="upload">
                      <el-icon><Upload /></el-icon> Upload Current
                    </el-dropdown-item>
                    <el-dropdown-item command="logout" class="!text-red-400">
                      <el-icon><SwitchButton /></el-icon> Logout
                    </el-dropdown-item>
                  </el-dropdown-menu>
                </template>
              </el-dropdown>
              <el-icon v-if="isUploading" class="is-loading text-indigo-400"><Loading /></el-icon>
            </div>
          </div>
        </header>

        <!-- Real-time Fetching Progress Pill -->
        <transition name="fade">
          <div
            v-if="useYoutubeData.isFetching"
            :class="['fixed right-6 z-50 px-4 py-2.5 rounded-2xl', hasMiniPlayer ? 'bottom-24' : 'bottom-6']"
            class="bg-[#0f172a]/95 backdrop-blur-xl border border-indigo-500/30 shadow-[0_10px_30px_rgba(0,0,0,0.6)] flex items-center gap-3 pointer-events-none"
          >
            <el-icon class="is-loading text-indigo-400 text-lg"><Loading /></el-icon>
            <div class="flex items-center gap-2">
              <span class="text-xs font-semibold text-white">{{ useYoutubeData.isUpdating ? 'Checking new songs:' : 'Fetching videos:' }}</span>
              <span class="text-xs text-indigo-300 font-mono font-bold">
                {{ useYoutubeData.fetchedCount }}{{ useYoutubeData.totalCount ? ` / ${useYoutubeData.totalCount}` : '' }}
              </span>
            </div>
          </div>
        </transition>

        <!-- Main View Outlet -->
        <main :class="['flex-1 relative p-0 overflow-hidden transition-[padding] duration-200', backgroundImage ? 'bg-transparent' : 'bg-[#020617]', hasMiniPlayer ? 'pb-20' : '']">
          <!-- 播放頁一直掛著、只在其他頁時隱藏，切換頁面音樂不會中斷 -->
          <videoDisplayPage
            v-show="isPlayerRoute"
            :active="isPlayerRoute"
            @miniPlayerChange="hasMiniPlayer = $event"
          />
          <router-view v-slot="{ Component }">
            <transition name="fade" mode="out-in">
              <component :is="Component" v-if="!isPlayerRoute" />
            </transition>
          </router-view>
        </main>
      </div>
    </div>

    <mixPlaylistsDialog ref="mixDialog" />
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import videoDisplayPage from './videoDisplayPage.vue'
import mixPlaylistsDialog from '../components/mixPlaylistsDialog.vue'
import themePicker from '../components/themePicker.vue'
import themeParticles from '../components/themeParticles.vue'
import { backgroundImage } from '../utils/appBackground'
import {
  House, Download, Expand, Fold, List, CaretBottom,
  Loading, Close, VideoPlay, Connection,
  Refresh, SwitchButton, Upload, Clock, Headset, Microphone, DataLine, Setting, CopyDocument, MagicStick
} from '@element-plus/icons-vue'
import { useYoutubeDataStore, useUserStore, usePlaylistStore, useSettingsStore } from '../stores'
import { requestYoutubeToken } from '../utils/youtubeAuth'
import { ElMessage } from 'element-plus'
import 'element-plus/es/components/message/style/css'

const isLoading = ref(false)
const isfetch = ref(false)
const useYoutubeData = useYoutubeDataStore()
const listId = ref('')
const notDisplaySideMenu = ref(false)
const isMobileMenuOpen = ref(false)
const listNames = computed(() => useYoutubeData.listNameData)
const route = useRoute()
const isPlayerRoute = computed(() => route.path === '/player')
const hasMiniPlayer = ref(false)
const settings = useSettingsStore()
const mixDialog = ref(null)
const openMix = () => {
  isMobileMenuOpen.value = false
  mixDialog.value?.open()
}
const userStore = useUserStore()
const playlistStore = usePlaylistStore()
const isUploading = ref(false)
const isFetchingMyPlaylist = ref(false)

// mode: 'auto'（有本機快取就只更新新歌，沒有就完整載入）、'update'、'full'
const loadPlaylist = async (id, mode = 'auto') => {
  if (!id) return
  // 上一個清單還在載入：同時載兩個清單會互相蓋掉
  if (isLoading.value || useYoutubeData.isFetching) {
    ElMessage.info('清單還在載入中，請稍候')
    return
  }
  isLoading.value = true
  try {
    if (mode === 'full') {
      const ok = await useYoutubeData.getSnippetData(id)
      if (!ok) return
      await useYoutubeData.getListName(id, { refresh: true })
      ElMessage.success(`已載入 ${useYoutubeData.snippetData.length} 首歌曲`)
      return
    }
    const result = await useYoutubeData.updateSnippetData(id)
    if (!result) return
    await useYoutubeData.getListName(id)
    if (result.mode === 'full') {
      ElMessage.success(`已載入 ${result.added} 首歌曲`)
    } else if (result.added > 0) {
      ElMessage.success(`新增了 ${result.added} 首歌曲`)
    } else {
      ElMessage.info('已是最新，沒有新增的歌曲')
    }
  } finally {
    isLoading.value = false
  }
}

const fetchData = async () => {
  const pattern = /list=([a-zA-Z0-9_-]+)/
  const match = listId.value.match(pattern)
  if (!listId.value) return
  if (match) listId.value = match[1]
  await loadPlaylist(listId.value)
}

// 目前清單的「更新歌曲」或「完整載入」
const syncCurrentPlaylist = (mode) => loadPlaylist(useYoutubeData.currentPlaylistId, mode)

const handleMobileSync = async (mode) => {
  await syncCurrentPlaylist(mode)
  isMobileMenuOpen.value = false
}

const handleCommand = async (command) => {
  listId.value = command
  await fetchData()
  isMobileMenuOpen.value = false
}

const handleMobileFetch = async () => {
  if (!listId.value.trim()) return
  await fetchData()
  isMobileMenuOpen.value = false
}

const handleMobileSelectHistory = async (val) => {
  listId.value = val
  await fetchData()
  isMobileMenuOpen.value = false
}

const handleMobileFetchPlaylist = async (listname) => {
  await handlefetchPlaylist(listname)
  isMobileMenuOpen.value = false
}

const handleMobileSelectMyPlaylist = async (val) => {
  listId.value = val
  await fetchData()
  isMobileMenuOpen.value = false
}

const handleUserCommand = async (command) => {
  if (command === 'logout') {
    userStore.accessToken = ''
    userStore.oauthToken = ''
    userStore.userInfo = {
      userId: '',
      username: '',
      email: '',
      avatar: '',
      creatAt: undefined,
      __v: undefined
    }
    window.location.reload()
  } else if (command === 'upload') {
    const listname = useYoutubeData.currentListName
    const playlist = useYoutubeData.snippetData
    const chunkSize = Math.ceil(playlist.length / 20)
    isUploading.value = true
    for (let i = 0; i < playlist.length; i += chunkSize) {
      const chunk = playlist.slice(i, i + chunkSize)
      const formData = new FormData()
      formData.append('dataChunk', JSON.stringify(chunk))
      await playlistStore.postPlaylist(listname, formData.getAll('dataChunk'), playlist.length)
    }
    isUploading.value = false
  }
}

const fetchMyYoutubePlaylists = async () => {
  if (!userStore.oauthToken) return
  isFetchingMyPlaylist.value = true
  const res = await useYoutubeData.getMyPlaylistData(userStore.oauthToken)
  if (res === 401) {
    userStore.clearOauthToken()
  }
  isFetchingMyPlaylist.value = false
}

const handleGoogleYoutubeLogin = async () => {
  try {
    // 一次要到讀寫權限，之後加入、刪除清單裡的歌不用再授權一次
    const token = await requestYoutubeToken()
    userStore.setOauthToken(token)
    await userStore.getUserInfo(token)
    await fetchMyYoutubePlaylists()
  } catch (error) {
    console.log('google oauth for youtube playlists failed', error)
  }
}

// 點了 My YouTube 的清單：直接載入（和手機版一樣），不用再按一次 Load
const handleSelectMyPlaylist = (selectedListId) => handleCommand(selectedListId)

const handlefetchPlaylist = async (listname) => {
  isfetch.value = true
  await playlistStore.fetchPlaylist(listname)
  isfetch.value = false
}

const toggleMenu = () => {
  notDisplaySideMenu.value = !notDisplaySideMenu.value
}

const handleDeleteList = async (listname) => {
  if (confirm(`確定要刪除 ${listname}?`)) {
    playlistStore.deletePlaylist(listname)
  }
}

onMounted(async () => {
  await userStore.authLogin()
  if (userStore.accessToken) {
    await playlistStore.fetchNames()
  }
  if (userStore.oauthToken) {
    await fetchMyYoutubePlaylists()
  }
})
</script>

<style scoped>
.app-background {
  @apply absolute inset-0 z-0 bg-cover bg-center pointer-events-none;
  transition: opacity 0.2s ease;
}

.side-menu-modern {
  background: transparent !important;
  border: none !important;
}

.menu-item-modern {
  @apply h-11 mb-1 rounded-xl flex items-center gap-2 px-4 transition-all duration-200 !bg-transparent text-gray-400 hover:!bg-white/5 hover:text-green-400 border border-transparent;
}

:deep(.el-menu-item.is-active) {
  @apply !bg-indigo-500/10 text-indigo-400 border-indigo-500/20 font-medium;
}

:deep(.el-sub-menu__title) {
  @apply h-11 mb-1 rounded-xl flex items-center px-4 transition-all !bg-transparent text-gray-400 hover:!bg-white/5 hover:text-white border border-transparent;
}

.menu-divider {
  @apply h-px bg-white/5 my-4 mx-4;
}

:deep(.modern-submenu-pop.el-popper) {
  @apply !bg-[#111827] !border-white/10 !rounded-xl !shadow-2xl;
}

:deep(.modern-submenu-pop .el-menu) {
  @apply !bg-transparent !p-2;
}

.modern-dropdown-menu {
  @apply !bg-[#111827] !border-white/10 !p-1 !rounded-xl !shadow-2xl;
}

:deep(.el-dropdown-menu__item) {
  @apply !rounded-lg !text-gray-300 hover:!bg-white/5 hover:!text-white;
}

/* Fullscreen Mobile Menu Transition (滿版進退場過渡動畫) */
.full-menu-enter-active,
.full-menu-leave-active {
  transition: all 0.35s cubic-bezier(0.16, 1, 0.3, 1);
}

.full-menu-enter-from,
.full-menu-leave-to {
  opacity: 0;
  transform: translateY(-24px) scale(0.97);
  filter: blur(8px);
}

.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.3s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}
</style>
