// 浏览器冒烟测试：在真实 Chromium 中加载 dist/ 并验证核心流程
// 覆盖：资源加载、无 JS 报错、进入卧室、开灯、点击物品对话、音频 play() 不产生未捕获错误
import { test, expect } from '@playwright/test';
import { startDistServer } from './helpers/serve.mjs';

// 本地静态服务器（音频需要 http 才能被 Chromium 正常解码）
let server, baseURL;
test.beforeAll(async () => {
    ({ server, baseURL } = await startDistServer());
});
test.afterAll(() => server && server.close());

test('页面加载完成，加载遮罩消失，初始场景为卧室', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(baseURL + '/');
    await expect(page.locator('#loading-overlay')).toBeHidden({ timeout: 60_000 });
    await expect(page.locator('#scene-bedroom')).toHaveClass(/active/);
    expect(errors, '不应有未捕获的 JS 异常').toEqual([]);
});

test('所有配置的背景图都能成功解码', async ({ page }) => {
    await page.goto(baseURL + '/');
    await expect(page.locator('#loading-overlay')).toBeHidden({ timeout: 60_000 });
    const failed = await page.evaluate(async () => {
        const urls = Object.values(window.GAME_CONFIG.scenes)
            .map((s) => s.background && s.background.type === 'image' && s.background.value)
            .concat(Object.values(window.GAME_CONFIG.imageSources))
            .filter(Boolean);
        const results = await Promise.all(urls.map((u) => new Promise((res) => {
            const img = new Image();
            img.onload = () => res(null);
            img.onerror = () => res(u);
            img.src = u;
        })));
        return results.filter(Boolean);
    });
    expect(failed, '解码失败的图片').toEqual([]);
});

test('开灯后可以点击物品并看到对话', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(baseURL + '/');
    await expect(page.locator('#loading-overlay')).toBeHidden({ timeout: 60_000 });

    // 等待开场对白打字完成，然后关闭对话框
    const dialog = page.locator('#dialogue-box');
    await page.waitForTimeout(1500);
    // 连续点击推进对白，直到对话框隐藏
    for (let i = 0; i < 20; i++) {
        if (await dialog.evaluate((el) => el.classList.contains('hidden'))) break;
        await page.locator('#dialogue-box').click({ force: true });
        await page.waitForTimeout(300);
    }

    await page.locator('#light-switch').click({ force: true });
    await expect(dialog).toBeVisible();
    await expect(page.locator('#dialogue-text')).toContainText('灯');

    expect(errors, '播放音效不应产生未捕获异常').toEqual([]);
});

test('切换到书房等场景不会报错', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(baseURL + '/');
    await expect(page.locator('#loading-overlay')).toBeHidden({ timeout: 60_000 });
    for (const scene of ['hallway', 'study', 'livingroom', 'bedroom']) {
        await page.evaluate((s) => goToScene(s), scene);
        await expect(page.locator(`#scene-${scene}`)).toHaveClass(/active/);
    }
    expect(errors).toEqual([]);
});
