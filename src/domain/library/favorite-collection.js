// Favorite collection identity, naming and volume rules.

import { cleanString } from '../shared/text.js';
import { uniqueTracks } from '../shared/track.js';

const FAVORITE_FOLDER_MAX_ITEMS = 1000;
const FAVORITE_COLLECTION_NAME_MAX = 8;
const FAVORITE_COLLECTION_LIMIT = 30;
const FAVORITE_COLLECTION_MAX_VOLUMES = 10;
const FAVORITE_COLLECTION_MAX_TRACKS = 10000;
const FAVORITE_IMPORTED_TRACK_LIMIT = 1000;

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

export {
  FAVORITE_FOLDER_MAX_ITEMS,
  FAVORITE_COLLECTION_NAME_MAX,
  FAVORITE_COLLECTION_LIMIT,
  FAVORITE_COLLECTION_MAX_VOLUMES,
  FAVORITE_COLLECTION_MAX_TRACKS,
  FAVORITE_IMPORTED_TRACK_LIMIT,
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
};
