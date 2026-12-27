// Public domain surface. Application, infrastructure, presentation and tests import from here.
export { BVID_RE } from './shared/identifiers.js';
export { clamp, cleanString, parseDuration, formatTime, formatCount } from './shared/text.js';
export { normalizeCover, normalizeTrack, uniqueTracks, extractBvid } from './shared/track.js';
export { PRIORITY_SEARCH_MODES, PRIORITY_DISPLAY_LIMIT } from './discovery/search-policy.js';
export {
  GLOBAL_RANK_WEIGHTS,
  PRIORITY_ACCOUNT_RANK_WEIGHTS,
  SHORT_VIDEO_THRESHOLD_SECONDS,
  SHORT_VIDEO_SCORE_FACTOR,
  relevanceScore,
  sortTracksByRelevance,
  rankTracksByWeightedScore,
  rankPriorityCandidates,
} from './discovery/ranking.js';
export {
  PRIORITY_ACCOUNT_LIMIT,
  PRIORITY_ACCOUNT_CONFIG_LIMIT,
  PRIORITY_DEFAULTS_VERSION,
  BUILT_IN_PRIORITY_ACCOUNTS,
  parseSpaceAccountId,
  normalizePriorityAccount,
  normalizePriorityAccounts,
  builtInPriorityAccounts,
  isBuiltInPriorityAccount,
  applyPriorityAccountDefaults,
} from './priority/priority-account.js';
export {
  PRIORITY_USAGE_THRESHOLD,
  PRIORITY_ATTRIBUTION_LIMIT,
  normalizePriorityStats,
  normalizePriorityAttribution,
  priorityUsage,
  isPriorityAccountUnderused,
} from './priority/priority-account-usage.js';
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
} from './library/favorite-collection.js';
export {
  PLAYLIST_FORMAT,
  PLAYLIST_VERSION,
  PLAYLIST_MAX_TRACKS,
  PLAYLIST_MAX_FILE_BYTES,
  createPlaylistDocument,
  parsePlaylistDocument,
  mergePlaylistTracks,
} from './library/playlist.js';
export { REPEAT_MODES, cycleRepeat, nextIndex, prevIndex } from './playback/playback-sequence.js';
