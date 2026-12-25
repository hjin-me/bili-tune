/* Shared by the Electron main process, the renderer and Node tests. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.BiliTuneCore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const BVID_RE = /^BV[0-9A-Za-z]{10}$/;
  const COVER_HOSTS = ['hdslb.com', 'bilibili.com'];
  const REPEAT_MODES = ['list', 'one', 'shuffle'];

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function cleanString(value, maxLength) {
    if (typeof value !== 'string') return '';
    return value
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, maxLength || 500);
  }

  function normalizeCover(value) {
    if (typeof value !== 'string') return '';
    let text = value.trim();
    if (text.startsWith('//')) text = 'https:' + text;
    else if (text.startsWith('http://')) text = 'https://' + text.slice(7);
    try {
      const url = new URL(text);
      const host = url.hostname.toLowerCase();
      if (url.protocol !== 'https:') return '';
      if (!COVER_HOSTS.some((item) => host === item || host.endsWith('.' + item))) return '';
      return url.href;
    } catch {
      return '';
    }
  }

  /** Accept "4:30", "1:02:03" or (rarely) a numeric number of seconds. */
  function parseDuration(value) {
    if (typeof value === 'number' && Number.isFinite(value)) {
      return Math.max(0, Math.floor(value));
    }
    if (typeof value !== 'string') return 0;
    const parts = value.trim().split(':');
    if (!parts.length || parts.length > 3) return 0;
    const nums = parts.map((part) => Number(part));
    if (nums.some((part) => !Number.isFinite(part) || part < 0)) return 0;
    return Math.floor(nums.reduce((total, part) => total * 60 + part, 0));
  }

  function formatTime(value) {
    let seconds = Math.floor(Number(value) || 0);
    if (seconds < 0) seconds = 0;
    const hours = Math.floor(seconds / 3600);
    seconds -= hours * 3600;
    const minutes = Math.floor(seconds / 60);
    seconds -= minutes * 60;
    const ss = String(seconds).padStart(2, '0');
    if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${ss}`;
    return `${minutes}:${ss}`;
  }

  function trimFixed(value, digits) {
    return value.toFixed(digits).replace(/\.0+$/, '');
  }

  function formatCount(value) {
    const n = Number(value) || 0;
    if (n >= 100000000) return `${trimFixed(n / 100000000, 1)}亿`;
    if (n >= 10000) return `${trimFixed(n / 10000, 1)}万`;
    return Math.round(n).toLocaleString('zh-CN');
  }

  function normalizeTrack(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const bvid = typeof raw.bvid === 'string' ? raw.bvid.trim() : '';
    if (!BVID_RE.test(bvid)) return null;
    const numeric = (value) => {
      const n = Number(value);
      return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
    };
    return {
      bvid,
      title: cleanString(raw.title, 300) || `B 站视频 ${bvid}`,
      author: cleanString(raw.author, 100),
      cover: normalizeCover(raw.cover),
      durationSeconds: numeric(raw.durationSeconds),
      viewCount: numeric(raw.viewCount),
      favoriteCount: numeric(raw.favoriteCount),
      description: cleanString(raw.description, 280),
      publishedAt: numeric(raw.publishedAt),
      url: `https://www.bilibili.com/video/${bvid}`,
    };
  }

  function uniqueTracks(list) {
    const seen = new Set();
    const out = [];
    if (!Array.isArray(list)) return out;
    for (const raw of list) {
      const track = normalizeTrack(raw);
      if (!track || seen.has(track.bvid)) continue;
      seen.add(track.bvid);
      out.push(track);
    }
    return out;
  }

  /** Pull a BV id out of normal video URLs, including URL variants with a share query. */
  function extractBvid(value) {
    if (typeof value !== 'string' || !value) return null;
    try {
      const url = new URL(value);
      if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
      const fromQuery = url.searchParams.get('bvid');
      if (fromQuery && BVID_RE.test(fromQuery)) return fromQuery;
      const match = url.pathname.match(/\/video\/(bv[0-9A-Za-z]{10})(?:[/?#]|$)/i);
      if (!match) return null;
      const candidate = 'BV' + match[1].slice(2);
      return BVID_RE.test(candidate) ? candidate : null;
    } catch {
      return null;
    }
  }

  function cycleRepeat(mode) {
    const index = REPEAT_MODES.indexOf(mode);
    return REPEAT_MODES[(index + 1) % REPEAT_MODES.length];
  }

  function nextIndex(options) {
    const length = Math.max(0, Number(options && options.length) || 0);
    const current = Number.isInteger(options && options.currentIndex)
      ? options.currentIndex
      : -1;
    const mode = options && options.mode;
    const random = typeof (options && options.random) === 'function' ? options.random : Math.random;
    if (length === 0) return -1;
    if (current < 0 || current >= length) return 0;
    if (mode === 'one') return current;
    if (mode === 'shuffle') {
      if (length === 1) return 0;
      let candidate = current;
      for (let tries = 0; tries < 24 && candidate === current; tries += 1) {
        candidate = Math.floor(random() * length);
      }
      return candidate === current ? (current + 1) % length : Math.min(length - 1, candidate);
    }
    return (current + 1) % length;
  }

  function prevIndex(options) {
    const length = Math.max(0, Number(options && options.length) || 0);
    const current = Number.isInteger(options && options.currentIndex)
      ? options.currentIndex
      : -1;
    const mode = options && options.mode;
    const random = typeof (options && options.random) === 'function' ? options.random : Math.random;
    if (length === 0) return -1;
    if (current < 0 || current >= length) return 0;
    if (mode === 'shuffle') {
      if (length === 1) return 0;
      let candidate = current;
      for (let tries = 0; tries < 24 && candidate === current; tries += 1) {
        candidate = Math.floor(random() * length);
      }
      return candidate === current ? (current - 1 + length) % length : Math.min(length - 1, candidate);
    }
    return (current - 1 + length) % length;
  }

  return {
    BVID_RE,
    REPEAT_MODES,
    clamp,
    cleanString,
    normalizeCover,
    parseDuration,
    formatTime,
    formatCount,
    normalizeTrack,
    uniqueTracks,
    extractBvid,
    cycleRepeat,
    nextIndex,
    prevIndex,
  };
});
