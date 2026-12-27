import * as core from '../shared/player-core.js';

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
  let searchSequence = 0;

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

  function favoriteCollectionById(id) {
    return state.library.favoriteCollections.find((collection) => collection.id === id) || null;
  }

  function activeFavoriteCollection() {
    return (
      favoriteCollectionById(state.library.activeFavoriteCollectionId) ||
      state.library.favoriteCollections[0] ||
      null
    );
  }

  function favoriteTargetCollection() {
    const collections = state.library.favoriteCollections;
    return (
      collections.find(
        (collection) =>
          collection.kind === 'managed' &&
          collection.id === state.library.favoriteTargetCollectionId
      ) ||
      collections.find((collection) => collection.kind === 'managed') ||
      collections[0] ||
      null
    );
  }

  function favoriteCollectionsWithTrack(bvid) {
    return state.library.favoriteCollections.filter((collection) =>
      collection.tracks.some((track) => track.bvid === bvid)
    );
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

  function newFavoriteCollectionId() {
    return `fav-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }

  function managedFavoriteCollections() {
    return state.library.favoriteCollections.filter(
      (collection) => collection.kind === 'managed'
    );
  }

  function favoriteFolderToStored(folder, parsed) {
    return {
      id: String(folder.id),
      fid: folder.fid ? String(folder.fid) : '',
      title: folder.title || '',
      volume: parsed && parsed.volume ? parsed.volume : 1,
      mediaCount: Math.max(0, Math.floor(Number(folder.mediaCount) || 0)),
    };
  }

  function favoriteFolderGroupsFromApi(folders) {
    const groups = new Map();
    for (const folder of Array.isArray(folders) ? folders : []) {
      const parsed = core.parseFavoriteFolderTitle(folder.title);
      if (!parsed) continue;
      if (!groups.has(parsed.name)) groups.set(parsed.name, []);
      groups.get(parsed.name).push(favoriteFolderToStored(folder, parsed));
    }
    for (const list of groups.values()) list.sort((a, b) => a.volume - b.volume);
    return groups;
  }

  function uniqueFavoriteCollectionName(base) {
    const cleaned = core.cleanString(base, 30) || '导入的收藏夹';
    const used = new Set(
      state.library.favoriteCollections.map((collection) => collection.name.toLowerCase())
    );
    if (!used.has(cleaned.toLowerCase())) return cleaned;
    for (let index = 2; index < 100; index += 1) {
      const candidate = `${cleaned}（${index}）`;
      if (!used.has(candidate.toLowerCase())) return candidate;
    }
    return `${cleaned}（导入）`;
  }

  function sameFavoriteTrackSet(left, right) {
    const first = Array.isArray(left) ? left : [];
    const second = Array.isArray(right) ? right : [];
    if (first.length !== second.length) return false;
    const ids = new Set(first.map((track) => track.bvid));
    return second.every((track) => ids.has(track.bvid));
  }

  async function syncFavoritesFromRemote() {
    if (!state.account || !state.account.loggedIn) return { skipped: true };
    const mid = String(state.account.mid || '').trim();
    if (!/^\d+$/.test(mid)) {
      throw new Error('无法确定当前 B 站账号，请重新登录后再试。');
    }
    ui.favoriteSyncing = true;
    ui.favoriteSyncError = '';
    if (state.view === 'favorites') renderViewContent(els.musicView.scrollTop);
    let migrated = 0;
    try {
      let folders = await api.favorites.listFolders(mid);
      const managed = managedFavoriteCollections();
      const firstManaged = managed[0] || null;
      const legacy = folders.filter((folder) =>
        core.parseLegacyFavoriteFolderTitle(folder.title)
      );
      if (legacy.length && firstManaged) {
        const titles = new Set(folders.map((folder) => folder.title));
        legacy.sort(
          (left, right) =>
            core.parseLegacyFavoriteFolderTitle(left.title).volume -
            core.parseLegacyFavoriteFolderTitle(right.title).volume
        );
        for (const folder of legacy) {
          const volume = core.parseLegacyFavoriteFolderTitle(folder.title).volume;
          const title = core.favoriteFolderTitle(firstManaged.name, volume);
          if (titles.has(title)) continue;
          await api.favorites.renameFolder(folder.id, title);
          titles.add(title);
        }
        folders = await api.favorites.listFolders(mid);
      }
      const groups = favoriteFolderGroupsFromApi(folders);
      for (const collection of managed) {
        let group = groups.get(collection.name) || [];
        const linked = Boolean(
          collection.remote &&
            String(collection.remote.mid || '') === mid &&
            Array.isArray(collection.remote.folders) &&
            collection.remote.folders.length > 0
        );
        if (!group.length && collection.tracks.length > 0) {
          const title = core.favoriteFolderTitle(collection.name, 1);
          const created = await api.favorites.createFolder(title);
          const stored = favoriteFolderToStored(created, { volume: 1 });
          stored.title = title;
          group = [stored];
          groups.set(collection.name, group);
        }
        const remoteTracks = [];
        const seen = new Set();
        for (const folder of group) {
          const result = await api.favorites.folderItems(folder.id);
          if (result && result.folder) {
            folder.mediaCount = Math.max(
              Number(folder.mediaCount) || 0,
              Number(result.mediaCount) || 0
            );
          }
          for (const track of Array.isArray(result && result.tracks) ? result.tracks : []) {
            if (seen.has(track.bvid)) continue;
            seen.add(track.bvid);
            remoteTracks.push(track);
          }
        }
        if (!linked) {
          const missing = collection.tracks.filter((track) => !seen.has(track.bvid));
          for (const track of missing) {
            let folder = group.find(
              (item) => item.mediaCount < core.FAVORITE_FOLDER_MAX_ITEMS
            );
            if (!folder) {
              const nextVolume =
                group.reduce((max, item) => Math.max(max, item.volume), 0) + 1;
              if (nextVolume > core.FAVORITE_COLLECTION_MAX_VOLUMES) {
                throw new Error(
                  `「${collection.name}」已达到 ${core.FAVORITE_COLLECTION_MAX_VOLUMES} 个 B 站收藏夹的上限。`
                );
              }
              const title = core.favoriteFolderTitle(collection.name, nextVolume);
              const created = await api.favorites.createFolder(title);
              folder = favoriteFolderToStored(created, { volume: nextVolume });
              folder.title = title;
              group.push(folder);
            }
            await api.favorites.addFavorite({ bvid: track.bvid, folderId: folder.id });
            folder.mediaCount = Math.min(
              core.FAVORITE_FOLDER_MAX_ITEMS,
              folder.mediaCount + 1
            );
            remoteTracks.push(track);
            seen.add(track.bvid);
            migrated += 1;
            await sleep(260);
          }
        }
        collection.tracks = remoteTracks;
        collection.remote = {
          mid,
          folders: group
            .slice()
            .sort((a, b) => a.volume - b.volume)
            .map((item) => ({
              id: item.id,
              fid: item.fid || '',
              title: item.title || '',
              volume: item.volume,
              mediaCount: Math.max(
                0,
                Math.min(core.FAVORITE_FOLDER_MAX_ITEMS, Number(item.mediaCount) || 0)
              ),
            })),
        };
        persistLibraryNow();
      }
      ui.favoriteLastSyncAt = Date.now();
      updateNav();
      if (state.view === 'favorites') {
        renderViewContent(els.musicView.scrollTop);
      } else if (state.view === 'search' || state.view === 'nowplaying') {
        ui.lastPlayerTrackKey = '';
        updatePlayerTrackInfo();
        if (state.view === 'search') updateRowStates();
      }
      if (migrated > 0) {
        showToast(`已将 ${migrated} 首本地收藏迁移到 B 站收藏夹`, {
          tone: 'success',
          duration: 4800,
        });
      }
      return { ok: true, migrated };
    } catch (error) {
      ui.favoriteSyncError = error instanceof Error ? error.message : String(error);
      throw error;
    } finally {
      ui.favoriteSyncing = false;
      if (state.view === 'favorites') renderViewContent(els.musicView.scrollTop);
    }
  }

  function ensureFavoriteSync(options = {}) {
    if (!state.account || !state.account.loggedIn) return Promise.resolve({ skipped: true });
    if (ui.favoriteSyncPromise) return ui.favoriteSyncPromise;
    const force = Boolean(options.force);
    if (
      !force &&
      ui.favoriteLastSyncAt &&
      Date.now() - ui.favoriteLastSyncAt < 15000
    ) {
      return Promise.resolve({ ok: true, cached: true });
    }
    const promise = Promise.resolve()
      .then(() => syncFavoritesFromRemote())
      .finally(() => {
        if (ui.favoriteSyncPromise === promise) ui.favoriteSyncPromise = null;
      });
    ui.favoriteSyncPromise = promise;
    return promise;
  }

  function scheduleFavoriteSync(options = {}) {
    const promise = ensureFavoriteSync(options);
    promise.catch(() => {});
    return promise;
  }

  async function refreshFavoriteCollections() {
    if (ui.favoriteSyncing) return;
    if (!state.account || !state.account.loggedIn) {
      showToast('请先登录 B 站账号。', { tone: 'info', duration: 3000 });
      return;
    }
    try {
      await ensureFavoriteSync({ force: true });
    } catch (error) {
      showToast(error.message || '同步 B 站收藏夹失败，请稍后重试。', {
        tone: 'error',
        duration: 5200,
      });
    }
  }

  function selectFavoriteCollection(id) {
    const collection = favoriteCollectionById(id);
    if (!collection) return;
    state.library.activeFavoriteCollectionId = id;
    if (collection.kind === 'managed') {
      state.library.favoriteTargetCollectionId = id;
    }
    persistLibraryNow();
    ui.lastPlayerTrackKey = '';
    updateNav();
    updatePlayerTrackInfo();
    if (state.view === 'favorites') renderViewContent(els.musicView.scrollTop);
    if (collection.kind === 'managed') scheduleFavoriteSync();
  }

  async function ensureFavoriteFolderForCollection(collection) {
    const mid = String(state.account.mid || '').trim();
    const folders = await api.favorites.listFolders(mid);
    let group = favoriteFolderGroupsFromApi(folders).get(collection.name) || [];
    let folder = group.find((item) => item.mediaCount < core.FAVORITE_FOLDER_MAX_ITEMS) || null;
    if (!folder) {
      const nextVolume = group.reduce((max, item) => Math.max(max, item.volume), 0) + 1;
      if (nextVolume > core.FAVORITE_COLLECTION_MAX_VOLUMES) {
        throw new Error(
          `「${collection.name}」已达到 ${core.FAVORITE_COLLECTION_MAX_VOLUMES} 个 B 站收藏夹的上限。`
        );
      }
      const title = core.favoriteFolderTitle(collection.name, nextVolume);
      const created = await api.favorites.createFolder(title);
      folder = favoriteFolderToStored(created, { volume: nextVolume });
      folder.title = title;
      group.push(folder);
    }
    group.sort((a, b) => a.volume - b.volume);
    collection.remote = {
      mid,
      folders: group.map((item) => ({
        id: item.id,
        fid: item.fid || '',
        title: item.title || '',
        volume: item.volume,
        mediaCount: Math.max(
          0,
          Math.min(core.FAVORITE_FOLDER_MAX_ITEMS, Number(item.mediaCount) || 0)
        ),
      })),
    };
    const chosen = collection.remote.folders.find((item) => item.id === folder.id) || folder;
    persistLibrarySoon();
    return chosen;
  }

  function favoriteActionSummary(collection, result) {
    const parts = [];
    if (result.like && result.like.status === 'done') parts.push('已点赞');
    else if (result.like && result.like.status === 'already') parts.push('此前已点赞');
    if (result.coin && result.coin.status === 'done') {
      parts.push(
        result.coin.before > 0
          ? `已补投 ${result.coin.added} 枚币`
          : `已投 ${result.coin.added} 枚币`
      );
    } else if (result.coin && result.coin.status === 'already') {
      parts.push('此前已投币');
    }
    let text = `已收藏到「${collection.name}」`;
    if (parts.length) text += ` · ${parts.join(' · ')}`;
    const errors = Array.isArray(result.errors) ? result.errors : [];
    if (errors.length) {
      const failed = errors
        .map(
          (entry) =>
            `${entry.action === 'like' ? '点赞' : entry.action === 'coin' ? '投币' : entry.action}失败${
              entry.message ? `：${entry.message}` : ''
            }`
        )
        .join('；');
      text += `（${failed}）`;
    }
    return text;
  }

  async function addFavoriteToTarget(collection, clean) {
    const folder = await ensureFavoriteFolderForCollection(collection);
    const result = await api.favorites.favoriteVideo({
      bvid: clean.bvid,
      folderId: folder.id,
    });
    const stored = collection.remote.folders.find((item) => item.id === folder.id);
    if (stored && stored.mediaCount < core.FAVORITE_FOLDER_MAX_ITEMS) {
      stored.mediaCount = Math.min(core.FAVORITE_FOLDER_MAX_ITEMS, stored.mediaCount + 1);
    }
    if (!collection.tracks.some((track) => track.bvid === clean.bvid)) {
      collection.tracks.unshift(clean);
    }
    persistLibraryNow();
    ui.lastPlayerTrackKey = '';
    updatePlayerTrackInfo();
    updateNav();
    if (state.view === 'favorites' || state.view === 'nowplaying') {
      renderViewContent(els.musicView.scrollTop);
    } else if (state.view === 'search') {
      updateRowStates();
    }
    showToast(favoriteActionSummary(collection, result), {
      tone: result.errors && result.errors.length ? 'info' : 'success',
      duration: result.errors && result.errors.length ? 6500 : 4400,
    });
  }

  async function removeFavoriteFromTarget(collection, clean) {
    const folders = (collection.remote && collection.remote.folders) || [];
    if (!folders.length) {
      throw new Error('没有找到可移除的 B 站收藏夹，请先点击“刷新”再试。');
    }
    const result = await api.favorites.unfavoriteVideo({
      bvid: clean.bvid,
      folderIds: folders.map((folder) => folder.id),
    });
    collection.tracks = collection.tracks.filter((track) => track.bvid !== clean.bvid);
    persistLibraryNow();
    ui.lastPlayerTrackKey = '';
    updatePlayerTrackInfo();
    updateNav();
    if (state.view === 'favorites' || state.view === 'nowplaying') {
      renderViewContent(els.musicView.scrollTop);
    } else if (state.view === 'search') {
      updateRowStates();
    }
    const errors = Array.isArray(result.errors) ? result.errors : [];
    if (errors.length) {
      showToast(`已取消收藏，但取消点赞失败：${errors[0].message || '请稍后重试'}`, {
        tone: 'info',
        duration: 5600,
      });
    } else if (result.like && result.like.status === 'not-liked') {
      showToast('已取消收藏（该视频此前未点赞）', { tone: 'info' });
    } else {
      showToast('已取消收藏并取消点赞', { tone: 'info' });
    }
  }

  async function toggleFavorite(track, options = {}) {
    const clean = core.normalizeTrack(track);
    if (!clean) return;
    if (ui.favoriteActionBusy) {
      showToast('正在处理上一个收藏操作，请稍候。', { tone: 'info', duration: 2200 });
      return;
    }
    if (!state.account || !state.account.loggedIn) {
      showToast('请先登录 B 站，再收藏歌曲并同步到 B 站收藏夹。', {
        tone: 'error',
        duration: 4400,
      });
      return;
    }
    ui.favoriteActionBusy = true;
    try {
      await ensureFavoriteSync();
      const target = favoriteTargetCollection();
      if (!target) throw new Error('没有可用的收藏夹。');
      const exists = target.tracks.some((item) => item.bvid === clean.bvid);
      if (exists) {
        await removeFavoriteFromTarget(target, clean);
      } else {
        await addFavoriteToTarget(target, clean);
      }
    } catch (error) {
      showToast(error.message || '收藏操作失败，请稍后重试。', {
        tone: 'error',
        duration: 5600,
      });
    } finally {
      ui.favoriteActionBusy = false;
      ui.lastPlayerTrackKey = '';
      updatePlayerTrackInfo();
    }
  }

  function toggleFavoriteCurrent() {
    const track = getCurrentTrack();
    if (!track) return;
    toggleFavorite(track);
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

  function chipButtons(queries) {
    return queries.map((query) =>
      h('button', {
        class: 'chip',
        type: 'button',
        text: query,
        title: `搜索：${query}`,
        onClick: () => triggerSearch(query),
      })
    );
  }

  function emptyState({ iconName = 'music', title, text, actions = [], chips = [] }) {
    const root = h(
      'div',
      { class: 'empty-state' },
      h('div', { class: 'empty-icon' }, icon(iconName, 30)),
      h('h2', { text: title }),
      h('p', { text })
    );
    if (actions.length) root.appendChild(h('div', { class: 'empty-actions' }, actions));
    if (chips.length) root.appendChild(h('div', { class: 'chips' }, chipButtons(chips)));
    return root;
  }

  function noticeBar({ iconName = 'alert-circle', text, actionLabel, onAction, tone = 'warn' }) {
    return h(
      'div',
      { class: `notice-bar notice-${tone}`, role: 'status' },
      icon(iconName, 16),
      h('span', { class: 'notice-text', text }),
      actionLabel
        ? h('button', { class: 'notice-action', type: 'button', text: actionLabel, onClick: onAction })
        : null
    );
  }

  function resultSectionHeader({ iconName = 'star', title, subtitle }) {
    return h(
      'div',
      { class: 'result-section-head' },
      h('span', { class: 'result-section-title' }, icon(iconName, 15), h('strong', { text: title })),
      subtitle ? h('span', { class: 'result-section-sub', text: subtitle }) : null
    );
  }

  function buildMiniTrack(track) {
    const clean = core.normalizeTrack(track);
    if (!clean) return null;
    const current = state.library.currentBvid === clean.bvid;
    const cover = h('span', { class: 'mini-cover' });
    fillCover(cover, clean.cover, 17);
    return h(
      'button',
      {
        class: `mini-track${current ? ' is-current' : ''}`,
        type: 'button',
        dataset: { bvid: clean.bvid },
        title: `播放：${clean.title}`,
        onClick: () => startTrack(clean),
      },
      cover,
      h(
        'span',
        { class: 'mini-copy' },
        h('strong', { text: clean.title }),
        h('span', { text: clean.author || 'B 站视频' })
      ),
      h('span', {
        class: 'mini-duration',
        dataset: { durationFor: clean.bvid },
        text: core.formatTime(clean.durationSeconds),
      })
    );
  }

  function buildStats(track, options = {}) {
    const children = [
      h(
        'span',
        { class: 'track-stat' },
        icon('play', 11),
        core.formatCount(track.viewCount)
      ),
    ];
    // Space-search rows don't always carry a favourite count; don't show a fake zero.
    if (!options.priority || track.favoriteCount > 0) {
      children.push(
        h(
          'span',
          { class: 'track-stat' },
          icon('heart', 11),
          core.formatCount(track.favoriteCount)
        )
      );
    }
    return h('div', { class: 'track-stats' }, children);
  }

  function buildTrackRow(trackInput, index, options = {}) {
    const track = core.normalizeTrack(trackInput);
    if (!track) return null;
    const mode = options.mode || 'search';
    const current = state.library.currentBvid === track.bvid;
    const priorityResult = Boolean(options.priority);
    const cover = h('span', { class: 'track-cover' });
    fillCover(cover, track.cover, 20);
    const main = h(
      'button',
      {
        class: 'track-main',
        type: 'button',
        title: `播放：${track.title}`,
        onClick: (event) => {
          event.currentTarget.blur();
          startTrack(track);
        },
      },
      h(
        'span',
        { class: 'track-index' },
        h('span', { class: 'num', text: String(index + 1).padStart(2, '0') }),
        eqEl()
      ),
      cover,
      h(
        'span',
        { class: 'track-copy' },
        h('span', { class: 'track-title', text: track.title }),
        h(
          'span',
          { class: 'track-author' },
          h('b', { text: track.author || 'B 站视频' }),
          priorityResult
            ? h(
                'span',
                { class: 'track-priority-tag', title: '来自优先账号' },
                icon('star', 10),
                '优先账号'
              )
            : null
        )
      )
    );
    const row = h(
      'div',
      {
        class: `track-row${current ? ' is-current' : ''}`,
        dataset: {
          bvid: track.bvid,
          rowMode: mode,
          priority: priorityResult ? 'true' : 'false',
        },
      },
      main,
      buildStats(track, { priority: priorityResult }),
      h('span', {
        class: 'track-duration',
        dataset: { durationFor: track.bvid },
        text: core.formatTime(track.durationSeconds),
      })
    );

    if (mode === 'search') {
      row.appendChild(
        h(
          'div',
          { class: 'track-actions' },
          h(
            'button',
            {
              class: 'icon-btn',
              type: 'button',
              title: '加入播放队列',
              'aria-label': '加入播放队列',
              onClick: (event) => {
                event.stopPropagation();
                addSingleToQueue(track);
              },
            },
            icon('circle-plus', 18)
          )
        )
      );
    } else if (mode === 'queue') {
      row.appendChild(
        h(
          'div',
          { class: 'track-actions' },
          h(
            'button',
            {
              class: 'icon-btn',
              type: 'button',
              title: '移出队列',
              'aria-label': '移出队列',
              onClick: (event) => {
                event.stopPropagation();
                removeFromQueue(track.bvid);
              },
            },
            icon('x', 17)
          )
        )
      );
    } else if (mode === 'favorites' && !options.readOnly) {
      row.appendChild(
        h(
          'div',
          { class: 'track-actions' },
          h(
            'button',
            {
              class: 'icon-btn is-favorite',
              type: 'button',
              title: '取消收藏',
              'aria-label': '取消收藏',
              onClick: (event) => {
                event.stopPropagation();
                toggleFavorite(track, { fromList: true });
              },
            },
            icon('heart-fill', 17)
          )
        )
      );
    }
    return row;
  }

  function buildSkeleton(count) {
    const root = h('div', { class: 'skeleton-list', 'aria-hidden': 'true' });
    for (let index = 0; index < count; index += 1) {
      root.appendChild(
        h(
          'div',
          { class: 'skeleton-row' },
          h('span', { class: 'skeleton-block sk-cover' }),
          h(
            'span',
            { class: 'sk-copy' },
            h('span', { class: 'skeleton-block sk-line', style: { width: `${42 - (index % 3) * 6}%` } }),
            h('span', { class: 'skeleton-block sk-line short' })
          ),
          h('span', { class: 'skeleton-block sk-duration' })
        )
      );
    }
    return root;
  }

  function renderDiscover() {
    const current = getCurrentTrack();
    const artTrack = current || state.library.recent[0] || null;
    const heroCover = h('div', { class: 'hero-cover' });
    fillCover(heroCover, artTrack ? artTrack.cover : '', 38, true);
    const hero = h(
      'section',
      { class: 'hero' },
      h(
        'div',
        { class: 'hero-copy' },
        h('span', { class: 'eyebrow-pill' }, icon('sparkles', 14), '你的 B 站音乐库'),
        h(
          'h2',
          {},
          '把喜欢的声音，',
          h('br'),
          h('span', { class: 'gradient-text', text: '从 B 站接进耳机。' })
        ),
        h('p', {
          text: '搜索 B 站视频，自动播放。真实网页在后台运行，登录、清晰度与会员权益都沿用你的 B 站账号。',
        }),
        h(
          'div',
          { class: 'hero-actions' },
          h(
            'button',
            { class: 'btn btn-primary', type: 'button', onClick: () => focusSearch() },
            icon('search', 16),
            '搜索 B 站音乐'
          ),
          h(
            'button',
            { class: 'btn btn-soft', type: 'button', onClick: () => setView('browser') },
            icon('globe', 16),
            '打开 B 站浏览器'
          )
        ),
        h(
          'div',
          { class: 'hero-tags' },
          h('span', { class: 'hero-tag' }, icon('check', 13), '自动搜索并播放'),
          h('span', { class: 'hero-tag' }, icon('check', 13), '内嵌真实网页'),
          h('span', { class: 'hero-tag' }, icon('check', 13), '登录会话持久保存')
        )
      ),
      h(
        'div',
        { class: 'hero-art', 'aria-hidden': 'true' },
        h('div', { class: 'hero-disc' }),
        heroCover,
        h(
          'div',
          { class: 'hero-playing-pill' },
          eqEl(),
          h('span', {
            text: current
              ? state.player.status === 'playing'
                ? '正在播放'
                : '继续聆听'
              : '随时开听',
          })
        )
      )
    );

    const moodGrid = h(
      'div',
      { class: 'mood-grid' },
      MOODS.map((mood, index) =>
        h(
          'button',
          {
            class: `mood-card mood-${index}`,
            type: 'button',
            dataset: { moodIndex: String(index) },
            onClick: () => triggerSearch(mood.query),
          },
          h(
            'span',
            { class: 'mood-top' },
            h('span', { class: 'mood-icon' }, icon(mood.icon, 17)),
            h('span', { class: 'mood-index', text: String(index + 1).padStart(2, '0') })
          ),
          h(
            'span',
            { class: 'mood-copy' },
            h('strong', { text: mood.title }),
            h('span', { text: mood.subtitle })
          )
        )
      )
    );

    const recentTracks = state.library.recent.slice(0, 3);
    const recentPanel = h(
      'section',
      { class: 'panel' },
      h(
        'div',
        { class: 'panel-head' },
        h(
          'div',
          {},
          h('h3', { text: '接着上次听' }),
          h('p', { text: '最近播放的歌，会留在这里。' })
        ),
        recentTracks.length
          ? h(
              'button',
              {
                class: 'section-link',
                type: 'button',
                onClick: () => setView('recent'),
              },
              '全部记录',
              icon('chevron-right', 14)
            )
          : null
      ),
      recentTracks.length
        ? h('div', { class: 'next-list' }, recentTracks.map(buildMiniTrack))
        : h(
            'div',
            { class: 'panel-empty' },
            h('span', { class: 'panel-empty-icon' }, icon('clock', 20)),
            h(
              'span',
              {},
              '还没有播放记录。',
              h('br'),
              '搜索一首喜欢的歌，它会出现在这里。'
            )
          )
    );

    const playing = state.player.status === 'playing';
    const nowCover = h('span', { class: 'now-mini-cover' });
    fillCover(nowCover, current ? current.cover : '', 22, true);
    const nowMini = h(
      'section',
      { class: 'panel now-mini' },
      h(
        'div',
        { class: 'now-mini-top' },
        nowCover,
        h(
          'div',
          { class: 'now-mini-copy' },
          h('strong', { text: current ? current.title : '现在还没有播放' }),
          h('span', { text: current ? current.author || 'B 站视频' : '从搜索或 B 站浏览器开始' })
        ),
        h(
          'button',
          {
            class: 'icon-btn mini-play',
            type: 'button',
            dataset: { miniPlay: 'true' },
            title: playing ? '暂停' : '播放',
            'aria-label': playing ? '暂停' : '播放',
            onClick: (event) => {
              event.stopPropagation();
              togglePlay();
            },
          },
          icon(playing ? 'pause' : 'play', 16)
        )
      ),
      h(
        'div',
        { class: 'now-mini-controls' },
        h('div', { class: 'mini-progress' }, h('span', { 'data-mini-progress': 'true' })),
        h(
          'button',
          {
            class: 'btn btn-ghost btn-sm',
            type: 'button',
            onClick: () => setView('nowplaying'),
          },
          current ? '查看正在播放' : '去看看',
          icon('chevron-right', 14)
        )
      )
    );

    const tips = h(
      'section',
      { class: 'panel tip-card' },
      h('h3', { text: '怎么用' }),
      h(
        'div',
        { class: 'tip-list' },
        TIPS.map((tip, index) =>
          h(
            'div',
            { class: 'tip' },
            h('span', { class: 'tip-num', text: String(index + 1) }),
            h('p', {}, h('strong', { text: tip.title }), tip.text)
          )
        )
      )
    );

    return h(
      'div',
      { class: 'discover' },
      hero,
      h(
        'section',
        { class: 'section' },
        h(
          'div',
          { class: 'section-head' },
          h(
            'div',
            {},
            h('h2', { text: '按心情开听' }),
            h('p', { text: '点一下，就把这一刻的心情交给 B 站。' })
          )
        ),
        moodGrid
      ),
      h('div', { class: 'discover-columns' }, recentPanel, h('div', { class: 'side-stack' }, nowMini, tips))
    );
  }

  function renderNowPlaying() {
    const track = getCurrentTrack();
    if (!track) {
      return emptyState({
        iconName: 'headphones',
        title: '还没有开始播放',
        text: '搜索一首歌，或者在 B 站浏览器里打开一个视频。播放状态、进度和歌单会同步到这里。',
        actions: [
          h(
            'button',
            { class: 'btn btn-primary', type: 'button', onClick: () => focusSearch() },
            icon('search', 16),
            '去搜索音乐'
          ),
          h(
            'button',
            { class: 'btn btn-soft', type: 'button', onClick: () => setView('browser') },
            icon('globe', 16),
            '打开 B 站浏览器'
          ),
        ],
      });
    }

    const favorite = isFavorite(track.bvid);
    const cover = h('div', { class: 'now-cover' });
    fillCover(cover, track.cover, 44, true);
    const meta = [];
    if (track.durationSeconds) {
      meta.push(
        h(
          'span',
          { class: 'meta-chip' },
          icon('clock', 13),
          h('span', { dataset: { durationFor: track.bvid }, text: core.formatTime(track.durationSeconds) })
        )
      );
    }
    if (track.viewCount) {
      meta.push(
        h('span', { class: 'meta-chip' }, icon('play', 12), `${core.formatCount(track.viewCount)} 播放`)
      );
    }
    if (track.favoriteCount) {
      meta.push(
        h('span', { class: 'meta-chip' }, icon('heart', 12), `${core.formatCount(track.favoriteCount)} 收藏`)
      );
    }
    const year = track.publishedAt ? new Date(track.publishedAt * 1000).getFullYear() : null;
    if (year && Number.isFinite(year)) {
      meta.push(h('span', { class: 'meta-chip' }, icon('clock', 12), `${year} 年发布`));
    }

    const hero = h(
      'section',
      { class: 'now-hero' },
      track.cover
        ? h('img', { class: 'now-backdrop', src: track.cover, alt: '', draggable: 'false' })
        : null,
      cover,
      h(
        'div',
        { class: 'now-info' },
        h('p', { class: 'now-label' }, eqEl(), '正在播放'),
        h('h2', { class: 'now-title', text: track.title }),
        h('p', {
          class: 'now-author',
          text: track.author ? `UP 主 · ${track.author}` : '来自 B 站视频',
        }),
        meta.length ? h('div', { class: 'now-meta' }, meta) : null,
        h(
          'div',
          { class: 'now-actions' },
          h(
            'button',
            {
              class: 'btn btn-soft',
              type: 'button',
              'aria-pressed': favorite ? 'true' : 'false',
              onClick: () => toggleFavorite(track),
            },
            icon(favorite ? 'heart-fill' : 'heart', 16),
            favorite ? '已收藏' : '收藏'
          ),
          h(
            'button',
            {
              class: 'btn btn-primary',
              type: 'button',
              id: 'nowOpenInBrowser',
              onClick: () => openCurrentInBrowser(),
            },
            icon('monitor-play', 16),
            '查看 B 站页面'
          )
        ),
        track.description ? h('p', { class: 'now-desc', text: track.description }) : null
      )
    );

    const queue = state.library.queue;
    const index = queueIndexOf(track.bvid);
    const nextTracks = [];
    if (queue.length > 1 && index >= 0) {
      for (let step = 1; step < queue.length && nextTracks.length < 4; step += 1) {
        nextTracks.push(queue[(index + step) % queue.length]);
      }
    }
    const nextPanel = h(
      'section',
      { class: 'panel next-panel' },
      h(
        'div',
        { class: 'panel-head' },
        h(
          'div',
          {},
          h('h3', { text: '接下来播放' }),
          h('p', { text: nextTracks.length ? '来自当前播放队列' : '播放队列' })
        ),
        h(
          'button',
          {
            class: 'section-link',
            type: 'button',
            onClick: () => setView('queue'),
          },
          '查看队列',
          icon('chevron-right', 14)
        )
      ),
      nextTracks.length
        ? h('div', { class: 'next-list' }, nextTracks.map(buildMiniTrack))
        : h('div', {
            class: 'next-empty',
            text: '队列里暂时没有更多歌曲。用顶部的搜索框再添加几首吧。',
          })
    );

    const modePanel = h(
      'section',
      { class: 'panel' },
      h(
        'div',
        { class: 'panel-head' },
        h(
          'div',
          {},
          h('h3', { text: '播放方式' }),
          h('p', { text: `当前：${REPEAT_LABELS[state.library.repeatMode] || '列表循环'}` })
        )
      ),
      h(
        'div',
        { class: 'mode-options' },
        core.REPEAT_MODES.map((mode) =>
          h(
            'button',
            {
              class: `mode-option${state.library.repeatMode === mode ? ' is-on' : ''}`,
              type: 'button',
              onClick: () => setRepeatMode(mode),
            },
            icon(REPEAT_ICONS[mode], 18),
            h(
              'span',
              {},
              h('strong', { text: REPEAT_LABELS[mode] }),
              h('span', { text: REPEAT_DESCRIPTIONS[mode] })
            )
          )
        )
      )
    );

    return h(
      'div',
      { class: 'now-view' },
      hero,
      h('div', { class: 'now-columns' }, nextPanel, modePanel)
    );
  }

  function formatTotalDuration(seconds) {
    const total = Math.max(0, Math.round(Number(seconds) || 0));
    if (total >= 3600) {
      const hours = Math.floor(total / 3600);
      const minutes = Math.round((total % 3600) / 60);
      return `${hours} 小时 ${minutes} 分钟`;
    }
    const minutes = Math.floor(total / 60);
    const secs = total % 60;
    if (minutes === 0) return `${secs} 秒`;
    return `${minutes} 分钟`;
  }

  function renderQueueView() {
    const queue = state.library.queue;
    if (!queue.length) {
      return emptyState({
        iconName: 'list-music',
        title: '播放队列是空的',
        text: '从搜索结果里挑几首歌，或者点一首歌直接开始播放。之后你可以在这里查看、移除和切换播放顺序。',
        actions: [
          h(
            'button',
            { class: 'btn btn-primary', type: 'button', onClick: () => focusSearch() },
            icon('search', 16),
            '去搜索音乐'
          ),
          h(
            'button',
            { class: 'btn btn-soft', type: 'button', onClick: () => setView('browser') },
            icon('globe', 16),
            '打开 B 站浏览器'
          ),
        ],
      });
    }
    const totalSeconds = queue.reduce((sum, track) => sum + (Number(track.durationSeconds) || 0), 0);
    const head = h(
      'div',
      { class: 'page-head' },
      h(
        'div',
        { class: 'page-head-copy' },
        h('p', { class: 'kicker', text: '播放队列' }),
        h('h2', { text: '接下来，都是你想听的' }),
        h('p', {
          text: `共 ${queue.length} 首${totalSeconds > 0 ? ` · 总时长约 ${formatTotalDuration(totalSeconds)}` : ''}`,
        })
      ),
      h(
        'div',
        { class: 'page-actions' },
        h(
          'button',
          {
            class: 'btn btn-soft',
            type: 'button',
            onClick: () => playShuffledFromQueue(),
          },
          icon('shuffle', 15),
          '随机播放'
        ),
        h(
          'button',
          {
            class: 'btn btn-ghost',
            type: 'button',
            id: 'clearQueueBtn',
            onClick: () => clearQueueFromView(),
          },
          icon('trash', 15),
          '清空队列'
        )
      )
    );
    const list = h(
      'div',
      { class: 'track-list' },
      queue.map((track, index) => buildTrackRow(track, index, { mode: 'queue' }))
    );
    return h('div', {}, head, list);
  }

  function renderRecentView() {
    const recent = state.library.recent;
    if (!recent.length) {
      return emptyState({
        iconName: 'clock',
        title: '最近没有播放记录',
        text: '你播放过的歌曲会按时间倒序出现在这里，最多保留最近 80 首。',
        actions: [
          h(
            'button',
            { class: 'btn btn-primary', type: 'button', onClick: () => focusSearch() },
            icon('search', 16),
            '去搜索音乐'
          ),
        ],
      });
    }
    return h(
      'div',
      {},
      h(
        'div',
        { class: 'page-head' },
        h(
          'div',
          { class: 'page-head-copy' },
          h('p', { class: 'kicker', text: '最近播放' }),
          h('h2', { text: '最近听过的歌' }),
          h('p', { text: `共 ${recent.length} 首 · 记录只保存在这台电脑上` })
        ),
        h(
          'div',
          { class: 'page-actions' },
          h(
            'button',
            { class: 'btn btn-soft', type: 'button', onClick: () => playAll(recent) },
            icon('play', 14),
            '播放全部'
          ),
          h(
            'button',
            { class: 'btn btn-ghost', type: 'button', onClick: () => clearRecent() },
            icon('trash', 15),
            '清空记录'
          )
        )
      ),
      h(
        'div',
        { class: 'track-list track-list--no-actions' },
        recent.map((track, index) => buildTrackRow(track, index, { mode: 'recent' }))
      )
    );
  }

  function openTextPromptDialog(options = {}) {
    return new Promise((resolve) => {
      const title = core.cleanString(options.title, 80) || '请输入';
      const description = core.cleanString(options.description, 300);
      const placeholder = core.cleanString(options.placeholder, 200);
      const confirmText = core.cleanString(options.confirmText, 20) || '确定';
      const initialValue = core.cleanString(options.value, 160);
      const maxLength = Math.max(1, Math.min(400, Math.floor(Number(options.maxLength) || 200)));
      const overlay = h('div', { class: 'modal-backdrop', role: 'presentation' });
      let closed = false;
      let onKey;
      const close = (value) => {
        if (closed) return;
        closed = true;
        document.removeEventListener('keydown', onKey, true);
        overlay.remove();
        resolve(value);
      };
      onKey = (event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        close(null);
      };
      const input = h('input', {
        class: 'text-input',
        type: 'text',
        placeholder,
        maxlength: maxLength,
        autocomplete: 'off',
        spellcheck: 'false',
        'aria-label': title,
      });
      input.value = initialValue;
      const form = h(
        'form',
        {
          class: 'modal-card',
          onSubmit: (event) => {
            event.preventDefault();
            close(input.value.trim());
          },
        },
        h('p', { class: 'modal-kicker', text: '收藏夹' }),
        h('h3', { class: 'modal-title', text: title }),
        description ? h('p', { class: 'modal-description', text: description }) : null,
        h('label', { class: 'modal-field' }, h('span', { text: '名称或链接' }), input),
        h(
          'div',
          { class: 'modal-actions' },
          h(
            'button',
            { class: 'btn btn-ghost', type: 'button', onClick: () => close(null) },
            '取消'
          ),
          h('button', { class: 'btn btn-primary', type: 'submit' }, confirmText)
        )
      );
      overlay.addEventListener('mousedown', (event) => {
        if (event.target === overlay) close(null);
      });
      overlay.appendChild(form);
      document.body.appendChild(overlay);
      document.addEventListener('keydown', onKey, true);
      requestAnimationFrame(() => {
        input.focus();
        input.select();
      });
    });
  }

  async function createFavoriteCollectionFlow() {
    if (ui.favoriteDialogOpen) return;
    if (state.library.favoriteCollections.length >= core.FAVORITE_COLLECTION_LIMIT) {
      showToast(`最多可创建 ${core.FAVORITE_COLLECTION_LIMIT} 个本地收藏夹。`, {
        tone: 'info',
        duration: 3600,
      });
      return;
    }
    ui.favoriteDialogOpen = true;
    let value;
    try {
      value = await openTextPromptDialog({
        title: '新建收藏夹',
        description: `本地收藏夹名称最多 ${core.FAVORITE_COLLECTION_NAME_MAX} 个字。在 B 站会创建对应收藏夹「BiliTune-<名称>-01」；超过 1000 首自动分卷。`,
        placeholder: '例如：日语歌',
        confirmText: '创建',
        maxLength: core.FAVORITE_COLLECTION_NAME_MAX,
      });
    } finally {
      ui.favoriteDialogOpen = false;
    }
    if (value === null) return;
    const validation = core.validateFavoriteCollectionName(value);
    if (!validation.ok) {
      showToast(validation.error, { tone: 'error', duration: 4200 });
      return;
    }
    const duplicate = state.library.favoriteCollections.some(
      (collection) => collection.name.toLowerCase() === validation.name.toLowerCase()
    );
    if (duplicate) {
      showToast(`已有同名收藏夹「${validation.name}」。`, { tone: 'error', duration: 3600 });
      return;
    }
    const collection = {
      id: newFavoriteCollectionId(),
      name: validation.name,
      kind: 'managed',
      tracks: [],
      remote: { mid: null, folders: [] },
      source: null,
    };
    state.library.favoriteCollections.push(collection);
    state.library.activeFavoriteCollectionId = collection.id;
    state.library.favoriteTargetCollectionId = collection.id;
    persistLibraryNow();
    ui.lastPlayerTrackKey = '';
    updateNav();
    updatePlayerTrackInfo();
    if (state.view === 'favorites') renderViewContent(els.musicView.scrollTop);
    let message = `已新建收藏夹「${collection.name}」`;
    let tone = 'success';
    if (state.account && state.account.loggedIn) {
      try {
        if (ui.favoriteSyncing && ui.favoriteSyncPromise) {
          await ui.favoriteSyncPromise.catch(() => {});
        }
        const folder = await ensureFavoriteFolderForCollection(collection);
        persistLibraryNow();
        message += `，B 站收藏夹：${folder.title}`;
        if (state.view === 'favorites') renderViewContent(els.musicView.scrollTop);
      } catch (error) {
        tone = 'info';
        message += `；B 站收藏夹创建失败：${error.message || '请稍后重试'}`;
      }
    }
    showToast(message, { tone, duration: tone === 'success' ? 4200 : 6200 });
  }

  async function renameFavoriteCollectionFlow() {
    if (ui.favoriteDialogOpen) return;
    const collection = activeFavoriteCollection();
    if (!collection) return;
    const managed = collection.kind === 'managed';
    ui.favoriteDialogOpen = true;
    let value;
    try {
      value = await openTextPromptDialog({
        title: '重命名收藏夹',
        description: managed
          ? `本地分类名最多 ${core.FAVORITE_COLLECTION_NAME_MAX} 个字；对应的 B 站 BiliTune 收藏夹标题也会一起改名。`
          : '只修改客户端里的显示名称，不会影响导入的文件或 B 站收藏夹。',
        value: collection.name,
        confirmText: '保存',
        maxLength: managed ? core.FAVORITE_COLLECTION_NAME_MAX : 60,
      });
    } finally {
      ui.favoriteDialogOpen = false;
    }
    if (value === null) return;
    let name = core.cleanString(value, managed ? core.FAVORITE_COLLECTION_NAME_MAX : 60);
    if (managed) {
      const validation = core.validateFavoriteCollectionName(value);
      if (!validation.ok) {
        showToast(validation.error, { tone: 'error', duration: 4200 });
        return;
      }
      name = validation.name;
    }
    if (!name) {
      showToast('请输入收藏夹名称。', { tone: 'error', duration: 3600 });
      return;
    }
    if (name === collection.name) return;
    const duplicate = state.library.favoriteCollections.some(
      (candidate) =>
        candidate.id !== collection.id && candidate.name.toLowerCase() === name.toLowerCase()
    );
    if (duplicate) {
      showToast(`已有同名收藏夹「${name}」。`, { tone: 'error', duration: 3600 });
      return;
    }
    const folders =
      managed && collection.remote && Array.isArray(collection.remote.folders)
        ? collection.remote.folders
        : [];
    const renamed = [];
    try {
      for (const folder of folders) {
        const previousTitle = folder.title;
        const title = core.favoriteFolderTitle(name, folder.volume);
        await api.favorites.renameFolder(folder.id, title);
        folder.title = title;
        renamed.push({ id: folder.id, previousTitle });
      }
    } catch (error) {
      for (const item of renamed) {
        try {
          await api.favorites.renameFolder(item.id, item.previousTitle);
        } catch {
          // A later refresh can show the final remote name.
        }
      }
      for (const item of renamed) {
        const folder = folders.find((candidate) => candidate.id === item.id);
        if (folder) folder.title = item.previousTitle;
      }
      showToast(`重命名失败：${error.message || '请稍后重试'}`, {
        tone: 'error',
        duration: 5400,
      });
      return;
    }
    collection.name = name;
    persistLibraryNow();
    ui.lastPlayerTrackKey = '';
    updateNav();
    updatePlayerTrackInfo();
    if (state.view === 'favorites') renderViewContent(els.musicView.scrollTop);
    showToast(
      `已重命名为「${name}」${folders.length ? '，B 站收藏夹已同步改名' : ''}`,
      { tone: 'success', duration: 4200 }
    );
  }

  function favoriteCollectionSummary(collection) {
    const count = collection.tracks.length;
    if (collection.kind === 'imported') {
      const source = collection.source || {};
      let origin = '来自 B 站公开收藏夹';
      if (source.kind === 'file') origin = '来自导入的文件';
      else if (source.ownerName) origin = `来自 @${source.ownerName}`;
      return `共 ${count} 首 · 只读 · ${origin}`;
    }
    if (!state.account || !state.account.loggedIn) {
      return `共 ${count} 首 · 登录后同步到 B 站收藏夹`;
    }
    if (ui.favoriteSyncing) return `共 ${count} 首 · 正在同步 B 站收藏夹…`;
    if (ui.favoriteSyncError) return `共 ${count} 首 · 同步失败，可点击“刷新”重试`;
    const folders =
      collection.remote && Array.isArray(collection.remote.folders)
        ? collection.remote.folders
        : [];
    if (folders.length) {
      return `共 ${count} 首 · B 站收藏夹：${folders[0].title}${
        folders.length > 1 ? ` 等 ${folders.length} 个` : ''
      }`;
    }
    return `共 ${count} 首 · 首次收藏时自动创建 ${core.favoriteFolderTitle(
      collection.name,
      1
    )}`;
  }

  function renderFavoriteCollectionBar(active) {
    const tabs = state.library.favoriteCollections.map((collection) =>
      h(
        'button',
        {
          class: `favorite-collection-tab${collection.id === active.id ? ' is-active' : ''}`,
          type: 'button',
          dataset: { favoriteCollection: collection.id },
          'aria-pressed': collection.id === active.id ? 'true' : 'false',
          title:
            collection.kind === 'imported'
              ? `导入的只读收藏夹，共 ${collection.tracks.length} 首`
              : `本地分类，B 站收藏夹同步，共 ${collection.tracks.length} 首`,
          onClick: () => selectFavoriteCollection(collection.id),
        },
        h('span', { class: 'favorite-collection-tab-name', text: collection.name }),
        h('span', {
          class: 'favorite-collection-tab-count',
          text: String(collection.tracks.length),
        }),
        collection.kind === 'imported'
          ? h('span', { class: 'favorite-collection-tab-tag', text: '只读' })
          : null
      )
    );
    return h(
      'div',
      { class: 'favorite-collection-bar' },
      h(
        'div',
        { class: 'favorite-collection-tabs', role: 'group', 'aria-label': '收藏夹分类' },
        tabs
      ),
      h(
        'div',
        { class: 'favorite-collection-tools' },
        h(
          'button',
          {
            class: 'btn btn-soft btn-sm',
            type: 'button',
            title: '新建本地收藏夹',
            onClick: () => createFavoriteCollectionFlow(),
          },
          icon('plus', 14),
          '新建收藏夹'
        ),
        h(
          'button',
          {
            class: 'btn btn-ghost btn-sm',
            type: 'button',
            title: '重命名当前收藏夹',
            disabled: ui.favoriteSyncing || ui.favoriteActionBusy,
            onClick: () => renameFavoriteCollectionFlow(),
          },
          '重命名'
        ),
        h(
          'button',
          {
            class: 'btn btn-soft btn-sm',
            type: 'button',
            title: '导入别人的公开 B 站收藏夹（只读）',
            onClick: () => importBilibiliFavoriteFlow(),
          },
          icon('link', 14),
          '导入 B站收藏夹'
        ),
        h(
          'button',
          {
            class: 'btn btn-soft btn-sm',
            type: 'button',
            title: '导入 BiliTune 歌单 JSON 文件（只读）',
            onClick: () => importFavoritesPlaylist(),
          },
          icon('upload', 14),
          '导入歌单'
        ),
        h(
          'button',
          {
            class: 'btn btn-ghost btn-sm',
            type: 'button',
            title: '刷新 B 站收藏夹',
            disabled: ui.favoriteSyncing,
            onClick: () => refreshFavoriteCollections(),
          },
          icon('refresh', 14, ui.favoriteSyncing ? 'spin' : ''),
          ui.favoriteSyncing ? '同步中' : '刷新'
        )
      )
    );
  }

  function renderFavoriteNotices(collection) {
    const notices = [];
    if (collection.kind === 'imported') {
      notices.push(
        h(
          'div',
          { class: 'favorite-sync-note' },
          icon('lock', 14),
          h('span', {
            text: '这是从 B 站导入的只读收藏夹，只保存在这台电脑上；不会修改对方的收藏夹，也不会触发点赞、投币。',
          })
        )
      );
      return notices;
    }
    if (!state.account || !state.account.loggedIn) {
      notices.push(
        h(
          'div',
          { class: 'favorite-sync-note' },
          icon('login', 14),
          h('span', { text: '登录 B 站后，收藏会同步到 B 站收藏夹并自动一键三连。' }),
          h(
            'button',
            {
              class: 'btn btn-ghost btn-sm',
              type: 'button',
              onClick: () => openBrowserLogin(),
            },
            '登录 B 站'
          )
        )
      );
    } else if (ui.favoriteSyncError) {
      notices.push(
        h(
          'div',
          { class: 'favorite-sync-note is-error' },
          icon('alert-circle', 14),
          h('span', { text: `同步失败：${ui.favoriteSyncError}` }),
          h(
            'button',
            {
              class: 'btn btn-ghost btn-sm',
              type: 'button',
              onClick: () => refreshFavoriteCollections(),
            },
            '重试'
          )
        )
      );
    } else if (ui.favoriteSyncing) {
      notices.push(
        h(
          'div',
          { class: 'favorite-sync-note' },
          icon('loader', 14, 'spin'),
          h('span', { text: '正在同步 B 站收藏夹…' })
        )
      );
    } else if (
      !collection.remote ||
      !collection.remote.mid ||
      !Array.isArray(collection.remote.folders) ||
      collection.remote.folders.length === 0
    ) {
      notices.push(
        h(
          'div',
          { class: 'favorite-sync-note' },
          icon('link', 14),
          h('span', {
            text: `首次收藏时会自动创建 B 站收藏夹：${core.favoriteFolderTitle(
              collection.name,
              1
            )}`,
          })
        )
      );
    }
    return notices;
  }

  async function exportFavoritesPlaylist() {
    if (ui.playlistBusy) return;
    const collection = activeFavoriteCollection();
    if (!collection || !collection.tracks.length) {
      showToast('还没有可导出的收藏歌曲', { tone: 'info' });
      return;
    }
    ui.playlistBusy = true;
    try {
      const result = await api.exportPlaylist({
        name: collection.name,
        tracks: collection.tracks,
      });
      if (!result || result.canceled) return;
      showToast(`已导出「${collection.name}」共 ${result.count} 首`, {
        tone: 'success',
        duration: 3400,
      });
    } catch (error) {
      showToast(error.message || '导出歌单失败，请稍后重试。', {
        tone: 'error',
        duration: 5000,
      });
    } finally {
      ui.playlistBusy = false;
    }
  }

  async function importFavoritesPlaylist() {
    if (ui.playlistBusy) return;
    if (state.library.favoriteCollections.length >= core.FAVORITE_COLLECTION_LIMIT) {
      showToast(`最多可创建 ${core.FAVORITE_COLLECTION_LIMIT} 个本地收藏夹。`, {
        tone: 'info',
        duration: 3600,
      });
      return;
    }
    ui.playlistBusy = true;
    try {
      const result = await api.importPlaylist();
      if (!result || result.canceled) return;
      if (result.error) {
        showToast(result.error, { tone: 'error', duration: 5200 });
        return;
      }
      const imported = Array.isArray(result.tracks) ? result.tracks : [];
      const fileInvalid = Math.max(0, Number(result.invalidCount) || 0);
      const fileDuplicates = Math.max(0, Number(result.duplicateCount) || 0);
      const fileOverflow = Math.max(0, Number(result.overflowCount) || 0);
      if (!imported.length) {
        const skipped = fileInvalid + fileDuplicates + fileOverflow;
        showToast(
          skipped ? `歌单里没有可导入的歌曲（${skipped} 条被跳过）` : '歌单里没有歌曲',
          { tone: 'info', duration: 4400 }
        );
        return;
      }
      const fromTitle = core.cleanString(result.name, 30);
      const fromFile = core.cleanString(String(result.fileName || '').replace(/\.json$/i, ''), 30);
      const baseName = fromTitle || fromFile || '导入的歌单';
      const duplicate = state.library.favoriteCollections.find(
        (collection) =>
          collection.kind === 'imported' &&
          collection.source &&
          collection.source.kind === 'file' &&
          collection.source.folderTitle === baseName &&
          sameFavoriteTrackSet(collection.tracks, imported)
      );
      if (duplicate) {
        state.library.activeFavoriteCollectionId = duplicate.id;
        persistLibraryNow();
        updateNav();
        ui.lastPlayerTrackKey = '';
        updatePlayerTrackInfo();
        if (state.view === 'favorites') renderViewContent(els.musicView.scrollTop);
        showToast(`这个歌单已经导入过，已切换到「${duplicate.name}」。`, {
          tone: 'info',
          duration: 3800,
        });
        return;
      }
      const name = uniqueFavoriteCollectionName(baseName);
      const collection = {
        id: newFavoriteCollectionId(),
        name,
        kind: 'imported',
        tracks: imported,
        remote: { mid: null, folders: [] },
        source: {
          kind: 'file',
          url: '',
          mid: '',
          mediaId: '',
          folderTitle: baseName,
          ownerName: '',
          importedAt: Date.now(),
        },
      };
      state.library.favoriteCollections.push(collection);
      state.library.activeFavoriteCollectionId = collection.id;
      persistLibraryNow();
      updateNav();
      ui.lastPlayerTrackKey = '';
      updatePlayerTrackInfo();
      if (state.view === 'favorites') renderViewContent(els.musicView.scrollTop);
      const skipped = fileInvalid + fileDuplicates + fileOverflow;
      showToast(
        `已导入「${name}」共 ${imported.length} 首（只读）${
          skipped ? `，跳过 ${skipped} 条` : ''
        }`,
        { tone: 'success', duration: 4800 }
      );
    } catch (error) {
      showToast(error.message || '导入歌单失败，请稍后重试。', {
        tone: 'error',
        duration: 5000,
      });
    } finally {
      ui.playlistBusy = false;
    }
  }

  async function resolvePublicFavoriteFolder(parsed) {
    let mediaId = parsed.mediaId ? String(parsed.mediaId) : '';
    if (!mediaId) {
      const folders = await api.favorites.listFolders(parsed.mid);
      const match = folders.find(
        (folder) =>
          String(folder.fid) === String(parsed.fid) || String(folder.id) === String(parsed.fid)
      );
      if (!match) {
        throw new Error('没有找到这个公开收藏夹，请确认链接有效且收藏夹为公开。');
      }
      mediaId = String(match.id);
    }
    const info = await api.favorites.folderInfo(mediaId);
    const items = await api.favorites.folderItems(mediaId);
    return { info, items, mediaId };
  }

  async function importBilibiliFavoriteFlow() {
    if (ui.playlistBusy || ui.favoriteDialogOpen) return;
    if (state.library.favoriteCollections.length >= core.FAVORITE_COLLECTION_LIMIT) {
      showToast(`最多可创建 ${core.FAVORITE_COLLECTION_LIMIT} 个本地收藏夹。`, {
        tone: 'info',
        duration: 3600,
      });
      return;
    }
    ui.favoriteDialogOpen = true;
    let value;
    try {
      value = await openTextPromptDialog({
        title: '导入 B 站收藏夹',
        description:
          '粘贴别人公开的 B 站收藏夹分享链接。导入后会作为只读收藏夹显示在客户端，不会修改你的 B 站收藏，也不会触发三连。',
        placeholder: 'https://space.bilibili.com/…/favlist?fid=…',
        confirmText: '导入',
        maxLength: 300,
      });
    } finally {
      ui.favoriteDialogOpen = false;
    }
    if (value === null) return;
    if (!value) {
      showToast('请输入 B 站收藏夹链接。', { tone: 'error' });
      return;
    }
    const parsed = core.parseFavoriteFolderUrl(value);
    if (!parsed) {
      showToast('无法识别这个链接。请粘贴 B 站“收藏夹”的分享链接。', {
        tone: 'error',
        duration: 4600,
      });
      return;
    }
    ui.playlistBusy = true;
    try {
      const { info, items, mediaId } = await resolvePublicFavoriteFolder(parsed);
      const tracks = Array.isArray(items.tracks) ? items.tracks : [];
      if (!tracks.length) {
        showToast('这个收藏夹没有可导入的歌曲。', { tone: 'info' });
        return;
      }
      if (state.library.favoriteCollections.length >= core.FAVORITE_COLLECTION_LIMIT) {
        showToast(`最多可创建 ${core.FAVORITE_COLLECTION_LIMIT} 个本地收藏夹。`, {
          tone: 'info',
          duration: 3600,
        });
        return;
      }
      const baseName = info.title || '导入的收藏夹';
      const existing = state.library.favoriteCollections.find(
        (collection) =>
          collection.kind === 'imported' &&
          collection.source &&
          collection.source.kind === 'bilibili' &&
          String(collection.source.mediaId) === String(mediaId)
      );
      if (existing) {
        existing.tracks = tracks;
        existing.source = {
          ...(existing.source || {}),
          kind: 'bilibili',
          url: value,
          mid: String(info.mid || parsed.mid || ''),
          mediaId: String(info.id || mediaId),
          folderTitle: info.title || baseName,
          ownerName: info.ownerName || (existing.source && existing.source.ownerName) || '',
          importedAt: Date.now(),
        };
        state.library.activeFavoriteCollectionId = existing.id;
        persistLibraryNow();
        updateNav();
        ui.lastPlayerTrackKey = '';
        updatePlayerTrackInfo();
        if (state.view === 'favorites') renderViewContent(els.musicView.scrollTop);
        showToast(`已更新导入的收藏夹「${existing.name}」，共 ${tracks.length} 首（只读）`, {
          tone: 'success',
          duration: 4600,
        });
        return;
      }
      const name = uniqueFavoriteCollectionName(baseName);
      const collection = {
        id: newFavoriteCollectionId(),
        name,
        kind: 'imported',
        tracks,
        remote: { mid: null, folders: [] },
        source: {
          kind: 'bilibili',
          url: value,
          mid: String(info.mid || parsed.mid || ''),
          mediaId: String(info.id || mediaId),
          folderTitle: info.title || baseName,
          ownerName: info.ownerName || '',
          importedAt: Date.now(),
        },
      };
      state.library.favoriteCollections.push(collection);
      state.library.activeFavoriteCollectionId = collection.id;
      persistLibraryNow();
      updateNav();
      ui.lastPlayerTrackKey = '';
      updatePlayerTrackInfo();
      if (state.view === 'favorites') renderViewContent(els.musicView.scrollTop);
      showToast(`已导入「${name}」共 ${tracks.length} 首（只读）`, {
        tone: 'success',
        duration: 4800,
      });
    } catch (error) {
      showToast(error.message || '导入 B 站收藏夹失败，请稍后重试。', {
        tone: 'error',
        duration: 5400,
      });
    } finally {
      ui.playlistBusy = false;
    }
  }

  function renderFavoritesView() {
    const active = activeFavoriteCollection() || state.library.favoriteCollections[0];
    if (!active) {
      return emptyState({
        iconName: 'heart',
        title: '收藏夹还没有准备好',
        text: '请重启 BiliTune 后再试。',
      });
    }
    const collectionBar = renderFavoriteCollectionBar(active);
    const notices = renderFavoriteNotices(active);
    const noticeRow = notices.length
      ? h('div', { class: 'favorite-notices' }, notices)
      : null;
    const tracks = active.tracks;
    if (!tracks.length) {
      const imported = active.kind === 'imported';
      const actions = [
        h(
          'button',
          {
            class: 'btn btn-primary',
            type: 'button',
            onClick: () => focusSearch(),
          },
          icon('search', 16),
          '去搜索音乐'
        ),
        !imported && !(state.account && state.account.loggedIn)
          ? h(
              'button',
              {
                class: 'btn btn-soft',
                type: 'button',
                onClick: () => openBrowserLogin(),
              },
              icon('login', 16),
              '登录 B 站'
            )
          : null,
        h(
          'button',
          {
            class: 'btn btn-ghost',
            type: 'button',
            onClick: () => setView('browser'),
          },
          icon('globe', 16),
          '打开 B 站浏览器'
        ),
      ].filter(Boolean);
      return h(
        'div',
        {},
        collectionBar,
        noticeRow,
        emptyState({
          iconName: imported ? 'list-music' : 'heart',
          title: imported ? '这个收藏夹没有歌曲' : '还没有收藏',
          text: imported
            ? '导入的 B 站公开收藏夹里没有可播放的歌曲。'
            : state.account && state.account.loggedIn
              ? `播放一首喜欢的歌，点一下爱心，会自动收藏到 B 站「${core.favoriteFolderTitle(
                  active.name,
                  1
                )}」并一键三连。`
              : '登录 B 站后，播放一首喜欢的歌，点一下爱心，就会同步到 B 站收藏夹并自动点赞、投币。',
          actions,
        })
      );
    }
    return h(
      'div',
      {},
      collectionBar,
      noticeRow,
      h(
        'div',
        { class: 'page-head' },
        h(
          'div',
          { class: 'page-head-copy' },
          h('p', {
            class: 'kicker',
            text: active.kind === 'imported' ? '导入的收藏夹' : '我的收藏',
          }),
          h('h2', { text: active.name }),
          h('p', { text: favoriteCollectionSummary(active) })
        ),
        h(
          'div',
          { class: 'page-actions' },
          h(
            'button',
            {
              class: 'btn btn-soft',
              type: 'button',
              title: '把当前收藏夹导出为 JSON 歌单',
              onClick: () => exportFavoritesPlaylist(),
            },
            icon('download', 15),
            '导出歌单'
          ),
          h(
            'button',
            { class: 'btn btn-primary', type: 'button', onClick: () => playAll(tracks) },
            icon('play', 14),
            '播放全部'
          )
        )
      ),
      h(
        'div',
        { class: 'track-list' },
        tracks.map((track, index) =>
          buildTrackRow(track, index, {
            mode: 'favorites',
            readOnly: active.kind === 'imported',
          })
        )
      )
    );
  }


  /* ----------------------------- Priority accounts -------------------------- */

  function priorityAccountByMid(mid) {
    return state.library.priorityAccounts.find((account) => account.mid === mid) || null;
  }

  function priorityEnabledCount() {
    return state.library.priorityAccounts.filter((account) => account.enabled).length;
  }

  function enabledPriorityAccounts() {
    return state.library.priorityAccounts
      .filter((account) => account.enabled)
      .slice(0, core.PRIORITY_ACCOUNT_LIMIT);
  }

  function priorityUsageFor(mid) {
    return core.priorityUsage(state.library.priorityStats, mid);
  }

  function trimPriorityAttribution() {
    const map = state.library.priorityAttribution;
    const keys = Object.keys(map);
    const overflow = keys.length - core.PRIORITY_ATTRIBUTION_LIMIT;
    for (let index = 0; index < overflow; index += 1) delete map[keys[index]];
  }

  /**
   * Credit a search to each account that returned matches (even if only the best
   * five reach the visible priority section), and remember where candidates came
   * from so playback usage can be attributed later.
   */
  function recordPrioritySearchUsage(candidates, origins, matches) {
    const configured = new Set(state.library.priorityAccounts.map((account) => account.mid));
    const credited = new Set();
    let changed = false;
    if (Array.isArray(candidates) && origins && typeof origins === 'object') {
      for (const track of candidates) {
        if (!track || !track.bvid) continue;
        if (!Object.prototype.hasOwnProperty.call(origins, track.bvid)) continue;
        const mid = String(origins[track.bvid] || '');
        if (!configured.has(mid)) continue;
        if (state.library.priorityAttribution[track.bvid] !== mid) {
          state.library.priorityAttribution[track.bvid] = mid;
          changed = true;
        }
        credited.add(mid);
      }
    }
    if (matches && typeof matches === 'object') {
      for (const [mid, count] of Object.entries(matches)) {
        if (configured.has(mid) && Number(count) > 0) credited.add(mid);
      }
    }
    if (credited.size) {
      for (const mid of credited) {
        const usage = priorityUsageFor(mid);
        state.library.priorityStats[mid] = {
          searches: usage.searches + 1,
          plays: usage.plays,
        };
      }
      changed = true;
    }
    if (changed) {
      trimPriorityAttribution();
      persistLibraryNow();
    }
  }

  function armPriorityPlay(bvid) {
    ui.pendingPriorityPlayBvid = typeof bvid === 'string' && bvid ? bvid : null;
  }

  function recordPriorityPlayIfReady(bvid) {
    if (!bvid || ui.pendingPriorityPlayBvid !== bvid) return;
    ui.pendingPriorityPlayBvid = null;
    const attribution = state.library.priorityAttribution;
    const origin = attribution && typeof attribution === 'object' ? attribution[bvid] : '';
    if (!origin) return;
    if (!state.library.priorityAccounts.some((account) => account.mid === origin)) return;
    const usage = priorityUsageFor(origin);
    state.library.priorityStats[origin] = {
      searches: usage.searches,
      plays: usage.plays + 1,
    };
    persistLibraryNow();
    const typing = document.activeElement && document.activeElement.id === 'priorityInput';
    if (state.view === 'accounts' && !typing) {
      renderViewContent(els.musicView.scrollTop);
    }
  }

  function markPrioritySettingsChanged() {
    ui.priorityVersion += 1;
    persistLibraryNow();
    updateNav();
  }

  function setPriorityFormMessage(errorNode, message) {
    ui.priorityAddError = message || '';
    if (errorNode) {
      errorNode.textContent = ui.priorityAddError;
      errorNode.hidden = !ui.priorityAddError;
    }
  }

  async function addPriorityAccountFromInput(rawValue, refs) {
    if (ui.priorityAddBusy) return;
    const mid = core.parseSpaceAccountId(String(rawValue || ''));
    if (!mid) {
      setPriorityFormMessage(
        refs.errorNode,
        '请输入 B 站空间链接或数字 UID，例如 486906719。'
      );
      if (refs.input) refs.input.focus();
      return;
    }
    if (priorityAccountByMid(mid)) {
      setPriorityFormMessage(refs.errorNode, '这个账号已经在优先账号列表里了。');
      return;
    }
    if (state.library.priorityAccounts.length >= core.PRIORITY_ACCOUNT_CONFIG_LIMIT) {
      setPriorityFormMessage(
        refs.errorNode,
        `最多配置 ${core.PRIORITY_ACCOUNT_CONFIG_LIMIT} 个优先账号，请先移除一个。`
      );
      return;
    }
    ui.priorityAddBusy = true;
    setPriorityFormMessage(refs.errorNode, '');
    if (refs.button) {
      refs.button.disabled = true;
      refs.button.replaceChildren(icon('loader', 16, 'spin'), '添加中…');
    }
    try {
      const account = await api.resolveAccount(mid);
      const normalized = core.normalizePriorityAccount(account);
      if (!normalized) throw new Error('没有读取到有效的账号信息。');
      if (priorityAccountByMid(normalized.mid)) {
        setPriorityFormMessage(refs.errorNode, '这个账号已经在优先账号列表里了。');
        return;
      }
      if (state.library.priorityAccounts.length >= core.PRIORITY_ACCOUNT_CONFIG_LIMIT) {
        setPriorityFormMessage(
          refs.errorNode,
          `最多配置 ${core.PRIORITY_ACCOUNT_CONFIG_LIMIT} 个优先账号，请先移除一个。`
        );
        return;
      }
      // Adding an account should enable it when there is room; otherwise save it
      // disabled so the user can choose which enabled account to replace.
      normalized.enabled = priorityEnabledCount() < core.PRIORITY_ACCOUNT_LIMIT;
      state.library.priorityAccounts = core.normalizePriorityAccounts([
        ...state.library.priorityAccounts,
        normalized,
      ]);
      ui.priorityInputDraft = '';
      ui.priorityAddError = '';
      markPrioritySettingsChanged();
      showToast(
        normalized.enabled
          ? `已添加并启用优先账号：${normalized.name}`
          : `已添加优先账号：${normalized.name}（已停用，同时最多启用 ${core.PRIORITY_ACCOUNT_LIMIT} 个）`,
        { tone: 'success' }
      );
      if (state.view === 'accounts') {
        // The form is about to be rebuilt; don't let the new button inherit the busy state.
        ui.priorityAddBusy = false;
        renderViewContent(els.musicView.scrollTop);
      }
    } catch (error) {
      setPriorityFormMessage(
        refs.errorNode,
        error.message || '账号添加失败，请稍后重试。'
      );
    } finally {
      ui.priorityAddBusy = false;
      if (refs.button && refs.button.isConnected) {
        refs.button.disabled = false;
        refs.button.replaceChildren(icon('plus', 16), '添加账号');
      }
      if (refs.input && refs.input.isConnected) refs.input.focus();
    }
  }

  function movePriorityAccount(index, direction) {
    const list = state.library.priorityAccounts;
    const target = index + direction;
    if (target < 0 || target >= list.length) return;
    const [account] = list.splice(index, 1);
    list.splice(target, 0, account);
    markPrioritySettingsChanged();
    renderViewContent(els.musicView.scrollTop);
  }

  function togglePriorityAccount(mid) {
    const account = priorityAccountByMid(mid);
    if (!account) return;
    if (!account.enabled && priorityEnabledCount() >= core.PRIORITY_ACCOUNT_LIMIT) {
      showToast(
        `最多同时启用 ${core.PRIORITY_ACCOUNT_LIMIT} 个优先账号，请先停用其中一个。`,
        { tone: 'info' }
      );
      return;
    }
    account.enabled = !account.enabled;
    markPrioritySettingsChanged();
    renderViewContent(els.musicView.scrollTop);
    showToast(`${account.enabled ? '已启用' : '已停用'}优先账号：${account.name}`, {
      tone: 'info',
    });
  }

  function removePriorityAccount(mid) {
    const account = priorityAccountByMid(mid);
    if (!account) return;
    state.library.priorityAccounts = state.library.priorityAccounts.filter(
      (item) => item.mid !== mid
    );
    ui.priorityAddError = '';
    markPrioritySettingsChanged();
    renderViewContent(els.musicView.scrollTop);
    showToast(`已移除优先账号：${account.name}`, { tone: 'info' });
  }

  function setPrioritySearchMode(mode, options = {}) {
    if (!core.PRIORITY_SEARCH_MODES.includes(mode)) return;
    if (state.library.prioritySearchMode === mode) {
      if (options.rerun) runSearch({ reset: true, remember: false });
      return;
    }
    state.library.prioritySearchMode = mode;
    markPrioritySettingsChanged();
    if (state.view === 'accounts') renderViewContent(els.musicView.scrollTop);
    if (options.rerun) runSearch({ reset: true, remember: false });
    if (options.silent !== true) {
      showToast(`搜索方式：${mode === 'only' ? '只看优先账号' : '优先展示'}`, {
        tone: 'info',
      });
    }
  }

  function useGlobalSearchMode() {
    setPrioritySearchMode('prefer', { rerun: true, silent: true });
  }

  function buildPriorityAccountRow(account, index, total, enabledLimitReached) {
    const avatar = h('span', { class: 'priority-avatar', 'aria-hidden': 'true' });
    if (account.face) {
      avatar.appendChild(
        h('img', {
          src: account.face,
          alt: '',
          draggable: 'false',
          onError: () => avatar.replaceChildren(icon('user', 18)),
        })
      );
    } else {
      avatar.appendChild(icon('user', 18));
    }
    const meta = [`UID ${account.mid}`];
    if (core.isBuiltInPriorityAccount(account.mid)) meta.push('内置');
    if (account.fans) meta.push(`${core.formatCount(account.fans)} 粉丝`);
    if (account.archiveCount) meta.push(`${core.formatCount(account.archiveCount)} 投稿`);
    const usage = priorityUsageFor(account.mid);
    const showUsage = usage.searches > 0 || usage.plays > 0;
    const underused = core.isPriorityAccountUnderused(account, state.library.priorityStats);
    const enableBlocked = !account.enabled && enabledLimitReached;
    return h(
      'div',
      {
        class: `priority-account-row${account.enabled ? '' : ' is-disabled'}`,
        dataset: { mid: account.mid, enabled: account.enabled ? 'true' : 'false' },
      },
      h('span', { class: 'priority-rank', text: String(index + 1).padStart(2, '0') }),
      avatar,
      h(
        'div',
        { class: 'priority-account-copy' },
        h('strong', { text: account.name }),
        h('span', { text: meta.join(' · ') }),
        showUsage
          ? h(
              'div',
              { class: 'priority-usage-line' },
              h('span', {
                class: 'priority-usage-count',
                text: `检索命中 ${usage.searches} 次 · 播放 ${usage.plays} 次`,
              }),
              underused
                ? h(
                    'span',
                    { class: 'priority-unused-hint' },
                    icon('alert-circle', 12),
                    `检索命中 ${usage.searches} 次仍未播放，建议关闭`
                  )
                : null,
              underused
                ? h(
                    'button',
                    {
                      class: 'priority-unused-close',
                      type: 'button',
                      title: `关闭频繁未使用的优先账号 ${account.name}`,
                      'aria-label': `关闭频繁未使用的优先账号 ${account.name}`,
                      onClick: () => togglePriorityAccount(account.mid),
                    },
                    '关闭'
                  )
                : null
            )
          : null
      ),
      h(
        'div',
        { class: 'priority-account-controls' },
        h(
          'button',
          {
            class: 'priority-move-btn',
            type: 'button',
            title: '上移（更优先）',
            'aria-label': `上移 ${account.name}`,
            disabled: index === 0,
            onClick: () => movePriorityAccount(index, -1),
          },
          icon('chevron-up', 16)
        ),
        h(
          'button',
          {
            class: 'priority-move-btn',
            type: 'button',
            title: '下移',
            'aria-label': `下移 ${account.name}`,
            disabled: index === total - 1,
            onClick: () => movePriorityAccount(index, 1),
          },
          icon('chevron-down', 16)
        ),
        h(
          'button',
          {
            class: `priority-switch${account.enabled ? ' is-on' : ''}`,
            type: 'button',
            role: 'switch',
            'aria-checked': account.enabled ? 'true' : 'false',
            'aria-label': `${account.enabled ? '停用' : '启用'}优先账号 ${account.name}`,
            title: account.enabled
              ? '已启用，点击停用'
              : enableBlocked
                ? `最多同时启用 ${core.PRIORITY_ACCOUNT_LIMIT} 个，请先停用其他账号`
                : '已停用，点击启用',
            onClick: () => togglePriorityAccount(account.mid),
          },
          h('span', { class: 'priority-switch-knob' })
        ),
        h(
          'button',
          {
            class: 'icon-btn priority-remove-btn',
            type: 'button',
            title: '移除账号',
            'aria-label': `移除 ${account.name}`,
            onClick: () => removePriorityAccount(account.mid),
          },
          icon('trash', 16)
        )
      )
    );
  }

  function renderAccountsView() {
    const accounts = state.library.priorityAccounts;
    const enabledCount = accounts.filter((account) => account.enabled).length;
    const enabledLimitReached = enabledCount >= core.PRIORITY_ACCOUNT_LIMIT;
    const mode = state.library.prioritySearchMode === 'only' ? 'only' : 'prefer';
    const root = h('div', { class: 'accounts-view' });

    root.appendChild(
      h(
        'div',
        { class: 'page-head' },
        h(
          'div',
          { class: 'page-head-copy' },
          h('p', { class: 'kicker', text: '搜索设置' }),
          h('h2', { text: '让熟悉的声音，先出现。' }),
          h('p', {
            text: '搜索歌曲时，先在你指定的 B 站账号里查找；优先结果按综合权重排序并最多展示 5 条，再用全站结果补齐。',
          })
        ),
        h(
          'div',
          { class: 'page-actions' },
          state.account.loggedIn
            ? h(
                'span',
                { class: 'priority-status-pill is-ready', id: 'priorityLoginStatus' },
                icon('check', 13),
                'B 站已登录'
              )
            : h(
                'span',
                { class: 'priority-status-pill', id: 'priorityLoginStatus' },
                icon('lock', 13),
                '未登录 B 站'
              )
        )
      )
    );

    if (!state.account.loggedIn) {
      root.appendChild(
        h(
          'div',
          { class: 'priority-login-banner', id: 'priorityLoginBanner' },
          icon('lock', 18),
          h(
            'div',
            { class: 'priority-login-copy' },
            h('strong', { text: '账号内搜索需要登录 B 站' }),
            h('span', {
              text: '登录后，搜索会先查询下面启用的账号。未登录时，搜索仍会正常使用全站结果。',
            })
          ),
          h(
            'button',
            {
              class: 'btn btn-soft btn-sm',
              type: 'button',
              id: 'priorityLoginBtn',
              onClick: () => openBrowserLogin(),
            },
            icon('login', 15),
            '去登录 B 站'
          )
        )
      );
    }

    const errorNode = h('p', {
      class: 'priority-form-error',
      id: 'priorityAddError',
      role: 'alert',
      hidden: !ui.priorityAddError,
      text: ui.priorityAddError || '',
    });
    const addButton = h(
      'button',
      {
        class: 'btn btn-primary priority-add-btn',
        id: 'priorityAddBtn',
        type: 'submit',
        disabled: ui.priorityAddBusy,
      },
      icon(ui.priorityAddBusy ? 'loader' : 'plus', 16, ui.priorityAddBusy ? 'spin' : ''),
      ui.priorityAddBusy ? '添加中…' : '添加账号'
    );
    const input = h('input', {
      class: 'priority-input',
      id: 'priorityInput',
      type: 'text',
      placeholder: '粘贴 B 站空间链接，或输入 UID（例如 486906719）',
      maxlength: '300',
      autocomplete: 'off',
      spellcheck: 'false',
      'aria-label': 'B 站空间链接或 UID',
    });
    input.value = ui.priorityInputDraft || '';
    input.addEventListener('input', () => {
      ui.priorityInputDraft = input.value;
      if (ui.priorityAddError) setPriorityFormMessage(errorNode, '');
    });
    const addForm = h(
      'form',
      {
        class: 'priority-add-form',
        id: 'priorityAddForm',
        onSubmit: (event) => {
          event.preventDefault();
          addPriorityAccountFromInput(input.value, {
            input,
            button: addButton,
            errorNode,
          });
        },
      },
      h(
        'div',
        { class: 'priority-add-row' },
        h('span', { class: 'priority-input-icon' }, icon('link', 18)),
        input,
        addButton
      ),
      h(
        'div',
        { class: 'priority-add-hint' },
        icon('sparkles', 13),
        h('span', {
          text: '快捷方式：在 B 站打开任意 UP 主主页，复制地址栏链接粘贴到这里；纯数字 UID 也可以，按回车即可添加。',
        })
      ),
      errorNode
    );
    const addPanel = h(
      'section',
      { class: 'panel priority-add-panel' },
      h(
        'div',
        { class: 'panel-head' },
        h(
          'div',
          {},
          h('h3', { text: '快捷添加' }),
          h('p', {
            text: `最多配置 ${core.PRIORITY_ACCOUNT_CONFIG_LIMIT} 个优先账号，同时最多启用 ${core.PRIORITY_ACCOUNT_LIMIT} 个，按你的顺序查询`,
          })
        ),
        h('span', {
          class: 'priority-limit-pill',
          text: `已启用 ${enabledCount} / ${core.PRIORITY_ACCOUNT_LIMIT}`,
        })
      ),
      addForm
    );

    const modeOptions = [
      {
        value: 'prefer',
        iconName: 'star',
        title: '优先展示',
        description: '指定账号的匹配视频以相似度为主取前 5 条置顶，全站结果继续补齐。',
      },
      {
        value: 'only',
        iconName: 'search',
        title: '只看优先账号',
        description: '只展示指定账号里的匹配视频；找不到时不会回退全站。',
      },
    ];
    const modePanel = h(
      'section',
      { class: 'panel priority-mode-panel' },
      h(
        'div',
        { class: 'panel-head' },
        h(
          'div',
          {},
          h('h3', { text: '搜索方式' }),
          h('p', { text: '优先账号的结果怎样出现' })
        )
      ),
      h(
        'div',
        {
          class: 'priority-mode-options',
          role: 'radiogroup',
          'aria-label': '优先账号搜索方式',
        },
        modeOptions.map((option) => {
          const active = mode === option.value;
          return h(
            'button',
            {
              class: `priority-mode-option${active ? ' is-on' : ''}`,
              type: 'button',
              role: 'radio',
              'aria-checked': active ? 'true' : 'false',
              dataset: { priorityMode: option.value },
              onClick: () => setPrioritySearchMode(option.value),
            },
            h('span', { class: 'priority-mode-icon' }, icon(option.iconName, 18)),
            h(
              'span',
              { class: 'priority-mode-copy' },
              h('strong', { text: option.title }),
              h('span', { text: option.description })
            ),
            h(
              'span',
              { class: 'priority-mode-check' },
              active ? icon('check', 14) : null
            )
          );
        })
      ),
      h('p', {
        class: 'priority-mode-note',
        text: '综合排序：全站按相似度 40% / 播放 30% / 收藏 30%；优先账号按相似度 90% / 播放 10%。低于 50 秒的视频会大幅降权。',
      }),
      h('p', {
        class: 'priority-mode-note',
        text: '没有启用中的优先账号时，搜索仍按全站进行。',
      })
    );

    root.appendChild(h('div', { class: 'priority-top-grid' }, addPanel, modePanel));

    const listPanel = h(
      'section',
      { class: 'panel priority-list-panel' },
      h(
        'div',
        { class: 'panel-head' },
        h(
          'div',
          {},
            h('h3', { text: '优先账号列表' }),
            h('p', {
              text: accounts.length
                ? `已配置 ${accounts.length} 个 · 已启用 ${enabledCount} / ${core.PRIORITY_ACCOUNT_LIMIT} 个${enabledLimitReached ? '（已达上限）' : ''} · 优先结果按综合权重取前 5 条`
                : '还没有配置优先账号',
            })
        ),
        accounts.length
          ? h(
              'span',
              { class: 'priority-order-hint' },
              icon('chevron-up', 13),
              '用上下箭头调整优先顺序'
            )
          : null
      ),
      accounts.length
        ? h(
            'div',
            { class: 'priority-account-list', id: 'priorityAccountList' },
            accounts.map((account, index) =>
              buildPriorityAccountRow(account, index, accounts.length, enabledLimitReached)
            )
          )
        : h(
            'div',
            { class: 'priority-empty', id: 'priorityEmpty' },
            h('span', { class: 'priority-empty-icon' }, icon('star', 24)),
            h(
              'div',
              {},
              h('strong', { text: '把常听的官方账号放在这里' }),
              h('p', {
                text: '添加后，搜索会先在这些账号的投稿里查找，再把全站结果接在后面。',
              })
            )
          )
    );
    root.appendChild(listPanel);
    root.appendChild(
      h(
        'p',
        { class: 'priority-footnote' },
        icon('lock', 13),
        h('span', {
          text: `账号内搜索需要登录 B 站；同时最多启用 ${core.PRIORITY_ACCOUNT_LIMIT} 个账号，优先结果最多展示 ${core.PRIORITY_DISPLAY_LIMIT} 条，并缓存 5 分钟。使用统计仅保存在本机。`,
        })
      )
    );
    return root;
  }

  function selectControl(options, value, label, onChange) {
    const select = h(
      'select',
      { 'aria-label': label, onChange: (event) => onChange(event.target.value) },
      options.map(([optionValue, text]) => h('option', { value: optionValue, text }))
    );
    select.value = value;
    return h('span', { class: 'select-wrap' }, select, h('span', { class: 'select-chevron' }, icon('chevron-down', 15)));
  }

  function searchSummaryText() {
    const search = state.search;
    if (search.error && !search.items.length) return '这次搜索没有完成';
    if (!search.items.length) {
      return search.priorityOnly ? '优先账号内没有匹配的视频' : '没有找到匹配的视频';
    }
    const priorityCount = search.priorityItems.length;
    if (search.priorityOnly) {
      return `来自优先账号的 ${priorityCount} 条匹配视频 · 最多展示 ${core.PRIORITY_DISPLAY_LIMIT} 条`;
    }
    if (search.priorityRequested > 0) {
      const globalPart =
        search.globalError && search.page === 0
          ? '全站结果待重试'
          : `全站约 ${core.formatCount(search.total)} 条`;
      return `优先账号展示 ${priorityCount} 条 · ${globalPart} · 已加载 ${search.items.length} 条`;
    }
    return `找到约 ${core.formatCount(search.total || search.items.length)} 条相关视频 · 已加载 ${search.items.length} 条`;
  }

  function searchFilterNote() {
    const search = state.search;
    if (search.loadingMore) return '正在加载下一页…';
    if (search.priorityOnly) return '仅优先账号';
    if (search.globalError && search.page === 0) return '全站结果待重试';
    const pages = `第 ${Math.max(1, search.page)} / ${search.totalPages} 页`;
    return search.priorityRequested > 0 ? `全站 · ${pages}` : pages;
  }

  function buildSearchNotices(options = {}) {
    const search = state.search;
    const notices = [];
    if (
      search.hasSearched &&
      !search.loading &&
      search.priorityVersion !== ui.priorityVersion
    ) {
      notices.push(
        noticeBar({
          iconName: 'sparkles',
          tone: 'info',
          text: '优先账号设置已更新，当前结果仍按旧设置显示。',
          actionLabel: '用新设置重新搜索',
          onAction: () => runSearch({ reset: true, remember: false }),
        })
      );
    }
    if (
      !options.skipPriorityErrors &&
      search.priorityRequested > 0 &&
      search.priorityErrors.length > 0
    ) {
      const loginError = search.priorityErrors.some((error) => error.code === 'LOGIN_REQUIRED');
      if (loginError) {
        notices.push(
          noticeBar({
            iconName: 'lock',
            tone: 'warn',
            text: search.priorityOnly
              ? '账号内搜索需要先登录 B 站。'
              : '账号内搜索需要先登录 B 站，本次先为你展示全站结果。',
            actionLabel: '去登录 B 站',
            onAction: () => openBrowserLogin(),
          })
        );
      } else {
        const rateLimited = search.priorityErrors.some(
          (error) =>
            error.code === 'PRIORITY_RATE_LIMITED' || error.code === 'PRIORITY_UNAVAILABLE'
        );
        notices.push(
          noticeBar({
            iconName: 'alert-circle',
            tone: 'warn',
            text: rateLimited
              ? '账号内搜索暂时受限，部分或全部优先账号未完成搜索。'
              : `有 ${search.priorityErrors.length} 个优先账号搜索未完成，已展示其余结果。`,
            actionLabel: '重新搜索',
            onAction: () => runSearch({ reset: true, remember: false }),
          })
        );
      }
    }
    if (search.globalError && search.items.length > 0) {
      notices.push(
        noticeBar({
          iconName: 'alert-circle',
          tone: 'warn',
          text: '全站结果请求失败，当前仅展示优先账号的结果。',
          actionLabel: '重试全站',
          onAction: () => runSearch({ reset: true, remember: false }),
        })
      );
    }
    return notices;
  }

  function renderSearchView() {
    const search = state.search;
    const root = h('div', {});

    if (!search.hasSearched && !search.loading && !search.error) {
      const suggestions = state.library.searchHistory.length
        ? state.library.searchHistory.slice(0, 8)
        : PRESET_QUERIES;
      root.appendChild(
        emptyState({
          iconName: 'search',
          title: '想听什么？',
          text:
            state.library.searchHistory.length > 0
              ? '从上次的搜索继续，或者在上方输入新的歌曲、歌手或视频关键词。'
              : '在上方输入歌名、歌手或视频关键词。BiliTune 会在 B 站搜索，并用内嵌浏览器自动播放你选的视频。',
          actions: [
            h(
              'button',
              { class: 'btn btn-soft', type: 'button', onClick: () => setView('browser') },
              icon('globe', 16),
              '打开 B 站浏览器'
            ),
          ],
          chips: suggestions,
        })
      );
      return root;
    }

    if (search.loading && !search.items.length) {
      root.appendChild(
        h(
          'div',
          { class: 'search-skeleton-head' },
          h('p', { class: 'kicker', text: '正在搜索' }),
          h('h2', {
            text: search.priorityOnly
              ? `正在优先账号里查找“${search.query}”…`
              : search.priorityRequested > 0
                ? `正在优先账号和 B 站中查找“${search.query}”…`
                : `正在为“${search.query}”翻找 B 站…`,
          }),
          h('span', {
            class: 'skeleton-block',
            style: { width: '38%', height: '11px', marginTop: '12px' },
          })
        )
      );
      root.appendChild(buildSkeleton(6));
      return root;
    }

    const head = h(
      'div',
      { class: 'page-head' },
      h(
        'div',
        { class: 'page-head-copy' },
        h('p', { class: 'kicker', text: '搜索结果' }),
        h('h2', {}, '“', h('span', { class: 'search-query-mark', text: search.query }), '”'),
        h('p', { text: searchSummaryText() })
      ),
      search.items.length
        ? h(
            'div',
            { class: 'page-actions' },
            h(
              'button',
              {
                class: 'btn btn-primary',
                type: 'button',
                onClick: () => playAll(search.items),
              },
              icon('play', 14),
              '播放全部'
            ),
            h(
              'button',
              {
                class: 'btn btn-soft',
                type: 'button',
                onClick: () => addTracksToQueue(search.items),
              },
              icon('circle-plus', 15),
              '加入队列'
            )
          )
        : null
    );
    root.appendChild(head);

    if (search.error && !search.items.length) {
      const errorActions = [
        h(
          'button',
          {
            class: 'btn btn-primary',
            type: 'button',
            onClick: () => runSearch({ reset: true, remember: false }),
          },
          icon('refresh', 15),
          '重新搜索'
        ),
      ];
      if (search.error.code === 'LOGIN_REQUIRED') {
        errorActions.push(
          h(
            'button',
            { class: 'btn btn-soft', type: 'button', onClick: () => openBrowserLogin() },
            icon('login', 16),
            '去登录 B 站'
          )
        );
      }
      if (search.priorityRequested > 0) {
        errorActions.push(
          h(
            'button',
            { class: 'btn btn-ghost', type: 'button', onClick: () => setView('accounts') },
            icon('star', 15),
            '管理优先账号'
          )
        );
      } else if (search.error.code !== 'LOGIN_REQUIRED') {
        errorActions.push(
          h(
            'button',
            { class: 'btn btn-soft', type: 'button', onClick: () => setView('browser') },
            icon('globe', 16),
            '打开 B 站浏览器'
          )
        );
      }
      root.appendChild(
        emptyState({
          iconName: 'alert-circle',
          title: '这次搜索没有成功',
          text: search.error.message || '可能是网络波动或 B 站暂时限制了请求，请稍后重试。',
          actions: errorActions,
        })
      );
      return root;
    }

    const filterBar = h(
      'div',
      { class: 'filter-bar' },
      selectControl(SORT_OPTIONS, search.order, '排序方式', (value) => {
        if (value === state.search.order) return;
        state.search.order = value;
        runSearch({ reset: true, remember: false });
      }),
      selectControl(DURATION_OPTIONS, search.duration, '视频时长', (value) => {
        if (value === state.search.duration) return;
        state.search.duration = value;
        runSearch({ reset: true, remember: false });
      }),
      h('span', {
        class: 'filter-note',
        text: searchFilterNote(),
      })
    );
    root.appendChild(filterBar);
    const skipPriorityNotice =
      search.priorityOnly &&
      !search.items.length &&
      search.priorityErrors.length > 0;
    for (const notice of buildSearchNotices({ skipPriorityErrors: skipPriorityNotice })) {
      root.appendChild(notice);
    }

    if (!search.items.length) {
      if (search.priorityOnly) {
        const loginError = search.priorityErrors.some(
          (error) => error.code === 'LOGIN_REQUIRED'
        );
        const firstError = search.priorityErrors[0];
        const actions = [];
        if (loginError) {
          actions.push(
            h(
              'button',
              {
                class: 'btn btn-primary',
                type: 'button',
                onClick: () => openBrowserLogin(),
              },
              icon('login', 16),
              '去登录 B 站'
            )
          );
        } else {
          actions.push(
            h(
              'button',
              {
                class: 'btn btn-primary',
                type: 'button',
                onClick: () => runSearch({ reset: true, remember: false }),
              },
              icon('refresh', 15),
              '重新搜索'
            )
          );
        }
        actions.push(
          h(
            'button',
            { class: 'btn btn-soft', type: 'button', onClick: () => useGlobalSearchMode() },
            icon('search', 15),
            '改为全站优先'
          ),
          h(
            'button',
            { class: 'btn btn-ghost', type: 'button', onClick: () => setView('accounts') },
            icon('star', 15),
            '管理优先账号'
          )
        );
        root.appendChild(
          emptyState({
            iconName: loginError ? 'lock' : firstError ? 'alert-circle' : 'star',
            title: loginError
              ? '优先账号搜索需要登录 B 站'
              : firstError
                ? '优先账号搜索未完成'
                : '优先账号里没有匹配的视频',
            text: loginError
              ? '登录后，才能只在指定账号的投稿里搜索。'
              : firstError
                ? firstError.message || 'B 站暂时限制了账号内搜索，请稍后重试。'
                : `已查询 ${search.prioritySearched} 个账号，没有找到与“${search.query}”匹配的视频。可以换个关键词，或改为全站搜索。`,
            actions,
          })
        );
        return root;
      }
      const hasFilter = search.order !== 'totalrank' || search.duration !== 'all';
      const actions = [
        h(
          'button',
          {
            class: 'btn btn-primary',
            type: 'button',
            onClick: () => {
              if (hasFilter) {
                state.search.order = 'totalrank';
                state.search.duration = 'all';
              }
              runSearch({ reset: true, remember: false });
            },
          },
          icon('refresh', 15),
          hasFilter ? '清除筛选再试' : '重新搜索'
        ),
        h(
          'button',
          { class: 'btn btn-soft', type: 'button', onClick: () => setView('browser') },
          icon('globe', 16),
          '打开 B 站浏览器'
        ),
      ];
      root.appendChild(
        emptyState({
          iconName: 'search',
          title: '没有找到匹配的视频',
          text: '换一个更短的关键词，或者去掉排序和时长筛选再试一次。也可以直接去 B 站浏览器里搜索。',
          actions,
          chips: PRESET_QUERIES.slice(0, 4),
        })
      );
      return root;
    }

    const priorityItems = search.priorityItems;
    const priorityIds = new Set(priorityItems.map((track) => track.bvid));
    const globalItems = search.items.filter((track) => !priorityIds.has(track.bvid));
    const priorityRequested = search.priorityRequested > 0;
    let rowIndex = 0;
    if (priorityItems.length) {
      root.appendChild(
        resultSectionHeader({
          iconName: 'star',
          title: '来自优先账号',
          subtitle: `${priorityItems.length} 条 · 已查询 ${search.prioritySearched} 个账号`,
        })
      );
      const list = h('div', { class: 'track-list priority-result-list' });
      for (const track of priorityItems) {
        const row = buildTrackRow(track, rowIndex, { mode: 'search', priority: true });
        if (!row) continue;
        list.appendChild(row);
        rowIndex += 1;
      }
      root.appendChild(list);
    }

    if (!search.priorityOnly && globalItems.length) {
      if (priorityRequested) {
        if (priorityItems.length) {
          root.appendChild(
            resultSectionHeader({
              iconName: 'globe',
              title: '全站结果',
              subtitle: `约 ${core.formatCount(search.total)} 条相关视频`,
            })
          );
        } else if (!search.priorityErrors.length) {
          root.appendChild(
            h(
              'div',
              { class: 'priority-empty-note' },
              icon('star', 14),
              h('span', { text: '优先账号里没有匹配的视频，以下为全站结果。' })
            )
          );
        }
      }
      const list = h('div', { class: 'track-list' });
      for (const track of globalItems) {
        const row = buildTrackRow(track, rowIndex, { mode: 'search' });
        if (!row) continue;
        list.appendChild(row);
        rowIndex += 1;
      }
      root.appendChild(list);
    }
    if (search.error) {
      root.appendChild(
        h('div', { class: 'inline-error' }, icon('alert-circle', 15), search.error.message || '加载更多失败')
      );
    }
    if (search.priorityOnly) {
      root.appendChild(
        h(
          'div',
          { class: 'load-more-wrap' },
          h('span', {
            class: 'filter-note',
            text: `优先账号内搜索 · 最多展示 ${core.PRIORITY_DISPLAY_LIMIT} 条匹配`,
          })
        )
      );
    } else if (search.page < search.totalPages) {
      root.appendChild(
        h(
          'div',
          { class: 'load-more-wrap' },
          h(
            'button',
            {
              class: 'btn btn-soft',
              type: 'button',
              disabled: search.loadingMore,
              onClick: () => loadMoreSearch(),
            },
            icon(search.loadingMore ? 'loader' : 'chevron-down', 16, search.loadingMore ? 'spin' : ''),
            search.loadingMore
              ? '正在加载…'
              : search.globalError && search.page === 0
                ? '重试全站结果'
                : priorityRequested
                  ? '加载更多全站结果'
                  : '加载更多'
          )
        )
      );
    } else {
      root.appendChild(
        h('div', { class: 'load-more-wrap' }, h('span', { class: 'filter-note', text: '已经到底啦' }))
      );
    }
    return root;
  }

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

  function updateDurationLabelsForCurrent() {
    const track = getCurrentTrack();
    if (track && state.player.bvid === track.bvid && state.player.duration > 0) {
      updateDurationLabels(track.bvid, state.player.duration);
    }
  }

  function updateRowStates() {
    const currentId = state.library.currentBvid;
    els.musicView.querySelectorAll('.track-row').forEach((row) => {
      row.classList.toggle('is-current', row.dataset.bvid === currentId);
    });
    els.musicView.querySelectorAll('.mini-track').forEach((row) => {
      row.classList.toggle('is-current', row.dataset.bvid === currentId);
    });
  }

  /* --------------------------------- Search -------------------------------- */

  function updateSearchClear() {
    els.searchClear.hidden = els.searchInput.value.length === 0;
  }

  function focusSearch() {
    if (state.view === 'browser') setView('search', { deferRender: false });
    els.searchInput.focus();
    els.searchInput.select();
  }

  function triggerSearch(query) {
    const value = core.cleanString(query, 80);
    if (!value) return;
    els.searchInput.value = value;
    updateSearchClear();
    runSearch({ reset: true, query: value, remember: true });
  }

  async function runSearch(options = {}) {
    const reset = options.reset !== false;
    const query = core.cleanString(
      options.query !== undefined ? options.query : state.search.query,
      80
    );
    if (!query) {
      showToast('输入歌曲名、歌手或视频关键词再搜索', { tone: 'info' });
      focusSearch();
      return;
    }
    if (!reset && (state.search.loading || state.search.loadingMore)) return;
    if (!reset && state.search.priorityOnly) return;

    const sequence = ++searchSequence;
    const order = state.search.order;
    const duration = state.search.duration;

    if (reset) {
      const accounts = enabledPriorityAccounts();
      const priorityOnly =
        accounts.length > 0 && state.library.prioritySearchMode === 'only';
      state.search.query = query;
      state.search.items = [];
      state.search.priorityItems = [];
      state.search.priorityErrors = [];
      state.search.prioritySearched = 0;
      state.search.priorityRequested = accounts.length;
      state.search.priorityOnly = priorityOnly;
      state.search.priorityVersion = ui.priorityVersion;
      state.search.globalError = null;
      state.search.page = 0;
      state.search.total = 0;
      state.search.totalPages = 1;
      state.search.error = null;
      state.search.hasSearched = true;
      state.search.loading = true;
      state.search.loadingMore = false;
      if (options.remember !== false) rememberSearch(query);
      if (state.view !== 'search') setView('search', { deferRender: true });
      scrollPositions.search = 0;
      renderViewContent(0);
      updateHeader();
      updateNav();

      const toClientError = (error) => ({
        message: error && error.message ? error.message : '请求失败，请稍后重试。',
        code: (error && error.code) || 'ERROR',
      });
      const globalPromise = priorityOnly
        ? Promise.resolve(null)
        : api
            .search({ keyword: query, page: 1, order, duration })
            .then((data) => ({ ok: true, data }))
            .catch((error) => ({ ok: false, error: toClientError(error) }));
      const priorityPromise = accounts.length
        ? api
            .searchPriorityAccounts({
              keyword: query,
              accounts: accounts.map((account) => ({ mid: account.mid, name: account.name })),
              order,
              duration,
              page: 1,
              pageSize: 20,
            })
            .then((data) => ({ ok: true, data }))
            .catch((error) => ({ ok: false, error: toClientError(error) }))
        : Promise.resolve(null);
      const [globalRes, priorityRes] = await Promise.all([globalPromise, priorityPromise]);
      if (sequence !== searchSequence) return;

      let priorityItems = [];
      let priorityCandidates = [];
      let priorityErrors = [];
      let prioritySearched = 0;
      let priorityOrigins = {};
      let priorityMatches = {};
      if (priorityRes) {
        if (priorityRes.ok) {
          priorityCandidates = core.uniqueTracks(priorityRes.data && priorityRes.data.items);
          priorityItems =
            order === 'totalrank'
              ? core
                  .rankTracksByWeightedScore(
                    priorityCandidates,
                    query,
                    core.PRIORITY_ACCOUNT_RANK_WEIGHTS
                  )
                  .slice(0, core.PRIORITY_DISPLAY_LIMIT)
              : core
                  .rankPriorityCandidates(priorityCandidates, query, order)
                  .slice(0, core.PRIORITY_DISPLAY_LIMIT);
          const rawOrigins = priorityRes.data && priorityRes.data.origins;
          if (rawOrigins && typeof rawOrigins === 'object') {
            for (const track of priorityCandidates) {
              if (Object.prototype.hasOwnProperty.call(rawOrigins, track.bvid)) {
                priorityOrigins[track.bvid] = String(rawOrigins[track.bvid]);
              }
            }
          }
          priorityMatches =
            priorityRes.data &&
            priorityRes.data.matches &&
            typeof priorityRes.data.matches === 'object'
              ? priorityRes.data.matches
              : {};
          priorityErrors = Array.isArray(priorityRes.data && priorityRes.data.errors)
            ? priorityRes.data.errors
            : [];
          prioritySearched = Math.max(
            0,
            Number(priorityRes.data && priorityRes.data.searched) || 0
          );
        } else {
          priorityErrors = accounts.map((account) => ({
            mid: account.mid,
            name: account.name,
            code: priorityRes.error.code,
            message: priorityRes.error.message,
          }));
        }
      }
      state.search.priorityItems = priorityItems;
      state.search.priorityErrors = priorityErrors;
      state.search.prioritySearched = prioritySearched;

      let globalItems = [];
      let globalError = null;
      if (!priorityOnly && globalRes) {
        if (globalRes.ok) {
          const result = globalRes.data || {};
          globalItems = core.uniqueTracks(result.items);
          if (order === 'totalrank') {
            globalItems = core.rankTracksByWeightedScore(globalItems, query);
          }
          state.search.page = Math.max(1, Number(result.page) || 1);
          state.search.total = Math.max(
            0,
            Number(result.total) || globalItems.length
          );
          state.search.totalPages = Math.max(1, Number(result.totalPages) || 1);
          state.search.query = result.keyword || query;
        } else {
          globalError = {
            message: globalRes.error.message || '全站搜索失败，请稍后重试。',
            code: globalRes.error.code || 'SEARCH_ERROR',
          };
          state.search.page = 0;
          state.search.total = 0;
          state.search.totalPages = 1;
        }
      } else {
        state.search.page = 0;
        state.search.total = 0;
        state.search.totalPages = 1;
      }
      const priorityIds = new Set(priorityItems.map((track) => track.bvid));
      state.search.items = [
        ...priorityItems,
        ...globalItems.filter((track) => !priorityIds.has(track.bvid)),
      ];
      recordPrioritySearchUsage(priorityCandidates, priorityOrigins, priorityMatches);
      state.search.globalError = globalError;
      state.search.hasSearched = true;
      state.search.loading = false;
      state.search.loadingMore = false;
      state.search.error =
        !priorityOnly && globalError && state.search.items.length === 0
          ? globalError
          : null;
      updateHeader();
      updateNav();
      if (state.view === 'search') renderViewContent(0);
      return;
    }

    state.search.loadingMore = true;
    state.search.error = null;
    if (state.view === 'search') renderViewContent(els.musicView.scrollTop);
    try {
      const page = state.search.page + 1;
      const result = await api.search({ keyword: query, page, order, duration });
      if (sequence !== searchSequence) return;
      const priorityIds = new Set(state.search.priorityItems.map((track) => track.bvid));
      const existing = new Set(state.search.items.map((track) => track.bvid));
      const appended = [];
      for (const track of core.uniqueTracks(result.items)) {
        if (priorityIds.has(track.bvid) || existing.has(track.bvid)) continue;
        existing.add(track.bvid);
        appended.push(track);
      }
      if (order === 'totalrank') {
        const previousGlobal = state.search.items.filter(
          (track) => !priorityIds.has(track.bvid)
        );
        state.search.items = [
          ...state.search.priorityItems,
          ...core.rankTracksByWeightedScore([...previousGlobal, ...appended], query),
        ];
      } else {
        state.search.items.push(...appended);
      }
      state.search.page = result.page || page;
      state.search.total = Math.max(
        state.search.total,
        Number(result.total) || state.search.items.length
      );
      state.search.totalPages = result.totalPages || 1;
      state.search.hasSearched = true;
      state.search.loadingMore = false;
      state.search.error = null;
      state.search.globalError = null;
      state.search.query = result.keyword || query;
      updateHeader();
      updateNav();
      if (state.view === 'search') renderViewContent(els.musicView.scrollTop);
    } catch (error) {
      if (sequence !== searchSequence) return;
      state.search.loadingMore = false;
      state.search.error = {
        message: error.message || '加载更多失败，请稍后重试。',
        code: error.code || 'SEARCH_ERROR',
      };
      if (state.view === 'search') renderViewContent(els.musicView.scrollTop);
    }
  }

  function loadMoreSearch() {
    if (state.search.loading || state.search.loadingMore) return;
    if (state.search.priorityOnly) return;
    runSearch({ reset: false, remember: false });
  }

  function onSearchSubmit(event) {
    event.preventDefault();
    const query = core.cleanString(els.searchInput.value, 80);
    if (!query) {
      showToast('输入歌曲名、歌手或视频关键词再搜索', { tone: 'info' });
      els.searchInput.focus();
      return;
    }
    els.searchInput.blur();
    runSearch({ reset: true, query, remember: true });
  }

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
