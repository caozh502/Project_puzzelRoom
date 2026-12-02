import { chromium } from '@playwright/test';
import { startDistServer } from './tests/helpers/serve.mjs';
import fs from 'fs';
const { server, baseURL } = await startDistServer();
const dir = 'I:/hermes_generated/gen/vid';
fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const ctx = await b.newContext({ viewport: { width: 960, height: 540 }, recordVideo: { dir, size: { width: 960, height: 540 } } });
const p = await ctx.newPage();
await p.goto(baseURL + '/');
await p.waitForSelector('#loading-overlay', { state: 'hidden', timeout: 60000 });
await p.waitForTimeout(1500);
const dot = await p.evaluate(() => {
  const r = document.getElementById('start-dot').getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
});
await p.mouse.click(dot.x, dot.y);
// 直接推进到退出：等到 ripple loader opacity=0
await p.waitForFunction(() => document.querySelector('.ripple-loader').style.opacity === '0', null, { timeout: 30000, polling: 20 });
await p.waitForTimeout(2200);
await ctx.close(); await b.close(); server.close();
const vids = fs.readdirSync(dir).filter(f => f.endsWith('.webm'));
console.log(vids[0]);
fs.copyFileSync(dir + '/' + vids[0], dir + '/out.webm');
