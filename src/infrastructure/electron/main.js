import {
  app,
  BrowserWindow,
  Menu,
  ipcMain,
  screen,
  session,
  shell,
  dialog,
} from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BiliApi } from '../bilibili/api.js';
import { BrowserController } from '../bilibili/browser.js';
import { JsonStore, sanitizeLibrary } from '../persistence/library-store.js';
import {
  PLAYLIST_MAX_FILE_BYTES,
  createPlaylistDocument,
  parsePlaylistDocument,
  cleanString,
} from '../../domain/index.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

if (process.env.BILITUNE_USER_DATA) {
  app.setPath('userData', path.resolve(process.env.BILITUNE_USER_DATA));
}
app.setName('BiliTune');

const PARTITION = 'persist:bilibili';
const gotSingleInstanceLock = app.requestSingleInstanceLock();

let mainWindow = null;
let browser = null;
let service = null;
let store = null;
let library = sanitizeLibrary(null);
let storeDirty = false;
let storeTimer = null;
let isQuitting = false;

function buildUserAgent() {
  const major = String(process.versions.chrome || '130').split('.')[0];
  let platform;
  if (process.platform === 'darwin') platform = 'Macintosh; Intel Mac OS X 10_15_7';
  else if (process.platform === 'win32') platform = 'Windows NT 10.0; Win64; x64';
  else platform = 'X11; Linux x86_64';
  return `Mozilla/5.0 (${platform}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${major}.0.0.0 Safari/537.36`;
}

function configureSession(biliSession, userAgent) {
  biliSession.setUserAgent(userAgent);
  biliSession.setSpellCheckerEnabled(false);
  const allowedPermissions = new Set(['fullscreen', 'clipboard-sanitized-write']);
  biliSession.setPermissionRequestHandler((webContents, permission, callback) => {
    callback(allowedPermissions.has(permission));
  });
}

function sendToRenderer(channel, payload) {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const wc = mainWindow.webContents;
  if (wc.isDestroyed()) return;
  try {
    wc.send(channel, payload);
  } catch {
    // The window can disappear between the checks above and send().
  }
}

function scheduleStoreSave() {
  storeDirty = true;
  if (storeTimer) clearTimeout(storeTimer);
  storeTimer = setTimeout(() => {
    storeTimer = null;
    flushStore();
  }, 200);
}

function flushStore() {
  if (!store) return;
  if (storeTimer) {
    clearTimeout(storeTimer);
    storeTimer = null;
  }
  if (!storeDirty) return;
  try {
    store.save();
    storeDirty = false;
  } catch (error) {
    console.error('[bili-tune] Failed to save library:', error);
  }
}

function serializeError(error) {
  return {
    message: error && typeof error.message === 'string' ? error.message : '操作失败，请稍后重试。',
    code: (error && error.code) || 'ERROR',
  };
}

function isTrustedSender(event) {
  return Boolean(
    mainWindow &&
      !mainWindow.isDestroyed() &&
      event.sender &&
      event.sender.id === mainWindow.webContents.id
  );
}

function registerSafeHandle(channel, handler) {
  ipcMain.handle(channel, async (event, ...args) => {
    if (!isTrustedSender(event)) {
      return { ok: false, error: { message: '未授权的调用来源。', code: 'FORBIDDEN' } };
    }
    try {
      const data = await handler(event, ...args);
      return { ok: true, data };
    } catch (error) {
      if (channel !== 'player:toggle') console.error(`[ipc:${channel}]`, error);
      return { ok: false, error: serializeError(error) };
    }
  });
}

function registerIpc() {
  registerSafeHandle('search:videos', async (event, params) => {
    await browser.awaitHomeSettled(5000);
    return service.search(params);
  });
  registerSafeHandle('search:priority', async (event, params) => {
    await browser.awaitHomeSettled(3000);
    return service.searchPriorityAccounts(params);
  });
  registerSafeHandle('accounts:resolve', async (event, mid) => service.getAccountCard(mid));

  registerSafeHandle('library:load', async () => library);

  registerSafeHandle('playlist:export', async (event, payload) => {
    const tracks = Array.isArray(payload) ? payload : payload && payload.tracks;
    const rawName = Array.isArray(payload) ? '我的收藏' : payload && payload.name;
    const name = cleanString(rawName, 60) || '我的收藏';
    const document = createPlaylistDocument(tracks, name);
    if (!document.trackCount) {
      throw new Error('收藏列表是空的，没有可导出的歌曲。');
    }
    let documentsPath;
    try {
      documentsPath = app.getPath('documents');
    } catch {
      documentsPath = app.getPath('home');
    }
    const options = {
      title: '导出收藏歌单',
      defaultPath: path.join(
        documentsPath,
        `BiliTune-${name.replace(/[\\/:*?"<>|]/g, '_')}-${new Date().toISOString().slice(0, 10)}.json`
      ),
      filters: [{ name: 'BiliTune 歌单 (JSON)', extensions: ['json'] }],
    };
    const result = mainWindow
      ? await dialog.showSaveDialog(mainWindow, options)
      : await dialog.showSaveDialog(options);
    if (result.canceled || !result.filePath) return { canceled: true };
    let filePath = result.filePath;
    if (!path.extname(filePath)) filePath += '.json';
    await fs.promises.writeFile(filePath, JSON.stringify(document, null, 2) + '\n', 'utf8');
    return { canceled: false, count: document.trackCount, filePath };
  });

  registerSafeHandle('playlist:import', async () => {
    const options = {
      title: '导入收藏歌单',
      properties: ['openFile'],
      filters: [{ name: 'BiliTune 歌单 (JSON)', extensions: ['json'] }],
    };
    const result = mainWindow
      ? await dialog.showOpenDialog(mainWindow, options)
      : await dialog.showOpenDialog(options);
    if (result.canceled || !result.filePaths || !result.filePaths[0]) {
      return { canceled: true };
    }
    const filePath = result.filePaths[0];
    const stat = await fs.promises.stat(filePath);
    if (!stat.isFile()) throw new Error('请选择一个歌单文件。');
    if (stat.size > PLAYLIST_MAX_FILE_BYTES) {
      throw new Error('歌单文件过大（超过 4 MB），无法导入。');
    }
    const text = await fs.promises.readFile(filePath, 'utf8');
    const parsed = parsePlaylistDocument(text);
    return { canceled: false, fileName: path.basename(filePath), ...parsed };
  });

  registerSafeHandle('favorites:list-folders', async (event, mid) =>
    service.getFavoriteFolders(mid)
  );
  registerSafeHandle('favorites:folder-info', async (event, mediaId) =>
    service.getFavoriteFolderInfo(mediaId)
  );
  registerSafeHandle('favorites:folder-items', async (event, mediaId) =>
    service.getFavoriteFolderItems(mediaId)
  );
  registerSafeHandle('favorites:create-folder', async (event, title) =>
    service.createFavoriteFolder(title)
  );
  registerSafeHandle('favorites:rename-folder', async (event, payload) =>
    service.renameFavoriteFolder(payload && payload.mediaId, payload && payload.title)
  );
  registerSafeHandle('favorites:triple', async (event, payload) =>
    service.favoriteVideo(payload)
  );
  registerSafeHandle('favorites:add', async (event, payload) =>
    service.addFavoriteVideo(payload)
  );
  registerSafeHandle('favorites:unfavorite', async (event, payload) =>
    service.unfavoriteVideo(payload)
  );

  ipcMain.on('library:save', (event, payload) => {
    if (!isTrustedSender(event)) return;
    library = sanitizeLibrary(payload);
    if (store) {
      store.set('library', library);
      scheduleStoreSave();
    }
  });

  registerSafeHandle('account:get', async () => service.getAccount());
  registerSafeHandle('account:refresh', async () => {
    const account = await service.getAccount();
    sendToRenderer('account:changed', account);
    return account;
  });

  registerSafeHandle('player:get-state', async () => browser.getPlayerState());
  registerSafeHandle('player:play', async (event, track, options) => browser.play(track, options));
  registerSafeHandle('player:toggle', async () => browser.toggle());
  registerSafeHandle('player:seek', async (event, seconds) => browser.seek(seconds));
  registerSafeHandle('player:set-volume', async (event, value) => browser.setVolume(value));
  registerSafeHandle('player:set-muted', async (event, muted) => browser.setMuted(muted));
  registerSafeHandle('player:stop', async () => browser.stop());

  registerSafeHandle('browser:get-state', async () => browser.getBrowserState());
  registerSafeHandle('browser:back', async () => {
    browser.goBack();
    return browser.getBrowserState();
  });
  registerSafeHandle('browser:forward', async () => {
    browser.goForward();
    return browser.getBrowserState();
  });
  registerSafeHandle('browser:reload', async () => {
    browser.reload();
    return browser.getBrowserState();
  });
  registerSafeHandle('browser:home', async () => {
    browser.goHome();
    return browser.getBrowserState();
  });
  registerSafeHandle('browser:login', async () => {
    browser.loadLogin();
    return browser.getBrowserState();
  });
  registerSafeHandle('browser:open-external', async () => {
    await browser.openExternalCurrent();
    return true;
  });

  ipcMain.on('browser:set-visible', (event, payload) => {
    if (!isTrustedSender(event) || !browser || isQuitting) return;
    if (!payload || typeof payload !== 'object') return;
    browser.setVisible(Boolean(payload.visible), payload.bounds || undefined);
  });

  ipcMain.on('browser:set-bounds', (event, bounds) => {
    if (!isTrustedSender(event) || !browser || isQuitting) return;
    browser.setBounds(bounds);
  });
}

function buildApplicationMenu() {
  if (process.platform !== 'darwin') {
    Menu.setApplicationMenu(null);
    return;
  }
  const template = [
    {
      label: 'BiliTune',
      submenu: [
        { role: 'about', label: '关于 BiliTune' },
        { type: 'separator' },
        { role: 'hide', label: '隐藏 BiliTune' },
        { role: 'hideOthers', label: '隐藏其他' },
        { role: 'unhide', label: '全部显示' },
        { type: 'separator' },
        { role: 'quit', label: '退出 BiliTune' },
      ],
    },
    {
      label: '编辑',
      submenu: [
        { role: 'undo', label: '撤销' },
        { role: 'redo', label: '重做' },
        { type: 'separator' },
        { role: 'cut', label: '剪切' },
        { role: 'copy', label: '复制' },
        { role: 'paste', label: '粘贴' },
        { role: 'selectAll', label: '全选' },
      ],
    },
    {
      label: '显示',
      submenu: [{ role: 'togglefullscreen', label: '切换全屏' }],
    },
    {
      label: '窗口',
      submenu: [
        { role: 'minimize', label: '最小化' },
        { role: 'zoom', label: '缩放' },
        { type: 'separator' },
        { role: 'close', label: '关闭窗口' },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  const display = screen.getPrimaryDisplay();
  const workArea = display.workAreaSize;
  const width = Math.min(1460, Math.max(1120, workArea.width - 120));
  const height = Math.min(920, Math.max(750, workArea.height - 110));
  const options = {
    width,
    height,
    minWidth: 1100,
    minHeight: 720,
    show: false,
    backgroundColor: '#0d0d12',
    title: 'BiliTune',
    webPreferences: {
      preload: path.join(__dirname, 'preload', 'main-preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      backgroundThrottling: false,
      spellcheck: false,
    },
  };
  if (process.platform === 'darwin') {
    options.titleBarStyle = 'hiddenInset';
    options.trafficLightPosition = { x: 18, y: 22 };
  }
  const win = new BrowserWindow(options);
  mainWindow = win;

  win.once('ready-to-show', () => {
    if (!isQuitting) win.show();
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) shell.openExternal(url).catch(() => {});
    return { action: 'deny' };
  });

  win.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith('file://')) {
      event.preventDefault();
      if (/^https?:\/\//i.test(url)) shell.openExternal(url).catch(() => {});
    }
  });

  win.on('closed', () => {
    if (browser) browser.dispose();
    browser = null;
    mainWindow = null;
  });
  return win;
}

function createPlayerServices(win) {
  const userAgent = buildUserAgent();
  const biliSession = session.fromPartition(PARTITION);
  configureSession(biliSession, userAgent);
  service = new BiliApi(biliSession);
  browser = new BrowserController({
    win,
    session: biliSession,
    partition: PARTITION,
    userAgent,
    service,
    onPlayerState: (state) => sendToRenderer('player:state', state),
    onPlayerTrack: (payload) => sendToRenderer('player:track', payload),
    onBrowserState: (state) => sendToRenderer('browser:state', state),
    onAccount: (account) => sendToRenderer('account:changed', account),
  });
  service.setPageFetch((url, options) => browser.pageFetch(url, options));

  const storeFile = path.join(app.getPath('userData'), 'bili-tune.json');
  store = new JsonStore(storeFile, { library: sanitizeLibrary(null) });
  library = sanitizeLibrary(store.get('library'));
  store.set('library', library);
}

if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
  });

  app.whenReady().then(async () => {
    buildApplicationMenu();
    const win = createWindow();
    createPlayerServices(win);
    registerIpc();
    try {
      await win.loadFile(
        path.join(__dirname, '..', '..', 'presentation', 'renderer', 'index.html')
      );
    } catch (error) {
      console.error('[bili-tune] Failed to load renderer:', error);
    }
    if (browser) browser.bootstrapHome().catch(() => {});
  });

  app.on('window-all-closed', () => {
    app.quit();
  });

  app.on('before-quit', () => {
    isQuitting = true;
    flushStore();
  });

  app.on('will-quit', () => {
    if (browser) browser.dispose();
    browser = null;
  });
}
