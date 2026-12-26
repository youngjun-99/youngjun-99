// Re-render the README animations: cd tools && npm install && npm run render
// Needs Google Chrome (set CHROME to its path if not the Windows default) and ffmpeg.
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import puppeteer from 'puppeteer-core';

const root = path.resolve(import.meta.dirname, '..');
const types = { 'index.html': 'text/html; charset=utf-8', 'scene.js': 'text/javascript', 'style.css': 'text/css' };
const server = http.createServer((q, r) => {
  const name = new URL(q.url, 'http://x').pathname.slice(1) || 'index.html';
  if (!Object.hasOwn(types, name)) return r.writeHead(404).end();
  r.writeHead(200, { 'content-type': types[name] });
  r.end(fs.readFileSync(path.join(root, 'docs', name)));
}).listen(8765);

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--hide-scrollbars'],
});
const FRAMES = 160, FPS = 20;
for (const theme of ['dark', 'light']) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `profile-${theme}-`));
  const page = await browser.newPage();
  page.on('pageerror', e => { throw e; });
  await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: theme }]);
  await page.setViewport({ width: 1100, height: 640, deviceScaleFactor: 1.5 });
  await page.goto('http://localhost:8765/?capture', { waitUntil: 'networkidle0' });
  await page.waitForFunction('window.seek');
  for (let i = 0; i < FRAMES; i++) {
    await page.evaluate(t => window.seek(t), i / FRAMES);
    await page.screenshot({ path: path.join(dir, `f${String(i).padStart(4, '0')}.png`) });
  }
  await page.close();
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-framerate', String(FPS), '-i', path.join(dir, 'f%04d.png'),
    '-c:v', 'libwebp_anim', '-q:v', '82', '-loop', '0', path.join(root, 'assets', `card-${theme}.webp`)]);
  fs.copyFileSync(path.join(dir, 'f0012.png'), path.join(os.tmpdir(), `profile-preview-${theme}.png`));
  fs.rmSync(dir, { recursive: true });
}
await browser.close();
server.close();
