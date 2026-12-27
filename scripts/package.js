#!/usr/bin/env node

/*
 * Build a double-clickable desktop bundle for the current platform.
 * On macOS this creates dist/BiliTune-darwin-<arch>/BiliTune.app with an ad-hoc signature.
 * It is suitable for local use. Distribution to other Macs would require Developer ID
 * signing and notarization (not included here).
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as packagerModule from '@electron/packager';

const { packager } = packagerModule;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const packageJson = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const out = process.env.BILITUNE_PACKAGE_OUT
  ? path.resolve(process.env.BILITUNE_PACKAGE_OUT)
  : path.join(root, 'dist');

function findCachedElectronZip(dir, expectedName, depth = 0) {
  if (depth > 3 || !fs.existsSync(dir)) return null;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isFile() && entry.name === expectedName) return full;
    if (entry.isDirectory()) {
      const found = findCachedElectronZip(full, expectedName, depth + 1);
      if (found) return found;
    }
  }
  return null;
}

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const options = {
    dir: root,
    out,
    name: 'BiliTune',
    platform: process.platform,
    arch: process.arch,
    overwrite: true,
    prune: true,
    asar: true,
    appVersion: packageJson.version,
    appBundleId: 'com.bilitune.desktop',
    appCategoryType: 'public.app-category.music',
    ignore: [
      /\/tests(\/|$)/,
      /\/test-results(\/|$)/,
      /\/scripts(\/|$)/,
      /\/docs(\/|$)/,
      /\/\.npm-cache(\/|$)/,
      /\/\.electron-cache(\/|$)/,
      /\/dist(\/|$)/,
      /\/README\.md$/,
      /\/\.gitignore$/,
      /\/assets\/icon\.iconset(\/|$)/,
    ],
  };
  // The .icns icon is applied explicitly after packaging (see below), together with the
  // ad-hoc signature, so packager's optional Icon Composer format is not needed here.
  // In restricted environments the default user cache (~/Library/Caches/electron)
  // may not be writable. The Electron package's own cache already contains the
  // matching zip from `npm start`; point packager at it directly when available.
  const electronVersion = JSON.parse(
    fs.readFileSync(path.join(root, 'node_modules', 'electron', 'package.json'), 'utf8')
  ).version;
  const expectedZip = `electron-v${electronVersion}-${process.platform}-${process.arch}.zip`;
  const cachedZip = findCachedElectronZip(path.join(root, '.electron-cache'), expectedZip);
  if (cachedZip) {
    options.electronZipDir = path.dirname(cachedZip);
    console.log(`Using cached Electron zip: ${cachedZip}`);
  }

  const appPaths = await packager(options);
  for (const appPath of appPaths) {
    console.log(`Packaged: ${appPath}`);
    if (process.platform === 'darwin') {
      const appBundle = path.join(appPath, 'BiliTune.app');
      const resources = path.join(appBundle, 'Contents', 'Resources');
      const plist = path.join(appBundle, 'Contents', 'Info.plist');
      const packagedIcon = 'BiliTune.icns';
      fs.copyFileSync(path.join(root, 'assets', 'icon.icns'), path.join(resources, packagedIcon));
      fs.rmSync(path.join(resources, 'electron.icns'), { force: true });
      execFileSync('/usr/libexec/PlistBuddy', [
        '-c',
        `Set :CFBundleIconFile ${packagedIcon}`,
        plist,
      ]);
      // Local-use ad-hoc signature (not a Developer ID / notarized distribution build).
      execFileSync('codesign', ['--force', '--deep', '--sign', '-', appBundle]);
      execFileSync('codesign', ['--verify', '--deep', '--strict', '--verbose=2', appBundle], {
        stdio: 'pipe',
      });
      console.log(`Ad-hoc signed: ${appBundle}`);
      const zipPath = path.join(out, `BiliTune-macOS-${process.arch}.zip`);
      fs.rmSync(zipPath, { force: true });
      execFileSync(
        'ditto',
        ['-c', '-k', '--keepParent', '--norsrc', '--noextattr', '--noqtn', '--noacl', appBundle, zipPath],
        { env: { ...process.env, COPYFILE_DISABLE: '1' } }
      );
      console.log(`Zip: ${zipPath}`);
      console.log(`Open with: open "${appPath}"`);
    }
  }
})().catch((error) => {
  console.error('PACKAGE_FAILED');
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
});
