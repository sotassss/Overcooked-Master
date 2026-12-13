// ====== ゲーム状態 ======
let canvas, ctx;
let gameRunning = false;
let spawnEnabled = true;
let spawnCounts = {};

// ====== 練習モード ======
let isPracticeMode = false;
const PRACTICE_TIME = 60;  // 練習は30秒
let practiceCompleted = false;  // 練習完了フラグ
let practicePhase = 1;  // 練習段階（1=操作のみ, 2=Observer付き）

// ====== 画像リソース ======
const IMG = {};
const IMG_PATHS = {
    humanPlayer:    'images/agent_blue.png',
    agentPlayer:    'images/agent_magenta.png',
    freshTomato:    'images/FreshTomato.png',
    freshLettuce:   'images/FreshLettuce.png',
    choppedTomato:  'images/ChoppedTomato.png',
    choppedLettuce: 'images/ChoppedLettuce.png',
    salad:          'images/ChoppedLettuce-ChoppedTomato.png',
    plate:          'images/plate.png',
    garbage:        'images/garbage.png',
    goal:           'images/goal.png',
    cutboard:       'images/cutboard.png',
};
for (const [key, path] of Object.entries(IMG_PATHS)) {
    const img = new Image();
    img.onload = () => { if (ctx && map.length) draw(); };  // マップを読む前に画像が来たら描かない
    img.src = path;
    IMG[key] = img;
}
let timeLeft = GAME_TIME;
let score = 0;
let orders = [];
let stationItems = {}; // 各ステーションに置かれたアイテム
let stationSaladContents = {}; // ステーションに置かれたサラダの中身
let cuttingProgress = {}; // 切る進捗

// ====== プレイヤー ======
const human = {
    x: 5,
    y: 5,
    holding: ITEM.NONE,
    saladContents: null,
    color: '#3498db',
    name: ''
};

const agent = {
    x: 10,
    y: 5,
    holding: ITEM.NONE,
    saladContents: null,
    color: '#e67e22',
    name: '',
    fsmState: FSM_STATE.IDLE,
    targetX: null,
    targetY: null,
    path: [],
    waitTimer: 0,
    cuttingTimer: 0
};
