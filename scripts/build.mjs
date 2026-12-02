// 构建脚本：校验 → 语法检查 → 输出到 dist/（只复制实际被引用的资源）
// 用法: node scripts/build.mjs
import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, cpSync, existsSync, statSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import {
    ROOT, loadGameConfig, collectAssetPaths, exists,
} from './lib/project.mjs';

const DIST = join(ROOT, 'dist');
const fail = (msg) => { console.error(`\n[build] 失败: ${msg}`); process.exit(1); };
const log = (msg) => console.log(`[build] ${msg}`);

// 1. 语法检查
const jsFiles = ['script.js', 'data/scenes.js', 'js/gameState.js', 'js/audioManager.js',
    'js/dialogue.js', 'js/sceneManager.js', 'js/interactions.js', 'js/buildTag.js'];
for (const f of jsFiles) {
    try {
        execFileSync(process.execPath, ['--check', join(ROOT, f)], { stdio: 'pipe' });
    } catch (e) {
        fail(`语法错误 ${f}\n${e.stderr}`);
    }
}
log(`语法检查通过 (${jsFiles.length} 个文件)`);

// 2. 资源引用校验（失败即中止）
const config = loadGameConfig();
const assets = [...collectAssetPaths(config)];
const missing = assets.filter((p) => !exists(p));
if (missing.length) fail(`资源缺失:\n  ${missing.join('\n  ')}`);
log(`资源引用校验通过 (${assets.length} 个文件)`);

// 3. 输出 dist/
rmSync(DIST, { recursive: true, force: true });
mkdirSync(DIST, { recursive: true });
for (const f of ['index.html', 'style.css', 'script.js']) {
    cpSync(join(ROOT, f), join(DIST, f));
}
for (const d of ['js', 'data']) {
    cpSync(join(ROOT, d), join(DIST, d), { recursive: true });
}
for (const a of assets) {
    const dest = join(DIST, a);
    mkdirSync(dirname(dest), { recursive: true });
    cpSync(join(ROOT, a), dest);
}

// 3.5 版本号：右下角 #build-tag 读 version.json
execFileSync(process.execPath, [join(ROOT, 'scripts/write-version.mjs')], { stdio: 'inherit', cwd: ROOT });
cpSync(join(ROOT, 'version.json'), join(DIST, 'version.json'));

// 4. 汇总
const sizeOf = (dir) => readdirSync(dir, { withFileTypes: true }).reduce((sum, e) => {
    const p = join(dir, e.name);
    return sum + (e.isDirectory() ? sizeOf(p) : statSync(p).size);
}, 0);
const total = sizeOf(DIST);
log(`输出 dist/ 完成: ${(total / 1e6).toFixed(2)} MB`);
if (!existsSync(join(DIST, 'index.html'))) fail('dist/index.html 未生成');
