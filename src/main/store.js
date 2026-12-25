'use strict';

const fs = require('node:fs');
const path = require('node:path');
const {
  clamp,
  cleanString,
  uniqueTracks,
  REPEAT_MODES,
  PRIORITY_SEARCH_MODES,
  PRIORITY_DEFAULTS_VERSION,
  builtInPriorityAccounts,
  applyPriorityAccountDefaults,
  normalizePriorityStats,
  normalizePriorityAttribution,
} = require('../shared/player-core');

const DEFAULT_LIBRARY = Object.freeze({
  queue: [],
  currentBvid: null,
  favorites: [],
  recent: [],
  repeatMode: 'list',
  volume: 0.8,
  muted: false,
  searchHistory: [],
  priorityAccounts: builtInPriorityAccounts(),
  prioritySearchMode: 'prefer',
  priorityDefaultsVersion: PRIORITY_DEFAULTS_VERSION,
  priorityStats: {},
  priorityAttribution: {},
});

function emptyLibrary() {
  return JSON.parse(JSON.stringify(DEFAULT_LIBRARY));
}

function sanitizeLibrary(input) {
  const source = input && typeof input === 'object' && !Array.isArray(input) ? input : {};
  const queue = uniqueTracks(source.queue).slice(0, 400);
  const favorites = uniqueTracks(source.favorites).slice(0, 500);
  const recent = uniqueTracks(source.recent).slice(0, 80);
  const queuedIds = new Set(queue.map((track) => track.bvid));
  const currentBvid =
    typeof source.currentBvid === 'string' && queuedIds.has(source.currentBvid)
      ? source.currentBvid
      : null;
  const repeatMode = REPEAT_MODES.includes(source.repeatMode) ? source.repeatMode : 'list';
  const priorityAccounts = applyPriorityAccountDefaults(
    source.priorityAccounts,
    source.priorityDefaultsVersion
  );
  const prioritySearchMode = PRIORITY_SEARCH_MODES.includes(source.prioritySearchMode)
    ? source.prioritySearchMode
    : 'prefer';
  const priorityDefaultsVersion = PRIORITY_DEFAULTS_VERSION;
  const priorityStats = normalizePriorityStats(source.priorityStats);
  const priorityAttribution = normalizePriorityAttribution(source.priorityAttribution);
  const rawVolume = Number(source.volume);
  const volume = Number.isFinite(rawVolume) ? clamp(rawVolume, 0, 1) : DEFAULT_LIBRARY.volume;
  const searchHistory = [];
  if (Array.isArray(source.searchHistory)) {
    for (const item of source.searchHistory) {
      const query = cleanString(item, 80);
      if (query && !searchHistory.includes(query)) searchHistory.push(query);
      if (searchHistory.length >= 12) break;
    }
  }
  return {
    queue,
    currentBvid,
    favorites,
    recent,
    repeatMode,
    volume: Math.round(volume * 1000) / 1000,
    muted: Boolean(source.muted),
    searchHistory,
    priorityAccounts,
    prioritySearchMode,
    priorityDefaultsVersion,
    priorityStats,
    priorityAttribution,
  };
}

class JsonStore {
  constructor(filePath, defaults) {
    this.filePath = filePath;
    this.defaults = defaults || {};
    this.data = {};
    this.load();
  }

  load() {
    try {
      const raw = fs.readFileSync(this.filePath, 'utf8');
      const parsed = JSON.parse(raw);
      this.data = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      this.data = {};
    }
    for (const [key, value] of Object.entries(this.defaults)) {
      if (!(key in this.data)) this.data[key] = JSON.parse(JSON.stringify(value));
    }
    return this.data;
  }

  get(key, fallback) {
    return key in this.data ? this.data[key] : fallback;
  }

  set(key, value) {
    this.data[key] = value;
  }

  save() {
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });
    const tmp = `${this.filePath}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), { encoding: 'utf8', mode: 0o600 });
    fs.renameSync(tmp, this.filePath);
  }
}

module.exports = { DEFAULT_LIBRARY, emptyLibrary, sanitizeLibrary, JsonStore };
