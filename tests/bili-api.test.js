'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  BiliApi,
  BiliApiError,
  decodeEntities,
  cleanHtmlText,
  normalizeSearchItem,
  normalizeVideoPayload,
  getWbiMixinKey,
  signWbiParams,
  createSpaceDmParams,
  normalizeSpaceSearchPayload,
  mapSpaceOrder,
  matchesSpaceDuration,
} = require('../src/main/bili-api');

function jsonResponse(payload, status = 200) {
  return {
    status,
    text: async () => JSON.stringify(payload),
  };
}

function fakeSession(handler, cookies = []) {
  const calls = [];
  return {
    calls,
    fetch: async (url) => {
      calls.push(String(url));
      return handler(String(url), calls.length);
    },
    cookies: { get: async () => cookies },
  };
}

const SEARCH_PAYLOAD = {
  code: 0,
  message: 'OK',
  data: {
    page: 1,
    pagesize: 30,
    numResults: 1000,
    numPages: 34,
    result: [
      {
        bvid: 'BV1BZbSzZEGT',
        title: '【<em class="keyword">晴天</em>】&amp; 周杰伦',
        author: 'UP &amp; 主',
        pic: '//i0.hdslb.com/bfs/archive/abc.jpg',
        duration: '4:30',
        play: 12345,
        favorites: 678,
        pubdate: 1700000000,
        description: '<em class="keyword">desc</em>',
        is_union_video: 0,
      },
      { bvid: 'BV1d4411N7zD', title: '广告', is_union_video: 1 },
      { bvid: 'not-a-bvid', title: 'bad' },
    ],
  },
};

test('decodeEntities handles named and numeric entities', () => {
  assert.equal(decodeEntities('A &amp; B &lt;3 &#x5F20; &#24352; &hellip;'), 'A & B <3 张 张 …');
  assert.equal(decodeEntities('unknown &nope; entity'), 'unknown &nope; entity');
  assert.equal(cleanHtmlText('<em class="keyword">晴天</em> &amp; <b>周杰伦</b>'), '晴天 & 周杰伦');
});

test('normalizeSearchItem shapes API data and skips ads', () => {
  const item = normalizeSearchItem(SEARCH_PAYLOAD.data.result[0]);
  assert.equal(item.bvid, 'BV1BZbSzZEGT');
  assert.equal(item.title, '【晴天】& 周杰伦');
  assert.equal(item.author, 'UP & 主');
  assert.equal(item.cover, 'https://i0.hdslb.com/bfs/archive/abc.jpg@672w_378h_1c.webp');
  assert.equal(item.durationSeconds, 270);
  assert.equal(item.viewCount, 12345);
  assert.equal(item.favoriteCount, 678);
  assert.equal(normalizeSearchItem(SEARCH_PAYLOAD.data.result[1]), null);
});

test('normalizeVideoPayload shapes the video detail endpoint', () => {
  const video = normalizeVideoPayload({
    bvid: 'BV1BZbSzZEGT',
    title: '<em>晴天</em>',
    pic: '//i0.hdslb.com/bfs/archive/abc.jpg',
    duration: 270,
    desc: 'desc',
    pubdate: 1700000000,
    owner: { name: 'VV音乐局' },
    stat: { view: 100, favorite: 20 },
  });
  assert.equal(video.title, '晴天');
  assert.equal(video.author, 'VV音乐局');
  assert.equal(video.cover, 'https://i0.hdslb.com/bfs/archive/abc.jpg@960w_540h_1c.webp');
  assert.equal(video.durationSeconds, 270);
  assert.equal(video.viewCount, 100);
  assert.equal(video.favoriteCount, 20);
});

test('search sends the expected filters and caches identical requests', async () => {
  const session = fakeSession(() => jsonResponse(SEARCH_PAYLOAD));
  const api = new BiliApi(session);
  const first = await api.search({
    keyword: '  周杰伦 晴天  ',
    page: 1,
    order: 'click',
    duration: '1',
  });
  assert.equal(session.calls.length, 1);
  assert.equal(first.keyword, '周杰伦 晴天');
  assert.equal(first.order, 'click');
  assert.equal(first.duration, '1');
  assert.equal(first.items.length, 1);
  assert.equal(first.total, 1000);
  assert.equal(first.totalPages, 34);
  const url = new URL(session.calls[0]);
  assert.equal(url.origin + url.pathname, 'https://api.bilibili.com/x/web-interface/search/type');
  assert.equal(url.searchParams.get('search_type'), 'video');
  assert.equal(url.searchParams.get('keyword'), '周杰伦 晴天');
  assert.equal(url.searchParams.get('page'), '1');
  assert.equal(url.searchParams.get('page_size'), '30');
  assert.equal(url.searchParams.get('order'), 'click');
  assert.equal(url.searchParams.get('duration'), '1');

  await api.search({ keyword: '周杰伦 晴天', page: 1, order: 'click', duration: '1' });
  assert.equal(session.calls.length, 1, 'same query should hit the cache');

  await api.search({ keyword: '周杰伦 晴天', page: 1, order: 'totalrank', duration: 'all' });
  assert.equal(session.calls.length, 2);
  assert.equal(new URL(session.calls[1]).searchParams.has('duration'), false);
});

test('search validates input and surfaces Bilibili errors', async () => {
  const session = fakeSession(() => jsonResponse({ code: 0, data: { result: [] } }));
  const api = new BiliApi(session);
  await assert.rejects(() => api.search({ keyword: '   ' }), (error) => {
    assert.ok(error instanceof BiliApiError);
    assert.equal(error.code, 'EMPTY_QUERY');
    return true;
  });
  assert.equal(session.calls.length, 0);

  const failing = new BiliApi(
    fakeSession(() => jsonResponse({ code: -400, message: '请求错误' }, 200))
  );
  await assert.rejects(() => failing.search({ keyword: '测试' }), (error) => {
    assert.equal(error.code, 'BILI_-400');
    assert.match(error.message, /请求错误/);
    return true;
  });
});

test('a 412 risk-control response is reported as RATE_LIMITED without parsing HTML', async () => {
  const session = fakeSession(() => ({ status: 412, text: async () => '<html>blocked</html>' }));
  const api = new BiliApi(session);
  await assert.rejects(() => api._request('https://api.bilibili.com/test', { retries: 0 }), (error) => {
    assert.ok(error instanceof BiliApiError);
    assert.equal(error.code, 'RATE_LIMITED');
    return true;
  });
});

test('getVideo rejects invalid ids and normalizes valid detail data', async () => {
  const session = fakeSession(() =>
    jsonResponse({
      code: 0,
      data: {
        bvid: 'BV1BZbSzZEGT',
        title: '晴天',
        pic: '//i0.hdslb.com/bfs/archive/abc.jpg',
        duration: 270,
        owner: { name: 'VV音乐局' },
        stat: { view: 10, favorite: 2 },
      },
    })
  );
  const api = new BiliApi(session);
  await assert.rejects(() => api.getVideo('not-a-bvid'), (error) => error.code === 'BAD_BVID');
  const video = await api.getVideo('BV1BZbSzZEGT');
  assert.equal(video.title, '晴天');
  assert.equal(video.durationSeconds, 270);
  assert.equal(session.calls.length, 1);
});

test('getAccount checks cookies, reads nav state, and degrades gracefully', async () => {
  const loggedOut = new BiliApi(fakeSession(() => jsonResponse({ code: -101 }), []));
  assert.deepEqual(await loggedOut.getAccount(), { loggedIn: false, checked: true });

  const loggedIn = new BiliApi(
    fakeSession(
      () =>
        jsonResponse({
          code: 0,
          data: {
            isLogin: true,
            mid: 123,
            uname: ' 测试用户 ',
            face: 'https://i0.hdslb.com/bfs/face/abc.jpg',
            level_info: { current_level: 5 },
          },
        }),
      [{ name: 'SESSDATA' }]
    )
  );
  const account = await loggedIn.getAccount();
  assert.equal(account.loggedIn, true);
  assert.equal(account.uname, '测试用户');
  assert.equal(account.level, 5);
  assert.equal(account.mid, 123);
});

const SPACE_PAYLOAD = {
  code: 0,
  message: 'OK',
  data: {
    page: { pn: 1, ps: 20, count: 4 },
    list: {
      vlist: [
        {
          bvid: 'BV1Y7LbztEQE',
          title: '<em class="keyword">晴天</em> 蒋卓嘉',
          author: '索尼音乐中国',
          pic: '//i0.hdslb.com/bfs/archive/space-a.jpg',
          length: '02:50',
          play: 1457,
          created: 1745390213,
          description: '测试视频',
        },
        {
          bvid: 'BV13N41157HQ',
          title: '龚俊「明天晴空万里」',
          pic: '//i0.hdslb.com/bfs/archive/space-b.jpg',
          length: '03:43',
          play: 130,
          favorites: 12,
          created: 1702011075,
        },
        { bvid: 'BV1Y7LbztEQE', title: '重复视频' },
        { bvid: 'not-a-bvid', title: '无效视频' },
      ],
    },
  },
};

test('WBI signing matches the known mixin fixture and strips forbidden characters', () => {
  const mixinKey = getWbiMixinKey(
    'https://i0.hdslb.com/bfs/wbi/7cd084941338484aae1ad9425b84077c.png',
    'https://i0.hdslb.com/bfs/wbi/4932caff0ff746eab6f01bf08b70ac45.png'
  );
  assert.equal(mixinKey, 'ea1db124af3c7062474693fa704f4ff8');
  const signed = signWbiParams(
    { foo: 'bar', z: 'a b', junk: 'a!b(c)*' },
    mixinKey,
    1700000000
  );
  assert.equal(signed.wts, 1700000000);
  assert.equal(signed.query, 'foo=bar&junk=abc&wts=1700000000&z=a%20b');
  assert.equal(signed.w_rid, '62029a933add7288a9ea48261e027854');
});

test('space DM params are compact JSON and deterministic when random is fixed', () => {
  const first = createSpaceDmParams(() => 0.5);
  const second = createSpaceDmParams(() => 0.5);
  assert.deepEqual(first, second);
  assert.equal(first.dm_img_list, '[]');
  assert.ok(first.dm_img_str.length > 8);
  assert.ok(first.dm_cover_img_str.length > 8);
  assert.equal(first.dm_img_inter.includes(' '), false);
  const inter = JSON.parse(first.dm_img_inter);
  assert.deepEqual(inter.ds, []);
  assert.equal(inter.wh.length, 3);
  assert.equal(inter.of.length, 3);
});

test('normalizeSpaceSearchPayload shapes upload rows and applies the duration filter', () => {
  const parsed = normalizeSpaceSearchPayload(SPACE_PAYLOAD, {
    fallbackAuthor: '索尼音乐中国',
    duration: 'all',
  });
  assert.equal(parsed.total, 4);
  assert.equal(parsed.page, 1);
  assert.equal(parsed.pageSize, 20);
  assert.equal(parsed.items.length, 2);
  assert.equal(parsed.items[0].bvid, 'BV1Y7LbztEQE');
  assert.equal(parsed.items[0].title, '晴天 蒋卓嘉');
  assert.equal(parsed.items[0].author, '索尼音乐中国');
  assert.equal(
    parsed.items[0].cover,
    'https://i0.hdslb.com/bfs/archive/space-a.jpg@672w_378h_1c.webp'
  );
  assert.equal(parsed.items[0].durationSeconds, 170);
  assert.equal(parsed.items[0].viewCount, 1457);
  assert.equal(parsed.items[0].favoriteCount, 0);
  assert.equal(parsed.items[1].favoriteCount, 12);
  assert.equal(
    normalizeSpaceSearchPayload(SPACE_PAYLOAD, { duration: '2' }).items.length,
    0
  );
});

test('space sort mapping and duration buckets follow Bilibili options', () => {
  assert.equal(mapSpaceOrder('click'), 'click');
  assert.equal(mapSpaceOrder('pubdate'), 'pubdate');
  assert.equal(mapSpaceOrder('stow'), 'stow');
  assert.equal(mapSpaceOrder('totalrank'), 'pubdate');
  assert.equal(matchesSpaceDuration(600, '1'), true);
  assert.equal(matchesSpaceDuration(601, '1'), false);
  assert.equal(matchesSpaceDuration(601, '2'), true);
  assert.equal(matchesSpaceDuration(1800, '2'), true);
  assert.equal(matchesSpaceDuration(1801, '3'), true);
  assert.equal(matchesSpaceDuration(3601, '4'), true);
  assert.equal(matchesSpaceDuration(0, '1'), false);
  assert.equal(matchesSpaceDuration(999, 'all'), true);
});

function spaceApi(pageFetch, cookies = [{ name: 'SESSDATA' }]) {
  const api = new BiliApi({
    cookies: { get: async () => cookies },
    fetch: async () => {
      throw new Error('session.fetch should not be called for space search');
    },
  });
  api._wbiCache = {
    mixinKey: '0123456789abcdef0123456789abcdef',
    expiresAt: Date.now() + 60000,
  };
  api.pageFetch = pageFetch;
  return api;
}

test('searchPriorityAccounts signs requests, caches hits and returns Bilibili tracks', async () => {
  const calls = [];
  const api = spaceApi(async (url) => {
    calls.push(url);
    return { status: 200, text: JSON.stringify(SPACE_PAYLOAD) };
  });
  const params = {
    keyword: '晴天',
    accounts: [{ mid: '486906719', name: '索尼音乐中国' }],
    order: 'click',
    duration: 'all',
    page: 1,
    pageSize: 20,
  };
  const result = await api.searchPriorityAccounts(params);
  assert.equal(calls.length, 1);
  assert.equal(result.searched, 1);
  assert.equal(result.errors.length, 0);
  assert.equal(result.items.length, 2);
  assert.equal(result.items[0].title, '晴天 蒋卓嘉');
  assert.equal(result.items[0].url, 'https://www.bilibili.com/video/BV1Y7LbztEQE');
  assert.equal(result.origins.BV1Y7LbztEQE, '486906719');
  assert.equal(result.origins.BV13N41157HQ, '486906719');
  assert.deepEqual(result.matches, { '486906719': 2 });

  const url = new URL(calls[0]);
  assert.equal(url.origin + url.pathname, 'https://api.bilibili.com/x/space/wbi/arc/search');
  assert.equal(url.searchParams.get('mid'), '486906719');
  assert.equal(url.searchParams.get('keyword'), '晴天');
  assert.equal(url.searchParams.get('order'), 'click');
  assert.equal(url.searchParams.get('ps'), '20');
  assert.equal(url.searchParams.get('pn'), '1');
  assert.equal(url.searchParams.get('order_avoided'), 'true');
  assert.equal(url.searchParams.get('web_location'), '333.1387');
  assert.equal(url.searchParams.get('w_rid').length, 32);
  assert.match(url.searchParams.get('wts'), /^\d{10}$/);
  assert.match(url.searchParams.get('x-bili-locale-json'), /c_locale/);
  assert.match(url.searchParams.get('dm_img_inter'), /"wh"/);

  await api.searchPriorityAccounts(params);
  assert.equal(calls.length, 1, 'an identical priority search should hit the cache');
});

test('priority search reports login-required without network calls when logged out', async () => {
  const calls = [];
  const api = spaceApi(async (url) => {
    calls.push(url);
    return { status: 200, text: JSON.stringify(SPACE_PAYLOAD) };
  }, []);
  const result = await api.searchPriorityAccounts({
    keyword: '晴天',
    accounts: [
      { mid: '486906719', name: '索尼音乐中国' },
      { mid: '123456789', name: '另一个账号' },
    ],
  });
  assert.equal(calls.length, 0);
  assert.equal(result.items.length, 0);
  assert.equal(result.searched, 0);
  assert.deepEqual(result.origins, {});
  assert.deepEqual(result.matches, {});
  assert.equal(result.errors.length, 2);
  assert.equal(result.errors[0].code, 'LOGIN_REQUIRED');
});

test('priority search preserves account order and deduplicates videos across accounts', async () => {
  const calls = [];
  const secondPayload = {
    code: 0,
    message: 'OK',
    data: {
      page: { pn: 1, ps: 20, count: 2 },
      list: {
        vlist: [
          { bvid: 'BV1Y7LbztEQE', title: '重复的晴天视频', length: '02:50', play: 10 },
          { bvid: 'BV1xx411c7mD', title: '来自第二个账号的视频', length: '04:00', play: 9 },
        ],
      },
    },
  };
  const api = spaceApi(async (url) => {
    calls.push(url);
    return {
      status: 200,
      text: JSON.stringify(calls.length === 1 ? SPACE_PAYLOAD : secondPayload),
    };
  });
  const result = await api.searchPriorityAccounts({
    keyword: '晴天',
    accounts: [
      { mid: '486906719', name: '索尼音乐中国' },
      { mid: '200000001', name: '第二个账号' },
    ],
  });
  assert.equal(calls.length, 2);
  assert.equal(result.searched, 2);
  assert.equal(result.errors.length, 0);
  assert.deepEqual(
    result.items.map((item) => item.bvid),
    ['BV1Y7LbztEQE', 'BV13N41157HQ', 'BV1xx411c7mD']
  );
  assert.equal(result.items[2].author, '第二个账号');
  assert.equal(result.origins.BV1Y7LbztEQE, '486906719');
  assert.equal(result.origins.BV1xx411c7mD, '200000001');
  assert.deepEqual(result.matches, { '486906719': 2, '200000001': 2 });
});

test('a risk-control error stops further accounts but keeps earlier successes', async () => {
  const calls = [];
  const api = spaceApi(async (url) => {
    calls.push(url);
    if (calls.length === 1) return { status: 200, text: JSON.stringify(SPACE_PAYLOAD) };
    if (calls.length === 2) {
      return {
        status: 200,
        text: JSON.stringify({ code: -352, message: '风控校验失败', ttl: 1 }),
      };
    }
    return { status: 200, text: JSON.stringify(SPACE_PAYLOAD) };
  });
  const result = await api.searchPriorityAccounts({
    keyword: '晴天',
    accounts: [
      { mid: '486906719', name: '索尼音乐中国' },
      { mid: '123456789', name: '可能触发风控的账号' },
      { mid: '987654321', name: '还未查询的账号' },
    ],
  });
  assert.equal(calls.length, 2);
  assert.equal(result.items.length, 2);
  assert.equal(result.searched, 1);
  assert.equal(result.errors.length, 1);
  assert.equal(result.errors[0].code, 'LOGIN_REQUIRED');
});

test('a 412 response is surfaced as a priority rate limit error', async () => {
  const api = spaceApi(async () => ({ status: 412, text: '<html>blocked</html>' }));
  const result = await api.searchPriorityAccounts({
    keyword: '晴天',
    accounts: [{ mid: '486906719', name: '索尼音乐中国' }],
  });
  assert.equal(result.items.length, 0);
  assert.equal(result.searched, 0);
  assert.equal(result.errors[0].code, 'PRIORITY_RATE_LIMITED');
});

test('getAccountCard resolves a space account and validates its uid', async () => {
  const session = fakeSession(() =>
    jsonResponse({
      code: 0,
      data: {
        card: {
          mid: '486906719',
          name: '索尼音乐中国',
          face: '//i2.hdslb.com/bfs/face/avatar.jpg',
          fans: 970171,
        },
        archive_count: 261671,
      },
    })
  );
  const api = new BiliApi(session);
  const account = await api.getAccountCard('486906719');
  assert.deepEqual(account, {
    mid: '486906719',
    name: '索尼音乐中国',
    face: 'https://i2.hdslb.com/bfs/face/avatar.jpg',
    fans: 970171,
    archiveCount: 261671,
    enabled: true,
  });
  assert.equal(session.calls.length, 1);
  await assert.rejects(() => api.getAccountCard('abc'), (error) => error.code === 'BAD_MID');
});
