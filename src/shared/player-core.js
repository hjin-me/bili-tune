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
  const PRIORITY_ACCOUNT_LIMIT = 5;
  const PRIORITY_SEARCH_MODES = ['prefer', 'only'];
  const PRIORITY_DEFAULTS_VERSION = 1;

  /** Public account metadata snapshot; these are seeded as enabled priority accounts. */
  const BUILT_IN_PRIORITY_ACCOUNTS = Object.freeze(
    [
      {
        mid: '486906719',
        name: '索尼音乐中国',
        face: 'https://i2.hdslb.com/bfs/face/6bc95d0670863d36bf9167a37b825c39ce258506.jpg',
        fans: 970240,
        archiveCount: 267838,
        enabled: true,
      },
      {
        mid: '669334488',
        name: '环球音乐中国',
        face: 'https://i0.hdslb.com/bfs/face/11ad74a0cf807b9896656ef9987e1b833aa11f8a.jpg',
        fans: 459378,
        archiveCount: 181370,
        enabled: true,
      },
      {
        mid: '402585256',
        name: '华纳音乐国际',
        face: 'https://i1.hdslb.com/bfs/face/00e0f45084c0c84b8e07247046d6daaa1a3f14a4.jpg',
        fans: 362573,
        archiveCount: 72533,
        enabled: true,
      },
      {
        mid: '37791459',
        name: '太合音乐',
        face: 'https://i0.hdslb.com/bfs/face/0bafd95207199f8b76505208c1bf65ac7e57db7e.jpg',
        fans: 71289,
        archiveCount: 8268,
        enabled: true,
      },
      {
        mid: '1074051227',
        name: 'avex爱贝克思',
        face: 'https://i2.hdslb.com/bfs/face/f68c094dae009503060beaacd417d9a902526d96.jpg',
        fans: 32354,
        archiveCount: 4360,
        enabled: true,
      },
    ].map((account) => Object.freeze(account))
  );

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

  /**
   * Accept any of the forms a user is likely to copy from Bilibili:
   *   "486906719", "UID:486906719", "space.bilibili.com/486906719",
   *   "https://space.bilibili.com/486906719/upload/video?spm_id_from=..."
   */
  function parseSpaceAccountId(value) {
    if (typeof value !== 'string') return null;
    const text = value.trim();
    if (!text) return null;
    if (/^[1-9]\d{0,19}$/.test(text)) return text;
    const prefixed = text.match(/^(?:uid|mid)\s*[:：=]?\s*([1-9]\d{0,19})$/i);
    if (prefixed) return prefixed[1];
    try {
      let candidate = text;
      if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(candidate)) candidate = `https://${candidate}`;
      const url = new URL(candidate);
      const host = url.hostname.toLowerCase();
      if (!(host === 'space.bilibili.com' || host.endsWith('.bilibili.com'))) return null;
      if (host === 'space.bilibili.com') {
        const ownSpace = url.pathname.match(/^\/([1-9]\d{0,19})(?:\/|$)/);
        if (ownSpace) return ownSpace[1];
      }
      const newSpace = url.pathname.match(/\/space\/([1-9]\d{0,19})(?:\/|$)/i);
      if (newSpace) return newSpace[1];
      const fromQuery = url.searchParams.get('mid');
      if (fromQuery && /^[1-9]\d{0,19}$/.test(fromQuery)) return fromQuery;
      return null;
    } catch {
      return null;
    }
  }

  function normalizePriorityAccount(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const rawMid =
      typeof raw.mid === 'number' || typeof raw.uid === 'number'
        ? String(raw.mid !== undefined ? raw.mid : raw.uid)
        : typeof raw.mid === 'string'
          ? raw.mid.trim()
          : typeof raw.uid === 'string'
            ? raw.uid.trim()
            : '';
    if (!/^[1-9]\d{0,19}$/.test(rawMid)) return null;
    const numeric = (value) => {
      const n = Number(value);
      return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
    };
    return {
      mid: rawMid,
      name: cleanString(raw.name || raw.uname, 60) || `UID ${rawMid}`,
      face: normalizeCover(raw.face),
      fans: numeric(raw.fans),
      archiveCount: numeric(raw.archiveCount !== undefined ? raw.archiveCount : raw.archive_count),
      enabled: raw.enabled !== false,
    };
  }

  /** Keep user order, drop duplicates/invalid entries, and enforce the small search cap. */
  function normalizePriorityAccounts(list) {
    const out = [];
    const seen = new Set();
    if (!Array.isArray(list)) return out;
    for (const raw of list) {
      const account = normalizePriorityAccount(raw);
      if (!account || seen.has(account.mid)) continue;
      seen.add(account.mid);
      out.push(account);
      if (out.length >= PRIORITY_ACCOUNT_LIMIT) break;
    }
    return out;
  }

  function builtInPriorityAccounts() {
    return normalizePriorityAccounts(BUILT_IN_PRIORITY_ACCOUNTS);
  }

  function isBuiltInPriorityAccount(mid) {
    const value = String(mid == null ? '' : mid);
    return BUILT_IN_PRIORITY_ACCOUNTS.some((account) => account.mid === value);
  }

  /**
   * One-time rollout of the built-in list. Existing accounts (and disabled states)
   * win: missing built-ins are appended only while there is room under the cap.
   */
  function applyPriorityAccountDefaults(list, version) {
    const accounts = normalizePriorityAccounts(list);
    const applied = Number(version);
    if (Number.isFinite(applied) && applied >= PRIORITY_DEFAULTS_VERSION) return accounts;
    for (const builtIn of builtInPriorityAccounts()) {
      if (accounts.length >= PRIORITY_ACCOUNT_LIMIT) break;
      if (accounts.some((account) => account.mid === builtIn.mid)) continue;
      accounts.push({ ...builtIn, enabled: true });
    }
    return accounts;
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
    PRIORITY_ACCOUNT_LIMIT,
    PRIORITY_SEARCH_MODES,
    PRIORITY_DEFAULTS_VERSION,
    BUILT_IN_PRIORITY_ACCOUNTS,
    clamp,
    cleanString,
    normalizeCover,
    parseDuration,
    formatTime,
    formatCount,
    normalizeTrack,
    uniqueTracks,
    parseSpaceAccountId,
    normalizePriorityAccount,
    normalizePriorityAccounts,
    builtInPriorityAccounts,
    isBuiltInPriorityAccount,
    applyPriorityAccountDefaults,
    extractBvid,
    cycleRepeat,
    nextIndex,
    prevIndex,
  };
});
