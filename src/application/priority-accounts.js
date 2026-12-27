import {
  PRIORITY_ACCOUNT_CONFIG_LIMIT,
  PRIORITY_ACCOUNT_LIMIT,
  normalizePriorityAccount,
  normalizePriorityAccounts,
} from '../domain/index.js';

/**
 * Application use cases for the priority-account roster.
 *
 * They take the persisted roster and return a new roster plus a stable result
 * code. The renderer maps those codes to Chinese feedback; callers never have
 * to duplicate the "five enabled / fifty saved" business rules.
 */

export function findPriorityAccount(accounts, mid) {
  return (Array.isArray(accounts) ? accounts : []).find((account) => account.mid === mid) || null;
}

export function enabledPriorityAccounts(accounts) {
  return (Array.isArray(accounts) ? accounts : [])
    .filter((account) => account.enabled)
    .slice(0, PRIORITY_ACCOUNT_LIMIT);
}

export function enabledPriorityAccountCount(accounts) {
  return (Array.isArray(accounts) ? accounts : []).filter((account) => account.enabled).length;
}

export function priorityAccountAdditionProblem(accounts, mid) {
  const roster = Array.isArray(accounts) ? accounts : [];
  if (findPriorityAccount(roster, mid)) return 'duplicate-account';
  if (roster.length >= PRIORITY_ACCOUNT_CONFIG_LIMIT) return 'configured-account-limit';
  return null;
}

export function addPriorityAccount(accounts, candidate) {
  const normalized = normalizePriorityAccount(candidate);
  if (!normalized) return { ok: false, code: 'invalid-account' };
  const problem = priorityAccountAdditionProblem(accounts, normalized.mid);
  if (problem) return { ok: false, code: problem };

  // New accounts take a free enabled slot automatically. When all five slots
  // are already in use they are saved disabled, so the user chooses whom to
  // replace instead of silently losing another account's enabled state.
  normalized.enabled = enabledPriorityAccountCount(accounts) < PRIORITY_ACCOUNT_LIMIT;
  const next = normalizePriorityAccounts([...accounts, normalized]);
  return {
    ok: true,
    accounts: next,
    account: findPriorityAccount(next, normalized.mid),
    enabled: normalized.enabled,
  };
}

export function setPriorityAccountEnabled(accounts, mid, enabled) {
  const roster = normalizePriorityAccounts(accounts);
  const current = findPriorityAccount(roster, mid);
  if (!current) return { ok: false, code: 'account-not-found' };
  const shouldEnable = Boolean(enabled);
  if (current.enabled === shouldEnable) {
    return { ok: true, accounts: roster, account: current, changed: false };
  }
  if (shouldEnable && enabledPriorityAccountCount(roster) >= PRIORITY_ACCOUNT_LIMIT) {
    return { ok: false, code: 'enabled-account-limit' };
  }
  const next = normalizePriorityAccounts(
    roster.map((account) =>
      account.mid === mid ? { ...account, enabled: shouldEnable } : account
    )
  );
  return {
    ok: true,
    accounts: next,
    account: findPriorityAccount(next, mid),
    changed: true,
  };
}

export function togglePriorityAccount(accounts, mid) {
  const current = findPriorityAccount(accounts, mid);
  if (!current) return { ok: false, code: 'account-not-found' };
  return setPriorityAccountEnabled(accounts, mid, !current.enabled);
}

export function removePriorityAccount(accounts, mid) {
  const roster = normalizePriorityAccounts(accounts);
  const current = findPriorityAccount(roster, mid);
  if (!current) return { ok: false, code: 'account-not-found' };
  return {
    ok: true,
    accounts: roster.filter((account) => account.mid !== mid),
    removed: current,
  };
}

export function movePriorityAccount(accounts, mid, direction) {
  const roster = normalizePriorityAccounts(accounts);
  const index = roster.findIndex((account) => account.mid === mid);
  if (index < 0) return { ok: false, code: 'account-not-found' };
  const target = index + (Number(direction) < 0 ? -1 : 1);
  if (target < 0 || target >= roster.length) {
    return { ok: true, accounts: roster, changed: false };
  }
  const next = roster.slice();
  const [account] = next.splice(index, 1);
  next.splice(target, 0, account);
  return { ok: true, accounts: next, changed: true };
}
