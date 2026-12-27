// Priority account search usage and playback attribution rules.

import { BVID_RE, ACCOUNT_MID_RE } from '../shared/identifiers.js';
import { PRIORITY_ACCOUNT_CONFIG_LIMIT } from './priority-account.js';

const PRIORITY_USAGE_THRESHOLD = 5;
const PRIORITY_ATTRIBUTION_LIMIT = 800;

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

export {
  PRIORITY_USAGE_THRESHOLD,
  PRIORITY_ATTRIBUTION_LIMIT,
  normalizePriorityStats,
  normalizePriorityAttribution,
  priorityUsage,
  isPriorityAccountUnderused,
};
