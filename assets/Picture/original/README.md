# 原始图（不参与游戏加载）

游戏运行时只加载 `../web/` 里的 WebP。这里放的是**原始大图**，按「还有没有用」分成两层：

```
original/
├── *.png / *.jpg     ← 道具原图，仍是线上 WebP 的来源（gift / instax / earrings / soju /
│                       piano_key / bottle_opener / couple / sakura / startrail / sunset /
│                       swan / landscape-venice）。实测与 web/*.webp 差 2–3（webp 压噪），
│                       改道具就从这里改。
└── scenes_old/       ← 被 *_gen 取代的旧场景原图（卧室 / 客厅 / 书房 / 走廊 各状态，8 张 ~71MB）。
                        现在线上的场景 WebP 全部来自 ../*_gen/，这 8 张只剩存档价值。
```

## 场景图已经不走这里了

四个场景（bedroom / livingroom / study / hallway）的线上 WebP **都是从 `../*_gen/` 的生成稿转的**：和 `scenes_old/` 里这些图的逐像素差在 15–58，不是同一张画。重画或换美术请直接放 `../*_gen/`，不要再参考 `scenes_old/`。

## WebP 转换

```python
Image.open(src).convert('RGB')               # 长边缩到 1920（LANCZOS）
im.save(dst, 'WEBP', quality=85, method=6)   # 写到 ../web/<名字>.webp
```

转之前先看源图**右下角有没有 Gemini 的四角星水印**（实测在 x94.4–96.1% / y91.3–93.3%），有就换一张干净的——带水印转过去，游戏右下角会一直闪。

## 换场景美术之后

热区必须重算：旧多边形当 SAM 提示 → 看 IoU 漂移（<0.6 逐张复核）→ 编号叠图 → `elementFromPoint` 命中测试 → `pnpm check:hitareas && pnpm test`。
