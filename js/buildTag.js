// 右下角版本号：读 version.json，失败就退化成"本地"两个字。
// 只做展示，pointer-events: none，不挡任何点击。
(function () {
    const el = document.getElementById('build-tag');
    if (!el) return;

    const show = (text, title) => {
        el.textContent = text;
        el.title = title || '';
        el.classList.add('ready');
    };

    fetch('version.json', { cache: 'no-store' })
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error('no version.json'))))
        .then((v) => {
            const when = v.builtAt ? new Date(v.builtAt) : null;
            const tip = [
                v.sha ? `提交 ${String(v.sha).slice(0, 7)}` : '',
                v.ref ? `分支 ${v.ref}` : '',
                when ? `构建 ${when.toLocaleString('zh-CN', { hour12: false })}` : '',
            ].filter(Boolean).join(' · ');
            show(`${v.label || 'v?'} · ${v.short || '???????'}`, tip);
        })
        .catch(() => show('本地预览', '没有 version.json：pnpm build 之后才会有版本号'));
})();
