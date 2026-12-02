// 把版本号写进 index.html 的 #build-tag（右下角那行小字）。
// 为什么不用 version.json + fetch：GitHub Pages 的 artifact 只收 git 已跟踪的文件，
// CI 生成的未跟踪文件传不上去（实测 404）。改成直接改 index.html —— 它是已跟踪文件，
// CI 里改完跟着 artifact 一起上线；本地跑 build 时改的是 dist 里那份副本。
//
// 用法:
//   node scripts/write-version.mjs                        # 改仓库根的 index.html（CI 用）
//   node scripts/write-version.mjs --target dist/index.html
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

function git(args) {
    try {
        return execFileSync('git', args, { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    } catch {
        return '';
    }
}

const fullSha = process.env.GITHUB_SHA || git(['rev-parse', 'HEAD']) || 'unknown';
const sha = fullSha.slice(0, 7);
const ref = process.env.GITHUB_REF_NAME || git(['rev-parse', '--abbrev-ref', 'HEAD']) || 'local';

// 版本号用构建时间：一眼能看出线上是不是今天这一版。
// 时区固定成慕尼黑：CI 跑在 UTC 上，不指定的话线上会比用户的钟慢一小时
const now = new Date();
const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
}).formatToParts(now).map((p) => [p.type, p.value]));
const label = `v${parts.year}.${parts.month}.${parts.day}.${parts.hour}${parts.minute}`;
const when = `${parts.year}/${Number(parts.month)}/${Number(parts.day)} ${parts.hour}:${parts.minute}`;
const title = `提交 ${sha} · 分支 ${ref} · 构建 ${when}`;

const i = process.argv.indexOf('--target');
const target = resolve(ROOT, i > -1 && process.argv[i + 1] ? process.argv[i + 1] : 'index.html');
if (!existsSync(target)) {
    console.error(`[version] 找不到 ${target}`);
    process.exit(1);
}

const html = readFileSync(target, 'utf8');
const MARK = /<div id="build-tag"[^>]*>[\s\S]*?<\/div>/;
if (!MARK.test(html)) {
    console.error(`[version] ${target} 里没有 #build-tag 占位`);
    process.exit(1);
}

// 角上只放日期时间（够认版本了）；短哈希和分支放 title，鼠标停上去才看
writeFileSync(target, html.replace(MARK, `<div id="build-tag" class="ready" title="${title}">${label}</div>`), 'utf8');
console.log(`[version] ${label} · ${sha} → ${target.replace(ROOT, '.')}`);

export default { label, sha, ref };
