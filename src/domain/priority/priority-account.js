// Priority account roster: identity, ordering and enable/configure limits.

import { cleanString } from '../shared/text.js';
import { normalizeCover } from '../shared/track.js';
import { ACCOUNT_MID_RE } from '../shared/identifiers.js';

const PRIORITY_ACCOUNT_LIMIT = 5;
const PRIORITY_ACCOUNT_CONFIG_LIMIT = 50;
const PRIORITY_DEFAULTS_VERSION = 2;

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
};
