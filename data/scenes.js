// 数据驱动配置：场景、交互文本、物品位置
window.GAME_CONFIG = {
    startScene: 'bedroom', // intro
    introEndScene: 'bedroom',
    initialState: {
        inventory: [],
        flags: {},
        visitedScenes: {}
    },
    audio: {
        detectiveBGM: { volume: 0, loop: true, autoplay: false },
        finalBgm: { volume: 0.6, loop: false },
        clickSfx: { volume: 0.1 },
        lightSfx: { volume: 0.6 },
        startDotSfx: { volume: 0.1, loop: false },
        wakeUpSfx: { volume: 0.5 },
        doorOpenSfx: { volume: 0.3 },
        footStepsSfx: { volume: 0.6, delayMs: 1000 },
        guitarSfx: { volume: 0.3 },
        violinSfx: { volume: 0.3 },
        pianoSfx: { volume: 0.3 },
        clothRemoveSfx: { volume: 0.6 },
        showerSfx: { volume: 0.5, loop: true },
        drawerCloseSfx: { volume: 0.5 },
        drillScrewSfx: { volume: 0.5 },
        fridgeOpenSfx: { volume: 0.6 },
        fridgeCloseSfx: { volume: 0.6 },
        openBottleSfx: { volume: 0.6 },
        drinkSojuSfx: { volume: 0.6 },
        findOpenerSfx: { volume: 0.3 },
        birdsChirpingSfx: { volume: 0, loop: true },
        bookOpenSfx: { volume: 1 },
    },
    audioSources: {
        detectiveBGM: 'assets/Audio/loveDetective_BGM.m4a',
        clickSfx: 'assets/Audio/mouseClick_SFX.mp3',
        lightSfx: 'assets/Audio/lightOn_SFX.mp3',
        startDotSfx: 'assets/Audio/startDot_SFX.mp3',
        wakeUpSfx: 'assets/Audio/wakeUp_SFX.mp3',
        doorOpenSfx: 'assets/Audio/doorOpen_SFX.mp3',
        footStepsSfx: 'assets/Audio/footSteps_SFX.mp3',
        showerSfx: 'assets/Audio/shower_SFX.mp3',
        guitarSfx: 'assets/Audio/guitar_pizz_SFX.m4a',
        violinSfx: 'assets/Audio/violin_pizz_SFX.m4a',
        pianoSfx: 'assets/Audio/piano_SFX.mp3',
        clothRemoveSfx: 'assets/Audio/clothRemove_SFX.mp3',
        drawerCloseSfx: 'assets/Audio/drawerClose_SFX.mp3',
        drillScrewSfx: 'assets/Audio/drillScrew_SFX.mp3',
        fridgeOpenSfx: 'assets/Audio/fridgeOpen_SFX.mp3',
        fridgeCloseSfx: 'assets/Audio/fridgeClose_SFX.mp3',
        openBottleSfx: 'assets/Audio/openBottle_SFX.mp3',
        drinkSojuSfx: 'assets/Audio/drinkSoju.mp3',
        findOpenerSfx: 'assets/Audio/findOpener_SFX.mp3',
        clickDotSfx: 'assets/Audio/clickDot_SFX.mp3',
        birdsChirpingSfx: 'assets/Audio/birdsChirping_SFX.mp3',
        bookOpenSfx: 'assets/Audio/bookOpen_SFX.mp3',
        finalBgm: 'assets/Audio/final_BGM.mp3'
    },
    // 交互展示图片与其他独立图片的统一映射
    imageSources: {
        'couple-photo': 'assets/Picture/web/couple.webp',
        'landscape-venice-photo': 'assets/Picture/web/landscape-venice.webp',
        'sakura-photo': 'assets/Picture/web/sakura.webp',
        'startrail-photo': 'assets/Picture/web/startrail.webp',
        'sunset-photo': 'assets/Picture/web/sunset.webp',
        'swan-photo': 'assets/Picture/web/swan.webp',
        'gift': 'assets/Picture/web/gift.webp',
        'earrings': 'assets/Picture/web/earrings.webp',
        'photo-frame': 'assets/Picture/web/instax.webp',
        'electric-piano': 'assets/Picture/web/piano_key.webp',
        'soju': 'assets/Picture/web/soju.webp',
        'beer-opener': 'assets/Picture/web/bottle_opener.webp'
    },
    // 关键物品列表（发现时会记录到“找到的关键物品”）
    keyItems: [
        { id: 'earrings', name: '耳环' },
        { id: 'photo-frame', name: '相框' },
        { id: 'electric-piano', name: '钢琴琴键' },
        { id: 'soju', name: '烧酒' },
        { id: 'beer-opener', name: '啤酒起子' },
        { id: 'screwdriver', name: '螺丝刀' },
        { id: 'fridge-note', name: '冰箱字条' }
    ],
    scenes: {
        intro: {
            id: 'intro',
            background: { type: 'color', value: '#000' },
            giftLines: [
                '「我们走过的每一步，都会在时间里留下回响。」',
                '「那些曾经的选择、细微的瞬间，',
                '都会在未来悄然回应着我们。」',
                '「等你好久了，这是开启未来的宝盒......」',
                '「去吧，孩子，去寻找开启它的钥匙。」'
            ]
        },
        livingroom: {
            id: 'livingroom',
            background: {
                type: 'image',
                value: 'assets/Picture/web/livingroom_frameDown.webp',
                size: '100% 100%',
                position: 'center',
                repeat: 'no-repeat'
            },
            backgroundAfter: 'assets/Picture/web/livingroom.webp',
            backgroundFinal: 'assets/Picture/web/livingroom_giftBox.webp',
            giftCodePrompt: '🔺🟩⚪🔶',
            giftCodeAnswer: '5372',
            finalLine: '咦，茶几上的杂物怎么不见了......这个礼物盒，有点眼熟......',
            finalDialogueLines: [
                '打开礼物盒的一瞬间，所有的回忆如潮水般涌来。',
                '那些我们一起走过的每一步，每一个温暖的时刻。',
                '我想，我已经找到答案了。',
                '「恭喜你完成了这场时光之旅！」',
                '「随意逛逛吧，也许还有惊喜等着你噢~」（点击esc或任意位置退出）'
            ],
            finalLoopPhotoFolder: 'assets/Picture/web/final_loop',
            finalLoopPhotoExtension: 'webp',
            finalPhotoDisplayTime: 3000
        },
        bedroom: {
            id: 'bedroom',
            onEnterDialogue: [
                '呜…好困…',
                '做了一个奇怪的梦，好像是谁在和我说话......',
                '房间太暗了，先把灯打开吧…'
            ],
            background: {
                type: 'image',
                value: 'assets/Picture/web/bedroom_drawerOpen.webp',
                size: '100% 100%',
                position: 'center',
                repeat: 'no-repeat'
            },
            backgroundAfter: 'assets/Picture/web/bedroom.webp',
        },
        hallway: {
            id: 'hallway',
            onEnterDialogue: '走廊里通向各个房间。',
            background: {
                type: 'image',
                value: 'assets/Picture/web/hallway.webp',
                size: '100% 100%',
                position: 'center',
                repeat: 'no-repeat'
            }
        },
        study: {
            id: 'study',
            background: {
                type: 'image',
                value: 'assets/Picture/web/study_coverOn.webp',
                size: '100% 100%',
                position: 'center',
                repeat: 'no-repeat'
            },
            backgroundAfter: 'assets/Picture/web/study.webp',
        },
        
    },
    objectConfigs: {
        // livingroom
        'gift-box': { padding: '2.5%', top: '68%', left: '48.5%' },
        'aroma-candle': { padding: '1%', top: '62.5%', left: '73%', rotation: '2deg' },
        'switch-console': { padding: '2% 2.5%', top: '64%', left: '77%', rotation: '10deg' },
        'snack-box': { padding: '2% 4.5%', top: '78%', left: '47.5%'},
        'shark-plush': { padding: '3% 7%', top: '52%', left: '17%'},
        'fridge-note': { padding: '2.8% 2.5%', top: '47%', left: '42%'},
        'fridge-door': { padding: '2.8% 2.5%', top: '47%', left: '42%'},
        'tv-cabinet': { padding: '3% 12%', top: '75%', left: '77%', rotation: '20deg' },
        'photo-frame': { padding: '2.5% 4%', top: '68%', left: '83%' },
        doorToHallwayFromLivingroom: { padding: '8% 1.5%', top: '48%', left: '66%' },

        // bedroom
        wardrobe: { padding: '25% 7%', top: '50%', left: '7%' },
        'clothes-pile': { padding: '9% 9%', top: '73%', left: '26%' },
        'landscape-venice-photo': { padding: '7% 10%', top: '39%', left: '40%' },
        'vanity-table': { padding: '5% 10%', top: '68%', left: '88%' },
        'bedroom-drawer': { padding: '3% 6%', top: '70%', left: '80%' },
        'light-switch': { padding: '0.8% 0.6%', top: '48.5%', left: '17.8%' },
        doorToHallwayFromBedroom: { padding: '8% 3%', top: '39%', left: '23%' },

        // hallway
        'bathroom-door': { padding: '17% 12%', top: '52%', left: '47%' },
        'swan-photo': { padding: '8% 8%', top: '39%', left: '12%' },
        doorToLivingroomFromHallway: { padding: '47% 10%', top: '54%', left: '90%' },
        doorToBedroomFromHallway: { padding: '3%', top: '96%', left: '49%' },
        hintToBedroomFromHallway: { padding: '0', top: '95%', left: '49%' },
        doorToStudyFromHallway: { padding: '20% 3%', top: '53%', left: '26%' },

        // study
        monitor: { padding: '3% 7%', top: '58%', left: '48%' },
        'drawer-cabinet': { padding: '5% 4%', top: '75%', left: '64%' },
        violin: { padding: '6% 2%', top: '38%', left: '22%' },
        guitar: { padding: '11% 4%', top: '38%', left: '14%' },
        'electric-piano': { padding: '9% 10%', top: '78%', left: '22%' },
        bookcase: { padding: '9% 5.5%', top: '45%', left: '31%' },
        'storage-box': { padding: '2% 4%', top: '23%', left: '30%' },
        'startrail-photo': { padding: '2.4% 3%', top: '35.3%', left: '47.5%' },
        'sakura-photo': { padding: '1.5% 1.5%', top: '33.8%', left: '52.8%' },
        'sunset-photo': { padding: '1.7% 1.5%', top: '45%', left: '48.9%' },
        'couple-photo': { padding: '2.5% 2.5%', top: '43.5%', left: '53.8%' },
        'balcony-chair': { padding: '6%', top: '78%', left: '84%' },
        'bbq-grill': { padding: '3% 5%', top: '58%', left: '80%' },
        doorToHallwayFromStudy: { padding: '3%', top: '96%', left: '49%' },
        hintToHallwayFromStudy: { padding: '0', top: '95%', left: '49%' }
    },
    // 精确点击区域：坐标是相对背景图（1920×1072）的百分比。
    // 多块分离区域用 { parts: [...] }，例如盆栽 = 高盆栽 + 凳子上的小盆栽。
    // 有 hitPolygons 的物品由 clip-path 决定可点击形状，objectConfigs 里的位置对它无效。
    hitPolygons: {
        'gift-box': [[42.95,71.85], [43.46,72.04], [43.28,72.43], [43.31,73.09], [48.62,73.15], [49.2,70.55], [49.06,69.9], [48.91,69.77], [44.62,69.38], [44.33,69.83], [43.64,70.42], [43.53,70.75], [43.02,71.33]],
        'aroma-candle': [[72.13,60.07], [72.13,60.2], [71.95,60.46], [71.98,61.31], [72.17,61.37], [72.2,61.57], [72.39,61.7], [73.07,61.7], [73.15,61.83], [73.15,63.71], [72.09,63.71], [72.09,63.97], [72.57,64.3], [73.47,64.3], [73.8,63.97], [73.77,60.85], [73.69,60.72], [73.69,60.14], [73.51,60.01], [72.96,60.01], [72.93,60.14], [72.89,60.01]],
        'switch-console': [[74.6,60.01], [74.49,61.04], [74.49,64.24], [74.6,64.63], [74.96,65.08], [75.0,66.12], [77.07,67.62], [78.09,67.69], [78.12,66.77], [78.38,66.77], [78.82,67.29], [79.47,67.16], [79.47,66.84], [79.65,66.71], [79.65,62.29], [79.25,61.37], [76.23,60.26], [75.4,59.75], [74.78,59.75]],
        'snack-box': [[47.74,75.23], [47.71,76.02], [47.89,76.8], [47.89,77.9], [48.07,79.34], [50.73,79.4], [50.91,79.27], [51.45,79.27], [51.56,77.51], [51.56,76.34], [51.49,76.21], [51.45,75.69], [51.49,75.23]],
        'shark-plush': [[13.19,54.99], [13.48,55.77], [14.06,56.1], [16.71,55.84], [18.64,53.96], [18.93,54.28], [18.93,55.12], [19.73,55.38], [19.91,56.62], [20.17,56.69], [21.22,55.64], [21.58,54.15], [21.66,52.13], [22.46,51.29], [23.18,51.03], [23.44,51.8], [23.69,51.8], [24.06,50.5], [24.06,49.65], [23.47,48.82], [22.2,48.03], [20.39,47.77], [18.46,48.29], [16.6,46.2], [15.48,45.95], [15.19,46.27], [15.19,46.79], [15.88,47.9], [16.24,49.39], [16.17,50.31], [13.84,53.04], [13.27,54.09]],
        'fridge-note': [[40.81,42.96], [40.62,42.96], [40.55,43.09], [39.76,43.09], [39.72,43.15], [39.72,43.73], [39.76,43.8], [39.76,45.43], [40.3,45.43], [40.33,45.36], [40.62,45.36], [40.81,45.17], [41.03,45.17], [41.03,44.84], [40.99,44.78], [40.99,44.45], [40.95,44.38], [40.95,43.99], [40.88,43.73], [40.88,43.09]],
        'fridge-door': [[39.28,41.39], [39.24,51.29], [39.79,51.74], [41.57,51.68], [41.64,53.43], [42.48,53.04], [44.22,53.04], [44.26,41.32], [40.01,41.19]],
        'tv-cabinet': [[66.46,61.63], [90.99,73.83], [90.99,78.26], [66.46,75.64]],
        'photo-frame': [[84.78,63.26], [83.65,69.31], [83.68,70.03], [83.79,70.35], [84.01,70.35], [84.96,71.27], [85.17,71.2], [85.28,70.42], [85.43,70.09], [85.39,70.88], [85.46,71.14], [85.86,71.01], [86.05,71.27], [86.59,71.33], [86.56,70.68], [86.67,70.22], [86.34,68.47], [86.3,67.75], [86.7,65.74], [86.73,64.37], [86.59,64.24], [86.59,64.04]],
        'plant': { parts: [
                [[2.26,29.1], [1.53,37.62], [2.58,45.76], [3.67,45.76], [4.58,42.37], [6.07,45.43], [1.82,49.79], [2.18,80.76], [3.92,82.91], [4.36,89.1], [6.87,94.89], [10.28,90.27], [10.43,86.95], [9.23,85.38], [5.38,85.58], [5.2,82.53], [6.18,81.42], [6.58,83.63], [6.76,77.9], [7.63,77.31], [5.52,76.8], [6.47,73.87], [5.7,68.79], [6.61,68.21], [4.32,66.45], [6.76,66.38], [6.98,62.35], [8.79,61.57], [6.47,58.05], [8.65,57.99], [6.36,57.99], [4.32,55.19], [12.68,54.54], [14.72,51.22], [14.54,48.62], [15.66,48.03], [13.99,45.95], [13.73,43.22], [17.01,41.0], [15.04,37.16], [11.56,37.36], [10.68,33.45], [6.87,33.78], [6.65,35.92], [3.99,34.43], [3.38,31.5], [4.94,30.46]],
                [[16.53,70.29], [14.17,70.94], [13.08,73.81], [10.39,74.0], [10.54,75.04], [9.74,77.05], [8.61,77.77], [8.07,78.82], [8.14,80.44], [8.79,80.31], [9.05,81.09], [10.32,82.14], [10.14,83.76], [10.9,84.54], [10.76,89.88], [11.3,91.89], [12.17,92.35], [15.19,92.15], [16.82,91.04], [17.62,90.01], [18.02,88.77], [18.17,85.9], [17.88,83.63], [18.79,83.5], [18.57,81.42], [18.9,80.24], [19.44,79.73], [19.48,77.44], [18.82,75.56], [19.04,73.41], [16.79,72.89]]
            ] },
        'wall-tv': [[84.27,32.34], [82.99,32.47], [71.98,38.2], [72.06,56.36], [84.19,60.26]],
        'microwave': [[44.55,43.67], [44.55,47.84], [44.62,47.97], [47.67,47.97], [47.71,43.93], [47.6,43.86], [47.53,43.6], [45.68,43.54]],
        'blanket': [[27.33,69.7], [27.36,72.57], [28.96,73.68], [31.51,72.83], [31.72,73.94], [32.59,74.78], [32.92,76.15], [33.32,84.22], [33.79,85.64], [34.23,85.84], [34.56,87.41], [35.83,88.18], [36.81,86.17], [38.12,85.58], [37.72,84.41], [36.81,84.41], [36.34,83.43], [35.97,83.43], [35.76,80.18], [36.63,80.11], [36.88,76.93], [36.56,76.93], [36.41,77.64], [35.54,77.64], [35.5,74.91], [36.7,74.84], [36.81,73.87], [34.78,73.81], [34.74,72.43], [34.12,72.43], [33.4,70.81], [31.32,70.75], [31.29,70.03], [30.45,69.9], [30.27,68.98], [29.36,69.9]],
        'cloud-plush': [[27.43,47.05], [27.29,48.23], [27.29,49.52], [27.43,50.5], [27.58,50.83], [27.91,51.09], [28.09,51.74], [28.6,52.06], [28.96,52.98], [29.83,53.04], [30.56,52.65], [31.36,52.85], [31.91,52.52], [32.16,52.0], [32.19,50.63], [31.4,47.71], [30.92,47.12], [30.34,46.79], [29.83,45.82], [29.25,45.49], [28.78,45.56], [28.31,46.2], [27.69,46.53]],
        'bear-plush': [[22.93,44.65], [22.6,45.89], [22.46,47.77], [22.82,48.36], [23.73,48.82], [24.17,49.72], [23.95,51.35], [23.4,52.65], [23.36,53.56], [24.06,54.22], [25.26,54.6], [25.8,54.28], [26.74,54.41], [27.43,53.5], [28.34,54.02], [28.67,53.5], [28.78,52.98], [28.67,52.32], [27.98,51.8], [27.29,49.92], [27.18,48.16], [26.71,46.27], [25.98,45.63], [25.22,45.76], [24.67,44.45], [23.15,44.38]],
    },

    interactions: [
        // livingroom
        { id: 'aroma-candle', texts: [
            '香薰蜡烛点着，淡淡的木质香让客厅更放松。',
            '我送他的第一个礼物也是这个，当时纠结了好久。',
            '不过他好像没有很喜欢，真是个难搞的家伙。'
        ] },
        { id: 'switch-console', texts: [
            'Switch正插在底座上，Joy-Con还在充电。',
            '我们第一次一起玩的游戏好像是《双人成行》，我们的合作越来越有默契。',
            '印象最深的是暴风雪的关卡，我们在大风雪里相互搀扶着前行。'
        ] },
        { id: 'snack-box', texts: [
            '零食盒里塞满了各种小零食，有薯片、海带结，还有我最喜欢的麻酱素毛肚。',
            '晚上看剧的时候，偷偷拿出一点来吃，感觉特别治愈。',
            '家里那位总是笑我吃得太多，说我会变成小胖子......'
        ] },
        { id: 'shark-plush', texts: [
            '宜家买的鲨鱼玩偶“布罗艾”，已经被抱得有点塌塌的了，但还是很阔奈。'
        ] },
        { id: 'fridge-note', texts: [
            '冰箱门上贴着一些字条，第一张：面包和Hafer不够了，记得买哦～<auto>',
            '第二张：今晚一起看新出的《罗小黑战记3》吗？',
            '第三张：周末一起去那家的新开餐厅试试吧！',
            '第四张：可爱的小sagwa，我在冰箱里放了你最爱的葡萄烧酒，记得喝掉哦～',
            '谁是小sagwa！ヽ(｀Д´)ﾉ不过......确实有点口渴了，想喝点东西呢<stop>',
            '感觉有点口渴，想喝点饮料......看到说冰箱里有葡萄味烧酒。'
        ] },
        { id: 'fridge-door', choiceText: '是否要用猫爪爪开瓶器打开烧酒？', texts: [
            '果然有一瓶......不过，我可爱的开瓶器去哪里了？',
            '唔…好好喝呀！(★ω★）咦？瓶盖上怎么写着数字：7',
            '是否要用猫爪爪开瓶器打开烧酒？'
        ] },
        { id: 'tv-cabinet', texts: [
            '电视柜的抽屉里塞满了遥控器和说明书。',
            '电视柜的抽屉里塞满了不少东西，让我找找......啊哈，一把螺丝刀！',
            '电视柜上摆了不少东西，当时为了安装它，我们两个人花了一下午加一晚上的时间。'
        ]},
        { id: 'photo-frame', choiceText: '是否使用“螺丝刀”？', texts: [
            '相框倒在那里......应该是背面支架的螺丝松了。',
            '照片里两个人披着毛毯，那天虽然柏林阳光明媚，但风特别大......好了，先修好它。',
            '呼，修好了......诶？相框背面怎么有个数字3......'
        ] },
        { id: 'screwdriver', texts: [
            '这把十字螺丝刀有些旧了，手柄还有点松动，但好在还能用。'
        ]},

        { id: 'plant', texts: [
            '客厅这盆绿植刚抱回来的时候只有一小把，现在叶子都伸到沙发边了。',
            '凳子上的小盆最近长出新芽了，说明家里采光还不错嘛。'
        ] },
        { id: 'wall-tv', texts: [
            '墙上这台电视是搬家后第一件装好的东西，为了挂平它我们量了好几遍。',
            '晚上窝在沙发里看片的时候，总觉得屏幕再大一点就好。'
        ] },
        { id: 'microwave', texts: [
            '微波炉上还停着上次热牛奶的30秒，这个时长刚好不烫嘴。'
        ] },
        { id: 'blanket', texts: [
            '这条毛毯永远在被抢，最后总是变成一人一半。',
            '毛毯边角那里还有洗不掉的咖啡印，是某个加班的晚上留下的。'
        ] },
        { id: 'cloud-plush', texts: [
            '云朵抱枕是所有抱枕里最软的一个，看剧的时候总被抢着抱。',
            '它的表情看上去永远在傻笑，跟某人很像。'
        ] },
        { id: 'bear-plush', texts: [
            '这只小熊端端正正坐在沙发上，好像在等谁回家。',
            '它脖子上那根带子被系过很多次，绳子都起毛了。'
        ] },

        // bedroom
        { id: 'wardrobe', texts: ['衣柜里放满了衣服，看起来很整洁，有一股洗衣液的香味。'] },
        { id: 'clothes-pile', texts: ['昨天不知道为什么感觉特别累，就直接把衣服乱丢在椅子边上了。'] },
        { id: 'landscape-venice-photo', texts: ['日落时分，威尼斯的水面闪烁着金光，多拉贡们在悠闲交错地游行。'] },
        { id: 'vanity-table', texts: [
            '梳妆台上摆着一些护肤品，下面的抽屉没关好，顺手带上吧。',
            '梳妆台上摆着一些护肤品，找个时间收拾一下吧。'
        ] },
        { id: 'bedroom-drawer', texts: [
            '好像抽屉里有什么东西卡住了............啊！............原来是这一对耳环呀',
            '这是那时圣诞节送我的，一对栀子花，当时好喜欢......'
        ] },

        // hallway
        { id: 'bathroom-door', texts: ['浴室里传来哗啦啦的水声，透过玻璃看里面热气蒸腾，应该是家里那位正在洗澡。'] },
        { id: 'swan-photo', texts: ['湖面像雕塑一样，波光粼粼。'] },

        // study
        { id: 'monitor', texts: [
            '主屏幕上显示着一些看不懂的代码，似乎是一个游戏demo。',
            '另一个屏幕上还在生成一些图片，不知道家里那位要干嘛。',
        ]}, 
        { id: 'drawer-cabinet', texts: [
            '抽屉柜是从一个二手卖家那里超低价买来的，但是质量还不错。',
            '印象里开瓶器好像是放在这里了，让我找找看',
            '没错就是这个，我的猫爪爪开瓶器！好可爱呀，感谢万能的TB~',
            '抽屉柜是从一个二手卖家那里超低价买来的，但是质量还不错。'
        ]},
        { id: 'violin', texts: ['小提琴安静地靠在角落，漆面有轻微的磨损。'] },
        { id: 'guitar', texts: ['吉他的音好像不太准，看来有一阵子没练习了。']},
        { id: 'electric-piano', choiceText: '是否掀开钢琴布？', texts: [
            '钢琴盖上盖着一块布，防尘又防划痕。好久没有练习了呢......',
            'Donner的电钢琴，当时咬咬牙买的……<auto>',
            '谁叫它三角形的大长腿那么好看呢~~…………咦？G音的琴键上怎么贴着个布条？'
        ] },
        { id: 'bookcase', texts: ['书柜里塞了一些乐谱和书：《亚当，你是谁》，《魔戒》，《卡尔弗赖什音阶练习》......'] },
        { id: 'storage-box', texts: ['杂物盒里堆着一些圣诞树的装饰品。'] },
        { id: 'startrail-photo', texts: ['那一晚的星空很美，两个人一起静静地等待着照片的出炉，有一搭没一搭地聊着天。'] },
        { id: 'sakura-photo', texts: ['参加摄影比赛落选的樱花，不过照片的色调很柔和。'] },
        { id: 'sunset-photo', texts: ['加尔达湖边的日落，安静而美好。'] },
        { id: 'couple-photo', texts: ['好不容易找到一张他笑的自然一些的照片。'] },
        { id: 'balcony-chair', texts: ['藤椅很适合在阳台上发呆一下午。'] },
        { id: 'bbq-grill', texts: ['烧烤炉还留着一股炭火味，比几年前买的那个小电烤炉烤的更香了。'] }
    ]
};
