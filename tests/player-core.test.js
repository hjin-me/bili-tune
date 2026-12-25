'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../src/shared/player-core');

test('parseDuration handles m:ss, h:mm:ss, long durations and invalid input', () => {
  assert.equal(core.parseDuration('4:30'), 270);
  assert.equal(core.parseDuration('1:02:03'), 3723);
  assert.equal(core.parseDuration('845:22'), 50722);
  assert.equal(core.parseDuration(150), 150);
  assert.equal(core.parseDuration(''), 0);
  assert.equal(core.parseDuration('abc'), 0);
  assert.equal(core.parseDuration('-1:20'), 0);
});

test('formatTime and formatCount produce compact Chinese labels', () => {
  assert.equal(core.formatTime(0), '0:00');
  assert.equal(core.formatTime(-5), '0:00');
  assert.equal(core.formatTime(270), '4:30');
  assert.equal(core.formatTime(3723), '1:02:03');
  assert.equal(core.formatCount(999), '999');
  assert.equal(core.formatCount(10000), '1万');
  assert.equal(core.formatCount(1234567), '123.5万');
  assert.equal(core.formatCount(100000000), '1亿');
});

test('normalizeTrack validates bvids and only accepts cover URLs from Bilibili image hosts', () => {
  const track = core.normalizeTrack({
    bvid: 'BV1BZbSzZEGT',
    title: '  <em class="keyword">晴天</em> &amp; 周杰伦  ',
    author: '  UP主  ',
    cover: '//i0.hdslb.com/bfs/archive/abc.jpg',
    durationSeconds: '270.9',
    viewCount: 123,
    favoriteCount: 4,
    publishedAt: 1753667700,
    url: 'https://evil.example/not-bilibili',
  });
  assert.ok(track);
  assert.equal(track.bvid, 'BV1BZbSzZEGT');
  assert.equal(track.title, '<em class="keyword">晴天</em> &amp; 周杰伦');
  assert.equal(track.cover, 'https://i0.hdslb.com/bfs/archive/abc.jpg');
  assert.equal(track.durationSeconds, 270);
  assert.equal(track.url, 'https://www.bilibili.com/video/BV1BZbSzZEGT');
  assert.equal(core.normalizeTrack({ bvid: 'BV123', title: 'bad' }), null);
  assert.equal(core.normalizeTrack({ bvid: 'BV1BZbSzZEGT', cover: 'https://evil.example/a.jpg' }).cover, '');
  assert.equal(core.normalizeTrack({ bvid: 'BV1BZbSzZEGT', cover: 'javascript:alert(1)' }).cover, '');
  assert.equal(core.normalizeTrack({ bvid: 'BV1BZbSzZEGT' }).title, 'B 站视频 BV1BZbSzZEGT');
});

test('extractBvid understands the video URL variants Bilibili uses', () => {
  assert.equal(core.extractBvid('https://www.bilibili.com/video/BV1BZbSzZEGT/'), 'BV1BZbSzZEGT');
  assert.equal(core.extractBvid('https://www.bilibili.com/video/BV1BZbSzZEGT/?spm_id_from=333.337'), 'BV1BZbSzZEGT');
  assert.equal(core.extractBvid('https://m.bilibili.com/video/bv1BZbSzZEGT'), 'BV1BZbSzZEGT');
  assert.equal(core.extractBvid('https://www.bilibili.com/list?bvid=BV1d4411N7zD'), 'BV1d4411N7zD');
  assert.equal(core.extractBvid('https://www.bilibili.com/'), null);
  assert.equal(core.extractBvid('not a url'), null);
});

test('uniqueTracks removes duplicates and invalid rows', () => {
  const list = core.uniqueTracks([
    { bvid: 'BV1BZbSzZEGT', title: 'A' },
    { bvid: 'BV1BZbSzZEGT', title: 'A duplicate' },
    { bvid: 'BV1d4411N7zD', title: 'B' },
    { bvid: 'invalid', title: 'C' },
    null,
  ]);
  assert.deepEqual(list.map((item) => item.bvid), ['BV1BZbSzZEGT', 'BV1d4411N7zD']);
  assert.equal(list[1].url, 'https://www.bilibili.com/video/BV1d4411N7zD');
});

test('queue navigation follows list, single and shuffle modes', () => {
  assert.equal(core.nextIndex({ length: 0, currentIndex: 0, mode: 'list' }), -1);
  assert.equal(core.nextIndex({ length: 3, currentIndex: 2, mode: 'list' }), 0);
  assert.equal(core.nextIndex({ length: 3, currentIndex: 1, mode: 'one' }), 1);
  assert.equal(core.prevIndex({ length: 3, currentIndex: 0, mode: 'list' }), 2);
  // A shuffle pick never stays on the same track when there is another choice.
  let calls = 0;
  const next = core.nextIndex({
    length: 3,
    currentIndex: 1,
    mode: 'shuffle',
    random: () => {
      calls += 1;
      return calls === 1 ? 0.4 : 0.95;
    },
  });
  assert.equal(next, 2);
  assert.equal(core.nextIndex({ length: 1, currentIndex: 0, mode: 'shuffle' }), 0);
  assert.equal(core.cycleRepeat('list'), 'one');
  assert.equal(core.cycleRepeat('one'), 'shuffle');
  assert.equal(core.cycleRepeat('shuffle'), 'list');
  assert.equal(core.cycleRepeat('unknown'), 'list');
});

test('parseSpaceAccountId accepts space URLs, pasted links, UIDs and rejects other URLs', () => {
  assert.equal(core.parseSpaceAccountId('486906719'), '486906719');
  assert.equal(core.parseSpaceAccountId(' UID：486906719 '), '486906719');
  assert.equal(core.parseSpaceAccountId('uid=486906719'), '486906719');
  assert.equal(core.parseSpaceAccountId('space.bilibili.com/486906719'), '486906719');
  assert.equal(
    core.parseSpaceAccountId('https://space.bilibili.com/486906719/upload/video?spm_id_from=333.1007'),
    '486906719'
  );
  assert.equal(core.parseSpaceAccountId('https://www.bilibili.com/space/486906719'), '486906719');
  assert.equal(core.parseSpaceAccountId('https://www.bilibili.com/video/BV1BZbSzZEGT'), null);
  assert.equal(core.parseSpaceAccountId('https://example.com/486906719'), null);
  assert.equal(core.parseSpaceAccountId('0'), null);
  assert.equal(core.parseSpaceAccountId(''), null);
});

test('normalizePriorityAccounts keeps order, deduplicates, validates and caps at five', () => {
  const first = core.normalizePriorityAccount({
    mid: '486906719',
    name: '  索尼音乐中国  ',
    face: '//i2.hdslb.com/bfs/face/avatar.jpg',
    fans: '970171',
    archive_count: '261671',
    enabled: false,
  });
  assert.deepEqual(first, {
    mid: '486906719',
    name: '索尼音乐中国',
    face: 'https://i2.hdslb.com/bfs/face/avatar.jpg',
    fans: 970171,
    archiveCount: 261671,
    enabled: false,
  });
  assert.equal(core.normalizePriorityAccount({ mid: 'abc' }), null);
  assert.equal(core.normalizePriorityAccount({ mid: '123', name: '' }).name, 'UID 123');

  const list = [];
  for (let index = 0; index < 7; index += 1) {
    list.push({ mid: String(1000000000 + index), name: `账号 ${index}` });
  }
  list.splice(2, 0, { mid: '1000000000', name: '重复账号' });
  list.splice(1, 0, { mid: 'bad', name: '无效账号' });
  const clean = core.normalizePriorityAccounts(list);
  assert.equal(clean.length, core.PRIORITY_ACCOUNT_LIMIT);
  assert.deepEqual(
    clean.map((account) => account.name),
    ['账号 0', '账号 1', '账号 2', '账号 3', '账号 4']
  );
  assert.equal(core.normalizePriorityAccounts('not an array').length, 0);
});

test('built-in priority accounts are the five enabled music labels in order', () => {
  const accounts = core.builtInPriorityAccounts();
  assert.deepEqual(
    accounts.map((account) => [account.mid, account.name, account.enabled]),
    [
      ['486906719', '索尼音乐中国', true],
      ['669334488', '环球音乐中国', true],
      ['402585256', '华纳音乐国际', true],
      ['37791459', '太合音乐', true],
      ['1074051227', 'avex爱贝克思', true],
    ]
  );
  assert.equal(accounts.length, core.PRIORITY_ACCOUNT_LIMIT);
  assert.ok(accounts.every((account) => /^https:\/\/.+\.hdslb\.com\//.test(account.face)));
  assert.equal(core.PRIORITY_DEFAULTS_VERSION, 1);
  assert.equal(core.isBuiltInPriorityAccount('486906719'), true);
  assert.equal(core.isBuiltInPriorityAccount('123'), false);
  accounts[0].name = '被修改的临时对象';
  assert.equal(core.builtInPriorityAccounts()[0].name, '索尼音乐中国');
});

test('applyPriorityAccountDefaults appends missing built-ins once without replacing user choices', () => {
  const migrated = core.applyPriorityAccountDefaults(
    [{ mid: '486906719', name: '我的索尼备注', enabled: false }],
    undefined
  );
  assert.deepEqual(
    migrated.map((account) => account.mid),
    ['486906719', '669334488', '402585256', '37791459', '1074051227']
  );
  assert.equal(migrated[0].name, '我的索尼备注');
  assert.equal(migrated[0].enabled, false);
  assert.equal(migrated[1].enabled, true);

  // Once the default revision is stored, clearing the list is respected.
  assert.deepEqual(
    core.applyPriorityAccountDefaults([], core.PRIORITY_DEFAULTS_VERSION),
    []
  );
  assert.deepEqual(
    core
      .applyPriorityAccountDefaults(migrated, core.PRIORITY_DEFAULTS_VERSION)
      .map((account) => account.mid),
    migrated.map((account) => account.mid)
  );

  // A full user list keeps all of its slots; built-ins never displace custom accounts.
  const custom = Array.from({ length: 5 }, (_, index) => ({
    mid: String(300000000 + index),
    name: `我关注的 ${index + 1}`,
  }));
  const full = core.applyPriorityAccountDefaults(custom, undefined);
  assert.deepEqual(
    full.map((account) => account.mid),
    custom.map((account) => account.mid)
  );

  // With room, missing built-ins are appended in their built-in order.
  const mixed = core.applyPriorityAccountDefaults(
    [
      { mid: '300000000', name: '自选账号' },
      { mid: '669334488', name: '我的环球备注' },
    ],
    undefined
  );
  assert.deepEqual(
    mixed.map((account) => account.mid),
    ['300000000', '669334488', '486906719', '402585256', '37791459']
  );
  assert.equal(mixed[1].name, '我的环球备注');
});
