// 生成 version.json：右下角那个小版本号读的就是它。
// 用法: node scripts/write-version.mjs
// CI 里用 GITHUB_SHA / GITHUB_REF_NAME，本地用 git 命令；拿不到就退化成 "local"。
import { execFileSync } from 'node:child_process';
import { writeFileSync, readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

function git(args) {
    try {
        return execFileSync('git', args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] })
            .toString().trim();
    } catch {
        return '';
    }
}

const sha = (process.env.GITHUB_SHA || git(['rev-parse', 'HEAD']) || 'unknown').slice(0, 7);
const fullSha = process.env.GITHUB_SHA || git(['rev-parse', 'HEAD']) || 'unknown';
const ref = process.env.GITHUB_REF_NAME || git(['rev-parse', '--abbrev-ref', 'HEAD']) || 'local';

let pkg = { version: '1.0.0' };
try {
    pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
} catch { /* 没有 package.json 就按 1.0.0 */ }

// 用日期当版本号：一眼能看出是不是今天的构建
const now = new Date();
const pad = (n) => String(n).padStart(2, '0');
const stamp = `${now.getFullYear()}.${pad(now.getMonth() + 1)}.${pad(now.getDate())}.${pad(now.getHours())}${pad(now.getMinutes())}`;

const data = {
    version: pkg.version,
    label: `v${stamp}`,
    short: sha,
    sha: fullSha,
    ref,
    builtAt: now.toISOString(),
};

const out = join(ROOT, 'version.json');
writeFileSync(out, JSON.stringify(data, null, 2) + '\n', 'utf8');
console.log(`[version] ${data.label} · ${sha} (${ref})`);

export default data;
