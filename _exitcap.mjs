import { chromium } from '@playwright/test';
import { startDistServer } from './tests/helpers/serve.mjs';
import fs from 'fs';
const { server, baseURL } = await startDistServer();
const dir = 'I:/hermes_generated/gen/exit';
fs.mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto(baseURL + '/');
await p.waitForSelector('#loading-overlay', { state: 'hidden', timeout: 60000 });
await p.waitForTimeout(1500);
const dot = await p.evaluate(() => {
  const r = document.getElementById('start-dot').getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
});
await p.mouse.click(dot.x, dot.y);
// 等到接近音乐结束：轮询 ripple loader 的 opacity 变化作为退出信号
await p.waitForFunction(() => {
  const l = document.getElementById('intro-ripple') || document.querySelector('.ripple-loader');
  return l && (l.style.opacity === '0');
}, null, { timeout: 30000, polling: 50 }).catch(() => console.log('没等到退出信号'));
let i = 0;
const t0 = Date.now();
for (let k = 0; k < 40; k++) {
  await p.screenshot({ path: `${dir}/e${String(i).padStart(3, '0')}.png` });
  i++;
  await p.waitForTimeout(60);
  if (Date.now() - t0 > 2400) break;
}
console.log('退出帧', i);
await b.close(); server.close();
