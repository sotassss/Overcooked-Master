// ====== テスト環境セットアップ ======
const vm = require('vm');
const fs = require('fs');
const path = require('path');

// ブラウザAPIのモック
global.document = {
    getElementById: () => ({
        addEventListener: () => {},
        style: {},
        textContent: '',
    }),
    addEventListener: () => {},
};
global.Image = class MockImage {
    set src(v) {}
    set onload(v) {}
};
global.WebSocket = class MockWebSocket {
    constructor() { throw new Error('mock: no server'); }
};
global.requestAnimationFrame = () => {};
global.fetch = () => Promise.resolve({ ok: false });
global.ctx = null;
global.canvas = null;
global.draw = () => {};

// ソースファイル読み込み（const/let→varに変換してグローバルスコープに展開）
const geval = eval;
const baseDir = path.join(__dirname, '..');
const sourceFiles = [
    'js/constants.js',
    'js/map.js',
    'js/state.js',
    'js/player.js',
    'js/agent.js',
];

for (const file of sourceFiles) {
    let code = fs.readFileSync(path.join(baseDir, file), 'utf8');
    code = code.replace(/^(const |let )/gm, 'var ');
    geval(code);
}

// game.jsのinitStations相当（game.jsはinit()自動実行があるのでロードしない）
global.initStations = function () {
    stationItems = {};
    stationSaladContents = {};
    cuttingProgress = {};
    for (let y = 0; y < GRID_HEIGHT; y++) {
        for (let x = 0; x < GRID_WIDTH; x++) {
            const key = `${x},${y}`;
            const tile = map[y][x];
            if (tile === TILE.CUTTING_BOARD || tile === TILE.WALL) {
                stationItems[key] = ITEM.NONE;
                stationSaladContents[key] = null;
                if (tile === TILE.CUTTING_BOARD) {
                    cuttingProgress[key] = 0;
                }
            }
        }
    }
};

// ====== テスト用マップ ======
//
//  --------
//  -t-  -l-
//  -      -
//  -  //  -
//  -      -
//  -p-  *-
//  --------
//
//  幅8 x 高7
//  トマト(1,1) レタス(6,1)
//  まな板(3,3)(4,3)
//  皿置き場(1,5) 提供口(5,5)
//  床: (3,1)(4,1), (1-6,2), (1,3)(2,3)(5,3)(6,3), (1-6,4), (3,5)(4,5)
//
var TEST_MAP_TEXT = `--------
-t-  -l-
-      -
-  //  -
-      -
-p-  *--
--------

3 2
5 2`;

// テスト状態リセット
global.resetTestState = function () {
    parseMapText(TEST_MAP_TEXT);
    human.x = humanStartX;
    human.y = humanStartY;
    human.holding = ITEM.NONE;
    human.saladContents = null;
    agent.x = agentStartX;
    agent.y = agentStartY;
    agent.holding = ITEM.NONE;
    agent.saladContents = null;
    agent.fsmState = FSM_STATE.IDLE;
    agent.path = [];
    score = 0;
    orders = [];
    initStations();
    resetAgentAI();
};

// 特定のまな板にアイテムをセット
global.placeOnStation = function (x, y, item, saladContents) {
    const key = `${x},${y}`;
    stationItems[key] = item;
    if (item === ITEM.SALAD) {
        stationSaladContents[key] = saladContents || [];
    }
};

// まな板のカット進捗をセット
global.setCuttingProgress = function (x, y, progress) {
    const key = `${x},${y}`;
    cuttingProgress[key] = progress;
};

// ====== 分断テスト用マップ ======
//
//  -t-l------*-
//  -   -      -
//  -   -      -
//  -   -      -
//  -   -      -
//  -p-/---x-/p-
//  ------------
//
//  幅12 x 高7
//  左ゾーン: TOMATO_CRATE(1,0), LETTUCE_CRATE(3,0), PLATE_STACK(1,5), CUTTING_BOARD(3,5)
//  右ゾーン: SERVING(10,0), PLATE_STACK(10,5), CUTTING_BOARD(9,5), TRASH(7,5)
//  リレーカウンター: (4,1)(4,2)(4,3)(4,4) - 左右両側に床タイル
//
var SPLIT_MAP_TEXT = `-t-l------*-
-   -      -
-   -      -
-   -      -
-   -      -
-p-/---x-/p-
------------

2 2
8 2`;

// 分断テスト状態リセット
global.resetSplitTestState = function () {
    parseMapText(SPLIT_MAP_TEXT);
    human.x = humanStartX;
    human.y = humanStartY;
    human.holding = ITEM.NONE;
    human.saladContents = null;
    agent.x = agentStartX;
    agent.y = agentStartY;
    agent.holding = ITEM.NONE;
    agent.saladContents = null;
    agent.fsmState = FSM_STATE.IDLE;
    agent.path = [];
    score = 0;
    orders = [];
    initStations();
    resetAgentAI();
};

// ====== test1マップ (非対称分断キッチン) ======
//
//  -t--lt--ppp--
//  / -t  -     -
//  * -p  -     /
//  t     -     -
//  -llx---lpx---
//
//  幅13 x 高5
//  左ゾーン: SERVING(0,2), TOMATO_CRATE(0,3)(1,0)(3,1)(5,0),
//            LETTUCE_CRATE(4,0)(1,4)(2,4), PLATE_STACK(3,2),
//            CUTTING_BOARD(0,1), TRASH(3,4)
//  右ゾーン: PLATE_STACK(8,0)(9,0)(10,0)(8,4), LETTUCE_CRATE(7,4),
//            CUTTING_BOARD(12,2), TRASH(9,4)
//            ※ SERVING・TOMATO_CRATE なし
//  リレーカウンター: (6,1)(6,2)(6,3)
//
var TEST1_MAP_TEXT = `-t--lt--ppp--
/ -t  -     -
* -p  -     /
t     -     -
-llx---lpx---

1 3
10 3`;

// test1マップ状態リセット
global.resetTest1State = function () {
    parseMapText(TEST1_MAP_TEXT);
    human.x = humanStartX;
    human.y = humanStartY;
    human.holding = ITEM.NONE;
    human.saladContents = null;
    agent.x = agentStartX;
    agent.y = agentStartY;
    agent.holding = ITEM.NONE;
    agent.saladContents = null;
    agent.fsmState = FSM_STATE.IDLE;
    agent.path = [];
    score = 0;
    orders = [];
    initStations();
    resetAgentAI();
};

module.exports = { TEST_MAP_TEXT, SPLIT_MAP_TEXT, TEST1_MAP_TEXT };
