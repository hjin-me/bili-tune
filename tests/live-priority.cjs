'use strict';

/*
 * Live regression for "优先账号":
 *  - logged-out phase: config page controls, invalid input, add via URL/UID, toggle, reorder,
 *    remove, login-required fallback, and "只看优先账号" empty state.
 *  - logged-in phase (optional): set BILITUNE_LIVE_AUTH_PROFILE to a BiliTune user-data
 *    directory that has a valid Bilibili login. The test copies it to a temp directory and
 *    never modifies the source profile. It verifies real per-account keyword results and
 *    their priority placement, then checks persistence across a restart.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  sleep,
  makeProfile,
  launchApp,
  closeApp,
  getLibrary,
  searchOrRetry,
} = require('./lib/live-helpers.cjs');

async function waitForAddedAccount(page, mid, previousCount) {
  const deadline = Date.now() + 25000;
  while (Date.now() < deadline) {
    const state = await page.evaluate(
      ({ mid, previousCount }) => {
        const errorNode = document.querySelector('#priorityAddError');
        return {
          found: Boolean(document.querySelector(`.priority-account-row[data-mid="${mid}"]`)),
          count: document.querySelectorAll('.priority-account-row').length,
          error: errorNode && !errorNode.hidden ? errorNode.textContent : '',
          previousCount,
        };
      },
      { mid, previousCount }
    );
    if (state.found) return;
    if (state.error) throw new Error(`添加优先账号失败：${state.error}`);
    await sleep(200);
  }
  throw new Error(`添加优先账号超时（mid=${mid}）`);
}

async function addPriorityAccount(page, value, mid) {
  const previousCount = await page.locator('.priority-account-row').count();
  await page.fill('#priorityInput', value);
  await page.press('#priorityInput', 'Enter');
  await waitForAddedAccount(page, mid, previousCount);
}

async function openAccounts(page) {
  await page.locator('#navAccounts').click();
  await page.waitForSelector('.accounts-view');
}

async function accountOrder(page) {
  return page
    .locator('.priority-account-row')
    .evaluateAll((rows) => rows.map((row) => row.dataset.mid));
}

async function loggedOutPhase() {
  const userData = makeProfile('bili-tune-live-priority-anon-');
  // Seed one account so toggle/reorder/remove can be tested without a second live
  // account lookup. The form itself is exercised by adding Sony Music China below.
  fs.writeFileSync(
    path.join(userData, 'bili-tune.json'),
    JSON.stringify({
      library: {
        queue: [],
        currentBvid: null,
        favorites: [],
        recent: [],
        repeatMode: 'list',
        volume: 0.8,
        muted: false,
        searchHistory: [],
        priorityAccounts: [
          { mid: '2', name: '碧诗', face: '', fans: 1444869, archiveCount: 0, enabled: true },
        ],
        prioritySearchMode: 'prefer',
      },
    })
  );
  let session = await launchApp({ userData });
  try {
    const { app, page, errors } = session;
    await openAccounts(page);
    assert.equal(await page.locator('.accounts-view').count(), 1);
    assert.equal(await page.locator('#priorityLoginBanner').count(), 1);
    assert.match(await page.locator('#priorityLoginStatus').innerText(), /未登录/);
    await page.waitForSelector('.priority-account-row[data-mid="2"]');
    assert.deepEqual(await accountOrder(page), ['2']);
    console.log('[PASS] 未登录配置页显示登录提示，并加载已保存的优先账号');

    await page.fill('#priorityInput', 'https://www.bilibili.com/video/BV1BZbSzZEGT');
    await page.press('#priorityInput', 'Enter');
    await page.waitForSelector('#priorityAddError', { state: 'visible', timeout: 3000 });
    assert.match(await page.locator('#priorityAddError').innerText(), /请输入 B 站空间链接或数字 UID/);
    assert.equal(await page.locator('.priority-account-row').count(), 1);
    console.log('[PASS] 非空间链接会被拒绝并给出明确提示');

    await addPriorityAccount(
      page,
      'https://space.bilibili.com/486906719/upload/video?spm_id_from=333.1007',
      '486906719'
    );
    assert.match(
      await page
        .locator('.priority-account-row[data-mid="486906719"] .priority-account-copy strong')
        .innerText(),
      /索尼音乐中国/
    );
    assert.equal(await page.locator('#navPriorityCount').innerText(), '2');
    let library = await getLibrary(page);
    assert.deepEqual(
      library.priorityAccounts.map((account) => account.mid),
      ['2', '486906719']
    );
    assert.equal(library.priorityAccounts[1].enabled, true);
    console.log('[PASS] 粘贴空间链接即可解析 UID、读取昵称并保存');

    await page.fill('#priorityInput', '486906719');
    await page.press('#priorityInput', 'Enter');
    await page.waitForSelector('#priorityAddError', { state: 'visible', timeout: 3000 });
    assert.match(await page.locator('#priorityAddError').innerText(), /已经在优先账号列表/);
    assert.equal(await page.locator('.priority-account-row').count(), 2);
    console.log('[PASS] 重复 UID 会被识别并提示，不会重复添加');

    await page.locator('.priority-account-row[data-mid="486906719"] .priority-switch').click();
    await page.waitForFunction(
      () =>
        document.querySelector('.priority-account-row[data-mid="486906719"]')?.dataset
          .enabled === 'false'
    );
    assert.equal(await page.locator('#navPriorityCount').innerText(), '1');
    await page.locator('.priority-account-row[data-mid="486906719"] .priority-switch').click();
    await page.waitForFunction(
      () =>
        document.querySelector('.priority-account-row[data-mid="486906719"]')?.dataset
          .enabled === 'true'
    );
    assert.equal(await page.locator('#navPriorityCount').innerText(), '2');

    await page
      .locator('.priority-account-row[data-mid="2"] .priority-move-btn[aria-label^="下移"]')
      .click();
    await page.waitForFunction(
      () =>
        document.querySelector('.priority-account-row')?.dataset.mid === '486906719'
    );
    assert.deepEqual(await accountOrder(page), ['486906719', '2']);
    await page
      .locator('.priority-account-row[data-mid="2"] .priority-move-btn[aria-label^="上移"]')
      .click();
    await page.waitForFunction(
      () =>
        document.querySelector('.priority-account-row')?.dataset.mid === '2'
    );
    assert.deepEqual(await accountOrder(page), ['2', '486906719']);
    await page.locator('.priority-account-row[data-mid="2"] .priority-remove-btn').click();
    await page.waitForFunction(
      () => document.querySelectorAll('.priority-account-row').length === 1
    );
    assert.deepEqual(await accountOrder(page), ['486906719']);
    console.log('[PASS] 开关、上移下移、移除优先账号可用且顺序持久化');

    await page.fill('#searchInput', '晴天');
    await page.press('#searchInput', 'Enter');
    let info = await searchOrRetry(page);
    assert.ok(info.rows > 0, 'logged-out fallback should still show global search results');
    assert.equal(await page.locator('.priority-result-list .track-row').count(), 0);
    const noticeTexts = await page.locator('.notice-bar').allInnerTexts();
    assert.ok(
      noticeTexts.some((text) => text.includes('登录')),
      'logged-out priority search should explain that login is required'
    );
    assert.ok((await page.locator('.track-row').count()) > 0);
    console.log('[PASS] 未登录时优先账号搜索返回登录提示，全站结果继续展示');

    await openAccounts(page);
    await page.locator('[data-priority-mode="only"]').click();
    await page.waitForFunction(
      () =>
        document.querySelector('[data-priority-mode="only"]')?.getAttribute('aria-checked') ===
        'true'
    );
    await page.locator('#navSearch').click();
    await page.waitForSelector('.notice-action');
    await page
      .locator('.notice-action')
      .filter({ hasText: '用新设置重新搜索' })
      .click();
    info = await searchOrRetry(page);
    assert.equal(info.rows, 0);
    assert.match(
      await page.locator('.empty-state h2').innerText(),
      /需要登录 B 站/
    );
    await page
      .locator('.empty-actions .btn')
      .filter({ hasText: '改为全站优先' })
      .click();
    info = await searchOrRetry(page);
    assert.ok(info.rows > 0);
    library = await getLibrary(page);
    assert.equal(library.prioritySearchMode, 'prefer');
    assert.equal(errors.length, 0, `renderer errors: ${errors.join(' | ')}`);
    console.log('[PASS] “只看优先账号”未登录时要求登录，可一键改为全站优先');
  } finally {
    await closeApp(session);
    fs.rmSync(userData, { recursive: true, force: true });
  }
}

async function loggedInPhase(authSource) {
  const authCopy = makeProfile('bili-tune-live-priority-auth-');
  fs.cpSync(authSource, authCopy, {
    recursive: true,
    filter: (source) => !path.basename(source).startsWith('Singleton'),
  });
  let session = await launchApp({ userData: authCopy });
  try {
    let { app, page, errors } = session;
    const account = await page.evaluate(async () => await window.biliTune.getAccount());
    assert.equal(account.loggedIn, true, 'BILITUNE_LIVE_AUTH_PROFILE is not logged in to Bilibili');
    await openAccounts(page);
    assert.match(await page.locator('#priorityLoginStatus').innerText(), /已登录/);

    await addPriorityAccount(
      page,
      'https://space.bilibili.com/486906719/upload/video',
      '486906719'
    );

    await page.fill('#searchInput', '晴天');
    await page.press('#searchInput', 'Enter');
    let info = await searchOrRetry(page);
    assert.ok(info.rows > 0);
    await page.waitForSelector('.priority-result-list .track-row', {
      state: 'visible',
      timeout: 15000,
    });
    const counts = await page.evaluate(() => ({
      priority: document.querySelectorAll('.priority-result-list .track-row').length,
      total: document.querySelectorAll('.track-row').length,
      firstRows: [...document.querySelectorAll('.track-row')]
        .slice(0, document.querySelectorAll('.priority-result-list .track-row').length)
        .map((row) => row.dataset.priority),
      laterRows: [...document.querySelectorAll('.track-row')]
        .slice(document.querySelectorAll('.priority-result-list .track-row').length)
        .map((row) => row.dataset.priority),
    }));
    assert.ok(counts.priority >= 1, 'expected at least one Sony Music China match');
    assert.ok(counts.total > counts.priority, 'expected global fallback rows after priority rows');
    assert.ok(counts.firstRows.every((value) => value === 'true'));
    assert.ok(counts.laterRows.length > 0 && counts.laterRows.every((value) => value === 'false'));
    assert.equal(await page.locator('.priority-result-list .track-priority-tag').count(), counts.priority);
    assert.equal(await page.locator('.result-section-head').count(), 2);
    const headText = await page.locator('.page-head-copy').innerText();
    assert.match(headText, /优先账号命中/);
    assert.equal(await page.locator('.notice-bar').count(), 0);
    const authors = await page.locator('.priority-result-list .track-author b').allInnerTexts();
    assert.ok(authors.every((name) => name === '索尼音乐中国'));
    console.log(`[PASS] 登录后账号内“晴天”命中 ${counts.priority} 条，置顶并带“优先账号”标记`);

    const beforeMore = await page.locator('.track-row').count();
    await page.locator('.load-more-wrap .btn').click();
    await page.waitForFunction(
      (before) => {
        const rows = document.querySelectorAll('.track-row').length;
        const loading = [...document.querySelectorAll('.filter-note')].some((node) =>
          node.textContent.includes('正在加载下一页')
        );
        return rows > before && !loading;
      },
      beforeMore,
      { timeout: 30000 }
    );
    const afterMore = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('.track-row')];
      const priorityCount = document.querySelectorAll('.priority-result-list .track-row').length;
      return {
        total: rows.length,
        priorityCount,
        firstArePriority: rows.slice(0, priorityCount).every((row) => row.dataset.priority === 'true'),
        restAreGlobal: rows.slice(priorityCount).every((row) => row.dataset.priority === 'false'),
        unique: new Set(rows.map((row) => row.dataset.bvid)).size === rows.length,
      };
    });
    assert.ok(afterMore.total > beforeMore);
    assert.equal(afterMore.priorityCount, counts.priority);
    assert.equal(afterMore.firstArePriority, true);
    assert.equal(afterMore.restAreGlobal, true);
    assert.equal(afterMore.unique, true);
    console.log('[PASS] 加载更多全站结果后，优先账号结果仍置顶且没有重复');

    await openAccounts(page);
    await page.locator('[data-priority-mode="only"]').click();
    await page.waitForFunction(
      () =>
        document.querySelector('[data-priority-mode="only"]')?.getAttribute('aria-checked') ===
        'true'
    );
    await page.locator('#navSearch').click();
    await page.waitForSelector('.notice-action');
    await page
      .locator('.notice-action')
      .filter({ hasText: '用新设置重新搜索' })
      .click();
    info = await searchOrRetry(page);
    assert.ok(info.rows > 0);
    const onlyRows = await page.locator('.track-row').count();
    const onlyPriority = await page.locator('.priority-result-list .track-row').count();
    assert.equal(onlyRows, onlyPriority);
    assert.equal(await page.locator('.result-section-head').count(), 1);
    assert.equal(await page.locator('.priority-empty-note').count(), 0);
    assert.ok(
      (await page.locator('.filter-note').allInnerTexts()).some((text) => text.includes('仅优先账号'))
    );
    console.log('[PASS] “只看优先账号”只展示该账号的匹配结果');

    await page.fill('#searchInput', '周杰伦 晴天');
    await page.press('#searchInput', 'Enter');
    info = await searchOrRetry(page);
    assert.equal(info.rows, 0);
    assert.match(
      await page.locator('.empty-state h2').innerText(),
      /优先账号里没有匹配的视频/
    );
    await page
      .locator('.empty-actions .btn')
      .filter({ hasText: '改为全站优先' })
      .click();
    info = await searchOrRetry(page);
    assert.ok(info.rows > 0);
    assert.equal(await page.locator('.priority-result-list .track-row').count(), 0);
    assert.match(
      await page.locator('.priority-empty-note').innerText(),
      /优先账号里没有匹配的视频，以下为全站结果/
    );
    let library = await getLibrary(page);
    assert.equal(library.prioritySearchMode, 'prefer');
    assert.equal(library.priorityAccounts[0].mid, '486906719');
    console.log('[PASS] 该账号没有“周杰伦 晴天”时给出空结果，并可切回全站结果');
    assert.equal(errors.length, 0, `renderer errors: ${errors.join(' | ')}`);

    await closeApp(session);
    session = await launchApp({ userData: authCopy });
    app = session.app;
    page = session.page;
    await sleep(700);
    library = await getLibrary(page);
    assert.equal(library.priorityAccounts.length, 1);
    assert.equal(library.priorityAccounts[0].mid, '486906719');
    assert.equal(library.prioritySearchMode, 'prefer');
    assert.equal(await page.locator('#navPriorityCount').innerText(), '1');
    await openAccounts(page);
    await page.waitForSelector('.priority-account-row[data-mid="486906719"]');
    assert.match(await page.locator('#priorityLoginStatus').innerText(), /已登录/);
    assert.equal(session.errors.length, 0, `relaunch errors: ${session.errors.join(' | ')}`);
    console.log('[PASS] 重启后优先账号、顺序、模式与登录状态均恢复');
  } finally {
    await closeApp(session);
    fs.rmSync(authCopy, { recursive: true, force: true });
  }
}

(async () => {
  await loggedOutPhase();
  const authSource = process.env.BILITUNE_LIVE_AUTH_PROFILE;
  if (authSource && fs.existsSync(authSource)) {
    await loggedInPhase(path.resolve(authSource));
  } else {
    console.log(
      'SKIP logged-in priority checks (set BILITUNE_LIVE_AUTH_PROFILE to a logged-in BiliTune user-data directory)'
    );
  }
  console.log('LIVE_PRIORITY_OK');
})().catch((error) => {
  console.error('LIVE_PRIORITY_FAILED');
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
});
