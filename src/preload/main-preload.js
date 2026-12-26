'use strict';

const { contextBridge, ipcRenderer } = require('electron');

async function call(channel, ...args) {
  const response = await ipcRenderer.invoke(channel, ...args);
  if (!response || typeof response !== 'object') {
    throw new Error('主进程没有返回结果。');
  }
  if (!response.ok) {
    const error = new Error(
      (response.error && response.error.message) || '操作失败，请稍后重试。'
    );
    error.code = (response.error && response.error.code) || 'ERROR';
    throw error;
  }
  return response.data;
}

function subscribe(channel, callback) {
  if (typeof callback !== 'function') return () => {};
  const listener = (_event, payload) => {
    try {
      callback(payload);
    } catch (error) {
      console.error(`[BiliTune] listener for ${channel} failed`, error);
    }
  };
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

function sendPlayerCommand(channel, ...args) {
  return call(channel, ...args);
}

contextBridge.exposeInMainWorld('biliTune', {
  platform: process.platform,
  search: (params) => call('search:videos', params),
  searchPriorityAccounts: (params) => call('search:priority', params),
  resolveAccount: (mid) => call('accounts:resolve', mid),
  getLibrary: () => call('library:load'),
  saveLibrary: (library) => ipcRenderer.send('library:save', library),
  exportPlaylist: (payload) => call('playlist:export', payload),
  importPlaylist: () => call('playlist:import'),
  getAccount: () => call('account:get'),
  refreshAccount: () => call('account:refresh'),
  onAccount: (callback) => subscribe('account:changed', callback),
  player: {
    getState: () => call('player:get-state'),
    play: (track, options) => call('player:play', track, options),
    toggle: () => sendPlayerCommand('player:toggle'),
    seek: (seconds) => call('player:seek', seconds),
    setVolume: (value) => call('player:set-volume', value),
    setMuted: (muted) => call('player:set-muted', muted),
    stop: () => call('player:stop'),
    onState: (callback) => subscribe('player:state', callback),
    onTrack: (callback) => subscribe('player:track', callback),
  },
  browser: {
    getState: () => call('browser:get-state'),
    back: () => call('browser:back'),
    forward: () => call('browser:forward'),
    reload: () => call('browser:reload'),
    home: () => call('browser:home'),
    login: () => call('browser:login'),
    openExternal: () => call('browser:open-external'),
    setVisible: (visible, bounds) =>
      ipcRenderer.send('browser:set-visible', { visible: Boolean(visible), bounds }),
    setBounds: (bounds) => ipcRenderer.send('browser:set-bounds', bounds),
    onState: (callback) => subscribe('browser:state', callback),
  },
  favorites: {
    listFolders: (mid) => call('favorites:list-folders', mid),
    folderInfo: (mediaId) => call('favorites:folder-info', mediaId),
    folderItems: (mediaId) => call('favorites:folder-items', mediaId),
    createFolder: (title) => call('favorites:create-folder', title),
    renameFolder: (mediaId, title) => call('favorites:rename-folder', { mediaId, title }),
    favoriteVideo: (payload) => call('favorites:triple', payload),
    addFavorite: (payload) => call('favorites:add', payload),
    unfavoriteVideo: (payload) => call('favorites:unfavorite', payload),
  },
});
