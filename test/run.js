// node test/run.js  … 調理ルールの単体テストと、全ステージの遊べるかチェック
import { Game, ing, plate } from '../src/game.js';
import { T } from '../src/world.js';
import { STAGES, stageById } from '../src/data/stages.js';
import { RECIPES } from '../src/data/recipes.js';
import { INGREDIENTS, COOK } from '../src/data/ingredients.js';
import { advise, adviseSelect, adviseResult } from '../src/advisor.js';
import { TeammateAI } from '../src/agent.js';

let fail = 0, pass = 0;
const ok = (cond, msg) => { if (cond) pass++; else { fail++; console.log('  NG', msg); } };

// ------------------------------------------------------------ 単体テスト（EX-1 を使う）
function tileOf(g, type, pred = () => true) { return g.world.allTiles().find((t) => t.type === type && pred(t)); }
function standFacing(g, p, tile) {
  // tile に隣接する床に立って、tile を向く
  const [x, y] = g.world.tilePos(tile);
  for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) {
    const n = g.world.tileAt(x + 0.5 + dx, y + 0.5 + dy);
    if (n && n.type === T.FLOOR) { p.x = x + 0.5 + dx; p.y = y + 0.5 + dy; p.face = [-dx, -dy]; p.target = g.facing(p); return; }
  }
  throw new Error('no floor next to ' + tile.type);
}
function workFor(g, p, sec) { for (let i = 0; i < sec * 60; i++) { g.doWork(p, 1 / 60); } }
function tick(g, sec) { for (let i = 0; i < sec * 60; i++) g.updateStations(1 / 60); }

{
  console.log('[unit] 切る→盛る→配膳');
  const g = new Game(stageById('EX-1'));
  g.orders = [{ rid: 'mixed_salad', t: 60, max: 60 }];
  const p = g.players[0];
  const board = tileOf(g, T.BOARD);
  standFacing(g, p, tileOf(g, T.CRATE, (t) => t.ing === 'tomato')); g.action(p);
  ok(p.holding?.id === 'tomato', 'トマトを取れる');
  standFacing(g, p, board); g.action(p);
  ok(board.item?.id === 'tomato', 'まな板に置ける');
  workFor(g, p, COOK.cut + 0.1);
  ok(board.item.state === 'cut', `${COOK.cut}秒で切れる`);
  standFacing(g, p, tileOf(g, T.PLATES)); g.action(p);
  ok(p.holding?.kind === 'plate', '皿を取れる');
  standFacing(g, p, board); g.action(p);
  ok(p.holding.contents.length === 1 && !board.item, '皿に盛れる');
  // レタス
  p.holding = null;
  const pl = plate(); pl.contents.push(ing('tomato', 'cut'), ing('lettuce', 'cut'));
  p.holding = pl;
  standFacing(g, p, tileOf(g, T.SERVE)); g.action(p);
  ok(g.score > 30 && g.stats.served === 1, `配膳で加点 (score=${g.score})`);
}
{
  console.log('[unit] 焼く・焦げ・火事・消火');
  const g = new Game(stageById('EX-1'));
  const p = g.players[0];
  const grill = tileOf(g, T.GRILL);
  ok(!g.addToCook(grill, ing('meat', 'raw')), '生肉はそのまま焼けない（切ってから）');
  ok(g.addToCook(grill, ing('meat', 'cut')), '切った肉は焼ける');
  tick(g, COOK.grill + 0.1);
  ok(grill.cook.done && grill.cook.contents[0].state === 'grilled', `${COOK.grill}秒で焼ける`);
  tick(g, COOK.burn + 0.1);
  ok(grill.cook.burnt, `${COOK.burn}秒放置で焦げる`);
  tick(g, COOK.fire + 0.1);
  ok(grill.fire, `${COOK.fire}秒でさらに火事`);
  p.holding = { kind: 'ext' };
  standFacing(g, p, grill);
  for (let i = 0; i < 120; i++) g.doWork(p, 1 / 60);
  ok(!grill.fire, '消火器で消せる');
  p.holding = null;
  g.action(p);
  ok(p.holding?.state === 'burnt', '焦げた物を取り出せる');
}
{
  console.log('[unit] 煮る（スープ）');
  const g = new Game(stageById('EX-1'));
  const pot = tileOf(g, T.POT);
  for (let i = 0; i < 3; i++) ok(g.addToCook(pot, ing('onion', 'cut')), `タマネギ${i + 1}個目を入れられる`);
  ok(!g.addToCook(pot, ing('onion', 'cut')), '4個目は入らない');
  tick(g, COOK.boil + 0.1);
  ok(pot.cook.done, `${COOK.boil}秒で煮える`);
  const p = g.players[0]; p.holding = plate(); standFacing(g, p, pot); g.action(p);
  ok(p.holding.contents.length === 3, '鍋ごと皿に盛れる');
  g.orders = [{ rid: 'onion_soup', t: 90, max: 90 }];
  g.serve(p.holding);
  ok(g.stats.served === 1, 'スープを配膳できる');
}
{
  console.log('[unit] 投げる・受け取る');
  const g = new Game(stageById('EX-1'));
  const [a, b] = g.players;
  a.x = 5.5; a.y = 3.5; b.x = 9.5; b.y = 3.5; a.face = [1, 0];
  a.holding = ing('tomato'); b.holding = null;
  g.throwItem(a);
  for (let i = 0; i < 60; i++) g.updateProjectiles(1 / 60);
  ok(b.holding?.id === 'tomato', '投げた食材を受け取れる');
}
{
  console.log('[unit] 汚れた皿と皿洗い');
  const g = new Game(stageById('4-2'));
  ok(g.dirtyOn, '4-2 は汚れた皿あり');
  const ps = tileOf(g, T.PLATES);
  ok(ps.plates === 3, '皿は3枚');
  g.serve({ kind: 'plate', contents: [ing('tomato', 'cut')] });
  for (let i = 0; i < 6.1 * 60; i++) g.step([]);
  const d = tileOf(g, T.DIRTY);
  ok(d.dirty === 1, '6秒後に汚れた皿が戻る');
  const sink = tileOf(g, T.SINK);
  g.tryPlace(sink, g.takeFrom(d));
  ok(sink.dirty === 1, 'シンクに入れられる');
  const p = g.players[0]; p.holding = null; standFacing(g, p, sink);
  workFor(g, p, COOK.wash + 0.1);
  ok(sink.clean === 1, `${COOK.wash}秒で洗える`);
}

{
  console.log('[unit] 車にはねられる');
  const g = new Game(stageById('4-5'));
  const p = g.players[0];
  p.holding = ing('tomato');
  // 最初の車が7列目を通る時刻まで進め、その進路上に立たせる
  let hit = false;
  for (let i = 0; i < 15 * 60 && !hit; i++) {
    const car = g.world.cars.find((c) => c.vertical && c.x0 > 6.9 && c.x0 < 7.2 && c.y1 > 3 && c.y1 < 4);
    if (car) { p.x = 7.5; p.y = 4.5; p.fallT = 0; }
    g.step([]);
    if (p.stunT > 0) hit = true;
  }
  ok(hit, '車に当たると動けなくなる');
  ok(!p.holding && g.floorItems.length === 1, '持っていた物を落とす');
  ok(p.x < 7 || p.x > 9, '車線の外へ跳ね飛ばされる');
}

{
  console.log('[unit] レバーで橋が入れ替わる');
  const g = new Game(stageById('3-2'));
  const w = g.world;
  const up = w.grid[2][7], low = w.grid[6][7];
  ok(up.type === T.FLOOR && low.type === T.VOID, '最初は上の橋だけ渡れる');
  const p = g.players[0];
  const lever = w.allTiles().find((t) => t.type === T.LEVER);
  standFacing(g, p, lever); p.holding = ing('meat'); g.action(p);
  ok(up.type === T.VOID && low.type === T.FLOOR, 'レバーを引くと入れ替わる');
  ok(p.holding?.id === 'meat', '物を持ったままでも引ける');
  g.action(p);
  ok(up.type === T.VOID, '連打はすぐには効かない');
  for (let i = 0; i < 60; i++) g.step([]);
  standFacing(g, p, lever); g.action(p);
  ok(up.type === T.FLOOR && low.type === T.VOID, '少し待てばもう一度引ける');
}
{
  console.log('[unit] 途中で厨房の形が変わる');
  const g = new Game(stageById('5-4'));
  const w = g.world;
  ok(w.grid[4][9].type === T.WALL, '最初は壁');
  ok(!('onion_soup' in g.recipes), '最初はスープの注文なし');
  // 割れる場所のカウンターに物を置いておく（6,4 は床なので 6,8 ではなく島のカウンター 5,4 は残る）
  w.grid[4][5].item = ing('tomato');
  for (let i = 0; i < 35 * 60; i++) g.step([]);
  ok(w.warnings().some((m) => m.includes('崩れます')), '崩れる前に予告が出る');
  for (let i = 0; i < 6 * 60; i++) g.step([]);
  ok(w.grid[4][9].type === T.FLOOR, '40秒で壁が床になる');
  ok('onion_soup' in g.recipes, 'スープの注文が増える');
  for (let i = 0; i < 60 * 60; i++) g.step([]);
  ok(w.grid[4][6].type === T.VOID && w.grid[2][6].type === T.FLOOR, '100秒で地割れ、通路は残る');
  ok(w.grid[4][5].item?.id === 'tomato', '割れなかったカウンターの物は残る');
}

{
  console.log('[unit] アドバイスAI');
  const g = new Game(stageById('1-1'));
  g.orders = [{ rid: 'tomato_salad', t: 60, max: 60 }];
  const p = g.players[0];
  ok(/トマト/.test(advise(g, 0).text), `何も持っていなければ足りない材料を勧める: ${advise(g, 0).text}`);
  p.holding = ing('tomato');
  const a1 = advise(g, 0);
  ok(/まな板/.test(a1.text) && a1.type === 'action', `生のトマトは切るよう勧める: ${a1.text}`);
  p.holding = plate(); p.holding.contents.push(ing('tomato', 'cut'));
  const a2 = advise(g, 0);
  ok(/配膳口/.test(a2.text) && a2.type === 'urgent', `完成した皿は配膳を急がせる: ${a2.text}`);
  p.holding = ing('tomato', 'burnt');
  ok(/ゴミ箱/.test(advise(g, 0).text), '焦げた物は捨てるよう勧める');
  // 火事が最優先
  p.holding = null;
  const g2 = new Game(stageById('1-3'));
  const grill = g2.world.findTiles(T.GRILL)[0];
  g2.ignite(grill);
  const a3 = advise(g2, 0);
  ok(a3.type === 'urgent' && /消火器/.test(a3.text), `火事なら消火器: ${a3.text}`);
  // 向こう側の設備
  const g3 = new Game(stageById('1-2'));
  g3.orders = [{ rid: 'tomato_salad', t: 60, max: 60 }];
  const sides = g3.players.map((_, i) => advise(g3, i, { mode: 2 }).text);
  ok(sides.some((t) => /向こう側|トマト/.test(t)), `分かれた厨房でも助言できる: ${sides.join(' / ')}`);
  ok(/おすすめ/.test(adviseSelect(STAGES, {}, 1).text), 'ステージ選択画面の助言');
  ok(adviseResult(g, 1).text.length > 0, '結果画面の助言');
}

{
  console.log('[unit] 研究用ステージ R-1');
  const g = new Game(stageById('R-1'));
  const w = g.world;
  const [h, ai] = g.players;
  const reachOf = (p) => { const seen = new Set(); const q = [[Math.floor(p.x), Math.floor(p.y)]]; const k = (x, y) => x + ',' + y; seen.add(k(...q[0]));
    const sol = new Set();
    while (q.length) { const [x, y] = q.shift(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const t = w.tileAt(x + dx + 0.5, y + dy + 0.5); if (!t) continue; if (w.isSolid(t)) { sol.add(t); continue; } if (!seen.has(k(x + dx, y + dy))) { seen.add(k(x + dx, y + dy)); q.push([x + dx, y + dy]); } } }
    return { floors: seen, sol }; };
  const H = reachOf(h), A = reachOf(ai);
  ok([...H.floors].every((c) => !A.floors.has(c)), '人間とAIの床は分かれている');
  ok(![...A.sol].some((t) => t.type === T.CRATE), 'AI側には材料の箱がない（材料は人間に頼る）');
  ok([...H.sol].some((t) => t.role === 'selfServe') && ![...H.sol].some((t) => t.role === 'teamServe'), '人間は自力の配膳口だけに届く');
  ok([...A.sol].some((t) => t.role === 'teamServe'), 'AIはチームの配膳口に届く');
  ok([...H.sol].filter((t) => t.role === 'pass').length === 2 && [...A.sol].filter((t) => t.role === 'pass').length === 2, '受け渡し台は両側から届く');
  // ログ: 渡す → AIが配膳
  g.orders = [{ rid: 'mixed_salad', t: 60, max: 60 }, { rid: 'mixed_salad', t: 60, max: 60 }];
  const pass = w.grid[2][7];
  h.x = 6.5; h.y = 2.5; h.face = [1, 0]; h.target = g.facing(h);
  const pl = plate(); pl.contents.push(ing('tomato', 'cut'), ing('lettuce', 'cut'));
  h.holding = pl; g.action(h);
  ok(pass.item?.kind === 'plate', '受け渡し台に置ける');
  ai.x = 8.5; ai.y = 2.5; ai.face = [-1, 0]; ai.target = g.facing(ai); g.action(ai);
  ai.x = 14.5; ai.y = 1.5; ai.face = [0, -1]; ai.target = g.facing(ai); g.action(ai);
  // 自分で運ぶ
  const pl2 = plate(); pl2.contents.push(ing('tomato', 'cut'), ing('lettuce', 'cut'));
  h.holding = pl2; h.x = 14.5; h.y = 6.5; h.face = [1, 0]; h.target = g.facing(h); g.action(h);
  const r = g.researchSummary();
  ok(r.handoffs === 1 && r.teamServes === 1 && r.selfServes === 1 && r.reliance === 0.5, `依存率を集計できる ${JSON.stringify({ ...r, log: undefined })}`);
}

{
  console.log('[unit] teammate AI（高精度 / 低精度）');
  const play = (id, level, seed, supply = false) => {
    const g = new Game(stageById(id), {}, { seed });
    const ai = new TeammateAI(1, level, seed);
    let k = 0;
    while (!g.over) {
      if (supply && k % 180 === 0) for (const [x, y] of g.stage.research.pass) { const t = g.world.grid[y][x]; if (!t.item) { t.item = ing((k / 180) % 2 ? 'tomato' : 'lettuce'); break; } }
      g.step([{}, ai.step(g)]); k++;
    }
    return g.stats.served;
  };
  const avg = (id, level, supply) => [1, 2, 3, 4].map((sd) => play(id, level, sd, supply)).reduce((a, b) => a + b, 0) / 4;
  const h1 = avg('1-1', 'high'), l1 = avg('1-1', 'low');
  ok(h1 >= 4 && h1 > l1 * 1.5, `1-1: 高精度AIは一人でも料理を出せて、低精度AIより明らかに多い (高 ${h1} / 低 ${l1})`);
  const hr = avg('R-1', 'high', true), lr = avg('R-1', 'low', true);
  ok(hr >= 2 && hr > lr, `R-1: 渡された材料から料理を出せる。高精度 > 低精度 (高 ${hr} / 低 ${lr})`);
  // 全ステージで AI 同士を動かしても例外が出ない
  let err = null;
  for (const st of STAGES) {
    try {
      const g = new Game(st, {}, { seed: 5 });
      const a = new TeammateAI(0, 'high', 1), b = new TeammateAI(1, 'low', 2);
      for (let i = 0; i < 60 * 60 && !g.over; i++) g.step([a.step(g), b.step(g)]);
    } catch (e) { err = st.id + ': ' + e.stack; break; }
  }
  ok(!err, `全ステージで AI が例外なく動く ${err ?? ''}`);
}

// ------------------------------------------------------------ 入力だけで料理を完成させる（移動・向き・当たり判定の確認）
function bfsPath(g, p, goal) {
  const w = g.world;
  const [gx, gy] = w.tilePos(goal);
  const start = [Math.floor(p.x), Math.floor(p.y)];
  const key = (x, y) => x + ',' + y;
  const prev = new Map([[key(...start), null]]);
  const q = [start];
  while (q.length) {
    const [x, y] = q.shift();
    if (Math.abs(x - gx) + Math.abs(y - gy) === 1) {
      const path = []; let k = key(x, y);
      while (k) { path.unshift(k.split(',').map(Number)); k = prev.get(k); }
      return { path, face: [gx - x, gy - y] };
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const t = w.tileAt(x + dx + 0.5, y + dy + 0.5);
      if (!t || w.isSolid(t) || t.type === T.VOID || prev.has(key(x + dx, y + dy))) continue;
      prev.set(key(x + dx, y + dy), key(x, y)); q.push([x + dx, y + dy]);
    }
  }
  return null;
}
function botDo(g, idx, goal, { work = 0 } = {}) {
  const p = g.players[idx];
  const r = bfsPath(g, p, goal);
  if (!r) throw new Error('経路なし');
  const inp = () => g.players.map(() => ({}));
  for (const [cx, cy] of r.path) {
    for (let k = 0; k < 120; k++) {
      const dx = cx + 0.5 - p.x, dy = cy + 0.5 - p.y;
      if (Math.hypot(dx, dy) < 0.08) break;
      const a = inp(); a[idx] = { mx: Math.abs(dx) > 0.05 ? Math.sign(dx) : 0, my: Math.abs(dy) > 0.05 ? Math.sign(dy) : 0 }; g.step(a);
    }
  }
  for (let k = 0; k < 6; k++) { const a = inp(); a[idx] = { mx: r.face[0], my: r.face[1] }; g.step(a); }
  const a = inp(); a[idx] = { action: !work }; g.step(a);
  for (let k = 0; k < work * 60; k++) { const b = inp(); b[idx] = { work: true }; g.step(b); }
}
{
  console.log('[e2e] 1-1 を入力だけでトマトサラダ配膳');
  const g = new Game(stageById('1-1'));
  g.orders = [{ rid: 'tomato_salad', t: 60, max: 60 }];
  const w = g.world;
  const crate = w.allTiles().find((t) => t.type === T.CRATE && t.ing === 'tomato');
  const board = w.findTiles(T.BOARD)[0];
  botDo(g, 0, crate);                ok(g.players[0].holding?.id === 'tomato', 'トマトを取った');
  botDo(g, 0, board);                ok(board.item?.id === 'tomato', 'まな板に置いた');
  botDo(g, 0, board, { work: COOK.cut + 0.2 }); ok(board.item?.state === 'cut', '切った');
  botDo(g, 0, w.findTiles(T.PLATES)[0]); ok(g.players[0].holding?.kind === 'plate', '皿を取った');
  botDo(g, 0, board);                ok(g.players[0].holding?.contents?.length === 1, '盛り付けた');
  botDo(g, 0, w.findTiles(T.SERVE)[0]); ok(g.stats.served === 1, `配膳できた (score ${g.score}, 経過 ${g.time.toFixed(1)}秒)`);
}

// ------------------------------------------------------------ 全ステージのチェック
function neededFor(stage) {
  const need = new Set(['serve']);
  const all = { ...stage.recipes };
  for (const e of stage.script ?? []) Object.assign(all, e.recipes ?? {});
  for (const rid of Object.keys(all)) {
    for (const n of RECIPES[rid].need) {
      const [id, state] = n.split(':');
      need.add('crate:' + id);
      const d = INGREDIENTS[id];
      if (state === 'cut' || (state === 'grilled') || (state === 'boiled' && d.boil === 'cut')) need.add('board');
      if (state === 'grilled') need.add('grill');
      if (state === 'boiled') need.add('pot');
    }
  }
  need.add('plates');
  return need;
}
const label = (t) => t.type === T.CRATE ? 'crate:' + t.ing : t.type === T.PLATES ? 'plates' : t.type === T.SINK ? 'sink' : t.type;

function reachability(stage, settings) {
  const g = new Game(stage, settings);
  const w = g.world;
  const per = g.players.map(() => new Set());       // 届いた設備（プレイヤー別）
  let reach = g.players.map((p) => new Set([w.tileAt(p.x, p.y)]));
  const cyc = Math.max(60, ...w.platforms.map((p) => p.pp.total * 2), ...w.gimmicks.map((x) => (x.period ?? 0) * 3), ...w.script.map((e) => e.at + 30));
  const lever = w.allTiles().find((x) => x.type === T.LEVER);
  for (let t = 0; t <= cyc; t += 0.25) {
    w.updateGimmicks(t);
    if (lever && t % 5 === 0) w.pullLever(lever);   // レバーは5秒ごとに引いたことにする
    reach = reach.map((R, i) => {
      // 今立てるタイル（奈落以外の床）に限って BFS
      const seen = new Set(); const q = [];
      for (const tile of R) {
        if (!tile || tile.type === T.VOID || w.isSolid(tile)) continue;
        const [x, y] = w.tilePos(tile);
        const cx = Math.round(x), cy = Math.round(y);
        if (w.tileAt(cx + 0.5, cy + 0.5) !== tile) continue;
        q.push([cx, cy]); seen.add(tile);
      }
      while (q.length) {
        const [x, y] = q.shift();
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const n = w.tileAt(x + dx + 0.5, y + dy + 0.5);
          if (!n) continue;
          if (w.isSolid(n)) { per[i].add(label(n)); continue; }
          if (n.type === T.VOID || seen.has(n)) continue;
          seen.add(n); q.push([x + dx, y + dy]);
          if (n.type === T.WARP) {
            const o = w.allTiles().find((z) => z.type === T.WARP && z.warp === n.warp && z !== n);
            if (o && !seen.has(o)) { const [ox, oy] = w.tilePos(o); seen.add(o); q.push([Math.round(ox), Math.round(oy)]); }
          }
        }
      }
      return seen.size ? seen : R;
    });
  }
  return per;
}

console.log('\n[stages] 全ステージ');
for (const s of STAGES) {
  const lines = s.map.replace(/^\n+|\n+$/g, '').split('\n');
  const widths = new Set(lines.map((l) => l.length));
  ok(widths.size === 1, `${s.id}: マップの行の長さがそろっている ${[...widths]}`);
  ok(lines.join('').includes('@') && lines.join('').includes('&'), `${s.id}: 開始位置 @ & がある`);

  const per = reachability(s);
  const all = new Set([...per[0], ...per[1]]);
  const need = neededFor(s);
  const missing = [...need].filter((n) => !all.has(n));
  ok(missing.length === 0, `${s.id}: 必要な設備に手が届く（足りない: ${missing.join(', ')}）`);
  const g0 = new Game(s);
  if (g0.dirtyOn) ok(all.has('sink') && all.has('dirty'), `${s.id}: シンクと返却口に手が届く`);

  // ランダム操作で 3 分動かす（例外・埋まりがないか）
  const g = new Game(s, {}, { seed: 7 });
  let rnd = 99;
  const r = () => ((rnd = (rnd * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  let embedded = 0, err = null;
  try {
    for (let i = 0; i < 180 * 60 && !g.over; i++) {
      if (i % 20 === 0) g._in = g.players.map(() => ({ mx: Math.round(r() * 2 - 1), my: Math.round(r() * 2 - 1), action: r() < 0.3, throw: r() < 0.05, dash: r() < 0.05, work: r() < 0.5 }));
      g.step(g._in.map((x, k) => (i % 20 === 0 ? x : { ...x, action: false, throw: false, dash: false })));
      for (const p of g.players) if (p.fallT <= 0 && g.world.isSolid(g.world.tileAt(p.x, p.y))) embedded++;
      if (i % 30 === 0) for (let k = 0; k < g.players.length; k++) { const a = advise(g, k, { mode: 2 }); if (!a?.text) throw new Error('アドバイスが空'); }
    }
  } catch (e) { err = e; }
  ok(!err, `${s.id}: 3分動かしても例外が出ない ${err?.stack ?? ''}`);
  ok(embedded === 0, `${s.id}: プレイヤーが壁に埋まらない (${embedded} フレーム)`);
  const split = [...need].filter((n) => !(per[0].has(n) && per[1].has(n)));
  console.log(`  ${s.id.padEnd(5)} ${s.name.padEnd(12, '　')} 星 ${s.stars.join('/')}  片方しか届かない設備: ${split.join(', ') || 'なし'}`);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
