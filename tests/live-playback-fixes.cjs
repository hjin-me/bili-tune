'use strict';

/*
 * Regression for two playback expectations:
 *  1. A fresh play starts at 0, even if Bilibili restores a saved position
 *     shortly after our initial reset; an explicit user seek still wins.
 *  2. The preload captures the video's ended event and stops Bilibili's own
 *     recommendation handler, leaving the local queue to choose the next track.
 *
 * Uses a temp profile and real Bilibili search/playback. Run with:
 *   env -u ELECTRON_RUN_AS_NODE node tests/live-playback-fixes.cjs
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {
  core,
  makeProfile,
  launchApp,
  closeApp,
  sleep,
  searchOrRetry,
  waitForState,
  getState,
  getLibrary,
} = require('./lib/live-helpers.cjs');

(async () => {
  const profile = makeProfile('bili-tune-live-playback-fixes-');
  let session;
  try {
    session = await launchApp({ userData: profile });
    const { app, page, errors } = session;

    await page.fill('#searchInput', '周杰伦 晴天 无损');
    await page.press('#searchInput', 'Enter');
    await searchOrRetry(page);
    const rows = await page.locator('.track-row').evaluateAll((nodes) =>
      nodes.map((node) => ({
        bvid: node.dataset.bvid,
        duration: node.querySelector('.track-duration')?.textContent || '0:00',
      }))
    );
    const candidates = rows
      .map((row) => ({ ...row, seconds: core.parseDuration(row.duration) }))
      .filter((row) => row.seconds >= 150 && row.seconds <= 600)
      .slice(0, 2);
    assert.equal(candidates.length, 2, 'need two medium-length search results');
    const [first, second] = candidates;

    await page.locator(`.track-row[data-bvid="${first.bvid}"] .track-main`).click();
    let state = await waitForState(
      page,
      (candidate) =>
        candidate.bvid === first.bvid &&
        (candidate.status === 'playing' || candidate.status === 'error'),
      60000
    );
    assert.equal(state.status, 'playing', state.error || 'first track did not start');
    assert.ok(state.currentTime < 5, `fresh start should be near zero, got ${state.currentTime}`);

    await page.locator(`.track-row[data-bvid="${second.bvid}"] .track-actions button`).click();
    await sleep(250);
    let library = await getLibrary(page);
    assert.deepEqual(library.queue.map((track) => track.bvid), [first.bvid, second.bvid]);

    const biliPage = app.windows().find((candidate) => candidate.url().includes('bilibili.com/video/'));
    assert.ok(biliPage, 'embedded Bilibili page is missing');
    // Simulate Bilibili restoring an account/local history position after our start.
    await biliPage.evaluate(() => {
      const video =
        document.querySelector('.bpx-player-video-wrap video') || document.querySelector('video');
      video.currentTime = 50;
    });
    state = await waitForState(
      page,
      (candidate) =>
        candidate.bvid === first.bvid &&
        candidate.status === 'playing' &&
        candidate.currentTime < 8,
      5000
    );
    assert.ok(state.currentTime < 8, `fresh-start guard did not reset position: ${state.currentTime}`);
    console.log('[PASS] B 站异步恢复的 50 秒进度被新鲜播放保护拉回 0');

    // An explicit user seek takes ownership of the position.
    await page.evaluate(async () => await window.biliTune.player.seek(30));
    await sleep(1200);
    state = await getState(page);
    assert.ok(state.currentTime >= 28 && state.currentTime < 50, `manual seek should stick, got ${state.currentTime}`);
    console.log('[PASS] 用户主动拖到 30 秒不会被保护逻辑拉回');

    // Attach a page-world ended listener and dispatch ended. Our preload's
    // capture listener must prevent this site listener from running.
    const pageListenerCalls = await biliPage.evaluate(() => {
      const video =
        document.querySelector('.bpx-player-video-wrap video') || document.querySelector('video');
      let seen = 0;
      video.addEventListener('ended', () => { seen += 1; }, { once: true });
      video.dispatchEvent(new Event('ended', { bubbles: false, cancelable: true }));
      return seen;
    });
    assert.equal(pageListenerCalls, 0, 'the site ended handler should be intercepted');
    state = await waitForState(
      page,
      (candidate) =>
        candidate.bvid === second.bvid &&
        (candidate.status === 'playing' || candidate.status === 'error'),
      60000
    );
    assert.equal(state.bvid, second.bvid, 'queue did not advance to the second track');
    assert.equal(state.status, 'playing', state.error || 'second track did not start');
    assert.ok(state.currentTime < 5, `next track should start near zero, got ${state.currentTime}`);
    library = await getLibrary(page);
    assert.equal(library.currentBvid, second.bvid);
    console.log('[PASS] 页面 ended 监听被拦截，队列切到第二首并从 0 开始');

    assert.equal(errors.length, 0, `renderer errors: ${errors.join(' | ')}`);
    console.log('LIVE_PLAYBACK_FIXES_OK');
  } finally {
    await closeApp(session);
    fs.rmSync(profile, { recursive: true, force: true });
  }
})().catch((error) => {
  console.error('LIVE_PLAYBACK_FIXES_FAILED');
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
});
