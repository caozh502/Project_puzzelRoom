// UI 元素引用
let muteBtn, hideBtn, lightSwitch, giftBox, bedroomDrawer, vanityTable, tvCabinet, photoFrame;
let fridgeNote, fridgeDoor;
let inventoryDisplay, inventoryTextEl, inventoryPrevBtn, inventoryNextBtn;
let loadingOverlay, progressFill, progressText;
let interactivesHidden = false;

// --- 资源预加载 ---
// 首屏只等这几样：醒来后第一眼要看到的卧室图、礼物图，以及开场那几下点击会用到的声音。
// 其余 30 多个资源等开场跑起来了再后台补（见 preloadRemainingAssets），否则首屏要拉十几 MB。
const CRITICAL_IMAGE_IDS = ['gift'];
const CRITICAL_AUDIO_KEYS = ['clickDotSfx', 'startDotSfx', 'wakeUpSfx', 'clickSfx', 'lightSfx'];

function collectImageUrls() {
    const set = new Set();
    Object.values(SCENE_CONFIGS).forEach(scene => {
        const bg = scene && scene.background;
        if (bg && bg.type === 'image' && bg.value) set.add(bg.value);
    });
    Object.values(IMAGE_SOURCES).forEach(url => set.add(url));
    return Array.from(set);
}

function collectAudioUrls() {
    return Object.values(AUDIO_SOURCES).filter(Boolean);
}

function collectCriticalImageUrls() {
    const set = new Set();
    const startScene = (SCENE_CONFIGS && SCENE_CONFIGS[START_SCENE]) || null;
    const bg = startScene && startScene.background;
    if (bg && bg.type === 'image' && bg.value) set.add(bg.value);
    CRITICAL_IMAGE_IDS.forEach((id) => {
        if (IMAGE_SOURCES[id]) set.add(IMAGE_SOURCES[id]);
    });
    return Array.from(set);
}

function loadImage(url) {
    return new Promise(resolve => {
        const img = new Image();
        img.onload = () => resolve(true);
        img.onerror = () => resolve(false);
        img.src = url;
    });
}

// 音频只走页面里那几个 <audio> 元素，不再另起 new Audio()：
// 同一文件被 2-3 条加载路径各拉一遍，是之前首屏 11.6MB 音频的来源。
function loadAudioElement(key) {
    const el = document.getElementById(AUDIO_ELEMENT_IDS[key]);
    const url = AUDIO_SOURCES[key];
    if (!el || !url) return Promise.resolve(false);
    return new Promise(resolve => {
        let done = false;
        const finish = (ok) => {
            if (done) return;
            done = true;
            el.removeEventListener('canplaythrough', onOk);
            el.removeEventListener('loadeddata', onOk);
            el.removeEventListener('error', onFail);
            resolve(ok);
        };
        const onOk = () => finish(true);
        const onFail = () => finish(false);
        el.addEventListener('canplaythrough', onOk, { once: true });
        el.addEventListener('loadeddata', onOk, { once: true });
        el.addEventListener('error', onFail, { once: true });
        el.preload = 'auto';
        if (el.getAttribute('src') !== url) el.src = url;
        try { el.load(); } catch (_) {}
    });
}

function preloadAssets(onProgress) {
    const images = collectCriticalImageUrls();
    const audioKeys = CRITICAL_AUDIO_KEYS.filter(key => AUDIO_SOURCES[key]);
    const total = images.length + audioKeys.length;
    let loaded = 0;
    const notify = () => {
        if (typeof onProgress === 'function') onProgress(loaded, total);
    };
    const done = () => { loaded++; notify(); };

    notify();
    const jobs = [
        ...images.map(url => loadImage(url).then(done)),
        ...audioKeys.map(key => loadAudioElement(key).then(done)),
    ];
    return Promise.all(jobs);
}

// 剩下的图与音频：开场这几秒里悄悄补完，玩家走到哪个房间都不用等
function preloadRemainingAssets() {
    const criticalImages = new Set(collectCriticalImageUrls());
    const restImages = collectImageUrls().filter(url => !criticalImages.has(url));
    const restAudio = Object.keys(AUDIO_ELEMENT_IDS)
        .filter(key => AUDIO_SOURCES[key] && !CRITICAL_AUDIO_KEYS.includes(key));
    // 环境音（鸟类/水声）走 Web Audio 那条链路自己 fetch，先把它排上
    if (typeof prepareAmbientAudio === 'function') prepareAmbientAudio();
    const runImages = () => restImages.reduce(
        (chain, url) => chain.then(() => loadImage(url)),
        Promise.resolve(),
    );
    const runAudio = () => restAudio.reduce(
        (chain, key) => chain.then(() => loadAudioElement(key)),
        Promise.resolve(),
    );
    return runImages().then(runAudio);
}

// --- 初始化模块 ---
function cacheElements() {
    cacheDialogueElements();
    cacheAudioElements();
    muteBtn = document.getElementById('mute-btn');
    hideBtn = document.getElementById('hide-btn');
    lightSwitch = document.getElementById('light-switch');
    startDot = document.getElementById('start-dot');
    introRippleLoader = document.querySelector('#scene-intro .ripple-loader');
    giftBox = document.getElementById('gift-box');
    fridgeNote = document.getElementById('fridge-note');
    fridgeDoor = document.getElementById('fridge-door');
    bedroomDrawer = document.getElementById('bedroom-drawer');
    vanityTable = document.getElementById('vanity-table');
    tvCabinet = document.getElementById('tv-cabinet');
    photoFrame = document.getElementById('photo-frame');
    loadingOverlay = document.getElementById('loading-overlay');
    progressFill = document.getElementById('progress-fill');
    progressText = document.getElementById('progress-text');
    inventoryDisplay = document.getElementById('inventory-display');
    inventoryTextEl = document.getElementById('inventory-text');
    inventoryPrevBtn = document.getElementById('inventory-prev');
    inventoryNextBtn = document.getElementById('inventory-next');
}

// --- 启动流程 ---
function startGame() {
    document.body.classList.add('ui-controls-hidden');
    applyInitialState();
    initPositions();
    initDialogueHandlers();
    initAudio();
    initUIControls();
    initChoiceUI();
    initInteractions();
    initDoorAudioForNavButtons();
    initBedroomDoorBgmTrigger();
    initAudioUnlockRetry();
    initIntroScene();
    updateInventory();
    checkLivingroomFinalBackground();
    updateGiftBoxState();
}

function updateLoadingProgress(loaded, total) {
    if (!progressFill || !progressText) return;
    const percent = total > 0 ? Math.round((loaded / total) * 100) : 0;
    progressFill.style.width = `${percent}%`;
    progressText.textContent = `${percent}%`;
    const progressEl = progressFill.parentElement;
    if (progressEl) progressEl.setAttribute('aria-valuenow', String(percent));
}

function hideLoadingOverlay() {
    if (loadingOverlay) {
        loadingOverlay.style.display = 'none';
        loadingOverlay.setAttribute('aria-busy', 'false');
    }
}

document.addEventListener('DOMContentLoaded', () => {
    cacheElements();
    preloadAssets(updateLoadingProgress).then(() => {
        hideLoadingOverlay();
        startGame();

        // 首屏已经能玩了，剩下的资源趁开场这几秒补完（不阻塞任何交互）
        setTimeout(() => { preloadRemainingAssets(); }, 1200);

        // 调试快捷键：Alt+Q 通关，ESC 退出照片循环
        window.addEventListener('keydown', (event) => {
            if (event.altKey && String(event.key).toLowerCase() === 'q') {
                event.preventDefault();
                applyFinalVictory();
            }
            if (event.key === 'Escape' && typeof finalLoopCleanup === 'function') {
                event.preventDefault();
                finalLoopCleanup();
            }
        });
    });
});
