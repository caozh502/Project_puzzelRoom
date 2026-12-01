// 共享工具：读取项目配置、从 scenes.js 中提取引用，供测试和构建脚本使用
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

export const read = (rel) => readFileSync(join(ROOT, rel), 'utf8');

// 在沙箱中执行 data/scenes.js，拿到 window.GAME_CONFIG
export function loadGameConfig() {
    const sandbox = { window: {} };
    vm.createContext(sandbox);
    vm.runInContext(read('data/scenes.js'), sandbox, { filename: 'data/scenes.js' });
    // vm 沙箱中的对象属于另一个 JS realm，strict deepEqual 会因原型不同而误判；
    // 配置是纯数据，JSON 往返后即可回到当前 realm
    return JSON.parse(JSON.stringify(sandbox.window.GAME_CONFIG));
}

// 所有 HTML 中出现的 id
export function htmlIds() {
    return new Set([...read('index.html').matchAll(/id="([^"]+)"/g)].map((m) => m[1]));
}

// JS 源码中通过 getElementById('x') 引用的 id
export function jsElementIdRefs() {
    const files = ['script.js', 'js/audioManager.js', 'js/dialogue.js', 'js/gameState.js',
        'js/interactions.js', 'js/sceneManager.js'];
    const ids = new Set();
    for (const f of files) {
        for (const m of read(f).matchAll(/getElementById\('([^']+)'\)/g)) ids.add(m[1]);
    }
    return ids;
}

// 收集配置里所有资源路径（图片、音频）
export function collectAssetPaths(config) {
    const paths = new Set();
    // 目录型配置（finalLoopPhotoFolder）不是文件，展开后单独处理，这里跳过
    const folders = new Set(
        Object.values(config.scenes || {})
            .map((s) => s && s.finalLoopPhotoFolder)
            .filter(Boolean)
    );
    const walk = (v) => {
        if (typeof v === 'string') {
            if (/^assets\//.test(v) && !folders.has(v)) paths.add(v);
        } else if (Array.isArray(v)) {
            v.forEach(walk);
        } else if (v && typeof v === 'object') {
            Object.values(v).forEach(walk);
        }
    };
    walk(config);
    // finalLoopPhotoFolder 是目录，展开成编号文件
    const lr = config.scenes && config.scenes.livingroom;
    if (lr && lr.finalLoopPhotoFolder) {
        const ext = lr.finalLoopPhotoExtension || 'jpg';
        for (let i = 1; i <= 8; i++) paths.add(`${lr.finalLoopPhotoFolder}/${i}.${ext}`);
    }
    return paths;
}

export const exists = (rel) => existsSync(join(ROOT, rel));
