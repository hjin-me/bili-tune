// Track value object and Bilibili BV identifier normalisation.

import { cleanString } from './text.js';
import { BVID_RE } from './identifiers.js';

const COVER_HOSTS = ['hdslb.com', 'bilibili.com'];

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

export {
  normalizeCover,
  normalizeTrack,
  uniqueTracks,
  extractBvid,
};
