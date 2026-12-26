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

test('normalizePriorityAccounts keeps order, deduplicates, validates, allows more than five and enables at most five', () => {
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
  assert.equal(clean.length, 7);
  assert.deepEqual(
    clean.map((account) => account.name),
    ['账号 0', '账号 1', '账号 2', '账号 3', '账号 4', '账号 5', '账号 6']
  );
  assert.equal(core.PRIORITY_ACCOUNT_LIMIT, 5);
  assert.ok(core.PRIORITY_ACCOUNT_CONFIG_LIMIT > core.PRIORITY_ACCOUNT_LIMIT);
  assert.deepEqual(
    clean.map((account) => account.enabled),
    [true, true, true, true, true, false, false]
  );
  assert.equal(core.normalizePriorityAccounts('not an array').length, 0);
});

test('normalizePriorityAccounts caps saved accounts at the configured limit and keeps only the first five enabled', () => {
  const many = Array.from({ length: core.PRIORITY_ACCOUNT_CONFIG_LIMIT + 2 }, (_, index) => ({
    mid: String(2000000000 + index),
    name: `账号 ${index}`,
  }));
  const clean = core.normalizePriorityAccounts(many);
  assert.equal(clean.length, core.PRIORITY_ACCOUNT_CONFIG_LIMIT);
  assert.equal(clean.filter((account) => account.enabled).length, core.PRIORITY_ACCOUNT_LIMIT);
  assert.ok(clean.slice(0, core.PRIORITY_ACCOUNT_LIMIT).every((account) => account.enabled));
  assert.ok(clean.slice(core.PRIORITY_ACCOUNT_LIMIT).every((account) => !account.enabled));

  const mixed = [
    { mid: '3000000001', name: '停用 1', enabled: false },
    { mid: '3000000002', name: '启用 1' },
    { mid: '3000000003', name: '启用 2' },
    { mid: '3000000004', name: '启用 3' },
    { mid: '3000000005', name: '启用 4' },
    { mid: '3000000006', name: '启用 5' },
    { mid: '3000000007', name: '启用 6' },
  ];
  assert.deepEqual(
    core.normalizePriorityAccounts(mixed).map((account) => account.enabled),
    [false, true, true, true, true, true, false]
  );
});

test('built-in priority accounts are the five disabled music labels in order', () => {
  const accounts = core.builtInPriorityAccounts();
  assert.deepEqual(
    accounts.map((account) => [account.mid, account.name, account.enabled]),
    [
      ['486906719', '索尼音乐中国', false],
      ['669334488', '环球音乐中国', false],
      ['402585256', '华纳音乐国际', false],
      ['37791459', '太合音乐', false],
      ['1074051227', 'avex爱贝克思', false],
    ]
  );
  assert.equal(accounts.length, core.PRIORITY_ACCOUNT_LIMIT);
  assert.ok(accounts.every((account) => /^https:\/\/.+\.hdslb\.com\//.test(account.face)));
  assert.equal(core.PRIORITY_DEFAULTS_VERSION, 2);
  assert.equal(core.isBuiltInPriorityAccount('486906719'), true);
  assert.equal(core.isBuiltInPriorityAccount('123'), false);
  accounts[0].name = '被修改的临时对象';
  assert.equal(core.builtInPriorityAccounts()[0].name, '索尼音乐中国');
});

test('applyPriorityAccountDefaults rolls built-ins out disabled once and respects later choices', () => {
  const fresh = core.applyPriorityAccountDefaults([], undefined);
  assert.deepEqual(
    fresh.map((account) => account.mid),
    ['486906719', '669334488', '402585256', '37791459', '1074051227']
  );
  assert.ok(fresh.every((account) => account.enabled === false));

  // The previous default had built-ins enabled; the one-time upgrade turns them off,
  // but leaves custom accounts enabled and preserves stored names/order.
  const legacy = core.applyPriorityAccountDefaults(
    [
      { mid: '486906719', name: '我的索尼备注', enabled: true },
      { mid: '300000000', name: '自选账号', enabled: true },
    ],
    1
  );
  assert.deepEqual(
    legacy.map((account) => account.mid),
    ['486906719', '300000000', '669334488', '402585256', '37791459', '1074051227']
  );
  assert.deepEqual(
    legacy.map((account) => account.enabled),
    [false, true, false, false, false, false]
  );
  assert.equal(legacy[0].name, '我的索尼备注');

  // Once the current revision is stored, explicit choices (and a cleared list) persist.
  const version2 = core.applyPriorityAccountDefaults(
    [
      { mid: '486906719', enabled: true },
      { mid: '669334488', enabled: false },
    ],
    core.PRIORITY_DEFAULTS_VERSION
  );
  assert.deepEqual(
    version2.map((account) => [account.mid, account.enabled]),
    [
      ['486906719', true],
      ['669334488', false],
    ]
  );
  assert.deepEqual(
    core.applyPriorityAccountDefaults([], core.PRIORITY_DEFAULTS_VERSION),
    []
  );
  assert.deepEqual(
    core
      .applyPriorityAccountDefaults(fresh, core.PRIORITY_DEFAULTS_VERSION)
      .map((account) => account.mid),
    fresh.map((account) => account.mid)
  );

  // Custom accounts keep their slots; built-ins append disabled while the configured cap allows.
  const custom = Array.from({ length: 5 }, (_, index) => ({
    mid: String(300000000 + index),
    name: `我关注的 ${index + 1}`,
  }));
  const full = core.applyPriorityAccountDefaults(custom, undefined);
  assert.deepEqual(
    full.slice(0, 5).map((account) => account.mid),
    custom.map((account) => account.mid)
  );
  assert.equal(full.length, 10);
  assert.ok(full.slice(0, 5).every((account) => account.enabled));
  assert.ok(full.slice(5).every((account) => !account.enabled));
});

test('relevance scoring puts exact and phrase matches ahead of fuzzy matches', () => {
  const exact = core.relevanceScore('晴天', { title: '晴天', author: '周杰伦' });
  const bracketed = core.relevanceScore('晴天', { title: '《晴天》- 周杰伦', author: '周杰伦' });
  const fuzzy = core.relevanceScore('晴天', { title: '明天晴空万里', author: '龚俊' });
  assert.ok(exact > bracketed);
  assert.ok(bracketed > fuzzy);

  const fullQuery = core.relevanceScore('周杰伦 晴天', { title: '周杰伦 - 晴天' });
  const oneTerm = core.relevanceScore('周杰伦 晴天', { title: '晴天' });
  assert.ok(fullQuery > oneTerm);
  assert.ok(core.relevanceScore('周杰伦晴天', { title: '周杰伦 - 晴天' }) > 0);

  const sorted = core.sortTracksByRelevance(
    [{ title: '明天晴空万里' }, { title: '晴天' }, { title: '《晴天》- 周杰伦' }],
    '晴天'
  );
  assert.equal(sorted[0].title, '晴天');
  assert.equal(sorted[sorted.length - 1].title, '明天晴空万里');
  const stable = core.sortTracksByRelevance([{ title: '甲' }, { title: '乙' }], '无关词');
  assert.deepEqual(
    stable.map((track) => track.title),
    ['甲', '乙']
  );
});

test('rankPriorityCandidates follows the selected sort across merged accounts', () => {
  const tracks = [
    { bvid: 'A', title: '明天晴空万里', viewCount: 100, publishedAt: 300, favoriteCount: 0 },
    { bvid: 'B', title: '晴天', viewCount: 10, publishedAt: 100, favoriteCount: 0 },
    { bvid: 'C', title: '晴天娃娃', viewCount: 50, publishedAt: 200, favoriteCount: 3 },
  ];
  assert.deepEqual(
    core.rankPriorityCandidates(tracks, '晴天', 'totalrank').map((track) => track.bvid),
    ['B', 'C', 'A']
  );
  assert.deepEqual(
    core.rankPriorityCandidates(tracks, '晴天', 'click').map((track) => track.bvid),
    ['A', 'C', 'B']
  );
  assert.deepEqual(
    core.rankPriorityCandidates(tracks, '晴天', 'pubdate').map((track) => track.bvid),
    ['A', 'C', 'B']
  );
  assert.deepEqual(
    core.rankPriorityCandidates(tracks, '晴天', 'stow').map((track) => track.bvid),
    ['C', 'A', 'B']
  );
  const noFavourites = tracks.map((track) => ({ ...track, favoriteCount: 0 }));
  assert.deepEqual(
    core.rankPriorityCandidates(noFavourites, '晴天', 'stow').map((track) => track.bvid),
    ['A', 'B', 'C']
  );
});

test('priority usage flags enabled accounts shown five times with no plays', () => {
  const stats = {
    '486906719': { searches: 5, plays: 0 },
    '669334488': { searches: 4, plays: 0 },
    '402585256': { searches: 5, plays: 1 },
    '37791459': { searches: 9, plays: 0 },
  };
  assert.equal(core.PRIORITY_USAGE_THRESHOLD, 5);
  assert.equal(
    core.isPriorityAccountUnderused({ mid: '486906719', enabled: true }, stats),
    true
  );
  assert.equal(
    core.isPriorityAccountUnderused({ mid: '669334488', enabled: true }, stats),
    false
  );
  assert.equal(
    core.isPriorityAccountUnderused({ mid: '402585256', enabled: true }, stats),
    false
  );
  assert.equal(
    core.isPriorityAccountUnderused({ mid: '37791459', enabled: true }, stats),
    true
  );
  assert.equal(
    core.isPriorityAccountUnderused({ mid: '37791459', enabled: false }, stats),
    false
  );
  assert.deepEqual(core.priorityUsage(stats, 'missing'), { searches: 0, plays: 0 });
});

test('priority usage and attribution sanitizers reject junk and cap stored history', () => {
  const stats = core.normalizePriorityStats({
    '486906719': { searches: '5', plays: 2.9 },
    bad: { searches: 5, plays: 0 },
    '669334488': { searches: -1, plays: 0 },
    '402585256': { searches: 0, plays: 3 },
  });
  assert.deepEqual(stats, {
    '486906719': { searches: 5, plays: 2 },
    '402585256': { searches: 0, plays: 3 },
  });

  const raw = {};
  for (let index = 0; index < 802; index += 1) {
    raw['BV' + index.toString(36).toUpperCase().padStart(10, '0')] = '486906719';
  }
  raw['not-a-bvid'] = '486906719';
  raw['BV1Y7LbztEQE'] = 'bad-mid';
  const attribution = core.normalizePriorityAttribution(raw);
  assert.equal(Object.keys(attribution).length, core.PRIORITY_ATTRIBUTION_LIMIT);
  assert.equal(attribution['not-a-bvid'], undefined);
  assert.equal(attribution['BV1Y7LbztEQE'], undefined);
  assert.equal(attribution['BV' + (801).toString(36).toUpperCase().padStart(10, '0')], '486906719');
});

test('weighted ranking uses 4:3:3 globally and 9:1 for priority-account candidates', () => {
  assert.deepEqual(core.GLOBAL_RANK_WEIGHTS, {
    similarity: 0.4,
    plays: 0.3,
    favorites: 0.3,
  });
  assert.deepEqual(core.PRIORITY_ACCOUNT_RANK_WEIGHTS, {
    similarity: 0.9,
    plays: 0.1,
    favorites: 0,
  });
  assert.equal(core.SHORT_VIDEO_THRESHOLD_SECONDS, 50);
  assert.equal(core.SHORT_VIDEO_SCORE_FACTOR, 0.05);

  const tracks = [
    { id: 'A', title: '晴天', viewCount: 100, favoriteCount: 1, durationSeconds: 200 },
    { id: 'B', title: '晴天', viewCount: 100000, favoriteCount: 1000, durationSeconds: 200 },
    { id: 'C', title: '明天晴空万里', viewCount: 1000000, favoriteCount: 10000, durationSeconds: 200 },
    { id: 'D', title: '晴天', viewCount: 10000000, favoriteCount: 100000, durationSeconds: 49 },
    { id: 'E', title: '晴天', viewCount: 10000000, favoriteCount: 100000, durationSeconds: 50 },
  ];
  const global = core.rankTracksByWeightedScore(tracks, '晴天').map((track) => track.id);
  assert.deepEqual(global, ['E', 'B', 'A', 'C', 'D']);

  // Priority results ignore favourites and give similarity nine times the play weight.
  const popularityVsSimilarity = [
    { id: 'exact', title: '晴天', viewCount: 1, favoriteCount: 0, durationSeconds: 200 },
    { id: 'fuzzy', title: '明天晴空万里', viewCount: 1000000, favoriteCount: 100000, durationSeconds: 200 },
  ];
  assert.equal(
    core.rankTracksByWeightedScore(
      popularityVsSimilarity,
      '晴天',
      core.PRIORITY_ACCOUNT_RANK_WEIGHTS
    )[0].id,
    'exact'
  );
  assert.equal(core.rankTracksByWeightedScore(popularityVsSimilarity, '晴天')[0].id, 'fuzzy');

  const favouritesIgnored = [
    { id: 'fav', title: '晴天', viewCount: 1000, favoriteCount: 999999, durationSeconds: 200 },
    { id: 'plays', title: '晴天', viewCount: 200000, favoriteCount: 0, durationSeconds: 200 },
  ];
  assert.equal(
    core.rankTracksByWeightedScore(
      favouritesIgnored,
      '晴天',
      core.PRIORITY_ACCOUNT_RANK_WEIGHTS
    )[0].id,
    'plays'
  );

  // Explicit sorts stay pure: a short video can still lead "最多播放".
  const explicitSort = [
    {
      id: 'long-quiet',
      title: '晴天',
      viewCount: 1,
      favoriteCount: 9,
      publishedAt: 100,
      durationSeconds: 200,
    },
    {
      id: 'short-popular',
      title: '晴天',
      viewCount: 999999,
      favoriteCount: 999,
      publishedAt: 400,
      durationSeconds: 30,
    },
  ];
  assert.equal(
    core.rankPriorityCandidates(explicitSort, '晴天', 'click')[0].id,
    'short-popular'
  );
});

function playlistTestTrack(index, overrides = {}) {
  return {
    bvid: 'BV' + index.toString(36).toUpperCase().padStart(10, '0'),
    title: `测试歌曲 ${index}`,
    author: '测试 UP 主',
    cover: 'https://i0.hdslb.com/bfs/archive/test.jpg',
    durationSeconds: 180 + index,
    description: `第 ${index} 首测试歌曲`,
    ...overrides,
  };
}

test('createPlaylistDocument exports a versioned, deduplicated playlist', () => {
  const first = playlistTestTrack(1);
  const second = playlistTestTrack(2);
  const doc = core.createPlaylistDocument(
    [first, first, { bvid: 'invalid' }, second],
    '我的收藏'
  );
  assert.equal(doc.format, core.PLAYLIST_FORMAT);
  assert.equal(doc.version, core.PLAYLIST_VERSION);
  assert.equal(doc.app, 'BiliTune');
  assert.equal(doc.name, '我的收藏');
  assert.equal(doc.trackCount, 2);
  assert.deepEqual(doc.tracks.map((track) => track.bvid), [first.bvid, second.bvid]);
  assert.ok(doc.exportedAt);

  const parsed = core.parsePlaylistDocument(JSON.stringify(doc));
  assert.equal(parsed.ok, true);
  assert.equal(parsed.name, '我的收藏');
  assert.equal(parsed.tracks.length, 2);
  assert.equal(parsed.invalidCount, 0);
  assert.equal(parsed.duplicateCount, 0);
});

test('parsePlaylistDocument rejects non-playlist files and counts bad entries', () => {
  const first = playlistTestTrack(3);
  const second = playlistTestTrack(4);
  assert.equal(core.parsePlaylistDocument('{broken').ok, false);
  assert.equal(
    core.parsePlaylistDocument(JSON.stringify({ format: 'other', tracks: [] })).ok,
    false
  );
  assert.equal(core.parsePlaylistDocument(JSON.stringify({ tracks: 'nope' })).ok, false);

  const plainArray = core.parsePlaylistDocument(
    JSON.stringify([first, { bvid: 'bad' }, first, { bvid: second.bvid }])
  );
  assert.equal(plainArray.ok, true);
  assert.deepEqual(
    plainArray.tracks.map((track) => track.bvid),
    [first.bvid, second.bvid]
  );
  assert.equal(plainArray.invalidCount, 1);
  assert.equal(plainArray.duplicateCount, 1);
  assert.equal(plainArray.tracks[1].title, `B 站视频 ${second.bvid}`);

  const withBom = core.parsePlaylistDocument(
    '\uFEFF' + JSON.stringify({ format: core.PLAYLIST_FORMAT, version: 1, tracks: [first] })
  );
  assert.equal(withBom.ok, true);
  assert.equal(withBom.tracks.length, 1);
});

test('mergePlaylistTracks keeps existing favourites, deduplicates and respects the limit', () => {
  const first = playlistTestTrack(5);
  const second = playlistTestTrack(6);
  const third = playlistTestTrack(7);
  const merged = core.mergePlaylistTracks(
    [first],
    [first, { bvid: 'bad' }, second, third],
    2
  );
  assert.deepEqual(
    merged.favorites.map((track) => track.bvid),
    [first.bvid, second.bvid]
  );
  assert.equal(merged.added, 1);
  assert.equal(merged.duplicateCount, 1);
  assert.equal(merged.invalidCount, 1);
  assert.equal(merged.overflowCount, 1);
  assert.equal(core.PLAYLIST_MAX_TRACKS, 500);
  assert.equal(core.PLAYLIST_MAX_FILE_BYTES, 4 * 1024 * 1024);
});

test('favourite folder titles carry the local collection name and fit Bilibili title limits', () => {
  const title = core.favoriteFolderTitle('我的收藏', 1);
  assert.equal(title, 'BiliTune-我的收藏-01');
  assert.deepEqual(core.parseFavoriteFolderTitle(title), { name: '我的收藏', volume: 1 });
  assert.deepEqual(core.parseFavoriteFolderTitle('BiliTune-日语歌-02'), {
    name: '日语歌',
    volume: 2,
  });
  assert.equal(core.parseFavoriteFolderTitle('BiliTune 01'), null);
  assert.deepEqual(core.parseLegacyFavoriteFolderTitle('BiliTune 01'), { volume: 1 });
  assert.equal(core.favoriteFolderTitle('12345678', 1).length, 20);
  assert.equal(core.validateFavoriteCollectionName('日语歌').ok, true);
  assert.equal(core.validateFavoriteCollectionName('123456789').ok, false);
  assert.equal(core.validateFavoriteCollectionName('   ').ok, false);
});

test('favourite folder URLs resolve Space share links, media ids and medialist links', () => {
  assert.deepEqual(
    core.parseFavoriteFolderUrl(
      'https://space.bilibili.com/169531/favlist?fid=48311409&ftype=create'
    ),
    { mid: '169531', fid: '48311409', mediaId: null }
  );
  assert.deepEqual(
    core.parseFavoriteFolderUrl('space.bilibili.com/169531/favlist?fid=123'),
    { mid: '169531', fid: '123', mediaId: null }
  );
  assert.deepEqual(core.parseFavoriteFolderUrl('4831140931'), {
    mid: null,
    fid: null,
    mediaId: '4831140931',
  });
  assert.deepEqual(core.parseFavoriteFolderUrl('https://www.bilibili.com/medialist/play/4831140931'), {
    mid: null,
    fid: null,
    mediaId: '4831140931',
  });
  assert.deepEqual(core.parseFavoriteFolderUrl('https://www.bilibili.com/list/ml4831140931'), {
    mid: null,
    fid: null,
    mediaId: '4831140931',
  });
  assert.equal(core.parseFavoriteFolderUrl('https://example.com/not-a-fav'), null);
  assert.equal(core.parseFavoriteFolderUrl('not a link'), null);
});

test('favourite collections sanitize, deduplicate and migrate legacy favourites', () => {
  const one = playlistTestTrack(1);
  const two = playlistTestTrack(2);
  const migrated = core.normalizeFavoriteCollections(null, [one, two, one]);
  assert.equal(migrated.length, 1);
  assert.equal(migrated[0].id, 'default');
  assert.deepEqual(migrated[0].tracks.map((track) => track.bvid), [one.bvid, two.bvid]);

  const collections = core.normalizeFavoriteCollections(
    [
      {
        id: 'fav-a',
        name: '日语歌',
        kind: 'managed',
        tracks: [one],
        remote: {
          mid: '169531',
          folders: [{ id: '4831140931', fid: '48311409', title: 'BiliTune-日语歌-01', volume: 1, mediaCount: 3 }],
        },
      },
      {
        id: 'fav-a',
        name: '重复 ID',
        kind: 'managed',
        tracks: [],
      },
      {
        id: 'fav-b',
        name: '导入',
        kind: 'imported',
        tracks: [two],
        source: { kind: 'bilibili', url: 'https://space.bilibili.com/1/favlist?fid=2', mid: '1', mediaId: '2', ownerName: 'UP', importedAt: 10 },
      },
    ],
    [one]
  );
  assert.deepEqual(collections.map((collection) => collection.id), ['fav-a', 'fav-b']);
  assert.equal(collections[0].name, '日语歌');
  assert.equal(collections[0].remote.mid, '169531');
  assert.equal(collections[0].remote.folders[0].mediaCount, 3);
  assert.equal(collections[1].kind, 'imported');
  assert.equal(collections[1].source.kind, 'bilibili');
  assert.equal(collections[1].source.ownerName, 'UP');
});
