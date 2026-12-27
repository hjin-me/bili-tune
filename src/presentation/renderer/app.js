import * as core from '../../domain/index.js';
import * as priorityAccountsApp from '../../application/priority-accounts.js';

import { createLibraryViews } from './features/library-views.js';
import { createAccountsFeature } from './features/accounts.js';
import { createSearchFeature } from './features/search.js';
import { createFavoritesFeature } from './features/favorites.js';

(() => {
  'use strict';

  const api = window.biliTune;

  const $ = (selector, root = document) => root.querySelector(selector);
  const SVG_NS = 'http://www.w3.org/2000/svg';

  const els = {
    musicView: $('#musicView'),
    browserView: $('#browserView'),
    browserViewport: $('#browserViewport'),
    browserBack: $('#browserBack'),
    browserForward: $('#browserForward'),
    browserReload: $('#browserReload'),
    browserHome: $('#browserHome'),
    browserAddress: $('#browserAddress'),
    browserUrlText: $('#browserUrlText'),
    browserLoadingDot: $('#browserLoadingDot'),
    browserProgress: $('#browserProgress'),
    browserErrorBar: $('#browserErrorBar'),
    browserErrorText: $('#browserErrorText'),
    browserLoginBtn: $('#browserLoginBtn'),
    browserLoginLabel: $('#browserLoginLabel'),
    browserExternal: $('#browserExternal'),
    accountCard: $('#accountCard'),
    accountAvatar: $('#accountAvatar'),
    accountName: $('#accountName'),
    accountHint: $('#accountHint'),
    viewEyebrow: $('#viewEyebrow'),
    viewTitle: $('#viewTitle'),
    searchForm: $('#searchForm'),
    searchInput: $('#searchInput'),
    searchClear: $('#searchClear'),
    searchShortcut: $('#searchShortcut'),
    searchSubmit: $('#searchSubmit'),
    navSearch: $('#navSearch'),
    navSearchCount: $('#navSearchCount'),
    navQueueCount: $('#navQueueCount'),
    navFavoriteCount: $('#navFavoriteCount'),
    navPriorityCount: $('#navPriorityCount'),
    playerCover: $('#playerCover'),
    playerTitleBtn: $('#playerTitleBtn'),
    playerTitle: $('#playerTitle'),
    playerArtist: $('#playerArtist'),
    playerLikeBtn: $('#playerLikeBtn'),
    prevBtn: $('#prevBtn'),
    playBtn: $('#playBtn'),
    playIcon: $('#playIcon'),
    nextBtn: $('#nextBtn'),
    repeatBtn: $('#repeatBtn'),
    currentTime: $('#currentTime'),
    totalTime: $('#totalTime'),
    seekSlider: $('#seekSlider'),
    volumeBtn: $('#volumeBtn'),
    volumeIcon: $('#volumeIcon'),
    volumeSlider: $('#volumeSlider'),
    playerQueueBtn: $('#playerQueueBtn'),
    toastRegion: $('#toastRegion'),
  };

  const VIEW_META = {
    discover: { eyebrow: '开始聆听', title: '发现音乐' },
    search: { eyebrow: 'B 站音乐库', title: '搜索' },
    browser: { eyebrow: '真实网页 · 持久登录', title: 'B 站浏览器' },
    nowplaying: { eyebrow: '此刻的声音', title: '正在播放' },
    queue: { eyebrow: '播放队列', title: '播放队列' },
    recent: { eyebrow: '时间倒带', title: '最近播放' },
    favorites: { eyebrow: '我的收藏', title: '我的收藏' },
    accounts: { eyebrow: '搜索设置', title: '优先账号' },
  };

  const MOODS = [
    { title: '华语流行', subtitle: '把耳机交给熟悉的旋律', query: '华语流行 歌曲', icon: 'mic' },
    { title: '轻音乐 · 放松', subtitle: '让节奏慢下来', query: '轻音乐 放松', icon: 'wind' },
    { title: '学习专注', subtitle: '不打扰思路的背景声', query: '学习 专注 纯音乐', icon: 'book-open' },
    { title: '深夜情绪', subtitle: '适合一个人的夜晚', query: '深夜 伤感 歌曲', icon: 'moon' },
    { title: '动漫原声', subtitle: '重温那些名场面', query: '动漫 主题曲', icon: 'sparkles' },
    { title: '经典老歌', subtitle: '时间留下的旋律', query: '经典老歌 怀旧', icon: 'disc' },
    { title: '现场 Live', subtitle: '把现场搬进房间', query: '演唱会 live', icon: 'activity' },
    { title: '爵士 · R&B', subtitle: '松弛一点的夜晚', query: '爵士 R&B 音乐', icon: 'coffee' },
  ];
  const PRESET_QUERIES = ['周杰伦 晴天', '轻音乐 放松', '学习专注 纯音乐', '动漫 主题曲', '爵士 R&B', '经典老歌 怀旧'];
  const SORT_OPTIONS = [
    ['totalrank', '综合排序'],
    ['click', '最多播放'],
    ['pubdate', '最新发布'],
    ['stow', '最多收藏'],
  ];
  const DURATION_OPTIONS = [
    ['all', '全部时长'],
    ['1', '10 分钟以内'],
    ['2', '10–30 分钟'],
    ['3', '30–60 分钟'],
    ['4', '60 分钟以上'],
  ];
  const REPEAT_LABELS = { list: '列表循环', one: '单曲循环', shuffle: '随机播放' };
  const REPEAT_ICONS = { list: 'repeat', one: 'repeat-one', shuffle: 'shuffle' };
  const REPEAT_DESCRIPTIONS = {
    list: '一首结束，自动播放队列中的下一首',
    one: '同一首歌反复播放',
    shuffle: '随机挑选队列里的下一首',
  };
  const TIPS = [
    { title: '搜一下', text: '在顶部输入歌名、歌手或视频关键词，选择排序和时长。' },
    { title: '点一首', text: '点击结果就会加载真实 B 站视频并自动播放。' },
    { title: '登录 B 站', text: '硬性要求登录的内容，在“B 站浏览器”里登录一次即可。' },
  ];

  const state = {
    view: 'discover',
    library: {
      queue: [],
      currentBvid: null,
      favoriteCollections: core.normalizeFavoriteCollections([], []),
      activeFavoriteCollectionId: 'default',
      favoriteTargetCollectionId: 'default',
      recent: [],
      repeatMode: 'list',
      volume: 0.8,
      muted: false,
      searchHistory: [],
      priorityAccounts: core.builtInPriorityAccounts(),
      prioritySearchMode: 'prefer',
      priorityDefaultsVersion: core.PRIORITY_DEFAULTS_VERSION,
      priorityStats: {},
      priorityAttribution: {},
    },
    account: { loggedIn: false, checked: false },
    player: {
      status: 'idle',
      bvid: null,
      attached: false,
      currentTime: 0,
      duration: 0,
      buffered: 0,
      paused: true,
      ended: false,
      readyState: 0,
      volume: 0.8,
      muted: false,
      error: null,
      errorCode: null,
    },
    browser: {
      url: '',
      title: '',
      canGoBack: false,
      canGoForward: false,
      isLoading: false,
      error: null,
    },
    search: {
      query: '',
      order: 'totalrank',
      duration: 'all',
      items: [],
      page: 0,
      total: 0,
      totalPages: 1,
      loading: false,
      loadingMore: false,
      error: null,
      hasSearched: false,
      priorityItems: [],
      priorityErrors: [],
      prioritySearched: 0,
      priorityRequested: 0,
      priorityOnly: false,
      globalError: null,
      priorityVersion: 0,
    },
  };

  const ui = {
    busy: false,
    browserNativeVisible: false,
    seeking: false,
    lastPlayerTrackKey: '',
    lastErrorKey: null,
    endedHandled: false,
    syncFrame: 0,
    saveTimer: null,
    mounted: false,
    lastVolumeControlAt: 0,
    priorityVersion: 0,
    priorityAddBusy: false,
    priorityAddError: '',
    priorityInputDraft: '',
    pendingPriorityPlayBvid: null,
    playlistBusy: false,
    favoriteSyncing: false,
    favoriteSyncError: '',
    favoriteSyncPromise: null,
    favoriteLastSyncAt: 0,
    favoriteActionBusy: false,
    favoriteDialogOpen: false,
  };
  const scrollPositions = {};
  const subscriptions = [];

  /* -------------------------- Presentation composition ----------------------- */

  const presentationScope = {
    api,
    $,
    SVG_NS,
    els,
    VIEW_META,
    MOODS,
    PRESET_QUERIES,
    SORT_OPTIONS,
    DURATION_OPTIONS,
    REPEAT_LABELS,
    REPEAT_ICONS,
    REPEAT_DESCRIPTIONS,
    TIPS,
    state,
    ui,
    scrollPositions,
    subscriptions,
    core,
    priorityAccountsApp,
    appendChildren,
    h,
    icon,
    setUseIcon,
    eqEl,
    fillCover,
    setRangeFill,
    showToast,
    sanitizeLocalLibrary,
    persistLibrarySoon,
    persistLibraryNow,
    getCurrentTrack,
    queueIndexOf,
    isFavorite,
    rememberSearch,
    insertQueueTrack,
    addRecent,
    addSingleToQueue,
    addTracksToQueue,
    playAll,
    syncPlaybackClasses,
    updateDurationLabels,
    getPlaybackCurrent,
    getPlaybackDuration,
    updateProgressUI,
    updateMiniPlayback,
    updateVolumeUI,
    updatePlayerTrackInfo,
    updatePlayerControls,
    togglePlay,
    skip,
    setRepeatMode,
    cycleRepeatMode,
    seekPreviewFromSlider,
    commitSeekFromSlider,
    toggleMute,
    onVolumeSliderInput,
    sleep,
    startTrack,
    showPlayerError,
    handleTrackEnded,
    removeFromQueue,
    clearQueue,
    clearQueueFromView,
    clearRecent,
    playShuffledFromQueue,
    openCurrentInBrowser,
    openBrowserLogin,
    updateNav,
    updateHeader,
    updateAccountUI,
    updateBrowserChrome,
    renderViewContent,
    setView,
    measureBrowserBounds,
    scheduleBrowserSync,
    browserCommand,
    handlePlayerState,
    handlePlayerTrack,
    handleAccount,
    handleBrowserState,
    onGlobalKeydown,
    bindStaticEvents,
    boot,
  };

  const libraryViewsFeature = createLibraryViews(presentationScope);
  const accountsFeature = createAccountsFeature(presentationScope);
  const searchFeature = createSearchFeature(presentationScope);
  const favoritesFeature = createFavoritesFeature(presentationScope);

  const presentationFeatures = {
    ...libraryViewsFeature,
    ...accountsFeature,
    ...searchFeature,
    ...favoritesFeature,
  };
  Object.assign(presentationScope, presentationFeatures);

  const {
    favoriteCollectionById,
    activeFavoriteCollection,
    favoriteTargetCollection,
    favoriteCollectionsWithTrack,
    newFavoriteCollectionId,
    managedFavoriteCollections,
    favoriteFolderToStored,
    favoriteFolderGroupsFromApi,
    uniqueFavoriteCollectionName,
    sameFavoriteTrackSet,
    syncFavoritesFromRemote,
    ensureFavoriteSync,
    scheduleFavoriteSync,
    refreshFavoriteCollections,
    selectFavoriteCollection,
    ensureFavoriteFolderForCollection,
    favoriteActionSummary,
    addFavoriteToTarget,
    removeFavoriteFromTarget,
    toggleFavorite,
    toggleFavoriteCurrent,
    chipButtons,
    emptyState,
    noticeBar,
    resultSectionHeader,
    buildMiniTrack,
    buildStats,
    buildTrackRow,
    buildSkeleton,
    renderDiscover,
    renderNowPlaying,
    formatTotalDuration,
    renderQueueView,
    renderRecentView,
    openTextPromptDialog,
    createFavoriteCollectionFlow,
    renameFavoriteCollectionFlow,
    favoriteCollectionSummary,
    renderFavoriteCollectionBar,
    renderFavoriteNotices,
    exportFavoritesPlaylist,
    importFavoritesPlaylist,
    resolvePublicFavoriteFolder,
    importBilibiliFavoriteFlow,
    renderFavoritesView,
    priorityAccountByMid,
    priorityEnabledCount,
    enabledPriorityAccounts,
    priorityAccountProblemMessage,
    priorityUsageFor,
    trimPriorityAttribution,
    recordPrioritySearchUsage,
    armPriorityPlay,
    recordPriorityPlayIfReady,
    markPrioritySettingsChanged,
    setPriorityFormMessage,
    addPriorityAccountFromInput,
    movePriorityAccount,
    togglePriorityAccount,
    removePriorityAccount,
    setPrioritySearchMode,
    useGlobalSearchMode,
    buildPriorityAccountRow,
    renderAccountsView,
    selectControl,
    searchSummaryText,
    searchFilterNote,
    buildSearchNotices,
    renderSearchView,
    updateDurationLabelsForCurrent,
    updateRowStates,
    updateSearchClear,
    focusSearch,
    triggerSearch,
    runSearch,
    loadMoreSearch,
    onSearchSubmit,
  } = presentationFeatures;

  /* ------------------------------- DOM helpers ------------------------------ */

  function appendChildren(parent, children) {
    for (const child of children) {
      if (child === null || child === undefined || child === false) continue;
      if (Array.isArray(child)) {
        appendChildren(parent, child);
      } else if (child instanceof Node) {
        parent.appendChild(child);
      } else {
        parent.appendChild(document.createTextNode(String(child)));
      }
    }
  }

  function h(tag, props, ...children) {
    const el = document.createElement(tag);
    if (props) {
      for (const [key, value] of Object.entries(props)) {
        if (value === null || value === undefined || value === false) continue;
        if (key === 'class') {
          el.className = Array.isArray(value) ? value.filter(Boolean).join(' ') : String(value);
        } else if (key === 'text') {
          el.textContent = String(value);
        } else if (key === 'dataset') {
          for (const [dataKey, dataValue] of Object.entries(value)) {
            if (dataValue !== undefined && dataValue !== null) el.dataset[dataKey] = String(dataValue);
          }
        } else if (key === 'style' && value && typeof value === 'object') {
          for (const [styleKey, styleValue] of Object.entries(value)) {
            if (styleKey.startsWith('--')) el.style.setProperty(styleKey, styleValue);
            else el.style[styleKey] = styleValue;
          }
        } else if (key.startsWith('on') && typeof value === 'function') {
          el.addEventListener(key.slice(2).toLowerCase(), value);
        } else if (value === true) {
          el.setAttribute(key, '');
        } else {
          el.setAttribute(key, String(value));
        }
      }
    }
    appendChildren(el, children);
    return el;
  }

  function icon(name, size = 18, extraClass = '') {
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', `icon ${extraClass}`.trim());
    svg.setAttribute('width', String(size));
    svg.setAttribute('height', String(size));
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('focusable', 'false');
    const use = document.createElementNS(SVG_NS, 'use');
    use.setAttribute('href', `#i-${name}`);
    svg.appendChild(use);
    return svg;
  }

  function setUseIcon(svg, name) {
    if (!svg) return;
    const use = svg.querySelector('use');
    if (use) use.setAttribute('href', `#i-${name}`);
  }

  function eqEl() {
    return h(
      'span',
      { class: 'eq', 'aria-hidden': 'true' },
      h('span'),
      h('span'),
      h('span'),
      h('span')
    );
  }

  function fillCover(container, url, size = 20, eager = false) {
    container.replaceChildren();
    if (!url) {
      container.appendChild(icon('music', size));
      return;
    }
    const img = h('img', {
      src: url,
      alt: '',
      loading: eager ? 'eager' : 'lazy',
      draggable: 'false',
      onError: () => {
        container.replaceChildren(icon('music', size));
      },
    });
    container.appendChild(img);
  }

  function setRangeFill(input, percent) {
    input.style.setProperty('--fill', `${Math.max(0, Math.min(100, percent))}%`);
  }

  /* --------------------------------- Toasts -------------------------------- */

  function showToast(message, options = {}) {
    if (!message) return;
    const tone = options.tone || 'success';
    const duration = options.duration || (tone === 'error' ? 5200 : 2800);
    const node = h(
      'div',
      { class: `toast toast-${tone}`, role: tone === 'error' ? 'alert' : 'status' },
      icon(tone === 'error' ? 'alert-circle' : tone === 'info' ? 'sparkles' : 'check', 16),
      h('span', { text: String(message) })
    );
    els.toastRegion.appendChild(node);
    while (els.toastRegion.children.length > 3) {
      els.toastRegion.firstElementChild.remove();
    }
    setTimeout(() => {
      node.classList.add('is-leaving');
      setTimeout(() => node.remove(), 220);
    }, duration);
  }

  /* ------------------------------- Library model ---------------------------- */

  function sanitizeLocalLibrary(input) {
    const source = input && typeof input === 'object' ? input : {};
    const queue = core.uniqueTracks(source.queue).slice(0, 400);
    const recent = core.uniqueTracks(source.recent).slice(0, 80);
    const queuedIds = new Set(queue.map((track) => track.bvid));
    const currentBvid =
      typeof source.currentBvid === 'string' && queuedIds.has(source.currentBvid)
        ? source.currentBvid
        : null;
    const volume = Number.isFinite(Number(source.volume))
      ? core.clamp(Number(source.volume), 0, 1)
      : 0.8;
    const history = [];
    if (Array.isArray(source.searchHistory)) {
      for (const raw of source.searchHistory) {
        const value = core.cleanString(raw, 80);
        if (value && !history.includes(value)) history.push(value);
        if (history.length >= 12) break;
      }
    }
    const favoriteCollections = core.normalizeFavoriteCollections(
      source.favoriteCollections,
      source.favorites
    );
    const activeFavoriteCollectionId = favoriteCollections.some(
      (collection) => collection.id === source.activeFavoriteCollectionId
    )
      ? source.activeFavoriteCollectionId
      : favoriteCollections[0].id;
    const targetCollection =
      favoriteCollections.find(
        (collection) =>
          collection.kind === 'managed' &&
          collection.id === source.favoriteTargetCollectionId
      ) || favoriteCollections.find((collection) => collection.kind === 'managed');
    return {
      queue,
      currentBvid,
      recent,
      repeatMode: core.REPEAT_MODES.includes(source.repeatMode) ? source.repeatMode : 'list',
      volume,
      muted: Boolean(source.muted),
      searchHistory: history,
      priorityAccounts: core.applyPriorityAccountDefaults(
        source.priorityAccounts,
        source.priorityDefaultsVersion
      ),
      prioritySearchMode: core.PRIORITY_SEARCH_MODES.includes(source.prioritySearchMode)
        ? source.prioritySearchMode
        : 'prefer',
      priorityDefaultsVersion: core.PRIORITY_DEFAULTS_VERSION,
      priorityStats: core.normalizePriorityStats(source.priorityStats),
      priorityAttribution: core.normalizePriorityAttribution(source.priorityAttribution),
      favoriteCollections,
      activeFavoriteCollectionId,
      favoriteTargetCollectionId: targetCollection
        ? targetCollection.id
        : favoriteCollections[0].id,
    };
  }





  function persistLibrarySoon() {
    if (!api) return;
    if (ui.saveTimer) clearTimeout(ui.saveTimer);
    ui.saveTimer = setTimeout(() => {
      ui.saveTimer = null;
      api.saveLibrary(state.library);
    }, 160);
  }

  function persistLibraryNow() {
    if (!api) return;
    if (ui.saveTimer) {
      clearTimeout(ui.saveTimer);
      ui.saveTimer = null;
    }
    api.saveLibrary(state.library);
  }

  function getCurrentTrack() {
    const id = state.library.currentBvid;
    if (!id) return null;
    return (
      state.library.queue.find((track) => track.bvid === id) ||
      state.library.favoriteCollections
        .flatMap((collection) => collection.tracks)
        .find((track) => track.bvid === id) ||
      state.library.recent.find((track) => track.bvid === id) ||
      null
    );
  }

  function queueIndexOf(bvid) {
    return state.library.queue.findIndex((track) => track.bvid === bvid);
  }

  function isFavorite(bvid) {
    const collection = favoriteTargetCollection();
    return Boolean(collection && collection.tracks.some((track) => track.bvid === bvid));
  }

  function rememberSearch(query) {
    const value = core.cleanString(query, 80);
    if (!value) return;
    state.library.searchHistory = [
      value,
      ...state.library.searchHistory.filter((item) => item !== value),
    ].slice(0, 12);
    persistLibrarySoon();
  }

  /**
   * Add one track to the queue. Returns { added, exists, full }.
   * If the queue has no current track, the newly added track becomes current (but is not auto-played).
   */
  function insertQueueTrack(track, options = {}) {
    const clean = core.normalizeTrack(track);
    if (!clean) return { added: false, exists: false, full: false };
    const existing = queueIndexOf(clean.bvid);
    if (existing >= 0) return { added: false, exists: true, full: false, index: existing };
    if (state.library.queue.length >= 400) return { added: false, exists: false, full: true };
    let insertAt = state.library.queue.length;
    if (options.afterCurrent) {
      const currentIndex = queueIndexOf(state.library.currentBvid);
      if (currentIndex >= 0) insertAt = currentIndex + 1;
    }
    state.library.queue.splice(insertAt, 0, clean);
    if (!state.library.currentBvid) state.library.currentBvid = clean.bvid;
    return { added: true, exists: false, full: false, index: insertAt };
  }

  function addRecent(track) {
    const clean = core.normalizeTrack(track);
    if (!clean) return;
    state.library.recent = [
      clean,
      ...state.library.recent.filter((item) => item.bvid !== clean.bvid),
    ].slice(0, 80);
  }

  function addSingleToQueue(track) {
    const hadCurrent = Boolean(state.library.currentBvid);
    const result = insertQueueTrack(track, { afterCurrent: false });
    if (!result.added) {
      showToast(result.exists ? '这首歌已经在播放队列里了' : '播放队列已满（最多 400 首）', {
        tone: 'info',
      });
      return;
    }
    persistLibrarySoon();
    updateNav();
    if (!hadCurrent && state.library.currentBvid) {
      ui.lastPlayerTrackKey = '';
      updatePlayerTrackInfo();
      updatePlayerControls();
      updateProgressUI();
    }
    if (state.view === 'search') {
      updateRowStates();
    } else if (state.view !== 'browser') {
      renderViewContent(els.musicView.scrollTop);
    }
    showToast('已加入播放队列');
  }

  function addTracksToQueue(tracks) {
    const list = core.uniqueTracks(tracks);
    if (!list.length) return;
    const hadCurrent = Boolean(state.library.currentBvid);
    let added = 0;
    let full = false;
    for (const track of list) {
      const result = insertQueueTrack(track, { afterCurrent: false });
      if (result.added) added += 1;
      if (result.full) {
        full = true;
        break;
      }
    }
    if (!added) {
      showToast(full ? '播放队列已满（最多 400 首）' : '这些歌都已经在播放队列里了', {
        tone: 'info',
      });
      return;
    }
    persistLibrarySoon();
    updateNav();
    if (!hadCurrent && state.library.currentBvid) {
      ui.lastPlayerTrackKey = '';
      updatePlayerTrackInfo();
      updatePlayerControls();
      updateProgressUI();
    }
    if (state.view === 'search') {
      updateRowStates();
    } else if (state.view !== 'browser') {
      renderViewContent(els.musicView.scrollTop);
    }
    showToast(
      full
        ? `已加入 ${added} 首，队列已达 400 首上限`
        : `已加入播放队列 · ${added} 首`
    );
  }

  function playAll(tracks) {
    const list = core.uniqueTracks(tracks).slice(0, 400);
    if (!list.length) return;
    state.library.queue = list;
    state.library.currentBvid = list[0].bvid;
    persistLibrarySoon();
    updateNav();
    startTrack(list[0]);
  }

  /* -------------------------------- Playback ------------------------------- */

  function syncPlaybackClasses() {
    const playing = state.player.status === 'playing';
    els.musicView.classList.toggle('is-playing', playing);
    const mini = els.musicView.querySelector('[data-mini-play]');
    if (mini) {
      setUseIcon(mini.querySelector('svg'), playing ? 'pause' : 'play');
      mini.title = playing ? '暂停' : '播放';
      mini.setAttribute('aria-label', playing ? '暂停' : '播放');
    }
  }

  function updateDurationLabels(bvid, seconds) {
    if (!bvid || !(seconds > 0)) return;
    els.musicView.querySelectorAll('[data-duration-for]').forEach((node) => {
      if (node.dataset.durationFor === bvid) node.textContent = core.formatTime(seconds);
    });
  }

  function getPlaybackCurrent() {
    const track = getCurrentTrack();
    if (!track) return 0;
    if (state.player.bvid === track.bvid) return Number(state.player.currentTime) || 0;
    return 0;
  }

  function getPlaybackDuration() {
    const track = getCurrentTrack();
    if (!track) return 0;
    const live = state.player.bvid === track.bvid ? Number(state.player.duration) || 0 : 0;
    return live > 0 ? live : Number(track.durationSeconds) || 0;
  }

  function updateProgressUI() {
    const track = getCurrentTrack();
    const current = getPlaybackCurrent();
    const duration = getPlaybackDuration();
    if (!track) {
      if (!ui.seeking) {
        els.currentTime.textContent = '0:00';
        els.totalTime.textContent = '0:00';
        els.seekSlider.value = '0';
        els.seekSlider.disabled = true;
        setRangeFill(els.seekSlider, 0);
      }
    } else {
      els.seekSlider.disabled = false;
      if (!ui.seeking) {
        els.currentTime.textContent = core.formatTime(current);
        els.totalTime.textContent = core.formatTime(duration);
        const percent = duration > 0 ? core.clamp((current / duration) * 100, 0, 100) : 0;
        els.seekSlider.value = String(Math.round(percent * 10));
        setRangeFill(els.seekSlider, percent);
      }
    }
    const miniProgress = els.musicView.querySelector('[data-mini-progress]');
    if (miniProgress) {
      const percent = duration > 0 ? core.clamp((current / duration) * 100, 0, 100) : 0;
      miniProgress.style.width = `${percent}%`;
    }
  }

  function updateMiniPlayback() {
    const mini = els.musicView.querySelector('[data-mini-play]');
    if (!mini) return;
    const playing = state.player.status === 'playing';
    setUseIcon(mini.querySelector('svg'), playing ? 'pause' : 'play');
    mini.title = playing ? '暂停' : '播放';
    mini.setAttribute('aria-label', playing ? '暂停' : '播放');
  }

  function updateVolumeUI() {
    const volume = core.clamp(Number(state.library.volume) || 0, 0, 1);
    const muted = Boolean(state.library.muted);
    els.volumeSlider.value = String(Math.round(volume * 100));
    setRangeFill(els.volumeSlider, volume * 100);
    let iconName = 'volume-2';
    if (muted || volume <= 0.001) iconName = 'volume-x';
    else if (volume < 0.5) iconName = 'volume-1';
    setUseIcon(els.volumeIcon, iconName);
    els.volumeBtn.title = muted ? '取消静音' : '静音';
    els.volumeBtn.setAttribute('aria-label', muted ? '取消静音' : '静音');
    els.volumeBtn.classList.toggle('is-on', muted);
  }

  function updatePlayerTrackInfo() {
    const track = getCurrentTrack();
    const target = favoriteTargetCollection();
    const favorite = track ? isFavorite(track.bvid) : false;
    const key = track
      ? `${track.bvid}|${track.cover}|${favorite ? 1 : 0}|${target ? target.id : ''}`
      : '';
    if (key === ui.lastPlayerTrackKey) return;
    ui.lastPlayerTrackKey = key;
    if (!track) {
      els.playerCover.classList.add('cover-fallback');
      fillCover(els.playerCover, '', 22);
      els.playerTitle.textContent = '选一首歌开始播放';
      els.playerArtist.textContent = '从搜索或 B 站浏览器开始';
      els.playerTitleBtn.title = '还没有播放的歌曲';
      els.playerLikeBtn.disabled = true;
      els.playerLikeBtn.classList.remove('is-favorite');
      els.playerLikeBtn.setAttribute('aria-pressed', 'false');
      els.playerLikeBtn.title = '收藏当前歌曲';
      els.playerLikeBtn.replaceChildren(icon('heart', 18));
      return;
    }
    els.playerCover.classList.remove('cover-fallback');
    fillCover(els.playerCover, track.cover, 22, true);
    els.playerTitle.textContent = track.title;
    els.playerArtist.textContent = track.author || 'B 站视频';
    els.playerTitleBtn.title = track.title;
    els.playerLikeBtn.disabled = false;
    els.playerLikeBtn.classList.toggle('is-favorite', favorite);
    els.playerLikeBtn.setAttribute('aria-pressed', favorite ? 'true' : 'false');
    els.playerLikeBtn.title = target
      ? favorite
        ? `取消收藏（${target.name}）并取消点赞`
        : `收藏到「${target.name}」并一键三连`
      : '收藏当前歌曲';
    els.playerLikeBtn.replaceChildren(icon(favorite ? 'heart-fill' : 'heart', 18));
  }

  function updatePlayerControls() {
    const status = state.player.status;
    const loading = status === 'loading';
    const playing = status === 'playing';
    els.playIcon.replaceChildren(icon(loading ? 'loader' : playing ? 'pause' : 'play', 20, loading ? 'spin' : ''));
    els.playBtn.setAttribute('aria-label', loading ? '正在加载' : playing ? '暂停' : '播放');
    els.playBtn.title = loading ? '正在加载…' : playing ? '暂停' : '播放';
    els.playBtn.setAttribute('aria-busy', loading ? 'true' : 'false');
    els.playBtn.classList.toggle('is-loading', loading);

    const mode = state.library.repeatMode;
    setUseIcon(els.repeatBtn.querySelector('svg'), REPEAT_ICONS[mode] || 'repeat');
    els.repeatBtn.title = `${REPEAT_LABELS[mode] || '列表循环'}（点击切换）`;
    els.repeatBtn.setAttribute('aria-label', `切换播放模式，当前${REPEAT_LABELS[mode] || '列表循环'}`);
    els.repeatBtn.classList.toggle('is-on', mode !== 'list');

    els.prevBtn.disabled = state.library.queue.length === 0;
    els.nextBtn.disabled = state.library.queue.length === 0;
  }

  async function togglePlay() {
    const track = getCurrentTrack();
    if (!track) {
      if (state.library.queue.length) startTrack(state.library.queue[0]);
      else {
        showToast('先搜索一首喜欢的歌，再开始播放', { tone: 'info' });
        focusSearch();
      }
      return;
    }
    if (state.player.status === 'loading') return;
    const attached =
      state.player.attached &&
      state.player.bvid === track.bvid &&
      ['playing', 'paused'].includes(state.player.status);
    if (!attached) {
      startTrack(track);
      return;
    }
    try {
      await api.player.toggle();
    } catch (error) {
      showToast(error.message || '播放操作失败，请稍后重试。', { tone: 'error' });
    }
  }

  function skip(direction) {
    const queue = state.library.queue;
    if (!queue.length) {
      showToast('播放队列还是空的，先搜索一首歌吧', { tone: 'info' });
      return;
    }
    const currentIndex = queueIndexOf(state.library.currentBvid);
    const mode = state.library.repeatMode === 'one' ? 'list' : state.library.repeatMode;
    if (
      direction === 'prev' &&
      currentIndex >= 0 &&
      state.player.attached &&
      state.player.bvid === queue[currentIndex].bvid &&
      (Number(state.player.currentTime) || 0) > 5
    ) {
      state.player = { ...state.player, currentTime: 0, ended: false };
      updateProgressUI();
      api.player.seek(0).catch(() => {});
      return;
    }
    const next =
      direction === 'next'
        ? core.nextIndex({ length: queue.length, currentIndex, mode, random: Math.random })
        : core.prevIndex({ length: queue.length, currentIndex, mode: 'shuffle', random: Math.random });
    if (next >= 0) startTrack(queue[next]);
  }

  function setRepeatMode(mode, options = {}) {
    if (!core.REPEAT_MODES.includes(mode) || state.library.repeatMode === mode) return;
    state.library.repeatMode = mode;
    persistLibrarySoon();
    updatePlayerControls();
    if (state.view === 'nowplaying') renderViewContent(els.musicView.scrollTop);
    if (options.silent !== true) {
      showToast(`播放模式 · ${REPEAT_LABELS[mode]}`, { tone: 'info' });
    }
  }

  function cycleRepeatMode() {
    setRepeatMode(core.cycleRepeat(state.library.repeatMode));
  }

  function seekPreviewFromSlider() {
    const percent = core.clamp(Number(els.seekSlider.value) / 10, 0, 100);
    setRangeFill(els.seekSlider, percent);
    els.currentTime.textContent = core.formatTime((percent / 100) * getPlaybackDuration());
  }

  function commitSeekFromSlider() {
    const track = getCurrentTrack();
    if (!track) return;
    const duration = getPlaybackDuration();
    if (!(duration > 0)) return;
    const percent = core.clamp(Number(els.seekSlider.value) / 10, 0, 100);
    if (!state.player.attached || state.player.bvid !== track.bvid) {
      ui.seeking = false;
      updateProgressUI();
      showToast('当前没有处于播放页面的视频，请点击播放按钮重新加载。', { tone: 'info' });
      return;
    }
    const target = core.clamp((percent / 100) * duration, 0, Math.max(0, duration - 0.2));
    state.player = { ...state.player, currentTime: target, ended: false };
    updateProgressUI();
    api.player.seek(target).catch((error) => {
      showToast(error.message || '跳转进度失败，请稍后重试。', { tone: 'error' });
    });
  }

  function toggleMute() {
    const nextMuted = !state.library.muted;
    const previousVolume = state.library.volume;
    let nextVolume = state.library.volume;
    if (!nextMuted && nextVolume <= 0.001) nextVolume = 0.5;
    ui.lastVolumeControlAt = Date.now();
    state.library.muted = nextMuted;
    state.library.volume = nextVolume;
    state.player.muted = nextMuted;
    state.player.volume = nextVolume;
    updateVolumeUI();
    persistLibrarySoon();
    api.player.setMuted(nextMuted).catch(() => {});
    if (nextVolume !== previousVolume) api.player.setVolume(nextVolume).catch(() => {});
  }

  function onVolumeSliderInput() {
    const value = core.clamp(Number(els.volumeSlider.value) / 100, 0, 1);
    ui.lastVolumeControlAt = Date.now();
    state.library.volume = value;
    state.player.volume = value;
    if (value > 0 && state.library.muted) {
      state.library.muted = false;
      state.player.muted = false;
      api.player.setMuted(false).catch(() => {});
    }
    updateVolumeUI();
    persistLibrarySoon();
    api.player.setVolume(value).catch(() => {});
  }

  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }


















  function startTrack(trackInput) {
    const clean = core.normalizeTrack(trackInput);
    if (!clean) return;
    let existingIndex = queueIndexOf(clean.bvid);
    if (existingIndex === -1) {
      const result = insertQueueTrack(clean, { afterCurrent: true });
      if (!result.added) {
        showToast(result.full ? '播放队列已满（最多 400 首）' : '无法把这首歌加入播放队列', {
          tone: 'error',
        });
        return;
      }
      existingIndex = queueIndexOf(clean.bvid);
    }
    if (existingIndex >= 0) {
      state.library.queue[existingIndex] = { ...state.library.queue[existingIndex], ...clean };
    }
    state.library.currentBvid = clean.bvid;
    armPriorityPlay(clean.bvid);
    addRecent(clean);
    state.player = {
      ...state.player,
      status: 'loading',
      bvid: clean.bvid,
      attached: false,
      currentTime: 0,
      duration: clean.durationSeconds || 0,
      buffered: 0,
      paused: true,
      ended: false,
      readyState: 0,
      error: null,
      errorCode: null,
    };
    ui.lastPlayerTrackKey = '';
    ui.lastErrorKey = null;
    persistLibrarySoon();
    updateNav();
    updatePlayerTrackInfo();
    updatePlayerControls();
    updateProgressUI();
    syncPlaybackClasses();

    if (state.view === 'search') {
      updateRowStates();
    } else if (state.view !== 'browser') {
      renderViewContent(els.musicView.scrollTop);
    }

    api.player
      .play(clean, { volume: state.library.volume, muted: state.library.muted })
      .then((result) => {
        if (result && result.ok === false && state.library.currentBvid === clean.bvid) {
          // The main process normally emits an error state just before resolving;
          // only fill in if that message was not received (e.g. it arrived before the listener).
          if (state.player.status === 'loading') {
            state.player = {
              ...state.player,
              status: 'error',
              attached: false,
              paused: true,
              error: result.error || '播放失败，请稍后重试。',
              errorCode: result.errorCode || 'PLAYBACK_ERROR',
            };
            showPlayerError(state.player.error, clean.bvid);
            updatePlayerControls();
            updateProgressUI();
            syncPlaybackClasses();
          }
        }
      })
      .catch((error) => {
        if (state.library.currentBvid !== clean.bvid) return;
        state.player = {
          ...state.player,
          status: 'error',
          attached: false,
          paused: true,
          error: error.message || '播放失败，请稍后重试。',
          errorCode: error.code || 'PLAY_ERROR',
        };
        showPlayerError(state.player.error, clean.bvid);
        updatePlayerControls();
        updateProgressUI();
        syncPlaybackClasses();
      });
  }

  function showPlayerError(message, bvid) {
    const key = `${bvid || ''}|${message || ''}`;
    if (ui.lastErrorKey === key) return;
    ui.lastErrorKey = key;
    if (message) showToast(message, { tone: 'error', duration: 5600 });
  }

  function handleTrackEnded() {
    const track = getCurrentTrack();
    if (!track) return;
    const queue = state.library.queue;
    if (!queue.length) return;
    if (state.library.repeatMode === 'one') {
      startTrack(track);
      return;
    }
    const currentIndex = queueIndexOf(state.library.currentBvid);
    const next = core.nextIndex({
      length: queue.length,
      currentIndex,
      mode: state.library.repeatMode,
      random: Math.random,
    });
    if (next >= 0 && queue[next]) startTrack(queue[next]);
  }

  function removeFromQueue(bvid) {
    const queue = state.library.queue;
    const index = queueIndexOf(bvid);
    if (index < 0) return;
    const wasCurrent = state.library.currentBvid === bvid;
    const scroll = els.musicView.scrollTop;
    queue.splice(index, 1);
    if (wasCurrent) {
      if (!queue.length) {
        state.library.currentBvid = null;
        persistLibrarySoon();
        ui.lastPlayerTrackKey = '';
        state.player = {
          ...state.player,
          status: 'idle',
          bvid: null,
          attached: false,
          currentTime: 0,
          buffered: 0,
          paused: true,
          ended: false,
          readyState: 0,
          error: null,
          errorCode: null,
        };
        api.player.stop().catch(() => {});
        updateNav();
        updatePlayerTrackInfo();
        updatePlayerControls();
        updateProgressUI();
        syncPlaybackClasses();
        if (state.view === 'queue' || state.view === 'nowplaying') renderViewContent(scroll);
        showToast('已移出正在播放的歌曲', { tone: 'info' });
      } else {
        const next = queue[Math.min(index, queue.length - 1)];
        state.library.currentBvid = next.bvid;
        startTrack(next);
        showToast('已切换到下一首', { tone: 'info' });
      }
      return;
    }
    persistLibrarySoon();
    updateNav();
    if (state.view === 'queue') renderViewContent(scroll);
    showToast('已移出播放队列', { tone: 'info' });
  }

  function clearQueue() {
    if (!state.library.queue.length) return;
    const hadCurrent = Boolean(state.library.currentBvid);
    state.library.queue = [];
    state.library.currentBvid = null;
    persistLibrarySoon();
    ui.lastPlayerTrackKey = '';
    state.player = {
      ...state.player,
      status: 'idle',
      bvid: null,
      attached: false,
      currentTime: 0,
      duration: 0,
      buffered: 0,
      paused: true,
      ended: false,
      readyState: 0,
      error: null,
      errorCode: null,
    };
    api.player.stop().catch(() => {});
    updateNav();
    updatePlayerTrackInfo();
    updatePlayerControls();
    updateProgressUI();
    syncPlaybackClasses();
    if (hadCurrent) showToast('播放队列已清空', { tone: 'info' });
    if (state.view === 'queue' || state.view === 'nowplaying') {
      renderViewContent(0);
    } else if (state.view === 'discover') {
      renderViewContent(els.musicView.scrollTop);
    } else if (state.view === 'search') {
      updateRowStates();
    }
  }

  function clearQueueFromView() {
    if (!state.library.queue.length) return;
    clearQueue();
  }

  function clearRecent() {
    if (!state.library.recent.length) return;
    state.library.recent = [];
    persistLibrarySoon();
    if (state.view === 'recent') renderViewContent(0);
    showToast('最近播放记录已清空', { tone: 'info' });
  }

  function playShuffledFromQueue() {
    const queue = state.library.queue;
    if (!queue.length) return;
    state.library.repeatMode = 'shuffle';
    persistLibrarySoon();
    updatePlayerControls();
    const currentIndex = queueIndexOf(state.library.currentBvid);
    let index;
    if (queue.length === 1) {
      index = 0;
    } else {
      index = core.nextIndex({
        length: queue.length,
        currentIndex,
        mode: 'shuffle',
        random: Math.random,
      });
      if (index === currentIndex) index = (currentIndex + 1) % queue.length;
    }
    startTrack(queue[index]);
    showToast('随机播放已开启', { tone: 'info' });
  }

  async function openCurrentInBrowser() {
    const track = getCurrentTrack();
    if (!track) return;
    const loaded =
      state.player.attached &&
      state.player.bvid === track.bvid &&
      ['playing', 'paused'].includes(state.player.status);
    setView('browser');
    if (!loaded) startTrack(track);
  }

  async function openBrowserLogin() {
    if (state.account.loggedIn) {
      showToast(`已登录 B 站：${state.account.uname || '账号已连接'}`, { tone: 'info' });
      return;
    }
    setView('browser');
    try {
      await api.browser.login();
      showToast('请在内嵌网页里登录 B 站，扫码或密码登录都可以。', {
        tone: 'info',
        duration: 4200,
      });
    } catch (error) {
      showToast(error.message || '无法打开 B 站登录页。', { tone: 'error' });
    }
  }

  /* ---------------------------------- Views -------------------------------- */

  function updateNav() {
    document.querySelectorAll('.nav-item').forEach((item) => {
      const active = item.dataset.view === state.view;
      item.classList.toggle('is-active', active);
      if (active) item.setAttribute('aria-current', 'page');
      else item.removeAttribute('aria-current');
    });
    const queueCount = state.library.queue.length;
    els.navQueueCount.textContent = String(queueCount);
    els.navQueueCount.hidden = queueCount === 0;
    const activeCollection = activeFavoriteCollection();
    const favoriteCount = activeCollection ? activeCollection.tracks.length : 0;
    els.navFavoriteCount.textContent = String(favoriteCount);
    els.navFavoriteCount.hidden = favoriteCount === 0;
    const hasSearch = state.search.hasSearched && state.search.items.length > 0;
    els.navSearchCount.textContent = hasSearch ? String(state.search.items.length) : '';
    els.navSearchCount.hidden = !hasSearch;
    const priorityCount = priorityEnabledCount();
    els.navPriorityCount.textContent = String(priorityCount);
    els.navPriorityCount.hidden = priorityCount === 0;
  }

  function updateHeader() {
    const meta = VIEW_META[state.view] || VIEW_META.discover;
    els.viewEyebrow.textContent = meta.eyebrow;
    els.viewTitle.textContent = meta.title;
  }

  function updateAccountUI() {
    const account = state.account || {};
    els.accountAvatar.replaceChildren();
    if (account.loggedIn && account.face) {
      const img = h('img', {
        src: account.face,
        alt: '',
        draggable: 'false',
        onError: () => {
          els.accountAvatar.replaceChildren(icon('user', 17));
        },
      });
      els.accountAvatar.appendChild(img);
    } else {
      els.accountAvatar.appendChild(icon('user', 17));
    }
    els.accountName.textContent = account.loggedIn ? account.uname || '已登录 B 站' : '未登录 B 站';
    els.accountHint.textContent = account.loggedIn
      ? 'B 站会话已连接'
      : account.checked === false
        ? '登录状态暂不可查 · 点击登录'
        : '点击登录，同步 B 站账号';
    els.accountCard.title = account.loggedIn ? 'B 站已登录' : '登录 B 站账号';
    els.browserLoginLabel.textContent = account.loggedIn ? '已登录' : '登录 B 站';
    els.browserLoginBtn.classList.toggle('is-success', Boolean(account.loggedIn));
    els.browserLoginBtn.title = account.loggedIn
      ? `已登录：${account.uname || 'B 站账号'}`
      : '打开 B 站登录页';
  }

  function updateBrowserChrome() {
    const browser = state.browser;
    els.browserBack.disabled = !browser.canGoBack;
    els.browserForward.disabled = !browser.canGoForward;
    els.browserReload.title = browser.isLoading ? '停止加载' : '刷新';
    els.browserReload.setAttribute('aria-label', browser.isLoading ? '停止加载' : '刷新');
    setUseIcon(els.browserReload.querySelector('svg'), browser.isLoading ? 'x' : 'refresh');
    els.browserLoadingDot.hidden = !browser.isLoading;
    els.browserProgress.classList.toggle('is-loading', Boolean(browser.isLoading));
    els.browserErrorBar.hidden = !browser.error;
    els.browserErrorText.textContent = browser.error || '';
    els.browserAddress.title = browser.url || '';
    let display = 'bilibili.com';
    if (browser.url) {
      try {
        const url = new URL(browser.url);
        display = `${url.hostname.replace(/^www\./i, '')}${url.pathname === '/' ? '' : url.pathname}`;
      } catch {
        display = browser.url;
      }
    }
    els.browserUrlText.textContent = display;
  }


























  /* ----------------------------- Priority accounts -------------------------- */







  /**
   * Credit a search to each account that returned matches (even if only the best
   * five reach the visible priority section), and remember where candidates came
   * from so playback usage can be attributed later.
   */


















  function renderViewContent(scrollTop) {
    if (state.view === 'browser') return;
    const target =
      scrollTop === undefined || scrollTop === null
        ? scrollPositions[state.view] || 0
        : scrollTop;
    let content;
    switch (state.view) {
      case 'discover':
        content = renderDiscover();
        break;
      case 'search':
        content = renderSearchView();
        break;
      case 'nowplaying':
        content = renderNowPlaying();
        break;
      case 'queue':
        content = renderQueueView();
        break;
      case 'recent':
        content = renderRecentView();
        break;
      case 'favorites':
        content = renderFavoritesView();
        break;
      case 'accounts':
        content = renderAccountsView();
        break;
      default:
        content = h('div');
    }
    els.musicView.replaceChildren(content);
    els.musicView.scrollTop = Math.max(0, target);
    scrollPositions[state.view] = els.musicView.scrollTop;
    syncPlaybackClasses();
    updateMiniPlayback();
    updateProgressUI();
    updateDurationLabelsForCurrent();
  }



  /* --------------------------------- Search -------------------------------- */







  /* ------------------------------- Navigation ------------------------------ */

  function setView(view, options = {}) {
    if (!VIEW_META[view]) return;
    const previous = state.view;
    if (previous !== 'browser' && view === 'browser') {
      scrollPositions[previous] = els.musicView.scrollTop;
    }
    state.view = view;
    els.musicView.hidden = view === 'browser';
    els.browserView.hidden = view !== 'browser';
    updateHeader();
    updateNav();
    if (view !== 'browser') {
      if (!options.deferRender) {
        const target =
          options.scrollTop !== undefined
            ? options.scrollTop
            : scrollPositions[view] || 0;
        renderViewContent(target);
      }
      if (ui.browserNativeVisible) {
        api.browser.setVisible(false);
        ui.browserNativeVisible = false;
      }
    }
    if (view === 'favorites') scheduleFavoriteSync();
    if (previous === 'browser' && view !== 'browser') {
      api.refreshAccount().catch(() => {});
    } else if (view === 'accounts') {
      api.refreshAccount().catch(() => {});
    }
    scheduleBrowserSync();
  }

  function measureBrowserBounds() {
    const rect = els.browserViewport.getBoundingClientRect();
    if (rect.width < 4 || rect.height < 4) return null;
    return {
      x: Math.round(rect.left),
      y: Math.round(rect.top),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
    };
  }

  function scheduleBrowserSync() {
    if (ui.syncFrame) cancelAnimationFrame(ui.syncFrame);
    ui.syncFrame = requestAnimationFrame(() => {
      ui.syncFrame = 0;
      if (!api || !ui.mounted) return;
      if (state.view === 'browser') {
        if (els.browserView.hidden) return;
        const bounds = measureBrowserBounds();
        if (!bounds) return;
        if (ui.browserNativeVisible) api.browser.setBounds(bounds);
        else {
          api.browser.setVisible(true, bounds);
          ui.browserNativeVisible = true;
        }
      } else if (ui.browserNativeVisible) {
        api.browser.setVisible(false);
        ui.browserNativeVisible = false;
      }
    });
  }

  async function browserCommand(command) {
    try {
      const result = await api.browser[command]();
      if (result && typeof result === 'object') {
        state.browser = { ...state.browser, ...result };
        updateBrowserChrome();
      }
    } catch (error) {
      showToast(error.message || '浏览器操作失败，请稍后重试。', { tone: 'error' });
    }
  }

  /* -------------------------------- Events -------------------------------- */

  function handlePlayerState(next) {
    if (!next || typeof next !== 'object') return;
    state.player = next;
    if (
      typeof next.volume === 'number' &&
      Date.now() - ui.lastVolumeControlAt > 800 &&
      Math.abs(next.volume - state.library.volume) > 0.002
    ) {
      state.library.volume = core.clamp(next.volume, 0, 1);
      persistLibrarySoon();
      updateVolumeUI();
    }
    if (
      typeof next.muted === 'boolean' &&
      Date.now() - ui.lastVolumeControlAt > 800 &&
      next.muted !== state.library.muted
    ) {
      state.library.muted = next.muted;
      persistLibrarySoon();
      updateVolumeUI();
    }
    if (next.bvid && next.duration > 0) {
      const track = state.library.queue.find((item) => item.bvid === next.bvid);
      if (track && Math.abs((track.durationSeconds || 0) - next.duration) >= 1) {
        track.durationSeconds = Math.round(next.duration);
        persistLibrarySoon();
        updateDurationLabels(next.bvid, track.durationSeconds);
      }
    }
    if (next.status === 'error' && next.error) {
      showPlayerError(next.error, next.bvid || '');
    } else if (next.status !== 'error') {
      ui.lastErrorKey = null;
    }
    if (next.status === 'ended' && next.bvid === state.library.currentBvid) {
      if (!ui.endedHandled) {
        ui.endedHandled = true;
        handleTrackEnded();
      }
    } else if (next.status !== 'ended') {
      ui.endedHandled = false;
    }
    updatePlayerControls();
    updateProgressUI();
    syncPlaybackClasses();
    updateMiniPlayback();
    if (next.status === 'playing' && !next.paused && next.bvid) {
      recordPriorityPlayIfReady(next.bvid);
    }
  }

  function handlePlayerTrack(payload) {
    const track = core.normalizeTrack(payload && payload.track);
    if (!track) return;
    let index = queueIndexOf(track.bvid);
    if (index === -1) {
      if (state.library.queue.length >= 400) {
        showToast('播放队列已满，当前浏览器视频没有加入队列。', { tone: 'error' });
      } else {
        const currentIndex = queueIndexOf(state.library.currentBvid);
        const insertAt = currentIndex >= 0 ? currentIndex + 1 : state.library.queue.length;
        state.library.queue.splice(insertAt, 0, track);
      }
    } else {
      state.library.queue[index] = { ...state.library.queue[index], ...track };
    }
    state.library.currentBvid = track.bvid;
    armPriorityPlay(track.bvid);
    addRecent(track);
    persistLibrarySoon();
    ui.lastPlayerTrackKey = '';
    updateNav();
    updatePlayerTrackInfo();
    updatePlayerControls();
    updateProgressUI();
    if (state.view === 'search') {
      updateRowStates();
    } else if (state.view !== 'browser') {
      renderViewContent(els.musicView.scrollTop);
    }
    showToast(`已同步 B 站浏览器中的视频：${track.title}`, {
      tone: 'info',
      duration: 3200,
    });
  }

  function handleAccount(next) {
    const account = next && typeof next === 'object' ? next : { loggedIn: false };
    const wasLoggedIn = Boolean(state.account && state.account.loggedIn);
    const wasChecked = Boolean(state.account && state.account.checked);
    const previousUname = state.account && state.account.uname;
    const previousMid = String((state.account && state.account.mid) || '');
    const nextMid = String(account.mid || '');
    state.account = account;
    updateAccountUI();
    if (!wasLoggedIn && account.loggedIn) {
      showToast(`B 站登录成功：${account.uname || '账号已连接'}`, { tone: 'success' });
    }
    if (
      state.view === 'accounts' &&
      (wasLoggedIn !== Boolean(account.loggedIn) ||
        wasChecked !== Boolean(account.checked) ||
        previousUname !== account.uname)
    ) {
      renderViewContent(els.musicView.scrollTop);
    }
    if (wasLoggedIn !== Boolean(account.loggedIn) || previousMid !== nextMid) {
      ui.favoriteLastSyncAt = 0;
      ui.favoriteSyncError = '';
      if (state.view === 'favorites') {
        renderViewContent(els.musicView.scrollTop);
      }
    }
    if (state.view === 'favorites' && account.loggedIn) {
      scheduleFavoriteSync({ force: true });
    }
  }

  function handleBrowserState(next) {
    if (!next || typeof next !== 'object') return;
    state.browser = { ...state.browser, ...next };
    updateBrowserChrome();
    scheduleBrowserSync();
  }

  function onGlobalKeydown(event) {
    const target = event.target;
    const tag = target && target.tagName ? target.tagName.toLowerCase() : '';
    const typing =
      tag === 'input' ||
      tag === 'textarea' ||
      tag === 'select' ||
      (target && target.isContentEditable);
    const modifier = event.metaKey || event.ctrlKey;

    if (modifier && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      focusSearch();
      return;
    }
    if (typing) return;

    if (event.code === 'Space') {
      const interactive = target && target.closest && target.closest('button, a, [role="button"]');
      if (!interactive) {
        event.preventDefault();
        togglePlay();
      }
      return;
    }
    if (modifier && event.key.toLowerCase() === 'n') {
      event.preventDefault();
      skip('next');
      return;
    }
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      if (!state.player.attached || !getCurrentTrack()) return;
      event.preventDefault();
      const duration = getPlaybackDuration();
      const delta = event.key === 'ArrowRight' ? 5 : -5;
      const nextTime = core.clamp(
        getPlaybackCurrent() + delta,
        0,
        Math.max(0, duration - 0.2)
      );
      state.player = { ...state.player, currentTime: nextTime, ended: false };
      updateProgressUI();
      api.player.seek(nextTime).catch(() => {});
      return;
    }
    if (event.key.toLowerCase() === 'm') {
      event.preventDefault();
      toggleMute();
    }
  }

  function bindStaticEvents() {
    document.querySelectorAll('.nav-item').forEach((item) => {
      item.addEventListener('click', () => setView(item.dataset.view));
    });
    els.searchForm.addEventListener('submit', onSearchSubmit);
    els.searchInput.addEventListener('input', updateSearchClear);
    els.searchInput.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') els.searchInput.blur();
    });
    els.searchClear.addEventListener('click', () => {
      els.searchInput.value = '';
      updateSearchClear();
      els.searchInput.focus();
    });
    els.accountCard.addEventListener('click', () => openBrowserLogin());
    els.browserLoginBtn.addEventListener('click', () => openBrowserLogin());
    els.browserBack.addEventListener('click', () => browserCommand('back'));
    els.browserForward.addEventListener('click', () => browserCommand('forward'));
    els.browserReload.addEventListener('click', () => browserCommand('reload'));
    els.browserHome.addEventListener('click', () => browserCommand('home'));
    els.browserExternal.addEventListener('click', async () => {
      try {
        await api.browser.openExternal();
        showToast('已在系统浏览器中打开当前页面', { tone: 'info' });
      } catch (error) {
        showToast(error.message || '无法在系统浏览器中打开。', { tone: 'error' });
      }
    });

    els.playBtn.addEventListener('click', () => togglePlay());
    els.prevBtn.addEventListener('click', () => skip('prev'));
    els.nextBtn.addEventListener('click', () => skip('next'));
    els.repeatBtn.addEventListener('click', () => cycleRepeatMode());
    els.playerCover.addEventListener('click', () => setView('nowplaying'));
    els.playerTitleBtn.addEventListener('click', () => setView('nowplaying'));
    els.playerQueueBtn.addEventListener('click', () => setView('queue'));
    els.playerLikeBtn.addEventListener('click', () => toggleFavoriteCurrent());
    els.volumeBtn.addEventListener('click', () => toggleMute());
    els.volumeSlider.addEventListener('input', onVolumeSliderInput);
    els.seekSlider.addEventListener('input', () => {
      ui.seeking = true;
      seekPreviewFromSlider();
    });
    els.seekSlider.addEventListener('change', () => {
      if (!ui.seeking) return;
      ui.seeking = false;
      commitSeekFromSlider();
    });
    window.addEventListener('pointerup', () => {
      if (!ui.seeking) return;
      setTimeout(() => {
        if (!ui.seeking) return;
        ui.seeking = false;
        commitSeekFromSlider();
      }, 50);
    });

    els.musicView.addEventListener(
      'scroll',
      () => {
        if (state.view !== 'browser') scrollPositions[state.view] = els.musicView.scrollTop;
      },
      { passive: true }
    );
    window.addEventListener('resize', scheduleBrowserSync);
    new ResizeObserver(() => scheduleBrowserSync()).observe(els.browserViewport);
    window.addEventListener('keydown', onGlobalKeydown);
    window.addEventListener('beforeunload', () => {
      if (!api) return;
      if (ui.saveTimer) {
        clearTimeout(ui.saveTimer);
        ui.saveTimer = null;
      }
      api.saveLibrary(state.library);
    });
  }

  /* ---------------------------------- Boot --------------------------------- */

  async function boot() {
    if (!api || !core) {
      els.musicView.replaceChildren(
        h(
          'div',
          { class: 'empty-state' },
          h('div', { class: 'empty-icon' }, icon('alert-circle', 30)),
          h('h2', { text: '播放器没有正确启动' }),
          h('p', { text: '预加载脚本没有就绪，请关闭应用后重新启动。' })
        )
      );
      return;
    }
    document.documentElement.dataset.platform = api.platform || 'unknown';
    if (api.platform !== 'darwin') els.searchShortcut.textContent = 'Ctrl K';
    ui.mounted = true;
    bindStaticEvents();

    const [libraryResult, accountResult, playerResult, browserResult] =
      await Promise.allSettled([
        api.getLibrary(),
        api.getAccount(),
        api.player.getState(),
        api.browser.getState(),
      ]);
    if (libraryResult.status === 'fulfilled') {
      state.library = sanitizeLocalLibrary(libraryResult.value);
    }
    if (accountResult.status === 'fulfilled') {
      state.account = accountResult.value || { loggedIn: false };
    }
    if (playerResult.status === 'fulfilled' && playerResult.value) {
      state.player = { ...state.player, ...playerResult.value };
    }
    if (browserResult.status === 'fulfilled' && browserResult.value) {
      state.browser = { ...state.browser, ...browserResult.value };
    }
    // Audio preferences are owned by the library. Don't let the browser controller's
    // default volume overwrite the saved value before the first track starts.
    state.player.volume = state.library.volume;
    state.player.muted = state.library.muted;
    if (!state.library.currentBvid) {
      state.player = {
        ...state.player,
        status: 'idle',
        bvid: null,
        attached: false,
        currentTime: 0,
        paused: true,
        ended: false,
      };
    }

    subscriptions.push(api.player.onState(handlePlayerState));
    subscriptions.push(api.player.onTrack(handlePlayerTrack));
    subscriptions.push(api.browser.onState(handleBrowserState));
    subscriptions.push(api.onAccount(handleAccount));

    updateAccountUI();
    updateBrowserChrome();
    updateNav();
    updatePlayerTrackInfo();
    updatePlayerControls();
    updateProgressUI();
    updateVolumeUI();
    updateSearchClear();
    state.view = 'discover';
    els.musicView.hidden = false;
    els.browserView.hidden = true;
    updateHeader();
    renderViewContent(0);
    updateNav();
  }

  boot().catch((error) => {
    console.error('[BiliTune] boot failed', error);
    if (els.musicView) {
      els.musicView.replaceChildren(
        emptyState({
          iconName: 'alert-circle',
          title: '启动时遇到问题',
          text: (error && error.message) || '请关闭应用后重新启动，或查看终端里的错误信息。',
        })
      );
    }
  });
})();
