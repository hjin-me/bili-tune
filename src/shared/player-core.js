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
  /** Maximum number of priority accounts that may be enabled and queried at once. */
  const PRIORITY_ACCOUNT_LIMIT = 5;
  /** Maximum number of priority accounts that may be saved, enabled or disabled. */
  const PRIORITY_ACCOUNT_CONFIG_LIMIT = 50;
  const PRIORITY_SEARCH_MODES = ['prefer', 'only'];
  const PRIORITY_DEFAULTS_VERSION = 2;
  const PRIORITY_DISPLAY_LIMIT = 5;
  const PRIORITY_USAGE_THRESHOLD = 5;
  const PRIORITY_ATTRIBUTION_LIMIT = 800;
  const GLOBAL_RANK_WEIGHTS = Object.freeze({ similarity: 0.4, plays: 0.3, favorites: 0.3 });
  const PRIORITY_ACCOUNT_RANK_WEIGHTS = Object.freeze({
    similarity: 0.9,
    plays: 0.1,
    favorites: 0,
  });
  const SHORT_VIDEO_THRESHOLD_SECONDS = 50;
  const SHORT_VIDEO_SCORE_FACTOR = 0.05;
  const PLAYLIST_FORMAT = 'bilitune.playlist';
  const PLAYLIST_VERSION = 1;
  const PLAYLIST_MAX_TRACKS = 500;
  const PLAYLIST_MAX_FILE_BYTES = 4 * 1024 * 1024;
  const FAVORITE_FOLDER_MAX_ITEMS = 1000;
  const FAVORITE_COLLECTION_NAME_MAX = 8;
  const FAVORITE_COLLECTION_LIMIT = 30;
  const FAVORITE_COLLECTION_MAX_VOLUMES = 10;
  const FAVORITE_COLLECTION_MAX_TRACKS = 10000;
  const FAVORITE_IMPORTED_TRACK_LIMIT = 1000;
  const ACCOUNT_MID_RE = /^[1-9]\d{0,19}$/;

  /** Public account metadata snapshot; these are seeded as disabled priority accounts. */
  const BUILT_IN_PRIORITY_ACCOUNTS = Object.freeze(
    [
      {
        mid: '486906719',
        name: '索尼音乐中国',
        face: 'https://i2.hdslb.com/bfs/face/6bc95d0670863d36bf9167a37b825c39ce258506.jpg',
        fans: 970240,
        archiveCount: 267838,
        enabled: false,
      },
      {
        mid: '669334488',
        name: '环球音乐中国',
        face: 'https://i0.hdslb.com/bfs/face/11ad74a0cf807b9896656ef9987e1b833aa11f8a.jpg',
        fans: 459378,
        archiveCount: 181370,
        enabled: false,
      },
      {
        mid: '402585256',
        name: '华纳音乐国际',
        face: 'https://i1.hdslb.com/bfs/face/00e0f45084c0c84b8e07247046d6daaa1a3f14a4.jpg',
        fans: 362573,
        archiveCount: 72533,
        enabled: false,
      },
      {
        mid: '37791459',
        name: '太合音乐',
        face: 'https://i0.hdslb.com/bfs/face/0bafd95207199f8b76505208c1bf65ac7e57db7e.jpg',
        fans: 71289,
        archiveCount: 8268,
        enabled: false,
      },
      {
        mid: '1074051227',
        name: 'avex爱贝克思',
        face: 'https://i2.hdslb.com/bfs/face/f68c094dae009503060beaacd417d9a902526d96.jpg',
        fans: 32354,
        archiveCount: 4360,
        enabled: false,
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

  function createPlaylistDocument(tracks, name) {
    const clean = uniqueTracks(tracks).slice(0, PLAYLIST_MAX_TRACKS);
    return {
      format: PLAYLIST_FORMAT,
      version: PLAYLIST_VERSION,
      app: 'BiliTune',
      name: cleanString(name, 60) || '我的收藏',
      exportedAt: new Date().toISOString(),
      trackCount: clean.length,
      tracks: clean,
    };
  }

  /**
   * Read a shared playlist file. The canonical format is our JSON document; a plain
   * array of track objects is also accepted for hand-made lists. Invalid entries and
   * duplicate BV ids are counted and skipped, never merged as broken tracks.
   */
  function parsePlaylistDocument(text) {
    let data;
    try {
      data = JSON.parse(String(text == null ? '' : text).replace(/^\uFEFF/, ''));
    } catch {
      return { ok: false, error: '这不是有效的 JSON 文件。' };
    }
    let rawTracks = null;
    if (Array.isArray(data)) rawTracks = data;
    else if (
      data &&
      typeof data === 'object' &&
      data.format === PLAYLIST_FORMAT &&
      Array.isArray(data.tracks)
    ) {
      rawTracks = data.tracks;
    }
    if (!rawTracks) {
      return {
        ok: false,
        error: '这不是 BiliTune 歌单文件。请选择从“我的收藏”导出的 JSON 文件。',
      };
    }
    const tracks = [];
    const seen = new Set();
    let invalidCount = 0;
    let duplicateCount = 0;
    let overflowCount = 0;
    for (const raw of rawTracks) {
      const track = normalizeTrack(raw);
      if (!track) {
        invalidCount += 1;
        continue;
      }
      if (seen.has(track.bvid)) {
        duplicateCount += 1;
        continue;
      }
      if (tracks.length >= PLAYLIST_MAX_TRACKS) {
        overflowCount += 1;
        continue;
      }
      seen.add(track.bvid);
      tracks.push(track);
    }
    return {
      ok: true,
      name:
        data && typeof data === 'object' && !Array.isArray(data)
          ? cleanString(data.name, 60)
          : '',
      version:
        data && typeof data === 'object' && !Array.isArray(data)
          ? Number(data.version) || 0
          : 0,
      tracks,
      invalidCount,
      duplicateCount,
      overflowCount,
    };
  }

  /** Non-destructive merge: existing favourites and their order are always kept. */
  function mergePlaylistTracks(existing, incoming, limit = PLAYLIST_MAX_TRACKS) {
    const max = Math.max(1, Math.floor(Number(limit) || PLAYLIST_MAX_TRACKS));
    const favorites = uniqueTracks(existing).slice(0, max);
    const seen = new Set(favorites.map((track) => track.bvid));
    let added = 0;
    let duplicateCount = 0;
    let invalidCount = 0;
    let overflowCount = 0;
    if (Array.isArray(incoming)) {
      for (const raw of incoming) {
        const track = normalizeTrack(raw);
        if (!track) {
          invalidCount += 1;
          continue;
        }
        if (seen.has(track.bvid)) {
          duplicateCount += 1;
          continue;
        }
        if (favorites.length >= max) {
          overflowCount += 1;
          continue;
        }
        favorites.push(track);
        seen.add(track.bvid);
        added += 1;
      }
    }
    return { favorites, added, duplicateCount, invalidCount, overflowCount };
  }

  function favoriteFolderTitle(name, volume = 1) {
    const clean = cleanString(name, FAVORITE_COLLECTION_NAME_MAX);
    const vol = Math.max(1, Math.min(999, Math.floor(Number(volume) || 1)));
    return `BiliTune-${clean}-${String(vol).padStart(2, '0')}`;
  }

  function parseFavoriteFolderTitle(title) {
    const match = String(title == null ? '' : title).match(/^BiliTune-(.+)-(\d{1,3})$/);
    if (!match) return null;
    const name = cleanString(match[1], FAVORITE_COLLECTION_NAME_MAX);
    const volume = Number(match[2]);
    if (!name || !Number.isFinite(volume) || volume < 1) return null;
    return { name, volume };
  }

  /** Old experimental folders used "BiliTune 01"; they are migrated to the new pattern. */
  function parseLegacyFavoriteFolderTitle(title) {
    const match = String(title == null ? '' : title).match(/^BiliTune\s+(\d{1,3})$/);
    return match ? { volume: Number(match[1]) } : null;
  }

  function validateFavoriteCollectionName(value) {
    const name = cleanString(value, 60);
    if (!name) return { ok: false, error: '请输入收藏夹名称。' };
    if (Array.from(name).length > FAVORITE_COLLECTION_NAME_MAX) {
      return {
        ok: false,
        error: `收藏夹名称最多 ${FAVORITE_COLLECTION_NAME_MAX} 个字（B 站收藏夹标题上限 20 字）。`,
      };
    }
    return { ok: true, name };
  }

  function normalizeFavoriteFolder(folder) {
    if (!folder || typeof folder !== 'object') return null;
    const id = String(folder.id == null ? '' : folder.id).trim();
    if (!/^[1-9]\d{0,19}$/.test(id)) return null;
    const volume = Math.max(1, Math.min(999, Math.floor(Number(folder.volume) || 1)));
    return {
      id,
      fid: cleanString(folder.fid == null ? '' : String(folder.fid), 30),
      title: cleanString(folder.title, 80),
      volume,
      mediaCount: Math.max(0, Math.floor(Number(folder.mediaCount) || 0)),
    };
  }

  function normalizeFavoriteRemote(raw) {
    if (!raw || typeof raw !== 'object') return { mid: null, folders: [] };
    const midValue = String(raw.mid == null ? '' : raw.mid).trim();
    const folders = [];
    const seen = new Set();
    for (const item of Array.isArray(raw.folders) ? raw.folders : []) {
      const folder = normalizeFavoriteFolder(item);
      if (!folder || seen.has(folder.id)) continue;
      seen.add(folder.id);
      folders.push(folder);
      if (folders.length >= FAVORITE_COLLECTION_MAX_VOLUMES) break;
    }
    return {
      mid: /^\d{1,20}$/.test(midValue) ? midValue : null,
      folders: folders.sort((left, right) => left.volume - right.volume),
    };
  }

  function normalizeFavoriteSource(raw) {
    if (!raw || typeof raw !== 'object') return null;
    return {
      kind: raw.kind === 'file' ? 'file' : 'bilibili',
      url: cleanString(raw.url, 400),
      mid: cleanString(raw.mid == null ? '' : String(raw.mid), 30),
      mediaId: cleanString(raw.mediaId == null ? '' : String(raw.mediaId), 30),
      folderTitle: cleanString(raw.folderTitle || raw.title, 80),
      ownerName: cleanString(raw.ownerName, 60),
      importedAt: Math.max(0, Math.floor(Number(raw.importedAt) || 0)),
    };
  }

  function defaultFavoriteCollection(tracks) {
    return {
      id: 'default',
      name: '我的收藏',
      kind: 'managed',
      tracks: uniqueTracks(tracks).slice(0, FAVORITE_COLLECTION_MAX_TRACKS),
      remote: { mid: null, folders: [] },
      source: null,
    };
  }

  /** New schema uses favourited collections; legacy flat `favorites` migrates into the default. */
  function normalizeFavoriteCollections(input, legacyFavorites) {
    const out = [];
    const seenIds = new Set();
    const seenNames = new Set();
    for (const raw of Array.isArray(input) ? input : []) {
      if (!raw || typeof raw !== 'object') continue;
      const id = cleanString(raw.id, 64);
      if (!/^[A-Za-z0-9_-]{1,64}$/.test(id) || seenIds.has(id)) continue;
      const kind = raw.kind === 'imported' ? 'imported' : 'managed';
      const name =
        kind === 'managed'
          ? cleanString(raw.name, FAVORITE_COLLECTION_NAME_MAX)
          : cleanString(raw.name, 60);
      if (!name) continue;
      const nameKey = name.toLowerCase();
      if (seenNames.has(nameKey)) continue;
      const limit =
        kind === 'imported' ? FAVORITE_IMPORTED_TRACK_LIMIT : FAVORITE_COLLECTION_MAX_TRACKS;
      out.push({
        id,
        name,
        kind,
        tracks: uniqueTracks(raw.tracks).slice(0, limit),
        remote: kind === 'managed' ? normalizeFavoriteRemote(raw.remote) : { mid: null, folders: [] },
        source: kind === 'imported' ? normalizeFavoriteSource(raw.source) : null,
      });
      seenIds.add(id);
      seenNames.add(nameKey);
      if (out.length >= FAVORITE_COLLECTION_LIMIT) break;
    }
    if (!out.length) out.push(defaultFavoriteCollection(legacyFavorites));
    return out;
  }

  /**
   * Parse the share links Bilibili gives for a favourite folder:
   *   https://space.bilibili.com/<mid>/favlist?fid=<fid>&ftype=create
   * A directly pasted numeric media id is also accepted.
   */
  function parseFavoriteFolderUrl(value) {
    const text = typeof value === 'string' ? value.trim() : '';
    if (!text) return null;
    if (/^[1-9]\d{5,19}$/.test(text)) return { mid: null, fid: null, mediaId: text };
    try {
      let candidate = text;
      if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(candidate)) candidate = `https://${candidate}`;
      const url = new URL(candidate);
      const host = url.hostname.toLowerCase();
      if (host === 'space.bilibili.com') {
        const owner = url.pathname.match(/^\/([1-9]\d{0,19})(?:\/|$)/);
        if (!owner) return null;
        const fid = url.searchParams.get('fid');
        const mediaId = url.searchParams.get('media_id') || url.searchParams.get('id');
        if (fid && /^[1-9]\d{0,19}$/.test(fid)) {
          return { mid: owner[1], fid, mediaId: null };
        }
        if (mediaId && /^[1-9]\d{0,19}$/.test(mediaId)) {
          return { mid: owner[1], fid: null, mediaId };
        }
        return null;
      }
      if (host === 'www.bilibili.com' || host === 'bilibili.com') {
        const playlist = url.pathname.match(/^\/medialist\/play\/([1-9]\d{0,19})/i);
        if (playlist) return { mid: null, fid: null, mediaId: playlist[1] };
        const list = url.pathname.match(/^\/list\/ml([1-9]\d{0,19})/i);
        if (list) return { mid: null, fid: null, mediaId: list[1] };
      }
      return null;
    } catch {
      return null;
    }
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

  /**
   * Keep user order, drop duplicates/invalid entries, allow a larger saved list,
   * and enforce the per-search enable cap. If incoming state has too many enabled
   * accounts, the first five in user order stay enabled and the rest become disabled.
   */
  function normalizePriorityAccounts(list) {
    const out = [];
    const seen = new Set();
    let enabledCount = 0;
    if (!Array.isArray(list)) return out;
    for (const raw of list) {
      const account = normalizePriorityAccount(raw);
      if (!account || seen.has(account.mid)) continue;
      seen.add(account.mid);
      if (account.enabled) {
        if (enabledCount >= PRIORITY_ACCOUNT_LIMIT) account.enabled = false;
        else enabledCount += 1;
      }
      out.push(account);
      if (out.length >= PRIORITY_ACCOUNT_CONFIG_LIMIT) break;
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
   * One-time rollout of the built-in list. Until revision 2, built-ins were enabled by
   * default; revision 2 switches them off once and adds missing ones disabled. Later
   * user choices are untouched because the stored version is already current.
   */
  function applyPriorityAccountDefaults(list, version) {
    const accounts = normalizePriorityAccounts(list);
    const applied = Number(version);
    if (Number.isFinite(applied) && applied >= PRIORITY_DEFAULTS_VERSION) return accounts;
    for (const builtIn of builtInPriorityAccounts()) {
      const existing = accounts.find((account) => account.mid === builtIn.mid);
      if (existing) {
        existing.enabled = false;
        continue;
      }
      if (accounts.length >= PRIORITY_ACCOUNT_CONFIG_LIMIT) continue;
      accounts.push({ ...builtIn, enabled: false });
    }
    return accounts;
  }

  function normalizePriorityStats(raw) {
    const out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    let count = 0;
    for (const [mid, value] of Object.entries(raw)) {
      if (!ACCOUNT_MID_RE.test(mid) || !value || typeof value !== 'object') continue;
      const searches = Math.max(0, Math.floor(Number(value.searches) || 0));
      const plays = Math.max(0, Math.floor(Number(value.plays) || 0));
      if (searches === 0 && plays === 0) continue;
      out[mid] = {
        searches: Math.min(searches, 1000000000),
        plays: Math.min(plays, 1000000000),
      };
      count += 1;
      if (count >= PRIORITY_ACCOUNT_CONFIG_LIMIT) break;
    }
    return out;
  }

  /** Which priority account originally supplied a searched video. */
  function normalizePriorityAttribution(raw) {
    const out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    const entries = [];
    for (const [bvid, mid] of Object.entries(raw)) {
      const value = String(mid == null ? '' : mid);
      if (BVID_RE.test(bvid) && ACCOUNT_MID_RE.test(value)) entries.push([bvid, value]);
    }
    for (const [bvid, mid] of entries.slice(-PRIORITY_ATTRIBUTION_LIMIT)) out[bvid] = mid;
    return out;
  }

  function priorityUsage(stats, mid) {
    const entry = stats && typeof stats === 'object' ? stats[mid] : null;
    return {
      searches: Math.max(0, Math.floor(Number(entry && entry.searches) || 0)),
      plays: Math.max(0, Math.floor(Number(entry && entry.plays) || 0)),
    };
  }

  /** Search hits but never played: offer to switch the priority account off. */
  function isPriorityAccountUnderused(account, stats) {
    if (!account || account.enabled === false) return false;
    const usage = priorityUsage(stats, account.mid);
    return usage.searches >= PRIORITY_USAGE_THRESHOLD && usage.plays === 0;
  }

  function normalizeRelevanceText(value) {
    return String(value == null ? '' : value)
      .normalize('NFKC')
      .toLowerCase()
      .replace(/[\s\u3000]+/g, ' ')
      .trim();
  }

  function compactRelevanceText(value) {
    return normalizeRelevanceText(value).replace(/[^\p{L}\p{N}#&]+/gu, '');
  }

  function relevanceTerms(query) {
    const normalized = normalizeRelevanceText(query);
    if (!normalized) return [];
    const terms = normalized
      .split(/[^\p{L}\p{N}#&]+/u)
      .map(compactRelevanceText)
      .filter(Boolean);
    return [...new Set(terms)];
  }

  function characterBigrams(text) {
    const chars = Array.from(text);
    const out = [];
    for (let index = 0; index < chars.length - 1; index += 1) {
      out.push(chars[index] + chars[index + 1]);
    }
    return out;
  }

  /**
   * A deliberately small relevance score: exact phrase > query terms in the title >
   * author/description hits, plus partial credit for overlapping character bigrams.
   * No extra network calls or heavy fuzzy matching.
   */
  function relevanceScore(query, track) {
    if (!track || typeof track !== 'object') return 0;
    const compactQuery = compactRelevanceText(query);
    const terms = relevanceTerms(query);
    if (!compactQuery || terms.length === 0) return 0;
    const title = compactRelevanceText(track.title);
    const author = compactRelevanceText(track.author);
    const description = compactRelevanceText(track.description);
    let score = 0;
    if (title === compactQuery) score += 40;
    else if (title.includes(compactQuery)) score += 22;
    if (title.startsWith(compactQuery)) score += 6;
    let titleHits = 0;
    for (const term of terms) {
      if (title.includes(term)) {
        titleHits += 1;
        score += 8;
        if (title.startsWith(term)) score += 2;
      }
      if (author.includes(term)) score += 3;
      if (description.includes(term)) score += 1;
    }
    if (terms.length > 1 && titleHits === terms.length) score += 5;
    const queryBigrams = new Set(characterBigrams(compactQuery));
    if (queryBigrams.size > 0) {
      let hits = 0;
      for (const bigram of new Set(characterBigrams(title))) {
        if (queryBigrams.has(bigram)) hits += 1;
      }
      score += Math.min(12, Math.round((hits / queryBigrams.size) * 12));
    }
    return score;
  }

  function sortTracksByRelevance(tracks, query) {
    if (!Array.isArray(tracks)) return [];
    return tracks
      .map((track, index) => ({ track, index, score: relevanceScore(query, track) }))
      .sort((left, right) => right.score - left.score || left.index - right.index)
      .map((entry) => entry.track);
  }

  function logEngagement(value) {
    return Math.log10(1 + Math.max(0, Number(value) || 0));
  }

  /**
   * Composite "综合排序": normalized similarity, log-scaled plays and log-scaled
   * favourites. Every dimension is normalized to 0–1 within the supplied candidate
   * pool; equal scores fall back to similarity, then the original order. Very short
   * videos are kept but their final score is heavily discounted.
   */
  function rankTracksByWeightedScore(tracks, query, weights = GLOBAL_RANK_WEIGHTS) {
    if (!Array.isArray(tracks)) return [];
    const activeWeights =
      weights && typeof weights === 'object' ? weights : GLOBAL_RANK_WEIGHTS;
    const list = tracks.map((track, index) => ({
      track,
      index,
      similarity: relevanceScore(query, track),
      plays: logEngagement(track && track.viewCount),
      favorites: logEngagement(track && track.favoriteCount),
    }));
    const maxSimilarity = Math.max(0, ...list.map((entry) => entry.similarity));
    const maxPlays = Math.max(0, ...list.map((entry) => entry.plays));
    const maxFavorites = Math.max(0, ...list.map((entry) => entry.favorites));
    for (const entry of list) {
      const similarity = maxSimilarity > 0 ? entry.similarity / maxSimilarity : 0;
      const plays = maxPlays > 0 ? entry.plays / maxPlays : 0;
      const favorites = maxFavorites > 0 ? entry.favorites / maxFavorites : 0;
      entry.score =
        (Number(activeWeights.similarity) || 0) * similarity +
        (Number(activeWeights.plays) || 0) * plays +
        (Number(activeWeights.favorites) || 0) * favorites;
      const duration = Number(entry.track && entry.track.durationSeconds) || 0;
      if (duration > 0 && duration < SHORT_VIDEO_THRESHOLD_SECONDS) {
        entry.score *= SHORT_VIDEO_SCORE_FACTOR;
      }
    }
    return list
      .sort(
        (left, right) =>
          right.score - left.score ||
          right.similarity - left.similarity ||
          left.index - right.index
      )
      .map((entry) => entry.track);
  }

  /** Merge candidates from several accounts under the selected sort, then let the caller cap them. */
  function rankPriorityCandidates(tracks, query, order) {
    const list = Array.isArray(tracks) ? tracks.slice() : [];
    if (order === 'totalrank') return sortTracksByRelevance(list, query);
    const valueOf =
      order === 'click'
        ? (track) => Number(track.viewCount) || 0
        : order === 'pubdate'
          ? (track) => Number(track.publishedAt) || 0
          : order === 'stow'
            ? (track) => Number(track.favoriteCount) || 0
            : null;
    if (!valueOf) return list;
    if (order === 'stow' && !list.some((track) => valueOf(track) > 0)) return list;
    return list
      .map((track, index) => ({ track, index, value: valueOf(track) }))
      .sort((left, right) => right.value - left.value || left.index - right.index)
      .map((entry) => entry.track);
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
    PRIORITY_ACCOUNT_CONFIG_LIMIT,
    PRIORITY_SEARCH_MODES,
    PRIORITY_DEFAULTS_VERSION,
    PRIORITY_DISPLAY_LIMIT,
    PRIORITY_USAGE_THRESHOLD,
    PRIORITY_ATTRIBUTION_LIMIT,
    GLOBAL_RANK_WEIGHTS,
    PRIORITY_ACCOUNT_RANK_WEIGHTS,
    SHORT_VIDEO_THRESHOLD_SECONDS,
    SHORT_VIDEO_SCORE_FACTOR,
    PLAYLIST_FORMAT,
    PLAYLIST_VERSION,
    PLAYLIST_MAX_TRACKS,
    PLAYLIST_MAX_FILE_BYTES,
    FAVORITE_FOLDER_MAX_ITEMS,
    FAVORITE_COLLECTION_NAME_MAX,
    FAVORITE_COLLECTION_LIMIT,
    FAVORITE_COLLECTION_MAX_VOLUMES,
    FAVORITE_COLLECTION_MAX_TRACKS,
    FAVORITE_IMPORTED_TRACK_LIMIT,
    BUILT_IN_PRIORITY_ACCOUNTS,
    clamp,
    cleanString,
    normalizeCover,
    parseDuration,
    formatTime,
    formatCount,
    normalizeTrack,
    uniqueTracks,
    createPlaylistDocument,
    parsePlaylistDocument,
    mergePlaylistTracks,
    favoriteFolderTitle,
    parseFavoriteFolderTitle,
    parseLegacyFavoriteFolderTitle,
    validateFavoriteCollectionName,
    normalizeFavoriteFolder,
    normalizeFavoriteRemote,
    normalizeFavoriteSource,
    defaultFavoriteCollection,
    normalizeFavoriteCollections,
    parseFavoriteFolderUrl,
    parseSpaceAccountId,
    normalizePriorityAccount,
    normalizePriorityAccounts,
    builtInPriorityAccounts,
    isBuiltInPriorityAccount,
    applyPriorityAccountDefaults,
    normalizePriorityStats,
    normalizePriorityAttribution,
    priorityUsage,
    isPriorityAccountUnderused,
    relevanceScore,
    sortTracksByRelevance,
    rankTracksByWeightedScore,
    rankPriorityCandidates,
    extractBvid,
    cycleRepeat,
    nextIndex,
    prevIndex,
  };
});
