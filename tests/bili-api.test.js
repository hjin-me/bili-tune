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
