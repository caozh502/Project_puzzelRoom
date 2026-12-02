// audioManager.js —— 音频管理模块
// 加载、播放、静音、BGM控制
// 使用 var 暴露到全局作用域，供其他模块直接引用

// --- 音频元素引用（全局可见）---
var detectiveBGM, clickSfx, clickDotSfx, lightSfx, startDotSfx, wakeUpSfx, doorOpenSfx, footStepsSfx;
var guitarSfx, violinSfx, pianoSfx, showerSfx, birdsChirpingSfx, drawerCloseSfx, drillScrewSfx;
var fridgeOpenSfx, fridgeCloseSfx, openBottleSfx, drinkSojuSfx, findOpenerSfx, clothRemoveSfx, finalBgm, bookOpenSfx;
var isMuted = false;

// --- 工具方法 ---
// 安全播放：浏览器可能拒绝自动播放或因快速重复调用抛出 Promise 错误，统一吞掉并返回是否成功
function safePlay(audio) {
    if (!audio) return Promise.resolve(false);
    try {
        const p = audio.play();
        if (p && typeof p.then === 'function') {
            return p.then(() => true, () => false);
        }
        return Promise.resolve(true);
    } catch (_) {
        return Promise.resolve(false);
    }
}

function playSfx(audio) {
    if (!audio || isMuted) return;
    try { audio.currentTime = 0; } catch (_) {}
    safePlay(audio);
}

function ensureDetectiveBgm() {
    if (!detectiveBGM) return;
    if (!gameState.flags.detectiveBgmStarted) {
        gameState.flags.detectiveBgmStarted = true;
        detectiveBGM.loop = true;
        safePlay(detectiveBGM);
    } else if (detectiveBGM.paused && !isMuted) {
        safePlay(detectiveBGM);
    }
}

function stopDetectiveBgm() {
    if (!detectiveBGM) return;
    detectiveBGM.pause();
}

function playFinalBgm() {
    if (!finalBgm) return;
    stopDetectiveBgm();
    finalBgm.currentTime = 0;
    safePlay(finalBgm);
}

function playSojuOpeningSequence(onComplete) {
    const finalCb = typeof onComplete === 'function' ? onComplete : () => {};
    const seq = [openBottleSfx, drinkSojuSfx].filter(Boolean);
    if (isMuted || seq.length === 0) {
        finalCb();
        return;
    }

    const playAt = (idx) => {
        if (idx >= seq.length) {
            finalCb();
            return;
        }
        const audio = seq[idx];
        if (!audio) {
            playAt(idx + 1);
            return;
        }
        audio.currentTime = 0;
        const cleanup = () => {
            audio.onended = null;
            audio.onerror = null;
        };
        audio.onended = () => {
            cleanup();
            playAt(idx + 1);
        };
        audio.onerror = () => {
            cleanup();
            playAt(idx + 1);
        };
        safePlay(audio).then((ok) => {
            if (!ok) {
                cleanup();
                playAt(idx + 1);
            }
        });
    };
    playAt(0);
}

// --- 初始化 ---
function cacheAudioElements() {
    detectiveBGM = document.getElementById('detective-bgm');
    clickSfx = document.getElementById('click-sfx');
    clickDotSfx = document.getElementById('clickdot-sfx');
    lightSfx = document.getElementById('light-sfx');
    startDotSfx = document.getElementById('startdot-sfx');
    wakeUpSfx = document.getElementById('wake-up-sfx');
    doorOpenSfx = document.getElementById('door-open-sfx');
    footStepsSfx = document.getElementById('footsteps-sfx');
    guitarSfx = document.getElementById('guitar-sfx');
    violinSfx = document.getElementById('violin-sfx');
    pianoSfx = document.getElementById('piano-sfx');
    birdsChirpingSfx = document.getElementById('birds-chirping-sfx');
    bookOpenSfx = document.getElementById('book-open-sfx');
    clothRemoveSfx = document.getElementById('cloth-remove-sfx');
    showerSfx = document.getElementById('shower-sfx');
    finalBgm = document.getElementById('final-bgm');
    drawerCloseSfx = document.getElementById('drawer-close-sfx');
    drillScrewSfx = document.getElementById('drill-screw-sfx');
    fridgeOpenSfx = document.getElementById('fridge-open-sfx');
    fridgeCloseSfx = document.getElementById('fridge-close-sfx');
    openBottleSfx = document.getElementById('open-bottle-sfx');
    drinkSojuSfx = document.getElementById('drink-soju-sfx');
    findOpenerSfx = document.getElementById('find-opener-sfx');
}

function initAudio() {
    const audioMap = {
        detectiveBGM, clickSfx, clickDotSfx, lightSfx, startDotSfx,
        wakeUpSfx, doorOpenSfx, footStepsSfx, guitarSfx, violinSfx,
        pianoSfx, birdsChirpingSfx, bookOpenSfx, clothRemoveSfx, showerSfx,
        drawerCloseSfx, drillScrewSfx, fridgeOpenSfx, fridgeCloseSfx,
        openBottleSfx, drinkSojuSfx, findOpenerSfx, finalBgm
    };

    Object.keys(audioMap).forEach(key => {
        const el = audioMap[key];
        const cfg = AUDIO_CONFIGS[key];
        const src = AUDIO_SOURCES[key];
        if (!el) return;
        if (typeof src === 'string' && src.length > 0) {
            el.src = src;
        }
        if (!cfg) return;
        if (typeof cfg.volume === 'number') el.volume = cfg.volume;
        if (typeof cfg.loop === 'boolean') el.loop = cfg.loop;
        if (cfg.autoplay) {
            safePlay(el);
        }
    });

    const muteBtn = document.getElementById('mute-btn');
    if (muteBtn) {
        muteBtn.addEventListener('click', () => {
            isMuted = !isMuted;
            Object.values(audioMap).forEach(el => {
                if (el) el.muted = isMuted;
            });
            Object.keys(gaplessLoops).forEach((key) => {
                const entry = gaplessLoops[key];
                if (entry && entry.gain) entry.gain.gain.value = isMuted ? 0 : entry.volume;
                if (!isMuted && entry && entry.wanted) startGaplessLoop(key);
            });
            muteBtn.textContent = isMuted ? '🔇' : '🔊';
        });
    }

    // 循环音轨提前解码，进场景时就不用等
    const vol = (key, fallback) => {
        const cfg = AUDIO_CONFIGS[key];
        return (cfg && typeof cfg.volume === 'number') ? cfg.volume : fallback;
    };
    prepareGaplessLoop('showerSfx', AUDIO_SOURCES.showerSfx, vol('showerSfx', 0.5));
    prepareGaplessLoop('birdsChirpingSfx', AUDIO_SOURCES.birdsChirpingSfx, vol('birdsChirpingSfx', 0.28));
}

// --- 无缝循环（Web Audio）---
// MP3 解码后开头会带一段编码延迟的纯静音（这个文件是 46ms），用 <audio loop> 循环时
// 接缝处会听到一小段空白。这里用 Web Audio 解码，掐掉首尾静音，再用样本级循环播放。
var audioCtx = null;
var gaplessLoops = {};

function getAudioCtx() {
    if (!audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return null;
        try { audioCtx = new Ctx(); } catch (_) { return null; }
    }
    return audioCtx;
}

// 掐掉首尾低于阈值的静音，并在两端加 5ms 淡入淡出，避免接缝爆音
function trimSilentEnds(buffer, threshold) {
    const ctx = getAudioCtx();
    if (!ctx) return buffer;
    const chs = [];
    for (let c = 0; c < buffer.numberOfChannels; c++) chs.push(buffer.getChannelData(c));
    const len = buffer.length;
    let start = 0;
    let end = len - 1;
    const loud = (i) => chs.some((d) => Math.abs(d[i]) > threshold);
    while (start < len && !loud(start)) start++;
    while (end > start && !loud(end)) end--;
    if (start >= end) return buffer;
    const newLen = end - start + 1;
    if (newLen === len) return buffer;

    const out = ctx.createBuffer(buffer.numberOfChannels, newLen, buffer.sampleRate);
    const fade = Math.min(Math.floor(buffer.sampleRate * 0.005), Math.floor(newLen / 4));
    for (let c = 0; c < chs.length; c++) {
        const src = chs[c].subarray(start, end + 1);
        const dst = out.getChannelData(c);
        dst.set(src);
        for (let i = 0; i < fade; i++) {
            const g = i / fade;
            dst[i] *= g;
            dst[newLen - 1 - i] *= g;
        }
    }
    return out;
}

function prepareGaplessLoop(key, url, volume) {
    if (gaplessLoops[key]) return gaplessLoops[key];
    const ctx = getAudioCtx();
    if (!ctx || !url) return null;
    const entry = { ready: false, buffer: null, volume, source: null, gain: null };
    gaplessLoops[key] = entry;
    fetch(url)
        .then((r) => r.arrayBuffer())
        .then((buf) => ctx.decodeAudioData(buf))
        .then((decoded) => {
            entry.buffer = trimSilentEnds(decoded, 0.004);
            entry.ready = true;
            // 解码完成时如果这一段正在播，就无缝接上
            if (entry.wanted) startGaplessLoop(key);
        })
        .catch((err) => {
            console.warn('[audio] 循环音轨准备失败，退回普通播放:', err);
            delete gaplessLoops[key];
        });
    return entry;
}

function startGaplessLoop(key) {
    const entry = gaplessLoops[key];
    if (!entry) return false;
    entry.wanted = true;
    if (!entry.ready) return false;
    const ctx = getAudioCtx();
    if (!ctx) return false;
    if (ctx.state === 'suspended') ctx.resume();
    if (entry.source) return true;
    const gain = ctx.createGain();
    gain.gain.value = isMuted ? 0 : entry.volume;
    const src = ctx.createBufferSource();
    src.buffer = entry.buffer;
    src.loop = true;
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start();
    entry.source = src;
    entry.gain = gain;
    return true;
}

function stopGaplessLoop(key) {
    const entry = gaplessLoops[key];
    if (!entry) return;
    entry.wanted = false;
    if (!entry.source) return;
    try { entry.source.stop(); } catch (_) {}
    try { entry.source.disconnect(); } catch (_) {}
    if (entry.gain) {
        try { entry.gain.disconnect(); } catch (_) {}
    }
    entry.source = null;
    entry.gain = null;
}

// 浴室水声：优先无缝循环，失败则退回 <audio> 元素
function startShowerAudio() {
    const entry = gaplessLoops['showerSfx'];
    if (entry) {
        entry.wanted = true;
        startGaplessLoop('showerSfx');   // 静音时以 0 音量继续跑，取消静音即时恢复
        return;
    }
    if (isMuted) return;
    if (showerSfx) playSfx(showerSfx);
}

function stopShowerAudio() {
    stopGaplessLoop('showerSfx');
    if (showerSfx) {
        showerSfx.pause();
        showerSfx.currentTime = 0;
    }
}

// 卧室鸟叫：同样走无缝循环
function startBirdsAudio() {
    const entry = gaplessLoops['birdsChirpingSfx'];
    if (entry) {
        entry.wanted = true;
        startGaplessLoop('birdsChirpingSfx');
        return;
    }
    if (isMuted) return;
    if (birdsChirpingSfx) playSfx(birdsChirpingSfx);
}

function stopBirdsAudio() {
    stopGaplessLoop('birdsChirpingSfx');
    if (birdsChirpingSfx) {
        birdsChirpingSfx.pause();
        birdsChirpingSfx.currentTime = 0;
    }
}

// 第一次点卧室的门，侦探 BGM 起播，之后一直循环
function initBedroomDoorBgmTrigger() {
    const btn = document.getElementById('doorToHallwayFromBedroom');
    if (!btn) return;
    btn.addEventListener('click', () => ensureDetectiveBgm());
}

// 浏览器要求先有用户交互才允许出声：第一次点击时补播当前场景的循环音
function initAudioUnlockRetry() {
    const retry = () => {
        if (gameState.flags.audioUnlockRetried) return;
        gameState.flags.audioUnlockRetried = true;
        const active = document.querySelector('.scene.active');
        if (isMuted || !active) return;
        if (active.id === 'scene-bedroom') startBirdsAudio();
        if (active.id === 'scene-hallway') startShowerAudio();
    };
    document.addEventListener('pointerdown', retry, { once: true });
}

function initDoorAudioForNavButtons() {
    const delayMs = (AUDIO_CONFIGS.footStepsSfx && typeof AUDIO_CONFIGS.footStepsSfx.delayMs === 'number')
        ? AUDIO_CONFIGS.footStepsSfx.delayMs : 1000;

    document.querySelectorAll('.nav-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            playSfx(doorOpenSfx);
            setTimeout(() => playSfx(footStepsSfx), delayMs);
        });
    });
}
