'use strict';

/*
 * Live local-collection regression: export one local collection from profile A,
 * import the JSON as a read-only collection into a fresh profile B, reject a bad
 * file, keep repeated imports idempotent, and create a new local collection.
 * Native file dialogs are stubbed to temp paths so the test runs unattended.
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

async function waitForStoredCollection(page, predicate, timeout = 8000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    const library = await getLibrary(page);
    if (predicate(library)) return library;
    await sleep(150);
  }
  throw new Error('收藏夹状态没有在预期时间内更新');
}

(async () => {
  const sharedDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bili-tune-live-share-'));
  const exportPath = path.join(sharedDir, 'BiliTune-分享歌单.json');
  const badPath = path.join(sharedDir, 'not-a-playlist.json');
  fs.writeFileSync(badPath, JSON.stringify({ hello: 'world' }));
  const profileA = makeProfile('bili-tune-live-playlist-a-');
  const profileB = makeProfile('bili-tune-live-playlist-b-');
  fs.writeFileSync(
    path.join(profileA, 'bili-tune.json'),
    JSON.stringify({
      library: {
        favoriteCollections: [
          {
            id: 'default',
            name: '分享歌单',
            kind: 'managed',
            tracks: TRACKS,
            remote: { mid: null, folders: [] },
            source: null,
          },
        ],
        activeFavoriteCollectionId: 'default',
        favoriteTargetCollectionId: 'default',
      },
    })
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
      assert.equal(await page.locator('.page-head h2').innerText(), '分享歌单');
      await app.evaluate(async ({ dialog }, filePath) => {
        dialog.showSaveDialog = async () => ({ canceled: false, filePath });
      }, exportPath);
      await page.getByRole('button', { name: '导出歌单' }).click();
      await waitForFile(exportPath);
      await waitForToast(page, '已导出「分享歌单」共 3 首');
      const document = JSON.parse(fs.readFileSync(exportPath, 'utf8'));
      assert.equal(document.format, core.PLAYLIST_FORMAT);
      assert.equal(document.version, core.PLAYLIST_VERSION);
      assert.equal(document.name, '分享歌单');
      assert.equal(document.trackCount, TRACKS.length);
      assert.deepEqual(
        document.tracks.map((track) => track.bvid),
        TRACKS.map((track) => track.bvid)
      );
      assert.equal(JSON.stringify(document).includes('SESSDATA'), false);
      assert.equal(errors.length, 0, `export errors: ${errors.join(' | ')}`);
      console.log('[PASS] 收藏页可导出当前本地分类的 JSON 歌单');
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
      await page.getByRole('button', { name: '导入歌单' }).click();
      await waitForToast(page, '已导入「分享歌单」共 3 首（只读）');
      await page.waitForFunction(
        (count) => document.querySelectorAll('.track-row').length === count,
        TRACKS.length,
        { timeout: 8000 }
      );
      let library = await waitForStoredCollection(
        page,
        (value) => value.favoriteCollections.length === 2
      );
      const imported = library.favoriteCollections.find((collection) => collection.kind === 'imported');
      assert.ok(imported);
      assert.equal(imported.name, '分享歌单');
      assert.equal(imported.source.kind, 'file');
      assert.deepEqual(
        imported.tracks.map((track) => track.bvid),
        TRACKS.map((track) => track.bvid)
      );
      assert.equal(await page.locator('#navFavoriteCount').innerText(), String(TRACKS.length));
      assert.equal(await page.locator('.favorite-collection-tab').count(), 2);
      assert.equal(
        await page.locator('.favorite-collection-tab.is-active .favorite-collection-tab-tag').innerText(),
        '只读'
      );
      assert.equal(
        await page.locator('.track-row .track-actions').count(),
        0,
        '导入的收藏夹应该只读'
      );
      assert.deepEqual(
        await page.locator('.track-title').allInnerTexts(),
        TRACKS.map((track) => track.title)
      );
      console.log('[PASS] 另一个空配置把 JSON 导入为只读收藏夹，顺序和数量正确');

      const importedId = imported.id;
      await page.getByRole('button', { name: '导入歌单' }).click();
      await waitForToast(page, '这个歌单已经导入过，已切换到「分享歌单」');
      await sleep(350);
      library = await getLibrary(page);
      assert.equal(library.favoriteCollections.length, 2);
      assert.equal(library.activeFavoriteCollectionId, importedId);
      assert.equal(await page.locator('.track-row').count(), TRACKS.length);
      console.log('[PASS] 重复导入同一歌单不会创建重复收藏夹');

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
      assert.equal(library.favoriteCollections.length, 2);
      assert.equal(await page.locator('.track-row').count(), TRACKS.length);
      assert.equal(errors.length, 0, `import errors: ${errors.join(' | ')}`);
      console.log('[PASS] 非 BiliTune 歌单文件会被拒绝，现有收藏保持不变');

      await page.getByRole('button', { name: '新建收藏夹' }).click();
      await page.waitForSelector('.modal-card .text-input');
      await page.fill('.modal-card .text-input', '测试分类');
      await page.locator('.modal-card button[type="submit"]').click();
      await waitForToast(page, '已新建收藏夹「测试分类」');
      library = await waitForStoredCollection(
        page,
        (value) => value.favoriteCollections.length === 3
      );
      const created = library.favoriteCollections.find((collection) => collection.name === '测试分类');
      assert.ok(created);
      assert.equal(created.kind, 'managed');
      assert.equal(library.activeFavoriteCollectionId, created.id);
      assert.equal(library.favoriteTargetCollectionId, created.id);
      await page.waitForSelector('.empty-state');
      assert.equal(await page.locator('#navFavoriteCount').isHidden(), true);
      assert.equal(errors.length, 0, `collection errors: ${errors.join(' | ')}`);
      console.log('[PASS] 可以新建本地收藏夹分类并切换为当前目标');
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
