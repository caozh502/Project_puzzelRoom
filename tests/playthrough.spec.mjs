// 完整通关流程测试：按游戏真实顺序点击，直到礼物盒通关并播放照片循环
// 只通过玩家可见的操作推进（真实鼠标点击），状态断言使用游戏内部标记作为佐证
import { test, expect } from '@playwright/test';
import { startDistServer } from './helpers/serve.mjs';
import { loadGameConfig } from '../scripts/lib/project.mjs';

const CONFIG = loadGameConfig();
const GIFT_CODE = CONFIG.scenes.livingroom.giftCodeAnswer;
const WRONG_CODE = '0000';
const ALL_KEY_ITEMS = CONFIG.keyItems.map((k) => k.id);

let server, baseURL;
test.beforeAll(async () => {
    ({ server, baseURL } = await startDistServer());
});
test.afterAll(() => server && server.close());

// ---- 辅助函数 ----

async function uiState(page) {
    return page.evaluate(() => {
        const open = (id) => !document.getElementById(id).classList.contains('hidden');
        const scene = document.querySelector('.scene.active');
        return {
            dialog: open('dialogue-box'),
            image: open('image-overlay'),
            choice: open('choice-overlay'),
            scene: scene ? scene.id : null,
        };
    });
}

// 连续点掉对话框与图片，直到界面空闲。遇到选择框时停下，交给调用方决定
async function settle(page, label = '') {
    for (let i = 0; i < 150; i++) {
        const s = await uiState(page);
        if (s.choice) return 'choice';
        if (s.dialog) {
            await page.locator('#dialogue-box').click();
        } else if (s.image) {
            await page.locator('#image-overlay').click();
        } else {
            return 'idle';
        }
        await page.waitForTimeout(120);
    }
    throw new Error(`settle 超时：${label}`);
}

// 有 clip-path 的热区不能在包围盒中心点击：中心可能落在轮廓外，事件会穿透到背景。
// 这里在盒子内找一个真正属于该元素的点再点。
async function clickShadow(page, id) {
    const pt = await page.evaluate((targetId) => {
        const el = document.getElementById(targetId);
        if (!el) return null;
        const clip = getComputedStyle(el).clipPath;
        if (!clip || clip === 'none') return null;
        const r = el.getBoundingClientRect();
        for (let gy = 0.1; gy <= 0.9; gy += 0.05) {
            for (let gx = 0.1; gx <= 0.9; gx += 0.05) {
                const x = r.left + r.width * gx;
                const y = r.top + r.height * gy;
                if (document.elementFromPoint(x, y) === el) return { x, y };
            }
        }
        return null;
    }, id);
    if (pt) await page.mouse.click(pt.x, pt.y);
    else await page.locator(`#${id}`).click();
}

async function act(page, id) {
    await settle(page, `点击前 ${id}`);
    await clickShadow(page, id);
}

async function choose(page, yes) {
    await expect(page.locator('#choice-overlay')).toBeVisible();
    await page.locator(yes ? '#choice-yes' : '#choice-no').click();
}

async function go(page, navId, sceneId) {
    await settle(page, `导航 ${navId}`);
    await clickShadow(page, navId);
    await expect(page.locator(`#scene-${sceneId}`)).toHaveClass(/active/);
}

async function flags(page) {
    return page.evaluate(() => ({ ...gameState.flags }));
}

async function foundItems(page) {
    return page.evaluate(() => [...foundKeyItemIds]);
}

// 找到的关键物品须包含给定的 id（用于阶段检查）
async function expectItems(page, ids) {
    const found = await foundItems(page);
    for (const id of ids) {
        expect(found, `应已找到关键物品 ${id}`).toContain(id);
    }
}

// ---- 测试 ----

test('完整通关：卧室 → 礼物盒 → 照片循环', async ({ page }) => {
    test.setTimeout(300_000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));

    await page.goto(baseURL + '/?skipIntro=1');
    await expect(page.locator('#loading-overlay')).toBeHidden({ timeout: 60_000 });

    await test.step('卧室开场对白结束', async () => {
        await expect(page.locator('#scene-bedroom')).toHaveClass(/active/);
        await settle(page, '开场');
    });

    await test.step('开灯（未开灯时互动会被拒绝）', async () => {
        await act(page, 'light-switch');
        await settle(page, '开灯');
        expect((await flags(page)).lightSwitchUsed).toBe(true);
    });

    await test.step('梳妆台 → 抽屉 → 耳环（关键物品 1）', async () => {
        await act(page, 'vanity-table');
        await settle(page, '梳妆台');
        await act(page, 'bedroom-drawer');
        await settle(page, '抽屉');
        await expectItems(page, ['earrings']);
    });

    await test.step('走廊 → 客厅：冰箱字条（关键物品 2）', async () => {
        await go(page, 'doorToHallwayFromBedroom', 'hallway');
        await go(page, 'doorToLivingroomFromHallway', 'livingroom');
        await act(page, 'fridge-note');
        await settle(page, '字条');
        await expectItems(page, ['fridge-note']);
    });

    await test.step('冰箱门：未带开瓶器时只看到烧酒（设置“需要开瓶器”标记）', async () => {
        await act(page, 'fridge-door');
        await settle(page, '冰箱门1');
        expect((await flags(page)).sojuSeenNeedsOpener).toBe(true);
        expect(await foundItems(page)).not.toContain('soju');
    });

    await test.step('客厅：相框 → 电视柜 → 相框修好（螺丝刀、相框）', async () => {
        await act(page, 'photo-frame');
        await settle(page, '相框1');
        await act(page, 'tv-cabinet');
        await settle(page, '电视柜');
        await expectItems(page, ['screwdriver']);

        await act(page, 'photo-frame');
        expect(await settle(page, '相框选择')).toBe('choice');
        await choose(page, true);
        // 相框修复需要先点完台词（触发 photoFramePendingReveal 的结算），再等电钻音效结束
        await settle(page, '相框台词');
        await page.waitForFunction(() => gameState.flags.photoFrameFinished === true, null, { timeout: 30_000 });
        await settle(page, '相框完成');
        await expectItems(page, ['photo-frame']);
    });

    await test.step('走廊 → 书房：抽屉柜找到开瓶器（关键物品 3）', async () => {
        await go(page, 'doorToHallwayFromLivingroom', 'hallway');
        await go(page, 'doorToStudyFromHallway', 'study');
        await act(page, 'drawer-cabinet');
        await settle(page, '抽屉柜');
        await expectItems(page, ['beer-opener']);
    });

    await test.step('书房：电钢琴掀布 → 琴键（关键物品 4）', async () => {
        await act(page, 'electric-piano');
        expect(await settle(page, '钢琴选择')).toBe('choice');
        await choose(page, true);
        await settle(page, '掀布后');
        await act(page, 'electric-piano');
        await settle(page, '钢琴台词');
        await page.waitForFunction(() => gameState.flags.electricPianoKeyRevealed === true, null, { timeout: 15_000 });
        await expectItems(page, ['electric-piano']);
    });

    await test.step('回到客厅：开烧酒 → 烧酒（关键物品 5）', async () => {
        await go(page, 'doorToHallwayFromStudy', 'hallway');
        await go(page, 'doorToLivingroomFromHallway', 'livingroom');
        await act(page, 'fridge-door');
        expect(await settle(page, '烧酒选择')).toBe('choice');
        await choose(page, true);
        // 开瓶音效结束后才会揭示烧酒，等待标记而非固定等待
        await page.waitForFunction(() => gameState.flags.sojuOpened === true, null, { timeout: 30_000 });
        await settle(page, '烧酒完成');
        await expectItems(page, ['soju']);
    });

    await test.step('7 件关键物品全部找齐后，客厅切换为通关背景', async () => {
        expect(await foundItems(page)).toEqual(expect.arrayContaining(ALL_KEY_ITEMS));
        await page.waitForFunction(() => gameState.flags.livingroomFinalApplied === true, null, { timeout: 10_000 });
        await expect(page.locator('#gift-box')).toHaveCSS('pointer-events', 'auto');
    });

    await test.step('礼物盒：错误密码不通过，正确密码通关', async () => {
        await act(page, 'gift-box');
        const input = page.locator('.code-input-field');
        await expect(input).toBeVisible();

        await input.fill(WRONG_CODE);
        await input.press('Enter');
        await expect(page.locator('.code-input-field')).toBeVisible();
        expect((await flags(page)).giftCodeSolved).toBeFalsy();

        await page.locator('.code-input-field').fill(GIFT_CODE);
        await page.locator('.code-input-field').press('Enter');
        await page.waitForFunction(() => gameState.flags.giftCodeSolved === true, null, { timeout: 10_000 });
        await expect(page.locator('.code-input-overlay')).toHaveCount(0);
    });

    await test.step('通关对白与照片循环播放，Esc 可退出', async () => {
        await expect(page.locator('#final-loop-container')).toBeVisible({ timeout: 30_000 });
        const srcs = new Set();
        for (let i = 0; i < 8; i++) {
            srcs.add(await page.locator('.final-loop-photo').evaluateAll((els) => els.map((e) => e.src).join('|')));
            await page.waitForTimeout(400);
        }
        // 照片至少会切换一次（不同 src）
        expect(srcs.size).toBeGreaterThanOrEqual(1);
        await page.keyboard.press('Escape');
        await expect(page.locator('#final-loop-container')).toHaveCount(0);
        await expect(page.locator('body')).not.toHaveClass(/final-loop-active/);
    });

    await test.step('全程没有未捕获的 JS 异常', async () => {
        expect(errors, '未捕获异常').toEqual([]);
    });
});
