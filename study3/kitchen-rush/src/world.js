// マップ、タイル、動く床（プラットフォーム）、ステージギミック。
// DOM に依存しない（node のテストからも使う）。
import { CRATE_TO_INGREDIENT } from './data/ingredients.js';

export const T = {
  FLOOR: 'floor', ICE: 'ice', VOID: 'void', WARP: 'warp',
  WALL: 'wall', COUNTER: 'counter', CRATE: 'crate', BOARD: 'board',
  POT: 'pot', GRILL: 'grill', SINK: 'sink', PLATES: 'plates', DIRTY: 'dirty',
  SERVE: 'serve', TRASH: 'trash', CONVEYOR: 'conveyor', LEVER: 'lever',
};

// プレイヤーが立てるタイル（VOID は立てるが落ちる）
export const WALKABLE = new Set([T.FLOOR, T.ICE, T.VOID, T.WARP]);
// 火が燃え移るタイル
export const FLAMMABLE = new Set([T.COUNTER, T.BOARD, T.POT, T.GRILL, T.CRATE, T.PLATES, T.TRASH]);

const DIRS = { '>': [1, 0], '<': [-1, 0], '^': [0, -1], 'v': [0, 1] };

export function makeTile(ch) {
  if (ch === '@' || ch === '&' || ch === ' ') return { type: T.FLOOR, ch: ' ' };
  if (ch === ':') return { type: T.FLOOR, ch, road: true };
  if (ch === ',') return { type: T.FLOOR, ch, plank: true };
  if (ch === '_') return { type: T.ICE, ch };
  if (ch === '.') return { type: T.VOID, ch };
  if (ch === '#') return { type: T.WALL, ch };
  if (ch === '-' || ch === '=') return { type: T.COUNTER, ch, item: null };
  if (ch === 'e') return { type: T.COUNTER, ch, item: { kind: 'ext' }, extHome: true };
  if (ch === '/') return { type: T.BOARD, ch, item: null };
  if (ch === 's') return { type: T.POT, ch, cook: newCook() };
  if (ch === 'g') return { type: T.GRILL, ch, cook: newCook() };
  if (ch === 'k') return { type: T.SINK, ch, dirty: 0, clean: 0, wash: 0 };
  if (ch === 'p') return { type: T.PLATES, ch, plates: Infinity };
  if (ch === 'd') return { type: T.DIRTY, ch, dirty: 0 };
  if (ch === '*') return { type: T.SERVE, ch };
  if (ch === 'x') return { type: T.TRASH, ch };
  if (ch === 'L') return { type: T.LEVER, ch };
  if (DIRS[ch]) return { type: T.CONVEYOR, ch, dir: DIRS[ch], item: null, ct: 0 };
  if (ch >= '1' && ch <= '9') return { type: T.WARP, ch, warp: ch };
  if (CRATE_TO_INGREDIENT[ch]) return { type: T.CRATE, ch, ing: CRATE_TO_INGREDIENT[ch] };
  return { type: T.FLOOR, ch: ' ' };
}

export function newCook() {
  return { contents: [], prog: 0, done: false, burnT: 0, burnt: false, fireT: 0 };
}

// ---- 経路（keyframe）: [[dx,dy,hold], ...] を一定速度で巡回する ----
function buildPath(path, speed) {
  const segs = [];
  let total = 0;
  for (let i = 0; i < path.length; i++) {
    const a = path[i], b = path[(i + 1) % path.length];
    const hold = a[2] ?? 3;
    const dist = Math.abs(b[0] - a[0]) + Math.abs(b[1] - a[1]);
    const move = dist > 0 ? dist / speed : 0;
    segs.push({ a, b, hold, move, start: total });
    total += hold + move;
  }
  return { segs, total };
}

// 時刻 t の位置と「まもなく動く」かどうか
export function pathAt(pp, t, warn = 2) {
  const tt = ((t % pp.total) + pp.total) % pp.total;
  for (const s of pp.segs) {
    if (tt < s.start + s.hold) {
      const left = s.start + s.hold - tt;
      return { x: s.a[0], y: s.a[1], moving: false, warn: s.move > 0 && left <= warn, left, dir: [Math.sign(s.b[0] - s.a[0]), Math.sign(s.b[1] - s.a[1])] };
    }
    if (tt < s.start + s.hold + s.move) {
      const u = (tt - s.start - s.hold) / s.move;
      const e = u * u * (3 - 2 * u); // smoothstep
      // keyframe 間は直線補間（keyframe は縦か横の一直線上に置く前提）
      return { x: s.a[0] + (s.b[0] - s.a[0]) * e, y: s.a[1] + (s.b[1] - s.a[1]) * e, moving: true, warn: true, left: 0, dir: [Math.sign(s.b[0] - s.a[0]), Math.sign(s.b[1] - s.a[1])] };
    }
  }
  const s = pp.segs[0];
  return { x: s.a[0], y: s.a[1], moving: false, warn: false, left: 0 };
}

// 周期的な ON/OFF（period 秒ごとに duration 秒だけ ON。offset で開始をずらす）
export function windowAt(g, t, warn = 2) {
  const p = g.period;
  const tt = (((t - (g.offset ?? 0)) % p) + p) % p;
  const on = tt >= p - g.duration;
  const untilOn = p - g.duration - tt;
  return { on, warn: !on && untilOn <= warn, phase: tt, cycle: Math.floor((t - (g.offset ?? 0)) / p) };
}

export class World {
  constructor(stage) {
    this.stage = stage;
    const lines = stage.map.replace(/^\n+|\n+$/g, '').split('\n');
    this.h = lines.length;
    this.w = Math.max(...lines.map((l) => l.length));
    this.grid = [];
    this.starts = [];
    for (let y = 0; y < this.h; y++) {
      const row = [];
      for (let x = 0; x < this.w; x++) {
        const ch = lines[y][x] ?? '#';
        if (ch === '@') this.starts[0] = [x, y];
        if (ch === '&') this.starts[1] = [x, y];
        const t = makeTile(ch);
        t.lx = x; t.ly = y; t.plat = null;
        row.push(t);
      }
      this.grid.push(row);
    }
    if (!this.starts[0]) this.starts[0] = [1, 1];
    if (!this.starts[1]) this.starts[1] = [this.starts[0][0] + 1, this.starts[0][1]];

    // ---- 動く床: 矩形を切り出してプラットフォームにする ----
    this.platforms = [];
    for (const def of stage.platforms ?? []) {
      const [rx, ry, rw, rh] = def.rect;
      const under = def.under ?? '.';
      const grid = [];
      for (let y = 0; y < rh; y++) {
        const row = [];
        for (let x = 0; x < rw; x++) {
          const t = this.grid[ry + y]?.[rx + x];
          if (!t || t.type === T.VOID) { row.push(null); continue; }
          row.push(t);
          const u = makeTile(under);
          u.lx = rx + x; u.ly = ry + y; u.plat = null;
          this.grid[ry + y][rx + x] = u;
        }
        grid.push(row);
      }
      const plat = {
        rx, ry, w: rw, h: rh, grid,
        pp: buildPath(def.path ?? [[0, 0, 5]], def.speed ?? 1.5),
        ox: rx, oy: ry, dx: 0, dy: 0, warn: false, moving: false,
        style: def.style ?? 'floor',
      };
      for (let y = 0; y < rh; y++) for (let x = 0; x < rw; x++) {
        const t = grid[y][x];
        if (t) { t.lx = x; t.ly = y; t.plat = plat; }
      }
      this.platforms.push(plat);
    }

    // ---- その他のギミック ----
    this.gimmicks = (stage.gimmicks ?? []).map((g) => ({ ...g, state: {} }));
    for (const g of this.gimmicks) {
      if (g.type === 'bridge') {
        g.tiles = g.tiles.map(([x, y]) => this.grid[y][x]);
        for (const t of g.tiles) { t.bridge = true; t.type = T.FLOOR; t.bridgeAt = -9; t.leverBridge = !!g.lever; }
        if (g.lever) g.down = !!g.startDown;
      }
      if (g.type === 'rotator') {
        const [x, y] = g.at;
        g.tiles = [this.grid[y][x], this.grid[y][x + 1], this.grid[y + 1][x + 1], this.grid[y + 1][x]];
        for (const t of g.tiles) t.rotator = true;
        g.lastCycle = 0;
      }
    }
    // ---- 途中で厨房の形が変わる（script）----
    this.script = (stage.script ?? []).map((e) => ({ ...e, done: false }));
    this.layoutVer = 0;     // 形が変わるたびに増える（描画のキャッシュ用）
    this.dropped = [];      // 形が変わって台から落ちた物 {item, x, y}（Game が拾う）
    this.newRecipes = [];   // 追加された注文の種類（Game が拾う）
    this.quakeAt = -99;     // 最後に形が変わった時刻
    this.notice = null;     // 変化のあとに出すお知らせ
    this.leverAt = -99;
    this.time = 0;
    this.updateGimmicks(0);
  }

  // レバーを引く: レバーつきの橋がすべて入れ替わる
  pullLever(tile) {
    if (this.time - this.leverAt < 0.8) return false;
    const gs = this.gimmicks.filter((g) => g.type === 'bridge' && g.lever);
    if (!gs.length) return false;
    this.leverAt = this.time;
    for (const g of gs) g.down = !g.down;
    for (const l of this.allTiles()) if (l.type === T.LEVER) l.flip = !l.flip;
    this.updateGimmicks(this.time);
    return true;
  }

  applyScript(e) {
    e.done = true;
    for (const [rx, ry, rw, rh, ch] of e.set ?? []) {
      for (let y = ry; y < ry + rh; y++) for (let x = rx; x < rx + rw; x++) {
        const old = this.grid[y]?.[x];
        if (!old) continue;
        const nt = makeTile(ch);
        nt.lx = x; nt.ly = y; nt.plat = null; nt.changedAt = this.time;
        const items = [];
        if (old.item) items.push(old.item);
        if (old.cook?.contents.length && !old.cook.burnt) for (const it of old.cook.contents) items.push(it);
        if (items.length && 'item' in nt && !nt.item) nt.item = items.shift();
        for (const it of items) this.dropped.push({ item: it, x: x + 0.5, y: y + 0.5 });
        this.grid[y][x] = nt;
      }
    }
    if (e.recipes) this.newRecipes.push(e.recipes);
    this.layoutVer++;
    this.quakeAt = this.time;
    this.notice = { msg: e.after ?? e.msg, until: this.time + 4 };
  }

  // 次の変化で形が変わるタイル（予告の表示用）
  scriptCells(e) {
    const out = [];
    for (const [rx, ry, rw, rh] of e.set ?? []) for (let y = ry; y < ry + rh; y++) for (let x = rx; x < rx + rw; x++) out.push([x, y]);
    return out;
  }

  allTiles() {
    const out = [];
    for (const row of this.grid) for (const t of row) out.push(t);
    for (const p of this.platforms) for (const row of p.grid) for (const t of row) if (t) out.push(t);
    return out;
  }

  // タイルのワールド座標（左上）
  tilePos(t) {
    if (t.plat) return [t.lx + t.plat.ox, t.ly + t.plat.oy];
    return [t.lx, t.ly];
  }

  // 実数座標 (wx, wy) にあるタイル。プラットフォームが優先。
  tileAt(wx, wy) {
    for (let i = this.platforms.length - 1; i >= 0; i--) {
      const p = this.platforms[i];
      const lx = Math.floor(wx - p.ox), ly = Math.floor(wy - p.oy);
      if (lx >= 0 && ly >= 0 && lx < p.w && ly < p.h && p.grid[ly][lx]) return p.grid[ly][lx];
    }
    const x = Math.floor(wx), y = Math.floor(wy);
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    return this.grid[y][x];
  }

  platformAt(wx, wy) {
    const t = this.tileAt(wx, wy);
    return t?.plat ?? null;
  }

  isSolid(t) { return !t || !WALKABLE.has(t.type); }

  // 点の周りの固い矩形 [x0,y0,x1,y1]
  solidRectsNear(wx, wy, r = 1.6) {
    const rects = [];
    const x0 = Math.floor(wx - r), x1 = Math.floor(wx + r);
    const y0 = Math.floor(wy - r), y1 = Math.floor(wy + r);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      if (x < 0 || y < 0 || x >= this.w || y >= this.h) { rects.push([x, y, x + 1, y + 1]); continue; }
      const t = this.grid[y][x];
      if (this.isSolid(t)) rects.push([x, y, x + 1, y + 1]);
    }
    for (const p of this.platforms) {
      const lx0 = Math.floor(wx - r - p.ox), lx1 = Math.floor(wx + r - p.ox);
      const ly0 = Math.floor(wy - r - p.oy), ly1 = Math.floor(wy + r - p.oy);
      for (let ly = Math.max(0, ly0); ly <= Math.min(p.h - 1, ly1); ly++) {
        for (let lx = Math.max(0, lx0); lx <= Math.min(p.w - 1, lx1); lx++) {
          const t = p.grid[ly][lx];
          if (t && this.isSolid(t)) rects.push([lx + p.ox, ly + p.oy, lx + p.ox + 1, ly + p.oy + 1]);
        }
      }
    }
    return rects;
  }

  // 近くの立てる床（落下・挟まれからの復帰用）
  nearestStandable(wx, wy, avoid = () => false) {
    let best = null, bd = Infinity;
    const consider = (t) => {
      if (!t || (t.type !== T.FLOOR && t.type !== T.ICE && t.type !== T.WARP)) return;
      const [x, y] = this.tilePos(t);
      const cx = x + 0.5, cy = y + 0.5;
      // 中心が別の固いタイルに覆われていないか
      const top = this.tileAt(cx, cy);
      if (top !== t) return;
      if (avoid(cx, cy)) return;
      const d = (cx - wx) ** 2 + (cy - wy) ** 2;
      if (d < bd) { bd = d; best = [cx, cy]; }
    };
    for (const t of this.allTiles()) consider(t);
    return best;
  }

  // ギミックの時間を進める（t はギミック時計）
  updateGimmicks(t) {
    this.time = t;
    this.scriptWarn = null;
    for (const e of this.script) {
      if (e.done) continue;
      if (t >= e.at) this.applyScript(e);
      else if (t >= e.at - (e.warn ?? 6) && !this.scriptWarn) this.scriptWarn = { msg: e.msg, left: e.at - t, cells: this.scriptCells(e) };
    }
    if (this.notice && t > this.notice.until) this.notice = null;
    for (const p of this.platforms) {
      const s = pathAt(p.pp, t);
      const nx = p.rx + s.x, ny = p.ry + s.y;
      p.dx = nx - p.ox; p.dy = ny - p.oy;
      p.ox = nx; p.oy = ny;
      p.warn = s.warn; p.moving = s.moving; p.dir = s.dir ?? [0, 0]; p.left = s.left;
    }
    this.tilt = null;
    this.blackout = null;
    this.cars = [];
    for (const g of this.gimmicks) {
      if (g.type === 'bridge') {
        let w;
        if (g.lever) w = { on: g.down, warn: false, left: Infinity };
        else {
          w = windowAt(g, t, g.warn ?? 3);
          // 沈むまで／戻るまでの秒数
          w.left = w.on ? g.period - w.phase : g.period - g.duration - w.phase;
        }
        // ON = 橋が沈んで（なくなって）いる
        g.state = w;
        for (const tile of g.tiles) {
          const type = w.on ? (g.closedAs === '#' ? T.WALL : T.VOID) : T.FLOOR;
          if (tile.type !== type) { tile.type = type; tile.bridgeAt = t; }
          tile.bridgeWarn = w.warn;
          tile.bridgeLeft = w.left;
        }
      } else if (g.type === 'rotator') {
        const w = windowAt({ period: g.period, duration: 0.001, offset: g.offset ?? 0 }, t);
        g.state = w;
        for (const tile of g.tiles) tile.rotWarn = w.warn;
        const cyc = Math.floor((t - (g.offset ?? 0)) / g.period);
        if (cyc > g.lastCycle) {
          for (let k = g.lastCycle; k < cyc; k++) {
            const items = g.tiles.map((x) => x.item);
            for (let i = 0; i < 4; i++) g.tiles[(i + 1) % 4].item = items[i];
          }
          g.lastCycle = cyc;
          g.spinT = 0.4;
        }
      } else if (g.type === 'tilt') {
        const w = windowAt(g, t);
        const dirs = g.dirs ?? [[1, 0], [-1, 0]];
        const d = dirs[(((w.on ? w.cycle : w.cycle + (w.warn ? 1 : 0)) % dirs.length) + dirs.length) % dirs.length];
        g.state = { ...w, dir: d };
        if (w.on || w.warn) this.tilt = { on: w.on, warn: w.warn, dir: d, force: g.force ?? 1.6 };
      } else if (g.type === 'traffic') {
        // 車線を一定間隔で車が通る。lane: x（縦に走る）または y（横に走る）
        const len = g.length ?? 1.8, sp = g.speed ?? 6, per = g.period ?? 8, off = g.offset ?? 0;
        const vertical = g.x != null;
        const span = (vertical ? this.h : this.w) + len + 4;
        const k1 = Math.floor((t - off) / per);
        let warn = false;
        for (let k = k1 - Math.ceil(span / sp / per) - 1; k <= k1 + 1; k++) {
          const s0 = off + k * per;
          if (s0 - t > 0 && s0 - t <= 2) warn = true;
          if (t < s0) continue;
          const d = (t - s0) * sp;
          if (d > span) continue;
          const head = g.dir > 0 ? -len - 1 + d : (vertical ? this.h : this.w) + 1 - d;
          const a0 = g.dir > 0 ? head : head, a1 = head + len;
          const c = vertical
            ? { x0: g.x + 0.08, x1: g.x + 0.92, y0: a0, y1: a1 }
            : { y0: g.y + 0.08, y1: g.y + 0.92, x0: a0, x1: a1 };
          this.cars.push({ ...c, dir: g.dir, vertical, color: g.colors?.[((k % (g.colors.length)) + g.colors.length) % g.colors.length] ?? '#4cc9f0', id: k });
        }
        g.state = { warn };
      } else if (g.type === 'blackout') {
        const w = windowAt(g, t);
        g.state = w;
        if (w.on || w.warn) this.blackout = { on: w.on, warn: w.warn, radius: g.radius ?? 2.2 };
      }
    }
  }

  // HUD 用: まもなく起きる変化
  warnings() {
    const out = [];
    if (this.scriptWarn) out.push(`${this.scriptWarn.msg} ${Math.ceil(this.scriptWarn.left)}`);
    if (this.platforms.some((p) => p.warn && !p.moving)) out.push('床が動きます');
    const sink = this.gimmicks.filter((g) => g.type === 'bridge' && g.state.warn);
    if (sink.length) out.push(`橋が沈みます ${Math.ceil(Math.min(...sink.map((g) => g.state.left)))}`);
    for (const g of this.gimmicks) {
      if (g.type === 'rotator' && g.state.warn) out.push('回転台が回ります');
    }
    if (this.tilt?.warn) out.push('床が傾きます');
    if (this.blackout?.warn) out.push('停電します');
    if (this.gimmicks.some((g) => g.type === 'traffic' && g.state.warn)) out.push('車が来ます');
    return out;
  }

  findTiles(type) { return this.allTiles().filter((t) => t.type === type); }
}
