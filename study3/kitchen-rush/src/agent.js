// Teammate AI（人間と一緒に料理するCPU）
// study1/server の Task AI（agent_ai.py / planner.py / executor.py）を、このゲーム用に JS で作り直したもの。
// 能力は ref の実験条件と同じ名前・同じ値の性格パラメータで決まる（高精度 / 低精度）。
//
//   1. タスク選択（高レベル）: 候補タスクの優先度にボルツマン選択（softmax: 優先度 / hl_temp）
//                              hl_temp が低いほど最善のタスクを選ぶ。焦り時は温度が2倍（ref と同じ挙動）
//   2. 目標の選択（低レベル）: accuracy の確率で最寄りの設備、外れると同じ種類の別の設備（遠回り）
//                              材料取りでは accuracy を外すと、たまに要らない材料を取ってくる
//   3. 移動: 最短経路（BFS）。detour_rate / ll_temp に応じて寄り道を挟む
//   4. 迷い: タスクを切り替えるとき hesitation_rate の確率で 0.4〜1.4 秒止まる
//   5. 思考時間: 1つの操作のあと think_time_base + 乱数×think_time_variance 秒待つ（焦り時は ×0.6）
//   6. 歩く速さ: move_speed（人間の何倍か）。ref にはない項目で、高精度・低精度とも同じ値
//
// DOM に依存しない（node のテストからも使う）。step(g) が毎フレームの入力 {mx,my,action,work} を返す。
import { T } from './world.js';
import { INGREDIENTS } from './data/ingredients.js';
import { RECIPES, matchRecipe, isPartialOf } from './data/recipes.js';
import { canPlate } from './game.js';

// study1/server/condition.json の Task AI 高・低と同じ値
export const AI_PRESETS = {
  high: {
    label: '高精度', move_speed: 0.7, hl_temp: 3, ll_temp: 3, accuracy: 0.92, optimal_rate: 0.85, hesitation_rate: 0.05,
    detour_rate: 0.05, think_time_base: 0.3, think_time_variance: 0.3, urgency_threshold: 12, panic_error_bonus: 0.15,
  },
  low: {
    label: '低精度', move_speed: 0.7, hl_temp: 35, ll_temp: 0.5, accuracy: 0.40, optimal_rate: 0.45, hesitation_rate: 0.45,
    detour_rate: 0.25, think_time_base: 0.3, think_time_variance: 0.3, urgency_threshold: 12, panic_error_bonus: 0.15,
  },
};

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const cellOf = (w, t) => { const [x, y] = w.tilePos(t); return [Math.round(x), Math.round(y)]; };
const walkable = (w, t) => t && !w.isSolid(t) && t.type !== T.VOID;

// プレイヤーから歩いて届く床（距離つき）と、その隣の固いタイル（設備）までの距離
function survey(g, p, block = null) {
  const w = g.world;
  const sx = Math.floor(p.x), sy = Math.floor(p.y);
  const dist = new Map(), prev = new Map(), stations = new Map();
  const key = (x, y) => x + ',' + y;
  if (!walkable(w, w.tileAt(sx + 0.5, sy + 0.5))) return { dist, prev, stations, key };
  dist.set(key(sx, sy), 0);
  const q = [[sx, sy]];
  while (q.length) {
    const [x, y] = q.shift();
    const d = dist.get(key(x, y));
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy, k = key(nx, ny);
      const t = w.tileAt(nx + 0.5, ny + 0.5);
      if (!t) continue;
      if (w.isSolid(t)) { if (!stations.has(t) || stations.get(t).d > d + 1) stations.set(t, { d: d + 1, from: [x, y] }); continue; }
      if (t.type === T.VOID || dist.has(k)) continue;
      if (block && block[0] === nx && block[1] === ny) continue;
      dist.set(k, d + 1); prev.set(k, [x, y]); q.push([nx, ny]);
    }
  }
  return { dist, prev, stations, key };
}

// その食材を使う一番古い注文の状態
function targetState(g, id) {
  for (const o of g.orders) for (const n of RECIPES[o.rid].need) { const [i, st] = n.split(':'); if (i === id) return st; }
  return null;
}
// 食材 it を target にするための次の作業
function nextStep(it, target) {
  const d = INGREDIENTS[it.id];
  if (!target) return 'trash';
  if (it.state === target) return 'plate';
  if (it.state === 'burnt') return 'trash';
  if (target === 'grilled' && it.state === d.grill) return 'grill';
  if (target === 'boiled' && it.state === d.boil) return 'pot';
  if (it.state === 'raw' && d.cut) return 'board';
  return 'trash';
}
// 注文に対して、まだ誰も用意していない材料（古い注文から）
function missing(g) {
  const pool = [];
  const add = (it) => { if (!it) return; if (it.kind === 'ing') pool.push(it); if (it.kind === 'plate') pool.push(...it.contents); };
  for (const p of g.players) add(p.holding);
  for (const t of g.world.allTiles()) { add(t.item); if (t.cook) pool.push(...t.cook.contents.filter((c) => c.state !== 'burnt')); }
  for (const fi of g.floorItems) add(fi.item);
  for (const pr of g.projectiles) add(pr.item);
  const out = [];
  for (const o of g.orders) for (const n of RECIPES[o.rid].need) {
    const id = n.split(':')[0];
    const i = pool.findIndex((x) => x.id === id);
    if (i >= 0) pool.splice(i, 1); else out.push(id);
  }
  return out;
}
const fitsPlate = (g, contents, add) => g.orders.some((o) => isPartialOf([...contents, ...add], o.rid));
const completeFor = (g, contents) => { const r = contents.length ? matchRecipe(contents) : null; return r && g.orders.some((o) => o.rid === r) ? r : null; };

export class TeammateAI {
  constructor(idx = 1, level = 'high', seed = 1) {
    this.idx = idx;
    this.level = level;
    this.p = { ...AI_PRESETS[level] };
    this.rng = mulberry32(seed);
    this.task = null; this.prevName = null;
    this.wait = 0.8;                 // 開始直後は少し様子を見る
    this.path = null; this.phase = 'go'; this.faceN = 0; this.workT = 0;
    this.stuckT = 0; this.replans = 0; this.lastPos = null;
    this.history = [];               // 選んだタスクの記録（分析用）
  }

  // ---------------------------------------------------------------- 毎フレーム
  step(g) {
    const me = g.players[this.idx];
    if (!me || me.fallT > 0 || me.stunT > 0) { this.task = null; this.path = null; return {}; }
    me.speedMul = this.p.move_speed;   // AI は人間より遅く歩く（動きを目で追えるように）
    const dt = 1 / 60;
    if (this.wait > 0) { this.wait -= dt; return {}; }
    if (!this.task || !this.task.valid()) {
      const t = this.decide(g, me);
      if (!t) { this.wait = 0.25; return {}; }
      this.history.push({ t: +g.time.toFixed(2), task: t.name });
      const switching = this.prevName && t.name !== this.prevName;
      this.task = t; this.prevName = t.name;
      this.path = null; this.phase = 'go'; this.faceN = 0; this.workT = 0; this.stuckT = 0; this.replans = 0;
      if (switching && this.rng() < this.p.hesitation_rate) { this.wait = 0.4 + this.rng(); return {}; }
    }
    return this.execute(g, me);
  }

  urgent(g) { return g.orders.some((o) => o.t <= this.p.urgency_threshold); }
  finish(g) {
    this.task = null;
    this.wait = (this.p.think_time_base + this.rng() * this.p.think_time_variance) * (this.urgent(g) ? 0.6 : 1);
  }

  // ---------------------------------------------------------------- 実行（移動 → 向く → 操作）
  execute(g, me) {
    const w = g.world, task = this.task;
    const [tx, ty] = cellOf(w, task.tile);
    if (this.phase === 'go') {
      if (!this.path) {
        this.path = this.plan(g, me, task.tile);
        if (!this.path) { this.task = null; this.wait = 0.3; return {}; }
      }
      // 動けていない（相手にふさがれた等）ときは経路を引き直す
      const moved = this.lastPos ? Math.hypot(me.x - this.lastPos[0], me.y - this.lastPos[1]) : 1;
      this.lastPos = [me.x, me.y];
      this.stuckT = moved < 0.004 ? this.stuckT + 1 / 60 : 0;
      if (this.stuckT > 0.7) {
        this.stuckT = 0; this.path = null;
        if (++this.replans > 4) { this.task = null; this.wait = 0.3 + this.rng() * 0.5; }
        return {};
      }
      while (this.path.length) {
        const [cx, cy] = this.path[0];
        const dx = cx + 0.5 - me.x, dy = cy + 0.5 - me.y;
        if (Math.hypot(dx, dy) < 0.14) { this.path.shift(); continue; }
        return { mx: Math.abs(dx) > 0.07 ? Math.sign(dx) : 0, my: Math.abs(dy) > 0.07 ? Math.sign(dy) : 0 };
      }
      // 着いたが、隣でなくなっていたら（動く床など）引き直す
      const mx0 = Math.floor(me.x), my0 = Math.floor(me.y);
      if (Math.abs(tx - mx0) + Math.abs(ty - my0) !== 1) { this.path = null; if (++this.replans > 4) this.task = null; return {}; }
      this.phase = 'face';
    }
    const fx = tx - Math.floor(me.x), fy = ty - Math.floor(me.y);
    if (this.phase === 'face') {
      if (++this.faceN >= 5) this.phase = 'act';
      return { mx: Math.sign(fx), my: Math.sign(fy) };
    }
    // act
    if (task.mode === 'interact') { this.finish(g); return { action: true }; }
    this.workT += 1 / 60;
    if (task.done() || this.workT > 8) { this.finish(g); return {}; }
    return { work: true };
  }

  // 目標の隣の床までの経路（ref の executor と同じく寄り道あり）
  plan(g, me, tile) {
    const w = g.world;
    const mate = g.players[1 - this.idx];
    const block = mate && mate.fallT <= 0 ? [Math.floor(mate.x), Math.floor(mate.y)] : null;
    let s = survey(g, me, block);
    let info = s.stations.get(tile);
    if (!info && block) { s = survey(g, me); info = s.stations.get(tile); }
    if (!info) return null;
    const path = [];
    let c = info.from;
    while (c && s.prev.has(s.key(...c))) { path.unshift(c); c = s.prev.get(s.key(...c)); }
    // 寄り道: ll_temp が低いほど多い（ref: detour_rate / ll_temp、上限 0.5）
    const eff = Math.min(this.p.detour_rate / Math.max(this.p.ll_temp, 0.01), 0.5);
    const out = [];
    for (const cell of path) {
      out.push(cell);
      if (this.rng() < eff * 0.3) {
        const opts = DIRS.map(([dx, dy]) => [cell[0] + dx, cell[1] + dy]).filter(([x, y]) => walkable(w, w.tileAt(x + 0.5, y + 0.5)));
        if (opts.length) { const o = opts[Math.floor(this.rng() * opts.length)]; out.push(o, cell); }
      }
    }
    return out;
  }

  // ---------------------------------------------------------------- タスク選択
  decide(g, me) {
    const cands = this.candidates(g, me);
    if (!cands.length) return null;
    cands.sort((a, b) => b.pri - a.pri);
    // ボルツマン選択: P ∝ exp(優先度 / 温度)。焦り時は温度2倍（ref と同じ）
    const temp = this.p.hl_temp * (this.urgent(g) ? 2 : 1);
    const m = cands[0].pri / temp;
    const ws = cands.map((c) => Math.exp(c.pri / temp - m));
    let r = this.rng() * ws.reduce((a, b) => a + b, 0);
    for (let i = 0; i < cands.length; i++) { r -= ws[i]; if (r <= 0) return cands[i]; }
    return cands[0];
  }

  // 同じ役割の設備がいくつかあるとき: accuracy の確率で最寄り、外れると別のもの
  pick(g, list, s) {
    if (!list.length) return null;
    const sorted = [...list].sort((a, b) => s.stations.get(a).d - s.stations.get(b).d);
    const acc = this.p.accuracy - (this.urgent(g) ? this.p.panic_error_bonus : 0);
    if (sorted.length === 1 || this.rng() < acc) return sorted[0];
    return sorted[1 + Math.floor(this.rng() * (sorted.length - 1))];
  }

  candidates(g, me) {
    const w = g.world;
    const s = survey(g, me);
    const mate = g.players[1 - this.idx];
    const ms = mate ? survey(g, mate) : { stations: new Map() };
    const reach = [...s.stations.keys()];
    const of = (pred) => reach.filter(pred);
    // 受け渡し台: 相手と床が分かれているときだけ、両方が届くカウンターを受け渡しに使う
    const separated = mate && ![...s.dist.keys()].some((k) => ms.dist?.has(k));
    const relays = separated ? of((t) => t.type === T.COUNTER && ms.stations.has(t)) : [];
    const shared = new Set(relays);
    const emptyCounters = of((t) => t.type === T.COUNTER && !t.item && !t.fire);
    const stageCounters = emptyCounters.filter((t) => !shared.has(t));   // 自分だけの置き場（受け渡し台をふさがない）
    const emptyRelays = relays.filter((t) => !t.item);
    const mateCanReach = (type) => [...ms.stations.keys()].some((t) => t.type === type);
    const canReach = (type) => reach.some((t) => t.type === type);
    const out = [];
    const add = (pri, name, tile, mode = 'interact', valid = () => true, done = () => true) => { if (tile) out.push({ pri, name, tile, mode, valid, done }); };
    const h = me.holding;
    const fires = of((t) => t.fire);

    // ---- 火事
    if (fires.length) {
      if (h?.kind === 'ext') { const f = this.pick(g, fires, s); add(98, 'extinguish', f, 'spray', () => f.fire && me.holding?.kind === 'ext', () => !f.fire); }
      else if (!h) { const e = of((t) => t.item?.kind === 'ext')[0]; add(95, 'get_extinguisher', e, 'interact', () => e.item?.kind === 'ext' && !me.holding); }
    }

    if (h) {
      const place = (pri, name, tile) => add(pri, name, tile, 'interact', () => me.holding === h && (!tile.item || tile.item.kind === 'plate'));
      if (h.kind === 'ext') place(fires.length ? 10 : 70, 'put_extinguisher', this.pick(g, stageCounters.length ? stageCounters : emptyCounters, s));
      else if (h.kind === 'dirty') {
        add(80, 'to_sink', this.pick(g, of((t) => t.type === T.SINK), s), 'interact', () => me.holding === h);
        if (!canReach(T.SINK)) place(70, 'relay', this.pick(g, emptyRelays, s));
      } else if (h.kind === 'plate') {
        const rid = completeFor(g, h.contents);
        if (rid) {
          add(100, 'serve', this.pick(g, of((t) => t.type === T.SERVE), s), 'interact', () => me.holding === h);
          if (!canReach(T.SERVE)) place(70, 'relay', this.pick(g, emptyRelays, s));
        } else {
          // 鍋・フライパンのできあがりを盛る
          const cooked = of((t) => t.cook?.done && !t.cook.burnt && t.cook.contents.length && t.cook.contents.every(canPlate) && fitsPlate(g, h.contents, t.cook.contents));
          add(90, 'plate_cooked', this.pick(g, cooked, s), 'interact', () => me.holding === h);
          // 台の上の材料を盛る
          const ready = of((t) => t.item?.kind === 'ing' && canPlate(t.item) && fitsPlate(g, h.contents, [t.item]));
          add(80, 'plate_item', this.pick(g, ready, s), 'interact', () => me.holding === h);
          if (h.contents.length && !g.orders.some((o) => isPartialOf(h.contents, o.rid))) add(60, 'trash_plate', this.pick(g, of((t) => t.type === T.TRASH), s), 'interact', () => me.holding === h);
          place(45, 'stage_plate', this.pick(g, stageCounters.length ? stageCounters : emptyCounters, s));
          if (!canReach(T.SERVE) && h.contents.length) place(55, 'relay', this.pick(g, emptyRelays, s));
        }
      } else if (h.kind === 'ing') {
        const step = nextStep(h, targetState(g, h.id));
        const station = { board: T.BOARD, grill: T.GRILL, pot: T.POT }[step];
        if (station) {
          const ok = of((t) => t.type === station && (station === T.BOARD ? !t.item : (!t.cook.contents.length || (t.cook.contents[0].id === h.id && t.cook.contents.length < 3 && !t.cook.done && h.id !== 'rice'))));
          add(80, 'to_' + step, this.pick(g, ok, s), 'interact', () => me.holding === h);
          if (!ok.length) place(canReach(station) ? 30 : 70, 'relay', this.pick(g, emptyRelays, s));
        } else if (step === 'plate') {
          const plates = of((t) => t.item?.kind === 'plate' && fitsPlate(g, t.item.contents, [h]));
          add(80, 'onto_plate', this.pick(g, plates, s), 'interact', () => me.holding === h);
          // 皿を置く場所を1つ残しておく（置き場を材料で埋めると皿を出せなくなる）
          const hasPlate = of((t) => t.item?.kind === 'plate').length > 0;
          const spots = stageCounters.length ? stageCounters : emptyCounters;
          if ((canReach(T.PLATES) || canReach(T.SINK)) && (hasPlate || spots.length >= 2)) place(60, 'stage_item', this.pick(g, spots, s));
          else place(70, 'relay', this.pick(g, emptyRelays, s));
        } else {
          add(60, 'trash', this.pick(g, of((t) => t.type === T.TRASH), s), 'interact', () => me.holding === h);
        }
        place(20, 'put_down', this.pick(g, stageCounters.length ? stageCounters : emptyCounters, s));
      }
      return out;
    }

    // ---- 手ぶら
    const free = () => !me.holding;
    const takeFrom = (pri, name, tile) => add(pri, name, tile, 'interact', () => free() && !!tile.item);
    // 完成した皿を運ぶ
    if (canReach(T.SERVE)) {
      const done = of((t) => t.item?.kind === 'plate' && completeFor(g, t.item.contents));
      takeFrom(100, 'pick_complete', this.pick(g, done, s));
    }
    // 焦げを出す
    const bt = this.pick(g, of((t) => t.cook?.burnt && t.cook.contents.length && !t.fire), s);
    add(85, 'remove_burnt', bt, 'interact', () => free() && bt.cook.burnt && bt.cook.contents.length > 0);
    // できあがりのために皿を持つ
    const cookedReady = of((t) => t.cook?.done && !t.cook.burnt && t.cook.contents.length);
    const stagedPlates = of((t) => t.item?.kind === 'plate' && g.orders.some((o) => isPartialOf(t.item.contents, o.rid)));
    const plateSources = of((t) => (t.type === T.PLATES && t.plates > 0) || (t.type === T.SINK && t.clean > 0));
    if (cookedReady.length && !g.players.some((q) => q.holding?.kind === 'plate')) {
      const pl = stagedPlates.find((t) => fitsPlate(g, t.item.contents, cookedReady[0].cook.contents));
      if (pl) takeFrom(88, 'take_plate', pl); else add(86, 'get_plate', this.pick(g, plateSources, s), 'interact', free);
    }
    // 切る
    const chop = of((t) => t.type === T.BOARD && t.item?.kind === 'ing' && t.item.state === 'raw' && INGREDIENTS[t.item.id].cut && targetState(g, t.item.id) && targetState(g, t.item.id) !== 'raw');
    for (const b of chop) {
      const it = b.item;
      add(80, 'chop', b, 'work', () => free() && b.item === it && it.state === 'raw', () => b.item !== it || it.state !== 'raw');
    }
    // 皿洗い
    if (g.dirtyOn) {
      const noPlates = w.findTiles(T.PLATES).every((t) => t.plates === 0);
      const sink = of((t) => t.type === T.SINK && t.dirty > 0)[0];
      if (sink) add(noPlates ? 90 : 55, 'wash', sink, 'work', () => free() && sink.dirty > 0, () => sink.dirty === 0);
      const dirty = of((t) => t.type === T.DIRTY && t.dirty > 0)[0];
      add(noPlates ? 88 : 58, 'get_dirty', dirty, 'interact', () => free() && dirty.dirty > 0);
    }
    // 台の上の物を次の工程へ運ぶ（相手から渡された物も含む）
    for (const t of of((x) => (x.type === T.COUNTER || (x.type === T.BOARD && x.item?.state !== 'raw')) && x.item?.kind === 'ing')) {
      const it = t.item, step = nextStep(it, targetState(g, it.id));
      const station = { board: T.BOARD, grill: T.GRILL, pot: T.POT }[step];
      if (station && reach.some((x) => x.type === station && (station === T.BOARD ? !x.item : !x.cook.done))) takeFrom(shared.has(t) ? 74 : 70, 'carry_' + step, t);
      if (step === 'plate' && stagedPlates.some((p) => fitsPlate(g, p.item.contents, [it]))) takeFrom(t.type === T.BOARD ? 78 : 75, 'carry_to_plate', t);
      else if (step === 'plate' && t.type === T.BOARD) takeFrom(62, 'clear_board', t);   // 皿がなくても、まな板は空けておく
      if (step === 'trash' && !shared.has(t)) takeFrom(35, 'clear_counter', t);
    }
    // 相手が置いた皿を受け取る（配膳口が自分の側にあるとき）
    if (canReach(T.SERVE)) for (const t of relays.filter((x) => x.item?.kind === 'plate' && x.item.contents.length)) {
      if (!completeFor(g, t.item.contents)) takeFrom(65, 'take_relay_plate', t);
    }
    // 材料を取りに行く（相手が持っている材料は避ける。精度が低いと関係ない材料を取ることがある）
    const need = missing(g);
    const mateIng = mate?.holding?.kind === 'ing' ? mate.holding.id : null;
    const crates = of((t) => t.type === T.CRATE);
    const want = need.filter((id) => id !== mateIng && crates.some((c) => c.ing === id));
    if (want.length) {
      const acc = this.p.accuracy - (this.urgent(g) ? this.p.panic_error_bonus : 0);
      const wrong = this.rng() > acc && this.rng() < 0.5;
      const id = wrong ? crates[Math.floor(this.rng() * crates.length)].ing : want[0];
      add(60, 'fetch_' + id, this.pick(g, crates.filter((c) => c.ing === id), s), 'interact', free);
    }
    // 皿を用意しておく（盛れる材料が待っているなら急ぐ）
    const waiting = of((t) => t.item?.kind === 'ing' && canPlate(t.item) && targetState(g, t.item.id) === t.item.state).length;
    if (!stagedPlates.length && g.orders.length && (stageCounters.length || emptyCounters.length)) add(waiting ? 76 : 50, 'get_plate', this.pick(g, plateSources, s), 'interact', free);
    return out;
  }
}
