# 原始图（不参与游戏加载）

这里放的是所有场景/道具的**原始大图**（PNG/JPG，单张 1–10 MB）。游戏**不读这个目录**——运行时加载的是 `../web/` 里的 WebP。

## 用途

- 重画、改色、重新分割热区时当参考底图
- 万一 WebP 转坏了，能从这里重新转

## WebP 是怎么转的

```python
Image.open(src).convert('RGB')
# 长边缩到 1920（LANCZOS），再存 WebP
im.save(dst, 'WEBP', quality=85, method=6)
```

写出到 `assets/Picture/web/<场景>.webp`，配置里引用的是那份（见 `data/scenes.js` 的 `hitPolygons` / `scenes.*.background`）。

## 注意

- 这里的图和 `web/` 里的**不保证一致**：`web/` 可能来自 `*_gen/` 里更新的一版生成稿。
- 转换前先看源图右下角有没有 Gemini 的四角星水印（生成图默认带），有就换一张干净的。
- 换场景美术后热区必须重算：旧多边形当 SAM 提示 → IoU 漂移报告 → `elementFromPoint` 命中测试。
