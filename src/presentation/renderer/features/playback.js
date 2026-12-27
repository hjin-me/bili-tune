// Playback, queue, and player-control feature. Late-bound dependencies come from the renderer composition scope.
import * as core from '../../../domain/index.js';

export function createPlaybackFeature(scope) {
  const {
    $,
    REPEAT_ICONS,
    REPEAT_LABELS,
    api,
    els,
    state,
    ui,
  } = scope;

  // Late-bound app services: filled by the composition root after all feature factories run.
  const addRecent = (...args) => scope.addRecent(...args);
  const armPriorityPlay = (...args) => scope.armPriorityPlay(...args);
  const favoriteTargetCollection = (...args) => scope.favoriteTargetCollection(...args);
  const fillCover = (...args) => scope.fillCover(...args);
  const focusSearch = (...args) => scope.focusSearch(...args);
  const getCurrentTrack = (...args) => scope.getCurrentTrack(...args);
  const icon = (...args) => scope.icon(...args);
  const insertQueueTrack = (...args) => scope.insertQueueTrack(...args);
  const isFavorite = (...args) => scope.isFavorite(...args);
  const persistLibrarySoon = (...args) => scope.persistLibrarySoon(...args);
  const queueIndexOf = (...args) => scope.queueIndexOf(...args);
  const renderViewContent = (...args) => scope.renderViewContent(...args);
  const setRangeFill = (...args) => scope.setRangeFill(...args);
  const setUseIcon = (...args) => scope.setUseIcon(...args);
  const setView = (...args) => scope.setView(...args);
  const showToast = (...args) => scope.showToast(...args);
  const updateNav = (...args) => scope.updateNav(...args);
  const updateRowStates = (...args) => scope.updateRowStates(...args);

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

  return {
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
  };
}
