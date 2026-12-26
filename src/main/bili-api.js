'use strict';

const { createHash } = require('node:crypto');
const {
  cleanString,
  normalizeCover,
  normalizePriorityAccount,
  normalizeTrack,
  parseDuration,
} = require('../shared/player-core');

const SEARCH_ENDPOINT = 'https://api.bilibili.com/x/web-interface/search/type';
const VIDEO_ENDPOINT = 'https://api.bilibili.com/x/web-interface/view';
const NAV_ENDPOINT = 'https://api.bilibili.com/x/web-interface/nav';
const CARD_ENDPOINT = 'https://api.bilibili.com/x/web-interface/card';
const SPACE_SEARCH_ENDPOINT = 'https://api.bilibili.com/x/space/wbi/arc/search';
const ORDER_VALUES = new Set(['totalrank', 'click', 'pubdate', 'stow']);
const SPACE_ORDER_VALUES = new Set(['click', 'pubdate', 'stow']);
const DURATION_VALUES = new Set(['all', '1', '2', '3', '4']);
const PAGE_SIZE = 30;
const CACHE_TTL_MS = 25000;
const SPACE_PAGE_SIZE = 20;
const SPACE_ACCOUNT_LIMIT = 5;
const SPACE_CACHE_TTL_MS = 5 * 60 * 1000;
const WBI_CACHE_TTL_MS = 20 * 60 * 1000;
const WBI_MIXIN_TABLE = [
  46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35,
  27, 43, 5, 49, 33, 9, 42, 19, 29, 28, 14, 39, 12, 38, 41, 13,
  37, 48, 7, 16, 24, 55, 40, 61, 26, 17, 0, 1, 60, 51, 30, 4,
  22, 25, 54, 21, 56, 59, 6, 63, 57, 62, 11, 36, 20, 34, 44, 52,
];
const SPACE_LOCALE_JSON = JSON.stringify({
  c_locale: { language: 'zh', script: 'Hans' },
  always_translate: false,
});
const SPACE_DEVICE_JSON = JSON.stringify({
  platform: 'web',
  device: 'pc',
  spmid: '333.1387',
  mobi_app: 'web_cn',
});

const NAMED_ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  ndash: '–', mdash: '—', hellip: '…', middot: '·', laquo: '«', raquo: '»',
  copy: '©', reg: '®', trade: '™', emsp: ' ', ensp: ' ', thinsp: ' ',
  times: '×', divide: '÷', deg: '°', zwj: '', zwnj: '', shy: '',
  ldquo: '“', rdquo: '”', lsquo: '‘', rsquo: '’',
};

class BiliApiError extends Error {
  constructor(message, code) {
    super(message);
    this.name = 'BiliApiError';
    this.code = code || 'BILI_ERROR';
  }
}

function decodeEntities(value) {
  return String(value == null ? '' : value).replace(
    /&(#x?[0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]+);/g,
    (match, entity) => {
      if (entity[0] === '#') {
        const isHex = entity[1] === 'x' || entity[1] === 'X';
        const number = Number.parseInt(entity.slice(isHex ? 2 : 1), isHex ? 16 : 10);
        if (!Number.isFinite(number) || number <= 0 || number > 0x10ffff) return match;
        try {
          return String.fromCodePoint(number);
        } catch {
          return match;
        }
      }
      return Object.prototype.hasOwnProperty.call(NAMED_ENTITIES, entity)
        ? NAMED_ENTITIES[entity]
        : match;
    }
  );
}

/** Bilibili search highlights use <em class="keyword">; strip markup and decode entities. */
function cleanHtmlText(value) {
  return cleanString(decodeEntities(String(value == null ? '' : value).replace(/<[^>]*>/g, '')), 600);
}

function sizedCover(rawPic, suffix) {
  const cover = normalizeCover(rawPic);
  if (!cover) return '';
  try {
    const url = new URL(cover);
    url.pathname = url.pathname.replace(/@[^/]*$/, '') + suffix;
    return url.href;
  } catch {
    return cover;
  }
}

function normalizeSearchItem(item) {
  if (!item || typeof item !== 'object') return null;
  // Search results occasionally contain advertisements and live rooms; both are noise here.
  if (item.is_union_video || item.is_live_room || item.goto === 'live') return null;
  return normalizeTrack({
    bvid: item.bvid,
    title: cleanHtmlText(item.title),
    author: cleanHtmlText(item.author),
    cover: sizedCover(item.pic, '@672w_378h_1c.webp'),
    durationSeconds: parseDuration(item.duration),
    viewCount: item.play,
    favoriteCount: item.favorites,
    description: cleanHtmlText(item.description),
    publishedAt: item.pubdate,
  });
}

function normalizeVideoPayload(data) {
  if (!data || typeof data !== 'object') return null;
  return normalizeTrack({
    bvid: data.bvid,
    title: cleanHtmlText(data.title),
    author: cleanHtmlText(data.owner && data.owner.name),
    cover: sizedCover(data.pic, '@960w_540h_1c.webp'),
    durationSeconds: Number(data.duration) || 0,
    viewCount: data.stat && data.stat.view,
    favoriteCount: data.stat && data.stat.favorite,
    description: cleanHtmlText(data.desc),
    publishedAt: data.pubdate,
  });
}

function normalizeFavoriteFolderRecord(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const id = String(raw.id == null ? '' : raw.id).trim();
  if (!/^[1-9]\d{0,19}$/.test(id)) return null;
  const title = cleanString(raw.title || raw.name, 80);
  if (!title) return null;
  return {
    id,
    fid: cleanString(raw.fid == null ? '' : String(raw.fid), 30),
    mid: cleanString(raw.mid == null ? '' : String(raw.mid), 30),
    title,
    attr: Number(raw.attr) || 0,
    mediaCount: Math.max(0, Math.floor(Number(raw.media_count) || 0)),
    favState: Number(raw.fav_state) || 0,
    isDefault: Boolean(Number(raw.is_default_folder) || 0),
    ownerName: cleanString(raw.upper && raw.upper.name, 60),
  };
}

function normalizeFavoriteMedia(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const bvid = raw.bvid || raw.bv_id || '';
  const count = raw.cnt_info && typeof raw.cnt_info === 'object' ? raw.cnt_info : {};
  return normalizeTrack({
    bvid,
    title: cleanHtmlText(raw.title),
    author: cleanHtmlText(raw.upper && raw.upper.name),
    cover: sizedCover(raw.cover, '@672w_378h_1c.webp'),
    durationSeconds: Number(raw.duration) || 0,
    viewCount: count.play || 0,
    favoriteCount: count.collect || 0,
    description: cleanHtmlText(raw.intro),
    publishedAt: raw.pubtime,
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/* --------------------------- Priority UP search --------------------------- */

function getWbiMixinKey(imgUrl, subUrl) {
  const raw = [imgUrl, subUrl]
    .map((value) => {
      const file = String(value || '').split('/').pop() || '';
      const dot = file.lastIndexOf('.');
      return dot >= 0 ? file.slice(0, dot) : file;
    })
    .join('');
  return WBI_MIXIN_TABLE.map((index) => raw[index] || '').join('').slice(0, 32);
}

/** WBI signing: sort params, strip the four forbidden characters, md5(query + mixinKey). */
function signWbiParams(params, mixinKey, wts) {
  const timestamp = wts || Math.floor(Date.now() / 1000);
  const all = { ...params, wts: String(timestamp) };
  const query = Object.keys(all)
    .sort()
    .map(
      (key) =>
        `${encodeURIComponent(key)}=${encodeURIComponent(
          String(all[key]).replace(/[!'()*]/g, '')
        )}`
    )
    .join('&');
  const w_rid = createHash('md5').update(query + mixinKey).digest('hex');
  return { query, w_rid, wts: timestamp };
}

/**
 * Bilibili's space search expects a compact browser fingerprint alongside WBI.
 * Empty mouse data plus plausible screen-ofsets is enough; this follows the same
 * approach as the public yt-dlp Bilibili extractor.
 */
function createSpaceDmParams(random = Math.random) {
  const randInt = (n) => Math.floor(random() * n);
  const dimensions = [
    [1920, 1080],
    [1366, 768],
    [1536, 864],
    [1280, 720],
    [2560, 1440],
    [1440, 900],
    [1600, 900],
  ];
  const [width, height] = dimensions[randInt(dimensions.length)];
  const whRnd = randInt(114);
  const wh = [2 * width + 2 * height + 3 * whRnd, 4 * width - height + whRnd, whRnd];
  const scrollTop = randInt(101);
  const scrollLeft = 0;
  const ofRnd = randInt(514);
  const of = [
    3 * scrollTop + 2 * scrollLeft + ofRnd,
    4 * scrollTop - 4 * scrollLeft + 2 * ofRnd,
    ofRnd,
  ];
  const printable = (length) => {
    let text = '';
    for (let i = 0; i < length; i += 1) text += String.fromCharCode(32 + randInt(95));
    return text;
  };
  const imgStr = Buffer.from(printable(16 + randInt(49)), 'utf8')
    .toString('base64')
    .replace(/=+$/, '');
  const coverStr = Buffer.from(printable(32 + randInt(97)), 'utf8')
    .toString('base64')
    .slice(0, -2);
  return {
    dm_img_list: '[]',
    dm_img_str: imgStr,
    dm_cover_img_str: coverStr,
    dm_img_inter: JSON.stringify({ ds: [], wh, of }),
  };
}

function mapSpaceOrder(order) {
  return SPACE_ORDER_VALUES.has(order) ? order : 'pubdate';
}

function matchesSpaceDuration(seconds, duration) {
  if (duration === 'all' || !DURATION_VALUES.has(String(duration))) return true;
  const value = Number(seconds) || 0;
  if (value <= 0) return false;
  if (duration === '1') return value <= 600;
  if (duration === '2') return value > 600 && value <= 1800;
  if (duration === '3') return value > 1800 && value <= 3600;
  return value > 3600;
}

function normalizeSpaceItem(item, fallbackAuthor) {
  if (!item || typeof item !== 'object') return null;
  return normalizeTrack({
    bvid: item.bvid,
    title: cleanHtmlText(item.title),
    author: cleanHtmlText(item.author) || cleanString(fallbackAuthor, 100),
    cover: sizedCover(item.pic, '@672w_378h_1c.webp'),
    durationSeconds: parseDuration(item.length),
    viewCount: item.play,
    favoriteCount: item.favorites || item.favorite || 0,
    description: cleanHtmlText(item.description),
    publishedAt: item.created,
  });
}

function normalizeSpaceSearchPayload(payload, options = {}) {
  const data = payload && payload.data && typeof payload.data === 'object' ? payload.data : {};
  const page = data.page && typeof data.page === 'object' ? data.page : {};
  const duration = DURATION_VALUES.has(String(options.duration))
    ? String(options.duration)
    : 'all';
  const items = [];
  const seen = new Set();
  const list = data.list && Array.isArray(data.list.vlist) ? data.list.vlist : [];
  for (const raw of list) {
    const track = normalizeSpaceItem(raw, options.fallbackAuthor);
    if (!track || seen.has(track.bvid)) continue;
    if (!matchesSpaceDuration(track.durationSeconds, duration)) continue;
    seen.add(track.bvid);
    items.push(track);
  }
  return {
    total: Math.max(0, Math.floor(Number(page.count) || 0)),
    page: Math.max(1, Math.floor(Number(page.pn) || options.page || 1)),
    pageSize: Math.max(1, Math.floor(Number(page.ps) || options.pageSize || SPACE_PAGE_SIZE)),
    items,
  };
}

class BiliApi {
  constructor(session) {
    this.session = session;
    this.searchCache = new Map();
    this.spaceCache = new Map();
    this._wbiCache = null;
    this.pageFetch = null;
  }

  /** The space-search endpoint is blocked in Electron's net.fetch; the main process
   * injects a fetch that runs inside the embedded Bilibili page instead. */
  setPageFetch(fetcher) {
    this.pageFetch = typeof fetcher === 'function' ? fetcher : null;
  }

  async _request(url, options) {
    const retries = options && Number.isInteger(options.retries) ? options.retries : 1;
    const timeoutMs =
      options && Number.isFinite(options.timeoutMs) ? options.timeoutMs : 15000;
    let lastError = null;
    for (let attempt = 0; attempt <= retries; attempt += 1) {
      try {
        const response = await this.session.fetch(url, {
          method: 'GET',
          credentials: 'include',
          headers: {
            Referer: 'https://www.bilibili.com/',
            Accept: 'application/json, text/plain, */*',
            'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.6',
          },
          signal: AbortSignal.timeout(timeoutMs),
        });
        const text = await response.text();
        let payload = null;
        try {
          payload = JSON.parse(text);
        } catch {
          payload = null;
        }
        if (
          response.status === 412 ||
          (payload && (payload.code === -412 || payload.code === -403))
        ) {
          throw new BiliApiError(
            'B 站暂时限制了请求，请稍后再试；也可以切到“B 站浏览器”完成页面验证。',
            'RATE_LIMITED'
          );
        }
        if (!payload) {
          throw new BiliApiError(`B 站返回了无法识别的数据（HTTP ${response.status}）。`, 'BAD_RESPONSE');
        }
        return payload;
      } catch (error) {
        lastError =
          error instanceof BiliApiError
            ? error
            : new BiliApiError(
                /abort|timeout|timed out/i.test(String(error && error.message))
                  ? '连接 B 站超时，请检查网络后重试。'
                  : '网络连接失败，请检查网络后重试。',
                'NETWORK'
              );
        const retryable = lastError.code === 'RATE_LIMITED' || lastError.code === 'NETWORK';
        if (attempt < retries && retryable) {
          await sleep(900);
          continue;
        }
        throw lastError;
      }
    }
    throw lastError || new BiliApiError('请求失败', 'NETWORK');
  }

  async search(params) {
    const input = params && typeof params === 'object' ? params : {};
    const keyword = cleanString(input.keyword, 80);
    if (!keyword) throw new BiliApiError('请输入要搜索的歌曲、歌手或视频。', 'EMPTY_QUERY');
    const page = Math.min(50, Math.max(1, Number.isInteger(Number(input.page)) ? Number(input.page) : 1));
    const order = ORDER_VALUES.has(input.order) ? input.order : 'totalrank';
    const duration = DURATION_VALUES.has(String(input.duration)) ? String(input.duration) : 'all';
    const cacheKey = [keyword, page, order, duration].join('\u0001');
    const cached = this.searchCache.get(cacheKey);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.value;

    const query = new URLSearchParams({
      search_type: 'video',
      keyword,
      page: String(page),
      page_size: String(PAGE_SIZE),
      order,
    });
    if (duration !== 'all') query.set('duration', duration);

    const payload = await this._request(`${SEARCH_ENDPOINT}?${query.toString()}`);
    if (payload.code !== 0) {
      throw new BiliApiError(
        payload.message ? `B 站搜索失败：${payload.message}` : 'B 站搜索失败，请稍后重试。',
        `BILI_${payload.code}`
      );
    }
    const data = payload.data && typeof payload.data === 'object' ? payload.data : {};
    const seen = new Set();
    const items = [];
    for (const raw of Array.isArray(data.result) ? data.result : []) {
      const track = normalizeSearchItem(raw);
      if (!track || seen.has(track.bvid)) continue;
      seen.add(track.bvid);
      items.push(track);
    }
    const value = {
      keyword,
      page: Number(data.page) || page,
      pageSize: Number(data.pagesize) || PAGE_SIZE,
      total: Number(data.numResults) || items.length,
      totalPages: Math.min(50, Math.max(1, Number(data.numPages) || 1)),
      order,
      duration,
      items,
    };
    this.searchCache.set(cacheKey, { at: Date.now(), value });
    if (this.searchCache.size > 36) {
      this.searchCache.delete(this.searchCache.keys().next().value);
    }
    return value;
  }

  async getVideo(bvid) {
    if (typeof bvid !== 'string' || !/^BV[0-9A-Za-z]{10}$/.test(bvid)) {
      throw new BiliApiError('视频编号无效。', 'BAD_BVID');
    }
    const payload = await this._request(`${VIDEO_ENDPOINT}?bvid=${encodeURIComponent(bvid)}`);
    if (payload.code !== 0) {
      throw new BiliApiError(
        payload.message ? `无法读取视频信息：${payload.message}` : '无法读取视频信息。',
        `BILI_${payload.code}`
      );
    }
    const track = normalizeVideoPayload(payload.data);
    if (!track) throw new BiliApiError('视频信息为空。', 'EMPTY_VIDEO');
    return track;
  }

  _favoriteError(payload, status, fallback) {
    const code = payload && Number.isFinite(Number(payload.code)) ? Number(payload.code) : null;
    if (code === -101) {
      return new BiliApiError('请先登录 B 站账号，再使用收藏夹同步。', 'LOGIN_REQUIRED');
    }
    if (code === -111) {
      return new BiliApiError('B 站登录校验已失效，请重新登录后再试。', 'CSRF_INVALID');
    }
    if (status === 412 || code === 412 || code === -412 || code === -799) {
      return new BiliApiError(
        'B 站暂时限制了收藏夹操作，请稍后再试；也可以切到“B 站浏览器”完成页面验证。',
        'RATE_LIMITED'
      );
    }
    const message = cleanString(payload && payload.message, 140) || fallback || 'B 站收藏夹操作失败。';
    return new BiliApiError(message, code == null ? 'FAVORITE_ERROR' : `BILI_${code}`);
  }

  async _favoriteRead(url) {
    const payload = await this._request(url);
    if (payload && payload.code === 0) return payload;
    throw this._favoriteError(payload, 0, '无法读取 B 站收藏夹。');
  }

  async _pageJson(url, options) {
    if (typeof this.pageFetch !== 'function') {
      throw new BiliApiError(
        'B 站收藏夹服务尚未就绪，请重启应用后再试。',
        'FAVORITE_CONTEXT'
      );
    }
    let raw;
    try {
      raw = await this.pageFetch(url, options);
    } catch (error) {
      throw new BiliApiError(
        '无法通过内嵌 B 站页面执行收藏夹操作，请稍后重试或重新登录。',
        'FAVORITE_CONTEXT'
      );
    }
    if (raw && raw.error) {
      throw new BiliApiError(`B 站页面请求失败：${cleanString(raw.error, 100)}`, 'FAVORITE_CONTEXT');
    }
    let payload = null;
    try {
      payload = JSON.parse(String((raw && raw.text) || ''));
    } catch {
      payload = null;
    }
    if (!payload) {
      throw new BiliApiError(
        `B 站返回了无法识别的数据（HTTP ${Number(raw && raw.status) || 0}）。`,
        'BAD_RESPONSE'
      );
    }
    if (payload.code === 0) return payload;
    throw this._favoriteError(payload, Number(raw && raw.status) || 0);
  }

  async _getCsrfToken() {
    const cookies = await this.session.cookies.get({ name: 'bili_jct' });
    const token = cookies && cookies[0] && cookies[0].value;
    if (!token) {
      throw new BiliApiError('请先登录 B 站账号，再使用收藏夹同步。', 'LOGIN_REQUIRED');
    }
    return token;
  }

  async _postFavoriteForm(url, params) {
    const csrf = await this._getCsrfToken();
    const body = new URLSearchParams({ ...(params || {}), csrf }).toString();
    return this._pageJson(url, {
      method: 'POST',
      contentType: 'application/x-www-form-urlencoded',
      body,
    });
  }

  async getFavoriteFolders(mid) {
    const uid = String(mid == null ? '' : mid).trim();
    if (!/^[1-9]\d{0,19}$/.test(uid)) throw new BiliApiError('账号 UID 无效。', 'BAD_MID');
    const payload = await this._favoriteRead(
      `https://api.bilibili.com/x/v3/fav/folder/created/list-all?up_mid=${uid}`
    );
    const list = payload.data && Array.isArray(payload.data.list) ? payload.data.list : [];
    return list.map(normalizeFavoriteFolderRecord).filter(Boolean);
  }

  async getFavoriteFolderInfo(mediaId) {
    const id = String(mediaId == null ? '' : mediaId).trim();
    if (!/^[1-9]\d{0,19}$/.test(id)) throw new BiliApiError('收藏夹编号无效。', 'BAD_FOLDER');
    const payload = await this._favoriteRead(
      `https://api.bilibili.com/x/v3/fav/folder/info?media_id=${id}`
    );
    const folder = normalizeFavoriteFolderRecord(payload.data);
    if (!folder) throw new BiliApiError('没有找到这个收藏夹。', 'FOLDER_NOT_FOUND');
    return folder;
  }

  async getFavoriteFolderItems(mediaId, options) {
    const id = String(mediaId == null ? '' : mediaId).trim();
    if (!/^[1-9]\d{0,19}$/.test(id)) throw new BiliApiError('收藏夹编号无效。', 'BAD_FOLDER');
    const maxItems = Math.max(1, Math.min(1000, Math.floor(Number(options && options.maxItems) || 1000)));
    const tracks = [];
    const seen = new Set();
    let info = null;
    let hasMore = true;
    let page = 1;
    while (hasMore && tracks.length < maxItems && page <= 60) {
      const url =
        `https://api.bilibili.com/x/v3/fav/resource/list?media_id=${id}` +
        `&pn=${page}&ps=20&keyword=&order=mtime&type=0&tid=0&platform=web`;
      const payload = await this._favoriteRead(url);
      const data = payload.data || {};
      if (data.info) info = data.info;
      const medias = Array.isArray(data.medias) ? data.medias : [];
      for (const item of medias) {
        const track = normalizeFavoriteMedia(item);
        if (!track || seen.has(track.bvid)) continue;
        seen.add(track.bvid);
        tracks.push(track);
        if (tracks.length >= maxItems) break;
      }
      hasMore = Boolean(data.has_more) && medias.length > 0;
      page += 1;
      if (hasMore && tracks.length < maxItems) await sleep(160);
    }
    const folder = info
      ? normalizeFavoriteFolderRecord({ ...info, media_count: info.media_count, title: info.title })
      : null;
    return { folder, tracks, mediaCount: Math.max(0, Number((info && info.media_count) || 0)), hasMore };
  }

  async createFavoriteFolder(title) {
    const clean = cleanString(title, 80);
    if (!clean) throw new BiliApiError('请输入收藏夹名称。', 'BAD_TITLE');
    if (Array.from(clean).length > 20) {
      throw new BiliApiError('B 站收藏夹名称最多 20 个字。', 'BAD_TITLE');
    }
    const payload = await this._postFavoriteForm(
      'https://api.bilibili.com/x/v3/fav/folder/add',
      { title: clean, privacy: '0' }
    );
    const folder = normalizeFavoriteFolderRecord(payload.data);
    if (!folder) throw new BiliApiError('收藏夹已创建，但没有返回收藏夹信息。', 'BAD_RESPONSE');
    return folder;
  }

  async renameFavoriteFolder(mediaId, title) {
    const id = String(mediaId == null ? '' : mediaId).trim();
    const clean = cleanString(title, 80);
    if (!/^[1-9]\d{0,19}$/.test(id)) throw new BiliApiError('收藏夹编号无效。', 'BAD_FOLDER');
    if (!clean) throw new BiliApiError('请输入收藏夹名称。', 'BAD_TITLE');
    if (Array.from(clean).length > 20) {
      throw new BiliApiError('B 站收藏夹名称最多 20 个字。', 'BAD_TITLE');
    }
    await this._postFavoriteForm('https://api.bilibili.com/x/v3/fav/folder/edit', {
      media_id: id,
      title: clean,
      intro: '',
      privacy: '0',
    });
    return { id, title: clean };
  }

  async favoriteVideo(payload) {
    const bvid = String(payload && payload.bvid == null ? '' : payload.bvid).trim();
    const folderId = String(payload && payload.folderId == null ? '' : payload.folderId).trim();
    if (!/^BV[0-9A-Za-z]{10}$/.test(bvid)) throw new BiliApiError('视频编号无效。', 'BAD_BVID');
    if (!/^[1-9]\d{0,19}$/.test(folderId)) {
      throw new BiliApiError('目标收藏夹无效。', 'BAD_FOLDER');
    }
    const videoPayload = await this._request(
      `${VIDEO_ENDPOINT}?bvid=${encodeURIComponent(bvid)}`
    );
    if (!videoPayload || videoPayload.code !== 0 || !videoPayload.data) {
      throw this._favoriteError(videoPayload, 0, '无法读取视频信息。');
    }
    const video = videoPayload.data;
    const aid = String(video.aid || '').trim();
    if (!/^[1-9]\d{0,19}$/.test(aid)) throw new BiliApiError('视频缺少 aid。', 'BAD_VIDEO');
    const copyright = Number(video.copyright) || 1;
    const maxCoins = copyright === 2 ? 1 : 2;
    const errors = [];
    try {
      await this._postFavoriteForm('https://api.bilibili.com/x/v3/fav/resource/deal', {
        rid: aid,
        type: '2',
        add_media_ids: folderId,
        del_media_ids: '',
        platform: 'web',
      });
    } catch (error) {
      throw new BiliApiError(
        `收藏到 B 站收藏夹失败：${error instanceof Error ? error.message : '未知错误'}`,
        (error && error.code) || 'FAVORITE_FAILED'
      );
    }

    let like = { status: 'skipped' };
    try {
      const state = await this._pageJson(
        `https://api.bilibili.com/x/web-interface/archive/has/like?aid=${aid}`
      );
      if (Number(state.data) === 1) {
        like = { status: 'already' };
      } else {
        await this._postFavoriteForm('https://api.bilibili.com/x/web-interface/archive/like', {
          aid,
          like: '1',
        });
        like = { status: 'done' };
      }
    } catch (error) {
      like = { status: 'failed', message: error.message, code: error.code };
      errors.push({ action: 'like', message: error.message, code: error.code });
    }

    let coin = { status: 'skipped', added: 0, before: 0, max: maxCoins };
    try {
      const state = await this._pageJson(
        `https://api.bilibili.com/x/web-interface/archive/coins?aid=${aid}`
      );
      const before = Number(state.data && state.data.multiply) || 0;
      const added = Math.max(0, maxCoins - before);
      if (added === 0) {
        coin = { status: 'already', added: 0, before, max: maxCoins };
      } else {
        await this._postFavoriteForm(
          'https://api.bilibili.com/x/web-interface/coin/add',
          { aid, multiply: String(added), select_like: '0' }
        );
        coin = { status: 'done', added, before, max: maxCoins };
      }
    } catch (error) {
      coin = {
        status: 'failed',
        added: 0,
        before: 0,
        max: maxCoins,
        message: error.message,
        code: error.code,
      };
      errors.push({ action: 'coin', message: error.message, code: error.code });
    }

    return {
      bvid,
      aid,
      folderId,
      copyright,
      maxCoins,
      favorite: { status: 'done' },
      like,
      coin,
      errors,
    };
  }

  async addFavoriteVideo(payload) {
    const bvid = String(payload && payload.bvid == null ? '' : payload.bvid).trim();
    const folderId = String(payload && payload.folderId == null ? '' : payload.folderId).trim();
    if (!/^BV[0-9A-Za-z]{10}$/.test(bvid)) throw new BiliApiError('视频编号无效。', 'BAD_BVID');
    if (!/^[1-9]\d{0,19}$/.test(folderId)) {
      throw new BiliApiError('目标收藏夹无效。', 'BAD_FOLDER');
    }
    const videoPayload = await this._request(
      `${VIDEO_ENDPOINT}?bvid=${encodeURIComponent(bvid)}`
    );
    if (!videoPayload || videoPayload.code !== 0 || !videoPayload.data) {
      throw this._favoriteError(videoPayload, 0, '无法读取视频信息。');
    }
    const aid = String(videoPayload.data.aid || '').trim();
    if (!/^[1-9]\d{0,19}$/.test(aid)) throw new BiliApiError('视频缺少 aid。', 'BAD_VIDEO');
    await this._postFavoriteForm('https://api.bilibili.com/x/v3/fav/resource/deal', {
      rid: aid,
      type: '2',
      add_media_ids: folderId,
      del_media_ids: '',
      platform: 'web',
    });
    return { bvid, aid, folderId, status: 'done' };
  }

  async unfavoriteVideo(payload) {
    const bvid = String(payload && payload.bvid == null ? '' : payload.bvid).trim();
    if (!/^BV[0-9A-Za-z]{10}$/.test(bvid)) throw new BiliApiError('视频编号无效。', 'BAD_BVID');
    const folderIds = Array.from(
      new Set(
        (Array.isArray(payload && payload.folderIds) ? payload.folderIds : [])
          .map((id) => String(id == null ? '' : id).trim())
          .filter((id) => /^[1-9]\d{0,19}$/.test(id))
      )
    );
    if (!folderIds.length) throw new BiliApiError('没有可移除的 B 站收藏夹。', 'BAD_FOLDER');
    const videoPayload = await this._request(
      `${VIDEO_ENDPOINT}?bvid=${encodeURIComponent(bvid)}`
    );
    if (!videoPayload || videoPayload.code !== 0 || !videoPayload.data) {
      throw this._favoriteError(videoPayload, 0, '无法读取视频信息。');
    }
    const aid = String(videoPayload.data.aid || '').trim();
    if (!/^[1-9]\d{0,19}$/.test(aid)) throw new BiliApiError('视频缺少 aid。', 'BAD_VIDEO');
    try {
      await this._postFavoriteForm('https://api.bilibili.com/x/v3/fav/resource/deal', {
        rid: aid,
        type: '2',
        add_media_ids: '',
        del_media_ids: folderIds.join(','),
        platform: 'web',
      });
    } catch (error) {
      throw new BiliApiError(
        `从 B 站收藏夹移除失败：${error instanceof Error ? error.message : '未知错误'}`,
        (error && error.code) || 'FAVORITE_FAILED'
      );
    }

    const errors = [];
    let like = { status: 'skipped' };
    try {
      const state = await this._pageJson(
        `https://api.bilibili.com/x/web-interface/archive/has/like?aid=${aid}`
      );
      if (Number(state.data) !== 1) {
        like = { status: 'not-liked' };
      } else {
        await this._postFavoriteForm('https://api.bilibili.com/x/web-interface/archive/like', {
          aid,
          like: '2',
        });
        like = { status: 'done' };
      }
    } catch (error) {
      like = { status: 'failed', message: error.message, code: error.code };
      errors.push({ action: 'like', message: error.message, code: error.code });
    }
    return {
      bvid,
      aid,
      folderIds,
      favorite: { status: 'done' },
      like,
      errors,
    };
  }

  async getAccount() {
    try {
      const cookies = await this.session.cookies.get({ name: 'SESSDATA' });
      if (!cookies || cookies.length === 0) return { loggedIn: false, checked: true };
      const payload = await this._request(NAV_ENDPOINT, { retries: 0 });
      if (payload.code === -101 || !payload.data || !payload.data.isLogin) {
        return { loggedIn: false, checked: true };
      }
      const data = payload.data;
      if (data.wbi_img) {
        const mixinKey = getWbiMixinKey(data.wbi_img.img_url, data.wbi_img.sub_url);
        if (mixinKey.length === 32) {
          this._wbiCache = { mixinKey, expiresAt: Date.now() + WBI_CACHE_TTL_MS };
        }
      }
      return {
        loggedIn: true,
        checked: true,
        mid: data.mid,
        uname: cleanString(data.uname, 60),
        face: normalizeCover(data.face),
        level: data.level_info && Number(data.level_info.current_level),
      };
    } catch (error) {
      return {
        loggedIn: false,
        checked: false,
        error: error instanceof Error ? error.message : '无法检查 B 站登录状态。',
      };
    }
  }

  async _getWbiMixinKey(force = false) {
    if (!force && this._wbiCache && Date.now() < this._wbiCache.expiresAt) {
      return this._wbiCache.mixinKey;
    }
    const payload = await this._request(NAV_ENDPOINT, { retries: 0 });
    const wbi = payload && payload.data && payload.data.wbi_img;
    const mixinKey = getWbiMixinKey(wbi && wbi.img_url, wbi && wbi.sub_url);
    if (mixinKey.length !== 32) {
      throw new BiliApiError('无法获取 B 站的 WBI 签名密钥，请稍后重试。', 'WBI_KEY_FAILED');
    }
    this._wbiCache = { mixinKey, expiresAt: Date.now() + WBI_CACHE_TTL_MS };
    return mixinKey;
  }

  async getAccountCard(mid) {
    const value = String(mid == null ? '' : mid).trim();
    if (!/^[1-9]\d{0,19}$/.test(value)) {
      throw new BiliApiError('请输入有效的 B 站 UID，例如 486906719。', 'BAD_MID');
    }
    const payload = await this._request(`${CARD_ENDPOINT}?mid=${value}`, {
      retries: 0,
      timeoutMs: 10000,
    });
    if (payload.code !== 0 || !payload.data || !payload.data.card) {
      const missing = payload.code === -404 || payload.code === 62002;
      throw new BiliApiError(
        missing
          ? '没有找到这个 B 站账号。'
          : payload.message
            ? `无法读取 B 站账号信息：${payload.message}`
            : '无法读取 B 站账号信息，请稍后重试。',
        missing ? 'ACCOUNT_NOT_FOUND' : `BILI_${payload.code}`
      );
    }
    const card = payload.data.card;
    const account = normalizePriorityAccount({
      mid: card.mid || value,
      name: card.name,
      face: card.face,
      fans: card.fans,
      archiveCount: payload.data.archive_count,
      enabled: true,
    });
    if (!account || account.mid !== value) {
      throw new BiliApiError('没有找到这个 B 站账号。', 'ACCOUNT_NOT_FOUND');
    }
    return account;
  }

  async _spaceSearchPage(options) {
    if (typeof this.pageFetch !== 'function') {
      throw new BiliApiError('账号内搜索服务尚未就绪，请重启应用后重试。', 'PRIORITY_UNAVAILABLE');
    }
    const mixinKey = await this._getWbiMixinKey();
    const params = {
      keyword: options.keyword,
      mid: options.mid,
      order: mapSpaceOrder(options.order),
      order_avoided: 'true',
      platform: 'web',
      pn: String(options.page),
      ps: String(options.pageSize),
      tid: '0',
      special_type: '',
      index: '0',
      web_location: '333.1387',
      'x-bili-locale-json': SPACE_LOCALE_JSON,
      'x-bili-device-req-json': SPACE_DEVICE_JSON,
      ...createSpaceDmParams(),
    };
    const signed = signWbiParams(params, mixinKey);
    const url = `${SPACE_SEARCH_ENDPOINT}?${signed.query}&w_rid=${signed.w_rid}`;
    let raw;
    try {
      raw = await this.pageFetch(url);
    } catch (error) {
      throw new BiliApiError('无法在 B 站页面里执行账号内搜索，请稍后重试。', 'PRIORITY_CONTEXT');
    }
    const status = Number(raw && raw.status) || 0;
    const text = raw && typeof raw.text === 'string' ? raw.text : '';
    let payload = null;
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
    const code =
      payload && Number.isFinite(Number(payload.code)) ? Number(payload.code) : null;
    if (code === 0) return payload;
    if (status === 412 || code === 412 || code === -799) {
      throw new BiliApiError(
        'B 站暂时限制了账号内搜索，请稍后重试；频繁搜索时更容易出现。',
        'PRIORITY_RATE_LIMITED'
      );
    }
    if (code === -352 || code === -403 || code === -101) {
      throw new BiliApiError(
        '账号内搜索需要有效的 B 站登录。请先在“B 站浏览器”登录或重新登录。',
        'LOGIN_REQUIRED'
      );
    }
    if (!payload) {
      const detail =
        raw && raw.error
          ? cleanString(String(raw.error), 80)
          : `HTTP ${status || '未知'}`;
      throw new BiliApiError(
        `B 站账号内搜索返回了无法识别的数据（${detail}）。`,
        'PRIORITY_BAD_RESPONSE'
      );
    }
    throw new BiliApiError(
      payload.message ? `B 站账号内搜索失败：${payload.message}` : 'B 站账号内搜索失败，请稍后重试。',
      `PRIORITY_${code}`
    );
  }

  async searchPriorityAccounts(params) {
    const input = params && typeof params === 'object' ? params : {};
    const keyword = cleanString(input.keyword, 80);
    if (!keyword) throw new BiliApiError('请输入要搜索的歌曲、歌手或视频。', 'EMPTY_QUERY');
    const order = ORDER_VALUES.has(input.order) ? input.order : 'totalrank';
    const duration = DURATION_VALUES.has(String(input.duration)) ? String(input.duration) : 'all';
    const page = Math.min(50, Math.max(1, Math.floor(Number(input.page) || 1)));
    const pageSize = Math.min(50, Math.max(1, Math.floor(Number(input.pageSize) || SPACE_PAGE_SIZE)));
    const accounts = [];
    const seenMids = new Set();
    for (const raw of Array.isArray(input.accounts) ? input.accounts : []) {
      const rawMid = raw && typeof raw === 'object' ? raw.mid : raw;
      const mid = String(rawMid == null ? '' : rawMid).trim();
      if (!/^[1-9]\d{0,19}$/.test(mid) || seenMids.has(mid)) continue;
      seenMids.add(mid);
      accounts.push({
        mid,
        name: raw && typeof raw === 'object' ? cleanString(raw.name, 60) : '',
      });
      if (accounts.length >= SPACE_ACCOUNT_LIMIT) break;
    }
    const base = {
      keyword,
      order,
      spaceOrder: mapSpaceOrder(order),
      duration,
      page,
      pageSize,
    };
    if (!accounts.length) {
      return { ...base, items: [], searched: 0, errors: [], origins: {}, matches: {} };
    }

    let hasLogin = true;
    try {
      const cookies = await this.session.cookies.get({ name: 'SESSDATA' });
      hasLogin = Array.isArray(cookies) && cookies.length > 0;
    } catch {
      hasLogin = false;
    }
    if (!hasLogin) {
      return {
        ...base,
        items: [],
        searched: 0,
        origins: {},
        matches: {},
        errors: accounts.map((account) => ({
          mid: account.mid,
          name: account.name || `UID ${account.mid}`,
          code: 'LOGIN_REQUIRED',
          message: '账号内搜索需要先登录 B 站。请到“B 站浏览器”登录后重试。',
        })),
      };
    }

    const items = [];
    const seenBvids = new Set();
    const origins = {};
    const matches = {};
    const errors = [];
    let searched = 0;
    for (let index = 0; index < accounts.length; index += 1) {
      const account = accounts[index];
      const cacheKey = [
        account.mid,
        keyword,
        order,
        duration,
        page,
        pageSize,
        'space-v1',
      ].join('\u0001');
      const cached = this.spaceCache.get(cacheKey);
      let result = null;
      if (cached && Date.now() - cached.at < SPACE_CACHE_TTL_MS) {
        result = cached.value;
      } else {
        try {
          const payload = await this._spaceSearchPage({
            mid: account.mid,
            keyword,
            order,
            page,
            pageSize,
          });
          result = normalizeSpaceSearchPayload(payload, {
            fallbackAuthor: account.name || `UID ${account.mid}`,
            duration,
            page,
            pageSize,
          });
          this.spaceCache.set(cacheKey, { at: Date.now(), value: result });
          if (this.spaceCache.size > 80) {
            this.spaceCache.delete(this.spaceCache.keys().next().value);
          }
        } catch (error) {
          const apiError =
            error instanceof BiliApiError
              ? error
              : new BiliApiError('账号内搜索失败，请稍后重试。', 'PRIORITY_ERROR');
          errors.push({
            mid: account.mid,
            name: account.name || `UID ${account.mid}`,
            code: apiError.code,
            message: apiError.message,
          });
          if (
            apiError.code === 'LOGIN_REQUIRED' ||
            apiError.code === 'PRIORITY_RATE_LIMITED' ||
            apiError.code === 'PRIORITY_UNAVAILABLE'
          ) {
            break;
          }
          await sleep(250);
          continue;
        }
      }
      searched += 1;
      matches[account.mid] = result.items.length;
      for (const track of result.items) {
        if (seenBvids.has(track.bvid)) continue;
        seenBvids.add(track.bvid);
        origins[track.bvid] = account.mid;
        items.push(track);
      }
      if (index < accounts.length - 1) await sleep(320);
    }
    return { ...base, items, searched, errors, origins, matches };
  }
}

module.exports = {
  BiliApi,
  BiliApiError,
  decodeEntities,
  cleanHtmlText,
  normalizeSearchItem,
  normalizeVideoPayload,
  normalizeFavoriteFolderRecord,
  normalizeFavoriteMedia,
  normalizeSpaceItem,
  normalizeSpaceSearchPayload,
  sizedCover,
  getWbiMixinKey,
  signWbiParams,
  createSpaceDmParams,
  mapSpaceOrder,
  matchesSpaceDuration,
  PAGE_SIZE,
  SPACE_PAGE_SIZE,
  SPACE_ACCOUNT_LIMIT,
};
