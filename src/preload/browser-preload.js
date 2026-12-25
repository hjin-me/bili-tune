'use strict';

/*
 * Runs in the isolated preload world before Bilibili's own scripts.
 *
 * When the <video> ends, notify the main process immediately. The main process can then
 * let BiliTune's queue choose the next track, rather than Bilibili's "auto play next
 * recommended video" taking over. We still let the site's own event handlers run; no
 * access control or network response is involved. The preload exposes no API to the
 * page, and the main process verifies that the message came from this browser view.
 */
const { ipcRenderer } = require('electron');

window.addEventListener(
  'ended',
  (event) => {
    const target = event.target;
    if (target && target.tagName === 'VIDEO') {
      ipcRenderer.send('bpx:video-ended');
    }
  },
  true
);
