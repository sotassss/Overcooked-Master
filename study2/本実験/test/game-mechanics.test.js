// ====== ゲーム操作ロジックテスト (doActionOnTile) ======
require('./setup');
const { test, beforeEach, run, assert } = require('./test-runner');

beforeEach(() => resetTestState());

// ====== 材料取得 ======

test('トマト箱: 手ぶらでトマト取得', () => {
    // 入力: player手ぶら → TOMATO_CRATE(1,1)にアクション
    // 期待: player.holding === TOMATO
    human.x = 1; human.y = 2;
    human.holding = ITEM.NONE;
    const result = doActionOnTile(human, 1, 1);
    assert.strictEqual(result, true);
    assert.strictEqual(human.holding, ITEM.TOMATO);
});

test('レタス箱: 手ぶらでレタス取得', () => {
    human.x = 6; human.y = 2;
    human.holding = ITEM.NONE;
    const result = doActionOnTile(human, 6, 1);
    assert.strictEqual(result, true);
    assert.strictEqual(human.holding, ITEM.LETTUCE);
});

test('材料箱: 何か持っている場合は取得不可', () => {
    human.x = 1; human.y = 2;
    human.holding = ITEM.PLATE;
    const result = doActionOnTile(human, 1, 1);
    assert.strictEqual(result, false);
    assert.strictEqual(human.holding, ITEM.PLATE);
});

// ====== まな板操作 ======

test('まな板: 生トマトを置く', () => {
    // 入力: TOMATO所持 → 空のまな板(3,3)
    // 期待: stationItems["3,3"] === TOMATO, player手ぶら
    human.x = 3; human.y = 2;
    human.holding = ITEM.TOMATO;
    const result = doActionOnTile(human, 3, 3);
    assert.strictEqual(result, true);
    assert.strictEqual(human.holding, ITEM.NONE);
    assert.strictEqual(stationItems['3,3'], ITEM.TOMATO);
});

test('まな板: 生トマトを4回カットで完了', () => {
    // 入力: 手ぶらでまな板上のトマトを4回切る (25%×4=100%)
    // 期待: stationItems === TOMATO_CUT
    placeOnStation(3, 3, ITEM.TOMATO);
    cuttingProgress['3,3'] = 0;
    human.x = 3; human.y = 2;
    human.holding = ITEM.NONE;

    for (let i = 0; i < 3; i++) {
        doActionOnTile(human, 3, 3);
        assert.strictEqual(stationItems['3,3'], ITEM.TOMATO, `${i+1}回目: まだ生`);
    }
    doActionOnTile(human, 3, 3);
    assert.strictEqual(stationItems['3,3'], ITEM.TOMATO_CUT);
});

test('まな板: カット済みを拾う', () => {
    // 入力: 手ぶら → まな板上のTOMATO_CUT
    // 期待: player.holding === TOMATO_CUT, station空
    placeOnStation(3, 3, ITEM.TOMATO_CUT);
    human.x = 3; human.y = 2;
    human.holding = ITEM.NONE;
    const result = doActionOnTile(human, 3, 3);
    assert.strictEqual(result, true);
    assert.strictEqual(human.holding, ITEM.TOMATO_CUT);
    assert.strictEqual(stationItems['3,3'], ITEM.NONE);
});

test('まな板: 皿 + カット済み → サラダ作成', () => {
    // 入力: PLATE所持 → まな板上のTOMATO_CUT
    // 期待: player.holding === SALAD, saladContents === [TOMATO_CUT]
    placeOnStation(3, 3, ITEM.TOMATO_CUT);
    human.x = 3; human.y = 2;
    human.holding = ITEM.PLATE;
    const result = doActionOnTile(human, 3, 3);
    assert.strictEqual(result, true);
    assert.strictEqual(human.holding, ITEM.SALAD);
    assert.deepStrictEqual(human.saladContents, [ITEM.TOMATO_CUT]);
    assert.strictEqual(stationItems['3,3'], ITEM.NONE);
});

test('まな板: サラダに2種目の材料を追加 → 完成', () => {
    // 入力: SALAD(TOMATO_CUT)所持 → まな板上のLETTUCE_CUT
    // 期待: saladContents === [TOMATO_CUT, LETTUCE_CUT]
    placeOnStation(4, 3, ITEM.LETTUCE_CUT);
    human.x = 4; human.y = 2;
    human.holding = ITEM.SALAD;
    human.saladContents = [ITEM.TOMATO_CUT];
    const result = doActionOnTile(human, 4, 3);
    assert.strictEqual(result, true);
    assert.strictEqual(human.holding, ITEM.SALAD);
    assert.deepStrictEqual(human.saladContents, [ITEM.TOMATO_CUT, ITEM.LETTUCE_CUT]);
});

test('まな板: サラダに同じ材料は追加不可', () => {
    // 入力: SALAD(TOMATO_CUT)所持 → まな板上のTOMATO_CUT
    // 期待: false（変化なし）
    placeOnStation(3, 3, ITEM.TOMATO_CUT);
    human.x = 3; human.y = 2;
    human.holding = ITEM.SALAD;
    human.saladContents = [ITEM.TOMATO_CUT];
    const result = doActionOnTile(human, 3, 3);
    assert.strictEqual(result, false);
});

// ====== 皿置き場操作 ======

test('皿置き場: 手ぶらで皿を取る', () => {
    human.x = 1; human.y = 4;
    human.holding = ITEM.NONE;
    const result = doActionOnTile(human, 1, 5);
    assert.strictEqual(result, true);
    assert.strictEqual(human.holding, ITEM.PLATE);
});

test('皿置き場: カット済み → 皿にのせてサラダ化', () => {
    // 入力: TOMATO_CUT所持 → PLATE_STACK
    // 期待: SALAD, saladContents=[TOMATO_CUT]
    human.x = 1; human.y = 4;
    human.holding = ITEM.TOMATO_CUT;
    const result = doActionOnTile(human, 1, 5);
    assert.strictEqual(result, true);
    assert.strictEqual(human.holding, ITEM.SALAD);
    assert.deepStrictEqual(human.saladContents, [ITEM.TOMATO_CUT]);
});

// ====== カウンター（壁）操作 ======

test('カウンター: アイテムを置く', () => {
    // 入力: TOMATO所持 → 空のカウンター
    // 期待: station上にTOMATO, player手ぶら
    human.x = 1; human.y = 2;
    human.holding = ITEM.TOMATO;
    const result = doActionOnTile(human, 0, 2);
    assert.strictEqual(result, true);
    assert.strictEqual(human.holding, ITEM.NONE);
    assert.strictEqual(stationItems['0,2'], ITEM.TOMATO);
});

test('カウンター: アイテムを拾う', () => {
    // 入力: 手ぶら → カウンター上のTOMATO_CUT
    // 期待: player.holding === TOMATO_CUT
    placeOnStation(0, 2, ITEM.TOMATO_CUT);
    human.x = 1; human.y = 2;
    human.holding = ITEM.NONE;
    const result = doActionOnTile(human, 0, 2);
    assert.strictEqual(result, true);
    assert.strictEqual(human.holding, ITEM.TOMATO_CUT);
    assert.strictEqual(stationItems['0,2'], ITEM.NONE);
});

test('カウンター: 皿 + カウンター上カット済み → 盛り付け', () => {
    // 入力: PLATE所持 → カウンター上のTOMATO_CUT
    // 期待: SALAD作成
    placeOnStation(0, 2, ITEM.TOMATO_CUT);
    human.x = 1; human.y = 2;
    human.holding = ITEM.PLATE;
    const result = doActionOnTile(human, 0, 2);
    assert.strictEqual(result, true);
    assert.strictEqual(human.holding, ITEM.SALAD);
    assert.deepStrictEqual(human.saladContents, [ITEM.TOMATO_CUT]);
    assert.strictEqual(stationItems['0,2'], ITEM.NONE);
});

test('カウンター: カット済み + カウンター上の皿 → 盛り付け', () => {
    // 入力: TOMATO_CUT所持 → カウンター上のPLATE
    // 期待: station=SALAD, player手ぶら
    placeOnStation(0, 2, ITEM.PLATE);
    human.x = 1; human.y = 2;
    human.holding = ITEM.TOMATO_CUT;
    const result = doActionOnTile(human, 0, 2);
    assert.strictEqual(result, true);
    assert.strictEqual(human.holding, ITEM.NONE);
    assert.strictEqual(stationItems['0,2'], ITEM.SALAD);
    assert.deepStrictEqual(stationSaladContents['0,2'], [ITEM.TOMATO_CUT]);
});

test('カウンター: カット済み + カウンター上サラダ → 材料追加', () => {
    // 入力: LETTUCE_CUT所持 → カウンター上SALAD(TOMATO_CUT)
    // 期待: サラダに材料追加
    placeOnStation(0, 2, ITEM.SALAD, [ITEM.TOMATO_CUT]);
    human.x = 1; human.y = 2;
    human.holding = ITEM.LETTUCE_CUT;
    const result = doActionOnTile(human, 0, 2);
    assert.strictEqual(result, true);
    assert.strictEqual(human.holding, ITEM.NONE);
    assert.deepStrictEqual(stationSaladContents['0,2'], [ITEM.TOMATO_CUT, ITEM.LETTUCE_CUT]);
});

test('カウンター: サラダを置いて拾い直す', () => {
    // 入力: 完成サラダを置く → 拾う
    // 期待: saladContentsが保持される
    human.x = 1; human.y = 2;
    human.holding = ITEM.SALAD;
    human.saladContents = [ITEM.TOMATO_CUT, ITEM.LETTUCE_CUT];
    doActionOnTile(human, 0, 2);
    assert.strictEqual(stationItems['0,2'], ITEM.SALAD);
    assert.deepStrictEqual(stationSaladContents['0,2'], [ITEM.TOMATO_CUT, ITEM.LETTUCE_CUT]);

    human.holding = ITEM.NONE;
    doActionOnTile(human, 0, 2);
    assert.strictEqual(human.holding, ITEM.SALAD);
    assert.deepStrictEqual(human.saladContents, [ITEM.TOMATO_CUT, ITEM.LETTUCE_CUT]);
});

// ====== 提供 ======

test('提供: 完成サラダ → スコア+20', () => {
    // 入力: SALAD(TOMATO_CUT,LETTUCE_CUT) → SERVING(5,5)
    // 期待: score += 20, player手ぶら
    human.x = 4; human.y = 4;
    human.holding = ITEM.SALAD;
    human.saladContents = [ITEM.TOMATO_CUT, ITEM.LETTUCE_CUT];
    score = 0;
    const result = doActionOnTile(human, 5, 5);
    assert.strictEqual(result, true);
    assert.strictEqual(score, 20);
    assert.strictEqual(human.holding, ITEM.NONE);
});

test('提供: 未完成サラダ → 提供不可', () => {
    // 入力: SALAD(TOMATO_CUTのみ) → SERVING
    // 期待: false
    human.x = 4; human.y = 4;
    human.holding = ITEM.SALAD;
    human.saladContents = [ITEM.TOMATO_CUT];
    score = 0;
    const result = doActionOnTile(human, 5, 5);
    assert.strictEqual(result, false);
    assert.strictEqual(score, 0);
});

// ====== ゴミ箱 ======

test('ゴミ箱: アイテムを捨てる', () => {
    // テストマップにはゴミ箱がないので、分断マップを使用
    resetSplitTestState();
    agent.x = 8; agent.y = 4;
    agent.holding = ITEM.TOMATO;
    // TRASH は (7,5)
    const result = doActionOnTile(agent, 7, 5);
    assert.strictEqual(result, true);
    assert.strictEqual(agent.holding, ITEM.NONE);
});

test('ゴミ箱: 手ぶらでは何も起きない', () => {
    resetSplitTestState();
    agent.x = 8; agent.y = 4;
    agent.holding = ITEM.NONE;
    const result = doActionOnTile(agent, 7, 5);
    assert.strictEqual(result, false);
});

// ====== spawn設定 ======

test('spawn=false: 1回目は取得可能', () => {
    spawnEnabled = false;
    spawnCounts = {'1,1': 1};
    human.x = 1; human.y = 2;
    human.holding = ITEM.NONE;
    const result = doActionOnTile(human, 1, 1);
    assert.strictEqual(result, true);
    assert.strictEqual(human.holding, ITEM.TOMATO);
    spawnEnabled = true;
});

test('spawn=false: 2回目は取得不可（残数0）', () => {
    spawnEnabled = false;
    spawnCounts = {'1,1': 0};
    human.x = 1; human.y = 2;
    human.holding = ITEM.NONE;
    const result = doActionOnTile(human, 1, 1);
    assert.strictEqual(result, false);
    assert.strictEqual(human.holding, ITEM.NONE);
    spawnEnabled = true;
});

test('spawn=false: 皿置き場も1回だけ取得可能', () => {
    spawnEnabled = false;
    spawnCounts = {'1,5': 1};
    human.x = 1; human.y = 4;
    human.holding = ITEM.NONE;
    const r1 = doActionOnTile(human, 1, 5);
    assert.strictEqual(r1, true);
    assert.strictEqual(human.holding, ITEM.PLATE);
    assert.strictEqual(spawnCounts['1,5'], 0);

    // 2回目
    human.holding = ITEM.NONE;
    const r2 = doActionOnTile(human, 1, 5);
    assert.strictEqual(r2, false);
    spawnEnabled = true;
});

test('spawn=false: カット済みを皿置き場でサラダにするのは残数不要', () => {
    spawnEnabled = false;
    spawnCounts = {'1,5': 0};
    human.x = 1; human.y = 4;
    human.holding = ITEM.TOMATO_CUT;
    const result = doActionOnTile(human, 1, 5);
    assert.strictEqual(result, true);
    assert.strictEqual(human.holding, ITEM.SALAD);
    assert.deepStrictEqual(human.saladContents, [ITEM.TOMATO_CUT]);
    spawnEnabled = true;
});

test('spawn=true: 何回でも取得可能', () => {
    spawnEnabled = true;
    human.x = 1; human.y = 2;
    for (let i = 0; i < 3; i++) {
        human.holding = ITEM.NONE;
        const result = doActionOnTile(human, 1, 1);
        assert.strictEqual(result, true);
        assert.strictEqual(human.holding, ITEM.TOMATO);
    }
});

run('ゲーム操作ロジックテスト');
