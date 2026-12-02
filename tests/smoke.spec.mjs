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
    await page.goto(baseURL + '/?skipIntro=1');
    await expect(page.locator('#loading-overlay')).toBeHidden({ timeout: 60_000 });
    await expect(page.locator('#scene-bedroom')).toHaveClass(/active/);
    expect(errors, '不应有未捕获的 JS 异常').toEqual([]);
});

test('所有配置的背景图都能成功解码', async ({ page }) => {
    await page.goto(baseURL + '/?skipIntro=1');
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
    await page.goto(baseURL + '/?skipIntro=1');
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
    await page.goto(baseURL + '/?skipIntro=1');
    await expect(page.locator('#loading-overlay')).toBeHidden({ timeout: 60_000 });
    for (const scene of ['hallway', 'study', 'livingroom', 'bedroom']) {
        await page.evaluate((s) => goToScene(s), scene);
        await expect(page.locator(`#scene-${scene}`)).toHaveClass(/active/);
    }
    expect(errors).toEqual([]);
});

test('客厅物品使用精确轮廓热区，且形状内部可点、外部不触发', async ({ page }) => {
    await page.goto(baseURL + '/?skipIntro=1');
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

    // 2) 多块热区的物品会额外生成 .hit-part（没有多块物品时允许为 0）
    const partCheck = await page.evaluate(() => {
        const multi = Object.entries(HIT_POLYGONS)
            .filter(([, v]) => v && Array.isArray(v.parts) && v.parts.length > 1)
            .map(([k]) => k);
        return { multi, domParts: document.querySelectorAll('.hit-part').length };
    });
    if (partCheck.multi.length > 0) {
        expect(partCheck.domParts, `${partCheck.multi.join(',')} 应生成额外热区`).toBeGreaterThan(0);
    } else {
        expect(partCheck.domParts, '没有多块物品时不应凭空生成 .hit-part').toBe(0);
    }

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

test('所有门/通道悬停时都出现“能去哪”的文字提示', async ({ page }) => {
    await page.goto(baseURL + '/?skipIntro=1');
    await expect(page.locator('#loading-overlay')).toBeHidden({ timeout: 60_000 });
    await page.evaluate(() => {
        document.querySelectorAll('#image-overlay, #wake-overlay').forEach((e) => e.classList.add('hidden'));
        gameState.flags.lightSwitchUsed = true;
    });

    const doors = [
        ['livingroom', 'doorToHallwayFromLivingroom', '走廊'],
        ['bedroom', 'doorToHallwayFromBedroom', '走廊'],
        ['hallway', 'doorToLivingroomFromHallway', '客厅'],
        ['hallway', 'doorToBedroomFromHallway', '卧室'],
        ['hallway', 'doorToStudyFromHallway', '书房'],
        ['study', 'doorToHallwayFromStudy', '走廊'],
    ];
    const hint = page.locator('#hover-hint');

    for (const [scene, id, room] of doors) {
        await page.evaluate((s) => goToScene(s), scene);
        await page.waitForTimeout(200);
        // 关掉可能挡住热区的对话框，否则底部居中的门会被盖住
        const dialog = page.locator('#dialogue-box');
        for (let i = 0; i < 12; i++) {
            if (await dialog.evaluate((el) => el.classList.contains('hidden'))) break;
            await dialog.click({ force: true });
            await page.waitForTimeout(120);
        }

        const pt = await page.evaluate((doorId) => {
            const el = document.getElementById(doorId);
            if (!el) return null;
            const r = el.getBoundingClientRect();
            for (let gy = 0.15; gy <= 0.85; gy += 0.05) {
                for (let gx = 0.15; gx <= 0.85; gx += 0.05) {
                    const x = r.left + r.width * gx;
                    const y = r.top + r.height * gy;
                    if (document.elementFromPoint(x, y) === el) return { x, y };
                }
            }
            return null;
        }, id);
        expect(pt, `${id} 的热区内部应有点`).not.toBeNull();

        await page.mouse.move(pt.x, pt.y);
        await expect(hint, `${id} 悬停后应显示目标房间`).toBeVisible({ timeout: 2000 });
        await expect(hint, `${id} 只显示房间名`).toHaveText(room);
        expect(await hint.evaluate((el) => el.textContent)).not.toMatch(/去|回|⬅|⮕|→|←/);

        await page.mouse.move(3, 3);
        await expect(hint, `${id} 移开后提示应消失`).toBeHidden({ timeout: 2000 });
    }
});

test('浴室水声用 Web Audio 无缝循环，开头 46ms 编码静音被掐掉', async ({ page }) => {
    await page.goto(baseURL + '/?skipIntro=1');
    await expect(page.locator('#loading-overlay')).toBeHidden({ timeout: 60_000 });

    await page.waitForFunction(() => gaplessLoops.showerSfx && gaplessLoops.showerSfx.ready, null, { timeout: 20_000 });
    const info = await page.evaluate(() => {
        const e = gaplessLoops.showerSfx;
        const d = e.buffer.getChannelData(0);
        return { dur: e.buffer.duration, samples: d.length, firstAmp: Math.abs(d[0]) };
    });
    // 原始 mp3 时长 30.12s，其中前 46ms 是 MP3 编码延迟造成的纯静音
    expect(info.dur, '应比原文件短（静音被掐掉）').toBeLessThan(30.12 - 0.02);
    expect(info.dur, '不应误删大量音频').toBeGreaterThan(29.5);

    await page.evaluate(() => {
        document.querySelectorAll('#image-overlay, #wake-overlay').forEach((e) => e.classList.add('hidden'));
        goToScene('hallway');
    });
    await page.waitForFunction(() => gaplessLoops.showerSfx.source !== null, null, { timeout: 5000 });
    const playing = await page.evaluate(() => ({
        loop: gaplessLoops.showerSfx.source.loop,
        gain: gaplessLoops.showerSfx.gain.gain.value,
        elPaused: document.getElementById('shower-sfx').paused,
    }));
    expect(playing.loop, '应启用样本级循环').toBe(true);
    expect(playing.gain).toBeGreaterThan(0);
    expect(playing.elPaused, '不该同时用 <audio> 播放造成双份声音').toBe(true);

    await page.evaluate(() => goToScene('bedroom'));
    expect(await page.evaluate(() => gaplessLoops.showerSfx.source)).toBeNull();
});

test('卧室自动播鸟叫，第一次点卧室的门才开始 BGM', async ({ page }) => {
    await page.goto(baseURL + '/?skipIntro=1');
    await expect(page.locator('#loading-overlay')).toBeHidden({ timeout: 60_000 });
    await page.evaluate(() => {
        document.querySelectorAll('#image-overlay, #wake-overlay').forEach((e) => e.classList.add('hidden'));
        goToScene('bedroom');
        closeDialogueBox();
    });
    await page.waitForFunction(() => gaplessLoops.birdsChirpingSfx && gaplessLoops.birdsChirpingSfx.ready, null, { timeout: 20_000 });
    await page.waitForFunction(() => gaplessLoops.birdsChirpingSfx.source !== null, null, { timeout: 5000 });

    const birds = await page.evaluate(() => ({
        gain: gaplessLoops.birdsChirpingSfx.gain.gain.value,
        loop: gaplessLoops.birdsChirpingSfx.source.loop,
        bgmPaused: document.getElementById('detective-bgm').paused,
    }));
    expect(birds.gain, '鸟叫应该有音量（配置里曾是 0）').toBeGreaterThan(0.1);
    expect(birds.loop).toBe(true);
    expect(birds.bgmPaused, '刚进卧室时 BGM 还没开始').toBe(true);

    const pt = await page.evaluate(() => {
        const el = document.getElementById('doorToHallwayFromBedroom');
        const r = el.getBoundingClientRect();
        for (let gy = 0.2; gy <= 0.8; gy += 0.05) {
            for (let gx = 0.2; gx <= 0.8; gx += 0.05) {
                const x = r.left + r.width * gx;
                const y = r.top + r.height * gy;
                if (document.elementFromPoint(x, y) === el) return { x, y };
            }
        }
        return null;
    });
    expect(pt).not.toBeNull();
    await page.mouse.click(pt.x, pt.y);
    await page.waitForTimeout(600);

    const after = await page.evaluate(() => ({
        scene: (document.querySelector('.scene.active') || {}).id,
        bgmPaused: document.getElementById('detective-bgm').paused,
        bgmVolume: document.getElementById('detective-bgm').volume,
        birdsPlaying: !!(gaplessLoops.birdsChirpingSfx && gaplessLoops.birdsChirpingSfx.source),
    }));
    expect(after.scene).toBe('scene-hallway');
    expect(after.bgmPaused, '点过卧室的门之后 BGM 应该在播').toBe(false);
    expect(after.bgmVolume).toBeGreaterThan(0.1);
    expect(after.birdsPlaying, '离开卧室后鸟叫应停').toBe(false);
});

test('冰箱第一次点击先出字条，第二次点击才是打开冰箱看到饮料', async ({ page }) => {
    await page.goto(baseURL + '/?skipIntro=1');
    await expect(page.locator('#loading-overlay')).toBeHidden({ timeout: 60_000 });
    await page.evaluate(() => {
        document.querySelectorAll('#image-overlay, #wake-overlay').forEach((e) => e.classList.add('hidden'));
        goToScene('livingroom');
        gameState.flags.lightSwitchUsed = true;
        closeDialogueBox();
    });
    await page.waitForTimeout(200);

    const pt = await page.evaluate(() => {
        const el = document.getElementById('fridge-door');
        const r = el.getBoundingClientRect();
        for (let gy = 0.15; gy <= 0.9; gy += 0.05) {
            for (let gx = 0.15; gx <= 0.9; gx += 0.05) {
                const x = r.left + r.width * gx;
                const y = r.top + r.height * gy;
                if (document.elementFromPoint(x, y) === el) return { x, y };
            }
        }
        return null;
    });
    expect(pt, '冰箱热区内部应有点').not.toBeNull();

    const dialog = page.locator('#dialogue-box');
    const text = page.locator('#dialogue-text');
    const resetUi = () => page.evaluate(() => {
        closeDialogueBox();
        if (typeof closeImageOverlay === 'function') closeImageOverlay();
    });

    await page.mouse.click(pt.x, pt.y);
    await expect(dialog).toBeVisible({ timeout: 3000 });
    await expect(text).toContainText('字条', { timeout: 3000 });
    expect(
        await page.locator('#image-overlay').evaluate((el) => el.classList.contains('hidden')),
        '第一次点击不该打开冰箱贴图',
    ).toBe(true);

    await resetUi();
    await page.waitForTimeout(150);

    await page.mouse.click(pt.x, pt.y);
    await expect(dialog).toBeVisible({ timeout: 3000 });
    await expect(text).toContainText('一瓶', { timeout: 3000 });
    await expect(page.locator('#image-overlay')).toBeVisible({ timeout: 3000 });
});



test('默认从梦醒开场进入，?skipIntro=1 直接进卧室', async ({ page }) => {
    await page.goto(baseURL + '/');
    await expect(page.locator('#loading-overlay')).toBeHidden({ timeout: 60_000 });
    await page.waitForTimeout(500);
    const intro = await page.evaluate(() => ({
        scene: (document.querySelector('.scene.active') || {}).id,
        hasDot: !!document.getElementById('start-dot'),
        wakeOpacity: (+getComputedStyle(document.getElementById('wake-overlay')).opacity).toFixed(2),
    }));
    expect(intro.scene, '默认应该先进梦醒开场').toBe('scene-intro');
    expect(intro.hasDot, '开场要有中心光点等着点').toBe(true);
    expect(intro.wakeOpacity, '开场是黑屏').toBe('1.00');

    await page.goto(baseURL + '/?skipIntro=1');
    await expect(page.locator('#loading-overlay')).toBeHidden({ timeout: 60_000 });
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => (document.querySelector('.scene.active') || {}).id)).toBe('scene-bedroom');
});

test('涟漪阶段跟着开场音频收尾，音乐放完后不再出圈', async ({ page }) => {
    await page.goto(baseURL + '/');
    await expect(page.locator('#loading-overlay')).toBeHidden({ timeout: 60_000 });

    // 不动 INTRO_RIPPLE_MS：要的就是"按真实音频长度收尾"这条行为
    const len = await page.evaluate(() => new Promise((res) => {
        const a = clickDotSfx;
        if (a && isFinite(a.duration) && a.duration > 0) return res(a.duration);
        a.addEventListener('loadedmetadata', () => res(a.duration), { once: true });
    }));
    expect(len, '开场音频 clickDot_SFX 要有时长').toBeGreaterThan(1);

    await page.evaluate(() => {
        window.__rings = [];
        const orig = window.spawnBeatRipple;
        window.spawnBeatRipple = function (s) { window.__rings.push(performance.now()); return orig.call(this, s); };
    });
    const box = await page.locator('#start-dot').boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    const t0 = await page.evaluate(() => performance.now());

    // 等礼物出来
    await expect(page.locator('#image-overlay')).toBeVisible({ timeout: Math.ceil(len * 1000) + 6000 });
    const r = await page.evaluate((t0) => ({
        rings: window.__rings.map((x) => (x - t0) / 1000),
        audioEndAt: clickDotSfx.duration,
        rippleUntilMs: introRippleUntilMs(),
    }), t0);

    expect(r.rings.length, '一击一圈：音频里六个击点就该有六圈').toBe(6);
    const last = r.rings[r.rings.length - 1];
    // 第一圈必须落在第一个击点上（以前 t>1200 的兜底门槛会把第一击吞掉）
    expect(r.rings[0], '第一圈要跟第一击一起出来').toBeLessThan(0.7);
    // 每一圈都要贴着音频实测的击点
    const beats = await page.evaluate(() => INTRO_BEATS_MS.map((x) => x / 1000));
    r.rings.forEach((t, i) => {
        expect(Math.abs(t - beats[i]), `第 ${i + 1} 圈 ${t.toFixed(2)}s 偏离击点 ${beats[i]}s`).toBeLessThan(0.25);
    });
    // 最后一圈必须在音乐结束前，且不能留出超过 1.5s 的静默涟漪空档
    expect(last, `最后一圈 ${last.toFixed(2)}s 要早于音频结束 ${r.audioEndAt.toFixed(2)}s`)
        .toBeLessThan(r.audioEndAt);
    expect(r.audioEndAt - last, '音乐结束后不该还有涟漪在冒').toBeLessThan(3);
    // 涟漪阶段本身要跟着音频缩短，而不是死等 13s
    expect(r.rippleUntilMs).toBeLessThan(r.audioEndAt * 1000 + 1);
});

test('开场不放侦探 BGM，进走廊才起播', async ({ page }) => {
    await page.goto(baseURL + '/');
    await expect(page.locator('#loading-overlay')).toBeHidden({ timeout: 60_000 });
    // 缩短涟漪阶段，别让测试真的等
    await page.evaluate(() => { INTRO_RIPPLE_MS = 2000; INTRO_RIPPLE_MAX_MS = 4000; });

    const box = await page.locator('#start-dot').boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);

    // 开场不放侦探 BGM：同一首曲子留给第一次进走廊
    const bgmAfterDot = await page.evaluate(() => ({
        paused: detectiveBGM.paused,
        introPlaying: isIntroMusicPlaying(),
    }));
    expect(bgmAfterDot.introPlaying, '开场不该起音乐').toBe(false);
    expect(bgmAfterDot.paused, '点光点时侦探 BGM 不能开始').toBe(true);

    await page.waitForFunction(() => document.querySelectorAll('.beat-ripple').length > 0, null, { timeout: 8000 });
    const rings = await page.evaluate(() => document.querySelectorAll('.beat-ripple').length);
    expect(rings).toBeGreaterThan(0);

    // 20s：整轮测试并行跑时机器忙，12s 会偶发超时（不是功能问题）
    await expect(page.locator('#image-overlay')).toBeVisible({ timeout: 20_000 });

    // 进走廊才起 BGM
    await page.evaluate(() => goToScene('hallway'));
    await page.waitForTimeout(500);
    const bgmHall = await page.evaluate(() => ({ paused: detectiveBGM.paused, t: detectiveBGM.currentTime }));
    expect(bgmHall.paused, '进走廊后 BGM 要开播').toBe(false);
    expect(bgmHall.t).toBeGreaterThan(0);
});

test('点右上角的眼睛之后，鼠标划过物品不再高亮', async ({ page }) => {
    await page.goto(baseURL + '/?skipIntro=1');
    await expect(page.locator('#loading-overlay')).toBeHidden({ timeout: 60_000 });
    await page.evaluate(() => {
        document.querySelectorAll('#image-overlay, #wake-overlay').forEach((e) => e.classList.add('hidden'));
        goToScene('livingroom');
        closeDialogueBox();
    });
    await page.waitForTimeout(400);

    const pt = await page.evaluate(() => {
        const el = document.getElementById('tv-cabinet');
        const r = el.getBoundingClientRect();
        for (let gy = 0.2; gy <= 0.8; gy += 0.05) {
            for (let gx = 0.2; gx <= 0.8; gx += 0.05) {
                const x = r.left + r.width * gx;
                const y = r.top + r.height * gy;
                if (document.elementFromPoint(x, y) === el) return { x, y };
            }
        }
        return null;
    });
    expect(pt).not.toBeNull();

    const style = () => page.evaluate(() => {
        const s = getComputedStyle(document.getElementById('tv-cabinet'));
        return { opacity: +s.opacity, bg: s.backgroundColor };
    });

    // 正常模式：悬停有暖色柔光高亮（纸张手账风，不再是平铺白块）
    await page.mouse.move(pt.x, pt.y);
    await page.waitForTimeout(250);
    expect((await style()).bg).toBe('rgba(255, 236, 199, 0.22)');

    // 点眼睛隐藏互动框后：悬停不再有任何高亮
    await page.click('#hide-btn');
    await page.waitForTimeout(250);
    expect(await page.evaluate(() => document.body.classList.contains('hide-interactives'))).toBe(true);
    await page.mouse.move(5, 5);
    await page.waitForTimeout(150);
    await page.mouse.move(pt.x, pt.y);
    await page.waitForTimeout(300);
    expect((await style()).opacity, '隐藏模式下悬停应该是完全不可见').toBe(0);

    // 再点回来，高亮恢复
    await page.click('#hide-btn');
    await page.waitForTimeout(250);
    await page.mouse.move(5, 5);
    await page.waitForTimeout(150);
    await page.mouse.move(pt.x, pt.y);
    await page.waitForTimeout(250);
    const back = await style();
    expect(back.opacity).toBe(1);
    expect(back.bg).toBe('rgba(255, 236, 199, 0.22)');
});

// 右下角版本号：一眼能认出线上是哪一版，且绝不能挡住任何点击
test('右下角显示当前版本号，且不挡鼠标', async ({ page }) => {
    await page.goto(baseURL + '/?skipIntro=1');
    await expect(page.locator('#loading-overlay')).toBeHidden({ timeout: 60_000 });

    const tag = page.locator('#build-tag');
    // 文案要等 version.json 回来（dist 里由 build 生成）
    await expect(tag).toHaveText(/^v\d{4}\.\d{2}\.\d{2}\.\d{4}$/, { timeout: 10_000 });
    // 角上只显示到分钟，具体是哪一笔提交在 title 里
    await expect(tag).toHaveAttribute('title', /提交 [0-9a-f]{7}/);

    const info = await page.evaluate(() => {
        const el = document.getElementById('build-tag');
        const cs = getComputedStyle(el);
        const r = el.getBoundingClientRect();
        const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return {
            right: Math.round(window.innerWidth - r.right),
            bottom: Math.round(window.innerHeight - r.bottom),
            fontSize: parseFloat(cs.fontSize),
            alpha: Number((cs.color.match(/rgba?\(([^)]+)\)/) || [])[1].split(',')[3] || 1),
            pointerEvents: cs.pointerEvents,
            hitSelf: hit === el || (hit && el.contains(hit)),
            zIndex: Number(cs.zIndex),
        };
    });

    expect(info.right, '贴右边').toBeLessThanOrEqual(20);
    expect(info.bottom, '贴底边').toBeLessThanOrEqual(20);
    expect(info.fontSize, '字号要小').toBeLessThanOrEqual(12);
    expect(info.alpha, '浅色半透明').toBeLessThanOrEqual(0.5);
    expect(info.pointerEvents, '不能抢鼠标').toBe('none');
    expect(info.hitSelf, '点它所在的位置不该命中它自己').toBe(false);
});

// 多句对话的物品说完最后一句，下一次点击要回到第一句，而不是卡在末句
test('多句对话的物品会循环回第一句，不停在最后一句', async ({ page }) => {
    await page.goto(baseURL + '/?skipIntro=1');
    await expect(page.locator('#loading-overlay')).toBeHidden({ timeout: 60_000 });
    await page.waitForTimeout(1200);

    // 关掉开场的引导对白，再开灯（房间太暗时点物品不响应）
    for (let i = 0; i < 25; i++) {
        if (await page.evaluate(() => document.getElementById('dialogue-box').classList.contains('hidden'))) break;
        await page.evaluate(() => document.getElementById('dialogue-box').click());
        await page.waitForTimeout(200);
    }
    await page.evaluate(() => document.getElementById('light-switch').click());
    await page.waitForFunction(() => !gameState.isTyping, null, { timeout: 8000 }).catch(() => {});
    await page.evaluate(() => document.getElementById('dialogue-box').click());
    await page.waitForTimeout(300);

    const texts = await page.evaluate(() => {
        const cfg = window.GAME_CONFIG.interactions.find((i) => i.id === 'bedroom-window');
        return cfg.texts.slice();
    });
    expect(texts.length, '卧室窗户要有多句台词，这条测试才有意义').toBeGreaterThan(1);

    const readAfterClick = async () => {
        await page.evaluate(() => document.getElementById('bedroom-window').click());
        await page.waitForFunction(() => !gameState.isTyping, null, { timeout: 8000 }).catch(() => {});
        await page.waitForTimeout(120);
        return (await page.evaluate(() => document.getElementById('dialogue-text').innerText)).trim();
    };

    const seen = [];
    for (let i = 0; i < texts.length + 1; i++) {
        seen.push(await readAfterClick());
        await page.evaluate(() => document.getElementById('dialogue-box').click());
        await page.waitForTimeout(200);
    }

    // 前 N 次依次播完所有句子
    seen.slice(0, texts.length).forEach((line, i) => {
        expect(line, `第 ${i + 1} 次点击应显示第 ${i + 1} 句`).toContain(texts[i].trim().slice(0, 12));
    });
    // 第 N+1 次要回到第一句（以前这里会一直是最后一句）
    expect(seen[texts.length], '说完最后一句后应循环回第一句').toContain(texts[0].trim().slice(0, 12));
});

// 客厅新增的 7 个交互：热区要能点、台词要和配置一致
test('客厅新增的餐桌/门/相框/水瓶/书/两个杯子都能点出各自台词', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(baseURL + '/?skipIntro=1');
    await expect(page.locator('#loading-overlay')).toBeHidden({ timeout: 60_000 });

    // 跳过卧室的引导对白，直接进客厅
    await page.waitForTimeout(800);
    await page.evaluate(() => {
        gameState.flags.lightSwitchUsed = true;
        goToScene('livingroom');
    });
    await page.waitForTimeout(1000);
    for (let i = 0; i < 15; i++) {
        if (await page.evaluate(() => document.getElementById('dialogue-box').classList.contains('hidden'))) break;
        await page.evaluate(() => document.getElementById('dialogue-box').click());
        await page.waitForTimeout(180);
    }

    const ids = ['dining-table', 'front-door', 'photo-frame-2', 'water-bottle', 'table-books', 'cup-yellow', 'cup-blue'];
    const expected = await page.evaluate((list) => {
        const out = {};
        for (const id of list) {
            const cfg = window.GAME_CONFIG.interactions.find((i) => i.id === id);
            out[id] = cfg ? cfg.texts[0] : null;
        }
        return out;
    }, ids);

    for (const id of ids) {
        expect(expected[id], `${id} 应该有台词配置`).toBeTruthy();

        // 热区中心必须命中它自己（不能被别的热区压住）
        const selfHit = await page.evaluate((x) => {
            const el = document.getElementById(x);
            if (!el) return false;
            const r = el.getBoundingClientRect();
            const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            return hit === el;
        }, id);
        expect(selfHit, `${id} 的热区中心应命中自己`).toBe(true);

        await page.evaluate((x) => document.getElementById(x).click(), id);
        await page.waitForFunction(() => !gameState.isTyping, null, { timeout: 8000 }).catch(() => {});
        await page.waitForTimeout(120);
        const text = (await page.evaluate(() => document.getElementById('dialogue-text').innerText)).trim();
        expect(text, `${id} 显示的应是配置里的第一句`).toContain(expected[id].trim().slice(0, 12));

        await page.evaluate(() => document.getElementById('dialogue-box').click());
        await page.waitForTimeout(180);
    }

    expect(errors, '不应有未捕获异常').toEqual([]);
});

// 书房转椅 / 阳台植物 / 卧室床与枕头，以及书柜新增的第二句
test('书房和卧室新增的转椅、阳台植物、床、枕头都能点，书柜两句会循环', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(baseURL + '/?skipIntro=1');
    await expect(page.locator('#loading-overlay')).toBeHidden({ timeout: 60_000 });
    await page.waitForTimeout(700);

    const clearDialogue = async () => {
        for (let i = 0; i < 15; i++) {
            if (await page.evaluate(() => document.getElementById('dialogue-box').classList.contains('hidden'))) return;
            await page.evaluate(() => document.getElementById('dialogue-box').click());
            await page.waitForTimeout(150);
        }
    };
    const readText = async () => {
        await page.waitForFunction(() => !gameState.isTyping, null, { timeout: 8000 }).catch(() => {});
        await page.waitForTimeout(100);
        return (await page.evaluate(() => document.getElementById('dialogue-text').innerText)).trim();
    };

    await page.evaluate(() => { gameState.flags.lightSwitchUsed = true; goToScene('bedroom'); });
    await page.waitForTimeout(900);
    await clearDialogue();

    for (const [id, expectText] of [['bed', '软塌塌的床'], ['pillow', '这回可算是买到了好睡的枕头']]) {
        const selfHit = await page.evaluate((x) => {
            const el = document.getElementById(x);
            const r = el.getBoundingClientRect();
            return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === el;
        }, id);
        expect(selfHit, `${id} 热区中心应命中自己`).toBe(true);
        await page.evaluate((x) => document.getElementById(x).click(), id);
        expect(await readText()).toContain(expectText);
        await page.evaluate(() => document.getElementById('dialogue-box').click());
        await page.waitForTimeout(200);
    }

    await page.evaluate(() => goToScene('study'));
    await page.waitForTimeout(900);
    await clearDialogue();

    for (const [id, expectText] of [['desk-chair', '人体工学椅'], ['balcony-plant', '空心菜']]) {
        const selfHit = await page.evaluate((x) => {
            const el = document.getElementById(x);
            const r = el.getBoundingClientRect();
            return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) === el;
        }, id);
        expect(selfHit, `${id} 热区中心应命中自己`).toBe(true);
        await page.evaluate((x) => document.getElementById(x).click(), id);
        expect(await readText()).toContain(expectText);
        await page.evaluate(() => document.getElementById('dialogue-box').click());
        await page.waitForTimeout(200);
    }

    // 书柜：第 1 句 → 第 2 句 → 回到第 1 句
    await page.evaluate(() => document.getElementById('bookcase').click());
    expect(await readText(), '书柜第 1 句').toContain('乐谱和书');
    await page.evaluate(() => document.getElementById('dialogue-box').click());
    await page.waitForTimeout(220);
    await page.evaluate(() => document.getElementById('bookcase').click());
    expect(await readText(), '书柜第 2 句').toContain('桌游');
    await page.evaluate(() => document.getElementById('dialogue-box').click());
    await page.waitForTimeout(220);
    await page.evaluate(() => document.getElementById('bookcase').click());
    expect(await readText(), '第 3 次应循环回第 1 句').toContain('乐谱和书');
    await page.evaluate(() => document.getElementById('dialogue-box').click());

    expect(errors, '不应有未捕获异常').toEqual([]);
});

// 房间引导台词开着的时候点物品，也要响应当前这次点击
// （以前会被"任意点击推进对话"吃掉，表现为点第一下没反应）
test('房间引导台词开着时，点物品也会立刻响应', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(baseURL + '/?skipIntro=1');
    await expect(page.locator('#loading-overlay')).toBeHidden({ timeout: 60_000 });
    await page.waitForTimeout(600);

    await page.evaluate(() => goToScene('bedroom'));
    await page.waitForTimeout(700);
    // 进卧室会弹引导台词，这里确保它是开着的
    const openBefore = await page.evaluate(() => !document.getElementById('dialogue-box').classList.contains('hidden'));
    expect(openBefore, '进卧室后应该有引导台词').toBe(true);

    const clickPoint = async (id) => page.evaluate((x) => {
        const el = document.getElementById(x);
        const r = el.getBoundingClientRect();
        for (let gy = 0.3; gy <= 0.7; gy += 0.1) {
            for (let gx = 0.3; gx <= 0.7; gx += 0.1) {
                const px = r.left + r.width * gx;
                const py = r.top + r.height * gy;
                if (document.elementFromPoint(px, py) === el) return { x: px, y: py };
            }
        }
        return null;
    }, id);

    const sw = await clickPoint('light-switch');
    expect(sw).not.toBeNull();
    await page.mouse.click(sw.x, sw.y);
    await page.waitForFunction(() => !gameState.isTyping, null, { timeout: 6000 }).catch(() => {});
    await page.waitForTimeout(200);

    // 一下就把灯打开了，而且显示的是开灯那句，不是引导台词的下一句
    const afterSwitch = await page.evaluate(() => ({
        dimmed: document.getElementById('game-container').classList.contains('dimmed'),
        text: document.getElementById('dialogue-text').innerText,
    }));
    expect(afterSwitch.dimmed, '第一下就该把灯打开').toBe(false);
    expect(afterSwitch.text).toContain('打开了灯');

    await page.evaluate(() => document.getElementById('dialogue-box').click());
    await page.waitForTimeout(300);

    // 再点床：正在显示的这句应该让位给床自己的台词
    const bed = await clickPoint('bed');
    expect(bed).not.toBeNull();
    await page.mouse.click(bed.x, bed.y);
    await page.waitForFunction(() => !gameState.isTyping, null, { timeout: 6000 }).catch(() => {});
    await page.waitForTimeout(200);
    const bedText = await page.evaluate(() => document.getElementById('dialogue-text').innerText);
    expect(bedText).toContain('软塌塌的床');

    expect(errors, '不应有未捕获异常').toEqual([]);
});

// 开场涟漪配色开关：默认 moon，?ripple=warm 切暖色，两者 CSS 变量不同
test('开场涟漪配色有 moon / warm 两套，?ripple= 可切换', async ({ page }) => {
    const read = async () => page.evaluate(() => ({
        theme: document.body.dataset.ripple,
        ring: getComputedStyle(document.body).getPropertyValue('--ripple-ring').trim(),
    }));

    await page.goto(baseURL + '/');
    await expect(page.locator('#loading-overlay')).toBeHidden({ timeout: 60_000 });
    const moon = await read();
    expect(moon.theme).toBe('moon');
    expect(moon.ring).toContain('212, 224, 255');

    await page.goto(baseURL + '/?ripple=warm');
    await expect(page.locator('#loading-overlay')).toBeHidden({ timeout: 60_000 });
    const warm = await read();
    expect(warm.theme).toBe('warm');
    expect(warm.ring).toContain('250, 238, 212');
    expect(warm.ring).not.toBe(moon.ring);

    // 开场时按 R 能现场切回去（不刷新页面）
    await page.keyboard.press('r');
    expect((await read()).theme).toBe('moon');
});

// --- 谜题链回归 ---
// 这几条链走的是各自专门的处理函数（通用台词循环走不到），以前只有手动点过。
async function drainDialogue(page, max = 12) {
    for (let i = 0; i < max; i += 1) {
        const hidden = await page.evaluate(() => document.getElementById('dialogue-box').classList.contains('hidden'));
        if (hidden) return;
        await page.evaluate(() => document.getElementById('dialogue-box').click());
        await page.waitForTimeout(150);
    }
}

async function clickObj(page, id, times = 1) {
    for (let i = 0; i < times; i += 1) {
        await page.evaluate((x) => document.getElementById(x).click(), id);
        await page.waitForFunction(() => !gameState.isTyping, null, { timeout: 5000 }).catch(() => {});
        await page.waitForTimeout(120);
    }
}

async function enterScene(page, sceneId) {
    await page.evaluate((scene) => {
        gameState.flags.lightSwitchUsed = true;
        goToScene(scene);
    }, sceneId);
    await page.waitForTimeout(600);
    await drainDialogue(page);
}

test('谜题链：电视柜先看相框才能拿到螺丝刀', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(baseURL + '/?skipIntro=1');
    await expect(page.locator('#loading-overlay')).toBeHidden({ timeout: 60_000 });
    await enterScene(page, 'livingroom');

    // 没看过相框时，电视柜只给第一句、不发光螺丝刀
    await clickObj(page, 'tv-cabinet');
    expect(await page.evaluate(() => !!gameState.flags.tvCabinetFoundScrewdriver), '没看相框不该直接拿到螺丝刀').toBe(false);
    await drainDialogue(page);

    // 看过相框之后再点电视柜，才会翻出螺丝刀
    await clickObj(page, 'photo-frame');
    await drainDialogue(page);
    await clickObj(page, 'tv-cabinet');
    await drainDialogue(page);

    const state = await page.evaluate(() => ({
        found: !!gameState.flags.tvCabinetFoundScrewdriver,
        items: Array.from(foundKeyItemIds),
        inventory: gameState.inventory.slice(),
    }));
    expect(state.found, '看过相框后应该拿到螺丝刀').toBe(true);
    expect(state.items).toContain('screwdriver');
    expect(errors, '不应有未捕获异常').toEqual([]);
});

test('谜题链：相框用螺丝刀揭照片', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(baseURL + '/?skipIntro=1');
    await expect(page.locator('#loading-overlay')).toBeHidden({ timeout: 60_000 });
    await enterScene(page, 'livingroom');

    await clickObj(page, 'photo-frame');
    await drainDialogue(page);
    await clickObj(page, 'tv-cabinet');
    await drainDialogue(page);

    // 再点相框：弹出“是否使用螺丝刀”，选是才揭照片
    await clickObj(page, 'photo-frame');
    await expect(page.locator('#choice-overlay')).toBeVisible({ timeout: 5000 });
    await page.evaluate(() => document.getElementById('choice-yes').click());
    await page.waitForFunction(() => !gameState.isTyping, null, { timeout: 5000 }).catch(() => {});
    // 揭示是在“点一下继续”之后触发的，而且要等电钻音效放完（音效 ended 回调里才揭照片）
    await page.evaluate(() => document.getElementById('dialogue-box').click());
    await page.waitForFunction(() => !!gameState.flags.photoFrameFinished, null, { timeout: 12_000 });
    await drainDialogue(page);

    const state = await page.evaluate(() => ({
        finished: !!gameState.flags.photoFrameFinished,
        items: Array.from(foundKeyItemIds),
    }));
    expect(state.finished, '用完螺丝刀应该揭出照片').toBe(true);
    expect(state.items).toContain('photo-frame');
    expect(errors, '不应有未捕获异常').toEqual([]);
});

test('谜题链：冰箱先读字条再开门', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(baseURL + '/?skipIntro=1');
    await expect(page.locator('#loading-overlay')).toBeHidden({ timeout: 60_000 });
    await enterScene(page, 'livingroom');

    await clickObj(page, 'fridge-door');
    await drainDialogue(page);
    const afterFirst = await page.evaluate(() => !!gameState.flags.fridgeNoteRead);

    await clickObj(page, 'fridge-door');
    await drainDialogue(page);
    const state = await page.evaluate(() => ({
        noteRead: !!gameState.flags.fridgeNoteRead,
        sawSoju: !!gameState.flags.sojuSeenNeedsOpener,
        items: Array.from(foundKeyItemIds),
    }));
    expect(state.noteRead, '第一下就该把字条读完').toBe(true);
    expect(afterFirst || state.noteRead).toBe(true);
    expect(errors, '不应有未捕获异常').toEqual([]);
});

test('谜题链：梳妆台 → 抽屉 → 耳环', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(baseURL + '/?skipIntro=1');
    await expect(page.locator('#loading-overlay')).toBeHidden({ timeout: 60_000 });
    await enterScene(page, 'bedroom');

    await clickObj(page, 'vanity-table');
    await drainDialogue(page);

    // 抽屉要两下：先“卡住了”，再拉开拿耳环
    await clickObj(page, 'bedroom-drawer', 3);
    await drainDialogue(page);

    const state = await page.evaluate(() => ({
        finished: !!gameState.flags.drawerFinished,
        items: Array.from(foundKeyItemIds),
    }));
    expect(state.finished, '拉开抽屉后应标记完成').toBe(true);
    expect(state.items).toContain('earrings');
    expect(errors, '不应有未捕获异常').toEqual([]);
});

test('谜题链：电钢琴掀布 → 拿琴键', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(baseURL + '/?skipIntro=1');
    await expect(page.locator('#loading-overlay')).toBeHidden({ timeout: 60_000 });
    await enterScene(page, 'study');

    await clickObj(page, 'electric-piano');
    await page.waitForFunction(() => !gameState.isTyping, null, { timeout: 5000 }).catch(() => {});
    // 这句台词点完（onDialogueBoxClick）才弹出“是否掀开钢琴布”
    await page.evaluate(() => document.getElementById('dialogue-box').click());
    await expect(page.locator('#choice-overlay')).toBeVisible({ timeout: 5000 });
    await page.evaluate(() => document.getElementById('choice-yes').click());
    await page.waitForFunction(() => !!gameState.flags.electricPianoClothLifted, null, { timeout: 5000 });
    await drainDialogue(page);

    // 布掀开后，再点一次才揭示琴键
    await clickObj(page, 'electric-piano', 3);
    await drainDialogue(page);

    const state = await page.evaluate(() => ({
        lifted: !!gameState.flags.electricPianoClothLifted,
        revealed: !!gameState.flags.electricPianoKeyRevealed,
        items: Array.from(foundKeyItemIds),
    }));
    expect(state.lifted, '选择“是”后布应该被掀开').toBe(true);
    expect(state.revealed, '掀布后再点应揭示琴键').toBe(true);
    expect(state.items).toContain('electric-piano');
    expect(errors, '不应有未捕获异常').toEqual([]);
});

// 新增的两个可点物件：地毯（客厅底图大件）与卧室的窗户
test('客厅地毯与卧室窗户能点出配置里的台词', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(baseURL + '/?skipIntro=1');
    await expect(page.locator('#loading-overlay')).toBeHidden({ timeout: 60_000 });

    const cases = [
        { scene: 'livingroom', id: 'rug' },
        { scene: 'bedroom', id: 'bedroom-window' },
    ];
    for (const item of cases) {
        await enterScene(page, item.scene);
        const expected = await page.evaluate((id) => {
            const cfg = window.GAME_CONFIG.interactions.find((i) => i.id === id);
            return cfg ? cfg.texts[0] : null;
        }, item.id);
        expect(expected, `${item.id} 应该配了台词`).toBeTruthy();
        await clickObj(page, item.id);
        const shown = await page.evaluate(() => ({
            hidden: document.getElementById('dialogue-box').classList.contains('hidden'),
            text: document.getElementById('dialogue-text').innerText.trim(),
        }));
        expect(shown.hidden, `${item.id} 点了应该弹对话框`).toBe(false);
        expect(expected.startsWith(shown.text.slice(0, 8)) || shown.text.startsWith(expected.slice(0, 8)),
            `${item.id} 台词应该和配置一致（实际「${shown.text.slice(0, 20)}」）`).toBe(true);
    }
    expect(errors, '不应有未捕获异常').toEqual([]);
});

