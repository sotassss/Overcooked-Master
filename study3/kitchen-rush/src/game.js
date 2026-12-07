// ゲームのルールと状態更新。DOM に依存しない。
import { World, T, FLAMMABLE } from './world.js';
import { INGREDIENTS, COOK } from './data/ingredients.js';
import { RECIPES, matchRecipe } from './data/recipes.js';

export const DT = 1 / 60;
const R = 0.32;            // プレイヤー半径（タイル単位）
const REACH = 0.8;         // 正面タイルを見る距離
const RESPAWN = 5;         // 奈落から戻るまで（秒）
const THROW_SPEED = 11;
const THROW_RANGE = 7;
const MAX_ORDERS = 5;
const PLATE_MAX = 5;

export const DEFAULT_SETTINGS = {
  timeMul: 1, orderIntervalMul: 1, orderTimeMul: 1, gimmickSpeedMul: 1,
  cookTimeMul: 1, moveSpeedMul: 1, thresholdMul: 1, dirtyPlates: 'stage', infiniteTime: false,
};

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const ing = (id, state = 'raw') => ({ kind: 'ing', id, state, prog: 0 });
export const plate = () => ({ kind: 'plate', contents: [] });

export function canPlate(item) {
  return item?.kind === 'ing' && INGREDIENTS[item.id].plate.includes(item.state);
}

export class Game {
  constructor(stage, settings = {}, opts = {}) {
    this.stage = stage;
    this.s = { ...DEFAULT_SETTINGS, ...settings };
    this.world = new World(stage);
    this.recipes = { ...stage.recipes };   // 途中で注文の種類が増えることがある
    this.rng = mulberry32(opts.seed ?? 12345);
    this.events = []; // 効果音や演出のためのイベント
    this.time = 0;          // 経過時間（実時間）
    this.gtime = 0;         // ギミック時計
    this.timeLimit = (stage.time ?? 180) * this.s.timeMul;
    this.over = false;
    this.score = 0; this.combo = 0;
    this.stats = { served: 0, failed: 0, wrong: 0, tips: 0 };
    this.orders = [];
    this.orderT = 0;
    this.orderInterval = (stage.orderInterval ?? 18) * this.s.orderIntervalMul;
    this.floorItems = [];
    this.projectiles = [];
    this.pendingDirty = [];
    this.dirtyOn = this.s.dirtyPlates === 'stage' ? !!stage.dirtyPlates
      : this.s.dirtyPlates === 'on';
    const plateCount = stage.plates ?? 4;
    for (const t of this.world.findTiles(T.PLATES)) t.plates = this.dirtyOn ? plateCount : Infinity;
    this.extHome = this.world.allTiles().filter((t) => t.extHome);
    // 研究用ステージ: 受け渡し台と配膳口に役割の印を付け、行動ログを取る
    this.log = [];
    const rs = stage.research;
    if (rs) for (const [role, cells] of Object.entries(rs)) for (const [x, y] of cells) this.world.grid[y][x].role = role;

    this.players = this.world.starts.slice(0, 2).map((s, i) => ({
      id: i, x: s[0] + 0.5, y: s[1] + 0.5, vx: 0, vy: 0, face: [0, 1],
      holding: null, dashT: 0, dashCd: 0, fallT: 0, onWarp: false, spawn: s,
      work: false, target: null,
    }));
    this.cookMul = this.s.cookTimeMul;
    // 最初の注文は2件
    this.addOrder(); this.addOrder();
  }

  // ------------------------------------------------------------------ 注文
  addOrder() {
    const w = this.recipes;
    const ids = Object.keys(w);
    let sum = ids.reduce((a, k) => a + w[k], 0);
    let r = this.rng() * sum, id = ids[0];
    for (const k of ids) { r -= w[k]; if (r <= 0) { id = k; break; } }
    const max = RECIPES[id].time * this.s.orderTimeMul;
    this.orders.push({ rid: id, t: max, max, uid: Math.floor(this.rng() * 1e9) });
  }

  serve(p, tile) {
    const at = tile ? this.tc(tile) : {};
    const recipe = matchRecipe(p.contents);
    const idx = recipe ? this.orders.findIndex((o) => o.rid === recipe) : -1;
    if (idx < 0) {
      this.stats.wrong++;
      this.events.push({ type: 'wrong', ...at });
    } else {
      const o = this.orders[idx];
      const tip = Math.ceil(8 * Math.max(0, o.t / o.max));
      this.combo = idx === 0 ? Math.min(4, this.combo + 1) : 1;
      const gain = RECIPES[recipe].points + tip * this.combo;
      this.score += gain;
      this.stats.served++; this.stats.tips += tip * this.combo;
      this.orders.splice(idx, 1);
      this.events.push({ type: 'serve', gain, ...at });
      if (this.orders.length === 0) { this.addOrder(); this.orderT = 0; }
    }
    if (this.dirtyOn) this.pendingDirty.push(6);
  }

  // タイルの中心（ワールド座標）
  tc(t) { const [x, y] = this.world.tilePos(t); return { x: x + 0.5, y: y + 0.5 }; }

  // 皿や消火器を失ったら元の場所に戻す
  lose(item) {
    if (!item) return;
    if (item.kind === 'plate') {
      const ps = this.world.findTiles(T.PLATES)[0];
      if (ps && this.dirtyOn) ps.plates++;
    } else if (item.kind === 'dirty') {
      const ps = this.world.findTiles(T.PLATES)[0];
      if (ps && this.dirtyOn) ps.plates += item.count;
    } else if (item.kind === 'ext') {
      const home = this.extHome.find((t) => !t.item) ?? this.extHome[0];
      if (home && !home.item) home.item = { kind: 'ext' };
    }
  }

  // ------------------------------------------------------------------ 置く・取る
  // item を tile に置けたら true（item は tile 側に移る）
  tryPlace(tile, item) {
    if (!tile || tile.fire) return false;
    switch (tile.type) {
      case T.COUNTER: case T.CONVEYOR: case T.BOARD: {
        if (tile.type === T.BOARD && !tile.item && item.kind !== 'ing' && item.kind !== 'plate') return false;
        if (!tile.item) { tile.item = item; return true; }
        // 皿の上に食材を載せる
        if (tile.item.kind === 'plate' && canPlate(item) && tile.item.contents.length < PLATE_MAX) {
          tile.item.contents.push(item); return true;
        }
        return false;
      }
      case T.POT: case T.GRILL: return this.addToCook(tile, item);
      case T.PLATES:
        if (item.kind === 'plate' && item.contents.length === 0 && this.dirtyOn) { tile.plates++; return true; }
        return false;
      case T.TRASH:
        if (item.kind === 'ing') { this.events.push({ type: 'trash' }); return true; }
        return false;
      case T.SINK:
        if (item.kind === 'dirty') { tile.dirty += item.count; return true; }
        return false;
      case T.SERVE:
        if (item.kind === 'plate' && item.contents.length) { this.serve(item, tile); return true; }
        return false;
      default: return false;
    }
  }

  addToCook(tile, item) {
    if (item.kind !== 'ing') return false;
    const c = tile.cook, d = INGREDIENTS[item.id];
    const isPot = tile.type === T.POT;
    const need = isPot ? d.boil : d.grill;
    if (!need || item.state !== need) return false;
    const cap = isPot ? COOK.potCapacity : 1;
    if (c.contents.length >= cap || c.done || c.burnt) return false;
    if (c.contents.length && c.contents[0].id !== item.id) return false;
    if (item.id === 'rice' && c.contents.length) return false; // 米は1つで1人前
    // 追加すると進捗が薄まる
    c.prog = c.prog * c.contents.length / (c.contents.length + 1);
    c.contents.push(item);
    return true;
  }

  takeFrom(tile) {
    if (!tile || tile.fire) return null;
    switch (tile.type) {
      case T.CRATE: return ing(tile.ing);
      case T.COUNTER: case T.CONVEYOR: case T.BOARD: {
        const it = tile.item; tile.item = null; return it;
      }
      case T.PLATES:
        if (tile.plates > 0) { tile.plates--; return plate(); }
        return null;
      case T.DIRTY:
        if (tile.dirty > 0) { const n = tile.dirty; tile.dirty = 0; return { kind: 'dirty', count: n }; }
        return null;
      case T.SINK:
        if (tile.clean > 0) { tile.clean--; return plate(); }
        return null;
      case T.POT: case T.GRILL: {
        const c = tile.cook;
        if (c.burnt && c.contents.length) {
          const it = ing(c.contents[0].id, 'burnt');
          tile.cook = { ...c, contents: [], prog: 0, done: false, burnT: 0, burnt: false, fireT: 0 };
          return it;
        }
        if (c.done && c.contents.length === 1) {
          const it = c.contents[0];
          Object.assign(c, { contents: [], prog: 0, done: false, burnT: 0, burnt: false, fireT: 0 });
          return it;
        }
        return null;
      }
      default: return null;
    }
  }

  // 正面のタイルを決める（斜め向きなら縦横も試す）
  facing(p) {
    const w = this.world;
    const [fx, fy] = p.face;
    const cands = [[fx, fy]];
    if (fx && fy) { cands.push(Math.abs(fx) >= Math.abs(fy) ? [Math.sign(fx), 0] : [0, Math.sign(fy)]); cands.push(Math.abs(fx) >= Math.abs(fy) ? [0, Math.sign(fy)] : [Math.sign(fx), 0]); }
    let first = null;
    for (const [dx, dy] of cands) {
      const len = Math.hypot(dx, dy) || 1;
      const tx = p.x + (dx / len) * REACH, ty = p.y + (dy / len) * REACH;
      const t = w.tileAt(tx, ty);
      if (!first) first = { tile: t, x: tx, y: ty };
      if (t && w.isSolid(t)) return { tile: t, x: tx, y: ty };
    }
    return first;
  }

  // アクションキー
  action(p) {
    if (p.fallT > 0) return;
    const f = this.facing(p);
    const t = f?.tile;
    const w = this.world;
    const h = p.holding;

    // レバー（何を持っていても引ける）
    if (t?.type === T.LEVER) {
      if (w.pullLever(t)) this.events.push({ type: 'lever', ...this.tc(t) });
      return;
    }

    // 床（正面が立てるタイル）: 落ちているものを拾う／置く
    if (!t || !w.isSolid(t)) {
      if (!h) {
        const fi = this.nearestFloorItem(f ? f.x : p.x, f ? f.y : p.y, 0.75) ?? this.nearestFloorItem(p.x, p.y, 0.6);
        if (fi) { this.floorItems.splice(this.floorItems.indexOf(fi), 1); p.holding = fi.item; this.events.push({ type: 'pick' }); }
      } else if (t && f) {
        this.dropToFloor(h, f.x, f.y); p.holding = null;
      }
      return;
    }

    if (!h) {
      const it = this.takeFrom(t);
      if (it) { p.holding = it; this.events.push({ type: 'pick' }); }
      return;
    }

    // 皿を持っている: 正面の食材や鍋の中身を皿に盛る
    if (h.kind === 'plate') {
      if ((t.type === T.POT || t.type === T.GRILL) && t.cook.done && !t.cook.burnt && t.cook.contents.length) {
        if (t.cook.contents.every(canPlate) && h.contents.length + t.cook.contents.length <= PLATE_MAX) {
          h.contents.push(...t.cook.contents);
          Object.assign(t.cook, { contents: [], prog: 0, done: false, burnT: 0, burnt: false, fireT: 0 });
          this.events.push({ type: 'plate' });
        }
        return;
      }
      if ((t.type === T.COUNTER || t.type === T.BOARD || t.type === T.CONVEYOR) && t.item?.kind === 'ing' && !t.fire) {
        if (canPlate(t.item) && h.contents.length < PLATE_MAX) {
          h.contents.push(t.item); t.item = null; this.events.push({ type: 'plate' });
        }
        return;
      }
      if (t.type === T.TRASH && h.contents.length) { h.contents = []; this.events.push({ type: 'trash' }); return; }
    }

    const served = this.stats.served;
    if (this.tryPlace(t, h)) {
      p.holding = null;
      this.events.push({ type: 'place' });
      this.record(p.id, t, h, served);
    }
  }

  nearestFloorItem(x, y, r) {
    let best = null, bd = r * r;
    for (const fi of this.floorItems) {
      const d = (fi.x - x) ** 2 + (fi.y - y) ** 2;
      if (d < bd) { bd = d; best = fi; }
    }
    return best;
  }

  dropToFloor(item, x, y) {
    const t = this.world.tileAt(x, y);
    if (!t || t.type === T.VOID) { this.lose(item); this.events.push({ type: 'splash', x, y }); return; }
    // タイルの中心に寄せる
    const [tx, ty] = this.world.tilePos(t);
    this.floorItems.push({ item, x: tx + 0.5, y: ty + 0.5 });
  }

  throwItem(p) {
    const h = p.holding;
    if (!h || h.kind !== 'ing' || p.fallT > 0) return;
    if (!INGREDIENTS[h.id].throwable.includes(h.state)) return;
    p.holding = null;
    const len = Math.hypot(...p.face) || 1;
    const dx = p.face[0] / len, dy = p.face[1] / len;
    this.projectiles.push({ item: h, x: p.x + dx * 0.4, y: p.y + dy * 0.4, vx: dx * THROW_SPEED, vy: dy * THROW_SPEED, dist: 0, from: p.id });
    this.events.push({ type: 'throw' });
  }

  // 行動ログ（研究用ステージのみ）
  record(pid, tile, item, servedBefore, thrown = false) {
    if (!this.stage.research) return;
    const what = item.kind === 'plate' ? 'plate:' + item.contents.map((c) => c.id + ':' + c.state).join('+') : item.kind === 'ing' ? item.id + ':' + item.state : item.kind;
    const t = +this.time.toFixed(2);
    if (tile.role === 'pass') this.log.push({ t, kind: 'handoff', by: pid, what, thrown });
    if (tile.type === T.SERVE) this.log.push({ t, kind: 'serve', by: pid, window: tile.role ?? 'serve', what, ok: servedBefore != null && this.stats.served > servedBefore });
  }

  // 依存行動の集計（1P = 人間）。reliance = チームの配膳口で出た皿 / 1P が関わった配膳
  researchSummary(pid = 0) {
    if (!this.stage.research) return null;
    const handoffs = this.log.filter((e) => e.kind === 'handoff' && e.by === pid).length;
    const teamServes = this.log.filter((e) => e.kind === 'serve' && e.ok && e.window === 'teamServe').length;
    const selfServes = this.log.filter((e) => e.kind === 'serve' && e.ok && e.window === 'selfServe' && e.by === pid).length;
    const total = teamServes + selfServes;
    return { aiLevel: this.aiLevel ?? null, handoffs, teamServes, selfServes, reliance: total ? teamServes / total : null, log: this.log };
  }

  // ------------------------------------------------------------------ 更新
  // inputs: [{mx,my, action, throw, dash, work}] （action/throw/dash は押した瞬間だけ true）
  step(inputs) {
    if (this.over) return;
    const dt = DT;
    this.time += dt;
    const prevG = this.gtime;
    this.gtime += dt * this.s.gimmickSpeedMul;

    // 動く床に乗っているものを記録
    const w = this.world;
    const riders = [];
    for (const p of this.players) if (p.fallT <= 0) riders.push([p, w.tileAt(p.x, p.y)?.plat]);
    for (const fi of this.floorItems) riders.push([fi, w.tileAt(fi.x, fi.y)?.plat]);
    w.updateGimmicks(this.gtime);
    for (const [e, plat] of riders) if (plat) { e.x += plat.dx; e.y += plat.dy; }
    // 厨房の形が変わった
    if (w.dropped.length) {
      for (const d of w.dropped.splice(0)) this.dropToFloor(d.item, d.x, d.y);
    }
    for (const r of w.newRecipes.splice(0)) Object.assign(this.recipes, r);
    if (w.quakeAt === w.time) this.events.push({ type: 'quake' });

    // プレイヤー
    this.players.forEach((p, i) => this.updatePlayer(p, inputs[i] ?? {}, dt));
    this.separatePlayers();

    this.updateProjectiles(dt);
    this.updateFloorItems(dt);
    this.updateStations(dt);
    this.updateFire(dt);

    // 汚れた皿の返却
    for (let i = this.pendingDirty.length - 1; i >= 0; i--) {
      this.pendingDirty[i] -= dt;
      if (this.pendingDirty[i] <= 0) {
        this.pendingDirty.splice(i, 1);
        const d = w.findTiles(T.DIRTY)[0];
        if (d) d.dirty++; else { const ps = w.findTiles(T.PLATES)[0]; if (ps) ps.plates++; }
      }
    }

    // 注文
    for (let i = this.orders.length - 1; i >= 0; i--) {
      const o = this.orders[i];
      o.t -= dt;
      if (o.t <= 0) {
        this.orders.splice(i, 1);
        this.score = Math.max(0, this.score - 10);
        this.combo = 0; this.stats.failed++;
        this.events.push({ type: 'expire' });
      }
    }
    this.orderT += dt;
    if (this.orderT >= this.orderInterval) {
      this.orderT = 0;
      if (this.orders.length < MAX_ORDERS) this.addOrder();
    }
    if (this.orders.length === 0) this.addOrder();

    if (!this.s.infiniteTime && this.time >= this.timeLimit) this.over = true;
  }

  updatePlayer(p, inp, dt) {
    const w = this.world;
    if (p.fallT > 0) {
      p.fallT -= dt;
      if (p.fallT <= 0) {
        const others = this.players.filter((q) => q !== p);
        const pos = w.nearestStandable(p.spawn[0] + 0.5, p.spawn[1] + 0.5,
          (x, y) => others.some((q) => Math.hypot(q.x - x, q.y - y) < 0.7));
        if (pos) { p.x = pos[0]; p.y = pos[1]; }
        p.vx = p.vy = 0;
      }
      return;
    }
    if (p.stunT > 0) { p.stunT -= dt; inp = {}; }
    let mx = inp.mx ?? 0, my = inp.my ?? 0;
    const ml = Math.hypot(mx, my);
    if (ml > 0) { mx /= ml; my /= ml; p.face = [Math.sign(mx) * (Math.abs(mx) > 0.38 ? 1 : 0), Math.sign(my) * (Math.abs(my) > 0.38 ? 1 : 0)]; }

    p.dashCd = Math.max(0, p.dashCd - dt);
    if (inp.dash && p.dashCd <= 0) { p.dashT = 0.16; p.dashCd = 0.7; this.events.push({ type: 'dash' }); }
    const dashing = p.dashT > 0;
    p.dashT = Math.max(0, p.dashT - dt);

    // 歩く速さ（マス/秒）。AI は p.speedMul で人間より遅くしている
    const speed = 3.6 * this.s.moveSpeedMul * (p.speedMul ?? 1) * (dashing ? 2.8 : 1);
    const under = w.tileAt(p.x, p.y);
    const onIce = under?.type === T.ICE;
    let tvx = mx * speed, tvy = my * speed;
    if (dashing && ml === 0) { const l = Math.hypot(...p.face) || 1; tvx = p.face[0] / l * speed; tvy = p.face[1] / l * speed; }
    if (onIce) {
      const a = 1 - Math.exp(-dt * (dashing ? 6 : 2.2));
      p.vx += (tvx - p.vx) * a; p.vy += (tvy - p.vy) * a;
    } else { p.vx = tvx; p.vy = tvy; }

    let dx = p.vx * dt, dy = p.vy * dt;
    if (w.tilt?.on) { dx += w.tilt.dir[0] * w.tilt.force * dt; dy += w.tilt.dir[1] * w.tilt.force * dt; }
    // 2回に分けて動かし、すり抜けを防ぐ
    for (let k = 0; k < 2; k++) { p.x += dx / 2; p.y += dy / 2; this.collide(p); }

    // 車にはねられる
    for (const c of w.cars) {
      const cx = Math.max(c.x0, Math.min(p.x, c.x1)), cy = Math.max(c.y0, Math.min(p.y, c.y1));
      if ((p.x - cx) ** 2 + (p.y - cy) ** 2 < R * R) {
        // 車の進行方向と直角に跳ね飛ばす。道路でない側（歩道）を優先し、どちらも同じなら近い側
        const a = c.vertical ? c.x0 - R - 0.6 : c.y0 - R - 0.6, b = c.vertical ? c.x1 + R + 0.6 : c.y1 + R + 0.6;
        const tileOf = (v) => (c.vertical ? w.tileAt(v, p.y) : w.tileAt(p.x, v));
        const bad = (v) => { const tt = tileOf(v); return !tt || w.isSolid(tt) || tt.road ? 1 : 0; };
        const mid = c.vertical ? (c.x0 + c.x1) / 2 : (c.y0 + c.y1) / 2, cur = c.vertical ? p.x : p.y;
        const pick = bad(a) !== bad(b) ? (bad(a) ? b : a) : (cur < mid ? a : b);
        if (c.vertical) p.x = pick; else p.y = pick;
        p.stunT = 1.2; p.vx = p.vy = 0;
        if (p.holding) { this.dropToFloor(p.holding, p.x, p.y); p.holding = null; }
        this.events.push({ type: 'hit', x: p.x, y: p.y });
        this.collide(p);
      }
    }

    // 壁に埋まったら近くの床へ押し出す
    const here = w.tileAt(p.x, p.y);
    if (w.isSolid(here)) {
      const pos = w.nearestStandable(p.x, p.y);
      if (pos) { p.x = pos[0]; p.y = pos[1]; }
    }

    // ワープ
    const t = w.tileAt(p.x, p.y);
    if (t?.type === T.WARP) {
      if (!p.onWarp) {
        const other = w.allTiles().find((o) => o.type === T.WARP && o.warp === t.warp && o !== t);
        if (other) {
          const [ox, oy] = w.tilePos(other);
          p.x = ox + 0.5; p.y = oy + 0.5; this.events.push({ type: 'warp', x: p.x, y: p.y });
        }
        p.onWarp = true;
      }
    } else p.onWarp = false;

    // 奈落
    if (t?.type === T.VOID || !t) {
      p.fallT = RESPAWN;
      this.lose(p.holding); p.holding = null;
      this.events.push({ type: 'fall', x: p.x, y: p.y });
      return;
    }

    p.target = this.facing(p);
    if (inp.action) this.action(p);
    if (inp.throw) this.throwItem(p);
    p.work = !!inp.work;
    if (inp.work) this.doWork(p, dt);
  }

  collide(p) {
    const rects = this.world.solidRectsNear(p.x, p.y, 1.5);
    for (let iter = 0; iter < 3; iter++) {
      let moved = false;
      for (const [x0, y0, x1, y1] of rects) {
        const cx = Math.max(x0, Math.min(p.x, x1)), cy = Math.max(y0, Math.min(p.y, y1));
        const dx = p.x - cx, dy = p.y - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 < R * R) {
          if (d2 > 1e-9) {
            const d = Math.sqrt(d2), push = R - d;
            p.x += (dx / d) * push; p.y += (dy / d) * push;
            moved = true;
          }
        }
      }
      if (!moved) break;
    }
  }

  separatePlayers() {
    const [a, b] = this.players;
    if (!a || !b || a.fallT > 0 || b.fallT > 0) return;
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    if (d > 0 && d < R * 2) {
      const push = (R * 2 - d) / 2;
      a.x -= dx / d * push; a.y -= dy / d * push;
      b.x += dx / d * push; b.y += dy / d * push;
      this.collide(a); this.collide(b);
    }
  }

  doWork(p, dt) {
    const f = p.target, t = f?.tile;
    const h = p.holding;
    // 消火器
    if (h?.kind === 'ext') {
      const len = Math.hypot(...p.face) || 1;
      for (let k = 1; k <= 2; k++) {
        const tt = this.world.tileAt(p.x + p.face[0] / len * k * 0.9, p.y + p.face[1] / len * k * 0.9);
        if (tt?.fire) { tt.fireHp -= dt * 1.4; if (tt.fireHp <= 0) { tt.fire = false; this.events.push({ type: 'extinguish', ...this.tc(tt) }); } }
      }
      p.spraying = 0.1;
      return;
    }
    if (h || !t || t.fire) return;
    if (t.type === T.BOARD && t.item?.kind === 'ing' && t.item.state === 'raw' && INGREDIENTS[t.item.id].cut) {
      t.item.prog += dt / (COOK.cut * this.cookMul);
      p.chopping = 0.1;
      if (t.item.prog >= 1) { t.item.state = 'cut'; t.item.prog = 0; this.events.push({ type: 'cut', ...this.tc(t) }); }
    } else if (t.type === T.SINK && t.dirty > 0) {
      t.wash += dt / (COOK.wash * this.cookMul);
      p.washing = 0.1;
      if (t.wash >= 1) { t.wash = 0; t.dirty--; t.clean++; this.events.push({ type: 'wash', ...this.tc(t) }); }
    }
  }

  updateProjectiles(dt) {
    const w = this.world;
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      const nx = pr.x + pr.vx * dt, ny = pr.y + pr.vy * dt;
      pr.dist += Math.hypot(pr.vx, pr.vy) * dt;
      // 受け取り
      const catcher = this.players.find((q) => q.id !== pr.from && !q.holding && q.fallT <= 0 && Math.hypot(q.x - nx, q.y - ny) < 0.45);
      if (catcher) { catcher.holding = pr.item; this.projectiles.splice(i, 1); this.events.push({ type: 'catch', x: catcher.x, y: catcher.y }); continue; }
      const t = w.tileAt(nx, ny);
      if (w.isSolid(t)) {
        if (!(t && this.tryPlace(t, pr.item))) this.dropToFloor(pr.item, pr.x, pr.y);
        else { this.events.push({ type: 'land' }); this.record(pr.from, t, pr.item, null, true); }
        this.projectiles.splice(i, 1);
        continue;
      }
      pr.x = nx; pr.y = ny;
      if (pr.dist >= THROW_RANGE) { this.dropToFloor(pr.item, pr.x, pr.y); this.projectiles.splice(i, 1); }
    }
  }

  updateFloorItems(dt) {
    const w = this.world;
    for (let i = this.floorItems.length - 1; i >= 0; i--) {
      const fi = this.floorItems[i];
      if (w.tilt?.on) {
        fi.x += w.tilt.dir[0] * w.tilt.force * 0.8 * dt; fi.y += w.tilt.dir[1] * w.tilt.force * 0.8 * dt;
        const t = w.tileAt(fi.x, fi.y);
        if (w.isSolid(t)) { fi.x -= w.tilt.dir[0] * w.tilt.force * 0.8 * dt; fi.y -= w.tilt.dir[1] * w.tilt.force * 0.8 * dt; }
      }
      const t = w.tileAt(fi.x, fi.y);
      if (!t || t.type === T.VOID) { this.floorItems.splice(i, 1); this.lose(fi.item); this.events.push({ type: 'splash', x: fi.x, y: fi.y }); continue; }
      if (w.isSolid(t)) {
        // 動く壁に押された: 置けるなら載せる、無理なら近くの床へ
        if (!this.tryPlace(t, fi.item)) {
          const pos = w.nearestStandable(fi.x, fi.y);
          if (pos) { fi.x = pos[0]; fi.y = pos[1]; } else { this.floorItems.splice(i, 1); this.lose(fi.item); }
        } else this.floorItems.splice(i, 1);
      }
    }
  }

  updateStations(dt) {
    const w = this.world;
    const conveyInterval = (this.stage.conveyorInterval ?? 0.6) / this.s.gimmickSpeedMul;
    const moved = new Set();
    for (const t of w.allTiles()) {
      if ((t.type === T.POT || t.type === T.GRILL) && t.cook.contents.length && !t.fire) {
        const c = t.cook;
        const total = (t.type === T.POT ? COOK.boil : COOK.grill) * this.cookMul;
        if (!c.done) {
          c.prog += dt / total;
          if (c.prog >= 1) {
            c.done = true; c.prog = 1; c.burnT = 0;
            for (const it of c.contents) it.state = t.type === T.POT ? 'boiled' : 'grilled';
            this.events.push({ type: 'cooked', ...this.tc(t) });
          }
        } else if (!c.burnt) {
          c.burnT += dt;
          if (c.burnT >= COOK.burn * this.cookMul) { c.burnt = true; for (const it of c.contents) it.state = 'burnt'; this.events.push({ type: 'burnt', ...this.tc(t) }); }
        } else {
          c.fireT += dt;
          if (c.fireT >= COOK.fire) this.ignite(t);
        }
      }
      if (t.type === T.CONVEYOR && t.item && !moved.has(t.item)) {
        t.ct += dt;
        if (t.ct >= conveyInterval) {
          const [x, y] = w.tilePos(t);
          const nt = w.tileAt(x + 0.5 + t.dir[0], y + 0.5 + t.dir[1]);
          const it = t.item;
          if (nt && nt !== t && (nt.type === T.CONVEYOR ? !nt.item && this.tryPlace(nt, it) : this.tryPlace(nt, it))) {
            t.item = null; moved.add(it); t.ct = 0;
            if (nt.type === T.CONVEYOR) nt.ct = 0;
          } else if (nt && nt.type === T.VOID) {
            t.item = null; this.lose(it); t.ct = 0;
          } else t.ct = conveyInterval; // 詰まったら待つ
        }
      } else if (t.type === T.CONVEYOR) t.ct = 0;
    }
    for (const p of this.players) {
      p.chopping = Math.max(0, (p.chopping ?? 0) - dt);
      p.washing = Math.max(0, (p.washing ?? 0) - dt);
      p.spraying = Math.max(0, (p.spraying ?? 0) - dt);
    }
  }

  ignite(t) {
    if (t.fire) return;
    t.fire = true; t.fireHp = 1; t.spreadT = 0;
    if (t.cook) { for (const it of t.cook.contents) it.state = 'burnt'; t.cook.burnt = true; }
    this.events.push({ type: 'fire', ...this.tc(t) });
  }

  updateFire(dt) {
    const w = this.world;
    const burning = w.allTiles().filter((t) => t.fire);
    for (const t of burning) {
      t.fireHp = Math.min(1, t.fireHp + dt * 0.05);
      t.spreadT += dt;
      if (t.spreadT >= 4) {
        t.spreadT = 0;
        const [x, y] = w.tilePos(t);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const n = w.tileAt(x + 0.5 + dx, y + 0.5 + dy);
          if (n && !n.fire && FLAMMABLE.has(n.type)) { this.ignite(n); break; }
        }
      }
    }
  }

  // 星（人数で補正）
  thresholds(nPlayers = 2) {
    const base = this.stage.stars ?? [60, 120, 180];
    const f = (nPlayers === 1 ? 0.7 : 1) * this.s.thresholdMul * (this.s.timeMul);
    return base.map((v) => Math.round(v * f));
  }
  starsFor(score, nPlayers) {
    return this.thresholds(nPlayers).filter((v) => score >= v).length;
  }
}
