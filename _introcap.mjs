import { chromium } from '@playwright/test';
import { startDistServer } from './tests/helpers/serve.mjs';
import fs from 'fs';
const { server, baseURL } = await startDistServer();
const dir = 'I:/hermes_generated/gen/intro';
fs.mkdirSync(dir, { recursive: true });
const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--mute-audio'] });
const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
await p.goto(baseURL + '/');
await p.waitForSelector('#loading-overlay', { state: 'hidden', timeout: 60000 });
await p.waitForTimeout(1800);
const dot = await p.evaluate(() => {
  const r = document.getElementById('start-dot').getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
});
fs.writeFileSync(dir + '/dot.json', JSON.stringify(dot));
let i = 0;
const t0 = Date.now();
await p.mouse.click(dot.x, dot.y);
for (let k = 0; k < 96; k++) {
  await p.screenshot({ path: `${dir}/f${String(i).padStart(3, '0')}.png` });
  i++;
  await p.waitForTimeout(250);
  // 如果已经进了礼物阶段（出现 gift 图），继续拍到礼物台词
  if (Date.now() - t0 > 26000) break;
}
console.log('帧数', i, '用时', Math.round((Date.now() - t0) / 1000) + 's');
await b.close(); server.close();
