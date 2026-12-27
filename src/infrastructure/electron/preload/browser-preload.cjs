'use strict';

/*
 * Runs in the isolated preload world before Bilibili's own scripts.
 *
 * When the <video> ends, notify the main process immediately and stop the site's own
 * ended handlers from advancing to a recommended video. BiliTune's queue owns the
 * next-track decision. No access control or network response is involved; the preload
 * exposes no API to the page and the main process verifies the sender.
 */
const { ipcRenderer } = require('electron');

window.addEventListener(
  'ended',
  (event) => {
    const target = event.target;
    if (target && target.tagName === 'VIDEO') {
      ipcRenderer.send('bpx:video-ended');
      event.stopImmediatePropagation();
    }
  },
  true
);
