// 测试用静态服务器：提供 dist/ 目录，供浏览器测试使用
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const DIST = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'dist');
const MIME = {
    '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css',
    '.png': 'image/png', '.jpg': 'image/jpeg', '.JPG': 'image/jpeg',
    '.webp': 'image/webp', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4',
};

export async function startDistServer() {
    if (!existsSync(join(DIST, 'index.html'))) {
        throw new Error('dist/ 不存在，请先运行 pnpm build');
    }
    const server = createServer((req, res) => {
        const urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
        const file = join(DIST, urlPath === '/' ? 'index.html' : urlPath);
        if (!file.startsWith(DIST) || !existsSync(file) || statSync(file).isDirectory()) {
            res.writeHead(404); res.end(); return;
        }
        res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'application/octet-stream' });
        res.end(readFileSync(file));
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    return { server, baseURL: `http://127.0.0.1:${server.address().port}` };
}
