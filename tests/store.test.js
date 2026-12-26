'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { sanitizeLibrary, JsonStore, emptyLibrary } = require('../src/main/store');

function bvid(index) {
  return 'BV' + index.toString(36).toUpperCase().padStart(10, '0');
}

function track(index) {
  return {
    bvid: bvid(index),
    title: `Track ${index}`,
    author: 'Author',
    durationSeconds: 200 + index,
  };
}

test('sanitizeLibrary validates current track, deduplicates lists and clamps audio settings', () => {
  const recent = Array.from({ length: 95 }, (_, index) => track(index));
  const input = {
    queue: [track(2), track(1), track(2)],
    currentBvid: bvid(1),
    favorites: [track(1), track(3), track(1)],
    recent,
    repeatMode: 'shuffle',
    volume: 3,
    muted: 1,
    searchHistory: [' 晴天 ', '晴天', '', '轻音乐', '轻音乐'],
  };
  const clean = sanitizeLibrary(input);
  assert.deepEqual(clean.queue.map((item) => item.bvid), [bvid(2), bvid(1)]);
  assert.equal(clean.currentBvid, bvid(1));
  assert.equal(clean.favoriteCollections.length, 1);
  assert.equal(clean.favoriteCollections[0].id, 'default');
  assert.equal(clean.favoriteCollections[0].name, '我的收藏');
  assert.deepEqual(
    clean.favoriteCollections[0].tracks.map((item) => item.bvid),
    [bvid(1), bvid(3)]
  );
  assert.equal(clean.recent.length, 80);
  assert.equal(clean.repeatMode, 'shuffle');
  assert.equal(clean.volume, 1);
  assert.equal(clean.muted, true);
  assert.deepEqual(clean.searchHistory, ['晴天', '轻音乐']);
});

test('sanitizeLibrary drops a currentBvid that is not in the queue', () => {
  const clean = sanitizeLibrary({ queue: [track(1)], currentBvid: bvid(2) });
  assert.equal(clean.currentBvid, null);
  assert.equal(sanitizeLibrary(null).repeatMode, 'list');
  assert.deepEqual(sanitizeLibrary(undefined), emptyLibrary());
});

test('JsonStore round-trips data and tolerates corrupt or missing files', (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'bili-tune-store-test-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'nested', 'state.json');

  const first = new JsonStore(file, { library: emptyLibrary(), other: { a: 1 } });
  assert.deepEqual(first.get('other'), { a: 1 });
  first.set('library', sanitizeLibrary({ volume: 0.3, queue: [track(1)], currentBvid: bvid(1) }));
  first.save();

  const second = new JsonStore(file, { library: emptyLibrary(), other: { a: 1 } });
  assert.equal(second.get('library').volume, 0.3);
  assert.equal(second.get('library').queue.length, 1);
  assert.equal(second.get('other').a, 1);

  fs.writeFileSync(file, 'not json', 'utf8');
  const third = new JsonStore(file, { library: emptyLibrary() });
  assert.equal(third.get('library').volume, 0.8);
});

test('sanitizeLibrary persists priority accounts and search mode safely', () => {
  const input = {
    prioritySearchMode: 'only',
    priorityDefaultsVersion: 2,
    priorityAccounts: [
      {
        mid: '486906719',
        name: ' 索尼音乐中国 ',
        face: '//i2.hdslb.com/bfs/face/avatar.jpg',
        fans: 970171,
        archiveCount: 261671,
      },
      { mid: '486906719', name: '重复帐号' },
      { mid: 'not-a-mid', name: '无效' },
    ],
    priorityStats: {
      '486906719': { searches: 7, plays: 2 },
      bad: { searches: 3, plays: 0 },
      '669334488': { searches: 0, plays: 1 },
    },
    priorityAttribution: {
      BV1Y7LbztEQE: '486906719',
      'not-a-bvid': '486906719',
      BV13N41157HQ: 'bad',
    },
  };
  const clean = sanitizeLibrary(input);
  assert.equal(clean.prioritySearchMode, 'only');
  assert.equal(clean.priorityAccounts.length, 1);
  assert.deepEqual(clean.priorityAccounts[0], {
    mid: '486906719',
    name: '索尼音乐中国',
    face: 'https://i2.hdslb.com/bfs/face/avatar.jpg',
    fans: 970171,
    archiveCount: 261671,
    enabled: true,
  });
  assert.equal(sanitizeLibrary({ prioritySearchMode: 'weird' }).prioritySearchMode, 'prefer');
  assert.equal(clean.priorityDefaultsVersion, 2);
  assert.deepEqual(clean.priorityStats, {
    '486906719': { searches: 7, plays: 2 },
    '669334488': { searches: 0, plays: 1 },
  });
  assert.deepEqual(clean.priorityAttribution, { BV1Y7LbztEQE: '486906719' });
});

test('sanitizeLibrary seeds disabled built-ins and turns legacy built-ins off once', () => {
  const fresh = sanitizeLibrary({});
  assert.deepEqual(
    fresh.priorityAccounts.map((account) => account.mid),
    ['486906719', '669334488', '402585256', '37791459', '1074051227']
  );
  assert.ok(fresh.priorityAccounts.every((account) => account.enabled === false));
  assert.equal(fresh.priorityDefaultsVersion, 2);

  const legacy = sanitizeLibrary({
    prioritySearchMode: 'only',
    priorityAccounts: [
      { mid: '486906719', name: '我的索尼备注', enabled: true },
      { mid: '300000000', name: '自选账号', enabled: true },
    ],
  });
  assert.equal(legacy.priorityAccounts.length, 6);
  assert.equal(legacy.priorityAccounts[0].name, '我的索尼备注');
  assert.deepEqual(
    legacy.priorityAccounts.map((account) => account.mid),
    ['486906719', '300000000', '669334488', '402585256', '37791459', '1074051227']
  );
  assert.deepEqual(
    legacy.priorityAccounts.map((account) => account.enabled),
    [false, true, false, false, false, false]
  );
  assert.equal(legacy.prioritySearchMode, 'only');
  assert.equal(legacy.priorityDefaultsVersion, 2);

  const previousDefaults = sanitizeLibrary({
    priorityDefaultsVersion: 1,
    priorityAccounts: fresh.priorityAccounts.map((account) => ({
      ...account,
      enabled: true,
    })),
  });
  assert.ok(previousDefaults.priorityAccounts.every((account) => !account.enabled));

  // After the migration marker exists, an explicitly cleared list stays cleared.
  const cleared = sanitizeLibrary({
    priorityAccounts: [],
    priorityDefaultsVersion: 2,
  });
  assert.deepEqual(cleared.priorityAccounts, []);
  assert.equal(cleared.priorityDefaultsVersion, 2);
  const reenabled = sanitizeLibrary({
    priorityAccounts: [{ mid: '486906719', enabled: true }],
    priorityDefaultsVersion: 2,
  });
  assert.equal(reenabled.priorityAccounts.length, 1);
  assert.equal(reenabled.priorityAccounts[0].enabled, true);

  const custom = Array.from({ length: 5 }, (_, index) => ({
    mid: String(300000000 + index),
    name: `我关注的 ${index + 1}`,
  }));
  const full = sanitizeLibrary({ priorityAccounts: custom });
  assert.deepEqual(
    full.priorityAccounts.slice(0, 5).map((account) => account.name),
    custom.map((account) => account.name)
  );
  assert.equal(full.priorityAccounts.length, 10);
  assert.ok(full.priorityAccounts.slice(0, 5).every((account) => account.enabled));
  assert.ok(full.priorityAccounts.slice(5).every((account) => !account.enabled));
});

test('sanitizeLibrary keeps more than five configured priority accounts but only enables five', () => {
  const custom = Array.from({ length: 7 }, (_, index) => ({
    mid: String(500000000 + index),
    name: `优先账号 ${index + 1}`,
    enabled: true,
  }));
  const clean = sanitizeLibrary({
    priorityAccounts: custom,
    priorityDefaultsVersion: 2,
  });
  assert.equal(clean.priorityAccounts.length, 7);
  assert.deepEqual(
    clean.priorityAccounts.map((account) => account.enabled),
    [true, true, true, true, true, false, false]
  );

  const many = Array.from({ length: 60 }, (_, index) => ({
    mid: String(600000000 + index),
    name: `账号 ${index + 1}`,
    enabled: index < 7,
  }));
  const capped = sanitizeLibrary({
    priorityAccounts: many,
    priorityDefaultsVersion: 2,
  });
  assert.equal(capped.priorityAccounts.length, 50);
  assert.equal(
    capped.priorityAccounts.filter((account) => account.enabled).length,
    5
  );
});
