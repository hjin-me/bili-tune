// Presentation feature extracted from app.js. Dependencies are supplied by the renderer composition scope.
import * as core from '../../../domain/index.js';

export function createFavoritesFeature(scope) {
  const {
    $,
    api,
    els,
    state,
    ui,
  } = scope;

  // Late-bound app services: the composition root fills these after all feature factories run.
  const buildTrackRow = (...args) => scope.buildTrackRow(...args);
  const emptyState = (...args) => scope.emptyState(...args);
  const focusSearch = (...args) => scope.focusSearch(...args);
  const getCurrentTrack = (...args) => scope.getCurrentTrack(...args);
  const h = (...args) => scope.h(...args);
  const icon = (...args) => scope.icon(...args);
  const openBrowserLogin = (...args) => scope.openBrowserLogin(...args);
  const persistLibraryNow = (...args) => scope.persistLibraryNow(...args);
  const persistLibrarySoon = (...args) => scope.persistLibrarySoon(...args);
  const playAll = (...args) => scope.playAll(...args);
  const renderViewContent = (...args) => scope.renderViewContent(...args);
  const setView = (...args) => scope.setView(...args);
  const showToast = (...args) => scope.showToast(...args);
  const sleep = (...args) => scope.sleep(...args);
  const updateNav = (...args) => scope.updateNav(...args);
  const updatePlayerTrackInfo = (...args) => scope.updatePlayerTrackInfo(...args);
  const updateRowStates = (...args) => scope.updateRowStates(...args);

  function favoriteCollectionById(id) {
    return state.library.favoriteCollections.find((collection) => collection.id === id) || null;
  }
  function activeFavoriteCollection() {
    return (
      favoriteCollectionById(state.library.activeFavoriteCollectionId) ||
      state.library.favoriteCollections[0] ||
      null
    );
  }
  function favoriteTargetCollection() {
    const collections = state.library.favoriteCollections;
    return (
      collections.find(
        (collection) =>
          collection.kind === 'managed' &&
          collection.id === state.library.favoriteTargetCollectionId
      ) ||
      collections.find((collection) => collection.kind === 'managed') ||
      collections[0] ||
      null
    );
  }
  function favoriteCollectionsWithTrack(bvid) {
    return state.library.favoriteCollections.filter((collection) =>
      collection.tracks.some((track) => track.bvid === bvid)
    );
  }
  function newFavoriteCollectionId() {
    return `fav-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  }
  function managedFavoriteCollections() {
    return state.library.favoriteCollections.filter(
      (collection) => collection.kind === 'managed'
    );
  }
  function favoriteFolderToStored(folder, parsed) {
    return {
      id: String(folder.id),
      fid: folder.fid ? String(folder.fid) : '',
      title: folder.title || '',
      volume: parsed && parsed.volume ? parsed.volume : 1,
      mediaCount: Math.max(0, Math.floor(Number(folder.mediaCount) || 0)),
    };
  }
  function favoriteFolderGroupsFromApi(folders) {
    const groups = new Map();
    for (const folder of Array.isArray(folders) ? folders : []) {
      const parsed = core.parseFavoriteFolderTitle(folder.title);
      if (!parsed) continue;
      if (!groups.has(parsed.name)) groups.set(parsed.name, []);
      groups.get(parsed.name).push(favoriteFolderToStored(folder, parsed));
    }
    for (const list of groups.values()) list.sort((a, b) => a.volume - b.volume);
    return groups;
  }
  function uniqueFavoriteCollectionName(base) {
    const cleaned = core.cleanString(base, 30) || '导入的收藏夹';
    const used = new Set(
      state.library.favoriteCollections.map((collection) => collection.name.toLowerCase())
    );
    if (!used.has(cleaned.toLowerCase())) return cleaned;
    for (let index = 2; index < 100; index += 1) {
      const candidate = `${cleaned}（${index}）`;
      if (!used.has(candidate.toLowerCase())) return candidate;
    }
    return `${cleaned}（导入）`;
  }
  function sameFavoriteTrackSet(left, right) {
    const first = Array.isArray(left) ? left : [];
    const second = Array.isArray(right) ? right : [];
    if (first.length !== second.length) return false;
    const ids = new Set(first.map((track) => track.bvid));
    return second.every((track) => ids.has(track.bvid));
  }
  async function syncFavoritesFromRemote() {
    if (!state.account || !state.account.loggedIn) return { skipped: true };
    const mid = String(state.account.mid || '').trim();
    if (!/^\d+$/.test(mid)) {
      throw new Error('无法确定当前 B 站账号，请重新登录后再试。');
    }
    ui.favoriteSyncing = true;
    ui.favoriteSyncError = '';
    if (state.view === 'favorites') renderViewContent(els.musicView.scrollTop);
    let migrated = 0;
    try {
      let folders = await api.favorites.listFolders(mid);
      const managed = managedFavoriteCollections();
      const firstManaged = managed[0] || null;
      const legacy = folders.filter((folder) =>
        core.parseLegacyFavoriteFolderTitle(folder.title)
      );
      if (legacy.length && firstManaged) {
        const titles = new Set(folders.map((folder) => folder.title));
        legacy.sort(
          (left, right) =>
            core.parseLegacyFavoriteFolderTitle(left.title).volume -
            core.parseLegacyFavoriteFolderTitle(right.title).volume
        );
        for (const folder of legacy) {
          const volume = core.parseLegacyFavoriteFolderTitle(folder.title).volume;
          const title = core.favoriteFolderTitle(firstManaged.name, volume);
          if (titles.has(title)) continue;
          await api.favorites.renameFolder(folder.id, title);
          titles.add(title);
        }
        folders = await api.favorites.listFolders(mid);
      }
      const groups = favoriteFolderGroupsFromApi(folders);
      for (const collection of managed) {
        let group = groups.get(collection.name) || [];
        const linked = Boolean(
          collection.remote &&
            String(collection.remote.mid || '') === mid &&
            Array.isArray(collection.remote.folders) &&
            collection.remote.folders.length > 0
        );
        if (!group.length && collection.tracks.length > 0) {
          const title = core.favoriteFolderTitle(collection.name, 1);
          const created = await api.favorites.createFolder(title);
          const stored = favoriteFolderToStored(created, { volume: 1 });
          stored.title = title;
          group = [stored];
          groups.set(collection.name, group);
        }
        const remoteTracks = [];
        const seen = new Set();
        for (const folder of group) {
          const result = await api.favorites.folderItems(folder.id);
          if (result && result.folder) {
            folder.mediaCount = Math.max(
              Number(folder.mediaCount) || 0,
              Number(result.mediaCount) || 0
            );
          }
          for (const track of Array.isArray(result && result.tracks) ? result.tracks : []) {
            if (seen.has(track.bvid)) continue;
            seen.add(track.bvid);
            remoteTracks.push(track);
          }
        }
        if (!linked) {
          const missing = collection.tracks.filter((track) => !seen.has(track.bvid));
          for (const track of missing) {
            let folder = group.find(
              (item) => item.mediaCount < core.FAVORITE_FOLDER_MAX_ITEMS
            );
            if (!folder) {
              const nextVolume =
                group.reduce((max, item) => Math.max(max, item.volume), 0) + 1;
              if (nextVolume > core.FAVORITE_COLLECTION_MAX_VOLUMES) {
                throw new Error(
                  `「${collection.name}」已达到 ${core.FAVORITE_COLLECTION_MAX_VOLUMES} 个 B 站收藏夹的上限。`
                );
              }
              const title = core.favoriteFolderTitle(collection.name, nextVolume);
              const created = await api.favorites.createFolder(title);
              folder = favoriteFolderToStored(created, { volume: nextVolume });
              folder.title = title;
              group.push(folder);
            }
            await api.favorites.addFavorite({ bvid: track.bvid, folderId: folder.id });
            folder.mediaCount = Math.min(
              core.FAVORITE_FOLDER_MAX_ITEMS,
              folder.mediaCount + 1
            );
            remoteTracks.push(track);
            seen.add(track.bvid);
            migrated += 1;
            await sleep(260);
          }
        }
        collection.tracks = remoteTracks;
        collection.remote = {
          mid,
          folders: group
            .slice()
            .sort((a, b) => a.volume - b.volume)
            .map((item) => ({
              id: item.id,
              fid: item.fid || '',
              title: item.title || '',
              volume: item.volume,
              mediaCount: Math.max(
                0,
                Math.min(core.FAVORITE_FOLDER_MAX_ITEMS, Number(item.mediaCount) || 0)
              ),
            })),
        };
        persistLibraryNow();
      }
      ui.favoriteLastSyncAt = Date.now();
      updateNav();
      if (state.view === 'favorites') {
        renderViewContent(els.musicView.scrollTop);
      } else if (state.view === 'search' || state.view === 'nowplaying') {
        ui.lastPlayerTrackKey = '';
        updatePlayerTrackInfo();
        if (state.view === 'search') updateRowStates();
      }
      if (migrated > 0) {
        showToast(`已将 ${migrated} 首本地收藏迁移到 B 站收藏夹`, {
          tone: 'success',
          duration: 4800,
        });
      }
      return { ok: true, migrated };
    } catch (error) {
      ui.favoriteSyncError = error instanceof Error ? error.message : String(error);
      throw error;
    } finally {
      ui.favoriteSyncing = false;
      if (state.view === 'favorites') renderViewContent(els.musicView.scrollTop);
    }
  }
  function ensureFavoriteSync(options = {}) {
    if (!state.account || !state.account.loggedIn) return Promise.resolve({ skipped: true });
    if (ui.favoriteSyncPromise) return ui.favoriteSyncPromise;
    const force = Boolean(options.force);
    if (
      !force &&
      ui.favoriteLastSyncAt &&
      Date.now() - ui.favoriteLastSyncAt < 15000
    ) {
      return Promise.resolve({ ok: true, cached: true });
    }
    const promise = Promise.resolve()
      .then(() => syncFavoritesFromRemote())
      .finally(() => {
        if (ui.favoriteSyncPromise === promise) ui.favoriteSyncPromise = null;
      });
    ui.favoriteSyncPromise = promise;
    return promise;
  }
  function scheduleFavoriteSync(options = {}) {
    const promise = ensureFavoriteSync(options);
    promise.catch(() => {});
    return promise;
  }
  async function refreshFavoriteCollections() {
    if (ui.favoriteSyncing) return;
    if (!state.account || !state.account.loggedIn) {
      showToast('请先登录 B 站账号。', { tone: 'info', duration: 3000 });
      return;
    }
    try {
      await ensureFavoriteSync({ force: true });
    } catch (error) {
      showToast(error.message || '同步 B 站收藏夹失败，请稍后重试。', {
        tone: 'error',
        duration: 5200,
      });
    }
  }
  function selectFavoriteCollection(id) {
    const collection = favoriteCollectionById(id);
    if (!collection) return;
    state.library.activeFavoriteCollectionId = id;
    if (collection.kind === 'managed') {
      state.library.favoriteTargetCollectionId = id;
    }
    persistLibraryNow();
    ui.lastPlayerTrackKey = '';
    updateNav();
    updatePlayerTrackInfo();
    if (state.view === 'favorites') renderViewContent(els.musicView.scrollTop);
    if (collection.kind === 'managed') scheduleFavoriteSync();
  }
  async function ensureFavoriteFolderForCollection(collection) {
    const mid = String(state.account.mid || '').trim();
    const folders = await api.favorites.listFolders(mid);
    let group = favoriteFolderGroupsFromApi(folders).get(collection.name) || [];
    let folder = group.find((item) => item.mediaCount < core.FAVORITE_FOLDER_MAX_ITEMS) || null;
    if (!folder) {
      const nextVolume = group.reduce((max, item) => Math.max(max, item.volume), 0) + 1;
      if (nextVolume > core.FAVORITE_COLLECTION_MAX_VOLUMES) {
        throw new Error(
          `「${collection.name}」已达到 ${core.FAVORITE_COLLECTION_MAX_VOLUMES} 个 B 站收藏夹的上限。`
        );
      }
      const title = core.favoriteFolderTitle(collection.name, nextVolume);
      const created = await api.favorites.createFolder(title);
      folder = favoriteFolderToStored(created, { volume: nextVolume });
      folder.title = title;
      group.push(folder);
    }
    group.sort((a, b) => a.volume - b.volume);
    collection.remote = {
      mid,
      folders: group.map((item) => ({
        id: item.id,
        fid: item.fid || '',
        title: item.title || '',
        volume: item.volume,
        mediaCount: Math.max(
          0,
          Math.min(core.FAVORITE_FOLDER_MAX_ITEMS, Number(item.mediaCount) || 0)
        ),
      })),
    };
    const chosen = collection.remote.folders.find((item) => item.id === folder.id) || folder;
    persistLibrarySoon();
    return chosen;
  }
  function favoriteActionSummary(collection, result) {
    const parts = [];
    if (result.like && result.like.status === 'done') parts.push('已点赞');
    else if (result.like && result.like.status === 'already') parts.push('此前已点赞');
    if (result.coin && result.coin.status === 'done') {
      parts.push(
        result.coin.before > 0
          ? `已补投 ${result.coin.added} 枚币`
          : `已投 ${result.coin.added} 枚币`
      );
    } else if (result.coin && result.coin.status === 'already') {
      parts.push('此前已投币');
    }
    let text = `已收藏到「${collection.name}」`;
    if (parts.length) text += ` · ${parts.join(' · ')}`;
    const errors = Array.isArray(result.errors) ? result.errors : [];
    if (errors.length) {
      const failed = errors
        .map(
          (entry) =>
            `${entry.action === 'like' ? '点赞' : entry.action === 'coin' ? '投币' : entry.action}失败${
              entry.message ? `：${entry.message}` : ''
            }`
        )
        .join('；');
      text += `（${failed}）`;
    }
    return text;
  }
  async function addFavoriteToTarget(collection, clean) {
    const folder = await ensureFavoriteFolderForCollection(collection);
    const result = await api.favorites.favoriteVideo({
      bvid: clean.bvid,
      folderId: folder.id,
    });
    const stored = collection.remote.folders.find((item) => item.id === folder.id);
    if (stored && stored.mediaCount < core.FAVORITE_FOLDER_MAX_ITEMS) {
      stored.mediaCount = Math.min(core.FAVORITE_FOLDER_MAX_ITEMS, stored.mediaCount + 1);
    }
    if (!collection.tracks.some((track) => track.bvid === clean.bvid)) {
      collection.tracks.unshift(clean);
    }
    persistLibraryNow();
    ui.lastPlayerTrackKey = '';
    updatePlayerTrackInfo();
    updateNav();
    if (state.view === 'favorites' || state.view === 'nowplaying') {
      renderViewContent(els.musicView.scrollTop);
    } else if (state.view === 'search') {
      updateRowStates();
    }
    showToast(favoriteActionSummary(collection, result), {
      tone: result.errors && result.errors.length ? 'info' : 'success',
      duration: result.errors && result.errors.length ? 6500 : 4400,
    });
  }
  async function removeFavoriteFromTarget(collection, clean) {
    const folders = (collection.remote && collection.remote.folders) || [];
    if (!folders.length) {
      throw new Error('没有找到可移除的 B 站收藏夹，请先点击“刷新”再试。');
    }
    const result = await api.favorites.unfavoriteVideo({
      bvid: clean.bvid,
      folderIds: folders.map((folder) => folder.id),
    });
    collection.tracks = collection.tracks.filter((track) => track.bvid !== clean.bvid);
    persistLibraryNow();
    ui.lastPlayerTrackKey = '';
    updatePlayerTrackInfo();
    updateNav();
    if (state.view === 'favorites' || state.view === 'nowplaying') {
      renderViewContent(els.musicView.scrollTop);
    } else if (state.view === 'search') {
      updateRowStates();
    }
    const errors = Array.isArray(result.errors) ? result.errors : [];
    if (errors.length) {
      showToast(`已取消收藏，但取消点赞失败：${errors[0].message || '请稍后重试'}`, {
        tone: 'info',
        duration: 5600,
      });
    } else if (result.like && result.like.status === 'not-liked') {
      showToast('已取消收藏（该视频此前未点赞）', { tone: 'info' });
    } else {
      showToast('已取消收藏并取消点赞', { tone: 'info' });
    }
  }
  async function toggleFavorite(track, options = {}) {
    const clean = core.normalizeTrack(track);
    if (!clean) return;
    if (ui.favoriteActionBusy) {
      showToast('正在处理上一个收藏操作，请稍候。', { tone: 'info', duration: 2200 });
      return;
    }
    if (!state.account || !state.account.loggedIn) {
      showToast('请先登录 B 站，再收藏歌曲并同步到 B 站收藏夹。', {
        tone: 'error',
        duration: 4400,
      });
      return;
    }
    ui.favoriteActionBusy = true;
    try {
      await ensureFavoriteSync();
      const target = favoriteTargetCollection();
      if (!target) throw new Error('没有可用的收藏夹。');
      const exists = target.tracks.some((item) => item.bvid === clean.bvid);
      if (exists) {
        await removeFavoriteFromTarget(target, clean);
      } else {
        await addFavoriteToTarget(target, clean);
      }
    } catch (error) {
      showToast(error.message || '收藏操作失败，请稍后重试。', {
        tone: 'error',
        duration: 5600,
      });
    } finally {
      ui.favoriteActionBusy = false;
      ui.lastPlayerTrackKey = '';
      updatePlayerTrackInfo();
    }
  }
  function toggleFavoriteCurrent() {
    const track = getCurrentTrack();
    if (!track) return;
    toggleFavorite(track);
  }
  function openTextPromptDialog(options = {}) {
    return new Promise((resolve) => {
      const title = core.cleanString(options.title, 80) || '请输入';
      const description = core.cleanString(options.description, 300);
      const placeholder = core.cleanString(options.placeholder, 200);
      const confirmText = core.cleanString(options.confirmText, 20) || '确定';
      const initialValue = core.cleanString(options.value, 160);
      const maxLength = Math.max(1, Math.min(400, Math.floor(Number(options.maxLength) || 200)));
      const overlay = h('div', { class: 'modal-backdrop', role: 'presentation' });
      let closed = false;
      let onKey;
      const close = (value) => {
        if (closed) return;
        closed = true;
        document.removeEventListener('keydown', onKey, true);
        overlay.remove();
        resolve(value);
      };
      onKey = (event) => {
        if (event.key !== 'Escape') return;
        event.preventDefault();
        event.stopPropagation();
        close(null);
      };
      const input = h('input', {
        class: 'text-input',
        type: 'text',
        placeholder,
        maxlength: maxLength,
        autocomplete: 'off',
        spellcheck: 'false',
        'aria-label': title,
      });
      input.value = initialValue;
      const form = h(
        'form',
        {
          class: 'modal-card',
          onSubmit: (event) => {
            event.preventDefault();
            close(input.value.trim());
          },
        },
        h('p', { class: 'modal-kicker', text: '收藏夹' }),
        h('h3', { class: 'modal-title', text: title }),
        description ? h('p', { class: 'modal-description', text: description }) : null,
        h('label', { class: 'modal-field' }, h('span', { text: '名称或链接' }), input),
        h(
          'div',
          { class: 'modal-actions' },
          h(
            'button',
            { class: 'btn btn-ghost', type: 'button', onClick: () => close(null) },
            '取消'
          ),
          h('button', { class: 'btn btn-primary', type: 'submit' }, confirmText)
        )
      );
      overlay.addEventListener('mousedown', (event) => {
        if (event.target === overlay) close(null);
      });
      overlay.appendChild(form);
      document.body.appendChild(overlay);
      document.addEventListener('keydown', onKey, true);
      requestAnimationFrame(() => {
        input.focus();
        input.select();
      });
    });
  }
  async function createFavoriteCollectionFlow() {
    if (ui.favoriteDialogOpen) return;
    if (state.library.favoriteCollections.length >= core.FAVORITE_COLLECTION_LIMIT) {
      showToast(`最多可创建 ${core.FAVORITE_COLLECTION_LIMIT} 个本地收藏夹。`, {
        tone: 'info',
        duration: 3600,
      });
      return;
    }
    ui.favoriteDialogOpen = true;
    let value;
    try {
      value = await openTextPromptDialog({
        title: '新建收藏夹',
        description: `本地收藏夹名称最多 ${core.FAVORITE_COLLECTION_NAME_MAX} 个字。在 B 站会创建对应收藏夹「BiliTune-<名称>-01」；超过 1000 首自动分卷。`,
        placeholder: '例如：日语歌',
        confirmText: '创建',
        maxLength: core.FAVORITE_COLLECTION_NAME_MAX,
      });
    } finally {
      ui.favoriteDialogOpen = false;
    }
    if (value === null) return;
    const validation = core.validateFavoriteCollectionName(value);
    if (!validation.ok) {
      showToast(validation.error, { tone: 'error', duration: 4200 });
      return;
    }
    const duplicate = state.library.favoriteCollections.some(
      (collection) => collection.name.toLowerCase() === validation.name.toLowerCase()
    );
    if (duplicate) {
      showToast(`已有同名收藏夹「${validation.name}」。`, { tone: 'error', duration: 3600 });
      return;
    }
    const collection = {
      id: newFavoriteCollectionId(),
      name: validation.name,
      kind: 'managed',
      tracks: [],
      remote: { mid: null, folders: [] },
      source: null,
    };
    state.library.favoriteCollections.push(collection);
    state.library.activeFavoriteCollectionId = collection.id;
    state.library.favoriteTargetCollectionId = collection.id;
    persistLibraryNow();
    ui.lastPlayerTrackKey = '';
    updateNav();
    updatePlayerTrackInfo();
    if (state.view === 'favorites') renderViewContent(els.musicView.scrollTop);
    let message = `已新建收藏夹「${collection.name}」`;
    let tone = 'success';
    if (state.account && state.account.loggedIn) {
      try {
        if (ui.favoriteSyncing && ui.favoriteSyncPromise) {
          await ui.favoriteSyncPromise.catch(() => {});
        }
        const folder = await ensureFavoriteFolderForCollection(collection);
        persistLibraryNow();
        message += `，B 站收藏夹：${folder.title}`;
        if (state.view === 'favorites') renderViewContent(els.musicView.scrollTop);
      } catch (error) {
        tone = 'info';
        message += `；B 站收藏夹创建失败：${error.message || '请稍后重试'}`;
      }
    }
    showToast(message, { tone, duration: tone === 'success' ? 4200 : 6200 });
  }
  async function renameFavoriteCollectionFlow() {
    if (ui.favoriteDialogOpen) return;
    const collection = activeFavoriteCollection();
    if (!collection) return;
    const managed = collection.kind === 'managed';
    ui.favoriteDialogOpen = true;
    let value;
    try {
      value = await openTextPromptDialog({
        title: '重命名收藏夹',
        description: managed
          ? `本地分类名最多 ${core.FAVORITE_COLLECTION_NAME_MAX} 个字；对应的 B 站 BiliTune 收藏夹标题也会一起改名。`
          : '只修改客户端里的显示名称，不会影响导入的文件或 B 站收藏夹。',
        value: collection.name,
        confirmText: '保存',
        maxLength: managed ? core.FAVORITE_COLLECTION_NAME_MAX : 60,
      });
    } finally {
      ui.favoriteDialogOpen = false;
    }
    if (value === null) return;
    let name = core.cleanString(value, managed ? core.FAVORITE_COLLECTION_NAME_MAX : 60);
    if (managed) {
      const validation = core.validateFavoriteCollectionName(value);
      if (!validation.ok) {
        showToast(validation.error, { tone: 'error', duration: 4200 });
        return;
      }
      name = validation.name;
    }
    if (!name) {
      showToast('请输入收藏夹名称。', { tone: 'error', duration: 3600 });
      return;
    }
    if (name === collection.name) return;
    const duplicate = state.library.favoriteCollections.some(
      (candidate) =>
        candidate.id !== collection.id && candidate.name.toLowerCase() === name.toLowerCase()
    );
    if (duplicate) {
      showToast(`已有同名收藏夹「${name}」。`, { tone: 'error', duration: 3600 });
      return;
    }
    const folders =
      managed && collection.remote && Array.isArray(collection.remote.folders)
        ? collection.remote.folders
        : [];
    const renamed = [];
    try {
      for (const folder of folders) {
        const previousTitle = folder.title;
        const title = core.favoriteFolderTitle(name, folder.volume);
        await api.favorites.renameFolder(folder.id, title);
        folder.title = title;
        renamed.push({ id: folder.id, previousTitle });
      }
    } catch (error) {
      for (const item of renamed) {
        try {
          await api.favorites.renameFolder(item.id, item.previousTitle);
        } catch {
          // A later refresh can show the final remote name.
        }
      }
      for (const item of renamed) {
        const folder = folders.find((candidate) => candidate.id === item.id);
        if (folder) folder.title = item.previousTitle;
      }
      showToast(`重命名失败：${error.message || '请稍后重试'}`, {
        tone: 'error',
        duration: 5400,
      });
      return;
    }
    collection.name = name;
    persistLibraryNow();
    ui.lastPlayerTrackKey = '';
    updateNav();
    updatePlayerTrackInfo();
    if (state.view === 'favorites') renderViewContent(els.musicView.scrollTop);
    showToast(
      `已重命名为「${name}」${folders.length ? '，B 站收藏夹已同步改名' : ''}`,
      { tone: 'success', duration: 4200 }
    );
  }
  function favoriteCollectionSummary(collection) {
    const count = collection.tracks.length;
    if (collection.kind === 'imported') {
      const source = collection.source || {};
      let origin = '来自 B 站公开收藏夹';
      if (source.kind === 'file') origin = '来自导入的文件';
      else if (source.ownerName) origin = `来自 @${source.ownerName}`;
      return `共 ${count} 首 · 只读 · ${origin}`;
    }
    if (!state.account || !state.account.loggedIn) {
      return `共 ${count} 首 · 登录后同步到 B 站收藏夹`;
    }
    if (ui.favoriteSyncing) return `共 ${count} 首 · 正在同步 B 站收藏夹…`;
    if (ui.favoriteSyncError) return `共 ${count} 首 · 同步失败，可点击“刷新”重试`;
    const folders =
      collection.remote && Array.isArray(collection.remote.folders)
        ? collection.remote.folders
        : [];
    if (folders.length) {
      return `共 ${count} 首 · B 站收藏夹：${folders[0].title}${
        folders.length > 1 ? ` 等 ${folders.length} 个` : ''
      }`;
    }
    return `共 ${count} 首 · 首次收藏时自动创建 ${core.favoriteFolderTitle(
      collection.name,
      1
    )}`;
  }
  function renderFavoriteCollectionBar(active) {
    const tabs = state.library.favoriteCollections.map((collection) =>
      h(
        'button',
        {
          class: `favorite-collection-tab${collection.id === active.id ? ' is-active' : ''}`,
          type: 'button',
          dataset: { favoriteCollection: collection.id },
          'aria-pressed': collection.id === active.id ? 'true' : 'false',
          title:
            collection.kind === 'imported'
              ? `导入的只读收藏夹，共 ${collection.tracks.length} 首`
              : `本地分类，B 站收藏夹同步，共 ${collection.tracks.length} 首`,
          onClick: () => selectFavoriteCollection(collection.id),
        },
        h('span', { class: 'favorite-collection-tab-name', text: collection.name }),
        h('span', {
          class: 'favorite-collection-tab-count',
          text: String(collection.tracks.length),
        }),
        collection.kind === 'imported'
          ? h('span', { class: 'favorite-collection-tab-tag', text: '只读' })
          : null
      )
    );
    return h(
      'div',
      { class: 'favorite-collection-bar' },
      h(
        'div',
        { class: 'favorite-collection-tabs', role: 'group', 'aria-label': '收藏夹分类' },
        tabs
      ),
      h(
        'div',
        { class: 'favorite-collection-tools' },
        h(
          'button',
          {
            class: 'btn btn-soft btn-sm',
            type: 'button',
            title: '新建本地收藏夹',
            onClick: () => createFavoriteCollectionFlow(),
          },
          icon('plus', 14),
          '新建收藏夹'
        ),
        h(
          'button',
          {
            class: 'btn btn-ghost btn-sm',
            type: 'button',
            title: '重命名当前收藏夹',
            disabled: ui.favoriteSyncing || ui.favoriteActionBusy,
            onClick: () => renameFavoriteCollectionFlow(),
          },
          '重命名'
        ),
        h(
          'button',
          {
            class: 'btn btn-soft btn-sm',
            type: 'button',
            title: '导入别人的公开 B 站收藏夹（只读）',
            onClick: () => importBilibiliFavoriteFlow(),
          },
          icon('link', 14),
          '导入 B站收藏夹'
        ),
        h(
          'button',
          {
            class: 'btn btn-soft btn-sm',
            type: 'button',
            title: '导入 BiliTune 歌单 JSON 文件（只读）',
            onClick: () => importFavoritesPlaylist(),
          },
          icon('upload', 14),
          '导入歌单'
        ),
        h(
          'button',
          {
            class: 'btn btn-ghost btn-sm',
            type: 'button',
            title: '刷新 B 站收藏夹',
            disabled: ui.favoriteSyncing,
            onClick: () => refreshFavoriteCollections(),
          },
          icon('refresh', 14, ui.favoriteSyncing ? 'spin' : ''),
          ui.favoriteSyncing ? '同步中' : '刷新'
        )
      )
    );
  }
  function renderFavoriteNotices(collection) {
    const notices = [];
    if (collection.kind === 'imported') {
      notices.push(
        h(
          'div',
          { class: 'favorite-sync-note' },
          icon('lock', 14),
          h('span', {
            text: '这是从 B 站导入的只读收藏夹，只保存在这台电脑上；不会修改对方的收藏夹，也不会触发点赞、投币。',
          })
        )
      );
      return notices;
    }
    if (!state.account || !state.account.loggedIn) {
      notices.push(
        h(
          'div',
          { class: 'favorite-sync-note' },
          icon('login', 14),
          h('span', { text: '登录 B 站后，收藏会同步到 B 站收藏夹并自动一键三连。' }),
          h(
            'button',
            {
              class: 'btn btn-ghost btn-sm',
              type: 'button',
              onClick: () => openBrowserLogin(),
            },
            '登录 B 站'
          )
        )
      );
    } else if (ui.favoriteSyncError) {
      notices.push(
        h(
          'div',
          { class: 'favorite-sync-note is-error' },
          icon('alert-circle', 14),
          h('span', { text: `同步失败：${ui.favoriteSyncError}` }),
          h(
            'button',
            {
              class: 'btn btn-ghost btn-sm',
              type: 'button',
              onClick: () => refreshFavoriteCollections(),
            },
            '重试'
          )
        )
      );
    } else if (ui.favoriteSyncing) {
      notices.push(
        h(
          'div',
          { class: 'favorite-sync-note' },
          icon('loader', 14, 'spin'),
          h('span', { text: '正在同步 B 站收藏夹…' })
        )
      );
    } else if (
      !collection.remote ||
      !collection.remote.mid ||
      !Array.isArray(collection.remote.folders) ||
      collection.remote.folders.length === 0
    ) {
      notices.push(
        h(
          'div',
          { class: 'favorite-sync-note' },
          icon('link', 14),
          h('span', {
            text: `首次收藏时会自动创建 B 站收藏夹：${core.favoriteFolderTitle(
              collection.name,
              1
            )}`,
          })
        )
      );
    }
    return notices;
  }
  async function exportFavoritesPlaylist() {
    if (ui.playlistBusy) return;
    const collection = activeFavoriteCollection();
    if (!collection || !collection.tracks.length) {
      showToast('还没有可导出的收藏歌曲', { tone: 'info' });
      return;
    }
    ui.playlistBusy = true;
    try {
      const result = await api.exportPlaylist({
        name: collection.name,
        tracks: collection.tracks,
      });
      if (!result || result.canceled) return;
      showToast(`已导出「${collection.name}」共 ${result.count} 首`, {
        tone: 'success',
        duration: 3400,
      });
    } catch (error) {
      showToast(error.message || '导出歌单失败，请稍后重试。', {
        tone: 'error',
        duration: 5000,
      });
    } finally {
      ui.playlistBusy = false;
    }
  }
  async function importFavoritesPlaylist() {
    if (ui.playlistBusy) return;
    if (state.library.favoriteCollections.length >= core.FAVORITE_COLLECTION_LIMIT) {
      showToast(`最多可创建 ${core.FAVORITE_COLLECTION_LIMIT} 个本地收藏夹。`, {
        tone: 'info',
        duration: 3600,
      });
      return;
    }
    ui.playlistBusy = true;
    try {
      const result = await api.importPlaylist();
      if (!result || result.canceled) return;
      if (result.error) {
        showToast(result.error, { tone: 'error', duration: 5200 });
        return;
      }
      const imported = Array.isArray(result.tracks) ? result.tracks : [];
      const fileInvalid = Math.max(0, Number(result.invalidCount) || 0);
      const fileDuplicates = Math.max(0, Number(result.duplicateCount) || 0);
      const fileOverflow = Math.max(0, Number(result.overflowCount) || 0);
      if (!imported.length) {
        const skipped = fileInvalid + fileDuplicates + fileOverflow;
        showToast(
          skipped ? `歌单里没有可导入的歌曲（${skipped} 条被跳过）` : '歌单里没有歌曲',
          { tone: 'info', duration: 4400 }
        );
        return;
      }
      const fromTitle = core.cleanString(result.name, 30);
      const fromFile = core.cleanString(String(result.fileName || '').replace(/\.json$/i, ''), 30);
      const baseName = fromTitle || fromFile || '导入的歌单';
      const duplicate = state.library.favoriteCollections.find(
        (collection) =>
          collection.kind === 'imported' &&
          collection.source &&
          collection.source.kind === 'file' &&
          collection.source.folderTitle === baseName &&
          sameFavoriteTrackSet(collection.tracks, imported)
      );
      if (duplicate) {
        state.library.activeFavoriteCollectionId = duplicate.id;
        persistLibraryNow();
        updateNav();
        ui.lastPlayerTrackKey = '';
        updatePlayerTrackInfo();
        if (state.view === 'favorites') renderViewContent(els.musicView.scrollTop);
        showToast(`这个歌单已经导入过，已切换到「${duplicate.name}」。`, {
          tone: 'info',
          duration: 3800,
        });
        return;
      }
      const name = uniqueFavoriteCollectionName(baseName);
      const collection = {
        id: newFavoriteCollectionId(),
        name,
        kind: 'imported',
        tracks: imported,
        remote: { mid: null, folders: [] },
        source: {
          kind: 'file',
          url: '',
          mid: '',
          mediaId: '',
          folderTitle: baseName,
          ownerName: '',
          importedAt: Date.now(),
        },
      };
      state.library.favoriteCollections.push(collection);
      state.library.activeFavoriteCollectionId = collection.id;
      persistLibraryNow();
      updateNav();
      ui.lastPlayerTrackKey = '';
      updatePlayerTrackInfo();
      if (state.view === 'favorites') renderViewContent(els.musicView.scrollTop);
      const skipped = fileInvalid + fileDuplicates + fileOverflow;
      showToast(
        `已导入「${name}」共 ${imported.length} 首（只读）${
          skipped ? `，跳过 ${skipped} 条` : ''
        }`,
        { tone: 'success', duration: 4800 }
      );
    } catch (error) {
      showToast(error.message || '导入歌单失败，请稍后重试。', {
        tone: 'error',
        duration: 5000,
      });
    } finally {
      ui.playlistBusy = false;
    }
  }
  async function resolvePublicFavoriteFolder(parsed) {
    let mediaId = parsed.mediaId ? String(parsed.mediaId) : '';
    if (!mediaId) {
      const folders = await api.favorites.listFolders(parsed.mid);
      const match = folders.find(
        (folder) =>
          String(folder.fid) === String(parsed.fid) || String(folder.id) === String(parsed.fid)
      );
      if (!match) {
        throw new Error('没有找到这个公开收藏夹，请确认链接有效且收藏夹为公开。');
      }
      mediaId = String(match.id);
    }
    const info = await api.favorites.folderInfo(mediaId);
    const items = await api.favorites.folderItems(mediaId);
    return { info, items, mediaId };
  }
  async function importBilibiliFavoriteFlow() {
    if (ui.playlistBusy || ui.favoriteDialogOpen) return;
    if (state.library.favoriteCollections.length >= core.FAVORITE_COLLECTION_LIMIT) {
      showToast(`最多可创建 ${core.FAVORITE_COLLECTION_LIMIT} 个本地收藏夹。`, {
        tone: 'info',
        duration: 3600,
      });
      return;
    }
    ui.favoriteDialogOpen = true;
    let value;
    try {
      value = await openTextPromptDialog({
        title: '导入 B 站收藏夹',
        description:
          '粘贴别人公开的 B 站收藏夹分享链接。导入后会作为只读收藏夹显示在客户端，不会修改你的 B 站收藏，也不会触发三连。',
        placeholder: 'https://space.bilibili.com/…/favlist?fid=…',
        confirmText: '导入',
        maxLength: 300,
      });
    } finally {
      ui.favoriteDialogOpen = false;
    }
    if (value === null) return;
    if (!value) {
      showToast('请输入 B 站收藏夹链接。', { tone: 'error' });
      return;
    }
    const parsed = core.parseFavoriteFolderUrl(value);
    if (!parsed) {
      showToast('无法识别这个链接。请粘贴 B 站“收藏夹”的分享链接。', {
        tone: 'error',
        duration: 4600,
      });
      return;
    }
    ui.playlistBusy = true;
    try {
      const { info, items, mediaId } = await resolvePublicFavoriteFolder(parsed);
      const tracks = Array.isArray(items.tracks) ? items.tracks : [];
      if (!tracks.length) {
        showToast('这个收藏夹没有可导入的歌曲。', { tone: 'info' });
        return;
      }
      if (state.library.favoriteCollections.length >= core.FAVORITE_COLLECTION_LIMIT) {
        showToast(`最多可创建 ${core.FAVORITE_COLLECTION_LIMIT} 个本地收藏夹。`, {
          tone: 'info',
          duration: 3600,
        });
        return;
      }
      const baseName = info.title || '导入的收藏夹';
      const existing = state.library.favoriteCollections.find(
        (collection) =>
          collection.kind === 'imported' &&
          collection.source &&
          collection.source.kind === 'bilibili' &&
          String(collection.source.mediaId) === String(mediaId)
      );
      if (existing) {
        existing.tracks = tracks;
        existing.source = {
          ...(existing.source || {}),
          kind: 'bilibili',
          url: value,
          mid: String(info.mid || parsed.mid || ''),
          mediaId: String(info.id || mediaId),
          folderTitle: info.title || baseName,
          ownerName: info.ownerName || (existing.source && existing.source.ownerName) || '',
          importedAt: Date.now(),
        };
        state.library.activeFavoriteCollectionId = existing.id;
        persistLibraryNow();
        updateNav();
        ui.lastPlayerTrackKey = '';
        updatePlayerTrackInfo();
        if (state.view === 'favorites') renderViewContent(els.musicView.scrollTop);
        showToast(`已更新导入的收藏夹「${existing.name}」，共 ${tracks.length} 首（只读）`, {
          tone: 'success',
          duration: 4600,
        });
        return;
      }
      const name = uniqueFavoriteCollectionName(baseName);
      const collection = {
        id: newFavoriteCollectionId(),
        name,
        kind: 'imported',
        tracks,
        remote: { mid: null, folders: [] },
        source: {
          kind: 'bilibili',
          url: value,
          mid: String(info.mid || parsed.mid || ''),
          mediaId: String(info.id || mediaId),
          folderTitle: info.title || baseName,
          ownerName: info.ownerName || '',
          importedAt: Date.now(),
        },
      };
      state.library.favoriteCollections.push(collection);
      state.library.activeFavoriteCollectionId = collection.id;
      persistLibraryNow();
      updateNav();
      ui.lastPlayerTrackKey = '';
      updatePlayerTrackInfo();
      if (state.view === 'favorites') renderViewContent(els.musicView.scrollTop);
      showToast(`已导入「${name}」共 ${tracks.length} 首（只读）`, {
        tone: 'success',
        duration: 4800,
      });
    } catch (error) {
      showToast(error.message || '导入 B 站收藏夹失败，请稍后重试。', {
        tone: 'error',
        duration: 5400,
      });
    } finally {
      ui.playlistBusy = false;
    }
  }
  function renderFavoritesView() {
    const active = activeFavoriteCollection() || state.library.favoriteCollections[0];
    if (!active) {
      return emptyState({
        iconName: 'heart',
        title: '收藏夹还没有准备好',
        text: '请重启 BiliTune 后再试。',
      });
    }
    const collectionBar = renderFavoriteCollectionBar(active);
    const notices = renderFavoriteNotices(active);
    const noticeRow = notices.length
      ? h('div', { class: 'favorite-notices' }, notices)
      : null;
    const tracks = active.tracks;
    if (!tracks.length) {
      const imported = active.kind === 'imported';
      const actions = [
        h(
          'button',
          {
            class: 'btn btn-primary',
            type: 'button',
            onClick: () => focusSearch(),
          },
          icon('search', 16),
          '去搜索音乐'
        ),
        !imported && !(state.account && state.account.loggedIn)
          ? h(
              'button',
              {
                class: 'btn btn-soft',
                type: 'button',
                onClick: () => openBrowserLogin(),
              },
              icon('login', 16),
              '登录 B 站'
            )
          : null,
        h(
          'button',
          {
            class: 'btn btn-ghost',
            type: 'button',
            onClick: () => setView('browser'),
          },
          icon('globe', 16),
          '打开 B 站浏览器'
        ),
      ].filter(Boolean);
      return h(
        'div',
        {},
        collectionBar,
        noticeRow,
        emptyState({
          iconName: imported ? 'list-music' : 'heart',
          title: imported ? '这个收藏夹没有歌曲' : '还没有收藏',
          text: imported
            ? '导入的 B 站公开收藏夹里没有可播放的歌曲。'
            : state.account && state.account.loggedIn
              ? `播放一首喜欢的歌，点一下爱心，会自动收藏到 B 站「${core.favoriteFolderTitle(
                  active.name,
                  1
                )}」并一键三连。`
              : '登录 B 站后，播放一首喜欢的歌，点一下爱心，就会同步到 B 站收藏夹并自动点赞、投币。',
          actions,
        })
      );
    }
    return h(
      'div',
      {},
      collectionBar,
      noticeRow,
      h(
        'div',
        { class: 'page-head' },
        h(
          'div',
          { class: 'page-head-copy' },
          h('p', {
            class: 'kicker',
            text: active.kind === 'imported' ? '导入的收藏夹' : '我的收藏',
          }),
          h('h2', { text: active.name }),
          h('p', { text: favoriteCollectionSummary(active) })
        ),
        h(
          'div',
          { class: 'page-actions' },
          h(
            'button',
            {
              class: 'btn btn-soft',
              type: 'button',
              title: '把当前收藏夹导出为 JSON 歌单',
              onClick: () => exportFavoritesPlaylist(),
            },
            icon('download', 15),
            '导出歌单'
          ),
          h(
            'button',
            { class: 'btn btn-primary', type: 'button', onClick: () => playAll(tracks) },
            icon('play', 14),
            '播放全部'
          )
        )
      ),
      h(
        'div',
        { class: 'track-list' },
        tracks.map((track, index) =>
          buildTrackRow(track, index, {
            mode: 'favorites',
            readOnly: active.kind === 'imported',
          })
        )
      )
    );
  }

  return {
    favoriteCollectionById,
    activeFavoriteCollection,
    favoriteTargetCollection,
    favoriteCollectionsWithTrack,
    newFavoriteCollectionId,
    managedFavoriteCollections,
    favoriteFolderToStored,
    favoriteFolderGroupsFromApi,
    uniqueFavoriteCollectionName,
    sameFavoriteTrackSet,
    syncFavoritesFromRemote,
    ensureFavoriteSync,
    scheduleFavoriteSync,
    refreshFavoriteCollections,
    selectFavoriteCollection,
    ensureFavoriteFolderForCollection,
    favoriteActionSummary,
    addFavoriteToTarget,
    removeFavoriteFromTarget,
    toggleFavorite,
    toggleFavoriteCurrent,
    openTextPromptDialog,
    createFavoriteCollectionFlow,
    renameFavoriteCollectionFlow,
    favoriteCollectionSummary,
    renderFavoriteCollectionBar,
    renderFavoriteNotices,
    exportFavoritesPlaylist,
    importFavoritesPlaylist,
    resolvePublicFavoriteFolder,
    importBilibiliFavoriteFlow,
    renderFavoritesView,
  };
}
