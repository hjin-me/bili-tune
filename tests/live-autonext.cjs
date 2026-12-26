'use strict';

/*
 * Live test for natural end-of-video auto-next. It picks two short real Bilibili
 * videos, plays the first (muted) to its real end, and verifies that BiliTune's queue
 * beats Bilibili's own recommendation jump.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {
  core,
  sleep,
  makeProfile,
  launchApp,
  closeApp,
  getState,
  getLibrary,
  waitForState,
  searchOrRetry,
  currentVideoPage,
  muteForTest,
} = require('./lib/live-helpers.cjs');

(async () => {
  const userData = makeProfile('bili-tune-live-autonext-');
  const session = await launchApp({ userData });
  try {
    const { app, page, errors } = session;
    const muted = await muteForTest(page);
    assert.equal(muted.muted, true);
    const queries = ['10秒 测试视频', '15秒 短视频', '30秒 音乐', '一分钟 轻音乐'];
    let rows = [];
    let candidates = [];
    for (const query of queries) {
      await page.fill('#searchInput', query);
      await page.press('#searchInput', 'Enter');
      let info;
      try {
        info = await searchOrRetry(page);
      } catch (error) {
        console.log(`short-video search skipped (${query}): ${error.message}`);
        continue;
      }
      if (!info.rows) continue;
      rows = await page.locator('.track-row').evaluateAll((nodes) =>
        nodes.map((node) => ({
          bvid: node.dataset.bvid,
          durationText: node.querySelector('.track-duration')?.textContent || '0:00',
          title: node.querySelector('.track-title')?.textContent || '',
        }))
      );
      candidates = rows
        .map((row) => ({ ...row, seconds: core.parseDuration(row.durationText) }))
        .filter((row) => row.seconds >= 8 && row.seconds <= 45)
        .sort((a, b) => b.seconds - a.seconds);
      if (candidates.length >= 2) break;
    }
    assert.ok(
      candidates.length >= 2,
      `need two short videos (8–45s), last search results: ${JSON.stringify(rows.map((r) => [r.bvid, r.durationText]))}`
    );
    const first = candidates[0];
    const second = candidates[1];
    console.log(`short videos chosen: ${first.bvid} (${first.seconds}s), ${second.bvid} (${second.seconds}s)`);

    await page.locator(`.track-row[data-bvid="${first.bvid}"] .track-main`).click();
    let state = await waitForState(
      page,
      (candidate) => candidate.status === 'playing' || candidate.status === 'error'
    );
    assert.equal(state.status, 'playing', state.error || 'short video did not start');
    assert.equal(state.bvid, first.bvid);
    await page
      .locator(`.track-row[data-bvid="${second.bvid}"] .track-actions button`)
      .click();
    await sleep(350);
    let library = await getLibrary(page);
    assert.deepEqual(library.queue.map((track) => track.bvid), [first.bvid, second.bvid]);
    assert.equal(library.currentBvid, first.bvid);

    const endedAt = Date.now();
    state = await waitForState(
      page,
      (candidate) =>
        candidate.bvid === second.bvid &&
        (candidate.status === 'playing' || candidate.status === 'error'),
      60000
    );
    assert.equal(state.bvid, second.bvid);
    assert.equal(
      state.status,
      'playing',
      state.error || 'queue did not auto-advance to the second track after the first ended'
    );
    console.log(`auto-advanced after ${((Date.now() - endedAt) / 1000).toFixed(1)}s`);
    await sleep(2000);
    state = await getState(page);
    library = await getLibrary(page);
    assert.equal(state.bvid, second.bvid);
    assert.equal(state.status, 'playing');
    assert.equal(library.currentBvid, second.bvid);
    assert.deepEqual(library.queue.map((track) => track.bvid), [first.bvid, second.bvid]);
    const videoPage = currentVideoPage(app);
    assert.ok(videoPage && videoPage.url().includes(second.bvid), 'embedded page is not on the queued next video');
    assert.equal(errors.length, 0, `renderer errors: ${errors.join(' | ')}`);
    console.log('LIVE_AUTONEXT_OK');
  } finally {
    await closeApp(session);
    fs.rmSync(userData, { recursive: true, force: true });
  }
})().catch((error) => {
  console.error('LIVE_AUTONEXT_FAILED');
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
});
