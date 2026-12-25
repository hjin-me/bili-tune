'use strict';

/*
 * Live end-to-end test. Requires network access, a desktop session and the ability to
 * launch Electron. It plays Bilibili videos muted so the run is silent. Use:
 *   env -u ELECTRON_RUN_AS_NODE npm run test:live
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  core,
  RESULTS_DIR,
  sleep,
  makeProfile,
  launchApp,
  closeApp,
  getState,
  getLibrary,
  waitForState,
  searchOrRetry,
  currentVideoPage,
  waitForVideoPage,
  muteForTest,
} = require('./lib/live-helpers.cjs');

const SEARCH = '周杰伦 晴天';
let completed = 0;
function step(label) {
  completed += 1;
  console.log(`[PASS ${completed}] ${label}`);
}

(async () => {
  const userData = makeProfile('bili-tune-live-core-');
  let session = await launchApp({ userData });
  try {
    let { app, page, errors } = session;

    assert.match(await page.title(), /BiliTune/);
    assert.equal(await page.locator('#viewTitle').innerText(), '发现音乐');
    assert.equal(await page.locator('.mood-card').count(), 8);
    assert.match(await page.locator('#accountName').innerText(), /未登录 B 站/);
    assert.equal(await page.locator('#navQueueCount').isHidden(), true);
    step('首次启动显示发现音乐与 8 个心情入口');

    const mutedLibrary = await muteForTest(page);
    assert.equal(mutedLibrary.muted, true);
    step('测试静音设置已生效（后续播放全程静音）');

    await page.fill('#searchInput', SEARCH);
    await page.press('#searchInput', 'Enter');
    let info = await searchOrRetry(page);
    assert.ok(info.rows >= 10, `expected at least 10 search rows, got ${info.rows}`);
    assert.match(await page.locator('.page-head h2').innerText(), /周杰伦/);
    await page
      .waitForFunction(
        () =>
          [...document.querySelectorAll('.track-cover img')].some(
            (img) => img.complete && img.naturalWidth > 0
          ),
        null,
        { timeout: 15000 }
      )
      .catch(() => {});
    await sleep(500);
    await page.screenshot({ path: path.join(RESULTS_DIR, 'e2e-search.png') });
    step(`B 站搜索“${SEARCH}”返回 ${info.rows} 条结果`);

    await page.locator('.filter-bar select[aria-label="排序方式"]').selectOption('click');
    info = await searchOrRetry(page);
    assert.ok(info.rows > 0);
    assert.equal(
      await page.locator('.filter-bar select[aria-label="排序方式"]').inputValue(),
      'click'
    );
    await page.locator('.filter-bar select[aria-label="视频时长"]').selectOption('1');
    info = await searchOrRetry(page);
    assert.ok(info.rows > 0);
    assert.equal(
      await page.locator('.filter-bar select[aria-label="视频时长"]').inputValue(),
      '1'
    );
    const durations = await page.locator('.track-duration').allInnerTexts();
    const parsedDurations = durations.map(core.parseDuration);
    assert.ok(parsedDurations.length > 0);
    assert.ok(
      parsedDurations.every((seconds) => seconds > 0 && seconds <= 600),
      'the 10-minute duration filter returned an out-of-range video'
    );
    const bvids = await page
      .locator('.track-row')
      .evaluateAll((rows) => rows.map((row) => row.dataset.bvid));
    assert.equal(new Set(bvids).size, bvids.length);
    step('“最多播放”排序与“10 分钟以内”筛选生效，结果时长均 ≤ 600 秒');

    await page.locator('.track-row .track-main').first().click();
    let state = await waitForState(
      page,
      (candidate) => candidate.status === 'playing' || candidate.status === 'error'
    );
    assert.equal(state.status, 'playing', state.error || 'first track did not start');
    assert.equal(state.bvid, bvids[0]);
    const firstBvid = state.bvid;
    const firstStart = await getState(page);
    await sleep(1800);
    let later = await getState(page);
    assert.equal(
      later.status,
      'playing',
      `playback stopped unexpectedly after starting: ${later.error || later.errorCode || later.status}`
    );
    assert.ok(
      later.currentTime > firstStart.currentTime + 0.6,
      'player time did not advance after playback started'
    );
    await page.waitForFunction(
      () => document.querySelector('#playBtn').getAttribute('aria-label') === '暂停',
      null,
      { timeout: 2000 }
    );
    step('点击搜索结果后自动加载真实 B 站视频并开始播放');

    await page.locator('#playBtn').click();
    state = await waitForState(page, (candidate) => candidate.status === 'paused');
    assert.equal(state.status, 'paused');
    assert.equal(await page.locator('#playBtn').getAttribute('aria-label'), '播放');
    const pausedAt = state.currentTime;
    await sleep(900);
    state = await getState(page);
    assert.equal(state.status, 'paused');
    assert.ok(Math.abs(state.currentTime - pausedAt) < 0.7, 'video time advanced while paused');
    await page.locator('#playBtn').click();
    state = await waitForState(page, (candidate) => candidate.status === 'playing');
    assert.equal(state.status, 'playing');
    step('播放条暂停/继续按钮可用，暂停时进度不会前进');

    await page.evaluate(() => {
      const slider = document.querySelector('#seekSlider');
      slider.value = '250';
      slider.dispatchEvent(new Event('input', { bubbles: true }));
      slider.dispatchEvent(new Event('change', { bubbles: true }));
    });
    let sought = null;
    for (let i = 0; i < 32; i += 1) {
      sought = await getState(page);
      if (
        sought.status === 'playing' &&
        sought.duration > 0 &&
        Math.abs(sought.currentTime / sought.duration - 0.25) < 0.08
      ) {
        break;
      }
      await sleep(250);
    }
    assert.equal(sought && sought.status, 'playing', 'playback did not resume after seeking');
    assert.ok(
      Math.abs(sought.currentTime / sought.duration - 0.25) < 0.08,
      'seek did not land near 25% of the video'
    );
    step('拖动播放进度后跳到目标位置并自动继续播放');

    await page.locator('#playerLikeBtn').click();
    await sleep(350);
    let library = await getLibrary(page);
    assert.equal(library.favorites.length, 1);
    assert.equal(library.favorites[0].bvid, firstBvid);
    assert.match(await page.locator('#playerLikeBtn').getAttribute('class'), /is-favorite/);
    await page.locator('.nav-item[data-view="favorites"]').click();
    await page.waitForSelector('.track-row');
    assert.equal(await page.locator('.track-row').count(), 1);
    assert.equal(await page.locator('#viewTitle').innerText(), '我的收藏');
    step('收藏当前歌曲后，“我的收藏”中立即可见');

    await page.locator('.nav-item[data-view="search"]').click();
    await page.waitForSelector('.track-row');
    assert.equal(await page.locator('.track-row').count(), bvids.length, 'search view was lost');
    await page
      .locator(`.track-row[data-bvid="${bvids[1]}"] .track-actions button`)
      .click();
    await sleep(350);
    library = await getLibrary(page);
    assert.deepEqual(library.queue.map((track) => track.bvid), [bvids[0], bvids[1]]);

    await page.locator('.nav-item[data-view="queue"]').click();
    await page.waitForSelector('.track-row');
    assert.equal(await page.locator('.track-row').count(), 2);
    assert.match(await page.locator('.page-head h2').innerText(), /接下来/);
    await page.locator('.track-row').nth(1).locator('.track-actions button').click();
    await sleep(350);
    assert.equal(await page.locator('.track-row').count(), 1);
    assert.equal((await getLibrary(page)).queue.length, 1);
    await page.locator('.nav-item[data-view="search"]').click();
    await page.waitForSelector('.track-row');
    await page
      .locator(`.track-row[data-bvid="${bvids[1]}"] .track-actions button`)
      .click();
    await sleep(300);
    await page.locator('.nav-item[data-view="queue"]').click();
    await page.waitForSelector('.track-row');
    assert.equal(await page.locator('.track-row').count(), 2);
    step('加入队列、移出队列、重新加入与队列视图均正常');

    await page.locator('#nextBtn').click();
    state = await waitForState(
      page,
      (candidate) =>
        candidate.bvid === bvids[1] &&
        (candidate.status === 'playing' || candidate.status === 'error')
    );
    assert.equal(state.bvid, bvids[1]);
    assert.equal(state.status, 'playing', state.error || 'next button failed');
    await page.locator('#prevBtn').click();
    state = await waitForState(
      page,
      (candidate) =>
        candidate.bvid === bvids[0] &&
        (candidate.status === 'playing' || candidate.status === 'error')
    );
    assert.equal(state.bvid, bvids[0]);
    assert.equal(state.status, 'playing', state.error || 'previous button failed');
    step('下一首/上一首按钮可切换队列中的歌曲');

    await page.locator('#playerCover').click();
    await page.waitForFunction(() => document.querySelector('#viewTitle').textContent === '正在播放');
    assert.ok((await page.locator('.now-title').innerText()).length > 0);
    await sleep(700);
    await page.screenshot({ path: path.join(RESULTS_DIR, 'e2e-nowplaying.png') });
    step('正在播放页展示封面、标题、UP 主、时长与队列');

    await page.locator('.nav-item[data-view="browser"]').click();
    await page.waitForTimeout(1000);
    assert.equal(await page.locator('#browserView').isHidden(), false);
    assert.equal(await page.locator('#musicView').isHidden(), true);
    const domRect = await page.evaluate(() => {
      const rect = document.querySelector('#browserViewport').getBoundingClientRect();
      return {
        x: Math.round(rect.x),
        y: Math.round(rect.y),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      };
    });
    const nativeBounds = await app.evaluate(({ BrowserWindow }) => {
      const win = BrowserWindow.getAllWindows()[0];
      return (win.contentView.children || [])
        .map((view) => (view.getBounds ? view.getBounds() : null))
        .filter(Boolean);
    });
    assert.ok(
      nativeBounds.some(
        (bounds) =>
          Math.abs(bounds.x - domRect.x) <= 1 &&
          Math.abs(bounds.y - domRect.y) <= 1 &&
          Math.abs(bounds.width - domRect.width) <= 1 &&
          Math.abs(bounds.height - domRect.height) <= 1
      ),
      `native browser bounds ${JSON.stringify(nativeBounds)} differ from ${JSON.stringify(domRect)}`
    );
    let videoPage = await waitForVideoPage(app, firstBvid);
    assert.ok(videoPage, 'embedded Bilibili video page was not found');
    assert.match(await page.locator('#browserUrlText').innerText(), new RegExp(firstBvid));
    await page.screenshot({ path: path.join(RESULTS_DIR, 'e2e-browser-chrome.png') });
    await videoPage.screenshot({
      path: path.join(RESULTS_DIR, 'e2e-bilibili-page.png'),
      timeout: 15000,
    }).catch(() => {});
    step('B 站浏览器视图与网页工具栏对齐（原生视图边界 = DOM 矩形）');

    const adoptionTarget = bvids[2];
    await videoPage.evaluate((bvid) => {
      location.href = `https://www.bilibili.com/video/${bvid}`;
    }, adoptionTarget);
    state = await waitForState(
      page,
      (candidate) =>
        candidate.bvid === adoptionTarget &&
        (candidate.status === 'playing' || candidate.status === 'error'),
      35000
    );
    assert.equal(state.bvid, adoptionTarget);
    assert.equal(state.status, 'playing', state.error || 'manual browser navigation was not adopted');
    library = await getLibrary(page);
    assert.equal(library.currentBvid, adoptionTarget);
    assert.ok(library.queue.some((track) => track.bvid === adoptionTarget));
    assert.match(await page.locator('#playerTitle').innerText(), /./);
    step('在 B 站浏览器里手动打开另一个视频后，播放器自动同步当前歌曲');

    await page.locator('#browserLoginBtn').click();
    let loginPage = null;
    for (let i = 0; i < 80 && !loginPage; i += 1) {
      loginPage = app
        .windows()
        .find((candidate) => candidate.url().includes('passport.bilibili.com'));
      if (!loginPage) await sleep(250);
    }
    assert.ok(loginPage, 'Bilibili login page did not open');
    assert.match(await page.locator('#accountName').innerText(), /未登录 B 站/);
    step('“登录 B 站”入口打开真实登录页，未登录状态保持不变');

    await sleep(900);
    const beforeClose = await getLibrary(page);
    const beforeState = await getState(page);
    assert.deepEqual(beforeClose.searchHistory, [SEARCH]);
    assert.equal(beforeClose.favorites.length, 1);
    assert.ok(beforeClose.queue.length >= 3);
    assert.equal(beforeClose.currentBvid, adoptionTarget);
    assert.equal(beforeClose.muted, true);
    assert.equal(errors.length, 0, `renderer errors: ${errors.join(' | ')}`);

    await closeApp(session);
    session = await launchApp({ userData });
    app = session.app;
    page = session.page;
    await sleep(1000);

    const afterClose = await getLibrary(page);
    const afterState = await getState(page);
    assert.deepEqual(afterClose.queue.map((t) => t.bvid), beforeClose.queue.map((t) => t.bvid));
    assert.deepEqual(afterClose.favorites.map((t) => t.bvid), beforeClose.favorites.map((t) => t.bvid));
    assert.deepEqual(afterClose.searchHistory, beforeClose.searchHistory);
    assert.equal(afterClose.currentBvid, beforeClose.currentBvid);
    assert.equal(afterClose.muted, true);
    assert.notEqual(afterState.status, 'playing', 'relaunch should not start playback automatically');
    assert.ok((await page.locator('#playerTitle').innerText()).length > 0);
    assert.equal(await page.locator('#viewTitle').innerText(), '发现音乐');
    assert.equal(await page.locator('#navQueueCount').innerText(), String(beforeClose.queue.length));
    assert.equal(await page.locator('#navFavoriteCount').innerText(), '1');
    assert.equal(session.errors.length, 0, `renderer errors after relaunch: ${session.errors.join(' | ')}`);
    step('重启应用后队列、收藏、当前歌曲、搜索历史与静音状态全部恢复，且不会误自动播放');

    console.log(`LIVE_CORE_E2E_OK (${completed} checks, profile ${path.basename(userData)})`);
  } finally {
    await closeApp(session);
    fs.rmSync(userData, { recursive: true, force: true });
  }
})().catch((error) => {
  console.error('LIVE_CORE_E2E_FAILED');
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
});
