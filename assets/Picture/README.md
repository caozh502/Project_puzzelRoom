# assets/Picture 目录说明

```
assets/Picture/
├── web/            ← 游戏实际加载的 WebP（1920 长边、q85），部署上线的就是这里
├── original/       ← 原始大图：道具原图（仍在用）+ scenes_old/（被 *_gen 取代的旧场景图，存档）
├── final_loop/     ← 结尾照片循环用的图片（配置在 scenes.intro.finalLoopPhotoFolder）
├── bedroom_gen/    ← Gemini 重画稿（卧室），换美术时的新图先丢这里
├── livingroom_gen/ ← 同上（客厅）
├── study_gen/      ← 同上（书房）
└── hallway_gen/    ← 同上（走廊）
```

## 改图流程

**场景图的源头是 `*_gen/`，不是 `original/`。** 线上四张场景（bedroom / livingroom / study / hallway）及其状态图都是从对应 `*_gen/` 的生成稿转的；`original/scenes_old/` 里那 8 张是更早的整屋原画，逐像素差 15–58，只作存档。

1. 新生成稿丢进对应的 `*_gen/`，先确认**右下角没有 Gemini 四角星水印**
2. 转 WebP 覆盖 `web/<场景>.webp`（长边 1920、`quality=85`、`method=6`）
3. 构图变了就重算热区（旧多边形当 SAM 提示 → 看 IoU 漂移 → `elementFromPoint` 命中测试）
4. `pnpm check:hitareas && pnpm test`，然后提交

`*_gen/` 里的多张候选图不必删，留一张最终采用的就行；`original/` 里的原图也不要删——热区分割和再生成都还要参考它。
