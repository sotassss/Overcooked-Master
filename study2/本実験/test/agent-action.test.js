// ====== エージェントアクション実行テスト (executeAgentAction) ======
require('./setup');
const { test, beforeEach, run, assert } = require('./test-runner');

beforeEach(() => resetTestState());

// ====== 移動アクション ======

test('move: 床タイルへ移動', () => {
    // 入力: agent(5,2) + move(1,0)
    // 期待: agent(6,2)
    agent.x = 5; agent.y = 2;
    executeAgentAction({ action: 'move', direction: { x: 1, y: 0 } });
    assert.strictEqual(agent.x, 6);
    assert.strictEqual(agent.y, 2);
});

test('move: 壁には移動不可', () => {
    // 入力: agent(1,2) + move(-1,0) → 壁(0,2)
    // 期待: 位置変化なし
    agent.x = 1; agent.y = 2;
    executeAgentAction({ action: 'move', direction: { x: -1, y: 0 } });
    assert.strictEqual(agent.x, 1);
    assert.strictEqual(agent.y, 2);
});

test('move: 人間プレイヤーの位置には移動不可', () => {
    // 入力: agent(4,2) + move(-1,0) → human(3,2)の位置
    // 期待: 位置変化なし
    agent.x = 4; agent.y = 2;
    human.x = 3; human.y = 2;
    executeAgentAction({ action: 'move', direction: { x: -1, y: 0 } });
    assert.strictEqual(agent.x, 4);
});

// ====== インタラクトアクション ======

test('interact: トマト箱から材料取得', () => {
    // 入力: agent(1,2)手ぶら + interact(0,-1) → TOMATO_CRATE(1,1)
    // 期待: agent.holding === TOMATO
    agent.x = 1; agent.y = 2;
    agent.holding = ITEM.NONE;
    executeAgentAction({ action: 'interact', direction: { x: 0, y: -1 } });
    assert.strictEqual(agent.holding, ITEM.TOMATO);
});

test('interact: まな板にトマトを置く', () => {
    // 入力: agent(3,2) + TOMATO所持 + interact(0,1) → CUTTING_BOARD(3,3)
    // 期待: stationItems["3,3"] === TOMATO
    agent.x = 3; agent.y = 2;
    agent.holding = ITEM.TOMATO;
    executeAgentAction({ action: 'interact', direction: { x: 0, y: 1 } });
    assert.strictEqual(agent.holding, ITEM.NONE);
    assert.strictEqual(stationItems['3,3'], ITEM.TOMATO);
});

test('interact: カウンター上のカット済みをプレートで盛り付け', () => {
    // 入力: agent + PLATE所持 → カウンター上のTOMATO_CUT
    // 期待: agent.holding === SALAD
    placeOnStation(0, 2, ITEM.TOMATO_CUT);
    agent.x = 1; agent.y = 2;
    agent.holding = ITEM.PLATE;
    executeAgentAction({ action: 'interact', direction: { x: -1, y: 0 } });
    assert.strictEqual(agent.holding, ITEM.SALAD);
    assert.deepStrictEqual(agent.saladContents, [ITEM.TOMATO_CUT]);
});

test('interact: 完成サラダを提供', () => {
    // 入力: agent + 完成SALAD → SERVING(5,5)
    // 期待: score += 20
    agent.x = 4; agent.y = 4;
    agent.holding = ITEM.SALAD;
    agent.saladContents = [ITEM.TOMATO_CUT, ITEM.LETTUCE_CUT];
    score = 0;
    executeAgentAction({ action: 'interact', direction: { x: 1, y: 1 } });
    assert.strictEqual(score, 20);
    assert.strictEqual(agent.holding, ITEM.NONE);
});

// ====== 範囲外・無効アクション ======

test('interact: 範囲外の方向は無視', () => {
    // 入力: agent(1,2) + interact(0,-1,-1) ... 範囲外
    agent.x = 0; agent.y = 0;
    agent.holding = ITEM.NONE;
    // (0,0) + (-1,-1) → 範囲外
    executeAgentAction({ action: 'interact', direction: { x: -1, y: 0 } });
    assert.strictEqual(agent.holding, ITEM.NONE);
});

test('wait: 何も変化しない', () => {
    agent.x = 5; agent.y = 2;
    agent.holding = ITEM.TOMATO;
    executeAgentAction({ action: 'wait' });
    assert.strictEqual(agent.x, 5);
    assert.strictEqual(agent.holding, ITEM.TOMATO);
});

test('null: 何も変化しない', () => {
    agent.x = 5; agent.y = 2;
    executeAgentAction(null);
    assert.strictEqual(agent.x, 5);
});

test('directionなし: 何も変化しない', () => {
    agent.x = 5; agent.y = 2;
    executeAgentAction({ action: 'move' });
    assert.strictEqual(agent.x, 5);
});

run('エージェントアクション実行テスト');
