// 热区自检：确认每个可交互元素都有热区和互动，并检查同一场景内热区是否互相压盖。
// 用法：node scripts/check-hitareas.mjs
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

// --- 读取配置（scenes.js 是给浏览器用的普通脚本，挂在 window 上）---
const ctx = { window: {} };
vm.createContext(ctx);
vm.runInContext(read('data/scenes.js'), ctx);
const config = ctx.window.GAME_CONFIG;
const polygons = config.hitPolygons || {};
const objectConfigs = config.objectConfigs || {};

// --- 从 index.html 里取每个场景包含哪些元素 ---
const html = read('index.html');
const marks = [...html.matchAll(/id="scene-(\w+)"/g)].map((m) => ({ id: m[1], at: m.index }));
marks.push({ id: '__end', at: html.indexOf('<div id="dialogue-box"') });
const sceneOf = {};
const byScene = {};
for (let i = 0; i < marks.length - 1; i++) {
    const body = html.slice(marks[i].at, marks[i + 1].at);
    byScene[marks[i].id] = [];
    for (const tag of body.matchAll(/<(?:div|button)([^>]*)>/g)) {
        const idMatch = tag[1].match(/id="([\w-]+)"/);
        const clsMatch = tag[1].match(/class="([^"]+)"/);
        if (!idMatch) continue;
        const cls = clsMatch ? clsMatch[1] : '';
        if (!cls.includes('interactive-obj') && !cls.includes('nav-btn')) continue;
        sceneOf[idMatch[1]] = marks[i].id;
        byScene[marks[i].id].push({ id: idMatch[1], nav: cls.includes('nav-btn') });
    }
}

const textCount = new Map(
    (config.interactions || []).filter((i) => (i.texts || []).length).map((i) => [i.id, i.texts.length]),
);
// 这两个不是对话物品：礼物盒走密码逻辑，电灯开关走开灯逻辑
const SPECIAL = new Set(['gift-box', 'light-switch']);

// --- 1. 覆盖检查 ---
const problems = [];
let total = 0;
for (const [scene, els] of Object.entries(byScene)) {
    for (const el of els) {
        total += 1;
        if (!polygons[el.id]) problems.push(`${scene}/${el.id}: 没有热区多边形`);
        if (!el.nav && !textCount.has(el.id) && !SPECIAL.has(el.id)) {
            problems.push(`${scene}/${el.id}: 既没有对话也没有专用点击逻辑`);
        }
    }
}

// --- 2. 重叠检查（同一场景内两个热区互相压盖，点击会被抢）---
// 把百分比坐标栅格化到统一网格再求交集，避免按包围框采样导致小物体被放大
function partsOf(raw) {
    return Array.isArray(raw) ? [raw] : raw.parts || [];
}
function inPoly(poly, x, y) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
        const [xi, yi] = poly[i];
        const [xj, yj] = poly[j];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
}
const GRID = 200; // 0.5% 一格
function rasterize(raw) {
    const mask = new Uint8Array(GRID * GRID);
    const parts = partsOf(raw);
    for (let gy = 0; gy < GRID; gy++) {
        const y = ((gy + 0.5) / GRID) * 100;
        for (let gx = 0; gx < GRID; gx++) {
            const x = ((gx + 0.5) / GRID) * 100;
            if (parts.some((p) => inPoly(p, x, y))) mask[gy * GRID + gx] = 1;
        }
    }
    return mask;
}
const masks = new Map();
const overlaps = [];
for (const [scene, els] of Object.entries(byScene)) {
    const ids = els.map((e) => e.id).filter((id) => polygons[id]);
    for (const id of ids) if (!masks.has(id)) masks.set(id, rasterize(polygons[id]));
    for (let i = 0; i < ids.length; i++) {
        for (let j = i + 1; j < ids.length; j++) {
            const A = masks.get(ids[i]);
            const B = masks.get(ids[j]);
            let both = 0, areaA = 0, areaB = 0;
            for (let k = 0; k < A.length; k++) {
                if (A[k]) areaA += 1;
                if (B[k]) areaB += 1;
                if (A[k] && B[k]) both += 1;
            }
            const smaller = Math.min(areaA, areaB);
            if (smaller > 0 && both / smaller > 0.03) {
                overlaps.push({ scene, a: ids[i], b: ids[j], ratio: both / smaller });
            }
        }
    }
}

// --- 输出 ---
console.log(`可交互元素 ${total} 个（物品 ${total - Object.values(byScene).flat().filter((e) => e.nav).length} / 门 ${Object.values(byScene).flat().filter((e) => e.nav).length}）`);
if (problems.length) {
    console.log('\n覆盖问题:');
    for (const p of problems) console.log('  ✘ ' + p);
} else {
    console.log('覆盖检查: 全部有热区、全部有互动');
}
if (overlaps.length) {
    console.log('\n热区互相压盖（重叠面积 / 较小者）:');
    for (const o of overlaps.sort((a, b) => b.ratio - a.ratio)) {
        console.log(`  ${o.scene}: ${o.a} ∩ ${o.b} = ${(o.ratio * 100).toFixed(0)}%`);
    }
    console.log('  提示：子区域（如冰箱字条在冰箱门内、抽屉在梳妆台内）属于设计如此，DOM 顺序在后者在上层');
} else {
    console.log('重叠检查: 无互相压盖');
}
if (problems.length) process.exitCode = 1;
