#!/usr/bin/env node

/*
 * Cross-platform development launcher.
 *
 * Why this file exists:
 *  - Some terminals export ELECTRON_RUN_AS_NODE=1, which makes `electron .` behave like
 *    Node instead of opening a window. We strip that variable only for the child.
 *  - Inside restricted CI/sandbox sessions Chromium's own sandbox may be unavailable.
 *    BILITUNE_NO_SANDBOX=1 adds --no-sandbox for those environments. It is deliberately
 *    opt-in so a normal desktop launch keeps Chromium's sandbox enabled.
 */
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

let electronPath;
try {
  electronPath = (await import('electron')).default;
} catch (error) {
  console.error('找不到 Electron。请先在项目目录运行 npm install。');
  console.error(error.message);
  process.exit(1);
}

const forwarded = process.argv.slice(2).filter((arg) => arg !== '--no-sandbox');
const useNoSandbox =
  process.env.BILITUNE_NO_SANDBOX === '1' || process.argv.includes('--no-sandbox');
const args = [];
if (useNoSandbox) args.push('--no-sandbox');
args.push(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), ...forwarded);

const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;

const child = spawn(electronPath, args, { stdio: 'inherit', env });
child.on('error', (error) => {
  console.error('启动 BiliTune 失败：', error.message);
  process.exit(1);
});
child.on('exit', (code, signal) => {
  if (signal) process.kill(process.pid, signal);
  else process.exit(code === null ? 1 : code);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    if (!child.killed) child.kill(signal);
  });
}
