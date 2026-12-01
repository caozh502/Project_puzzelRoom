// Playwright 配置：冒烟测试运行在 dist/ 构建产物上
import { defineConfig } from '@playwright/test';

export default defineConfig({
    testDir: 'tests',
    testMatch: /.*\.spec\.mjs/,
    timeout: 90_000,
    retries: 0,
    reporter: [['list']],
    use: {
        browserName: 'chromium',
        headless: true,
        viewport: { width: 1280, height: 720 },
        // 单个操作卡住时快速失败并指出元素，而不是拖满整个测试超时
        actionTimeout: 10_000,
    },
});
