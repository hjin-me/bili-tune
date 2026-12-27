// Portable BiliTune playlist document import and export rules.

import { cleanString } from '../shared/text.js';
import { normalizeTrack, uniqueTracks } from '../shared/track.js';

const PLAYLIST_FORMAT = 'bilitune.playlist';
const PLAYLIST_VERSION = 1;
const PLAYLIST_MAX_TRACKS = 500;
const PLAYLIST_MAX_FILE_BYTES = 4 * 1024 * 1024;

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

export {
  PLAYLIST_FORMAT,
  PLAYLIST_VERSION,
  PLAYLIST_MAX_TRACKS,
  PLAYLIST_MAX_FILE_BYTES,
  createPlaylistDocument,
  parsePlaylistDocument,
  mergePlaylistTracks,
};
