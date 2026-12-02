// sceneManager.js —— 场景管理模块
// 场景切换、背景过渡、定位、醒来效果、intro、通关
// 使用 var 暴露到全局作用域

// --- 场景相关全局变量 ---
var finalLoopCleanup = null;
var introPhase = true;
var introRippleCycles = 0;
var introGiftShown = false;
var startDot, introRippleLoader;

// --- 礼物模糊效果 ---
function setGiftBlur(step) {
    if (!overlayImage) return;
    const idx = Math.min(Math.max(step, 0), GIFT_BLUR_LEVELS.length - 1);
    overlayImage.style.transition = overlayImage.style.transition || 'filter 0.8s ease';
    overlayImage.style.filter = `blur(${GIFT_BLUR_LEVELS[idx]}px) drop-shadow(0 0 42px rgba(150,160,255,0.38))`;
}

function advanceGiftBlurState() {
    if (!gameState.flags.giftBlurActive) return;
    const nextStep = Math.min((gameState.flags.giftBlurStep || 0) + 1, GIFT_BLUR_LEVELS.length - 1);
    gameState.flags.giftBlurStep = nextStep;
    setGiftBlur(nextStep);
    if (nextStep === GIFT_BLUR_LEVELS.length - 1 && gameState.dialogueQueue.length === 0) {
        gameState.flags.giftBlurActive = false;
    }
}

// --- 礼物盒状态 ---
function updateGiftBoxState() {
    if (!giftBox) return;
    const isFinal = !!gameState.flags.livingroomFinalApplied;
    giftBox.style.zIndex = isFinal ? '13' : '0';
    giftBox.style.pointerEvents = isFinal ? 'auto' : 'none';
    if (isFinal) {
        giftBox.removeAttribute('aria-disabled');
    } else {
        giftBox.setAttribute('aria-disabled', 'true');
    }

    // 终局那张图的茶几上已经没有杂物了（只剩礼物盒），桌上这些小东西的热区要一起关掉，
    // 否则会在空气里抢点击
    ['water-bottle', 'table-books', 'cup-yellow', 'cup-blue', 'snack-box'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.style.pointerEvents = isFinal ? 'none' : 'auto';
    });
}

// --- 最终照片循环 ---
function buildFinalLoopPhotoList() {
    const explicitPhotos = Array.isArray(LIVINGROOM_CONFIG.finalLoopPhotos) ? LIVINGROOM_CONFIG.finalLoopPhotos : [];
    if (explicitPhotos.length > 0) {
        return Promise.resolve(explicitPhotos);
    }

    const folder = typeof LIVINGROOM_CONFIG.finalLoopPhotoFolder === 'string'
        ? LIVINGROOM_CONFIG.finalLoopPhotoFolder.replace(/\\\\/g, '/')
        : '';
    if (!folder) {
        return Promise.resolve([]);
    }

    const extension = String(LIVINGROOM_CONFIG.finalLoopPhotoExtension || 'jpg').replace(/^\\./, '').toLowerCase();
    const maxAttempts = Number.isInteger(LIVINGROOM_CONFIG.finalLoopMaxAttempt)
        ? LIVINGROOM_CONFIG.finalLoopMaxAttempt
        : 50;
    const maxConsecutiveMisses = Number.isInteger(LIVINGROOM_CONFIG.finalLoopMaxMissing)
        ? LIVINGROOM_CONFIG.finalLoopMaxMissing
        : 3;

    const photos = [];
    let index = 1;
    let missingCount = 0;

    const tryLoad = () => {
        if (index > maxAttempts || missingCount >= maxConsecutiveMisses) {
            return Promise.resolve(photos);
        }

        const url = `${folder}/${index}.${extension}`;
        return new Promise(resolve => {
            const img = new Image();
            let finished = false;
            const cleanup = () => {
                if (finished) return;
                finished = true;
                img.onload = null;
                img.onerror = null;
            };
            img.onload = () => {
                cleanup();
                photos.push(url);
                missingCount = 0;
                index += 1;
                resolve(tryLoad());
            };
            img.onerror = () => {
                cleanup();
                missingCount += 1;
                index += 1;
                resolve(tryLoad());
            };
            img.src = url;
        });
    };

    return tryLoad();
}

async function playFinalLoopPhotos() {
    const photos = await buildFinalLoopPhotoList();
    const displayTime = LIVINGROOM_CONFIG.finalPhotoDisplayTime || 3000;
    if (!photos || photos.length === 0) return;

    const photoContainer = document.createElement('div');
    photoContainer.id = 'final-loop-container';
    document.body.appendChild(photoContainer);

    const photoInner = document.createElement('div');
    photoInner.className = 'final-loop-inner';
    photoContainer.appendChild(photoInner);

    const imgs = [document.createElement('img'), document.createElement('img')];
    imgs.forEach(img => {
        img.className = 'final-loop-photo';
        img.style.opacity = '0';
        photoInner.appendChild(img);
    });

    const gameContainer = document.getElementById('game-container');
    document.body.classList.add('final-loop-active');
    const timeoutIds = [];
    let active = true;
    let finalClickHandler = null;
    let finalEscHandler = null;

    const createTimeout = (handler, delay) => {
        const id = window.setTimeout(handler, delay);
        timeoutIds.push(id);
        return id;
    };

    const cleanupLoop = () => {
        if (!active) return;
        active = false;
        timeoutIds.forEach(clearTimeout);
        timeoutIds.length = 0;
        try {
            if (finalClickHandler) photoContainer.removeEventListener('click', finalClickHandler);
        } catch (e) {}
        try {
            if (finalEscHandler) document.removeEventListener('keydown', finalEscHandler);
        } catch (e) {}
        if (photoContainer.parentElement) {
            photoContainer.remove();
        }
        document.body.classList.remove('final-loop-active');
        if (finalLoopCleanup === cleanupLoop) {
            finalLoopCleanup = null;
        }
    };

    finalLoopCleanup = cleanupLoop;

    const crossfade = (nextImg, prevImg) => {
        if (!active) return;
        nextImg.style.opacity = '1';
        prevImg.style.opacity = '0';
    };

    const showPhoto = (index) => {
        if (!active) return;
        const slot = index % 2;
        const nextImg = imgs[slot];
        const prevImg = imgs[1 - slot];

        nextImg.style.zIndex = '2';
        prevImg.style.zIndex = '1';
        nextImg.style.opacity = '0';
        nextImg.src = photos[index];

        const startTransition = () => {
            if (!active) return;
            createTimeout(() => crossfade(nextImg, prevImg), 50);
        };

        if (nextImg.complete && nextImg.naturalWidth > 0) {
            startTransition();
        } else {
            nextImg.onload = startTransition;
            nextImg.onerror = startTransition;
        }

        if (index + 1 < photos.length) {
            createTimeout(() => showPhoto(index + 1), displayTime);
        } else {
            finalClickHandler = () => {
                if (!active) return;
                nextImg.style.opacity = '0';
                createTimeout(() => cleanupLoop(), 500);
            };
            photoContainer.addEventListener('click', finalClickHandler);

            finalEscHandler = (e) => {
                if (e.key === 'Escape') {
                    cleanupLoop();
                }
            };
            document.addEventListener('keydown', finalEscHandler);
        }
    };

    showPhoto(0);
}

// --- 通关 ---
function applyFinalVictory() {
    const livingCfg = SCENE_CONFIGS['livingroom'];
    if (livingCfg) {
        gameState.flags.livingroomFinalApplied = true;
        if (livingCfg.backgroundFinal) {
            if (livingCfg.background && typeof livingCfg.background === 'object') {
                livingCfg.background.value = livingCfg.backgroundFinal;
            } else {
                livingCfg.background = { type: 'image', value: livingCfg.backgroundFinal };
            }
        }
    }
    updateGiftBoxState();
    goToScene('livingroom');
    try {
        transitionSceneBackground('livingroom', livingCfg && livingCfg.backgroundFinal ? livingCfg.backgroundFinal : undefined, 1200);
    } catch (e) {}

    const finalLines = Array.isArray(livingCfg?.finalDialogueLines) && livingCfg.finalDialogueLines.length > 0
        ? livingCfg.finalDialogueLines
        : [livingCfg?.finalLine || '通关成功！'];
    const [firstLine, ...restLines] = finalLines;
    showDialogue(firstLine);
    if (restLines.length > 0) {
        gameState.dialogueQueue.push(...restLines);
    }

    playFinalBgm();
    playFinalLoopPhotos();
    gameState.flags.giftCodeSolved = true;
    gameState.flags.livingroomFinalDialogueShown = true;
}

// --- 礼物密码弹窗 ---
function showGiftCodePrompt() {
    if (gameState.flags.giftCodePromptOpen) return;
    gameState.flags.giftCodePromptOpen = true;

    const overlay = document.createElement('div');
    overlay.className = 'code-input-overlay';

    const box = document.createElement('div');
    box.className = 'choice-box code-input-box';

    const label = document.createElement('div');
    label.className = 'code-input-label';
    label.textContent = GIFT_CODE_PROMPT;

    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'code-input-field';
    input.autocomplete = 'off';
    input.maxLength = 8;

    const actions = document.createElement('div');
    actions.className = 'choice-actions';

    const okBtn = document.createElement('button');
    okBtn.textContent = '确认';
    const cancelBtn = document.createElement('button');
    cancelBtn.textContent = '取消';

    actions.appendChild(okBtn);
    actions.appendChild(cancelBtn);
    box.appendChild(label);
    box.appendChild(input);
    box.appendChild(actions);
    overlay.appendChild(box);
    document.body.appendChild(overlay);

    const closePrompt = () => {
        overlay.remove();
        gameState.flags.giftCodePromptOpen = false;
    };

    const handleOk = () => {
        const val = (input.value || '').trim();
        if (val === GIFT_CODE_ANSWER) {
            gameState.flags.giftCodeSolved = true;
            closePrompt();
            const finalLines = LIVINGROOM_CONFIG.finalDialogueLines || ['通关成功'];
            if (Array.isArray(finalLines) && finalLines.length > 0) {
                const [first, ...rest] = finalLines;
                showDialogue(first);
                if (rest.length > 0) {
                    gameState.dialogueQueue.push(...rest);
                }
            } else {
                showDialogue('通关成功');
            }
            playFinalBgm();
            playFinalLoopPhotos();
        } else {
            input.value = '';
            input.focus();
        }
    };

    okBtn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); handleOk(); });
    cancelBtn.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); closePrompt(); });
    overlay.addEventListener('click', (e) => {
        if (e.target === overlay) {
            e.preventDefault();
            e.stopPropagation();
            closePrompt();
        }
    });
    input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            handleOk();
        }
        if (e.key === 'Escape') {
            e.preventDefault();
            closePrompt();
        }
    });

    setTimeout(() => input.focus(), 0);
}

// --- 通关后客厅对话 ---
function handleLivingroomFinalDialogue() {
    const active = document.querySelector('.scene.active');
    const isLivingroomActive = active && active.id === 'scene-livingroom';
    if (gameState.flags.livingroomFinalApplied && !gameState.flags.livingroomFinalDialogueShown && isLivingroomActive) {
        setTimeout(() => {
            showDialogue(LIVINGROOM_FINAL_LINE);
        }, 0);
        gameState.flags.livingroomFinalDialogueShown = true;
    }
}

function checkLivingroomFinalBackground() {
    const livingCfg = SCENE_CONFIGS['livingroom'];
    if (!livingCfg || !livingCfg.backgroundFinal) return;
    if (gameState.flags.livingroomFinalApplied) return;

    const allItemsFound = foundKeyItems.length >= KEY_ITEMS.length;
    const sojuOpened = !!gameState.flags.sojuOpened;
    const photoFrameFixed = !!gameState.flags.photoFrameFinished;
    if (!(allItemsFound && sojuOpened && photoFrameFixed)) return;

    gameState.flags.livingroomFinalApplied = true;
    livingCfg.background.value = livingCfg.backgroundFinal;

    const active = document.querySelector('.scene.active');
    const isLivingroomActive = active && active.id === 'scene-livingroom';
    if (isLivingroomActive) {
        transitionSceneBackground('livingroom', livingCfg.backgroundFinal, 1200);
    }

    updateGiftBoxState();
}

// --- 初始状态 ---
function applyInitialState() {
    if (Array.isArray(INITIAL_STATE.inventory)) {
        gameState.inventory = [...INITIAL_STATE.inventory];
    }
    if (INITIAL_STATE.flags && typeof INITIAL_STATE.flags === 'object') {
        gameState.flags = { ...INITIAL_STATE.flags };
    }
    if (INITIAL_STATE.visitedScenes && typeof INITIAL_STATE.visitedScenes === 'object') {
        gameState.visitedScenes = { ...INITIAL_STATE.visitedScenes };
    }
}

// --- 场景背景 ---
function applySceneBackground(sceneId, target) {
    if (!target) return;
    const sceneConfig = SCENE_CONFIGS[sceneId];
    const background = sceneConfig ? sceneConfig.background : null;
    if (!background) return;

    if (background.type === 'image') {
        target.style.backgroundImage = `url('${background.value}')`;
        target.style.backgroundSize = background.size || 'contain';
        target.style.backgroundPosition = background.position || 'center';
        target.style.backgroundRepeat = background.repeat || 'no-repeat';
    } else if (background.type === 'color') {
        target.style.backgroundImage = '';
        target.style.backgroundColor = background.value || '';
    }
}

function transitionSceneBackground(sceneId, newBgUrl, duration = 1000) {
    const sceneEl = document.getElementById(`scene-${sceneId}`);
    const sceneCfg = SCENE_CONFIGS[sceneId];

    if (!sceneCfg || !sceneCfg.background) return;

    if (!sceneEl) {
        sceneCfg.background.value = newBgUrl;
        return;
    }

    const bgCfg = sceneCfg.background;
    const transitionLayer = document.createElement('div');
    transitionLayer.style.position = 'absolute';
    transitionLayer.style.top = '0';
    transitionLayer.style.left = '0';
    transitionLayer.style.width = '100%';
    transitionLayer.style.height = '100%';
    transitionLayer.style.backgroundImage = `url('${newBgUrl}')`;
    transitionLayer.style.backgroundSize = bgCfg.size || 'contain';
    transitionLayer.style.backgroundPosition = bgCfg.position || 'center';
    transitionLayer.style.backgroundRepeat = bgCfg.repeat || 'no-repeat';
    transitionLayer.style.opacity = '0';
    transitionLayer.style.transition = `opacity ${duration}ms ease`;
    transitionLayer.style.zIndex = '0';

    sceneEl.insertBefore(transitionLayer, sceneEl.firstChild);

    void transitionLayer.offsetWidth;

    transitionLayer.style.opacity = '1';

    setTimeout(() => {
        sceneCfg.background.value = newBgUrl;
        applySceneBackground(sceneId, sceneEl);
        transitionLayer.remove();
    }, duration);
}

// --- 醒来效果 ---
// 眨眼黑幕时长与"睁开"的时间点（和 .wake-blink 的 1.8s / keyframe 30% 对齐）
var WAKE_BLINK_MS = 1800;
var WAKE_BLINK_OPEN_MS = Math.round(WAKE_BLINK_MS * 0.3);
var wakeUpSfxTimer = null;

function startWakeEffect(container, overlay, onUnblurEnd) {
    if (!container || !overlay) return;
    const activeScene = container.querySelector('.scene.active');
    // 睁眼音效必须和"画面泛白"同一刻：黑幕在动画 30% 处睁开（1.8s × 0.3 = 540ms），
    // 就是这一刻房间亮起来。所以声音压到这个时间点点，而不是 wake 一开始就播；
    // 另外从 0.55s 起播——这个 mp3 前 0.5s 只有很弱的爬坡（峰值包络前 0.5s 都不到 12%），
    // 跳掉前奏，"听到声音"的那一下才正好落在泛白上（实测泛白在 wake 后 540ms）
    wakeUpSfxTimer = setTimeout(() => {
        wakeUpSfxTimer = null;
        playSfxAt(wakeUpSfx, 0.55);
    }, WAKE_BLINK_OPEN_MS);
    // 梦境的主题随着睁眼化开，把房间还给鸟叫
    if (typeof fadeOutIntroMusic === 'function') fadeOutIntroMusic(3.2);
    overlay.classList.remove('hidden');
    overlay.classList.add('wake-blink');
    container.classList.add('dimmed');
    container.classList.add('waking');
    overlay.addEventListener('animationend', () => {
        overlay.remove();
    }, { once: true });
    const onWakeUnblurEnd = (e) => {
        if (e.animationName === 'wakeUnblur') {
            container.classList.remove('waking');
            if (typeof onUnblurEnd === 'function') onUnblurEnd();
        }
    };

    if (activeScene) {
        activeScene.addEventListener('animationend', onWakeUnblurEnd, { once: true });
    } else {
        container.addEventListener('animationend', onWakeUnblurEnd, { once: true });
    }
}

// --- 16:9 自适应 ---
function maintainAspectRatio() {
    const container = document.getElementById('game-container');
    if (!container) return;

    const targetRatio = 16 / 9;
    const winW = window.innerWidth;
    const winH = window.innerHeight;
    const winRatio = winW / winH;

    let w, h;
    if (winRatio > targetRatio) {
        h = winH;
        w = h * targetRatio;
    } else {
        w = winW;
        h = w / targetRatio;
    }

    container.style.width = `${w}px`;
    container.style.height = `${h}px`;
    container.style.position = 'absolute';
    container.style.top = '50%';
    container.style.left = '50%';
    container.style.transform = 'translate(-50%, -50%)';
}

// --- 物品定位 ---
function updatePositions() {
    document.querySelectorAll('.debug-info').forEach(d => d.remove());

    const currentScene = document.querySelector('.scene.active');
    if (!currentScene) return;

    const container = document.getElementById('game-container');
    if (!container) return;
    const containerWidth = container.clientWidth;
    const containerHeight = container.clientHeight;

    Object.keys(OBJECT_CONFIGS).forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;

        const config = OBJECT_CONFIGS[id];
        const topPercent = parseFloat(config.top) / 100;
        const leftPercent = parseFloat(config.left) / 100;
        const newTop = topPercent * containerHeight;
        const newLeft = leftPercent * containerWidth;
        el.style.top = `${topPercent * 100}%`;
        el.style.left = `${leftPercent * 100}%`;

        const rotation = config.rotation;
        const transformParts = ['translate(-50%, -50%)'];
        if (rotation !== undefined && rotation !== null && rotation !== '') {
            const rot = typeof rotation === 'number' ? `${rotation}deg` : `${rotation}`;
            transformParts.push(`rotate(${rot})`);
        }
        el.style.transform = transformParts.join(' ');

        const paddingParts = config.padding.split(' ');
        const paddingTopPercent = parseFloat(paddingParts[0]) / 100;
        const paddingRightPercent = parseFloat(paddingParts[1] || paddingParts[0]) / 100;
        const paddingTop = paddingTopPercent * containerHeight;
        const paddingRight = paddingRightPercent * containerWidth;
        el.style.padding = config.padding;

        const isHint = el.classList.contains('nav-hint');
        if (!isHint) {
            const originalLabel = el.dataset.originalText || el.textContent.split('\\n')[0];
            el.dataset.originalText = originalLabel;
            el.textContent = '';
            el.setAttribute('aria-label', originalLabel);

            if (el.closest('.scene') === currentScene) {
                const debugInfo = document.createElement('div');
                debugInfo.className = 'debug-info';
                debugInfo.innerHTML = `<small>@${originalLabel}</small>`;
                debugInfo.style.top = `${newTop}px`;
                debugInfo.style.left = `${newLeft + el.offsetWidth / 2 + 5}px`;
                container.appendChild(debugInfo);
            }
        }
    });

    applyHitPolygons();
}

// --- 悬停提示：门/通道这类隐形热区，鼠标移上去给一行文字说明是去哪 ---
function ensureHoverHint() {
    let node = document.getElementById('hover-hint');
    if (!node) {
        node = document.createElement('div');
        node.id = 'hover-hint';
        node.className = 'hidden';
        document.body.appendChild(node);
    }
    return node;
}

function moveHoverHint(ev) {
    const node = document.getElementById('hover-hint');
    if (!node || node.classList.contains('hidden')) return;
    const pad = 16;
    const r = node.getBoundingClientRect();
    let x = ev.clientX + pad;
    let y = ev.clientY + pad;
    if (x + r.width > window.innerWidth - 8) x = ev.clientX - r.width - pad;
    if (y + r.height > window.innerHeight - 8) y = ev.clientY - r.height - pad;
    node.style.left = `${Math.max(8, x)}px`;
    node.style.top = `${Math.max(8, y)}px`;
}

function showHoverHint(text, ev) {
    if (!text) return;
    const node = ensureHoverHint();
    node.textContent = text;
    node.classList.remove('hidden');
    moveHoverHint(ev);
}

function hideHoverHint() {
    const node = document.getElementById('hover-hint');
    if (node) node.classList.add('hidden');
}

// 用多边形决定物品的可点击形状：元素盒子取多边形外包框，形状由 clip-path 裁出。
// 多块区域（如盆栽）会克隆出额外的热区，点击后转发给主元素。
function applyHitPolygons() {
    const scene = document.querySelector('.scene.active');
    if (!scene) return;

    Object.keys(HIT_POLYGONS).forEach(id => {
        const el = document.getElementById(id);
        if (!el || el.closest('.scene') !== scene) return;

        const raw = HIT_POLYGONS[id];
        const parts = Array.isArray(raw) ? [raw] : (raw && raw.parts) || [];
        if (!parts.length) return;

        const all = parts.flat();
        const xs = all.map(p => p[0]);
        const ys = all.map(p => p[1]);
        const x0 = Math.min(...xs);
        const y0 = Math.min(...ys);
        const bw = Math.max(Math.max(...xs) - x0, 0.01);
        const bh = Math.max(Math.max(...ys) - y0, 0.01);

        const place = (node, poly) => {
            node.style.left = `${x0}%`;
            node.style.top = `${y0}%`;
            node.style.width = `${bw}%`;
            node.style.height = `${bh}%`;
            node.style.transform = 'none';
            node.style.padding = '0';
            node.classList.add('poly-hit');
            const clip = poly
                .map(([px, py]) => `${((px - x0) / bw * 100).toFixed(2)}% ${((py - y0) / bh * 100).toFixed(2)}%`)
                .join(', ');
            node.style.clipPath = `polygon(${clip})`;
            node.style.webkitClipPath = `polygon(${clip})`;
        };

        const label = el.dataset.originalText || el.textContent.trim();
        el.dataset.originalText = label;
        el.setAttribute('aria-label', label);
        el.textContent = '';
        place(el, parts[0]);

        // 门/通道没有画出来的形状，靠悬停文字告诉玩家点这里能去哪（只显示房间名）
        if (el.classList.contains('nav-btn') && !el.dataset.hintBound) {
            el.dataset.hintBound = '1';
            el.addEventListener('mouseenter', (ev) => showHoverHint(el.dataset.hint || el.dataset.originalText || '', ev));
            el.addEventListener('mousemove', moveHoverHint);
            el.addEventListener('mouseleave', hideHoverHint);
            el.addEventListener('click', hideHoverHint);
        }

        el.querySelectorAll('.hit-part').forEach(n => n.remove());
        // 附加热区是兄弟节点，必须按 data-for 清除，否则每次布局都会重复叠加
        el.parentNode.querySelectorAll(`.hit-part[data-for="${id}"]`).forEach(n => n.remove());
        parts.slice(1).forEach(poly => {
            const extra = document.createElement('div');
            extra.className = 'interactive-obj poly-hit hit-part';
            extra.dataset.for = id;
            extra.setAttribute('aria-hidden', 'true');
            place(extra, poly);
            extra.addEventListener('click', () => el.click());
            el.parentNode.insertBefore(extra, el.nextSibling);
        });
    });
}

// --- Intro 场景 ---
function startIntroExitEffects() {
    if (gameState.flags.introExitStarted) return;
    gameState.flags.introExitStarted = true;
    // 梦醒音效不在这里播：放到真正睁眼那一刻（startWakeEffect），否则声音会比画面早好几秒
    document.body.classList.add('fade-out');
}

function handleIntroComplete() {
    if (!introPhase) return;
    document.body.classList.remove('dream-lines');
    if (imageOverlay) {
        imageOverlay.classList.add('hidden');
    }
    document.body.classList.remove('image-open');
    if (overlayImage) overlayImage.src = '';

    if (!ENABLE_WAKE_EFFECT) {
        const overlay = document.getElementById('wake-overlay');
        if (overlay) overlay.classList.add('hidden');
    }

    startIntroExitEffects();
    setTimeout(() => {
        document.body.classList.remove('fade-out');
        // 玩家在这段时间内若已自行切换场景，不能把他拉回卧室
        const activeScene = document.querySelector('.scene.active');
        if (!activeScene || activeScene.id === `scene-${START_SCENE}`) {
            goToScene(INTRO_END_SCENE);
        }
        const container = document.getElementById('game-container');
        if (container) container.classList.add('dimmed');
        const overlay = document.getElementById('wake-overlay');
        if (ENABLE_WAKE_EFFECT && container && overlay) {
            startWakeEffect(container, overlay);
        }
        fadeInCoreUIControls();
    }, 2200); // 与 2s 的淡出衔接，黑场不再空等 4 秒

    introPhase = false;
}

function handleLivingroomEntryExtras() {
    updateGiftBoxState();
    if (gameState.flags.livingroomFinalApplied && !gameState.flags.livingroomFinalDialogueShown) {
        showDialogue(LIVINGROOM_FINAL_LINE);
        gameState.flags.livingroomFinalDialogueShown = true;
    }
}

// --- 场景切换 ---
function goToScene(sceneId) {
    hideHoverHint();
    gameState.currentSpeakerId = null;
    if (sceneId !== 'intro' && typeof stopIntroBeatLoop === 'function') stopIntroBeatLoop();
    document.querySelectorAll('.scene').forEach(s => s.classList.remove('active'));
    const target = document.getElementById(`scene-${sceneId}`);
    if (target) target.classList.add('active');

    if (sceneId === 'hallway') {
        startShowerAudio();
        ensureDetectiveBgm();
    } else {
        stopShowerAudio();
    }

    if (sceneId === 'bedroom') {
        startBirdsAudio();
    } else {
        stopBirdsAudio();
    }

    const sceneConfig = SCENE_CONFIGS[sceneId];
    if (sceneConfig && sceneConfig.onEnterDialogue && !gameState.visitedScenes[sceneId]) {
        const enterDialogue = sceneConfig.onEnterDialogue;
        if (Array.isArray(enterDialogue)) {
            const [first, ...rest] = enterDialogue.filter(Boolean);
            if (first) {
                showDialogue(first);
                rest.forEach(line => gameState.dialogueQueue.push(line));
            }
        } else {
            showDialogue(enterDialogue);
        }
    }

    if (target) {
        applySceneBackground(sceneId, target);
    }

    if (sceneId) {
        gameState.visitedScenes[sceneId] = true;
    }

    if (sceneId === 'livingroom') {
        handleLivingroomEntryExtras();
    }

    updatePositions();
}

function initPositions() {
    maintainAspectRatio();
    updatePositions();
    window.addEventListener('resize', () => {
        maintainAspectRatio();
        updatePositions();
    });
}

// --- Intro 涟漪与点击 ---
function setupIntroRippleStates() {
    if (!introRippleLoader) return;

    introRippleLoader.style.animation = '';
    introRippleLoader.style.opacity = '';
    if (startDot) {
        startDot.style.animation = '';
        startDot.style.opacity = '';
    }

    const applyState = (options = {}) => {
        const {
            duration = '7s',
            delayStep = '2s',
            countClass = 'count-3'
        } = options;
        introRippleLoader.style.setProperty('--ripple-duration', duration);
        introRippleLoader.style.setProperty('--ripple-delay-step', delayStep);
        introRippleLoader.classList.remove('count-1', 'count-2', 'count-3', 'count-4');
        if (countClass) introRippleLoader.classList.add(countClass);
    };

    applyState({ duration: '5s', delayStep: '1s', countClass: 'count-3' });
    introRippleCycles = 0;
    introGiftShown = false;
}

// 涟漪阶段的**上限**（毫秒）。真正什么时候收尾看开场音频什么时候放完，
// 见 introRippleUntilMs()：音频一结束就跟着收，不留"哑铃时间"。
// 涟漪段多长：最后一个击点在 5.76s，之后 clickDot 只剩安静尾音，
// 所以 7s 收尾（比音频 8.8s 短，别让玩家瞪着不动的光点等没声音的尾巴）
var INTRO_RIPPLE_MS = 7000;
// 兜底的硬截止：拿不到音频时长（没加载出来/解码失败）时才用它
var INTRO_RIPPLE_MAX_MS = 15000;
// 比音频提前一点收尾，让最后一圈涟漪跟着尾音一起淡出去
var INTRO_AUDIO_TAIL_MS = 350;

var introBeatRaf = null;
var introBeatStart = 0;
var introEma = 0;
var introLastRingAt = 0;
var introBeatCount = 0;
var introBeatIndex = 0;   // 已经放到第几个击点（INTRO_BEATS_MS 的游标）

// 开场这八秒到底在响什么：点光点时放的是 clickDot_SFX（梦醒主题，8.2s），
// 不是侦探 BGM —— 那个留给第一次进走廊。
//
// 涟漪按音频里**实测的击点**出，不再用 900ms 定时器拍脑袋：
// 对 clickDot_SFX.mp3 做高频谱通量起音检测，得到六个击点（毫秒，相对音频开头），
// 括号里是那一击的响度，用来决定圈扩多远。
//   0.30s(0.20)  1.22s(0.17)  1.96s(0.14)  2.93s(0.27)  4.04(0.30)  5.76s(0.17)
// 换掉这段音频的话，这组数字要重新测（scripts 里没有，是一次性 ffmpeg + 谱通量分析）。
var INTRO_BEATS_MS = [300, 1220, 1960, 2930, 4040, 5760];
var INTRO_BEATS_LEVEL = [0.20, 0.17, 0.14, 0.27, 0.30, 0.17];
function getIntroAudioLenMs() {
    if (typeof clickDotSfx === 'undefined' || !clickDotSfx) return 0;
    const d = clickDotSfx.duration;
    if (!isFinite(d) || d <= 0.5) return 0;
    return d * 1000;
}

// 涟漪阶段持续多久：音频还没完就按音频走（减去尾音余量），
// 音频比 13s 还长（或压根没有）才回落到 INTRO_RIPPLE_MS。
function introRippleUntilMs() {
    const len = getIntroAudioLenMs();
    if (!len) return INTRO_RIPPLE_MS;
    return Math.min(INTRO_RIPPLE_MS, len - INTRO_AUDIO_TAIL_MS);
}

function stopIntroBeatLoop() {
    if (introBeatRaf) {
        cancelAnimationFrame(introBeatRaf);
        introBeatRaf = null;
    }
}

// 出一圈涟漪：强度决定它扩得多远、描边多粗、活多久
function spawnBeatRipple(strength) {
    if (!introRippleLoader) return;
    const rings = introRippleLoader.querySelectorAll('.beat-ripple');
    if (rings.length > 32) rings[0].remove();
    const s = Math.max(0.15, Math.min(1, strength));
    const ring = document.createElement('div');
    ring.className = 'beat-ripple';
    ring.style.setProperty('--strength', s.toFixed(3));
    ring.style.setProperty('--beat-ring-duration', (2.9 - 1.1 * s).toFixed(2) + 's');
    ring.addEventListener('animationend', () => ring.remove(), { once: true });
    introRippleLoader.appendChild(ring);
}

// 每帧读一次音乐的响度：光点跟着呼吸，响度跳起来就放一圈涟漪
function tickIntroMusic() {
    introBeatRaf = null;
    if (introGiftShown || !introPhase) return;

    const now = performance.now();
    const t = now - introBeatStart;
    const level = (typeof getIntroMusicLevel === 'function') ? getIntroMusicLevel() : 0;
    const musicOn = (typeof isIntroMusicPlaying === 'function') ? isIntroMusicPlaying() : false;

    // 星芒跟着击点呼吸：不再整块放大，改成把 --k 交给 CSS 去拉长星芒、撑开光晕
    if (startDot) {
        // 有音乐时用响度；静音开场时用上一击衰减的曲线，别让这一段变成死黑
        const k = musicOn
            ? Math.min(1, level * 12)
            : Math.pow(1 - Math.min(1, (now - introLastRingAt) / 900), 2) * 0.85;
        startDot.style.setProperty('--k', k.toFixed(3));
        // 黑幕整体跟着音乐呼吸
        const introSceneEl = document.getElementById('scene-intro');
        if (introSceneEl) introSceneEl.style.setProperty('--beat', k.toFixed(3));
    }

    // 音频一放完就不再出圈了：涟漪必须跟音乐一起停（t 是从点击算起的毫秒）
    const rippleUntil = introRippleUntilMs();
    const audioStillOn = t < rippleUntil + INTRO_AUDIO_TAIL_MS;

    // 起拍：按音频实测的击点出圈，一击一圈，不多不少
    const audioLen = getIntroAudioLenMs();
    let isBeat = false;
    let beatStrength = 0.42;

    if (audioLen > 0) {
        while (introBeatIndex < INTRO_BEATS_MS.length && t >= INTRO_BEATS_MS[introBeatIndex]) {
            const idx = introBeatIndex++;
            if (audioStillOn) {
                isBeat = true;
                // 响度映射到 0.35~0.85 的强度：小声的击点圈小、活得短
                beatStrength = 0.35 + Math.min(0.5, INTRO_BEATS_LEVEL[idx] * 1.7);
            }
        }
    } else if (audioStillOn && t > 1200 && now - introLastRingAt > 900) {
        // 拿不到音频长度（没加载出来）时才退回固定心跳
        isBeat = true;
    }

    // 有 BGM 时（ENABLE_INTRO_MUSIC 打开）仍按实时响度补一层
    if (musicOn) {
        const ratio = level / Math.max(introEma, 0.004);
        if (ratio > 1.18 && level > 0.012 && now - introLastRingAt > 320) {
            isBeat = true;
            beatStrength = 0.3 + Math.min(1, (ratio - 1.18) * 0.9) * 0.45 + Math.min(0.4, level * 6);
        }
        introEma = introEma === 0 ? level : introEma * 0.86 + level * 0.14;
    }

    if (isBeat) {
        introLastRingAt = now;
        introBeatCount += 1;
        spawnBeatRipple(beatStrength);
    }

    // 到点了，并且踩在拍子上再收，别在乐句中间断开；
    // 音频已经放完（或超时）就先收，最多再多等 900ms 等一个拍点
    const due = t >= rippleUntil;
    const hardStop = t >= Math.min(rippleUntil + 900, INTRO_RIPPLE_MAX_MS);
    // 击点已经全部出完、后面不会再有拍子时，到点就走，不用干等那 900ms 对齐窗口
    const noMoreBeats = audioLen > 0 && introBeatIndex >= INTRO_BEATS_MS.length;
    if (hardStop || (due && (isBeat || noMoreBeats))) {
        transitionIntroToGift();
        return;
    }
    introBeatRaf = requestAnimationFrame(tickIntroMusic);
}

// 涟漪配色主题：只写 body 的 data 属性，颜色全部在 CSS 变量里
function applyIntroRippleTheme(theme) {
    document.body.dataset.ripple = theme === 'warm' ? 'warm' : 'moon';
}

function transitionIntroToGift() {
    if (introGiftShown) return;
    introGiftShown = true;
    stopIntroBeatLoop();

    // 涟漪晚 300ms 再淡：让最后一次心跳的圈先走完，节奏不在半空中被掐掉
    if (introRippleLoader) {
        introRippleLoader.style.transition = 'opacity 0.9s ease 0.3s';
        introRippleLoader.style.opacity = '0';
    }
    // 星芒退场交给 CSS 的两段式 keyframes（先吸气再膨胀），不再用 inline transition
    if (startDot) {
        startDot.style.animation = '';
        startDot.classList.add('exiting');
    }
    const bloom = document.getElementById('intro-bloom');
    if (bloom) {
        bloom.classList.remove('burst');
        void bloom.offsetWidth;   // 强制重排，连点也能重新触发
        bloom.classList.add('burst');
    }

    // 700ms：星芒已经撑开、白闪还在发光，礼物图从光里淡出来（2s 淡入），
    // 和星芒的尾巴交叉过渡，不留纯黑的那一两帧
    setTimeout(() => { revealIntroGift(); }, 700);
}

function handleStartDotClick() {
    if (!introRippleLoader) {
        revealIntroGift();
        return;
    }
    if (introBeatRaf || introGiftShown) return;   // 连点不要起两条循环

    playSfx(clickDotSfx);

    // 静态脉动环退场，改成由音乐驱动的节拍环
    introRippleLoader.querySelectorAll(':scope > div').forEach((d) => { d.style.display = 'none'; });
    introRippleLoader.style.opacity = '1';
    introRippleLoader.classList.remove('count-1', 'count-2', 'count-3', 'count-4');

    // 必须在这个点击手势里起播，否则会被自动播放策略拦掉
    if (ENABLE_INTRO_MUSIC && typeof startIntroMusic === 'function') startIntroMusic();

    if (startDot) startDot.style.animation = 'none';

    introBeatStart = performance.now();
    introEma = 0;
    introLastRingAt = 0;
    introBeatCount = 0;
    introBeatIndex = 0;
    introGiftShown = false;
    introBeatRaf = requestAnimationFrame(tickIntroMusic);
}

function revealIntroGift() {
    stopIntroBeatLoop();
    if (startDotSfx) { startDotSfx.pause(); startDotSfx.currentTime = 0; }
    const giftSrc = IMAGE_SOURCES['gift'];
    const introCfg = SCENE_CONFIGS['intro'] || {};
    const giftLines = Array.isArray(introCfg.giftLines) ? introCfg.giftLines : [];

    gameState.flags.giftSequenceActive = true;
    gameState.flags.giftFadeOutStarted = false;
    gameState.flags.giftBlurActive = true;
    gameState.flags.giftBlurStep = 0;
    document.body.classList.add('dream-lines');   // 梦话改成居中大字

    if (giftSrc) {
        openImageOverlay(giftSrc, { fadeIn: true });
        setGiftBlur(0);
    } else if (overlayImage && imageOverlay) {
        overlayImage.src = '';
        imageOverlay.classList.remove('hidden');
        document.body.classList.add('image-open');
    }

    const [firstLine, ...restLines] = giftLines;
    if (firstLine) showDialogue(firstLine);
    if (restLines.length > 0) {
        gameState.dialogueQueue.push(...restLines);
    }
}

function fadeOutIntroGift() {
    if (!introPhase || gameState.flags.giftFadeOutStarted) return false;
    gameState.flags.giftFadeOutStarted = true;
    if (startDot) startDot.remove();
    const overlay = imageOverlay;
    const dialogue = diagBox;

    startIntroExitEffects();

    const finish = () => {
        if (overlay) {
            overlay.classList.add('hidden');
            overlay.classList.remove('fade-out');
        }
        if (overlayImage) {
            overlayImage.classList.remove('gift-image');
            overlayImage.src = '';
        }
        if (dialogue) {
            dialogue.classList.add('hidden');
            dialogue.classList.remove('fade-out');
            dialogue.classList.remove('show-next');
        }
        document.body.classList.remove('image-open');
        document.body.classList.remove('dream-lines');
        gameState.flags.giftSequenceActive = false;
        gameState.flags.giftBlurActive = false;
        gameState.flags.giftBlurStep = 0;
        handleIntroComplete();
    };

    let finished = false;
    const onOverlayEnd = () => {
        if (finished) return;
        finished = true;
        finish();
    };

    if (overlay) {
        overlay.classList.remove('fade-in');
        overlay.classList.add('fade-out');
        overlay.addEventListener('animationend', onOverlayEnd, { once: true });
    }
    if (dialogue) {
        // 梦话的淡入类优先级更高，会盖住 fade-out 动画，这里要先摘掉
        dialogue.classList.remove('dream-fade-in');
        dialogue.classList.remove('dream-fade-out');
        dialogue.classList.add('fade-out');
    }

    if (!overlay) {
        setTimeout(onOverlayEnd, 700);
    }
    return true;
}

// --- UI 淡入 ---
function fadeInCoreUIControls() {
    const controls = [muteBtn, hideBtn, inventoryDisplay];
    controls.forEach(el => {
        if (el) el.classList.remove('ui-controls-fade-in');
    });
    document.body.classList.remove('ui-controls-hidden');
    controls.forEach(el => {
        if (!el) return;
        void el.offsetWidth;
        el.classList.add('ui-controls-fade-in');
    });
}

// --- z-index 交换工具 ---
function swapHierarchy(primaryEl, secondaryEl, swapped, options = {}) {
    const { primaryZ = '13', secondaryZ = '11', flagKey } = options;
    if (primaryEl) primaryEl.style.zIndex = swapped ? primaryZ : '';
    if (secondaryEl) secondaryEl.style.zIndex = swapped ? secondaryZ : '';
    if (flagKey) gameState.flags[flagKey] = swapped;
}

// --- Intro 场景初始化 ---
function initIntroScene() {
    if (!ENABLE_INTRO_SCENE) {
        introPhase = false;
        goToScene(INTRO_END_SCENE);
        const container = document.getElementById('game-container');
        if (container) container.classList.add('dimmed');
        const overlay = document.getElementById('wake-overlay');
        if (ENABLE_WAKE_EFFECT && container && overlay) {
            startWakeEffect(container, overlay);
        } else if (overlay) {
            overlay.classList.add('hidden');
        }
        fadeInCoreUIControls();
        return;
    }

    goToScene(START_SCENE);
    if (introPhase && !isMuted && startDotSfx) {
        safePlay(startDotSfx);
    }

    setupIntroRippleStates();
    applyIntroRippleTheme(INTRO_RIPPLE_THEME);
    if (startDot) {
        startDot.addEventListener('click', handleStartDotClick);
    }
    // 开场时按 R 现场切两套涟漪配色，方便对比（?ripple=warm 直接指定也行）
    document.addEventListener('keydown', (event) => {
        if (!introPhase) return;
        if (event.key !== 'r' && event.key !== 'R') return;
        const next = document.body.dataset.ripple === 'warm' ? 'moon' : 'warm';
        applyIntroRippleTheme(next);
        console.log('[intro] ripple theme →', next);
    });
}
