import { WebContentsView, ipcMain, shell } from 'electron';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  clamp,
  extractBvid,
  normalizeTrack,
} from '../../domain/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const HOME_URL = 'https://www.bilibili.com/';
const LOGIN_URL = 'https://passport.bilibili.com/login';
const POLL_INTERVAL_MS = 500;

const PROBE_SCRIPT = `(() => {
  const v = document.querySelector('.bpx-player-video-wrap video') || document.querySelector('video');
  if (!v) return { found: false };
  let buffered = 0;
  try {
    for (let i = 0; i < v.buffered.length; i += 1) {
      if (v.currentTime >= v.buffered.start(i) - 1) buffered = Math.max(buffered, v.buffered.end(i));
    }
  } catch (error) {}
  let loginPrompt = false;
  let loginPromptDismissible = false;
  const prompt = document.querySelector('.bili-mini-mask');
  if (prompt) {
    const promptStyle = getComputedStyle(prompt);
    const promptRect = prompt.getBoundingClientRect();
    const promptVisible = promptStyle.display !== 'none' && promptStyle.visibility !== 'hidden' && promptRect.width > 0 && promptRect.height > 0;
    if (promptVisible && /登录/.test(prompt.innerText || '')) {
      loginPrompt = true;
      const close = prompt.querySelector('.bili-mini-close-icon');
      if (close) {
        const closeStyle = getComputedStyle(close);
        const closeRect = close.getBoundingClientRect();
        loginPromptDismissible = closeStyle.display !== 'none' && closeStyle.visibility !== 'hidden' && closeRect.width > 0 && closeRect.height > 0;
      }
    }
  }
  const error = v.error ? { code: v.error.code, message: v.error.message || '' } : null;
  return {
    found: true,
    paused: Boolean(v.paused),
    ended: Boolean(v.ended),
    currentTime: Number(v.currentTime) || 0,
    duration: Number.isFinite(v.duration) ? v.duration : 0,
    readyState: Number(v.readyState) || 0,
    buffered,
    volume: Number(v.volume),
    muted: Boolean(v.muted),
    loginPrompt,
    loginPromptDismissible,
    error,
  };
})()`;

const PAUSE_SCRIPT = `(() => {
  const v = document.querySelector('.bpx-player-video-wrap video') || document.querySelector('video');
  if (!v) return { found: false };
  if (!v.paused) v.pause();
  return { found: true };
})()`;

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function debugLog(...args) {
  if (process.env.BILITUNE_DEBUG === '1') {
    console.log('[bili-tune:debug]', ...args);
  }
}

function withTimeout(promise, ms, code) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const error = new Error(`操作超时（${code || 'TIMEOUT'}）`);
      error.code = code || 'TIMEOUT';
      reject(error);
    }, ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function isBilibiliUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return false;
    const host = url.hostname.toLowerCase();
    return (
      host === 'bilibili.com' ||
      host.endsWith('.bilibili.com') ||
      host === 'b23.tv' ||
      host.endsWith('.b23.tv')
    );
  } catch {
    return false;
  }
}

function isHttpUrl(value) {
  try {
    const protocol = new URL(value).protocol;
    return protocol === 'https:' || protocol === 'http:';
  } catch {
    return false;
  }
}

function nudgeScript(volume, muted, options = {}) {
  const resetToStart = Boolean(options && options.resetToStart);
  return `(async () => {
    const visible = (el) => {
      if (!el) return false;
      try {
        const style = getComputedStyle(el);
        const rect = el.getBoundingClientRect();
        return style.display !== 'none' && style.visibility !== 'hidden' && rect.width > 0 && rect.height > 0;
      } catch (error) { return false; }
    };
    let closedPrompt = false;
    const promptBefore = document.querySelector('.bili-mini-mask');
    if (visible(promptBefore)) {
      const close = promptBefore.querySelector('.bili-mini-close-icon');
      const promptText = promptBefore.innerText || '';
      if (close && visible(close) && /登录/.test(promptText)) {
        close.click();
        closedPrompt = true;
        await new Promise((resolve) => setTimeout(resolve, 90));
      }
    }
    const v = document.querySelector('.bpx-player-video-wrap video') || document.querySelector('video');
    if (!v) return { found: false, closedPrompt };
    v.volume = ${JSON.stringify(clamp(Number(volume), 0, 1))};
    v.muted = ${muted ? 'true' : 'false'};
    if (${resetToStart}) {
      try { if (v.currentTime > 0.05) v.currentTime = 0; } catch (error) {}
    }
    let playError = null;
    if (v.paused && !v.ended) {
      try { await v.play(); } catch (error) { playError = (error.name || 'Error') + ': ' + (error.message || ''); }
    }
    if (${resetToStart}) {
      try { if (v.currentTime > 0.05) v.currentTime = 0; } catch (error) {}
    }
    const promptAfter = document.querySelector('.bili-mini-mask');
    const closeAfter = promptAfter ? promptAfter.querySelector('.bili-mini-close-icon') : null;
    const loginBlocking = visible(promptAfter) && !visible(closeAfter);
    let buffered = 0;
    try {
      for (let i = 0; i < v.buffered.length; i += 1) {
        if (v.currentTime >= v.buffered.start(i) - 1) buffered = Math.max(buffered, v.buffered.end(i));
      }
    } catch (error) {}
    return {
      found: true,
      paused: Boolean(v.paused),
      ended: Boolean(v.ended),
      currentTime: Number(v.currentTime) || 0,
      duration: Number.isFinite(v.duration) ? v.duration : 0,
      readyState: Number(v.readyState) || 0,
      buffered,
      volume: Number(v.volume),
      muted: Boolean(v.muted),
      error: v.error ? { code: v.error.code, message: v.error.message || '' } : null,
      closedPrompt,
      playError,
      loginBlocking,
    };
  })()`;
}

class BrowserController {
  constructor(options) {
    this.win = options.win;
    this.session = options.session;
    this.service = options.service;
    this.onPlayerState = options.onPlayerState;
    this.onPlayerTrack = options.onPlayerTrack;
    this.onBrowserState = options.onBrowserState;
    this.onAccount = options.onAccount;

    this.audio = { volume: 0.8, muted: false };
    this.currentTrack = null;
    this.playToken = 0;
    this.loadingBvid = null;
    this.adopting = false;
    this.pollInFlight = false;
    this.browserError = null;
    this.accountTimer = null;
    this.homeSettled = null;
    this.bounds = null;
    this.visible = false;
    this.destroyed = false;
    this.autoNextPending = false;
    this.autoNextPendingAt = 0;
    this.freshStartPending = false;
    this.freshStartAt = 0;
    this.freshStartGuardUntil = 0;
    this.expectPlaying = false;
    this.resumeGuardUntil = 0;
    this.userPaused = false;
    this.promptNudgeCount = 0;
    this.promptNudgeWindowStart = 0;
    this.promptNudgesExhausted = false;
    this._lastPlayerJson = '';
    this.playerState = this._freshState();

    this.view = new WebContentsView({
      webPreferences: {
        partition: options.partition,
        preload: path.join(__dirname, '..', 'electron', 'preload', 'browser-preload.cjs'),
        backgroundThrottling: false,
        autoplayPolicy: 'no-user-gesture-required',
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: false,
      },
    });
    this.wc = this.view.webContents;
    if (options.userAgent) this.wc.setUserAgent(options.userAgent);
    this.view.setBounds({ x: 0, y: 0, width: 1, height: 1 });
    this.view.setVisible(false);
    try {
      this.view.setBorderRadius(16);
    } catch {}
    this.win.contentView.addChildView(this.view);
    this._wireEvents();
    this._onVideoEndedIpc = (event) => {
      if (event.sender !== this.wc) return;
      this._handleVideoEndedSignal();
    };
    ipcMain.on('bpx:video-ended', this._onVideoEndedIpc);
    this.pollTimer = setInterval(() => {
      this._poll().catch(() => {});
    }, POLL_INTERVAL_MS);
  }

  _freshState() {
    return {
      status: 'idle',
      bvid: null,
      attached: false,
      currentTime: 0,
      duration: 0,
      buffered: 0,
      paused: true,
      ended: false,
      readyState: 0,
      volume: this.audio ? this.audio.volume : 0.8,
      muted: this.audio ? this.audio.muted : false,
      error: null,
      errorCode: null,
    };
  }

  _wireEvents() {
    const wc = this.wc;

    wc.setWindowOpenHandler(({ url }) => {
      if (isBilibiliUrl(url)) {
        setImmediate(() => {
          if (!this.destroyed) wc.loadURL(url).catch(() => {});
        });
      } else if (isHttpUrl(url)) {
        shell.openExternal(url).catch(() => {});
      }
      return { action: 'deny' };
    });

    wc.on('will-navigate', (event, url) => {
      if (this._shouldBlockAutoNavigation(url)) {
        event.preventDefault();
        return;
      }
      if (isBilibiliUrl(url)) return;
      event.preventDefault();
      if (isHttpUrl(url)) shell.openExternal(url).catch(() => {});
    });

    wc.on('will-prevent-unload', (event) => {
      // Don't let a Bilibili "leave site?" prompt trap the embedded browser.
      event.preventDefault();
    });

    wc.on('did-start-loading', () => {
      this.browserError = null;
      this._emitBrowserState();
    });

    wc.on('did-stop-loading', () => {
      this._emitBrowserState();
      this._scheduleAccountRefresh();
    });

    wc.on('page-title-updated', () => {
      this._emitBrowserState();
    });

    wc.on('did-navigate', (event, url, httpResponseCode) => {
      this._handleNavigation(url, httpResponseCode);
    });

    wc.on('did-navigate-in-page', (event, url, isMainFrame) => {
      if (isMainFrame) this._handleNavigation(url, 200);
    });

    wc.on('did-fail-load', (event, errorCode, errorDescription, validatedURL, isMainFrame) => {
      if (!isMainFrame || errorCode === -3) return;
      this.browserError = `页面加载失败：${errorDescription || '未知错误'}（${errorCode}）`;
      this._emitBrowserState();
      const failingBvid = extractBvid(validatedURL);
      if (
        failingBvid &&
        this.loadingBvid === failingBvid &&
        this.playerState.status === 'loading'
      ) {
        this.adopting = false;
        this._failPlayback(
          this.playToken,
          `视频页面加载失败：${errorDescription || '网络错误'}。请检查网络后重试。`,
          'LOAD_FAILED'
        );
      }
    });

    wc.on('render-process-gone', (event, details) => {
      const reason = details && details.reason ? details.reason : 'unknown';
      this.browserError = `B 站页面进程意外退出（${reason}）。点击刷新即可重试。`;
      this._emitBrowserState();
      if (this.currentTrack && this.playerState.attached) {
        this._detachForNavigation('页面进程已退出，点击播放可重新加载。', 'RENDERER_GONE');
      }
    });
  }

  /* ------------------------------ browser shell ------------------------------ */

  getBrowserState() {
    if (this.destroyed) {
      return {
        url: '', title: '', canGoBack: false, canGoForward: false, isLoading: false, error: null,
      };
    }
    let canGoBack = false;
    let canGoForward = false;
    let isLoading = false;
    try {
      canGoBack = this.wc.navigationHistory.canGoBack();
      canGoForward = this.wc.navigationHistory.canGoForward();
      isLoading = this.wc.isLoading();
    } catch {
      // The webContents may be tearing down.
    }
    return {
      url: this.wc.getURL() || '',
      title: this.wc.getTitle() || '',
      canGoBack,
      canGoForward,
      isLoading,
      error: this.browserError,
    };
  }

  _emitBrowserState() {
    if (this.destroyed) return;
    try {
      this.onBrowserState(this.getBrowserState());
    } catch {
      // The renderer may be closing.
    }
  }

  setBounds(bounds) {
    if (!bounds || typeof bounds !== 'object') return;
    let maxWidth = 20000;
    let maxHeight = 20000;
    try {
      const content = this.win.getContentBounds();
      maxWidth = Math.max(1, Math.round(content.width));
      maxHeight = Math.max(1, Math.round(content.height));
    } catch {}
    const x = clamp(Math.round(Number(bounds.x) || 0), 0, maxWidth);
    const y = clamp(Math.round(Number(bounds.y) || 0), 0, maxHeight);
    const width = clamp(Math.round(Number(bounds.width) || 0), 1, Math.max(1, maxWidth - x));
    const height = clamp(Math.round(Number(bounds.height) || 0), 1, Math.max(1, maxHeight - y));
    this.bounds = { x, y, width, height };
    if (this.visible) this.view.setBounds(this.bounds);
  }

  setVisible(visible, bounds) {
    if (this.destroyed) return;
    if (bounds) this.setBounds(bounds);
    const wasVisible = this.visible;
    this.visible = Boolean(visible);
    this.view.setVisible(this.visible);
    if (this.visible) {
      if (this.bounds) this.view.setBounds(this.bounds);
      if (!wasVisible) {
        try {
          this.wc.focus();
        } catch {}
      }
    } else if (wasVisible) {
      try {
        if (!this.win.isDestroyed()) this.win.webContents.focus();
      } catch {}
    }
  }

  async bootstrapHome() {
    if (this.homeSettled) return this.homeSettled;
    if (this.destroyed) return;
    this.homeSettled = this.wc
      .loadURL(HOME_URL)
      .catch(() => {})
      .then(() => sleep(250));
    return this.homeSettled;
  }

  async awaitHomeSettled(timeoutMs) {
    if (!this.homeSettled) return;
    await Promise.race([this.homeSettled, sleep(timeoutMs || 5000)]);
  }

  goBack() {
    if (this.wc.navigationHistory.canGoBack()) this.wc.navigationHistory.goBack();
  }

  goForward() {
    if (this.wc.navigationHistory.canGoForward()) this.wc.navigationHistory.goForward();
  }

  reload() {
    if (this.wc.isLoading()) this.wc.stop();
    else this.wc.reload();
  }

  goHome() {
    this.wc.loadURL(HOME_URL).catch(() => {});
  }

  loadLogin() {
    this.wc.loadURL(LOGIN_URL).catch(() => {});
  }

  stopLoading() {
    this.wc.stop();
  }

  /**
   * Run a same-session JSON fetch inside the embedded Bilibili page. The space-search
   * endpoint is rejected by Electron's main-process fetch (ERR_BLOCKED_BY_CLIENT), but
   * works from a real bilibili.com page origin with the user's normal cookies.
   */
  async pageFetch(url, options) {
    if (this.destroyed) throw new Error('B 站页面已关闭。');
    const waitUntil = Date.now() + 2500;
    while (this.wc.isLoading() && Date.now() < waitUntil) await sleep(100);
    if (!isBilibiliUrl(this.wc.getURL())) throw new Error('当前不在 B 站页面。');
    const method = options && options.method === 'POST' ? 'POST' : 'GET';
    const body = method === 'POST' && typeof options.body === 'string' ? options.body : undefined;
    const contentType =
      method === 'POST'
        ? String((options && options.contentType) || 'application/x-www-form-urlencoded')
        : '';
    if (method === 'POST' && !body) throw new Error('B 站页面 POST 请求缺少请求体。');
    const request = {
      method,
      credentials: 'include',
      headers: { Accept: 'application/json, text/plain, */*' },
    };
    if (method === 'POST') {
      request.headers['Content-Type'] = contentType;
      request.body = body;
    }
    const script = `(async () => {
      try {
        const response = await fetch(${JSON.stringify(url)}, ${JSON.stringify(request)});
        return { status: response.status, text: await response.text() };
      } catch (error) {
        return { error: String((error && error.message) || error) };
      }
    })()`;
    const result = await withTimeout(this.wc.executeJavaScript(script, true), 20000, 'PAGE_FETCH_TIMEOUT');
    if (!result || typeof result !== 'object') throw new Error('B 站页面没有返回数据。');
    return result;
  }

  async openExternalCurrent() {
    const url = this.wc.getURL();
    if (!isHttpUrl(url)) throw new Error('当前页面不是可打开的网页。');
    await shell.openExternal(url);
  }

  /* -------------------------------- account -------------------------------- */

  _scheduleAccountRefresh() {
    if (this.destroyed) return;
    if (this.accountTimer) clearTimeout(this.accountTimer);
    this.accountTimer = setTimeout(() => {
      this.accountTimer = null;
      this.refreshAccount().catch(() => {});
    }, 900);
  }

  async refreshAccount() {
    if (this.destroyed) return { loggedIn: false, checked: false };
    const account = await this.service.getAccount();
    if (!this.destroyed) {
      try {
        this.onAccount(account);
      } catch {}
    }
    return account;
  }

  /* ------------------------------- navigation ------------------------------ */

  _handleNavigation(url, httpResponseCode) {
    this.browserError = null;
    this._emitBrowserState();
    this._scheduleAccountRefresh();
    // A controlled play() is loading a known video. Ignore any intermediate commit
    // (redirects, Bilibili's own recommendation jump) until our load settles.
    if (this.loadingBvid && !this.adopting) return;
    // Bilibili may jump to a recommended video when the current one ends. Our queue
    // is authoritative: ignore that jump for a short window so the renderer can
    // start the real next track without adopting the recommendation.
    if (this.autoNextPending && Date.now() - this.autoNextPendingAt < 4500) return;
    this.autoNextPending = false;
    const bvid = extractBvid(url);
    if (bvid) {
      if (this.loadingBvid === bvid) return;
      if (this.currentTrack && this.currentTrack.bvid === bvid) {
        // Returning to the current video via the browser: polling will re-attach.
        return;
      }
      this._adoptVideo(bvid);
      return;
    }
    // A page that is not a video was opened.
    if (this.adopting) {
      this._cancelAdoption();
    } else if (this.playerState.attached) {
      this._detachForNavigation('浏览器已离开当前视频页面。', null);
    }
  }

  _markAutoNextPending() {
    this.autoNextPending = true;
    this.autoNextPendingAt = Date.now();
  }

  _shouldBlockAutoNavigation(url) {
    if (!this.autoNextPending || this.loadingBvid || !this.currentTrack) return false;
    const bvid = extractBvid(url);
    return Boolean(bvid && bvid !== this.currentTrack.bvid);
  }

  _resetPromptRetries() {
    this.promptNudgeCount = 0;
    this.promptNudgeWindowStart = 0;
    this.promptNudgesExhausted = false;
  }

  _handleVideoEndedSignal() {
    if (this.destroyed || !this.currentTrack || this.loadingBvid) return;
    if (this.playerState.bvid !== this.currentTrack.bvid) return;
    if (extractBvid(this.wc.getURL()) !== this.currentTrack.bvid) return;
    if (this.playerState.status === 'ended') return;
    this._markAutoNextPending();
    this.expectPlaying = false;
    this.resumeGuardUntil = 0;
    const actual = Number(this.playerState.duration) || 0;
    const fallback = Number(this.currentTrack.durationSeconds) || 0;
    const duration = actual > 0 ? actual : fallback;
    this.playerState = {
      ...this.playerState,
      status: 'ended',
      attached: true,
      paused: true,
      ended: true,
      currentTime: duration > 0 ? duration : this.playerState.currentTime,
      error: null,
      errorCode: null,
    };
    this._emitPlayerState(true);
  }

  _detachForNavigation(error, errorCode) {
    this.playToken += 1;
    this.loadingBvid = null;
    this.adopting = false;
    this.expectPlaying = false;
    this.resumeGuardUntil = 0;
    this.playerState = {
      ...this.playerState,
      status: error ? 'error' : 'idle',
      bvid: this.currentTrack ? this.currentTrack.bvid : null,
      attached: false,
      currentTime: 0,
      buffered: 0,
      paused: true,
      ended: false,
      readyState: 0,
      error: error || null,
      errorCode: errorCode || null,
    };
    this._emitPlayerState(true);
  }

  _cancelAdoption() {
    this.adopting = false;
    this.loadingBvid = null;
    this.playToken += 1;
    this.expectPlaying = false;
    this.resumeGuardUntil = 0;
    this.playerState = {
      ...this.playerState,
      status: 'idle',
      bvid: this.currentTrack ? this.currentTrack.bvid : null,
      attached: false,
      currentTime: 0,
      buffered: 0,
      paused: true,
      ended: false,
      readyState: 0,
      error: null,
      errorCode: null,
    };
    this._emitPlayerState(true);
  }

  async _adoptVideo(bvid) {
    const token = ++this.playToken;
    this.adopting = true;
    this.loadingBvid = bvid;
    this.freshStartPending = true;
    this.freshStartAt = 0;
    this.freshStartGuardUntil = 0;
    this.expectPlaying = false;
    this.resumeGuardUntil = 0;
    this.userPaused = false;
    this._resetPromptRetries();
    this.playerState = {
      ...this.playerState,
      status: 'loading',
      bvid,
      attached: false,
      currentTime: 0,
      duration: 0,
      buffered: 0,
      paused: true,
      ended: false,
      readyState: 0,
      volume: this.audio.volume,
      muted: this.audio.muted,
      error: null,
      errorCode: null,
    };
    this._emitPlayerState(true);

    let track = null;
    try {
      track = await this.service.getVideo(bvid);
    } catch {
      track = null;
    }
    if (token !== this.playToken) return;
    if (!track) track = await this._readPageTrack(bvid);
    if (token !== this.playToken) return;
    if (!track) {
      this.adopting = false;
      this._failPlayback(token, '无法读取这个视频的信息，请点击播放重试。', 'METADATA_FAILED');
      return;
    }
    this.currentTrack = track;
    this.playerState.duration = track.durationSeconds || this.playerState.duration;
    try {
      this.onPlayerTrack({ track, source: 'browser' });
    } catch {}
    await this._ensureCurrent(token);
    if (token === this.playToken) this.adopting = false;
  }

  async _readPageTrack(bvid) {
    try {
      const meta = await withTimeout(
        this.wc.executeJavaScript(`(() => {
          const pick = (selector) => document.querySelector(selector);
          const title = (document.title || '').replace(/_哔哩哔哩_bilibili\\s*$/, '').trim();
          const author = (pick('.up-name') || pick('.username') || pick('.up-info__name') || {}).textContent || '';
          const cover = (pick('meta[property="og:image"]') || {}).content || '';
          const video = pick('.bpx-player-video-wrap video') || pick('video');
          const duration = video && Number.isFinite(video.duration) ? video.duration : 0;
          return { title, author, cover, durationSeconds: duration };
        })()`),
        3000,
        'META_TIMEOUT'
      );
      if (!meta || !meta.title) return null;
      return normalizeTrack({ bvid, ...meta });
    } catch {
      return null;
    }
  }

  /* -------------------------------- playback -------------------------------- */

  getPlayerState() {
    return { ...this.playerState };
  }

  _emitPlayerState(force) {
    if (this.destroyed) return;
    const snapshot = this.getPlayerState();
    const json = JSON.stringify(snapshot);
    if (!force && json === this._lastPlayerJson) return;
    this._lastPlayerJson = json;
    try {
      this.onPlayerState(snapshot);
    } catch {}
  }

  _applyAudioOptions(options) {
    if (!options || typeof options !== 'object') return;
    const rawVolume = Number(options.volume);
    if (Number.isFinite(rawVolume)) this.audio.volume = clamp(rawVolume, 0, 1);
    if (typeof options.muted === 'boolean') this.audio.muted = options.muted;
  }

  _applyProbeState(probe) {
    const mediaError = probe.error
      ? `视频播放出错：${probe.error.message || `错误代码 ${probe.error.code}`}`
      : null;
    const status = mediaError
      ? 'error'
      : probe.ended
        ? 'ended'
        : probe.paused
          ? 'paused'
          : 'playing';
    const nextVolume = Number.isFinite(Number(probe.volume))
      ? clamp(Number(probe.volume), 0, 1)
      : this.audio.volume;
    const nextMuted = Boolean(probe.muted);
    this.audio.volume = nextVolume;
    this.audio.muted = nextMuted;
    this.playerState = {
      ...this.playerState,
      status,
      attached: true,
      currentTime: Number(probe.currentTime) || 0,
      duration: Number(probe.duration) > 0 ? Number(probe.duration) : this.playerState.duration,
      buffered: Number(probe.buffered) || 0,
      paused: Boolean(probe.paused),
      ended: Boolean(probe.ended),
      readyState: Number(probe.readyState) || 0,
      volume: nextVolume,
      muted: nextMuted,
      error: mediaError,
      errorCode: mediaError ? 'MEDIA_ERROR' : null,
    };
    this._emitPlayerState();
  }

  async play(trackInput, options) {
    const track = normalizeTrack(trackInput);
    if (!track) throw new Error('视频信息无效，无法播放。');
    this._applyAudioOptions(options);
    const token = ++this.playToken;
    this.adopting = false;
    this.autoNextPending = false;
    this.freshStartPending = true;
    this.freshStartAt = 0;
    this.freshStartGuardUntil = 0;
    this.expectPlaying = false;
    this.resumeGuardUntil = 0;
    this.userPaused = false;
    this._resetPromptRetries();
    this.loadingBvid = track.bvid;
    this.currentTrack = track;
    this.browserError = null;
    this.playerState = {
      ...this._freshState(),
      status: 'loading',
      bvid: track.bvid,
      duration: track.durationSeconds || 0,
      volume: this.audio.volume,
      muted: this.audio.muted,
    };
    this._emitPlayerState(true);

    let loadError = null;
    try {
      await withTimeout(this.wc.loadURL(track.url), 30000, 'LOAD_TIMEOUT');
    } catch (error) {
      if (token !== this.playToken) return { ok: true, superseded: true };
      const message = String((error && error.message) || '');
      if (/ERR_ABORTED/.test(message) && extractBvid(this.wc.getURL()) === track.bvid) {
        loadError = null;
      } else {
        loadError = error;
      }
    }
    if (token !== this.playToken) return { ok: true, superseded: true };
    if (loadError) {
      const description = /LOAD_TIMEOUT/.test(String(loadError.code || loadError.message))
        ? '加载视频页面超时'
        : this._friendlyLoadError(loadError);
      this._failPlayback(token, `视频页面加载失败：${description}。请检查网络后重试。`, 'LOAD_FAILED');
      return { ok: false, error: this.playerState.error, errorCode: this.playerState.errorCode };
    }
    await this._ensureCurrent(token);
    const ok = this.playerState.status !== 'error';
    return { ok, superseded: false, error: this.playerState.error, errorCode: this.playerState.errorCode };
  }

  _friendlyLoadError(error) {
    const message = String((error && error.message) || error || '');
    if (/ERR_INTERNET_DISCONNECTED|ERR_NAME_NOT_RESOLVED|ERR_NETWORK/.test(message)) {
      return '网络连接失败';
    }
    if (/ERR_CONNECTION|ERR_TIMED_OUT/.test(message)) return '无法连接 B 站';
    return message.replace(/^Error:\s*/, '').replace(/^ERR_/, '').slice(0, 80) || '未知错误';
  }

  async _ensureCurrent(token) {
    const track = this.currentTrack;
    if (!track) return;
    let last = null;
    let playError = null;
    let loggedPrompt = false;
    let stableSince = 0;
    const startedAt = Date.now();
    const timeoutMs = 30000;

    while (Date.now() - startedAt < timeoutMs) {
      if (token !== this.playToken || this.destroyed) return;
      if (!this.currentTrack || this.currentTrack.bvid !== track.bvid) return;
      try {
        last = await withTimeout(
          this.wc.executeJavaScript(
            nudgeScript(this.audio.volume, this.audio.muted, {
              resetToStart: this.freshStartPending,
            }),
            true
          ),
          5000,
          'NUDGE_TIMEOUT'
        );
      } catch {
        last = null;
      }
      if (token !== this.playToken || this.destroyed) return;
      if (last && last.closedPrompt && !loggedPrompt) {
        loggedPrompt = true;
        console.log('[bili-tune] 已关闭 B 站可关闭的登录提示，继续标准播放');
      }
      if (last && last.found && extractBvid(this.wc.getURL()) !== track.bvid) {
        // Never control a <video> that belongs to another page (e.g. a homepage preview).
        last = { found: false };
      }
      if (last && last.found) {
        if (last.loginBlocking) {
          this._failPlayback(
            token,
            'B 站要求登录后才能继续播放。请切到“B 站浏览器”完成登录，再回来重试。',
            'LOGIN_REQUIRED'
          );
          return;
        }
        if (last.playError) playError = last.playError;
        if (last.ended) break;
        if (!last.paused) {
          // Wait for a short stable stretch of playback. Bilibili sometimes pauses
          // ~1s after starting in order to show a dismissible login prompt; giving it
          // time here lets this loop close that prompt and resume before we report
          // success to the renderer.
          if (!stableSince) stableSince = Date.now();
          if (Date.now() - stableSince >= 1100) break;
        } else {
          stableSince = 0;
        }
      } else {
        stableSince = 0;
      }
      await sleep(600);
    }
    if (token !== this.playToken || this.destroyed) return;

    if (!last || !last.found) {
      this._failPlayback(
        token,
        '视频播放器尚未就绪。可能是页面加载较慢或 B 站页面结构有变化；请到“B 站浏览器”查看页面提示后重试。',
        'PLAYER_NOT_FOUND'
      );
      return;
    }
    if (last.paused && !last.ended) {
      if (last.loginBlocking) {
        this._failPlayback(
          token,
          'B 站要求登录后才能继续播放。请切到“B 站浏览器”完成登录，再回来重试。',
          'LOGIN_REQUIRED'
        );
      } else if (playError) {
        this._failPlayback(
          token,
          `浏览器未能自动开始播放（${playError}）。请在“B 站浏览器”查看页面提示后重试。`,
          'AUTOPLAY_BLOCKED'
        );
      } else {
        this._failPlayback(
          token,
          '视频页面已加载，但没有开始播放。请在“B 站浏览器”查看页面提示，或稍后重试。',
          'PLAYBACK_TIMEOUT'
        );
      }
      return;
    }

    this.loadingBvid = null;
    this.expectPlaying = true;
    this.resumeGuardUntil = Date.now() + 1500;
    this.userPaused = false;
    this._resetPromptRetries();
    this.playerState = {
      ...this.playerState,
      status: last.ended ? 'ended' : 'playing',
      attached: true,
      currentTime: Number(last.currentTime) || 0,
      duration: Number(last.duration) > 0 ? Number(last.duration) : this.playerState.duration,
      buffered: Number(last.buffered) || 0,
      paused: Boolean(last.paused),
      ended: Boolean(last.ended),
      readyState: Number(last.readyState) || 0,
      volume: Number.isFinite(Number(last.volume))
        ? clamp(Number(last.volume), 0, 1)
        : this.audio.volume,
      muted: Boolean(last.muted),
      error: null,
      errorCode: null,
    };
    this.audio.volume = this.playerState.volume;
    this.audio.muted = this.playerState.muted;
    if (this.freshStartPending) {
      this.freshStartPending = false;
      this.freshStartAt = Date.now();
      this.freshStartGuardUntil = this.freshStartAt + 5000;
    }
    this._emitPlayerState(true);
  }

  _failPlayback(token, message, code) {
    if (token !== this.playToken) return;
    this.loadingBvid = null;
    this.expectPlaying = false;
    this.resumeGuardUntil = 0;
    this.playerState = {
      ...this.playerState,
      status: 'error',
      attached: false,
      paused: true,
      ended: false,
      error: message,
      errorCode: code || 'PLAYBACK_ERROR',
    };
    this._emitPlayerState(true);
  }

  async toggle() {
    if (!this.currentTrack || !this.playerState.attached) {
      throw new Error('当前没有可控制的视频，请先播放一首歌。');
    }
    if (extractBvid(this.wc.getURL()) !== this.currentTrack.bvid) {
      this._detachForNavigation('浏览器已离开当前视频页面。', null);
      throw new Error('浏览器已离开当前视频页面，请点击播放重新加载。');
    }
    const token = this.playToken;
    let probe = await withTimeout(this.wc.executeJavaScript(PROBE_SCRIPT, false), 4000, 'PROBE_TIMEOUT');
    if (!probe || !probe.found) {
      this._detachForNavigation('当前页面没有可播放的视频。', null);
      throw new Error('当前页面没有可播放的视频，请点击播放重新加载。');
    }
    if (token !== this.playToken) return this.getPlayerState();

    if (probe.ended) {
      // Fall through to play logic, which starts the video again from the start.
      probe.paused = true;
    }
    if (probe.paused) {
      let result = null;
      try {
        result = await withTimeout(
          this.wc.executeJavaScript(nudgeScript(this.audio.volume, this.audio.muted), true),
          6000,
          'PLAY_TIMEOUT'
        );
      } catch (error) {
        throw new Error('浏览器未能执行播放操作，请重试。');
      }
      if (token !== this.playToken) return this.getPlayerState();
      if (!result || !result.found) throw new Error('当前页面没有可播放的视频，请点击播放重新加载。');
      if (result.loginBlocking) {
        this._failPlayback(
          token,
          'B 站要求登录后才能继续播放。请切到“B 站浏览器”完成登录，再回来重试。',
          'LOGIN_REQUIRED'
        );
        throw new Error(this.playerState.error);
      }
      if (result.playError) {
        this._failPlayback(
          token,
          `浏览器未能开始播放（${result.playError}），请到“B 站浏览器”查看页面提示。`,
          'AUTOPLAY_BLOCKED'
        );
        throw new Error(this.playerState.error);
      }
      this.expectPlaying = true;
      this.resumeGuardUntil = Date.now() + 1500;
      this.userPaused = false;
      this._resetPromptRetries();
      this._applyProbeState(result);
    } else {
      await withTimeout(this.wc.executeJavaScript(PAUSE_SCRIPT, false), 4000, 'PAUSE_TIMEOUT');
      if (token !== this.playToken) return this.getPlayerState();
      probe = await withTimeout(this.wc.executeJavaScript(PROBE_SCRIPT, false), 4000, 'PROBE_TIMEOUT');
      if (probe && probe.found) {
        this.expectPlaying = false;
        this.resumeGuardUntil = 0;
        this.userPaused = true;
        this._applyProbeState(probe);
      }
    }
    return this.getPlayerState();
  }

  async seek(seconds) {
    if (!this.currentTrack || !this.playerState.attached) {
      throw new Error('当前没有可控制的视频。');
    }
    // A deliberate user seek takes ownership of the position; the fresh-start
    // guard must not pull this seek back to zero.
    this.freshStartPending = false;
    this.freshStartGuardUntil = 0;
    const token = this.playToken;
    const wasPlaying =
      !this.playerState.paused &&
      !this.playerState.ended &&
      this.playerState.status === 'playing';
    const target = Math.max(0, Number(seconds) || 0);
    const result = await withTimeout(
      this.wc.executeJavaScript(`(() => {
        const v = document.querySelector('.bpx-player-video-wrap video') || document.querySelector('video');
        if (!v) return { found: false };
        const duration = Number.isFinite(v.duration) ? v.duration : ${JSON.stringify(target)};
        v.currentTime = Math.max(0, Math.min(${JSON.stringify(target)}, Math.max(0, duration - 0.05)));
        return {
          found: true,
          paused: Boolean(v.paused),
          ended: Boolean(v.ended),
          currentTime: Number(v.currentTime) || 0,
          duration: Number.isFinite(v.duration) ? v.duration : 0,
          readyState: Number(v.readyState) || 0,
          buffered: 0,
          volume: Number(v.volume),
          muted: Boolean(v.muted),
          error: null,
        };
      })()`, true),
      4000,
      'SEEK_TIMEOUT'
    );
    if (!result || !result.found) throw new Error('当前页面没有可控制的视频。');
    this._applyProbeState(result);

    // Bilibili's own player pauses a raw HTMLMediaElement seek. If the song was playing
    // before the seek, nudge it back into play after the site's seek handler settles.
    if (wasPlaying && result.paused && !result.ended) {
      await sleep(140);
      if (token !== this.playToken || this.destroyed) return this.getPlayerState();
      let resumed = null;
      try {
        resumed = await withTimeout(
          this.wc.executeJavaScript(nudgeScript(this.audio.volume, this.audio.muted), true),
          5000,
          'RESUME_TIMEOUT'
        );
      } catch {
        resumed = null;
      }
      if (token !== this.playToken || this.destroyed) return this.getPlayerState();
      if (resumed && resumed.found) {
        this._applyProbeState(resumed);
        if (resumed.paused && !resumed.ended) {
          await sleep(320);
          if (token !== this.playToken || this.destroyed) return this.getPlayerState();
          try {
            const second = await withTimeout(
              this.wc.executeJavaScript(nudgeScript(this.audio.volume, this.audio.muted), true),
              5000,
              'RESUME_TIMEOUT'
            );
            if (token === this.playToken && second && second.found) this._applyProbeState(second);
          } catch {}
        }
      }
    }
    if (wasPlaying) {
      this.expectPlaying = true;
      this.resumeGuardUntil = Date.now() + 2600;
      this.userPaused = false;
      this._resetPromptRetries();
    }
    return this.getPlayerState();
  }

  async setVolume(value) {
    const volume = clamp(Number(value) || 0, 0, 1);
    this.audio.volume = volume;
    this.playerState.volume = volume;
    try {
      await withTimeout(
        this.wc.executeJavaScript(`(() => {
          const v = document.querySelector('.bpx-player-video-wrap video') || document.querySelector('video');
          if (v) v.volume = ${JSON.stringify(volume)};
        })()`, false),
        2000,
        'VOLUME_TIMEOUT'
      );
    } catch {}
    this._emitPlayerState(true);
    return this.getPlayerState();
  }

  async setMuted(muted) {
    this.audio.muted = Boolean(muted);
    this.playerState.muted = this.audio.muted;
    try {
      await withTimeout(
        this.wc.executeJavaScript(`(() => {
          const v = document.querySelector('.bpx-player-video-wrap video') || document.querySelector('video');
          if (v) v.muted = ${muted ? 'true' : 'false'};
        })()`, false),
        2000,
        'MUTE_TIMEOUT'
      );
    } catch {}
    this._emitPlayerState(true);
    return this.getPlayerState();
  }

  async stop() {
    this.playToken += 1;
    this.loadingBvid = null;
    this.adopting = false;
    this.autoNextPending = false;
    this.expectPlaying = false;
    this.resumeGuardUntil = 0;
    this.userPaused = true;
    try {
      await withTimeout(this.wc.executeJavaScript(PAUSE_SCRIPT, false), 1500, 'PAUSE_TIMEOUT');
    } catch {}
    this.currentTrack = null;
    this.playerState = {
      ...this._freshState(),
      volume: this.audio.volume,
      muted: this.audio.muted,
    };
    this._emitPlayerState(true);
    return this.getPlayerState();
  }

  async _poll() {
    if (this.destroyed || this.pollInFlight) return;
    if (!this.currentTrack || this.loadingBvid) return;
    if (this.autoNextPending) return;
    if (
      this.playerState.status === 'error' ||
      this.playerState.status === 'loading' ||
      this.playerState.status === 'ended'
    ) {
      return;
    }
    this.pollInFlight = true;
    const token = this.playToken;
    const bvid = this.currentTrack.bvid;
    try {
      if (extractBvid(this.wc.getURL()) !== bvid) {
        if (this.playerState.attached) this._detachForNavigation(null, null);
        return;
      }
      let probe = await withTimeout(this.wc.executeJavaScript(PROBE_SCRIPT, false), 2500, 'POLL_TIMEOUT');
      if (this.destroyed || token !== this.playToken) return;
      if (!this.currentTrack || this.currentTrack.bvid !== bvid) return;
      if (!probe || !probe.found) {
        if (this.playerState.attached) {
          this.playerState = {
            ...this.playerState,
            status: 'idle',
            attached: false,
            currentTime: 0,
            buffered: 0,
            paused: true,
            ended: false,
            readyState: 0,
            error: null,
            errorCode: null,
          };
          this._emitPlayerState(true);
        }
        return;
      }
      if (
        this.freshStartGuardUntil &&
        Date.now() < this.freshStartGuardUntil &&
        !this.visible &&
        !probe.ended
      ) {
        const elapsed = Math.max(0, (Date.now() - this.freshStartAt) / 1000);
        if (Number(probe.currentTime) > elapsed + 3) {
          // Bilibili may restore account/local playback history a little later
          // than our initial reset. Pull such a jump back to zero while the
          // fresh-start guard is active; a user seek clears this guard in seek().
          try {
            const resetProbe = await withTimeout(
              this.wc.executeJavaScript(
                nudgeScript(this.audio.volume, this.audio.muted, { resetToStart: true }),
                true
              ),
              5000,
              'RESET_TIMEOUT'
            );
            if (token !== this.playToken || this.destroyed) return;
            if (resetProbe && resetProbe.found) probe = resetProbe;
            debugLog('reset stale resume position', JSON.stringify({ elapsed }));
          } catch {}
        }
      }
      if (probe.paused && !probe.ended) {
        debugLog(
          'poll paused',
          JSON.stringify({
            status: this.playerState.status,
            guardMs: this.resumeGuardUntil - Date.now(),
            expectPlaying: this.expectPlaying,
            userPaused: this.userPaused,
            loginPrompt: probe.loginPrompt,
            dismissible: probe.loginPromptDismissible,
          })
        );
      }
      const guardActive = this.expectPlaying && Date.now() < this.resumeGuardUntil;
      const promptInterrupt =
        probe.loginPrompt && !this.userPaused && !this.promptNudgesExhausted;
      if (probe.paused && !probe.ended && (guardActive || promptInterrupt)) {
        // Bilibili occasionally pauses playback just after a seek/load, or shows a
        // dismissible login prompt that pauses the video. Nudge only inside the short
        // guard window after we started playback or while that prompt is visible.
        if (probe.loginPrompt && !this.userPaused) {
          const now = Date.now();
          if (now - this.promptNudgeWindowStart > 15000) {
            this.promptNudgeWindowStart = now;
            this.promptNudgeCount = 0;
          }
          this.promptNudgeCount += 1;
          if (this.promptNudgeCount > 10) this.promptNudgesExhausted = true;
        }
        let nudged = null;
        try {
          nudged = await withTimeout(
            this.wc.executeJavaScript(nudgeScript(this.audio.volume, this.audio.muted), true),
            5000,
            'NUDGE_TIMEOUT'
          );
        } catch {}
        if (token !== this.playToken || this.destroyed) return;
        if (nudged && nudged.found) {
          debugLog(
            'poll nudge',
            JSON.stringify({
              paused: nudged.paused,
              closedPrompt: nudged.closedPrompt,
              loginBlocking: nudged.loginBlocking,
              playError: nudged.playError,
            })
          );
          if (nudged.closedPrompt) {
            console.log('[bili-tune] 已关闭播放中出现的 B 站登录提示，并尝试继续播放');
          }
          probe = nudged;
        }
        if (probe.paused) {
          // The site is still keeping the video paused after our attempt (for example,
          // a hard login requirement). Don't force it. A still-visible dismissible prompt
          // may be retried next tick, up to the retry cap above.
          this.expectPlaying = false;
        } else {
          this._resetPromptRetries();
        }
      } else if (probe.paused && !probe.ended && this.expectPlaying) {
        // A normal pause (for example via Bilibili's own controls) after the guard.
        this.expectPlaying = false;
      }
      if (probe.ended) {
        this.expectPlaying = false;
        this.resumeGuardUntil = 0;
        if (this.playerState.status !== 'ended') this._markAutoNextPending();
      }
      this._applyProbeState(probe);
    } catch {
      // Transient executeJavaScript failures happen during navigations; navigation handlers
      // and the next poll tick will recover the state.
    } finally {
      this.pollInFlight = false;
    }
  }

  dispose() {
    this.destroyed = true;
    clearInterval(this.pollTimer);
    if (this.accountTimer) clearTimeout(this.accountTimer);
    this.accountTimer = null;
    if (this._onVideoEndedIpc) {
      ipcMain.removeListener('bpx:video-ended', this._onVideoEndedIpc);
      this._onVideoEndedIpc = null;
    }
  }
}

export {
  BrowserController,
  isBilibiliUrl,
  isHttpUrl,
  HOME_URL,
  LOGIN_URL,
};
