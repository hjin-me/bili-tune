'use strict';

const {
  cleanString,
  normalizeCover,
  normalizeTrack,
  parseDuration,
} = require('../shared/player-core');

const SEARCH_ENDPOINT = 'https://api.bilibili.com/x/web-interface/search/type';
const VIDEO_ENDPOINT = 'https://api.bilibili.com/x/web-interface/view';
const NAV_ENDPOINT = 'https://api.bilibili.com/x/web-interface/nav';
const ORDER_VALUES = new Set(['totalrank', 'click', 'pubdate', 'stow']);
const DURATION_VALUES = new Set(['all', '1', '2', '3', '4']);
const PAGE_SIZE = 30;
const CACHE_TTL_MS = 25000;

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

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

class BiliApi {
  constructor(session) {
    this.session = session;
    this.searchCache = new Map();
  }

  async _request(url, options) {
    const retries = options && Number.isInteger(options.retries) ? options.retries : 1;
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
          signal: AbortSignal.timeout(15000),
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

  async getAccount() {
    try {
      const cookies = await this.session.cookies.get({ name: 'SESSDATA' });
      if (!cookies || cookies.length === 0) return { loggedIn: false, checked: true };
      const payload = await this._request(NAV_ENDPOINT, { retries: 0 });
      if (payload.code === -101 || !payload.data || !payload.data.isLogin) {
        return { loggedIn: false, checked: true };
      }
      const data = payload.data;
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
}

module.exports = {
  BiliApi,
  BiliApiError,
  decodeEntities,
  cleanHtmlText,
  normalizeSearchItem,
  normalizeVideoPayload,
  sizedCover,
  PAGE_SIZE,
};
