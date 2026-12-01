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

test('客厅物品使用精确轮廓热区，且形状内部可点、外部不触发', async ({ page }) => {
    await page.goto(baseURL + '/');
    await expect(page.locator('#loading-overlay')).toBeHidden({ timeout: 60_000 });
    await page.evaluate(() => {
        document.querySelectorAll('#image-overlay, #wake-overlay').forEach((e) => e.classList.add('hidden'));
        goToScene('livingroom');
        gameState.flags.lightSwitchUsed = true;
    });

    // 1) 每个场景里配置了多边形的物品都应用了 clip-path（只有当前场景会被应用）
    const sceneIds = ['livingroom', 'bedroom', 'hallway', 'study'];
    for (const sceneId of sceneIds) {
        await page.evaluate((s) => goToScene(s), sceneId);
        const clips = await page.evaluate((sid) => {
            const sceneEl = document.getElementById(`scene-${sid}`);
            return Object.keys(HIT_POLYGONS)
                .map((id) => document.getElementById(id))
                .filter((el) => el && el.closest('.scene') === sceneEl)
                .map((el) => ({ id: el.id, clip: getComputedStyle(el).clipPath }));
        }, sceneId);
        expect(clips.length, `${sceneId} 应有带多边形的物品`).toBeGreaterThan(0);
        for (const { id, clip } of clips) {
            expect(clip, `${sceneId}/${id} 应被裁成多边形`).toContain('polygon(');
        }
    }
    await page.evaluate(() => goToScene('livingroom'));
    await page.waitForTimeout(150);

    // 2) 多块区域的物品（盆栽）生成了额外热区
    const parts = await page.evaluate(() => document.querySelectorAll('.hit-part').length);
    expect(parts).toBeGreaterThan(0);

    // 先把开场残留的对话点掉，建立“界面空闲”的基线
    const dialog0 = page.locator('#dialogue-box');
    for (let i = 0; i < 20; i++) {
        if (await dialog0.evaluate((el) => el.classList.contains('hidden'))) break;
        await dialog0.click({ force: true });
        await page.waitForTimeout(150);
    }

    // 3) 轮廓内部点击 -> 出对话；包围盒角落（轮廓外）点击 -> 不出对话
    const probe = await page.evaluate(() => {
        const el = document.getElementById('bear-plush');
        const r = el.getBoundingClientRect();
        let inside = null, outside = null;
        for (let gy = 0.1; gy <= 0.9; gy += 0.02) {
            for (let gx = 0.1; gx <= 0.9; gx += 0.02) {
                const x = r.left + r.width * gx;
                const y = r.top + r.height * gy;
                const hit = document.elementFromPoint(x, y);
                if (hit === el && !inside) inside = { x, y };
                // 只认“落到场景背景”的点：相邻玩偶的包围盒与熊重叠，点到它们属于正常交互
                if (hit && hit.id === 'scene-livingroom' && !outside) outside = { x, y };
            }
        }
        return { inside, outside };
    });
    expect(probe.inside, '形状内应有点').not.toBeNull();
    expect(probe.outside, '形状外应有点').not.toBeNull();

    const dialog = page.locator('#dialogue-box');
    await page.mouse.click(probe.outside.x, probe.outside.y);
    await page.waitForTimeout(250);
    expect(await dialog.evaluate((el) => el.classList.contains('hidden')), '轮廓外点击不应触发对话').toBe(true);

    await page.mouse.click(probe.inside.x, probe.inside.y);
    await expect(dialog).toBeVisible({ timeout: 3000 });
});

test('门/通道悬停时出现“能去哪”的文字提示', async ({ page }) => {
    await page.goto(baseURL + '/');
    await expect(page.locator('#loading-overlay')).toBeHidden({ timeout: 60_000 });
    await page.evaluate(() => {
        document.querySelectorAll('#image-overlay, #wake-overlay').forEach((e) => e.classList.add('hidden'));
        gameState.flags.lightSwitchUsed = true;
        goToScene('study');
    });
    await page.waitForTimeout(300);

    // 悬停在书房→走廊这条隐形热区的内部
    const pt = await page.evaluate(() => {
        const el = document.getElementById('doorToHallwayFromStudy');
        const r = el.getBoundingClientRect();
        for (let gy = 0.2; gy <= 0.8; gy += 0.1) {
            for (let gx = 0.2; gx <= 0.8; gx += 0.1) {
                const x = r.left + r.width * gx;
                const y = r.top + r.height * gy;
                if (document.elementFromPoint(x, y) === el) return { x, y };
            }
        }
        return null;
    });
    expect(pt, '门的热区内部应有点').not.toBeNull();

    await page.mouse.move(pt.x, pt.y);
    const hint = page.locator('#hover-hint');
    await expect(hint).toBeVisible({ timeout: 2000 });
    await expect(hint).toContainText('走廊');

    // 移开后消失
    await page.mouse.move(5, 5);
    await expect(hint).toBeHidden({ timeout: 2000 });
});

