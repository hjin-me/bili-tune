import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as priorityAccounts from '../src/application/priority-accounts.js';
import * as core from '../src/domain/index.js';

function account(index, enabled = false) {
  return {
    mid: String(700000000 + index),
    name: `优先账号 ${index + 1}`,
    enabled,
  };
}

function fiveEnabled() {
  return core.normalizePriorityAccounts(
    Array.from({ length: 5 }, (_, index) => account(index, true))
  );
}

test('adding a priority account enables it while fewer than five are active', () => {
  const before = core.normalizePriorityAccounts([account(0, false)]);
  const result = priorityAccounts.addPriorityAccount(before, account(1));
  assert.equal(result.ok, true);
  assert.equal(result.enabled, true);
  assert.equal(result.account.name, '优先账号 2');
  assert.equal(result.accounts.length, 2);
  assert.equal(before.length, 1, 'the application service must not mutate its input');
  assert.equal(
    priorityAccounts.addPriorityAccount(result.accounts, account(1)).code,
    'duplicate-account'
  );
  assert.equal(
    priorityAccounts.addPriorityAccount(before, { mid: 'not-a-mid' }).code,
    'invalid-account'
  );
});

test('adding is allowed beyond five saved accounts but a sixth cannot be enabled', () => {
  const active = fiveEnabled();
  const result = priorityAccounts.addPriorityAccount(active, account(5));
  assert.equal(result.ok, true);
  assert.equal(result.enabled, false);
  assert.equal(result.accounts.length, 6);
  assert.equal(priorityAccounts.enabledPriorityAccountCount(result.accounts), 5);

  const blocked = priorityAccounts.setPriorityAccountEnabled(result.accounts, account(5).mid, true);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.code, 'enabled-account-limit');
  assert.equal(priorityAccounts.togglePriorityAccount(result.accounts, account(5).mid).code, 'enabled-account-limit');

  const freed = priorityAccounts.setPriorityAccountEnabled(result.accounts, account(0).mid, false);
  assert.equal(freed.ok, true);
  assert.equal(priorityAccounts.enabledPriorityAccountCount(freed.accounts), 4);
  const reused = priorityAccounts.setPriorityAccountEnabled(freed.accounts, account(5).mid, true);
  assert.equal(reused.ok, true);
  assert.equal(reused.account.enabled, true);
  assert.equal(priorityAccounts.enabledPriorityAccountCount(reused.accounts), 5);
});

test('the application service reports the configured account limit before a resolve call', () => {
  const saved = Array.from({ length: core.PRIORITY_ACCOUNT_CONFIG_LIMIT }, (_, index) =>
    account(index, index < 5)
  );
  assert.equal(
    priorityAccounts.priorityAccountAdditionProblem(saved, String(800000000)),
    'configured-account-limit'
  );
  assert.equal(
    priorityAccounts.priorityAccountAdditionProblem(saved, saved[0].mid),
    'duplicate-account'
  );
  assert.equal(priorityAccounts.addPriorityAccount(saved, account(999)).code, 'configured-account-limit');
});

test('priority accounts can be reordered and removed through the use cases', () => {
  const before = core.normalizePriorityAccounts([account(0), account(1), account(2)]);
  const moved = priorityAccounts.movePriorityAccount(before, account(2).mid, -1);
  assert.equal(moved.ok, true);
  assert.deepEqual(
    moved.accounts.map((item) => item.name),
    ['优先账号 1', '优先账号 3', '优先账号 2']
  );
  assert.equal(
    priorityAccounts.movePriorityAccount(before, account(0).mid, -1).changed,
    false
  );

  const removed = priorityAccounts.removePriorityAccount(moved.accounts, account(1).mid);
  assert.equal(removed.ok, true);
  assert.equal(removed.removed.name, '优先账号 2');
  assert.deepEqual(removed.accounts.map((item) => item.name), ['优先账号 1', '优先账号 3']);
  assert.equal(priorityAccounts.removePriorityAccount(removed.accounts, account(1).mid).code, 'account-not-found');
  assert.deepEqual(
    priorityAccounts.enabledPriorityAccounts(before).map((item) => item.name),
    []
  );
});
