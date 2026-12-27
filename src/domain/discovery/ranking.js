// Search relevance and ranking domain services.



const GLOBAL_RANK_WEIGHTS = Object.freeze({ similarity: 0.4, plays: 0.3, favorites: 0.3 });
const PRIORITY_ACCOUNT_RANK_WEIGHTS = Object.freeze({
  similarity: 0.9,
  plays: 0.1,
  favorites: 0,
});
const SHORT_VIDEO_THRESHOLD_SECONDS = 50;
const SHORT_VIDEO_SCORE_FACTOR = 0.05;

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

export {
  GLOBAL_RANK_WEIGHTS,
  PRIORITY_ACCOUNT_RANK_WEIGHTS,
  SHORT_VIDEO_THRESHOLD_SECONDS,
  SHORT_VIDEO_SCORE_FACTOR,
  relevanceScore,
  sortTracksByRelevance,
  rankTracksByWeightedScore,
  rankPriorityCandidates,
};
