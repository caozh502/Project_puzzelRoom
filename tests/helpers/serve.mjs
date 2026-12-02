// 测试用静态服务器：提供 dist/ 目录，供浏览器测试使用
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, createReadStream } from 'node:fs';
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
        const type = MIME[extname(file)] || 'application/octet-stream';
        const size = statSync(file).size;
        const range = req.headers.range;
        // 支持 Range：<audio>/<video> 会按字节范围取数据，
        // 不支持时 Chromium 的 FFmpegDemuxer 会报 PIPELINE_ERROR_READ（m4a 尤其明显）
        if (range) {
            const match = /bytes=(\d*)-(\d*)/.exec(range);
            if (match) {
                let start = match[1] ? parseInt(match[1], 10) : 0;
                let end = match[2] ? parseInt(match[2], 10) : size - 1;
                if (Number.isNaN(start)) start = 0;
                if (Number.isNaN(end) || end >= size) end = size - 1;
                if (start > end) {
                    res.writeHead(416, { 'Content-Range': `bytes */${size}` });
                    res.end();
                    return;
                }
                res.writeHead(206, {
                    'Content-Type': type,
                    'Content-Range': `bytes ${start}-${end}/${size}`,
                    'Accept-Ranges': 'bytes',
                    'Content-Length': end - start + 1,
                });
                createReadStream(file, { start, end }).pipe(res);
                return;
            }
        }
        res.writeHead(200, { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Content-Length': size });
        createReadStream(file).pipe(res);
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    return { server, baseURL: `http://127.0.0.1:${server.address().port}` };
}
