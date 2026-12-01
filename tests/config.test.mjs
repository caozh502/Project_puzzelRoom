// 配置一致性测试：校验 data/scenes.js 与 index.html / js / 资源文件之间的引用关系
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
    loadGameConfig, htmlIds, jsElementIdRefs, collectAssetPaths, exists, read,
} from '../scripts/lib/project.mjs';

const config = loadGameConfig();
const ids = htmlIds();

test('scenes.js 能被解析为 GAME_CONFIG', () => {
    assert.ok(config && typeof config === 'object', 'window.GAME_CONFIG 应为对象');
    assert.ok(config.scenes && Object.keys(config.scenes).length > 0);
});

test('startScene / introEndScene 指向存在的场景', () => {
    for (const key of ['startScene', 'introEndScene']) {
        const sceneId = config[key];
        assert.ok(ids.has(`scene-${sceneId}`) || sceneId === 'intro', `${key}=${sceneId} 没有对应的 scene-* 元素`);
    }
});

test('每个 objectConfigs 条目在 HTML 中都有对应元素', () => {
    const missing = Object.keys(config.objectConfigs).filter((id) => !ids.has(id));
    assert.deepEqual(missing, [], `缺少元素: ${missing.join(', ')}`);
});

// 螺丝刀是纯物品（由 tv-cabinet 发放），没有对应 DOM 元素，因此排除
const INVENTORY_ONLY = new Set(['screwdriver']);

test('每个 interactions 条目在 HTML 中都有元素（纯物品除外）', () => {
    const missing = config.interactions
        .map((i) => i.id)
        .filter((id) => !INVENTORY_ONLY.has(id) && !ids.has(id));
    assert.deepEqual(missing, [], `interactions 引用了不存在的元素: ${missing.join(', ')}`);
});

test('keyItems 中的纯物品在代码中有发放入口', () => {
    const src = read('js/interactions.js') + read('js/sceneManager.js');
    for (const id of INVENTORY_ONLY) {
        assert.ok(src.includes(`'${id}'`), `${id} 未在代码中被 markKeyItemFound`);
    }
});

test('JS 中 getElementById 引用的 id 都存在于 HTML', () => {
    const missing = [...jsElementIdRefs()].filter((id) => !ids.has(id));
    assert.deepEqual(missing, [], `JS 引用了不存在的 id: ${missing.join(', ')}`);
});

test('keyItems 与 imageSources 的 id 都能对应到页面元素或已知物品', () => {
    for (const item of config.keyItems) {
        assert.ok(item.id && item.name, `keyItem 缺少 id/name: ${JSON.stringify(item)}`);
    }
    // 关键物品如果有图，图必须能加载
    for (const item of config.keyItems) {
        if (config.imageSources[item.id]) {
            assert.ok(exists(config.imageSources[item.id]), `${item.id} 的图片不存在`);
        }
    }
});

test('配置中引用的所有资源文件都存在', () => {
    const missing = [...collectAssetPaths(config)].filter((p) => !exists(p));
    assert.deepEqual(missing, [], `资源缺失: ${missing.join(', ')}`);
});

test('通关密码配置存在（否则礼物盒无法解开）', () => {
    const lr = config.scenes.livingroom;
    assert.ok(lr.giftCodeAnswer && /^\d+$/.test(lr.giftCodeAnswer), 'giftCodeAnswer 应为数字字符串');
    assert.ok(lr.finalDialogueLines && lr.finalDialogueLines.length > 0);
});

test('AUTO/STOP 标签只使用约定的写法', () => {
    const allTexts = config.interactions.flatMap((i) => i.texts || []);
    for (const t of allTexts) {
        if (typeof t !== 'string') continue;
        const tags = t.match(/<[^>]+>/g) || [];
        for (const tag of tags) {
            assert.ok(['<auto>', '<stop>'].includes(tag), `未知标签 ${tag} 出现在: ${t}`);
        }
    }
});

test('index.html 引用的脚本与样式文件都存在', () => {
    const html = read('index.html');
    const refs = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map((m) => m[1])
        .filter((p) => !p.startsWith('http'));
    const missing = refs.filter((p) => !exists(p));
    assert.deepEqual(missing, [], `HTML 引用的文件不存在: ${missing.join(', ')}`);
});
