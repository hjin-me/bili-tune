'use strict';

/*
 * Live regression for "优先账号":
 *  - logged-out phase: five built-in accounts are disabled by default, config controls,
 *    invalid/duplicate input, toggle/reorder/remove/add, login fallback and prefer-only empty state.
 *  - logged-in phase (optional): set BILITUNE_LIVE_AUTH_PROFILE to a logged-in BiliTune
 *    user-data directory. The test copies it to a temp directory and never modifies the
 *    source profile. It verifies top-5 relevance display, usage statistics, play counting
 *    (including pause/resume not double-counting), unused-account advice and persistence.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  core,
  sleep,
  makeProfile,
  launchApp,
  closeApp,
  getLibrary,
  searchOrRetry,
  waitForState,
  muteForTest,
} = require('./lib/live-helpers.cjs');

const DEFAULTS = core.builtInPriorityAccounts();
const DEFAULT_MIDS = DEFAULTS.map((account) => account.mid);
const DEFAULT_NAMES = new Set(DEFAULTS.map((account) => account.name));

async function waitForAddedAccount(page, mid) {
  const deadline = Date.now() + 25000;
  while (Date.now() < deadline) {
    const state = await page.evaluate((mid) => {
      const errorNode = document.querySelector('#priorityAddError');
      return {
        found: Boolean(document.querySelector(`.priority-account-row[data-mid="${mid}"]`)),
        error: errorNode && !errorNode.hidden ? errorNode.textContent : '',
      };
    }, mid);
    if (state.found) return;
    if (state.error) throw new Error(`添加优先账号失败：${state.error}`);
    await sleep(200);
  }
  throw new Error(`添加优先账号超时（mid=${mid}）`);
}

async function addPriorityAccount(page, value, mid) {
  await page.fill('#priorityInput', value);
  await page.press('#priorityInput', 'Enter');
  await waitForAddedAccount(page, mid);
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

async function waitForEnabled(page, mid, enabled) {
  await page.waitForFunction(
    ({ mid, enabled }) =>
      document.querySelector(`.priority-account-row[data-mid="${mid}"]`)?.dataset.enabled ===
      (enabled ? 'true' : 'false'),
    { mid, enabled }
  );
}

async function setAccountEnabled(page, mid, enabled) {
  const row = page.locator(`.priority-account-row[data-mid="${mid}"]`);
  const current = await row.getAttribute('data-enabled');
  if ((current === 'true') === enabled) return;
  await row.locator('.priority-switch').click();
  await waitForEnabled(page, mid, enabled);
}

async function setAllAccounts(page, enabled) {
  for (const account of DEFAULTS) await setAccountEnabled(page, account.mid, enabled);
}

function assertDefaultList(library) {
  assert.equal(library.priorityDefaultsVersion, core.PRIORITY_DEFAULTS_VERSION);
  assert.deepEqual(
    library.priorityAccounts.map((account) => account.mid),
    DEFAULT_MIDS
  );
}

async function playFirstPlayablePriority(page) {
  const rows = page.locator('.priority-result-list .track-row');
  const count = await rows.count();
  for (let index = 0; index < count; index += 1) {
    const row = rows.nth(index);
    const bvid = await row.getAttribute('data-bvid');
    await row.locator('.track-main').click();
    const state = await waitForState(
      page,
      (next) => (next.status === 'playing' || next.status === 'error') && next.bvid === bvid,
      45000
    );
    if (state && state.status === 'playing') return bvid;
    await sleep(500);
  }
  throw new Error('无法播放任何优先账号结果');
}

async function loggedOutPhase() {
  const userData = makeProfile('bili-tune-live-priority-anon-');
  const session = await launchApp({ userData });
  try {
    const { page, errors } = session;
    let library = await getLibrary(page);
    assertDefaultList(library);
    assert.ok(library.priorityAccounts.every((account) => account.enabled === false));
    assert.equal(library.prioritySearchMode, 'prefer');

    await openAccounts(page);
    assert.equal(await page.locator('.accounts-view').count(), 1);
    assert.equal(await page.locator('#priorityLoginBanner').count(), 1);
    assert.match(await page.locator('#priorityLoginStatus').innerText(), /未登录/);
    await page.waitForSelector('.priority-account-row');
    assert.deepEqual(await accountOrder(page), DEFAULT_MIDS);
    assert.equal(await page.locator('.priority-account-row').count(), 5);
    assert.equal(await page.locator('#navPriorityCount').isVisible(), false);
    assert.match(
      await page
        .locator(`.priority-account-row[data-mid="${DEFAULT_MIDS[0]}"] .priority-account-copy > span`)
        .innerText(),
      /内置/
    );
    for (const account of DEFAULTS) {
      assert.equal(
        await page
          .locator(`.priority-account-row[data-mid="${account.mid}"] .priority-switch`)
          .getAttribute('aria-checked'),
        'false'
      );
    }
    console.log('[PASS] 默认内置五个账号全部关闭，账号卡片带“内置”标记');

    await page.fill('#priorityInput', 'https://www.bilibili.com/video/BV1BZbSzZEGT');
    await page.press('#priorityInput', 'Enter');
    await page.waitForSelector('#priorityAddError', { state: 'visible', timeout: 3000 });
    assert.match(await page.locator('#priorityAddError').innerText(), /请输入 B 站空间链接或数字 UID/);
    assert.equal(await page.locator('.priority-account-row').count(), 5);
    console.log('[PASS] 非空间链接会被拒绝并给出明确提示');

    await page.fill('#priorityInput', DEFAULT_MIDS[0]);
    await page.press('#priorityInput', 'Enter');
    await page.waitForFunction(() =>
      document.querySelector('#priorityAddError')?.textContent.includes('已经在优先账号列表')
    );
    assert.equal(await page.locator('.priority-account-row').count(), 5);
    console.log('[PASS] 重复 UID 会被识别并提示，不会重复添加');

    await setAccountEnabled(page, DEFAULT_MIDS[0], true);
    assert.equal(await page.locator('#navPriorityCount').innerText(), '1');
    await setAccountEnabled(page, DEFAULT_MIDS[0], false);
    assert.equal(await page.locator('#navPriorityCount').isVisible(), false);

    await page
      .locator(`.priority-account-row[data-mid="${DEFAULT_MIDS[0]}"] .priority-move-btn[aria-label^="下移"]`)
      .click();
    await page.waitForFunction(
      (mid) => document.querySelector('.priority-account-row')?.dataset.mid === mid,
      DEFAULT_MIDS[1]
    );
    assert.deepEqual(await accountOrder(page), [
      DEFAULT_MIDS[1],
      DEFAULT_MIDS[0],
      ...DEFAULT_MIDS.slice(2),
    ]);
    await page
      .locator(`.priority-account-row[data-mid="${DEFAULT_MIDS[0]}"] .priority-move-btn[aria-label^="上移"]`)
      .click();
    await page.waitForFunction(
      (mid) => document.querySelector('.priority-account-row')?.dataset.mid === mid,
      DEFAULT_MIDS[0]
    );
    assert.deepEqual(await accountOrder(page), DEFAULT_MIDS);
    console.log('[PASS] 开关与上移/下移可用，关闭状态和顺序正确');

    const removed = DEFAULTS[DEFAULTS.length - 1];
    await page.locator(`.priority-account-row[data-mid="${removed.mid}"] .priority-remove-btn`).click();
    await page.waitForFunction(
      (mid) => !document.querySelector(`.priority-account-row[data-mid="${mid}"]`),
      removed.mid
    );
    assert.deepEqual(await accountOrder(page), DEFAULT_MIDS.slice(0, -1));
    await addPriorityAccount(
      page,
      `https://space.bilibili.com/${removed.mid}/upload/video`,
      removed.mid
    );
    assert.deepEqual(await accountOrder(page), DEFAULT_MIDS);
    assert.match(
      await page
        .locator(`.priority-account-row[data-mid="${removed.mid}"] .priority-account-copy strong`)
        .innerText(),
      new RegExp(removed.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    );
    assert.equal(
      await page
        .locator(`.priority-account-row[data-mid="${removed.mid}"] .priority-switch`)
        .getAttribute('aria-checked'),
      'true'
    );
    library = await getLibrary(page);
    assertDefaultList(library);
    console.log('[PASS] 移除末尾内置账号后，可通过空间链接加回并保持顺序');

    await setAllAccounts(page, true);
    assert.equal(await page.locator('#navPriorityCount').innerText(), '5');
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
    console.log('[PASS] 未登录时优先账号搜索提示登录，全站结果继续展示');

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
    assert.match(await page.locator('.empty-state h2').innerText(), /需要登录 B 站/);
    await page
      .locator('.empty-actions .btn')
      .filter({ hasText: '改为全站优先' })
      .click();
    info = await searchOrRetry(page);
    assert.ok(info.rows > 0);
    library = await getLibrary(page);
    assert.equal(library.prioritySearchMode, 'prefer');
    assertDefaultList(library);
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
  // Exercise fresh built-in defaults while keeping the copied login cookies/session.
  fs.rmSync(path.join(authCopy, 'bili-tune.json'), { force: true });
  let session = await launchApp({ userData: authCopy });
  try {
    let { page, errors } = session;
    const account = await page.evaluate(async () => await window.biliTune.getAccount());
    assert.equal(account.loggedIn, true, 'BILITUNE_LIVE_AUTH_PROFILE is not logged in to Bilibili');
    await openAccounts(page);
    assert.match(await page.locator('#priorityLoginStatus').innerText(), /已登录/);
    await page.waitForSelector('.priority-account-row');
    assert.deepEqual(await accountOrder(page), DEFAULT_MIDS);
    assert.equal(await page.locator('.priority-account-row').count(), 5);
    assert.equal(await page.locator('#navPriorityCount').isVisible(), false);
    let library = await getLibrary(page);
    assertDefaultList(library);
    assert.ok(library.priorityAccounts.every((item) => item.enabled === false));
    console.log('[PASS] 登录配置下默认五个内置账号全部关闭，登录状态正确');

    await setAllAccounts(page, true);
    assert.equal(await page.locator('#navPriorityCount').innerText(), '5');
    await muteForTest(page);

    await page.fill('#searchInput', '晴天');
    await page.press('#searchInput', 'Enter');
    let info = await searchOrRetry(page);
    assert.ok(info.rows > 0);
    await page.waitForSelector('.priority-result-list .track-row', {
      state: 'visible',
      timeout: 20000,
    });
    const counts = await page.evaluate(() => {
      const priorityRows = document.querySelectorAll('.priority-result-list .track-row');
      const rows = [...document.querySelectorAll('.track-row')];
      return {
        priority: priorityRows.length,
        total: rows.length,
        firstRows: rows.slice(0, priorityRows.length).map((row) => row.dataset.priority),
        laterRows: rows.slice(priorityRows.length).map((row) => row.dataset.priority),
      };
    });
    assert.ok(counts.priority >= 1, 'expected at least one built-in priority match');
    assert.ok(counts.priority <= core.PRIORITY_DISPLAY_LIMIT, 'priority results must be capped at five');
    assert.ok(counts.total > counts.priority, 'expected global fallback rows after priority rows');
    assert.ok(counts.firstRows.every((value) => value === 'true'));
    assert.ok(counts.laterRows.length > 0 && counts.laterRows.every((value) => value === 'false'));
    assert.equal(await page.locator('.priority-result-list .track-priority-tag').count(), counts.priority);
    assert.equal(await page.locator('.result-section-head').count(), 2);
    assert.match(await page.locator('.result-section-head').first().innerText(), /已查询 5 个账号/);
    assert.match(await page.locator('.page-head-copy').innerText(), /优先账号展示/);
    assert.equal(await page.locator('.notice-bar').count(), 0);
    const authors = await page.locator('.priority-result-list .track-author b').allInnerTexts();
    assert.ok(authors.every((name) => DEFAULT_NAMES.has(name)));
    library = await getLibrary(page);
    const topBvids = await page
      .locator('.priority-result-list .track-row')
      .evaluateAll((rows) => rows.map((row) => row.dataset.bvid));
    for (const bvid of topBvids) {
      assert.ok(DEFAULT_MIDS.includes(library.priorityAttribution[bvid]), 'displayed results need an account origin');
    }
    assert.ok(
      core.priorityUsage(library.priorityStats, DEFAULT_MIDS[0]).searches >= 1,
      'matching accounts outside the visible top five must still be counted'
    );
    const searchedMids = Object.entries(library.priorityStats)
      .filter(([, value]) => value.searches > 0)
      .map(([mid]) => mid);
    assert.ok(searchedMids.length >= 2, 'multiple matching accounts should accumulate search usage');
    assert.ok(searchedMids.every((mid) => DEFAULT_MIDS.includes(mid)));
    assert.ok(Object.values(library.priorityStats).every((value) => value.plays === 0));
    console.log(
      `[PASS] 启用五个账号后，“晴天”最多展示 ${counts.priority} 条优先结果，并统计所有命中账号的检索次数`
    );

    const beforeStats = library.priorityStats;
    const playedBvid = await playFirstPlayablePriority(page);
    let latest = await getLibrary(page);
    const origin = latest.priorityAttribution[playedBvid];
    assert.ok(origin && DEFAULT_MIDS.includes(origin), 'played video should have an account origin');
    const beforePlays = core.priorityUsage(beforeStats, origin).plays;
    let afterPlay = latest;
    const playDeadline = Date.now() + 6000;
    while (Date.now() < playDeadline) {
      afterPlay = await getLibrary(page);
      if (core.priorityUsage(afterPlay.priorityStats, origin).plays > beforePlays) break;
      await sleep(200);
    }
    assert.equal(core.priorityUsage(afterPlay.priorityStats, origin).plays, beforePlays + 1);

    await page.locator('#playBtn').click();
    let paused = await waitForState(
      page,
      (next) => next.status === 'paused' && next.bvid === playedBvid,
      10000
    );
    assert.equal(paused.status, 'paused');
    await page.locator('#playBtn').click();
    let resumed = await waitForState(
      page,
      (next) => next.status === 'playing' && next.bvid === playedBvid,
      20000
    );
    assert.equal(resumed.status, 'playing');
    await sleep(600);
    const afterResume = await getLibrary(page);
    assert.equal(core.priorityUsage(afterResume.priorityStats, origin).plays, beforePlays + 1);
    await page.locator('#playBtn').click();
    await waitForState(page, (next) => next.status === 'paused', 10000);
    console.log('[PASS] 优先账号内容播放成功后计数 +1，暂停/继续不会重复计数');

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
    assert.ok(onlyRows >= 1 && onlyRows <= core.PRIORITY_DISPLAY_LIMIT);
    assert.equal(onlyRows, await page.locator('.priority-result-list .track-row').count());
    assert.equal(await page.locator('.result-section-head').count(), 1);
    assert.equal(await page.locator('.priority-empty-note').count(), 0);
    assert.ok(
      (await page.locator('.filter-note').allInnerTexts()).some((text) => text.includes('仅优先账号'))
    );
    assert.match(
      await page.locator('.load-more-wrap').innerText(),
      /最多展示 5 条匹配/
    );
    console.log('[PASS] “只看优先账号”只展示最多 5 条优先结果');

    await openAccounts(page);
    for (const other of DEFAULTS.slice(1)) {
      await setAccountEnabled(page, other.mid, false);
    }
    assert.equal(await page.locator('#navPriorityCount').innerText(), '1');

    // Sony alone has “晴天” matches but no Jay Chou song. Repeating a cached query
    // builds up its search-hit count so the unused-account advice can be exercised.
    for (let round = 0; round < 3; round += 1) {
      await page.fill('#searchInput', '晴天');
      await page.press('#searchInput', 'Enter');
      info = await searchOrRetry(page);
      assert.ok(info.rows > 0);
    }
    library = await getLibrary(page);
    const sony = DEFAULTS[0];
    assert.equal(core.priorityUsage(library.priorityStats, sony.mid).plays, 0);
    assert.ok(core.priorityUsage(library.priorityStats, sony.mid).searches >= 5);

    await page.fill('#searchInput', '周杰伦 晴天');
    await page.press('#searchInput', 'Enter');
    info = await searchOrRetry(page);
    assert.equal(info.rows, 0);
    assert.match(await page.locator('.empty-state h2').innerText(), /优先账号里没有匹配的视频/);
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
    library = await getLibrary(page);
    assert.equal(library.prioritySearchMode, 'prefer');
    assert.ok(library.priorityAccounts[0].enabled);
    assert.ok(library.priorityAccounts.slice(1).every((account) => !account.enabled));
    console.log('[PASS] 仅保留索尼时“周杰伦 晴天”无优先结果，可一键改为全站优先');

    await openAccounts(page);
    for (const other of DEFAULTS.slice(1)) {
      await setAccountEnabled(page, other.mid, true);
    }
    assert.equal(await page.locator('#navPriorityCount').innerText(), '5');
    await page.waitForFunction(
      (mid) =>
        document
          .querySelector(`.priority-account-row[data-mid="${mid}"] .priority-unused-hint`)
          ?.textContent.includes('建议关闭'),
      sony.mid
    );
    const sonyRow = page.locator(`.priority-account-row[data-mid="${sony.mid}"]`);
    assert.match(await sonyRow.locator('.priority-usage-count').innerText(), /检索命中 5 次/);
    assert.match(await sonyRow.locator('.priority-unused-hint').innerText(), /仍未播放，建议关闭/);
    await sonyRow.locator('.priority-unused-close').click();
    await waitForEnabled(page, sony.mid, false);
    assert.equal(await page.locator('#navPriorityCount').innerText(), '4');
    assert.equal(await page.locator(`.priority-account-row[data-mid="${sony.mid}"] .priority-unused-hint`).count(), 0);
    library = await getLibrary(page);
    assert.equal(library.priorityAccounts.find((item) => item.mid === sony.mid).enabled, false);
    const expectedEnabled = Object.fromEntries(
      library.priorityAccounts.map((item) => [item.mid, item.enabled])
    );
    assert.equal(errors.length, 0, `renderer errors: ${errors.join(' | ')}`);
    console.log('[PASS] 频繁命中但从未播放的账号提示关闭，一键关闭后提示消失');

    await closeApp(session);
    session = await launchApp({ userData: authCopy });
    page = session.page;
    await sleep(700);
    library = await getLibrary(page);
    assertDefaultList(library);
    assert.equal(library.prioritySearchMode, 'prefer');
    assert.deepEqual(
      Object.fromEntries(library.priorityAccounts.map((item) => [item.mid, item.enabled])),
      expectedEnabled
    );
    assert.ok(core.priorityUsage(library.priorityStats, sony.mid).searches >= 5);
    assert.equal(await page.locator('#navPriorityCount').innerText(), '4');
    await openAccounts(page);
    await page.waitForSelector('.priority-account-row');
    assert.deepEqual(await accountOrder(page), DEFAULT_MIDS);
    assert.match(await page.locator('#priorityLoginStatus').innerText(), /已登录/);
    assert.equal(session.errors.length, 0, `relaunch errors: ${session.errors.join(' | ')}`);
    console.log('[PASS] 重启后账号开关、统计、搜索模式与登录状态均恢复');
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
