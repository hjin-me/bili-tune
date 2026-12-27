import * as core from '../../domain/index.js';
import * as priorityAccountsApp from '../../application/priority-accounts.js';

import { createLibraryViews } from './features/library-views.js';
import { createAccountsFeature } from './features/accounts.js';
import { createSearchFeature } from './features/search.js';
import { createFavoritesFeature } from './features/favorites.js';
import { createPlaybackFeature } from './features/playback.js';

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
  const playbackFeature = createPlaybackFeature(presentationScope);

  const presentationFeatures = {
    ...libraryViewsFeature,
    ...accountsFeature,
    ...searchFeature,
    ...favoritesFeature,
    ...playbackFeature,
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