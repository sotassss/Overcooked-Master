// ====== マップ解析・移動テスト ======
require('./setup');
const { test, beforeEach, run, assert } = require('./test-runner');

// ====== parseMapText テスト ======

beforeEach(() => resetTestState());

test('parseMapText: グリッドサイズが正しい', () => {
    // 入力: TEST_MAP_TEXT (8x7)
    // 期待: GRID_WIDTH=8, GRID_HEIGHT=7
    assert.strictEqual(GRID_WIDTH, 8);
    assert.strictEqual(GRID_HEIGHT, 7);
});

test('parseMapText: 壁タイルが正しい', () => {
    // 入力: 外周は壁 (-)
    // 期待: map[0][0] === TILE.WALL
    assert.strictEqual(map[0][0], TILE.WALL);
    assert.strictEqual(map[0][7], TILE.WALL);
    assert.strictEqual(map[6][0], TILE.WALL);
});

test('parseMapText: 床タイルが正しい', () => {
    // 入力: 内部の空白は床
    // 期待: map[2][1] === TILE.FLOOR
    assert.strictEqual(map[2][1], TILE.FLOOR);
    assert.strictEqual(map[2][3], TILE.FLOOR);
});

test('parseMapText: トマト箱・レタス箱が正しい', () => {
    // 入力: t=TOMATO_CRATE(1,1), l=LETTUCE_CRATE(6,1)
    assert.strictEqual(map[1][1], TILE.TOMATO_CRATE);
    assert.strictEqual(map[1][6], TILE.LETTUCE_CRATE);
});

test('parseMapText: まな板が正しい', () => {
    // 入力: /(3,3)(4,3)
    assert.strictEqual(map[3][3], TILE.CUTTING_BOARD);
    assert.strictEqual(map[3][4], TILE.CUTTING_BOARD);
});

test('parseMapText: 皿置き場・提供口が正しい', () => {
    // 入力: p=PLATE_STACK(1,5), *=SERVING(5,5)
    assert.strictEqual(map[5][1], TILE.PLATE_STACK);
    assert.strictEqual(map[5][5], TILE.SERVING);
});

test('parseMapText: プレイヤー初期位置が正しい', () => {
    // 入力: "3 2\n5 2"
    assert.strictEqual(humanStartX, 3);
    assert.strictEqual(humanStartY, 2);
    assert.strictEqual(agentStartX, 5);
    assert.strictEqual(agentStartY, 2);
});

test('parseMapText: 分断マップのサイズが正しい', () => {
    // 入力: SPLIT_MAP_TEXT (12x7)
    resetSplitTestState();
    assert.strictEqual(GRID_WIDTH, 12);
    assert.strictEqual(GRID_HEIGHT, 7);
});

test('parseMapText: test1マップのサイズが正しい', () => {
    // 入力: TEST1_MAP_TEXT (13x5)
    resetTest1State();
    assert.strictEqual(GRID_WIDTH, 13);
    assert.strictEqual(GRID_HEIGHT, 5);
});

// ====== canMove テスト ======

beforeEach(() => resetTestState());

test('canMove: 床タイルに移動可能', () => {
    // 入力: 床タイル座標
    // 期待: true
    assert.strictEqual(canMove(1, 2), true);
});

test('canMove: 壁タイルに移動不可', () => {
    // 入力: 壁タイル座標
    // 期待: false
    assert.strictEqual(canMove(0, 0), false);
});

test('canMove: まな板に移動不可', () => {
    // 入力: まな板座標
    // 期待: false
    assert.strictEqual(canMove(3, 3), false);
});

test('canMove: 範囲外に移動不可', () => {
    // 入力: グリッド外
    // 期待: false
    assert.strictEqual(canMove(-1, 0), false);
    assert.strictEqual(canMove(GRID_WIDTH, 0), false);
});

run('マップ解析・移動テスト');
