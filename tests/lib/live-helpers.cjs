'use strict';

const { _electron: electron } = require('playwright-core');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const core = require('../../src/shared/player-core');

const PROJECT_ROOT = path.resolve(__dirname, '..', '..');
const RESULTS_DIR = path.join(PROJECT_ROOT, 'test-results');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function makeProfile(prefix) {
  fs.mkdirSync(RESULTS_DIR, { recursive: true });
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

async function findMainPage(app, timeout = 30000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const page = app.windows().find((candidate) => candidate.url().startsWith('file://'));
    if (page) return page;
    await sleep(100);
  }
  throw new Error('BiliTune 主窗口没有在限定时间内出现');
}

async function launchApp({ userData }) {
  const env = { ...process.env, BILITUNE_USER_DATA: userData };
  delete env.ELECTRON_RUN_AS_NODE;
  const app = await electron.launch({
    executablePath: require('electron'),
    args: ['--no-sandbox', '.'],
    cwd: PROJECT_ROOT,
    env,
    timeout: 60000,
  });
  const page = await findMainPage(app);
  await page.waitForSelector('#viewTitle', { timeout: 20000 });
  const errors = [];
  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text().slice(0, 300)}`);
  });
  return { app, page, errors };
}

async function closeApp(session) {
  if (!session || !session.app) return;
  await session.app.close().catch(() => {});
}

async function getState(page) {
  return page.evaluate(() => window.biliTune.player.getState());
}

async function getLibrary(page) {
  return page.evaluate(async () => await window.biliTune.getLibrary());
}

async function waitForState(page, predicate, timeout = 45000) {
  const started = Date.now();
  let state = null;
  while (Date.now() - started < timeout) {
    state = await getState(page);
    if (predicate(state)) return state;
    await sleep(250);
  }
  return state;
}

/**
 * Wait for the reset-search skeleton to disappear, then report rows / empty-state
 * headings. filter changes and Enter both synchronously render the skeleton first.
 */
async function waitForSearchSettled(page, timeout = 50000) {
  await page.waitForFunction(() => !document.querySelector('.search-skeleton-head'), null, {
    timeout,
  });
  return page.evaluate(() => ({
    rows: document.querySelectorAll('.track-row').length,
    empty: [...document.querySelectorAll('.empty-state h2')].map((node) => node.textContent),
  }));
}

async function searchOrRetry(page, attempts = 3) {
  let info = null;
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    info = await waitForSearchSettled(page);
    if (info.rows > 0) return info;
    const retry = page.getByRole('button', { name: '重新搜索' });
    if (info.empty.some((text) => text.includes('没有成功')) && (await retry.count()) > 0) {
      await sleep(1200);
      await retry.first().click();
      await sleep(250);
      continue;
    }
    return info;
  }
  return info;
}

function biliPages(app) {
  return app.windows().filter((page) => page.url().includes('bilibili.com'));
}

function currentVideoPage(app) {
  return app.windows().find((page) => page.url().includes('bilibili.com/video/'));
}

async function waitForVideoPage(app, bvid, timeout = 30000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const page = currentVideoPage(app);
    if (page && page.url().includes(bvid)) return page;
    await sleep(200);
  }
  return currentVideoPage(app) || null;
}

async function muteForTest(page) {
  await page.evaluate(async () => {
    await window.biliTune.player.setMuted(true);
  });
  await sleep(450);
  const library = await getLibrary(page);
  if (!library.muted) {
    // A player state event could arrive later than our first tick; wait briefly.
    await sleep(600);
  }
  return getLibrary(page);
}

module.exports = {
  core,
  PROJECT_ROOT,
  RESULTS_DIR,
  sleep,
  makeProfile,
  launchApp,
  closeApp,
  getState,
  getLibrary,
  waitForState,
  waitForSearchSettled,
  searchOrRetry,
  biliPages,
  currentVideoPage,
  waitForVideoPage,
  muteForTest,
};
