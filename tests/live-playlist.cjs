'use strict';

/*
 * Live sharing regression: export favourites from one profile, import the file
 * into a second fresh profile, reject a bad file, and verify duplicate imports
 * never add the same video again. The native file dialogs are stubbed to temp
 * paths so the test runs unattended.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  core,
  sleep,
  makeProfile,
  launchApp,
  closeApp,
  getLibrary,
} = require('./lib/live-helpers.cjs');

const TRACKS = [
  {
    bvid: 'BV1BZbSzZEGT',
    title: '晴天',
    author: '周杰伦',
    durationSeconds: 270,
    description: '分享测试歌曲 A',
  },
  {
    bvid: 'BV1xx411c7mD',
    title: '七里香',
    author: '周杰伦',
    durationSeconds: 299,
    description: '分享测试歌曲 B',
  },
  {
    bvid: 'BV13N41157HQ',
    title: '稻香',
    author: '周杰伦',
    durationSeconds: 223,
    description: '分享测试歌曲 C',
  },
];

async function waitForToast(page, text, timeout = 7000) {
  await page.waitForFunction(
    (part) => [...document.querySelectorAll('.toast')].some((node) => node.textContent.includes(part)),
    text,
    { timeout }
  );
}

async function waitForFile(filePath, timeout = 10000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if (fs.existsSync(filePath)) return;
    await sleep(150);
  }
  throw new Error(`文件没有生成：${filePath}`);
}

(async () => {
  const sharedDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bili-tune-live-share-'));
  const exportPath = path.join(sharedDir, 'BiliTune-测试歌单.json');
  const badPath = path.join(sharedDir, 'not-a-playlist.json');
  fs.writeFileSync(badPath, JSON.stringify({ hello: 'world' }));
  const profileA = makeProfile('bili-tune-live-playlist-a-');
  const profileB = makeProfile('bili-tune-live-playlist-b-');
  fs.writeFileSync(
    path.join(profileA, 'bili-tune.json'),
    JSON.stringify({ library: { favorites: TRACKS } })
  );

  let sessionA = null;
  let sessionB = null;
  try {
    sessionA = await launchApp({ userData: profileA });
    {
      const { app, page, errors } = sessionA;
      await page.locator('.nav-item[data-view="favorites"]').click();
      await page.waitForSelector('.track-row');
      assert.equal(await page.locator('.track-row').count(), TRACKS.length);
      await app.evaluate(async ({ dialog }, filePath) => {
        dialog.showSaveDialog = async () => ({ canceled: false, filePath });
      }, exportPath);
      await page.getByRole('button', { name: '导出歌单' }).click();
      await waitForFile(exportPath);
      await waitForToast(page, `已导出 ${TRACKS.length} 首收藏歌曲`);
      const document = JSON.parse(fs.readFileSync(exportPath, 'utf8'));
      assert.equal(document.format, core.PLAYLIST_FORMAT);
      assert.equal(document.version, core.PLAYLIST_VERSION);
      assert.equal(document.trackCount, TRACKS.length);
      assert.deepEqual(
        document.tracks.map((track) => track.bvid),
        TRACKS.map((track) => track.bvid)
      );
      assert.equal(JSON.stringify(document).includes('SESSDATA'), false);
      assert.equal(errors.length, 0, `export errors: ${errors.join(' | ')}`);
      console.log('[PASS] 收藏页可通过保存对话框导出可分享的 JSON 歌单');
    }
    await closeApp(sessionA);
    sessionA = null;

    sessionB = await launchApp({ userData: profileB });
    {
      const { app, page, errors } = sessionB;
      await page.locator('.nav-item[data-view="favorites"]').click();
      await page.waitForSelector('.empty-state');
      assert.ok((await page.getByRole('button', { name: '导入歌单' }).count()) >= 1);
      await app.evaluate(async ({ dialog }, filePath) => {
        dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [filePath] });
      }, exportPath);
      await page.getByRole('button', { name: '导入歌单' }).first().click();
      await Promise.all([
        waitForToast(page, `已导入 ${TRACKS.length} 首收藏`),
        page.waitForFunction(
          (count) => document.querySelectorAll('.track-row').length === count,
          TRACKS.length,
          { timeout: 8000 }
        ),
      ]);
      let library = await getLibrary(page);
      assert.deepEqual(
        library.favorites.map((track) => track.bvid),
        TRACKS.map((track) => track.bvid)
      );
      assert.equal(await page.locator('#navFavoriteCount').innerText(), String(TRACKS.length));
      assert.deepEqual(
        await page.locator('.track-title').allInnerTexts(),
        TRACKS.map((track) => track.title)
      );
      console.log('[PASS] 另一个空配置成功导入别人分享的歌单，顺序和收藏数正确');

      await page.getByRole('button', { name: '导入歌单' }).click();
      await waitForToast(page, '没有新增歌曲');
      await sleep(400);
      library = await getLibrary(page);
      assert.equal(library.favorites.length, TRACKS.length);
      assert.equal(await page.locator('.track-row').count(), TRACKS.length);
      console.log('[PASS] 重复导入同一歌单不会新增重复收藏');

      await app.evaluate(async ({ dialog }, filePath) => {
        dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [filePath] });
      }, badPath);
      await page.getByRole('button', { name: '导入歌单' }).click();
      await page.waitForFunction(
        () =>
          [...document.querySelectorAll('.toast-error')].some((node) =>
            node.textContent.includes('这不是 BiliTune 歌单文件')
          ),
        null,
        { timeout: 7000 }
      );
      library = await getLibrary(page);
      assert.equal(library.favorites.length, TRACKS.length);
      assert.equal(errors.length, 0, `import errors: ${errors.join(' | ')}`);
      console.log('[PASS] 非 BiliTune 歌单文件会被拒绝，现有收藏保持不变');
    }
    console.log('LIVE_PLAYLIST_OK');
  } finally {
    if (sessionA) await closeApp(sessionA);
    if (sessionB) await closeApp(sessionB);
    fs.rmSync(profileA, { recursive: true, force: true });
    fs.rmSync(profileB, { recursive: true, force: true });
    fs.rmSync(sharedDir, { recursive: true, force: true });
  }
})().catch((error) => {
  console.error('LIVE_PLAYLIST_FAILED');
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
});
