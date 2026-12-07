// Canvas 描画（斜め上からの 2.5D 表示）
// - 床は地面の高さ、カウンターや設備は高さ H のブロックとして上面＋前面を描く
// - ブロックとキャラは奥（上）から手前（下）の順に描き、手前の物が奥を隠す
// - 静的な床はステージごとにキャッシュ、ブロックは種類ごとにスプライトをキャッシュ
import { T } from './world.js';
import { RECIPES, matchRecipe } from './data/recipes.js';
import { INGREDIENTS, COOK } from './data/ingredients.js';

export const TS = 64;                       // 1マスのピクセル
export const HUD_H = 108;                   // 上部の注文欄
const H = Math.round(TS * 0.4);             // ブロックの高さ（前面の高さ）
const SLAB = Math.round(TS * 0.24);         // 浮いている床の厚み

export function layout(world) {
  const MX = Math.round(TS * 1.35), TOP = HUD_H + Math.round(TS * 0.95), BM = Math.round(TS * 1.3);
  return { MX, TOP, BM, W: world.w * TS + MX * 2, H: TOP + world.h * TS + BM };
}

// ------------------------------------------------------------------ 画像
const IMG = {};
const SRC = {
  p1: 'agent_blue.png', p2: 'agent_magenta.png',
  tomato: 'FreshTomato.png', tomato_cut: 'ChoppedTomato.png',
  lettuce: 'FreshLettuce.png', lettuce_cut: 'ChoppedLettuce.png',
  salad: 'ChoppedLettuce-ChoppedTomato.png',
};
export function loadImages() {
  return Promise.all(Object.entries(SRC).map(([k, f]) => new Promise((res) => {
    const im = new Image(); im.onload = res; im.onerror = res; im.src = 'assets/images/' + f; IMG[k] = im;
  })));
}
const ready = (im) => im && im.complete && im.naturalWidth > 0;
function img(ctx, k, cx, cy, size) {
  const im = IMG[k];
  if (ready(im)) ctx.drawImage(im, cx - size / 2, cy - size / 2, size, size);
}

// ------------------------------------------------------------------ 色・乱数
function hexToRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
function shade(h, amt) { // amt: -1..1
  const [r, g, b] = hexToRgb(h);
  const f = (c) => Math.round(amt < 0 ? c * (1 + amt) : c + (255 - c) * amt);
  return `rgb(${f(r)},${f(g)},${f(b)})`;
}
function hash(a, b, c = 0) { let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0; h = (h ^ (h >>> 13)) * 1274126177; return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }
function mk(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
function circle(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); }
function ball(ctx, x, y, r, base, hl = 0.35) {
  const g = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r);
  g.addColorStop(0, shade(base, hl)); g.addColorStop(0.6, base); g.addColorStop(1, shade(base, -0.3));
  ctx.fillStyle = g; circle(ctx, x, y, r); ctx.fill();
}
const OUT = 'rgba(40,25,15,0.55)';

// ------------------------------------------------------------------ テーマ
const THEMES = {
  kitchen: { floor: 'checker', fa: '#f3e8cf', fb: '#e6d3ae', counter: 'wood', bg: 'parquet', slab: '#7b5a3c' },
  water:   { floor: 'planks', plank: '#c49562', counter: 'painted', bg: 'sea', slab: '#6b4a2a' },
  road:    { floor: 'diamond', counter: 'steel', bg: 'road', slab: '#3b3f46' },
  ice:     { floor: 'stone', fa: '#e6edf2', counter: 'wood', bg: 'icesea', slab: '#8aa3b5' },
  factory: { floor: 'concrete', counter: 'steel', bg: 'pit', slab: '#5b5f66' },
  space:   { floor: 'panel', counter: 'white', bg: 'space', slab: '#5c6380' },
  night:   { floor: 'planks', plank: '#a8774c', counter: 'lacquer', bg: 'lanterns', slab: '#4a3020' },
  sky:     { floor: 'planks', plank: '#d6aa70', counter: 'skyblue', bg: 'sky', slab: '#7b5236', frame: true },
  glacier: { floor: 'snow', counter: 'frost', bg: 'glacier', slab: '#8fc3e0', snowfall: true },
  // 空中テラス: 砂岩の床・クルミ材のカウンター・籐編みの土台
  balloon: { floor: 'sandstone', counter: 'walnut', bg: 'balloon', slab: '#a0703c', wicker: true },
};
const WICKER_H = Math.round(TS * 0.62);     // 籐編みの土台の高さ

// ------------------------------------------------------------------ 床テクスチャ
function drawFloorTex(ctx, th, x, y, tx, ty, ice = false) {
  const s = TS;
  if (ice) {
    const g = ctx.createLinearGradient(x, y, x + s, y + s);
    g.addColorStop(0, '#e9f8ff'); g.addColorStop(1, '#bfe4f5');
    ctx.fillStyle = g; ctx.fillRect(x, y, s, s);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2;
    const k = hash(tx, ty);
    ctx.beginPath(); ctx.moveTo(x + s * (0.15 + k * 0.2), y + s * 0.8); ctx.lineTo(x + s * (0.45 + k * 0.2), y + s * 0.5);
    ctx.moveTo(x + s * 0.55, y + s * 0.3); ctx.lineTo(x + s * 0.78, y + s * 0.12); ctx.stroke();
    ctx.strokeStyle = 'rgba(120,170,200,0.35)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x + s * k, y); ctx.lineTo(x + s * 0.5, y + s * 0.5); ctx.lineTo(x + s, y + s * (0.3 + k * 0.4)); ctx.stroke();
    ctx.strokeStyle = 'rgba(140,190,215,0.6)'; ctx.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1);
    return;
  }
  switch (th.floor) {
    case 'checker': {
      const c = (tx + ty) % 2 ? th.fa : th.fb;
      ctx.fillStyle = c; ctx.fillRect(x, y, s, s);
      for (let i = 0; i < 14; i++) { ctx.fillStyle = `rgba(120,90,50,${0.04 + hash(tx, ty, i) * 0.05})`; ctx.fillRect(x + hash(tx, i, ty) * s, y + hash(i, ty, tx) * s, 2, 2); }
      ctx.fillStyle = 'rgba(255,255,255,0.3)'; ctx.fillRect(x + 2, y + 2, s - 4, 2);
      ctx.strokeStyle = 'rgba(150,120,80,0.28)'; ctx.lineWidth = 1.5; ctx.strokeRect(x + 0.75, y + 0.75, s - 1.5, s - 1.5);
      break;
    }
    case 'sandstone': {
      // 半分ずらした長方形の石畳（1マスに2段）
      const rows = 2, rh = s / rows;
      for (let r = 0; r < rows; r++) {
        const off = ((ty * rows + r) % 2) * s / 2;
        for (let k = -1; k < 1; k++) {
          const bx = x + k * s + off, gx = tx + k;
          const x0 = Math.max(x, bx), x1 = Math.min(x + s, bx + s);
          if (x1 <= x0) continue;
          const v = hash(gx, ty * rows + r, 3) * 0.1 - 0.05;
          const gr = ctx.createLinearGradient(0, y + r * rh, 0, y + (r + 1) * rh);
          gr.addColorStop(0, shade('#f4cf95', v + 0.06)); gr.addColorStop(1, shade('#e7b876', v));
          ctx.fillStyle = gr; ctx.fillRect(x0, y + r * rh, x1 - x0, rh);
          ctx.fillStyle = 'rgba(160,100,40,0.10)';
          for (let i = 0; i < 4; i++) { const px = x0 + hash(gx, r, i) * (x1 - x0), py = y + r * rh + 4 + hash(r, gx, i) * (rh - 8); ctx.beginPath(); ctx.ellipse(px, py, 3 + hash(i, gx) * 4, 1.5, 0, 0, 7); ctx.fill(); }
        }
        // 目地
        ctx.fillStyle = 'rgba(150,95,45,0.38)'; ctx.fillRect(x, y + (r + 1) * rh - 1.5, s, 1.5);
        ctx.fillStyle = 'rgba(255,240,210,0.45)'; ctx.fillRect(x, y + r * rh, s, 1);
        ctx.fillStyle = 'rgba(150,95,45,0.38)'; ctx.fillRect(x + off, y + r * rh, 1.5, rh);
      }
      break;
    }
    case 'planks': {
      const n = 3, ph = s / n;
      for (let k = 0; k < n; k++) {
        const row = ty * 3 + k, off = (row * 2) % 3;
        const v = hash(Math.floor((tx + off) / 3), row) * 0.14 - 0.07;
        ctx.fillStyle = shade(th.plank, v); ctx.fillRect(x, y + k * ph, s, ph);
        ctx.strokeStyle = `rgba(90,55,25,0.12)`; ctx.lineWidth = 1;
        for (let g = 0; g < 2; g++) { const gy = y + k * ph + ph * (0.3 + g * 0.35); ctx.beginPath(); ctx.moveTo(x, gy); ctx.bezierCurveTo(x + s * 0.3, gy - 2, x + s * 0.6, gy + 2, x + s, gy); ctx.stroke(); }
        ctx.fillStyle = 'rgba(70,40,15,0.42)'; ctx.fillRect(x, y + k * ph + ph - 1.5, s, 1.5);
        // 板は3マス分の長さ。継ぎ目は段ごとにずらす
        if ((tx + off) % 3 === 0) {
          const jx = x;
          ctx.fillStyle = 'rgba(70,40,15,0.42)'; ctx.fillRect(jx, y + k * ph, 1.5, ph);
          ctx.fillStyle = 'rgba(40,25,10,0.35)'; ctx.fillRect(jx - 4, y + k * ph + ph / 2 - 1, 2, 2); ctx.fillRect(jx + 3.5, y + k * ph + ph / 2 - 1, 2, 2);
        }
      }
      ctx.fillStyle = 'rgba(255,240,200,0.12)'; ctx.fillRect(x, y, s, 2);
      break;
    }
    case 'diamond': {
      const g = ctx.createLinearGradient(x, y, x + s, y + s); g.addColorStop(0, '#b8bec6'); g.addColorStop(1, '#9aa1aa');
      ctx.fillStyle = g; ctx.fillRect(x, y, s, s);
      ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
        const cx = x + (i + 0.5) * s / 4 + (j % 2) * s / 8, cy = y + (j + 0.5) * s / 4;
        ctx.beginPath(); if ((i + j) % 2) { ctx.moveTo(cx - 4, cy - 2); ctx.lineTo(cx + 4, cy + 2); } else { ctx.moveTo(cx - 4, cy + 2); ctx.lineTo(cx + 4, cy - 2); } ctx.stroke();
      }
      ctx.strokeStyle = 'rgba(60,65,72,0.6)'; ctx.lineWidth = 1.5; ctx.strokeRect(x + 0.75, y + 0.75, s - 1.5, s - 1.5);
      break;
    }
    case 'stone': {
      const v = hash(tx, ty) * 0.08;
      ctx.fillStyle = shade(th.fa, -v); ctx.fillRect(x, y, s, s);
      ctx.strokeStyle = 'rgba(110,130,150,0.5)'; ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 1, y + 1, s / 2 - 1, s / 2 - 1); ctx.strokeRect(x + s / 2, y + 1, s / 2 - 1, s / 2 - 1);
      ctx.strokeRect(x + 1, y + s / 2, s - 2, s / 2 - 1);
      ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(x + 3, y + 3, s / 2 - 6, 2);
      break;
    }
    case 'concrete': {
      ctx.fillStyle = '#c9c6bf'; ctx.fillRect(x, y, s, s);
      for (let i = 0; i < 18; i++) { ctx.fillStyle = `rgba(60,60,60,${hash(tx, ty, i) * 0.15})`; ctx.fillRect(x + hash(i, tx, ty) * s, y + hash(ty, i, tx) * s, 2, 2); }
      ctx.strokeStyle = 'rgba(80,80,80,0.35)'; ctx.lineWidth = 1.5; ctx.strokeRect(x + 0.75, y + 0.75, s - 1.5, s - 1.5);
      break;
    }
    case 'snow': drawSnowTex(ctx, x, y, tx, ty); break;
    case 'panel': {
      const g = ctx.createLinearGradient(x, y, x, y + s); g.addColorStop(0, '#e9ebf5'); g.addColorStop(1, '#d3d7e6');
      ctx.fillStyle = g; ctx.fillRect(x, y, s, s);
      ctx.strokeStyle = 'rgba(100,110,150,0.45)'; ctx.lineWidth = 1.5; ctx.strokeRect(x + 3, y + 3, s - 6, s - 6);
      ctx.fillStyle = 'rgba(90,100,140,0.55)'; for (const [a, b] of [[7, 7], [s - 7, 7], [7, s - 7], [s - 7, s - 7]]) { circle(ctx, x + a, y + b, 1.8); ctx.fill(); }
      if ((tx + ty) % 3 === 0) { ctx.fillStyle = 'rgba(90,140,255,0.18)'; ctx.fillRect(x + 10, y + s / 2 - 3, s - 20, 6); }
      break;
    }
  }
}

// ------------------------------------------------------------------ ブロック（カウンター・設備）のスプライト
const spriteCache = new Map();
function counterColors(style) {
  switch (style) {
    case 'steel': return { top: '#cfd5dc', top2: '#aeb6bf', front: '#6f7782', edge: '#e9eef3', line: '#4f5660' };
    case 'painted': return { top: '#8fb3a6', top2: '#7aa293', front: '#4f7468', edge: '#b8d6ca', line: '#2f4a41' };
    case 'frost': return { top: '#a9b5c2', top2: '#96a3b2', front: '#56616e', edge: '#eef5fb', line: '#323a44' };
    case 'white': return { top: '#f1f3fa', top2: '#d9deec', front: '#8c95b5', edge: '#ffffff', line: '#5b6488' };
    case 'wall': return { top: '#7b5844', top2: '#6a4a38', front: '#4e3426', edge: '#9a7258', line: '#2e1d14' };
    case 'wallDark': return { top: '#545b70', top2: '#474d60', front: '#2c3040', edge: '#727a92', line: '#1a1d28' };
    case 'wallTeal': return { top: '#3f6158', top2: '#36544c', front: '#22372f', edge: '#5d8478', line: '#14221d' };
    case 'walnut': return { top: '#9c6b45', top2: '#835638', front: '#5a3620', edge: '#c99466', line: '#2a170b', trim: '#d9a944' };
    case 'skyblue': return { top: '#f5f0e6', top2: '#e4dccd', front: '#3f6f9f', edge: '#ffffff', line: '#23405e', trim: '#e9c46a' };
    case 'lacquer': return { top: '#6a2c22', top2: '#55221b', front: '#2e1512', edge: '#b9563f', line: '#120806', trim: '#d4a64a' };
    default: return { top: '#cf9a66', top2: '#bb8452', front: '#7c4b2b', edge: '#ebc193', line: '#43260f' };
  }
}
// mask: 隣が同じ種類のブロックかどうか（1=上 2=右 4=下 8=左）。つながる辺は線を引かず、1枚の天板に見せる
function drawBlockBase(ctx, style, opts = {}) {
  const c = counterColors(style);
  const s = TS, m = opts.mask ?? 0;
  const U = m & 1, R = m & 2, D = m & 4, Lf = m & 8;
  const wall = style.startsWith('wall');
  // 前面
  const fg = ctx.createLinearGradient(0, s, 0, s + H);
  fg.addColorStop(0, c.front); fg.addColorStop(1, shade(c.front, -0.42));
  ctx.fillStyle = fg; ctx.fillRect(0, s, s, H);
  if (wall) {
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1;
    for (let r = 0; r < 2; r++) { ctx.beginPath(); ctx.moveTo(0, s + r * H / 2); ctx.lineTo(s, s + r * H / 2); ctx.stroke(); for (let k = 0; k < 3; k++) { const bx = ((k + r * 0.5) * s / 2.5) % s; ctx.beginPath(); ctx.moveTo(bx, s + r * H / 2); ctx.lineTo(bx, s + (r + 1) * H / 2); ctx.stroke(); } }
  } else if (!opts.noDoors) {
    // 戸棚の扉（隣とつながっていれば扉の間隔をそろえる）
    const pad = 4;
    ctx.fillStyle = 'rgba(255,255,255,0.07)'; rr(ctx, pad, s + 6, s - pad * 2, H - 13, 3); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.32)'; ctx.lineWidth = 1.2; rr(ctx, pad + 0.5, s + 6.5, s - pad * 2 - 1, H - 14, 3); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.12)'; ctx.beginPath(); ctx.moveTo(pad + 2, s + 8); ctx.lineTo(s - pad - 2, s + 8); ctx.stroke();
    ctx.fillStyle = c.trim ?? 'rgba(255,255,255,0.55)'; rr(ctx, s / 2 - 7, s + 9, 14, 3, 1.5); ctx.fill();
  }
  // 天板の下の影（天板が少し張り出している）
  const lip = ctx.createLinearGradient(0, s, 0, s + 7); lip.addColorStop(0, 'rgba(0,0,0,0.38)'); lip.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = lip; ctx.fillRect(0, s, s, 7);
  // 幅木
  ctx.fillStyle = 'rgba(0,0,0,0.38)'; ctx.fillRect(0, s + H - 4, s, 4);
  // 上面
  const tg = ctx.createLinearGradient(0, 0, 0, s);
  tg.addColorStop(0, c.top); tg.addColorStop(1, c.top2);
  ctx.fillStyle = tg; ctx.fillRect(0, 0, s, s);
  if (style === 'wood' || style === 'walnut') {
    // 横に通る板目（どのマスでも同じ高さなので隣とつながる）
    const dark = style === 'walnut' ? 'rgba(40,20,8,' : 'rgba(110,60,25,';
    for (let k = 0; k < 4; k++) {
      const y0 = k * s / 4;
      ctx.fillStyle = `rgba(255,235,200,${0.03 + (k % 2) * 0.04})`; ctx.fillRect(0, y0, s, s / 4);
      ctx.fillStyle = dark + '0.28)'; ctx.fillRect(0, y0 + s / 4 - 1, s, 1);
      ctx.strokeStyle = dark + '0.12)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, y0 + 6 + k); ctx.bezierCurveTo(s * 0.3, y0 + 3 + k, s * 0.6, y0 + 10 - k, s, y0 + 6 + k); ctx.stroke();
    }
  } else if (style === 'skyblue' || style === 'lacquer') {
    ctx.fillStyle = style === 'skyblue' ? 'rgba(170,150,120,0.10)' : 'rgba(0,0,0,0.12)';
    for (let k = 0; k < 6; k++) { ctx.beginPath(); ctx.ellipse(hash(k, 1) * s, hash(k, 2) * s, 6 + hash(k, 3) * 8, 2, hash(k, 4) * 3, 0, 7); ctx.fill(); }
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(0, s * 0.18, s, 2);
  } else if (style === 'steel' || style === 'white') {
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(0, s * 0.15, s, 3); ctx.fillRect(0, s * 0.55, s, 2);
  } else if (style === 'painted' || style === 'frost') {
    ctx.strokeStyle = 'rgba(30,50,60,0.3)'; ctx.lineWidth = 1;
    for (let k = 1; k < 3; k++) { ctx.beginPath(); ctx.moveTo(0, k * s / 3); ctx.lineTo(s, k * s / 3); ctx.stroke(); }
    if (style === 'frost') {
      // ふちに積もった雪
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      if (!U) for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.ellipse(6 + k * 17, 3, 9, 4, 0, 0, 7); ctx.fill(); }
      ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(0, s + 1, s, 3);
    }
  } else if (style.startsWith('wall')) {
    ctx.fillStyle = 'rgba(0,0,0,0.12)';
    for (let k = 0; k < 4; k++) ctx.fillRect(hash(k, 3) * s * 0.8, hash(k, 9) * s * 0.8, 8, 5);
  }
  // 面取り: 外に出ている辺だけ明るく／暗く
  if (!U) { ctx.fillStyle = c.edge; ctx.fillRect(0, 0, s, 3); }
  if (!Lf) { ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.fillRect(0, 0, 2.5, s); }
  if (!R) { ctx.fillStyle = 'rgba(0,0,0,0.16)'; ctx.fillRect(s - 3, 0, 3, s); }
  if (!D) {
    ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.fillRect(0, s - 3, s, 3);
    ctx.fillStyle = shade(c.edge, -0.08); ctx.fillRect(0, s - 1.5, s, 1.5);   // 天板のふち
  }
  // つなぎ目はごく薄く
  ctx.fillStyle = 'rgba(0,0,0,0.07)';
  if (Lf) ctx.fillRect(0, 0, 1, s);
  if (U) ctx.fillRect(0, 0, s, 1);
  // 外側の輪郭
  ctx.strokeStyle = c.line; ctx.lineWidth = 1.5; ctx.beginPath();
  if (!U) { ctx.moveTo(0, 0.75); ctx.lineTo(s, 0.75); }
  if (!Lf) { ctx.moveTo(0.75, 0); ctx.lineTo(0.75, s + H); }
  if (!R) { ctx.moveTo(s - 0.75, 0); ctx.lineTo(s - 0.75, s + H); }
  ctx.moveTo(0, s + H - 0.75); ctx.lineTo(s, s + H - 0.75);
  ctx.moveTo(0, s); ctx.lineTo(s, s);
  ctx.stroke();
  if (Lf && !wall) { ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(0, s, 1, H); }
}

function makeSprite(key, style, tile, mask) {
  const cv = mk(TS, TS + H), ctx = cv.getContext('2d');
  const s = TS, cx = s / 2, cy = s / 2;
  switch (tile.type) {
    case T.WALL: drawBlockBase(ctx, style === 'wood' || style === 'walnut' ? 'wall' : style === 'painted' ? 'wallTeal' : 'wallDark', { mask }); break;
    case T.COUNTER: drawBlockBase(ctx, style, { mask }); break;
    case T.LEVER: {
      drawBlockBase(ctx, style, { mask, noDoors: true });
      // 前面: 黄黒の注意板
      ctx.save(); rr(ctx, 6, s + 4, s - 12, H - 9, 4); ctx.clip();
      ctx.fillStyle = '#f2c230'; ctx.fillRect(0, s, s, H);
      ctx.fillStyle = '#2b2b2b'; for (let k = -2; k < 8; k++) { ctx.beginPath(); ctx.moveTo(k * 12, s + H); ctx.lineTo(k * 12 + 6, s + H); ctx.lineTo(k * 12 + 6 + H, s); ctx.lineTo(k * 12 + H, s); ctx.closePath(); ctx.fill(); }
      ctx.restore();
      // 天板: 金属の台座と溝
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; rr(ctx, 10, 14, s - 18, s - 24, 8); ctx.fill();
      const mg = ctx.createLinearGradient(0, 10, 0, s - 12); mg.addColorStop(0, '#c9d0d8'); mg.addColorStop(1, '#7c8590');
      ctx.fillStyle = mg; rr(ctx, 9, 11, s - 18, s - 24, 8); ctx.fill();
      ctx.fillStyle = '#2d3138'; rr(ctx, 16, cy - 4, s - 32, 8, 4); ctx.fill();
      break;
    }
    case T.CRATE: {
      drawBlockBase(ctx, style, { mask, noDoors: true });
      // 木箱（天板に埋め込んだ深い箱）
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; rr(ctx, 4, 6, s - 8, s - 9, 5); ctx.fill();
      const bg = ctx.createLinearGradient(0, 4, 0, s - 4); bg.addColorStop(0, '#b07a45'); bg.addColorStop(1, '#8a5a30');
      ctx.fillStyle = bg; rr(ctx, 4, 4, s - 8, s - 9, 5); ctx.fill();
      const ig = ctx.createLinearGradient(0, 9, 0, s - 10); ig.addColorStop(0, '#2e1c0d'); ig.addColorStop(1, '#5c3a1c');
      ctx.fillStyle = ig; rr(ctx, 9, 9, s - 18, s - 19, 3); ctx.fill();
      ctx.strokeStyle = '#5a3618'; ctx.lineWidth = 1.5; rr(ctx, 4.5, 4.5, s - 9, s - 10, 5); ctx.stroke();
      ctx.fillStyle = 'rgba(255,230,190,0.35)'; ctx.fillRect(7, 5, s - 14, 2);
      for (const [dx, dy] of [[-0.14, 0.08], [0.15, 0.1], [0, -0.1]]) drawIngredient(ctx, tile.ing, 'raw', cx + dx * s, cy + dy * s - 1, s * 0.46);
      // 前面: 札
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; rr(ctx, cx - 14, s + 5, 30, H - 9, 4); ctx.fill();
      ctx.fillStyle = '#f6ead0'; rr(ctx, cx - 15, s + 4, 30, H - 9, 4); ctx.fill();
      ctx.strokeStyle = 'rgba(90,55,25,0.6)'; ctx.lineWidth = 1; ctx.stroke();
      drawIngredient(ctx, tile.ing, 'raw', cx, s + 4 + (H - 9) / 2, H - 9);
      break;
    }
    case T.BOARD: {
      drawBlockBase(ctx, style, { mask });
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(-0.08);
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; rr(ctx, -s * 0.38 + 2, -s * 0.3 + 3, s * 0.76, s * 0.6, 6); ctx.fill();
      const g = ctx.createLinearGradient(0, -s * 0.3, 0, s * 0.3); g.addColorStop(0, '#f1d6a4'); g.addColorStop(1, '#d9b47a');
      ctx.fillStyle = g; rr(ctx, -s * 0.38, -s * 0.3, s * 0.76, s * 0.6, 6); ctx.fill();
      ctx.strokeStyle = '#a77b45'; ctx.lineWidth = 1.5; ctx.stroke();
      ctx.strokeStyle = 'rgba(160,110,60,0.35)'; ctx.lineWidth = 1;
      for (let k = -2; k <= 2; k++) { ctx.beginPath(); ctx.moveTo(-s * 0.34, k * 6); ctx.bezierCurveTo(-10, k * 6 - 2, 10, k * 6 + 2, s * 0.34, k * 6); ctx.stroke(); }
      ctx.fillStyle = '#7a4a2a'; circle(ctx, s * 0.3, -s * 0.22, 3); ctx.fill();
      ctx.restore();
      // 包丁
      ctx.save(); ctx.translate(s * 0.78, s * 0.18); ctx.rotate(0.9);
      ctx.fillStyle = '#5b3a22'; rr(ctx, -3, 0, 6, 12, 2); ctx.fill();
      const bl = ctx.createLinearGradient(-5, 0, 5, 0); bl.addColorStop(0, '#f4f7fa'); bl.addColorStop(1, '#a9b4bf');
      ctx.fillStyle = bl; ctx.beginPath(); ctx.moveTo(-4, 0); ctx.lineTo(4, 0); ctx.lineTo(4, -18); ctx.quadraticCurveTo(0, -24, -4, -18); ctx.closePath(); ctx.fill();
      ctx.restore();
      break;
    }
    case T.POT: case T.GRILL: {
      // コンロ: ステンレスの台に黒いガラスのこんろ板、前面に操作パネル
      drawBlockBase(ctx, 'steel', { mask, noDoors: true });
      ctx.fillStyle = '#23262c'; rr(ctx, 5, s + 6, s - 10, H - 12, 4); ctx.fill();
      for (const kx of [0.3, 0.7]) {
        ball(ctx, s * kx, s + 6 + (H - 12) / 2, 5, '#d5dae1', 0.45);
        ctx.strokeStyle = '#3a3f47'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(s * kx, s + 6 + (H - 12) / 2); ctx.lineTo(s * kx + 3, s + 6 + (H - 12) / 2 - 3); ctx.stroke();
      }
      ctx.fillStyle = '#ff5a3c'; circle(ctx, s * 0.5, s + 6 + (H - 12) / 2, 2); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.4)'; rr(ctx, 4, 5, s - 8, s - 8, 7); ctx.fill();
      const hg = ctx.createLinearGradient(0, 4, s, s); hg.addColorStop(0, '#3c4049'); hg.addColorStop(1, '#16181c');
      ctx.fillStyle = hg; rr(ctx, 4, 3, s - 8, s - 8, 7); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.10)'; ctx.beginPath(); ctx.moveTo(8, 6); ctx.lineTo(s * 0.55, 6); ctx.lineTo(8, s * 0.45); ctx.closePath(); ctx.fill();
      // バーナー
      const bcy = cy - 1;
      ctx.strokeStyle = '#0c0d10'; ctx.lineWidth = 5; circle(ctx, cx, bcy, s * 0.3); ctx.stroke();
      ctx.strokeStyle = '#4a4f58'; ctx.lineWidth = 1.5; circle(ctx, cx, bcy, s * 0.3); ctx.stroke();
      ctx.fillStyle = '#2b2e34'; circle(ctx, cx, bcy, s * 0.12); ctx.fill();
      ctx.strokeStyle = '#08090b'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
      for (let k = 0; k < 4; k++) { const a = k * Math.PI / 2 + Math.PI / 4; ctx.beginPath(); ctx.moveTo(cx + Math.cos(a) * s * 0.14, bcy + Math.sin(a) * s * 0.14); ctx.lineTo(cx + Math.cos(a) * s * 0.4, bcy + Math.sin(a) * s * 0.4); ctx.stroke(); }
      ctx.lineCap = 'butt';
      break;
    }
    case T.SINK: {
      drawBlockBase(ctx, 'steel', { mask, noDoors: true });
      const g = ctx.createLinearGradient(0, 8, 0, s - 8); g.addColorStop(0, '#8c96a2'); g.addColorStop(1, '#c4ccd5');
      ctx.fillStyle = g; rr(ctx, 7, 10, s - 14, s - 18, 8); ctx.fill();
      const w = ctx.createLinearGradient(0, 14, 0, s - 10); w.addColorStop(0, 'rgba(120,190,230,0.85)'); w.addColorStop(1, 'rgba(70,150,210,0.85)');
      ctx.fillStyle = w; rr(ctx, 11, 16, s - 22, s - 28, 6); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.fillRect(16, 20, 14, 2);
      ctx.fillStyle = '#d7dde4'; rr(ctx, cx - 4, 1, 8, 12, 3); ctx.fill(); ctx.fillStyle = '#9aa3ad'; ctx.fillRect(cx - 2, 10, 4, 6);
      break;
    }
    case T.PLATES: {
      drawBlockBase(ctx, style, { mask });
      ctx.fillStyle = 'rgba(0,0,0,0.12)'; rr(ctx, 6, 6, s - 12, s - 12, 6); ctx.fill();
      break;
    }
    case T.DIRTY: {
      drawBlockBase(ctx, 'steel', { mask, noDoors: true });
      ctx.fillStyle = '#2a2d33'; rr(ctx, 7, 7, s - 14, s - 14, 6); ctx.fill();
      ctx.strokeStyle = '#ffb703'; ctx.lineWidth = 3; ctx.setLineDash([6, 5]); rr(ctx, 7, 7, s - 14, s - 14, 6); ctx.stroke(); ctx.setLineDash([]);
      ctx.fillStyle = '#ffb703'; ctx.font = `bold ${H - 8}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('返却', cx, s + H / 2);
      break;
    }
    case T.SERVE: {
      // 配膳口: 金の縁の窓と、上向きに流れるローラー
      const fg = ctx.createLinearGradient(0, s, 0, s + H); fg.addColorStop(0, '#2b2f3a'); fg.addColorStop(1, '#14161c');
      ctx.fillStyle = fg; ctx.fillRect(0, s, s, H);
      ctx.fillStyle = '#ffd166'; ctx.font = `bold ${H - 6}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('配膳', cx, s + H / 2 + 1);
      ctx.fillStyle = '#1d2029'; ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = '#e0b14a'; ctx.lineWidth = 4; ctx.strokeRect(3, 3, s - 6, s - 6);
      ctx.strokeStyle = '#3c4150'; ctx.lineWidth = 2; for (let k = 1; k < 6; k++) { ctx.beginPath(); ctx.moveTo(8, k * s / 6); ctx.lineTo(s - 8, k * s / 6); ctx.stroke(); }
      break;
    }
    case T.TRASH: {
      // ゴミ箱: 緑の大きな箱。上面は開いた黒い口、前面に「ゴミ」
      const fg = ctx.createLinearGradient(0, s, 0, s + H); fg.addColorStop(0, '#2f6b45'); fg.addColorStop(1, '#173a25');
      ctx.fillStyle = fg; ctx.fillRect(0, s, s, H);
      ctx.fillStyle = '#e9f5db'; ctx.font = `bold ${H - 7}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('ゴミ', cx, s + H / 2 + 1);
      const tg = ctx.createLinearGradient(0, 0, 0, s); tg.addColorStop(0, '#4f9a68'); tg.addColorStop(1, '#3a7d52');
      ctx.fillStyle = tg; ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#0e1410'; rr(ctx, 8, 8, s - 16, s - 16, 10); ctx.fill();
      const ig = ctx.createRadialGradient(cx, cy + 6, 2, cx, cy, s * 0.4); ig.addColorStop(0, '#000'); ig.addColorStop(1, '#22302a');
      ctx.fillStyle = ig; rr(ctx, 11, 11, s - 22, s - 22, 8); ctx.fill();
      ctx.fillStyle = 'rgba(160,190,150,0.35)'; ctx.fillRect(16, cy + 6, 8, 3); ctx.fillRect(s - 26, cy - 4, 6, 3);
      ctx.fillStyle = '#7fc596'; ctx.fillRect(0, 0, s, 3);
      ctx.strokeStyle = '#123020'; ctx.lineWidth = 1; ctx.strokeRect(0.5, 0.5, s - 1, s + H - 1);
      break;
    }
    case T.CONVEYOR: {
      ctx.fillStyle = '#3a3e45'; ctx.fillRect(0, s, s, H);
      ctx.fillStyle = '#ffb703'; for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.moveTo(k * 18, s + H); ctx.lineTo(k * 18 + 9, s + H); ctx.lineTo(k * 18 + 18, s); ctx.lineTo(k * 18 + 9, s); ctx.closePath(); ctx.fill(); }
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.fillRect(0, s, s, H);
      ctx.fillStyle = '#7d848e'; ctx.fillRect(0, 0, s, s);
      break;
    }
  }
  return cv;
}
function sprite(theme, tile, mask = 0) {
  const style = THEMES[theme].counter;
  const key = `${theme}:${tile.type}:${tile.ing ?? ''}:${mask}`;
  if (!spriteCache.has(key)) spriteCache.set(key, makeSprite(key, style, tile, mask));
  return spriteCache.get(key);
}
// つながって見せるブロックの系統（壁は壁どうし、ベルトはベルトどうし、それ以外のカウンター類はまとめて）
const blockFamily = (t) => (t.type === T.WALL ? 'w' : t.type === T.CONVEYOR ? 'c' : t.type === T.SERVE || t.type === T.TRASH ? 's' : 'k');
function neighborMask(w, tile, get) {
  const f = blockFamily(tile);
  let m = 0;
  [[0, -1, 1], [1, 0, 2], [0, 1, 4], [-1, 0, 8]].forEach(([dx, dy, bit]) => {
    const n = get(dx, dy);
    if (n && w.isSolid(n) && blockFamily(n) === f) m |= bit;
  });
  return m;
}

// ------------------------------------------------------------------ 食材
const COL = { cucumber: '#3f9b4a', onion: '#e3c18f', meat: '#d0545a', fish: '#7ea2c0', bread: '#d99a50', rice: '#f6f3e8', nori: '#22432f', cheese: '#f5cd4f' };

export function drawIngredient(ctx, id, state, cx, cy, s) {
  ctx.save();
  if (state === 'burnt') {
    ball(ctx, cx, cy, s * 0.3, '#2a2522', 0.15);
    ctx.fillStyle = 'rgba(255,120,40,0.5)'; circle(ctx, cx + s * 0.1, cy + s * 0.05, s * 0.05); ctx.fill();
    ctx.restore(); return;
  }
  if ((id === 'tomato' || id === 'lettuce') && ready(IMG[id])) {
    img(ctx, state === 'cut' ? id + '_cut' : id, cx, cy, s * 0.92); ctx.restore(); return;
  }
  ctx.lineWidth = Math.max(1, s * 0.035); ctx.strokeStyle = OUT;
  switch (id) {
    case 'tomato': ball(ctx, cx, cy, s * 0.32, '#e63946'); break;
    case 'lettuce': ball(ctx, cx, cy, s * 0.32, '#8ac926'); break;
    case 'cucumber':
      if (state === 'cut') {
        for (const [dx, dy] of [[-0.16, -0.08], [0.16, -0.08], [0, 0.15]]) {
          ball(ctx, cx + dx * s, cy + dy * s, s * 0.17, '#3f9b4a', 0.2);
          ctx.fillStyle = '#d6efbf'; circle(ctx, cx + dx * s, cy + dy * s, s * 0.12); ctx.fill();
          ctx.fillStyle = '#a9d68b'; for (let k = 0; k < 3; k++) { circle(ctx, cx + dx * s + Math.cos(k * 2.1) * s * 0.05, cy + dy * s + Math.sin(k * 2.1) * s * 0.05, s * 0.018); ctx.fill(); }
        }
      } else {
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(-0.55);
        const g = ctx.createLinearGradient(0, -s * 0.15, 0, s * 0.15); g.addColorStop(0, '#6cc56f'); g.addColorStop(0.5, '#2f8a3c'); g.addColorStop(1, '#1d5e27');
        ctx.fillStyle = g; rr(ctx, -s * 0.42, -s * 0.14, s * 0.84, s * 0.28, s * 0.14); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#b6e3a0'; for (let k = -2; k <= 2; k++) { circle(ctx, k * s * 0.14, -s * 0.04 + (k % 2) * s * 0.06, s * 0.018); ctx.fill(); }
        ctx.restore();
      }
      break;
    case 'onion':
      if (state === 'raw') {
        const g = ctx.createRadialGradient(cx - s * 0.1, cy - s * 0.05, s * 0.05, cx, cy, s * 0.38);
        g.addColorStop(0, '#f8e4c0'); g.addColorStop(1, '#c48f55');
        ctx.fillStyle = g; ctx.beginPath();
        ctx.moveTo(cx, cy - s * 0.4); ctx.bezierCurveTo(cx + s * 0.12, cy - s * 0.25, cx + s * 0.4, cy - s * 0.1, cx + s * 0.32, cy + s * 0.15);
        ctx.bezierCurveTo(cx + s * 0.25, cy + s * 0.35, cx - s * 0.25, cy + s * 0.35, cx - s * 0.32, cy + s * 0.15);
        ctx.bezierCurveTo(cx - s * 0.4, cy - s * 0.1, cx - s * 0.12, cy - s * 0.25, cx, cy - s * 0.4); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = 'rgba(150,100,50,0.5)'; for (const k of [-0.12, 0, 0.12]) { ctx.beginPath(); ctx.moveTo(cx + k * s * 0.5, cy - s * 0.3); ctx.quadraticCurveTo(cx + k * s * 1.6, cy, cx + k * s, cy + s * 0.28); ctx.stroke(); }
      } else {
        const boiled = state === 'boiled';
        for (const [dx, dy, r] of [[-0.14, -0.06, 0.2], [0.14, -0.04, 0.18], [0, 0.14, 0.19]]) {
          ctx.strokeStyle = boiled ? '#c7832d' : '#d9b98a'; ctx.lineWidth = s * 0.05;
          circle(ctx, cx + dx * s, cy + dy * s, s * r); ctx.stroke();
          ctx.strokeStyle = boiled ? '#e8a84c' : '#f6ead2'; ctx.lineWidth = s * 0.03;
          circle(ctx, cx + dx * s, cy + dy * s, s * r * 0.55); ctx.stroke();
        }
      }
      break;
    case 'meat':
      if (state === 'raw') {
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(0.25);
        const g = ctx.createRadialGradient(-s * 0.1, -s * 0.1, s * 0.05, 0, 0, s * 0.4); g.addColorStop(0, '#f08a8f'); g.addColorStop(1, '#a8323a');
        ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, s * 0.38, s * 0.28, 0, 0, 7); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = '#fbe3dc'; ctx.lineWidth = s * 0.05; ctx.beginPath(); ctx.ellipse(0, 0, s * 0.33, s * 0.23, 0, 3.6, 5.6); ctx.stroke();
        ctx.fillStyle = '#fff4ee'; circle(ctx, s * 0.12, -s * 0.02, s * 0.06); ctx.fill();
        ctx.restore();
      } else {
        const grilled = state === 'grilled';
        ball(ctx, cx, cy, s * 0.31, grilled ? '#7b4527' : '#d97b80', 0.25);
        if (grilled) { ctx.strokeStyle = '#3a1e0e'; ctx.lineWidth = s * 0.05; for (const d of [-0.12, 0, 0.12]) { ctx.beginPath(); ctx.moveTo(cx - s * 0.18, cy + d * s - s * 0.08); ctx.lineTo(cx + s * 0.18, cy + d * s + s * 0.08); ctx.stroke(); } }
        else { ctx.fillStyle = 'rgba(255,230,225,0.7)'; for (let k = 0; k < 5; k++) { circle(ctx, cx + Math.cos(k * 1.3) * s * 0.17, cy + Math.sin(k * 1.3) * s * 0.15, s * 0.025); ctx.fill(); } }
      }
      break;
    case 'fish':
      if (state === 'raw') {
        const g = ctx.createLinearGradient(0, cy - s * 0.18, 0, cy + s * 0.18); g.addColorStop(0, '#5e83a6'); g.addColorStop(0.55, '#a9c2d6'); g.addColorStop(1, '#eef4f8');
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(cx - s * 0.36, cy);
        ctx.quadraticCurveTo(cx - s * 0.1, cy - s * 0.24, cx + s * 0.2, cy - s * 0.04); ctx.lineTo(cx + s * 0.42, cy - s * 0.18); ctx.lineTo(cx + s * 0.38, cy); ctx.lineTo(cx + s * 0.42, cy + s * 0.18); ctx.lineTo(cx + s * 0.2, cy + s * 0.04);
        ctx.quadraticCurveTo(cx - s * 0.1, cy + s * 0.24, cx - s * 0.36, cy); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fff'; circle(ctx, cx - s * 0.22, cy - s * 0.04, s * 0.05); ctx.fill(); ctx.fillStyle = '#111'; circle(ctx, cx - s * 0.22, cy - s * 0.04, s * 0.028); ctx.fill();
      } else {
        const grilled = state === 'grilled';
        for (const d of [-0.13, 0.13]) {
          const g = ctx.createLinearGradient(0, cy + d * s - s * 0.1, 0, cy + d * s + s * 0.1);
          g.addColorStop(0, grilled ? '#f0c27a' : '#ff9f80'); g.addColorStop(1, grilled ? '#b8732f' : '#e8664a');
          ctx.fillStyle = g; rr(ctx, cx - s * 0.32, cy + d * s - s * 0.1, s * 0.64, s * 0.2, s * 0.07); ctx.fill(); ctx.stroke();
          ctx.strokeStyle = grilled ? 'rgba(90,40,10,0.6)' : 'rgba(255,255,255,0.7)'; ctx.lineWidth = s * 0.025;
          for (const k of [-0.15, 0, 0.15]) { ctx.beginPath(); ctx.moveTo(cx + k * s + s * 0.04, cy + d * s - s * 0.08); ctx.lineTo(cx + k * s - s * 0.04, cy + d * s + s * 0.08); ctx.stroke(); }
          ctx.strokeStyle = OUT; ctx.lineWidth = Math.max(1, s * 0.035);
        }
      }
      break;
    case 'bread': {
      const g = ctx.createLinearGradient(0, cy - s * 0.25, 0, cy + s * 0.2); g.addColorStop(0, '#f2b968'); g.addColorStop(1, '#b8722c');
      ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(cx, cy, s * 0.38, s * 0.3, 0, 0, 7); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.beginPath(); ctx.ellipse(cx - s * 0.1, cy - s * 0.12, s * 0.15, s * 0.07, -0.3, 0, 7); ctx.fill();
      ctx.fillStyle = '#fff6dc'; for (const [dx, dy, a] of [[-0.15, -0.05, 0.4], [0.02, -0.15, -0.3], [0.17, -0.02, 0.8], [0.05, 0.08, 0.1], [-0.08, 0.1, -0.6]]) { ctx.save(); ctx.translate(cx + dx * s, cy + dy * s); ctx.rotate(a); ctx.beginPath(); ctx.ellipse(0, 0, s * 0.035, s * 0.016, 0, 0, 7); ctx.fill(); ctx.restore(); }
      break;
    }
    case 'rice':
      if (state === 'raw') {
        const g = ctx.createLinearGradient(cx - s * 0.28, 0, cx + s * 0.28, 0); g.addColorStop(0, '#d8c9a3'); g.addColorStop(0.5, '#f4ead0'); g.addColorStop(1, '#c9b78d');
        ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(cx - s * 0.24, cy - s * 0.26); ctx.quadraticCurveTo(cx, cy - s * 0.36, cx + s * 0.24, cy - s * 0.26); ctx.lineTo(cx + s * 0.3, cy + s * 0.3); ctx.lineTo(cx - s * 0.3, cy + s * 0.3); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#c0392b'; circle(ctx, cx, cy + s * 0.04, s * 0.13); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.font = `bold ${s * 0.17}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('米', cx, cy + s * 0.05);
      } else {
        ball(ctx, cx, cy + s * 0.04, s * 0.3, '#f6f3e8', 0.6);
        ctx.fillStyle = 'rgba(200,195,180,0.8)'; for (let k = 0; k < 9; k++) { ctx.save(); ctx.translate(cx + Math.cos(k * 2.4) * s * 0.17 * (k % 3 / 2 + 0.3), cy + s * 0.04 + Math.sin(k * 2.4) * s * 0.15 * (k % 3 / 2 + 0.3)); ctx.rotate(k); ctx.beginPath(); ctx.ellipse(0, 0, s * 0.035, s * 0.018, 0, 0, 7); ctx.fill(); ctx.restore(); }
      }
      break;
    case 'nori': {
      const g = ctx.createLinearGradient(cx - s * 0.3, cy - s * 0.3, cx + s * 0.3, cy + s * 0.3); g.addColorStop(0, '#355e45'); g.addColorStop(1, '#152b1e');
      ctx.fillStyle = g; rr(ctx, cx - s * 0.3, cy - s * 0.28, s * 0.6, s * 0.56, s * 0.04); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = 'rgba(120,170,130,0.35)'; ctx.lineWidth = s * 0.02; for (const d of [-0.12, 0, 0.12]) { ctx.beginPath(); ctx.moveTo(cx - s * 0.27, cy + d * s); ctx.lineTo(cx + s * 0.27, cy + d * s); ctx.stroke(); }
      break;
    }
    case 'cheese': {
      const g = ctx.createLinearGradient(0, cy - s * 0.25, 0, cy + s * 0.25); g.addColorStop(0, '#ffe07a'); g.addColorStop(1, '#e0a92b');
      ctx.fillStyle = g;
      if (state === 'cut') { ctx.save(); ctx.translate(cx, cy); ctx.rotate(0.15); rr(ctx, -s * 0.28, -s * 0.24, s * 0.56, s * 0.48, s * 0.05); ctx.fill(); ctx.stroke(); ctx.restore(); }
      else { ctx.beginPath(); ctx.moveTo(cx - s * 0.38, cy + s * 0.22); ctx.lineTo(cx + s * 0.38, cy + s * 0.22); ctx.lineTo(cx + s * 0.38, cy - s * 0.06); ctx.lineTo(cx - s * 0.38, cy + s * 0.02); ctx.closePath(); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ffeaa0'; ctx.beginPath(); ctx.moveTo(cx - s * 0.38, cy + s * 0.02); ctx.lineTo(cx + s * 0.38, cy - s * 0.06); ctx.lineTo(cx + s * 0.2, cy - s * 0.2); ctx.closePath(); ctx.fill(); ctx.stroke(); }
      ctx.fillStyle = '#d39a1f'; for (const [dx, dy, r] of [[-0.14, 0.1, 0.05], [0.12, 0.12, 0.04], [0.22, 0.02, 0.03], [-0.02, 0, 0.03]]) { circle(ctx, cx + dx * s, cy + dy * s, s * r); ctx.fill(); }
      break;
    }
  }
  ctx.restore();
}

// ------------------------------------------------------------------ 皿・アイテム
function plateDisc(ctx, cx, cy, s, dirty = false) {
  ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(cx + 1, cy + s * 0.06, s * 0.44, s * 0.38, 0, 0, 7); ctx.fill();
  const g = ctx.createRadialGradient(cx - s * 0.12, cy - s * 0.12, s * 0.05, cx, cy, s * 0.44);
  g.addColorStop(0, '#ffffff'); g.addColorStop(0.75, '#eef1f4'); g.addColorStop(1, '#b9c1c9');
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(cx, cy, s * 0.44, s * 0.38, 0, 0, 7); ctx.fill();
  ctx.strokeStyle = 'rgba(120,130,140,0.6)'; ctx.lineWidth = 1; ctx.stroke();
  ctx.strokeStyle = 'rgba(160,170,180,0.6)'; ctx.beginPath(); ctx.ellipse(cx, cy, s * 0.3, s * 0.25, 0, 0, 7); ctx.stroke();
  if (dirty) {
    ctx.fillStyle = 'rgba(120,95,55,0.5)';
    for (const [dx, dy, r] of [[-0.12, 0.02, 0.1], [0.14, 0.08, 0.07], [0.04, -0.12, 0.06]]) { ctx.beginPath(); ctx.ellipse(cx + dx * s, cy + dy * s, s * r, s * r * 0.7, 0.4, 0, 7); ctx.fill(); }
  }
}

export function drawPlate(ctx, contents, cx, cy, s) {
  plateDisc(ctx, cx, cy, s);
  if (!contents.length) return;
  const r = matchRecipe(contents);
  if (r === 'mixed_salad' && ready(IMG.salad)) { img(ctx, 'salad', cx, cy - s * 0.02, s * 0.62); return; }
  if (contents.some((c) => c.id === 'bread')) {           // バーガー: 積み上げ
    const order = ['bread', 'meat', 'cheese', 'tomato', 'lettuce'];
    const sorted = [...contents].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
    sorted.forEach((c, i) => drawIngredient(ctx, c.id, c.state, cx, cy + s * 0.06 - i * s * 0.07, s * 0.55));
    return;
  }
  if (contents.some((c) => c.id === 'rice') && contents.some((c) => c.id === 'nori')) { // 巻き寿司
    for (const [dx, dy] of [[-0.14, -0.05], [0.14, -0.05], [0, 0.12]]) {
      const x = cx + dx * s, y = cy + dy * s;
      ctx.fillStyle = '#1d3a28'; circle(ctx, x, y, s * 0.13); ctx.fill();
      ctx.fillStyle = '#f7f4ea'; circle(ctx, x, y, s * 0.1); ctx.fill();
      const f = contents.find((c) => c.id !== 'rice' && c.id !== 'nori');
      ctx.fillStyle = f?.id === 'fish' ? '#f2876b' : '#4fae55'; circle(ctx, x, y, s * 0.045); ctx.fill();
    }
    return;
  }
  if (contents.every((c) => c.id === 'onion') && contents.length === 3) { // スープ
    const g = ctx.createRadialGradient(cx, cy, s * 0.05, cx, cy, s * 0.3); g.addColorStop(0, '#f2b45b'); g.addColorStop(1, '#c97b26');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(cx, cy, s * 0.3, s * 0.25, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#fbe3b0'; ctx.lineWidth = 2; for (const [dx, dy] of [[-0.1, -0.03], [0.09, 0.05]]) { circle(ctx, cx + dx * s, cy + dy * s, s * 0.06); ctx.stroke(); }
    return;
  }
  const n = contents.length;
  contents.forEach((c, i) => {
    const a = (i / n) * Math.PI * 2 - Math.PI / 2, rr2 = n === 1 ? 0 : s * 0.14;
    drawIngredient(ctx, c.id, c.state, cx + Math.cos(a) * rr2, cy + Math.sin(a) * rr2 * 0.85, s * (n === 1 ? 0.62 : 0.44));
  });
}

function extinguisher(ctx, cx, cy, s) {
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(cx + 2, cy + s * 0.3, s * 0.18, s * 0.08, 0, 0, 7); ctx.fill();
  const g = ctx.createLinearGradient(cx - s * 0.16, 0, cx + s * 0.16, 0); g.addColorStop(0, '#9b1c1c'); g.addColorStop(0.4, '#ff5a5a'); g.addColorStop(1, '#8a1414');
  ctx.fillStyle = g; rr(ctx, cx - s * 0.15, cy - s * 0.24, s * 0.3, s * 0.54, s * 0.12); ctx.fill();
  ctx.strokeStyle = OUT; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.fillRect(cx - s * 0.1, cy, s * 0.2, s * 0.08);
  ctx.fillStyle = '#333'; rr(ctx, cx - s * 0.06, cy - s * 0.34, s * 0.12, s * 0.12, 2); ctx.fill();
  ctx.strokeStyle = '#333'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(cx, cy - s * 0.3); ctx.quadraticCurveTo(cx + s * 0.25, cy - s * 0.32, cx + s * 0.26, cy - s * 0.1); ctx.stroke();
}

export function drawItem(ctx, item, cx, cy, s) {
  if (!item) return;
  if (item.kind === 'ing') {
    ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.beginPath(); ctx.ellipse(cx + 1, cy + s * 0.22, s * 0.28, s * 0.09, 0, 0, 7); ctx.fill();
    drawIngredient(ctx, item.id, item.state, cx, cy, s);
  } else if (item.kind === 'plate') drawPlate(ctx, item.contents, cx, cy, s);
  else if (item.kind === 'dirty') {
    for (let i = 0; i < Math.min(item.count, 4); i++) plateDisc(ctx, cx, cy - i * s * 0.07, s, true);
    badge(ctx, cx + s * 0.34, cy - s * 0.34, String(item.count), '#6d5d4b');
  } else if (item.kind === 'ext') extinguisher(ctx, cx, cy, s);
}

// 設備の上の横長の進み具合バー（x, y は天板の左上）
function stationBar(ctx, x, y, v, color) {
  const w = TS - 14, bx = x + 7, by = y + TS - 13, h = 9;
  ctx.fillStyle = 'rgba(15,18,28,0.85)'; rr(ctx, bx - 2, by - 2, w + 4, h + 4, 6); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.12)'; rr(ctx, bx, by, w, h, 4); ctx.fill();
  const f = Math.max(0, Math.min(1, v));
  if (f > 0) {
    const gr = ctx.createLinearGradient(0, by, 0, by + h); gr.addColorStop(0, shade(color, 0.25)); gr.addColorStop(1, shade(color, -0.15));
    ctx.fillStyle = gr; rr(ctx, bx, by, Math.max(h, w * f), h, 4); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(bx + 3, by + 1.5, Math.max(0, w * f - 6), 2);
  }
}
// 焦げそうな警告（大きな三角が設備の上で跳ねる）
function overcookAlert(ctx, cx, cy, v, t) {
  const fast = v > 0.7;
  const bob = Math.abs(Math.sin(t * (fast ? 9 : 5))) * 5;
  const s = fast ? 1 + 0.08 * Math.sin(t * 20) : 1;
  ctx.save(); ctx.translate(cx, cy - bob); ctx.scale(s, s);
  const tri = (r) => { ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r * 0.95, r * 0.65); ctx.lineTo(-r * 0.95, r * 0.65); ctx.closePath(); };
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.translate(2, 3); tri(24); ctx.fill(); ctx.translate(-2, -3);
  ctx.fillStyle = '#ffffff'; tri(24); ctx.fill();
  ctx.fillStyle = Math.floor(t * (fast ? 10 : 5)) % 2 ? '#e63946' : '#ff6b3d'; tri(18); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 22px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('!', 0, 3);
  ctx.restore();
}
function progressRing(ctx, cx, cy, r, v, color) {
  ctx.fillStyle = 'rgba(20,20,30,0.75)'; circle(ctx, cx, cy, r + 3); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.15)'; ctx.lineWidth = 4; circle(ctx, cx, cy, r); ctx.stroke();
  ctx.strokeStyle = color; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, Math.min(1, v))); ctx.stroke(); ctx.lineCap = 'butt';
}
function badge(ctx, x, y, text, color) {
  ctx.fillStyle = color; circle(ctx, x, y, 10); ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y + 0.5);
}

// ------------------------------------------------------------------ 背景（マップの外と奈落）
function drawBackground(ctx, g, L, t) {
  const th = THEMES[g.stage.theme ?? 'kitchen'];
  const W = L.W, Hh = L.H;
  switch (th.bg) {
    case 'sea': case 'icesea': {
      const ice = th.bg === 'icesea';
      const gr = ctx.createLinearGradient(0, 0, 0, Hh);
      gr.addColorStop(0, ice ? '#2a6f8f' : '#1f7fb8'); gr.addColorStop(1, ice ? '#16465e' : '#155a8a');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, W, Hh);
      ctx.strokeStyle = ice ? 'rgba(220,245,255,0.22)' : 'rgba(255,255,255,0.22)'; ctx.lineWidth = 2;
      for (let y = 10; y < Hh; y += 26) {
        ctx.beginPath();
        for (let x = 0; x <= W; x += 16) ctx.lineTo(x, y + Math.sin(t * 1.6 + x * 0.04 + y * 0.3) * 4);
        ctx.stroke();
      }
      ctx.fillStyle = ice ? 'rgba(235,250,255,0.85)' : 'rgba(255,255,255,0.12)';
      for (let i = 0; i < (ice ? 14 : 30); i++) {
        const x = (hash(i, 1) * W + t * (ice ? 6 : 14) * (0.5 + hash(i, 2))) % W, y = hash(i, 3) * Hh;
        if (ice) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + 14, y + 3); ctx.lineTo(x + 9, y + 11); ctx.lineTo(x - 3, y + 8); ctx.closePath(); ctx.fill(); }
        else { ctx.fillRect(x, y + Math.sin(t + i) * 3, 10, 2); }
      }
      break;
    }
    case 'road': {
      ctx.fillStyle = '#3d4046'; ctx.fillRect(0, 0, W, Hh);
      for (let i = 0; i < 200; i++) { ctx.fillStyle = `rgba(255,255,255,${hash(i, 7) * 0.06})`; ctx.fillRect(hash(i, 1) * W, hash(i, 2) * Hh, 2, 2); }
      const off = (t * 260) % 80;
      ctx.fillStyle = '#f2d24b';
      for (const x of [L.MX + TS * 3.5, L.MX + TS * 11.5, W / 2]) for (let y = -80; y < Hh; y += 80) ctx.fillRect(x - 3, y + off, 6, 40);
      ctx.fillStyle = '#e9e9e9'; ctx.fillRect(10, 0, 5, Hh); ctx.fillRect(W - 15, 0, 5, Hh);
      break;
    }
    case 'space': {
      const gr = ctx.createRadialGradient(W * 0.75, Hh * 0.25, 10, W * 0.6, Hh * 0.4, W * 0.8);
      gr.addColorStop(0, '#3a2a6b'); gr.addColorStop(0.5, '#141634'); gr.addColorStop(1, '#07081a');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, W, Hh);
      for (let i = 0; i < 160; i++) { const a = 0.3 + 0.6 * Math.abs(Math.sin(t * (0.5 + hash(i, 5)) + i)); ctx.fillStyle = `rgba(255,255,255,${a})`; const sz = hash(i, 9) < 0.1 ? 2.5 : 1.3; ctx.fillRect((hash(i, 1) * W + t * 4 * hash(i, 4)) % W, hash(i, 2) * Hh, sz, sz); }
      ball(ctx, W * 0.9, Hh * 0.82, 70, '#c0688a', 0.3);
      break;
    }
    case 'glacier': drawGlacierWater(ctx, W, Hh, t); break;
    case 'sky': {
      const gr = ctx.createLinearGradient(0, 0, 0, Hh); gr.addColorStop(0, '#5fb4ef'); gr.addColorStop(0.7, '#a9dcfb'); gr.addColorStop(1, '#e3f4ff');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, W, Hh);
      const sun = ctx.createRadialGradient(W * 0.85, Hh * 0.18, 10, W * 0.85, Hh * 0.18, 220); sun.addColorStop(0, 'rgba(255,250,220,0.9)'); sun.addColorStop(1, 'rgba(255,250,220,0)');
      ctx.fillStyle = sun; ctx.fillRect(0, 0, W, Hh);
      for (let i = 0; i < 9; i++) { const s = 60 + hash(i, 2) * 80; cloud(ctx, ((hash(i, 1) * (W + 300) + t * (8 + hash(i, 3) * 10)) % (W + 300)) - 150, hash(i, 4) * Hh, s, 0.75 + hash(i, 5) * 0.2); }
      for (let i = 0; i < 3; i++) {
        const x = (hash(i, 9) * W + t * 5) % W, y = Hh * (0.25 + i * 0.25);
        ball(ctx, x, y, 12, ['#e63946', '#ffd166', '#2a9d8f'][i], 0.4);
        ctx.strokeStyle = 'rgba(80,60,40,0.6)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x - 5, y + 10); ctx.lineTo(x - 3, y + 18); ctx.moveTo(x + 5, y + 10); ctx.lineTo(x + 3, y + 18); ctx.stroke();
        ctx.fillStyle = '#7a4e28'; ctx.fillRect(x - 4, y + 17, 8, 5);
      }
      break;
    }
    case 'balloon': {
      const gr = ctx.createLinearGradient(0, 0, 0, Hh); gr.addColorStop(0, '#3f9de2'); gr.addColorStop(0.55, '#88caf5'); gr.addColorStop(1, '#d4f0ff');
      ctx.fillStyle = gr; ctx.fillRect(0, 0, W, Hh);
      const sun = ctx.createRadialGradient(W * 0.1, Hh * 0.08, 10, W * 0.1, Hh * 0.08, 300); sun.addColorStop(0, 'rgba(255,248,215,0.95)'); sun.addColorStop(1, 'rgba(255,248,215,0)');
      ctx.fillStyle = sun; ctx.fillRect(0, 0, W, Hh);
      // 遠くの雲 → 遠くの気球 → 近くの雲（下ほど大きく濃い）
      for (let i = 0; i < 12; i++) { const s = 40 + hash(i, 2) * 50; cloud(ctx, ((hash(i, 1) * (W + 200) + t * (3 + hash(i, 3) * 4)) % (W + 200)) - 100, Hh * (0.15 + hash(i, 4) * 0.6), s, 0.35 + hash(i, 5) * 0.2); }
      const sets = [['#e63946', '#fff4e0'], ['#2a9d8f', '#ffd166'], ['#f4a261', '#5e60ce'], ['#ffffff', '#3a86d9'], ['#ef476f', '#ffd166', '#06d6a0']];
      for (let i = 0; i < 6; i++) {
        const s = 16 + hash(i, 7) * 22;
        const x = ((hash(i, 8) * (W + 120) + t * (4 + hash(i, 9) * 5)) % (W + 120)) - 60;
        const y = Hh * (0.25 + hash(i, 10) * 0.7) + Math.sin(t * 0.6 + i * 2) * 6;
        hotAirBalloon(ctx, x, y, s, sets[i % sets.length], 0.55 + s / 90);
      }
      for (let i = 0; i < 6; i++) { const s = 90 + hash(i, 12) * 80; cloud(ctx, ((hash(i, 11) * (W + 400) + t * (7 + hash(i, 13) * 6)) % (W + 400)) - 200, Hh * (0.72 + hash(i, 14) * 0.3), s, 0.8 + hash(i, 15) * 0.15); }
      break;
    }
    case 'lanterns': case 'parquet': case 'pit': default: {
      const night = th.bg === 'lanterns';
      ctx.fillStyle = night ? '#1d1a2a' : th.bg === 'pit' ? '#1e2024' : '#4a3426'; ctx.fillRect(0, 0, W, Hh);
      if (th.bg === 'parquet' || night) {
        ctx.strokeStyle = night ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.25)'; ctx.lineWidth = 2;
        for (let y = 0; y < Hh; y += 20) for (let x = (y / 20 % 2) * 30; x < W; x += 60) ctx.strokeRect(x, y, 60, 20);
      }
      if (night) {
        for (let i = 0; i < 8; i++) {
          const x = (i + 0.5) * W / 8, y = HUD_H + 18 + Math.sin(t + i) * 2;
          ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.beginPath(); ctx.moveTo(x - W / 16, HUD_H + 6); ctx.quadraticCurveTo(x, HUD_H + 14, x + W / 16, HUD_H + 6); ctx.stroke();
          const gl = ctx.createRadialGradient(x, y, 2, x, y, 40); gl.addColorStop(0, 'rgba(255,170,80,0.45)'); gl.addColorStop(1, 'rgba(255,170,80,0)');
          ctx.fillStyle = gl; circle(ctx, x, y, 40); ctx.fill();
          ball(ctx, x, y, 9, i % 2 ? '#e63946' : '#f4a261', 0.4);
        }
      }
      if (th.bg === 'pit') {
        ctx.strokeStyle = 'rgba(255,183,3,0.5)'; ctx.lineWidth = 8;
        for (let x = -Hh; x < W; x += 34) { ctx.beginPath(); ctx.moveTo(x, Hh); ctx.lineTo(x + 16, Hh - 16); ctx.stroke(); }
      }
    }
  }
}

// ------------------------------------------------------------------ 床キャッシュ（静的な地面）
const groundCache = new WeakMap();
function buildGround(g, L) {
  const w = g.world, th = THEMES[g.stage.theme ?? 'kitchen'];
  const cv = mk(L.W, L.H), ctx = cv.getContext('2d');
  const isVoid = (x, y) => { const t = w.grid[y]?.[x]; return !t || (t.type === T.VOID && !t.bridge); };
  const isSolid = (x, y) => { const t = w.grid[y]?.[x]; return t && !t.bridge && w.isSolid(t); };
  if (th.wicker) drawWickerRim(ctx, g, L);
  for (let y = 0; y < w.h; y++) for (let x = 0; x < w.w; x++) {
    const t = w.grid[y][x];
    if (t.type === T.VOID || t.bridge) continue;
    const sx = L.MX + x * TS, sy = L.TOP + y * TS;
    if (t.road) drawRoadTex(ctx, sx, sy, x, y, w);
    else if (t.plank) drawPlankTex(ctx, sx, sy, x, y);
    else drawFloorTex(ctx, th, sx, sy, x, y, t.type === T.ICE);
  }
  if (th.frame) drawSkyFrame(ctx, g, L, false);
  // 浮いている床の縁（下が奈落なら厚みを描く）と影
  for (let y = 0; y < w.h; y++) for (let x = 0; x < w.w; x++) {
    const t = w.grid[y][x];
    if (t.type === T.VOID || t.bridge) continue;
    const sx = L.MX + x * TS, sy = L.TOP + y * TS;
    if (isVoid(x, y + 1) && th.wicker) {
      wickerBand(ctx, sx, sy + TS, TS, WICKER_H);
    } else if (isVoid(x, y + 1)) {
      ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(sx + 4, sy + TS + SLAB, TS, 10);
      const gr = ctx.createLinearGradient(0, sy + TS, 0, sy + TS + SLAB); gr.addColorStop(0, th.slab); gr.addColorStop(1, shade(th.slab, -0.45));
      ctx.fillStyle = gr; ctx.fillRect(sx, sy + TS, TS, SLAB);
      ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(sx, sy + TS, TS, 2);
    }
    for (const [dx, ex] of [[-1, 0], [1, TS - 6]]) {
      if (!isVoid(x + dx, y)) continue;
      const gr = ctx.createLinearGradient(sx + ex, 0, sx + ex + 6, 0);
      gr.addColorStop(dx < 0 ? 1 : 0, 'rgba(0,0,0,0)'); gr.addColorStop(dx < 0 ? 0 : 1, 'rgba(20,40,70,0.35)');
      ctx.fillStyle = gr; ctx.fillRect(sx + ex, sy, 6, TS);
      if (th.floor === 'snow') { ctx.fillStyle = '#ffffff'; for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.ellipse(sx + (dx < 0 ? 2 : TS - 2), sy + 10 + k * 21, 5, 10, 0, 0, 7); ctx.fill(); } }
    }
    // ブロックの影（下と右に落ちる）
    if (isSolid(x, y - 1)) { const gr = ctx.createLinearGradient(0, sy, 0, sy + TS * 0.35); gr.addColorStop(0, 'rgba(40,20,5,0.38)'); gr.addColorStop(1, 'rgba(40,20,5,0)'); ctx.fillStyle = gr; ctx.fillRect(sx, sy, TS, TS * 0.35); }
    if (isSolid(x - 1, y)) { const gr = ctx.createLinearGradient(sx, 0, sx + TS * 0.22, 0); gr.addColorStop(0, 'rgba(40,20,5,0.25)'); gr.addColorStop(1, 'rgba(40,20,5,0)'); ctx.fillStyle = gr; ctx.fillRect(sx, sy, TS * 0.22, TS); }
  }
  // 地図の外枠の影（床ブロック全体が浮いて見えるように）
  return cv;
}

// ------------------------------------------------------------------ パーティクル
const fx = new WeakMap();
function fxState(g) { if (!fx.has(g)) fx.set(g, { parts: [], last: g.time, pops: [] }); return fx.get(g); }
export function onEvent(g, ev) {
  const F = fxState(g);
  const P = (o) => F.parts.push({ life: 0, ...o });
  const at = ev.x != null ? [ev.x, ev.y] : null;
  switch (ev.type) {
    case 'serve':
      if (at) { for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2; P({ kind: 'star', x: at[0], y: at[1], vx: Math.cos(a) * 3, vy: Math.sin(a) * 3, max: 0.7, size: 6 }); } F.pops.push({ text: `+${ev.gain}`, x: at[0], y: at[1], life: 0, color: '#ffd166' }); }
      break;
    case 'wrong': if (at) F.pops.push({ text: '×', x: at[0], y: at[1], life: 0, color: '#ff6b6b' }); break;
    case 'fall': case 'splash':
      if (at) for (let i = 0; i < 14; i++) { const a = Math.random() * Math.PI * 2; P({ kind: 'drop', x: at[0], y: at[1], vx: Math.cos(a) * 2.5, vy: Math.sin(a) * 1.5, vz: 4 + Math.random() * 3, z: 0, max: 0.8, size: 4 }); }
      break;
    case 'cut': if (at) for (let i = 0; i < 6; i++) P({ kind: 'chip', x: at[0], y: at[1], vx: (Math.random() - 0.5) * 3, vy: (Math.random() - 0.5) * 2, vz: 3, z: 0.3, max: 0.5, size: 4, color: '#9ccc65' }); break;
    case 'extinguish': case 'burnt': if (at) for (let i = 0; i < 10; i++) P({ kind: 'smoke', x: at[0] + (Math.random() - 0.5) * 0.4, y: at[1], vx: (Math.random() - 0.5) * 0.4, vy: -0.6, max: 1.4, size: 10 }); break;
    case 'hit': if (at) { F.pops.push({ text: 'ドン!', x: at[0], y: at[1], life: 0, color: '#ff6b6b' }); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; P({ kind: 'star', x: at[0], y: at[1], vx: Math.cos(a) * 2.5, vy: Math.sin(a) * 2.5, max: 0.5, size: 5 }); } } break;
    case 'cooked': if (at) F.pops.push({ text: '✓', x: at[0], y: at[1], life: 0, color: '#7bd389' }); break;
  }
}
function updateFx(g, dt, L) {
  const F = fxState(g), w = g.world;
  // 継続的な演出
  for (const t of w.allTiles()) {
    const c = t.cook;
    if (c && c.contents.length && !t.fire && Math.random() < dt * (c.burnt ? 10 : c.done ? 7 : 4)) {
      const [x, y] = w.tilePos(t);
      F.parts.push({ kind: c.burnt ? 'smoke' : 'steam', x: x + 0.5 + (Math.random() - 0.5) * 0.4, y: y + 0.5, vx: (Math.random() - 0.5) * 0.3, vy: -0.7, life: 0, max: 1.2, size: c.burnt ? 10 : 7 });
    }
    if (t.fire && Math.random() < dt * 14) {
      const [x, y] = w.tilePos(t);
      F.parts.push({ kind: 'spark', x: x + 0.5 + (Math.random() - 0.5) * 0.6, y: y + 0.5, vx: (Math.random() - 0.5) * 0.8, vy: -1.6, life: 0, max: 0.7, size: 3 });
    }
  }
  for (const p of g.players) {
    if (p.chopping && Math.random() < dt * 12 && p.target?.tile) {
      const [x, y] = w.tilePos(p.target.tile);
      F.parts.push({ kind: 'chip', x: x + 0.5, y: y + 0.5, vx: (Math.random() - 0.5) * 2.5, vy: (Math.random() - 0.5) * 2, vz: 2.5, z: 0.3, life: 0, max: 0.4, size: 3, color: '#e9f5db' });
    }
    if (p.dashT > 0 && Math.random() < 0.7) F.parts.push({ kind: 'dust', x: p.x, y: p.y + 0.25, vx: 0, vy: 0, life: 0, max: 0.4, size: 6 });
  }
  for (const pa of F.parts) {
    pa.life += dt; pa.x += pa.vx * dt; pa.y += pa.vy * dt;
    if (pa.vz != null) { pa.z += pa.vz * dt; pa.vz -= 14 * dt; if (pa.z < 0) pa.z = 0; }
  }
  F.parts = F.parts.filter((p) => p.life < p.max);
  for (const pp of F.pops) pp.life += dt;
  F.pops = F.pops.filter((p) => p.life < 1.1);
}
function drawFx(ctx, g, L) {
  const F = fxState(g);
  const X = (x) => L.MX + x * TS, Y = (y) => L.TOP + y * TS;
  for (const p of F.parts) {
    const k = p.life / p.max, a = 1 - k;
    const x = X(p.x), y = Y(p.y) - H - (p.z ?? 0) * TS * 0.3;
    switch (p.kind) {
      case 'steam': ctx.fillStyle = `rgba(255,255,255,${0.45 * a})`; circle(ctx, x, y - k * 20, p.size * (0.6 + k)); ctx.fill(); break;
      case 'smoke': ctx.fillStyle = `rgba(60,60,60,${0.5 * a})`; circle(ctx, x, y - k * 26, p.size * (0.6 + k)); ctx.fill(); break;
      case 'spark': ctx.fillStyle = `rgba(255,${180 + 60 * a | 0},60,${a})`; ctx.fillRect(x, y - k * 30, p.size, p.size); break;
      case 'chip': ctx.fillStyle = p.color; ctx.globalAlpha = a; ctx.fillRect(x, y, p.size, p.size); ctx.globalAlpha = 1; break;
      case 'drop': ctx.fillStyle = `rgba(200,235,255,${a})`; circle(ctx, x, Y(p.y) - (p.z ?? 0) * 10, p.size); ctx.fill(); break;
      case 'dust': ctx.fillStyle = `rgba(230,220,200,${0.5 * a})`; circle(ctx, x, Y(p.y), p.size * (0.5 + k)); ctx.fill(); break;
      case 'star': {
        ctx.save(); ctx.translate(x, y); ctx.rotate(k * 4); ctx.fillStyle = `rgba(255,214,102,${a})`;
        ctx.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? p.size * 0.45 : p.size; const an = i / 10 * Math.PI * 2; ctx.lineTo(Math.cos(an) * r, Math.sin(an) * r); } ctx.closePath(); ctx.fill(); ctx.restore();
        break;
      }
    }
  }
  for (const pp of F.pops) {
    const k = pp.life / 1.1;
    ctx.globalAlpha = 1 - k * k;
    ctx.font = 'bold 28px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    const x = X(pp.x), y = Y(pp.y) - H - 20 - k * 40;
    ctx.strokeText(pp.text, x, y); ctx.fillStyle = pp.color; ctx.fillText(pp.text, x, y);
    ctx.globalAlpha = 1;
  }
}

// ------------------------------------------------------------------ ブロックの上に乗る動的なもの
function drawFlame(ctx, cx, cy, r, t, hot) {
  for (let k = 0; k < 12; k++) {
    const a = k / 12 * Math.PI * 2, fl = 0.75 + 0.25 * Math.sin(t * 20 + k * 1.7);
    const x = cx + Math.cos(a) * r, y = cy + Math.sin(a) * r * 0.9;
    ctx.fillStyle = hot ? `rgba(255,${120 + 60 * fl | 0},40,0.9)` : `rgba(90,${150 + 50 * fl | 0},255,0.85)`;
    ctx.beginPath(); ctx.ellipse(x, y, 3, 5 * fl, a + Math.PI / 2, 0, 7); ctx.fill();
  }
}
function drawFire(ctx, cx, cy, t, hp) {
  const s = TS * (0.55 + 0.3 * hp);
  const gl = ctx.createRadialGradient(cx, cy, 4, cx, cy, s);
  gl.addColorStop(0, 'rgba(255,160,40,0.55)'); gl.addColorStop(1, 'rgba(255,100,0,0)');
  ctx.fillStyle = gl; circle(ctx, cx, cy, s); ctx.fill();
  for (let k = 0; k < 3; k++) {
    for (let j = -1; j <= 1; j++) {
      const ph = t * 10 + k * 2 + j * 1.3;
      ctx.fillStyle = ['rgba(220,40,40,0.9)', 'rgba(255,140,40,0.95)', 'rgba(255,230,90,0.95)'][k];
      const w = s * (0.32 - k * 0.07), h = s * (0.95 - k * 0.22) * (0.85 + 0.15 * Math.sin(ph)) * (j ? 0.7 : 1);
      const bx = cx + j * s * 0.22;
      ctx.beginPath(); ctx.moveTo(bx - w / 2, cy + s * 0.25);
      ctx.quadraticCurveTo(bx - w * 0.7, cy - h * 0.3, bx + Math.sin(ph) * 4, cy + s * 0.25 - h);
      ctx.quadraticCurveTo(bx + w * 0.7, cy - h * 0.3, bx + w / 2, cy + s * 0.25); ctx.closePath(); ctx.fill();
    }
  }
}

function drawBlockTop(ctx, g, tile, x, y, t) {
  // x, y: 上面の左上（スクリーン座標）
  const cx = x + TS / 2, cy = y + TS / 2;
  switch (tile.type) {
    case T.POT: case T.GRILL: {
      const c = tile.cook;
      const active = c.contents.length && !c.burnt;
      if (active || tile.fire) drawFlame(ctx, cx, cy, TS * 0.3, t, tile.fire || (c.done && c.burnT > COOK.burn * g.cookMul * 0.4));
      if (tile.type === T.POT) {
        ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(cx + 2, cy + 6, TS * 0.33, TS * 0.26, 0, 0, 7); ctx.fill();
        const gr = ctx.createLinearGradient(cx - TS * 0.32, 0, cx + TS * 0.32, 0); gr.addColorStop(0, '#7d8792'); gr.addColorStop(0.35, '#eef2f5'); gr.addColorStop(1, '#5f6872');
        ctx.fillStyle = gr; rr(ctx, cx - TS * 0.3, cy - TS * 0.14, TS * 0.6, TS * 0.36, 8); ctx.fill();
        ctx.fillStyle = '#4f5660'; rr(ctx, cx - TS * 0.44, cy - 2, TS * 0.12, 7, 3); ctx.fill(); rr(ctx, cx + TS * 0.32, cy - 2, TS * 0.12, 7, 3); ctx.fill();
        ctx.fillStyle = '#c7ced6'; ctx.beginPath(); ctx.ellipse(cx, cy - TS * 0.14, TS * 0.3, TS * 0.13, 0, 0, 7); ctx.fill();
        if (c.contents.length) {
          const col = c.burnt ? '#2a2420' : c.done ? (c.contents[0].id === 'rice' ? '#f6f3e8' : '#e39b3d') : c.contents[0].id === 'rice' ? '#cfe3ef' : '#d9c79c';
          const gg = ctx.createRadialGradient(cx, cy - TS * 0.15, 2, cx, cy - TS * 0.14, TS * 0.26); gg.addColorStop(0, shade(col.startsWith('#') ? col : '#cccccc', 0.25)); gg.addColorStop(1, col);
          ctx.fillStyle = gg; ctx.beginPath(); ctx.ellipse(cx, cy - TS * 0.14, TS * 0.26, TS * 0.1, 0, 0, 7); ctx.fill();
          if (!c.done) c.contents.forEach((it, i) => drawIngredient(ctx, it.id, it.state, cx + (i - (c.contents.length - 1) / 2) * TS * 0.15, cy - TS * 0.16 + Math.sin(t * 5 + i) * 1.5, TS * 0.22));
          // 鍋の中の個数
          if (c.contents.length > 1 || tile.type === T.POT) for (let i = 0; i < 3; i++) { ctx.fillStyle = i < c.contents.length ? '#ffd166' : 'rgba(255,255,255,0.25)'; circle(ctx, cx - 10 + i * 10, cy + TS * 0.3, 3.5); ctx.fill(); }
        }
      } else {
        ctx.fillStyle = 'rgba(0,0,0,0.35)'; ctx.beginPath(); ctx.ellipse(cx + 2, cy + 5, TS * 0.3, TS * 0.27, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#2a2b2e'; ctx.beginPath(); ctx.ellipse(cx, cy, TS * 0.3, TS * 0.27, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#3d3f44'; ctx.beginPath(); ctx.ellipse(cx, cy, TS * 0.23, TS * 0.2, 0, 0, 7); ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.beginPath(); ctx.ellipse(cx - TS * 0.08, cy - TS * 0.08, TS * 0.1, TS * 0.04, -0.6, 0, 7); ctx.fill();
        ctx.fillStyle = '#5b3a22'; rr(ctx, cx + TS * 0.26, cy - 4, TS * 0.26, 8, 3); ctx.fill();
        if (c.contents.length) drawIngredient(ctx, c.contents[0].id, c.contents[0].state, cx, cy + (c.done ? 0 : Math.sin(t * 12) * 1), TS * 0.48);
      }
      if (c.contents.length && !c.done) stationBar(ctx, x, y, c.prog, '#4cc46a');
      if (c.contents.length && !c.burnt) BUBBLES.push({ x: cx, y: y - 10, items: c.contents });
      if (c.done && !c.burnt) {
        const v = c.burnT / (COOK.burn * g.cookMul);
        if (v > 0.3) {
          stationBar(ctx, x, y, v, '#e63946');
          overcookAlert(ctx, cx, cy + 2, v, t);
        } else { ctx.fillStyle = '#7bd389'; circle(ctx, x + TS - 10, y + 10, 8); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('✓', x + TS - 10, y + 10.5); }
      }
      break;
    }
    case T.SINK:
      if (tile.dirty > 0) { plateDisc(ctx, cx - 8, cy + 2, TS * 0.5, true); badge(ctx, x + 12, y + 12, String(tile.dirty), '#6d5d4b'); }
      if (tile.clean > 0) { for (let k = 0; k < Math.min(3, tile.clean); k++) plateDisc(ctx, cx + 12, cy - 6 - k * 3, TS * 0.44); badge(ctx, x + TS - 12, y + 12, String(tile.clean), '#2a9d8f'); }
      if (tile.wash > 0) { stationBar(ctx, x, y, tile.wash, '#4cc9f0'); ctx.fillStyle = 'rgba(255,255,255,0.7)'; for (let k = 0; k < 4; k++) { circle(ctx, cx - 8 + Math.sin(t * 9 + k * 2) * 10, cy + Math.cos(t * 7 + k) * 6, 3 + k % 2); ctx.fill(); } }
      break;
    case T.PLATES:
      if (tile.plates > 0) for (let k = 0; k < Math.min(4, tile.plates); k++) plateDisc(ctx, cx, cy + 4 - k * 4, TS * 0.78);
      if (isFinite(tile.plates)) badge(ctx, x + TS - 11, y + 11, String(tile.plates), tile.plates ? '#2a9d8f' : '#e63946');
      break;
    case T.DIRTY:
      if (tile.dirty > 0) { for (let k = 0; k < Math.min(3, tile.dirty); k++) plateDisc(ctx, cx, cy + 2 - k * 4, TS * 0.7, true); badge(ctx, x + TS - 11, y + 11, String(tile.dirty), '#6d5d4b'); }
      break;
    case T.SERVE: {
      const off = (t * 40) % (TS / 6);
      ctx.save(); ctx.beginPath(); ctx.rect(x + 7, y + 7, TS - 14, TS - 14); ctx.clip();
      ctx.strokeStyle = '#555c6e'; ctx.lineWidth = 3;
      for (let k = -1; k < 7; k++) { const yy = y + k * TS / 6 - off + TS / 6; ctx.beginPath(); ctx.moveTo(x + 8, yy); ctx.lineTo(x + TS - 8, yy); ctx.stroke(); }
      ctx.restore();
      const pulse = 0.6 + 0.4 * Math.sin(t * 4);
      ctx.fillStyle = `rgba(255,209,102,${pulse})`;
      ctx.beginPath(); ctx.moveTo(cx, y + 12); ctx.lineTo(cx + 12, y + 28); ctx.lineTo(cx + 5, y + 28); ctx.lineTo(cx + 5, y + 44); ctx.lineTo(cx - 5, y + 44); ctx.lineTo(cx - 5, y + 28); ctx.lineTo(cx - 12, y + 28); ctx.closePath(); ctx.fill();
      // ベル
      ball(ctx, x + TS - 12, y + TS - 14, 8, '#e0b14a', 0.5);
      ctx.fillStyle = '#5a4520'; ctx.fillRect(x + TS - 22, y + TS - 8, 20, 3);
      break;
    }
    case T.CONVEYOR: {
      const [dx, dy] = tile.dir;
      ctx.save(); ctx.beginPath(); ctx.rect(x + 3, y + 3, TS - 6, TS - 6); ctx.clip();
      ctx.translate(cx, cy); ctx.rotate(Math.atan2(dy, dx));
      ctx.fillStyle = '#2d3036'; ctx.fillRect(-TS / 2, -TS / 2 + 6, TS, TS - 12);
      const off = (t * g.s.gimmickSpeedMul * TS / (g.stage.conveyorInterval ?? 0.6)) % (TS / 4);
      ctx.fillStyle = '#41454d';
      for (let k = -3; k <= 3; k++) ctx.fillRect(k * TS / 4 + off - 2, -TS / 2 + 6, 4, TS - 12);
      ctx.fillStyle = 'rgba(255,183,3,0.85)';
      for (let k = -1; k <= 1; k++) { const xx = k * TS / 2 + off * 2 % (TS / 2); ctx.beginPath(); ctx.moveTo(xx - 6, -9); ctx.lineTo(xx + 4, 0); ctx.lineTo(xx - 6, 9); ctx.lineTo(xx - 10, 9); ctx.lineTo(xx, 0); ctx.lineTo(xx - 10, -9); ctx.closePath(); ctx.fill(); }
      ctx.restore();
      ctx.fillStyle = '#9aa1aa'; ctx.fillRect(x, y, TS, 4); ctx.fillRect(x, y + TS - 4, TS, 4);
      break;
    }
    case T.LEVER: {
      // レバー: 左右に倒れる。引いた直後は揺れる
      const w = g.world;
      const since = w.time - w.leverAt;
      const target = tile.flip ? 0.55 : -0.55;
      const ang = since < 0.35 ? -target + (2 * target) * Math.min(1, since / 0.18) + Math.sin(since * 40) * 0.12 * (1 - since / 0.35) : target;
      ctx.save(); ctx.translate(cx, cy + 2); ctx.rotate(ang);
      ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(-2, -30, 8, 30);
      const sg = ctx.createLinearGradient(-3, 0, 3, 0); sg.addColorStop(0, '#6c737c'); sg.addColorStop(0.5, '#eef1f4'); sg.addColorStop(1, '#6c737c');
      ctx.fillStyle = sg; ctx.fillRect(-3, -32, 6, 32);
      ball(ctx, 0, -34, 8, '#e63946', 0.45);
      ctx.restore();
      // 呼び出しの目印（ゆっくり点滅する黄色い輪）
      if (!g.players.some((p) => p.target?.tile === tile)) {
        ctx.strokeStyle = `rgba(255,209,102,${0.35 + 0.3 * Math.sin(t * 3)})`; ctx.lineWidth = 3;
        rr(ctx, x + 4, y + 4, TS - 8, TS - 8, 8); ctx.stroke();
      }
      break;
    }
    case T.COUNTER:
      if (tile.rotator) {
        const warn = tile.rotWarn && Math.floor(t * 6) % 2;
        ctx.strokeStyle = warn ? '#e63946' : 'rgba(255,255,255,0.55)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(cx, cy, TS * 0.36, 0.3, 2.6); ctx.stroke();
        ctx.beginPath(); ctx.arc(cx, cy, TS * 0.36, 3.4, 5.7); ctx.stroke();
      }
      break;
  }
  if (tile.item) {
    const it = tile.item;
    drawItem(ctx, it, cx, cy, TS * 0.82);
    if (it.kind === 'plate' && it.contents.length) BUBBLES.push({ x: cx, y: y - 8, items: it.contents });
    if (it.kind === 'ing' && it.prog > 0 && it.state === 'raw') stationBar(ctx, x, y, it.prog, '#4cc46a');
  }
  if (tile.fire) drawFire(ctx, cx, cy, t, tile.fireHp ?? 1);
}

// ------------------------------------------------------------------ キャラ
function drawChef(ctx, g, p, i, view, t, X, Y) {
  const key = i === 0 ? 'p1' : 'p2';
  const tunic = i === 0 ? '#3b82f6' : '#d63384';
  const x = X(p.x), y = Y(p.y);
  const speed = Math.hypot(p.vx, p.vy);
  const walking = speed > 0.3;
  const ph = t * 14 + i;
  const bob = walking ? Math.abs(Math.sin(ph)) * 3 : Math.sin(t * 3 + i) * 0.8;
  const lean = Math.max(-0.12, Math.min(0.12, p.vx * 0.02));
  const len = Math.hypot(...p.face) || 1, fx = p.face[0] / len, fy = p.face[1] / len;

  // 全体を足元を中心に拡大（マスに対してキャラを大きく見せる）
  ctx.save(); ctx.translate(x, y + TS * 0.12); ctx.scale(1.3, 1.3); ctx.translate(-x, -(y + TS * 0.12));
  // 影
  ctx.fillStyle = 'rgba(0,0,0,0.28)'; ctx.beginPath(); ctx.ellipse(x, y + TS * 0.12, TS * 0.28, TS * 0.1, 0, 0, 7); ctx.fill();
  {
    const active = view.mode === 2 || i === view.active;
    ctx.strokeStyle = active ? tunic : 'rgba(255,255,255,0.35)'; ctx.lineWidth = active ? 4 : 2;
    ctx.beginPath(); ctx.ellipse(x, y + TS * 0.12, TS * 0.34, TS * 0.13, 0, 0, 7); ctx.stroke();
    if (active) { ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.ellipse(x, y + TS * 0.12, TS * 0.34, TS * 0.13, 0, 3.6, 5.8); ctx.stroke(); }
  }
  ctx.save(); ctx.translate(x, y + TS * 0.1); ctx.rotate(lean);
  // 足
  for (const s of [-1, 1]) {
    const step = walking ? Math.sin(ph + (s > 0 ? Math.PI : 0)) * 5 : 0;
    ctx.fillStyle = '#2b2d42'; ctx.beginPath(); ctx.ellipse(s * 7, -2 + step * 0.3, 6, 4, 0, 0, 7); ctx.fill();
  }
  ctx.translate(0, -bob);
  // 体
  const bg = ctx.createLinearGradient(-14, 0, 14, 0); bg.addColorStop(0, shade(tunic, -0.25)); bg.addColorStop(0.5, tunic); bg.addColorStop(1, shade(tunic, -0.35));
  ctx.fillStyle = bg; rr(ctx, -15, -30, 30, 28, 11); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1.5; ctx.stroke();
  // エプロン
  ctx.fillStyle = '#fbfbf7'; rr(ctx, -10, -24, 20, 22, 6); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.15)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-6, -12); ctx.lineTo(6, -12); ctx.stroke();
  // 手（持ち物があれば前に、なければ横で振る）
  const holding = !!p.holding;
  const swing = walking ? Math.sin(ph) * 4 : 0;
  // 上向き・下向きのときは、持ち物を体の正面中央で両手で抱える（上向きでも見えるように）
  const vertical = Math.abs(fx) < 0.3;
  const hands = holding ? (vertical ? [[-10, -14], [10, -14]] : [[-9 + fx * 8, -16 + fy * 6], [9 + fx * 8, -16 + fy * 6]]) : [[-17, -14 + swing], [17, -14 - swing]];
  if (p.chopping) { hands[1] = [12 + fx * 10, -22 + Math.sin(t * 30) * 6]; }
  ctx.restore();

  const headY = y + TS * 0.1 - bob - 30;
  const drawHands = () => {
    ctx.save(); ctx.translate(x, y + TS * 0.1 - bob);
    for (const [hx, hy] of hands) { ball(ctx, hx, hy, 5, '#f3c9a0', 0.3); ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1; circle(ctx, hx, hy, 5); ctx.stroke(); }
    ctx.restore();
  };
  const heldX = vertical ? x : x + fx * TS * 0.32, heldY = vertical ? y - TS * 0.06 - bob : y - TS * 0.12 - bob + fy * TS * 0.18;
  if (fy < -0.3 && !vertical) { // 斜め上向き: 持ち物は頭の後ろ
    if (p.holding) drawItem(ctx, p.holding, heldX, heldY - 12, TS * 0.5);
    drawHands();
    img(ctx, key, x, headY - 6, TS * 0.86);
  } else {
    img(ctx, key, x, headY - 6, TS * 0.86);
    if (p.holding) drawItem(ctx, p.holding, heldX, heldY, TS * 0.52);
    drawHands();
  }
  if (p.spraying) {
    for (let k = 0; k < 8; k++) {
      const d = 0.45 + k * 0.2;
      ctx.fillStyle = `rgba(255,255,255,${0.85 - k * 0.08})`;
      circle(ctx, x + fx * TS * d + Math.sin(t * 40 + k) * 4, y - TS * 0.2 + fy * TS * d + Math.cos(t * 37 + k) * 4, 4 + k); ctx.fill();
    }
  }
  if (p.stunT > 0) {
    for (let k = 0; k < 3; k++) {
      const a = t * 6 + k * 2.1;
      ctx.fillStyle = '#ffd166'; ctx.font = 'bold 14px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('★', x + Math.cos(a) * 16, headY - TS * 0.42 + Math.sin(a) * 5);
    }
  }
  // 名札
  ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  const label = i === 1 && view.ai ? 'AI' : i === 0 ? '1P' : '2P';
  ctx.fillStyle = tunic; rr(ctx, x - 13, headY - TS * 0.62, 26, 15, 7); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.fillText(label, x, headY - TS * 0.62 + 8);
  ctx.restore();
}

// ------------------------------------------------------------------ 吹き出し（皿や鍋の中身）
const BUBBLES = [];
function drawBubble(ctx, x, y, items) {
  const n = items.length, sz = 20, wv = n * (sz + 2) + 8, hv = sz + 8;
  const bx = x - wv / 2, by = y - hv - 8;
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; rr(ctx, bx + 2, by + 3, wv, hv, 9); ctx.fill();
  ctx.fillStyle = '#ffffff'; rr(ctx, bx, by, wv, hv, 9); ctx.fill();
  ctx.beginPath(); ctx.moveTo(x - 6, by + hv - 1); ctx.lineTo(x, by + hv + 7); ctx.lineTo(x + 6, by + hv - 1); ctx.closePath(); ctx.fill();
  items.forEach((it, i) => drawIngredient(ctx, it.id, it.state, bx + 4 + sz / 2 + i * (sz + 2) + 1, by + hv / 2, sz));
}

// ------------------------------------------------------------------ 道路・車・信号
function drawRoadTex(ctx, sx, sy, x, y, w) {
  ctx.fillStyle = '#4a4d53'; ctx.fillRect(sx, sy, TS, TS);
  for (let i = 0; i < 16; i++) { ctx.fillStyle = `rgba(255,255,255,${hash(x, y, i) * 0.08})`; ctx.fillRect(sx + hash(i, x, y) * TS, sy + hash(y, i, x) * TS, 2, 2); }
  const Lt = w.grid[y]?.[x - 1], Rt = w.grid[y]?.[x + 1];
  ctx.fillStyle = '#e9e9e9';
  if (!Lt?.road) ctx.fillRect(sx + 3, sy, 4, TS);
  if (!Rt?.road) ctx.fillRect(sx + TS - 7, sy, 4, TS);
  if (Rt?.road) { ctx.fillStyle = '#f2d24b'; ctx.fillRect(sx + TS - 2, sy + 8, 4, TS / 2 - 4); }
}

function drawCar(ctx, c, X, Y, t) {
  const x0 = X(c.x0), y0 = Y(c.y0), x1 = X(c.x1), y1 = Y(c.y1);
  const w = x1 - x0, h = y1 - y0, lift = 16;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; rr(ctx, x0 + 5, y0 + 6, w, h, 12); ctx.fill();
  ctx.translate(x0, y0 - lift);
  if (!c.vertical) { ctx.translate(0, h); ctx.rotate(-Math.PI / 2); }
  const W = c.vertical ? w : h, Hh = c.vertical ? h : w;
  const front = c.vertical ? c.dir > 0 : c.dir < 0;
  ctx.fillStyle = '#15161a';
  for (const [wx, wy] of [[-3, Hh * 0.18], [W - 5, Hh * 0.18], [-3, Hh * 0.7], [W - 5, Hh * 0.7]]) { rr(ctx, wx, wy, 8, Hh * 0.16, 3); ctx.fill(); }
  ctx.fillStyle = shade(c.color, -0.45); rr(ctx, 0, 6, W, Hh + lift - 6, 12); ctx.fill();
  const g = ctx.createLinearGradient(0, 0, W, 0); g.addColorStop(0, shade(c.color, -0.15)); g.addColorStop(0.45, shade(c.color, 0.25)); g.addColorStop(1, shade(c.color, -0.2));
  ctx.fillStyle = g; rr(ctx, 0, 0, W, Hh, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1.5; ctx.stroke();
  const fy = front ? Hh * 0.62 : Hh * 0.14;
  ctx.fillStyle = '#20324a'; rr(ctx, 6, fy, W - 12, Hh * 0.22, 5); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(10, fy + 3, W * 0.25, 3);
  ctx.fillStyle = shade(c.color, 0.35); rr(ctx, 8, Hh * 0.34, W - 16, Hh * 0.26, 6); ctx.fill();
  const ly = front ? Hh - 6 : 2;
  ctx.fillStyle = '#fff6c2'; rr(ctx, 4, ly, 10, 5, 2); ctx.fill(); rr(ctx, W - 14, ly, 10, 5, 2); ctx.fill();
  const gl = ctx.createRadialGradient(W / 2, front ? Hh + 20 : -20, 4, W / 2, front ? Hh + 20 : -20, 50);
  gl.addColorStop(0, 'rgba(255,240,170,0.45)'); gl.addColorStop(1, 'rgba(255,240,170,0)');
  ctx.fillStyle = gl; ctx.fillRect(-30, front ? Hh : -70, W + 60, 70);
  ctx.restore();
}

function drawSignal(ctx, x, y, warn, t) {
  const red = warn && Math.floor(t * 5) % 2 === 0;
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(x + 3, y + 4, 10, 4, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#3a3d44'; ctx.fillRect(x - 2, y - 34, 4, 36);
  ctx.fillStyle = '#23262c'; rr(ctx, x - 10, y - 58, 20, 30, 5); ctx.fill();
  ctx.fillStyle = red ? '#ff3b3b' : '#4a1d1d'; circle(ctx, x, y - 50, 6); ctx.fill();
  ctx.fillStyle = !warn ? '#3dff8a' : '#183a26'; circle(ctx, x, y - 36, 6); ctx.fill();
  if (red) { const gl = ctx.createRadialGradient(x, y - 50, 2, x, y - 50, 22); gl.addColorStop(0, 'rgba(255,60,60,0.6)'); gl.addColorStop(1, 'rgba(255,60,60,0)'); ctx.fillStyle = gl; circle(ctx, x, y - 50, 22); ctx.fill(); }
}

// ------------------------------------------------------------------ 空に浮かぶ厨房の枠（土台・手すり・ロープ）
function drawSkyFrame(ctx, g, L, front) {
  const w = g.world;
  const x0 = L.MX - 10, x1 = L.MX + w.w * TS + 10, y0 = L.TOP - H - 14, y1 = L.TOP + w.h * TS + 6;
  const post = (x, y) => {
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(x + 3, y + 4, 8, 4, 0, 0, 7); ctx.fill();
    const g2 = ctx.createLinearGradient(x - 6, 0, x + 6, 0); g2.addColorStop(0, '#6b4424'); g2.addColorStop(0.5, '#b07a45'); g2.addColorStop(1, '#5a3618');
    ctx.fillStyle = g2; rr(ctx, x - 6, y - 26, 12, 28, 4); ctx.fill();
    ctx.fillStyle = '#c99862'; ctx.beginPath(); ctx.ellipse(x, y - 26, 6, 3, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = '#e8d3a8'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x - 6, y - 18); ctx.lineTo(x + 6, y - 16); ctx.moveTo(x - 6, y - 14); ctx.lineTo(x + 6, y - 12); ctx.stroke();
  };
  const rope = (ax, ay, bx, by) => {
    ctx.strokeStyle = '#d8c08e'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.quadraticCurveTo((ax + bx) / 2, (ay + by) / 2 + 8, bx, by); ctx.stroke();
    ctx.strokeStyle = 'rgba(120,90,40,0.6)'; ctx.lineWidth = 1; ctx.setLineDash([3, 3]); ctx.stroke(); ctx.setLineDash([]);
  };
  if (!front) {
    ctx.fillStyle = 'rgba(30,60,100,0.25)'; ctx.beginPath(); ctx.ellipse((x0 + x1) / 2, y1 + 120, (x1 - x0) * 0.45, 26, 0, 0, 7); ctx.fill();
    const gb = ctx.createLinearGradient(0, y1, 0, y1 + 46); gb.addColorStop(0, '#8a5a34'); gb.addColorStop(1, '#3d2410');
    ctx.fillStyle = gb; rr(ctx, x0, y1 - 6, x1 - x0, 52, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 1; for (let k = 1; k < 4; k++) { ctx.beginPath(); ctx.moveTo(x0, y1 + k * 11); ctx.lineTo(x1, y1 + k * 11); ctx.stroke(); }
    ctx.strokeStyle = '#d8c08e'; ctx.lineWidth = 5; ctx.beginPath(); ctx.moveTo(x0, y1 + 20); ctx.lineTo(x1, y1 + 20); ctx.stroke();
    for (let x = x0; x <= x1; x += TS) { post(x, y0); if (x + TS <= x1) rope(x, y0 - 18, x + TS, y0 - 18); }
    for (let y = y0 + TS; y <= y1; y += TS) { post(x0, y); post(x1, y); rope(x0, y - TS - 18, x0, y - 18); rope(x1, y - TS - 18, x1, y - 18); }
  } else {
    for (let x = x0; x <= x1; x += TS) { post(x, y1 + 18); if (x + TS <= x1) rope(x, y1, x + TS, y1); }
  }
}

// ------------------------------------------------------------------ 空中テラス: 籐編み・渡り板・気球
// 籐編みの帯。模様は画面の絶対座標にそろえるので、マスごとに描いてもつながる
function wickerBand(ctx, x, y, w, h, rim = true) {
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  const g = ctx.createLinearGradient(0, y, 0, y + h); g.addColorStop(0, '#c48d4c'); g.addColorStop(1, '#6a4019');
  ctx.fillStyle = g; ctx.fillRect(x, y, w, h);
  const rowH = 7, cw = 12;
  for (let r = 0, yy = y + 7; yy < y + h + rowH; r++, yy += rowH) {
    const off = (r % 2) * cw / 2;
    const k = (yy - y) / h;
    for (let xx = Math.floor((x - off) / cw) * cw + off; xx < x + w + cw; xx += cw) {
      ctx.fillStyle = `rgba(255,218,160,${0.5 - k * 0.32})`;
      ctx.beginPath(); ctx.ellipse(xx + cw / 2, yy, cw * 0.47, rowH * 0.42, 0, 0, 7); ctx.fill();
      ctx.fillStyle = `rgba(255,245,215,${0.35 - k * 0.25})`; ctx.fillRect(xx + cw * 0.25, yy - rowH * 0.3, cw * 0.4, 1.2);
    }
  }
  ctx.fillStyle = 'rgba(70,38,12,0.5)';
  for (let xx = Math.floor(x / 36) * 36 + 18; xx < x + w; xx += 36) ctx.fillRect(xx - 1.5, y, 3, h);
  const sh = ctx.createLinearGradient(0, y + h - 10, 0, y + h); sh.addColorStop(0, 'rgba(40,20,5,0)'); sh.addColorStop(1, 'rgba(40,20,5,0.55)');
  ctx.fillStyle = sh; ctx.fillRect(x, y + h - 10, w, 10);
  if (rim) {
    ctx.fillStyle = '#ead29c'; ctx.fillRect(x, y, w, 6);
    ctx.fillStyle = 'rgba(130,85,35,0.55)'; for (let xx = Math.floor(x / 7) * 7; xx < x + w; xx += 7) { ctx.beginPath(); ctx.moveTo(xx, y + 6); ctx.lineTo(xx + 3, y); ctx.lineTo(xx + 5, y); ctx.lineTo(xx + 2, y + 6); ctx.closePath(); ctx.fill(); }
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.fillRect(x, y + 6, w, 2);
  }
  ctx.restore();
}

// 籐かごの縁（厨房をぐるりと囲む太いロープの縁）
function drawWickerRim(ctx, g, L) {
  const w = g.world;
  let x0 = Infinity, x1 = -1, y0 = Infinity, y1 = -1;
  for (let y = 0; y < w.h; y++) for (let x = 0; x < w.w; x++) {
    const t = w.grid[y][x];
    if (t.type === T.VOID && !t.bridge) continue;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  if (x1 < 0) return;
  const pad = 11;
  const ax = L.MX + x0 * TS - pad, ay = L.TOP + y0 * TS - H - pad, bw = (x1 - x0 + 1) * TS + pad * 2, bh = (y1 - y0 + 1) * TS + H + pad;
  ctx.fillStyle = 'rgba(20,60,110,0.22)'; rr(ctx, ax + 10, ay + 18, bw, bh + WICKER_H, 18); ctx.fill();
  const rg = ctx.createLinearGradient(0, ay, 0, ay + bh); rg.addColorStop(0, '#d7a865'); rg.addColorStop(1, '#b07a3c');
  ctx.fillStyle = rg; rr(ctx, ax, ay, bw, bh, 16); ctx.fill(); ctx.fillRect(ax, ay + bh - 16, bw, 16);
  wickerBand(ctx, ax, ay + bh, bw, WICKER_H);
  // 縁の編み目
  ctx.save(); rr(ctx, ax, ay, bw, bh, 16); ctx.clip();
  ctx.strokeStyle = 'rgba(110,65,20,0.45)'; ctx.lineWidth = 2;
  for (let k = ax - bh; k < ax + bw; k += 8) { ctx.beginPath(); ctx.moveTo(k, ay + bh); ctx.lineTo(k + bh, ay); ctx.stroke(); }
  ctx.restore();
  ctx.strokeStyle = '#f0dcae'; ctx.lineWidth = 5; rr(ctx, ax + 2.5, ay + 2.5, bw - 5, bh - 5, 14); ctx.stroke();
  ctx.strokeStyle = 'rgba(120,80,30,0.6)'; ctx.lineWidth = 1.5; ctx.setLineDash([3, 4]); rr(ctx, ax + 2.5, ay + 2.5, bw - 5, bh - 5, 14); ctx.stroke(); ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(60,35,10,0.6)'; ctx.lineWidth = 1.5; rr(ctx, ax, ay, bw, bh, 16); ctx.stroke();
}

// 動く籐かごのデッキ: 縁と、横にぶら下がった砂袋
function drawBasketDeck(ctx, p, X, Y) {
  let x0 = Infinity, x1 = -1, y0 = Infinity, y1 = -1;
  for (let ly = 0; ly < p.h; ly++) for (let lx = 0; lx < p.w; lx++) {
    const t = p.grid[ly][lx]; if (!t || t.plank) continue;
    x0 = Math.min(x0, lx); x1 = Math.max(x1, lx); y0 = Math.min(y0, ly); y1 = Math.max(y1, ly);
  }
  if (x1 < 0) return;
  const pad = 9, ax = X(p.ox + x0) - pad, ay = Y(p.oy + y0) - H - pad, bw = (x1 - x0 + 1) * TS + pad * 2, bh = (y1 - y0 + 1) * TS + H + pad;
  const rg = ctx.createLinearGradient(0, ay, 0, ay + bh); rg.addColorStop(0, '#d7a865'); rg.addColorStop(1, '#b07a3c');
  ctx.fillStyle = rg; rr(ctx, ax, ay, bw, bh, 14); ctx.fill(); ctx.fillRect(ax, ay + bh - 14, bw, 14);
  wickerBand(ctx, ax, ay + bh, bw, WICKER_H);
  ctx.strokeStyle = '#f0dcae'; ctx.lineWidth = 4; rr(ctx, ax + 2, ay + 2, bw - 4, bh - 4, 12); ctx.stroke();
  for (const [sx, sd] of [[ax, -1], [ax + bw, 1]]) {
    for (let k = 0; k < 2; k++) {
      const by = ay + bh + 8 + k * 22, bx = sx + sd * (8 + k * 3);
      ctx.strokeStyle = '#7a5428'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(sx, by - 10); ctx.lineTo(bx, by - 2); ctx.stroke();
      ball(ctx, bx, by + 6, 8, '#e4d2a8', 0.35);
      ctx.fillStyle = '#7a5428'; ctx.fillRect(bx - 3, by - 3, 6, 3);
    }
  }
}

// 渡り板（縦向きの板とロープの手すり）
function drawPlankTex(ctx, sx, sy, x, y) {
  ctx.fillStyle = '#6b4520'; ctx.fillRect(sx, sy, TS, TS);
  for (let k = 0; k < 4; k++) {
    const gg = ctx.createLinearGradient(sx + k * TS / 4, 0, sx + (k + 1) * TS / 4, 0);
    const base = shade('#b98552', hash(x, k, 5) * 0.14 - 0.07);
    gg.addColorStop(0, base); gg.addColorStop(1, shade('#b98552', -0.15));
    ctx.fillStyle = gg; ctx.fillRect(sx + k * TS / 4 + 1, sy, TS / 4 - 2, TS);
  }
  ctx.fillStyle = '#5a3a1c'; ctx.fillRect(sx, sy + 10, TS, 4); ctx.fillRect(sx, sy + TS - 14, TS, 4);
  ctx.fillStyle = 'rgba(30,20,10,0.6)'; for (const yy of [12, TS - 12]) for (let k = 0; k < 4; k++) { circle(ctx, sx + k * TS / 4 + TS / 8, sy + yy, 1.6); ctx.fill(); }
}

// 背景の気球（縦じまの球皮）
function hotAirBalloon(ctx, x, y, s, cols, alpha = 1) {
  ctx.save(); ctx.globalAlpha = alpha;
  ctx.strokeStyle = 'rgba(90,60,30,0.8)'; ctx.lineWidth = Math.max(1, s * 0.04);
  ctx.beginPath(); ctx.moveTo(x - s * 0.22, y + s * 0.62); ctx.lineTo(x - s * 0.14, y + s * 0.98); ctx.moveTo(x + s * 0.22, y + s * 0.62); ctx.lineTo(x + s * 0.14, y + s * 0.98); ctx.stroke();
  ctx.fillStyle = '#8a5a2e'; rr(ctx, x - s * 0.17, y + s * 0.96, s * 0.34, s * 0.24, s * 0.05); ctx.fill();
  const n = 6;
  for (let i = 0; i < n; i++) {
    const a0 = -1 + i * 2 / n, a1 = a0 + 2 / n;
    ctx.fillStyle = cols[i % cols.length];
    ctx.beginPath(); ctx.moveTo(x, y - s);
    ctx.bezierCurveTo(x + a0 * s * 1.3, y - s, x + a0 * s * 1.15, y + s * 0.2, x + a0 * s * 0.24, y + s * 0.64);
    ctx.lineTo(x + a1 * s * 0.24, y + s * 0.64);
    ctx.bezierCurveTo(x + a1 * s * 1.15, y + s * 0.2, x + a1 * s * 1.3, y - s, x, y - s);
    ctx.closePath(); ctx.fill();
  }
  const hl = ctx.createRadialGradient(x - s * 0.35, y - s * 0.45, s * 0.05, x - s * 0.1, y - s * 0.2, s * 1.1);
  hl.addColorStop(0, 'rgba(255,255,255,0.45)'); hl.addColorStop(0.5, 'rgba(255,255,255,0)'); hl.addColorStop(1, 'rgba(0,20,60,0.35)');
  ctx.fillStyle = hl; ctx.beginPath(); ctx.ellipse(x, y - s * 0.15, s * 0.95, s * 0.9, 0, 0, 7); ctx.fill();
  ctx.restore();
}

// マップの外に浮かぶ客席のかご（上の気球は画面の外）
function propSkyBasket(ctx, x, y, s, t, i) {
  y += Math.sin(t * 1.1 + i * 1.7) * 3;
  const top = y - s * 0.5;
  for (const sd of [-1, 1]) {
    const gr = ctx.createLinearGradient(0, top - s * 1.3, 0, top);
    gr.addColorStop(0, 'rgba(120,85,40,0)'); gr.addColorStop(1, 'rgba(120,85,40,0.85)');
    ctx.strokeStyle = gr; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x + sd * s * 0.42, top + 4); ctx.lineTo(x + sd * s * 0.26, top - s * 1.3); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(20,60,110,0.18)'; ctx.beginPath(); ctx.ellipse(x + 8, y + s * 0.55, s * 0.5, s * 0.1, 0, 0, 7); ctx.fill();
  // かごの床
  ctx.fillStyle = '#c89654'; rr(ctx, x - s * 0.5, top, s, s * 0.5, 10); ctx.fill();
  ctx.fillStyle = '#ecd8b0'; rr(ctx, x - s * 0.43, top + 5, s * 0.86, s * 0.42, 7); ctx.fill();
  // テーブル（チェックのクロス）
  const tx = x, ty = top + s * 0.25;
  ctx.fillStyle = 'rgba(0,0,0,0.2)'; ctx.beginPath(); ctx.ellipse(tx + 2, ty + 3, s * 0.22, s * 0.12, 0, 0, 7); ctx.fill();
  ctx.save(); ctx.beginPath(); ctx.ellipse(tx, ty, s * 0.22, s * 0.12, 0, 0, 7); ctx.clip();
  ctx.fillStyle = '#fbf6ee'; ctx.fillRect(tx - s * 0.25, ty - s * 0.15, s * 0.5, s * 0.3);
  ctx.fillStyle = ['#d64545', '#3a7bd5', '#2a9d8f', '#e8963a'][Math.floor(hash(i, 21) * 4)];
  for (let a = 0; a < 8; a++) for (let b = 0; b < 5; b++) if ((a + b) % 2) ctx.fillRect(tx - s * 0.25 + a * s * 0.0625, ty - s * 0.15 + b * s * 0.06, s * 0.0625, s * 0.06);
  ctx.restore();
  ball(ctx, tx - s * 0.06, ty - 2, s * 0.05, '#ffffff', 0.5); ball(ctx, tx + s * 0.08, ty + 1, s * 0.045, '#ffd166', 0.5);
  // 鉢植え
  ball(ctx, x + s * 0.34, top + s * 0.12, s * 0.09, '#3f9b4a', 0.3);
  // 前の籐の壁
  wickerBand(ctx, x - s * 0.5, top + s * 0.45, s, s * 0.45);
  ctx.strokeStyle = 'rgba(60,35,10,0.5)'; ctx.lineWidth = 1; rr(ctx, x - s * 0.5, top, s, s * 0.9, 10); ctx.stroke();
}

// ------------------------------------------------------------------ 景色の小物（マップの外）
function propPlant(ctx, x, y, s) {
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(x + 3, y + 4, s * 0.4, s * 0.12, 0, 0, 7); ctx.fill();
  for (let k = 0; k < 7; k++) { const a = -Math.PI / 2 + (k - 3) * 0.42; ctx.fillStyle = k % 2 ? '#3f9b4a' : '#2f7d3a'; ctx.save(); ctx.translate(x, y - s * 0.45); ctx.rotate(a + Math.PI / 2); ctx.beginPath(); ctx.ellipse(0, -s * 0.32, s * 0.11, s * 0.34, 0, 0, 7); ctx.fill(); ctx.restore(); }
  const g = ctx.createLinearGradient(x - s * 0.3, 0, x + s * 0.3, 0); g.addColorStop(0, '#a4532e'); g.addColorStop(0.5, '#d9784a'); g.addColorStop(1, '#8f4424');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - s * 0.3, y - s * 0.45); ctx.lineTo(x + s * 0.3, y - s * 0.45); ctx.lineTo(x + s * 0.22, y); ctx.lineTo(x - s * 0.22, y); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e48a5c'; ctx.fillRect(x - s * 0.33, y - s * 0.5, s * 0.66, s * 0.08);
}
function propBarrel(ctx, x, y, s) {
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(x + 3, y + 3, s * 0.34, s * 0.12, 0, 0, 7); ctx.fill();
  const g = ctx.createLinearGradient(x - s * 0.3, 0, x + s * 0.3, 0); g.addColorStop(0, '#6b4220'); g.addColorStop(0.45, '#b47a42'); g.addColorStop(1, '#5a3418');
  ctx.fillStyle = g; rr(ctx, x - s * 0.3, y - s * 0.7, s * 0.6, s * 0.7, s * 0.12); ctx.fill();
  ctx.fillStyle = '#3d3f44'; ctx.fillRect(x - s * 0.31, y - s * 0.58, s * 0.62, 3); ctx.fillRect(x - s * 0.31, y - s * 0.16, s * 0.62, 3);
  ctx.fillStyle = '#8a5a2e'; ctx.beginPath(); ctx.ellipse(x, y - s * 0.7, s * 0.3, s * 0.1, 0, 0, 7); ctx.fill();
}
function propCrate(ctx, x, y, s) {
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(x - s * 0.32 + 4, y - 2, s * 0.64, 6);
  ctx.fillStyle = '#7a4e28'; ctx.fillRect(x - s * 0.32, y - s * 0.32, s * 0.64, s * 0.32);
  ctx.fillStyle = '#b07a45'; ctx.fillRect(x - s * 0.32, y - s * 0.62, s * 0.64, s * 0.32);
  ctx.strokeStyle = '#5a3618'; ctx.lineWidth = 2; ctx.strokeRect(x - s * 0.32, y - s * 0.62, s * 0.64, s * 0.62);
  ctx.beginPath(); ctx.moveTo(x - s * 0.32, y - s * 0.32); ctx.lineTo(x + s * 0.32, y); ctx.stroke();
}
function propCone(ctx, x, y, s) {
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(x - s * 0.24 + 3, y - 2, s * 0.48, 5);
  ctx.fillStyle = '#d65a10'; ctx.fillRect(x - s * 0.24, y - s * 0.08, s * 0.48, s * 0.08);
  const g = ctx.createLinearGradient(x - s * 0.15, 0, x + s * 0.15, 0); g.addColorStop(0, '#e86a1a'); g.addColorStop(0.5, '#ffa04a'); g.addColorStop(1, '#c4520c');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - s * 0.17, y - s * 0.08); ctx.lineTo(x - s * 0.04, y - s * 0.6); ctx.lineTo(x + s * 0.04, y - s * 0.6); ctx.lineTo(x + s * 0.17, y - s * 0.08); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.fillRect(x - s * 0.11, y - s * 0.34, s * 0.22, s * 0.07);
}
function propLamp(ctx, x, y, s, t, color = 'rgba(255,220,140,') {
  const gl = ctx.createRadialGradient(x, y - s * 1.1, 2, x, y - s * 1.1, s * 0.9); gl.addColorStop(0, color + '0.45)'); gl.addColorStop(1, color + '0)');
  ctx.fillStyle = gl; circle(ctx, x, y - s * 1.1, s * 0.9); ctx.fill();
  ctx.fillStyle = '#2f3238'; ctx.fillRect(x - 2, y - s * 1.05, 4, s * 1.05); ctx.fillRect(x - 7, y - 3, 14, 4);
  ctx.fillStyle = '#ffe9a8'; rr(ctx, x - 7, y - s * 1.22, 14, s * 0.18, 4); ctx.fill();
}
function propPine(ctx, x, y, s) {
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(x + 3, y + 2, s * 0.3, s * 0.1, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#5a3a1c'; ctx.fillRect(x - 3, y - s * 0.2, 6, s * 0.2);
  for (let k = 0; k < 3; k++) {
    const yy = y - s * 0.15 - k * s * 0.25, ww = s * (0.36 - k * 0.08);
    ctx.fillStyle = '#2f6b4f'; ctx.beginPath(); ctx.moveTo(x - ww, yy); ctx.lineTo(x, yy - s * 0.38); ctx.lineTo(x + ww, yy); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f2f8fb'; ctx.beginPath(); ctx.moveTo(x - ww * 0.4, yy - s * 0.24); ctx.lineTo(x, yy - s * 0.38); ctx.lineTo(x + ww * 0.4, yy - s * 0.24); ctx.closePath(); ctx.fill();
  }
}
function propBuoy(ctx, x, y, s, t) {
  const b = Math.sin(t * 2 + x) * 3;
  ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(x, y + 4, s * 0.42 + Math.sin(t * 2) * 2, s * 0.13, 0, 0, 7); ctx.stroke();
  ctx.lineWidth = s * 0.14;
  for (let k = 0; k < 4; k++) { ctx.strokeStyle = k % 2 ? '#ffffff' : '#e63946'; ctx.beginPath(); ctx.ellipse(x, y - 4 + b, s * 0.28, s * 0.2, 0, k * Math.PI / 2, (k + 1) * Math.PI / 2); ctx.stroke(); }
}
function propSack(ctx, x, y, s) {
  ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(x + 3, y + 2, s * 0.3, s * 0.1, 0, 0, 7); ctx.fill();
  const g = ctx.createLinearGradient(x - s * 0.3, 0, x + s * 0.3, 0); g.addColorStop(0, '#cdb88f'); g.addColorStop(0.5, '#efe2c2'); g.addColorStop(1, '#b9a275');
  ctx.fillStyle = g; ctx.beginPath(); ctx.moveTo(x - s * 0.28, y); ctx.quadraticCurveTo(x - s * 0.36, y - s * 0.4, x - s * 0.12, y - s * 0.55); ctx.lineTo(x + s * 0.12, y - s * 0.55); ctx.quadraticCurveTo(x + s * 0.36, y - s * 0.4, x + s * 0.28, y); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#8a6a3a'; ctx.fillRect(x - s * 0.12, y - s * 0.55, s * 0.24, 4);
  ctx.fillStyle = '#c0392b'; ctx.font = `bold ${s * 0.2}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('粉', x, y - s * 0.25);
}
function propSatellite(ctx, x, y, s, t) {
  ctx.save(); ctx.translate(x, y - s * 0.4 + Math.sin(t + x) * 4); ctx.rotate(Math.sin(t * 0.5 + y) * 0.3);
  ctx.fillStyle = '#3a6bd1'; ctx.fillRect(-s * 0.6, -s * 0.1, s * 0.4, s * 0.2); ctx.fillRect(s * 0.2, -s * 0.1, s * 0.4, s * 0.2);
  ctx.strokeStyle = '#9fc0ff'; ctx.lineWidth = 1;
  for (let k = 1; k < 4; k++) { ctx.beginPath(); ctx.moveTo(-s * 0.6 + k * s * 0.1, -s * 0.1); ctx.lineTo(-s * 0.6 + k * s * 0.1, s * 0.1); ctx.moveTo(s * 0.2 + k * s * 0.1, -s * 0.1); ctx.lineTo(s * 0.2 + k * s * 0.1, s * 0.1); ctx.stroke(); }
  ball(ctx, 0, 0, s * 0.2, '#d9dce6', 0.4);
  ctx.fillStyle = '#ffd166'; circle(ctx, 0, -s * 0.24, 3); ctx.fill();
  ctx.restore();
}
function propGull(ctx, x, y, t) {
  const f = Math.sin(t * 8 + x) * 5;
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(x - 12, y - f); ctx.quadraticCurveTo(x - 5, y - 6, x, y); ctx.quadraticCurveTo(x + 5, y - 6, x + 12, y - f); ctx.stroke();
}
function cloud(ctx, x, y, s, a = 0.9) {
  ctx.fillStyle = `rgba(255,255,255,${a})`;
  for (const [dx, dy, r] of [[-0.5, 0.1, 0.32], [-0.15, -0.12, 0.42], [0.25, -0.05, 0.36], [0.55, 0.12, 0.26], [0, 0.18, 0.34]]) { circle(ctx, x + dx * s, y + dy * s, r * s); ctx.fill(); }
}
function bunting(ctx, x0, x1, y, t) {
  ctx.strokeStyle = '#6b4424'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x0, y); ctx.quadraticCurveTo((x0 + x1) / 2, y + 44, x1, y); ctx.stroke();
  const cols = ['#e63946', '#ffd166', '#2a9d8f', '#f4a261', '#8ecae6'];
  const n = Math.floor((x1 - x0) / 26);
  for (let i = 0; i <= n; i++) {
    const u = i / n, x = x0 + (x1 - x0) * u, yy = y + 44 * u * (1 - u);
    ctx.fillStyle = cols[i % cols.length]; ctx.beginPath(); ctx.moveTo(x - 8, yy); ctx.lineTo(x + 8, yy); ctx.lineTo(x, yy + 16 + Math.sin(t * 4 + i) * 2); ctx.closePath(); ctx.fill();
  }
}

function drawProps(ctx, g, L, t) {
  const theme = g.stage.theme ?? 'kitchen', w = g.world;
  if (theme === 'glacier') drawSnowBanks(ctx, g, L, t);
  const spots = [];
  for (let y = L.TOP + TS * 0.9; y < L.TOP + w.h * TS + TS * 0.3; y += TS * 1.55) { spots.push([L.MX * 0.48, y]); spots.push([L.W - L.MX * 0.48, y]); }
  for (let x = 290; x < L.W - 290; x += TS * 2.3) spots.push([x, L.H - L.BM * 0.25]);
  const roadCols = w.gimmicks.filter((x) => x.type === 'traffic' && x.x != null).map((x) => L.MX + (x.x + 0.5) * TS);
  spots.forEach(([x, y], i) => {
    if (roadCols.some((rx) => Math.abs(rx - x) < TS * 1.2)) return;
    // 下の余白の小物は、マップの下端が川（奈落）になっている列を避ける
    if (y > L.TOP + w.h * TS) {
      const c0 = Math.floor((x - TS * 0.5 - L.MX) / TS), c1 = Math.floor((x + TS * 0.5 - L.MX) / TS);
      for (let c = c0; c <= c1; c++) if (w.grid[w.h - 1][c]?.type === T.VOID) return;
    }
    const h = hash(i, 17, theme.length), s = TS * 0.95;
    switch (theme) {
      case 'kitchen': [propPlant, propSack, propBarrel, propCrate][Math.floor(h * 4)](ctx, x, y, s); break;
      case 'water': if (h < 0.45) propBuoy(ctx, x, y, s, t); else if (h < 0.75) propBarrel(ctx, x, y + Math.sin(t * 2 + i) * 2, s * 0.8); break;
      case 'road': if (h < 0.5) propCone(ctx, x, y, s); else propLamp(ctx, x, y, s, t); break;
      case 'ice': if (h < 0.6) propPine(ctx, x, y, s); else { ctx.fillStyle = 'rgba(240,250,255,0.95)'; ctx.beginPath(); ctx.ellipse(x, y, s * 0.4, s * 0.16, 0, 0, 7); ctx.fill(); } break;
      case 'factory': if (h < 0.5) propBarrel(ctx, x, y, s); else propCrate(ctx, x, y, s); break;
      case 'space': if (h < 0.35) propSatellite(ctx, x, y, s, t); break;
      case 'glacier': if (h < 0.55) propPine(ctx, x, y, s); else if (h < 0.7) propIgloo(ctx, x, y, s); else if (h < 0.82) propSled(ctx, x, y, s); else propCampfire(ctx, x, y, s * 0.8, t); break;
      case 'night': if (h < 0.5) propLamp(ctx, x, y, s, t, 'rgba(255,150,80,'); else propPlant(ctx, x, y, s); break;
      case 'balloon': if (y < L.TOP + w.h * TS && Math.floor(i / 2) % 2 === i % 2) propSkyBasket(ctx, x, y, s * 1.05, t, i); break;
    }
  });
  if (theme === 'water') for (let i = 0; i < 3; i++) propGull(ctx, (t * 40 + i * 400) % (L.W + 100) - 50, HUD_H + 30 + i * 40 + Math.sin(t + i) * 10, t);
  if (theme === 'sky' || theme === 'night' || theme === 'balloon') bunting(ctx, 20, L.W - 20, HUD_H + 2, t);
}

// ------------------------------------------------------------------ 工程アイコン
function iconKnife(ctx, x, y, s) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(-0.7);
  ctx.fillStyle = '#5b3a22'; rr(ctx, -s * 0.1, s * 0.05, s * 0.2, s * 0.38, 2); ctx.fill();
  ctx.fillStyle = '#9aa6b2'; ctx.beginPath(); ctx.moveTo(-s * 0.13, s * 0.05); ctx.lineTo(s * 0.13, s * 0.05); ctx.lineTo(s * 0.1, -s * 0.42); ctx.quadraticCurveTo(-s * 0.02, -s * 0.5, -s * 0.13, -s * 0.3); ctx.closePath(); ctx.fill();
  ctx.restore();
}
function iconPan(ctx, x, y, s) {
  ctx.fillStyle = '#5b3a22'; rr(ctx, x + s * 0.18, y - s * 0.06, s * 0.32, s * 0.12, 2); ctx.fill();
  ctx.fillStyle = '#26272b'; circle(ctx, x - s * 0.06, y, s * 0.3); ctx.fill();
  ctx.fillStyle = '#4a4c52'; circle(ctx, x - s * 0.06, y, s * 0.2); ctx.fill();
}
function iconPot(ctx, x, y, s) {
  ctx.fillStyle = '#6f7a86'; rr(ctx, x - s * 0.32, y - s * 0.1, s * 0.64, s * 0.38, 4); ctx.fill();
  ctx.fillStyle = '#4f5862'; ctx.fillRect(x - s * 0.44, y - s * 0.02, s * 0.12, s * 0.08); ctx.fillRect(x + s * 0.32, y - s * 0.02, s * 0.12, s * 0.08);
  ctx.strokeStyle = 'rgba(120,130,140,0.9)'; ctx.lineWidth = 1.5;
  for (const dx of [-0.12, 0.12]) { ctx.beginPath(); ctx.moveTo(x + dx * s, y - s * 0.18); ctx.quadraticCurveTo(x + dx * s + 4, y - s * 0.3, x + dx * s, y - s * 0.44); ctx.stroke(); }
}

// ------------------------------------------------------------------ 氷河: 流氷・雪の岸・降る雪
// 矩形のふちをギザギザにした多角形（seed ごとに形が固定）
function jagged(px, py, w, h, seed, amp = 6, step = 14) {
  const pts = [];
  const j = (k) => (hash(seed, k, 7) - 0.3) * amp;
  let k = 0;
  for (let x = px; x < px + w; x += step) pts.push([x, py - j(k++)]);
  for (let y = py; y < py + h; y += step) pts.push([px + w + j(k++), y]);
  for (let x = px + w; x > px; x -= step) pts.push([x, py + h + j(k++)]);
  for (let y = py + h; y > py; y -= step) pts.push([px - j(k++), y]);
  return pts;
}
function poly(ctx, pts, dx = 0, dy = 0) {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x + dx, y + dy) : ctx.moveTo(x + dx, y + dy)));
  ctx.closePath();
}

function drawFloe(ctx, p, X, Y, t) {
  const px = X(p.ox), py = Y(p.oy), w = p.w * TS, h = p.h * TS;
  const seed = p.rx * 31 + p.ry * 17;
  const pts = jagged(px, py, w, h, seed, 7);
  // 波紋と水中の影
  ctx.strokeStyle = `rgba(220,245,255,${0.25 + 0.15 * Math.sin(t * 2 + seed)})`; ctx.lineWidth = 3;
  poly(ctx, jagged(px - 8, py - 6, w + 16, h + SLAB + 14, seed + 1, 5)); ctx.stroke();
  ctx.fillStyle = 'rgba(5,20,40,0.35)'; poly(ctx, pts, 6, SLAB + 8); ctx.fill();
  // 厚み（側面）
  const sg = ctx.createLinearGradient(0, py + h - 10, 0, py + h + SLAB + 6);
  sg.addColorStop(0, '#7fc0e3'); sg.addColorStop(1, '#2d6f97');
  ctx.fillStyle = sg; poly(ctx, pts, 0, SLAB); ctx.fill();
  ctx.fillStyle = 'rgba(160,215,240,0.9)'; ctx.fillRect(px - 2, py + h - 4, w + 4, SLAB);
  // 上面（氷）
  const tg = ctx.createLinearGradient(px, py, px + w, py + h);
  tg.addColorStop(0, '#eefaff'); tg.addColorStop(0.5, '#c4e9f7'); tg.addColorStop(1, '#a6d7ee');
  ctx.fillStyle = tg; poly(ctx, pts); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2; poly(ctx, pts); ctx.stroke();
  ctx.save(); poly(ctx, pts); ctx.clip();
  // 雪だまりとひび
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.ellipse(px + hash(seed, k, 1) * w, py + hash(seed, k, 2) * h, 10 + hash(seed, k, 3) * 14, 6 + hash(seed, k, 4) * 6, 0, 0, 7); ctx.fill(); }
  ctx.strokeStyle = 'rgba(110,170,205,0.55)'; ctx.lineWidth = 1.2;
  for (let k = 0; k < 3; k++) {
    let x = px + hash(seed, k, 5) * w, y = py + hash(seed, k, 6) * h;
    ctx.beginPath(); ctx.moveTo(x, y);
    for (let s = 0; s < 4; s++) { x += (hash(seed, k, s + 10) - 0.5) * 30; y += (hash(seed, k, s + 20) - 0.5) * 30; ctx.lineTo(x, y); }
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(px + 8, py + 10, w * 0.35, 3);
  ctx.restore();
}

// 雪の床
function drawSnowTex(ctx, x, y, tx, ty) {
  const s = TS;
  ctx.fillStyle = '#eef4f9'; ctx.fillRect(x, y, s, s);
  for (let k = 0; k < 3; k++) {
    const gx = x + hash(tx, ty, k) * s, gy = y + hash(ty, tx, k + 3) * s;
    const gr = ctx.createRadialGradient(gx, gy, 2, gx, gy, s * 0.45);
    gr.addColorStop(0, 'rgba(190,210,232,0.45)'); gr.addColorStop(1, 'rgba(190,210,232,0)');
    ctx.fillStyle = gr; ctx.fillRect(x, y, s, s);
  }
  for (let k = 0; k < 5; k++) { ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.fillRect(x + hash(tx, k, ty) * s, y + hash(k, ty, tx) * s, 2, 2); }
  ctx.fillStyle = 'rgba(150,180,210,0.25)'; ctx.fillRect(x + hash(tx, ty, 9) * s * 0.7, y + hash(ty, tx, 9) * s * 0.8, 10, 3);
}

// 氷河の背景: 流れる川
function drawGlacierWater(ctx, W, Hh, t) {
  const gr = ctx.createLinearGradient(0, 0, W, 0);
  gr.addColorStop(0, '#16374e'); gr.addColorStop(0.5, '#1f5070'); gr.addColorStop(1, '#16374e');
  ctx.fillStyle = gr; ctx.fillRect(0, 0, W, Hh);
  ctx.strokeStyle = 'rgba(200,235,255,0.18)'; ctx.lineWidth = 2;
  for (let i = 0; i < 60; i++) {
    const x = hash(i, 1) * W, len = 20 + hash(i, 2) * 40, y = (hash(i, 3) * Hh + t * (40 + hash(i, 4) * 40)) % (Hh + len) - len;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + 4, y + len / 2, x, y + len); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(230,248,255,0.85)';
  for (let i = 0; i < 16; i++) {
    const x = hash(i, 5) * W, y = (hash(i, 6) * Hh + t * 30) % Hh, s = 4 + hash(i, 7) * 8;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + s, y + 2); ctx.lineTo(x + s * 0.7, y + s); ctx.lineTo(x - 2, y + s * 0.6); ctx.closePath(); ctx.fill();
  }
}

// 両岸の雪の崖（マップの外の、川以外の場所）
function drawSnowBanks(ctx, g, L, t) {
  const w = g.world;
  const riverTop = [], riverBot = [];
  for (let x = 0; x < w.w; x++) { if (w.grid[0][x].type === T.VOID) riverTop.push(x); if (w.grid[w.h - 1][x].type === T.VOID) riverBot.push(x); }
  const span = (cols) => cols.length ? [L.MX + cols[0] * TS, L.MX + (cols[cols.length - 1] + 1) * TS] : null;
  const snow = (x0, y0, x1, y1) => {
    const gr = ctx.createLinearGradient(0, y0, 0, y1); gr.addColorStop(0, '#f6fafd'); gr.addColorStop(1, '#dbe7f1');
    ctx.fillStyle = gr; ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
  };
  const cliff = (x, y0, y1, dir, seed) => {
    // dir: -1 = 左の岸の右端（右向きの崖面）, 1 = 右の岸の左端
    ctx.fillStyle = '#9cc6e0';
    ctx.beginPath(); ctx.moveTo(x, y0);
    for (let y = y0, k = 0; y <= y1; y += 12, k++) ctx.lineTo(x - dir * (6 + hash(seed, k) * 10), y);
    ctx.lineTo(x, y1); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, y0); ctx.lineTo(x, y1); ctx.stroke();
  };
  // 左右の余白
  snow(0, 0, L.MX - 2, L.H); snow(L.W - L.MX + 2, 0, L.W, L.H);
  // 上下の余白（川の部分は開けておく）
  const top0 = HUD_H - 10, top1 = L.TOP - H, bot0 = L.TOP + w.h * TS + SLAB, bot1 = L.H;
  for (const [y0, y1, sp] of [[top0, top1, span(riverTop)], [bot0, bot1, span(riverBot)]]) {
    if (!sp) { snow(L.MX - 2, y0, L.W - L.MX + 2, y1); continue; }
    snow(L.MX - 2, y0, sp[0], y1); snow(sp[1], y0, L.W - L.MX + 2, y1);
    cliff(sp[0], y0, y1, -1, y0); cliff(sp[1], y0, y1, 1, y0 + 1);
  }
  // 余白の内側の縁（崖の影）
  ctx.fillStyle = 'rgba(120,160,200,0.35)'; ctx.fillRect(L.MX - 10, top0, 8, L.H - top0); ctx.fillRect(L.W - L.MX + 2, top0, 8, L.H - top0);
}

function propIgloo(ctx, x, y, s) {
  ctx.fillStyle = 'rgba(80,110,150,0.3)'; ctx.beginPath(); ctx.ellipse(x + 4, y + 3, s * 0.55, s * 0.14, 0, 0, 7); ctx.fill();
  const g = ctx.createRadialGradient(x - s * 0.15, y - s * 0.4, 4, x, y - s * 0.2, s * 0.6); g.addColorStop(0, '#ffffff'); g.addColorStop(1, '#c6d9ea');
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, s * 0.5, s * 0.5, 0, Math.PI, 0); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(140,170,200,0.7)'; ctx.lineWidth = 1;
  for (let k = 1; k < 3; k++) { ctx.beginPath(); ctx.ellipse(x, y, s * 0.5, s * 0.5 * (1 - k * 0.3), 0, Math.PI, 0); ctx.stroke(); }
  ctx.fillStyle = '#2b3b52'; ctx.beginPath(); ctx.ellipse(x + s * 0.18, y, s * 0.13, s * 0.18, 0, Math.PI, 0); ctx.closePath(); ctx.fill();
}
function propCampfire(ctx, x, y, s, t) {
  const gl = ctx.createRadialGradient(x, y - 6, 2, x, y - 6, s * 0.9); gl.addColorStop(0, 'rgba(255,170,80,0.55)'); gl.addColorStop(1, 'rgba(255,170,80,0)');
  ctx.fillStyle = gl; circle(ctx, x, y - 6, s * 0.9); ctx.fill();
  ctx.fillStyle = '#5a3a1c'; ctx.save(); ctx.translate(x, y); for (const a of [-0.5, 0.5, 0]) { ctx.save(); ctx.rotate(a); ctx.fillRect(-s * 0.3, -3, s * 0.6, 6); ctx.restore(); } ctx.restore();
  drawFire(ctx, x, y - s * 0.12, t, 0.2);
  ctx.fillStyle = '#7d8a99'; for (let k = 0; k < 7; k++) { const a = k / 7 * Math.PI * 2; circle(ctx, x + Math.cos(a) * s * 0.32, y + Math.sin(a) * s * 0.12 + 2, 4); ctx.fill(); }
}
function propSled(ctx, x, y, s) {
  ctx.strokeStyle = '#6b7f94'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(x - s * 0.45, y); ctx.lineTo(x + s * 0.35, y); ctx.quadraticCurveTo(x + s * 0.5, y, x + s * 0.48, y - s * 0.12); ctx.stroke();
  ctx.fillStyle = '#8a5a34'; rr(ctx, x - s * 0.4, y - s * 0.22, s * 0.7, s * 0.14, 3); ctx.fill();
  ctx.fillStyle = '#e8eef4'; for (let k = 0; k < 3; k++) { ball(ctx, x - s * 0.25 + k * s * 0.22, y - s * 0.3, s * 0.1, '#dfe8f0', 0.5); }
}
function drawSnowfall(ctx, L, t) {
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  for (let i = 0; i < 90; i++) {
    const sp = 25 + hash(i, 2) * 35, r = 1 + hash(i, 3) * 2.2;
    const y = (hash(i, 1) * L.H + t * sp) % L.H;
    const x = (hash(i, 4) * L.W + Math.sin(t * 0.8 + i) * 18 + t * 8) % L.W;
    circle(ctx, x, y, r); ctx.fill();
  }
}

// ------------------------------------------------------------------ 全体
let sceneCv = null;
function sceneCanvas(L) {
  if (!sceneCv || sceneCv.width !== L.W || sceneCv.height !== L.H) sceneCv = mk(L.W, L.H);
  return sceneCv;
}
// 奥（上）ほど横幅を狭めて、カメラを少し傾けたように見せる
function project(out, scene, L, flat) {
  if (flat) { out.drawImage(scene, 0, 0); return; }
  const top = L.TOP - TS * 1.5, bot = L.H - L.BM * 0.3;
  const sTop = 0.86, step = 2;
  for (let y = 0; y < L.H; y += step) {
    const k = Math.max(0, Math.min(1, (y - top) / (bot - top)));
    const s = sTop + (1 - sTop) * Math.sqrt(k);
    const w = L.W * s;
    out.drawImage(scene, 0, y, L.W, step, (L.W - w) / 2, y, w, step + 0.5);
  }
}

export function render(out, g, view) {
  const w = g.world, theme = g.stage.theme ?? 'kitchen', th = THEMES[theme];
  const t = g.time;
  const L = layout(w);
  const X = (wx) => L.MX + wx * TS, Y = (wy) => L.TOP + wy * TS;
  const F = fxState(g);
  const dt = Math.max(0, Math.min(0.1, g.time - F.last)); F.last = g.time;
  updateFx(g, view.paused ? 0 : dt, L);

  BUBBLES.length = 0;
  out.save();
  // 揺れ（厨房の形が変わる直前と直後）
  {
    const q = w.time - w.quakeAt;
    let amp = q >= 0 && q < 1.2 ? (1.2 - q) * 8 : 0;
    if (w.scriptWarn) amp = Math.max(amp, 2.5 * Math.max(0, 1 - w.scriptWarn.left / 6));
    if (amp > 0 && !view.paused) out.translate(Math.sin(t * 53) * amp, Math.cos(t * 41) * amp * 0.6);
  }
  drawBackground(out, g, L, t);
  drawProps(out, g, L, t);
  const scene = sceneCanvas(L);
  const ctx = scene.getContext('2d');
  ctx.clearRect(0, 0, L.W, L.H);

  // 地面
  let gc = groundCache.get(g);
  if (!gc || gc.ver !== w.layoutVer) groundCache.set(g, gc = { ver: w.layoutVer, cv: buildGround(g, L) });
  ctx.drawImage(gc.cv, 0, 0);

  // 橋・ワープ（変化する地面）
  for (let y = 0; y < w.h; y++) for (let x = 0; x < w.w; x++) {
    const tile = w.grid[y][x];
    const sx = X(x), sy = Y(y);
    if (tile.bridge) drawBridgeTile(ctx, w, tile, x, y, sx, sy, t);
    if (tile.changedAt != null && w.time - tile.changedAt < 1.4) drawDebris(ctx, sx, sy, w.time - tile.changedAt, x, y, tile.type === T.VOID);
    if (tile.type === T.WARP) drawWarp(ctx, sx, sy, tile, t);
  }

  // 動く床（地面）
  for (const p of w.platforms) {
    if (p.style === 'floe') { drawFloe(ctx, p, X, Y, t); continue; }
    const basket = p.style === 'basket';
    // 水面（空なら遠くの雲）に落ちる影
    ctx.fillStyle = basket ? 'rgba(20,60,110,0.16)' : 'rgba(0,0,0,0.28)';
    for (let ly = 0; ly < p.h; ly++) for (let lx = 0; lx < p.w; lx++) if (p.grid[ly][lx] && !(basket && p.grid[ly][lx].plank)) ctx.fillRect(X(p.ox + lx) + (basket ? 14 : 8), Y(p.oy + ly) + (basket ? 34 : 12), TS, TS);
    if (basket) drawBasketDeck(ctx, p, X, Y);
    for (let ly = 0; ly < p.h; ly++) for (let lx = 0; lx < p.w; lx++) {
      const tile = p.grid[ly][lx];
      if (!tile) continue;
      const sx = X(p.ox + lx), sy = Y(p.oy + ly);
      if (w.isSolid(tile) && p.style === 'counter') continue;
      if (p.style === 'raft') {
        ctx.fillStyle = '#a8743f'; ctx.fillRect(sx, sy, TS, TS);
        for (let k = 0; k < 4; k++) { ctx.fillStyle = shade('#b9824a', hash(lx, ly, k) * 0.15 - 0.07); ctx.fillRect(sx + k * TS / 4 + 1, sy + 1, TS / 4 - 2, TS - 2); }
        ctx.fillStyle = '#5a3a1c'; ctx.fillRect(sx, sy + 8, TS, 4); ctx.fillRect(sx, sy + TS - 12, TS, 4);
      } else if (p.style === 'truck') {
        drawFloorTex(ctx, { floor: 'diamond' }, sx, sy, lx, ly);
      } else if (tile.plank) {
        drawPlankTex(ctx, sx, sy, lx, ly);
      } else {
        drawFloorTex(ctx, th, sx, sy, lx + 3, ly + 1, tile.type === T.ICE);
      }
      if (tile.type === T.WARP) drawWarp(ctx, sx, sy, tile, t);
      const below = ly + 1 < p.h ? p.grid[ly + 1][lx] : null;
      if (!below && (basket || th.wicker)) wickerBand(ctx, sx, sy + TS, TS, WICKER_H);
      else if (!below) {
        const gr = ctx.createLinearGradient(0, sy + TS, 0, sy + TS + SLAB); gr.addColorStop(0, p.style === 'truck' ? '#4b515c' : p.style === 'raft' ? '#6b4520' : th.slab); gr.addColorStop(1, '#1a1410');
        ctx.fillStyle = gr; ctx.fillRect(sx, sy + TS, TS, SLAB);
      }
    }
    if (p.style === 'truck') {
      for (const [fxp, fyp] of [[0.12, 0.2], [0.88, 0.2], [0.12, 0.8], [0.88, 0.8]]) {
        const wx = X(p.ox) + p.w * TS * fxp, wy = Y(p.oy) + p.h * TS * fyp;
        ctx.fillStyle = '#16171a'; rr(ctx, wx - 8, wy - 14, 16, 28, 5); ctx.fill();
      }
    }
  }

  // ブロックとキャラを奥から順に
  const draws = [];
  const addBlock = (tile, wx, wy, mask) => draws.push({ k: wy + 0.5, f: () => {
    const sx = X(wx), sy = Y(wy) - H;
    ctx.drawImage(sprite(theme, tile, mask), sx, sy);
    drawBlockTop(ctx, g, tile, sx, sy, t);
  } });
  for (let y = 0; y < w.h; y++) for (let x = 0; x < w.w; x++) {
    const tile = w.grid[y][x];
    if (w.isSolid(tile)) addBlock(tile, x, y, neighborMask(w, tile, (dx, dy) => w.grid[y + dy]?.[x + dx]));
  }
  for (const p of w.platforms) for (let ly = 0; ly < p.h; ly++) for (let lx = 0; lx < p.w; lx++) {
    const tile = p.grid[ly][lx];
    if (tile && w.isSolid(tile)) addBlock(tile, p.ox + lx, p.oy + ly, neighborMask(w, tile, (dx, dy) => p.grid[ly + dy]?.[lx + dx]));
  }
  for (const fi of g.floorItems) draws.push({ k: fi.y - 0.2, f: () => drawItem(ctx, fi.item, X(fi.x), Y(fi.y) - 4, TS * 0.66) });
  g.players.forEach((p, i) => { if (p.fallT <= 0) draws.push({ k: p.y, f: () => drawChef(ctx, g, p, i, view, t, X, Y) }); });
  for (const c of w.cars) draws.push({ k: c.vertical ? c.y1 - 0.4 : (c.y0 + c.y1) / 2 + 0.3, f: () => drawCar(ctx, c, X, Y, t) });
  for (const gm of w.gimmicks) if (gm.type === 'traffic') {
    const ends = gm.x != null ? [[gm.x + 0.5, -0.55], [gm.x + 0.5, w.h + 0.55]] : [[-0.55, gm.y + 0.5], [w.w + 0.55, gm.y + 0.5]];
    for (const [ex, ey] of ends) draws.push({ k: ey, f: () => drawSignal(ctx, X(ex), Y(ey), gm.state.warn, t) });
  }
  if (th.frame) draws.push({ k: w.h + 2, f: () => drawSkyFrame(ctx, g, L, true) });
  draws.sort((a, b) => a.k - b.k);
  for (const d of draws) d.f();

  // 形が変わる場所の予告（赤く点滅＋ひび＋秒数）
  if (w.scriptWarn) {
    const cells = w.scriptWarn.cells, left = w.scriptWarn.left;
    const blink = Math.floor(t * (left < 2 ? 8 : 4)) % 2;
    let mx = 0, my = 0;
    for (const [cx0, cy0] of cells) {
      const tile = w.grid[cy0]?.[cx0]; if (!tile) continue;
      const sx = X(cx0), sy = Y(cy0) - (w.isSolid(tile) ? H : 0);
      ctx.fillStyle = blink ? 'rgba(230,57,70,0.42)' : 'rgba(255,183,3,0.28)'; ctx.fillRect(sx + 1, sy + 1, TS - 2, TS - 2);
      ctx.strokeStyle = 'rgba(40,20,20,0.75)'; ctx.lineWidth = 2; ctx.beginPath();
      const n = 2 + Math.floor(hash(cx0, cy0, 1) * 2);
      for (let k = 0; k < n; k++) {
        let px = sx + TS * (0.2 + hash(cx0, cy0, k + 2) * 0.6), py = sy + TS * 0.1;
        ctx.moveTo(px, py);
        for (let j = 0; j < 4; j++) { px += (hash(cx0, cy0, k * 7 + j) - 0.5) * 22; py += TS * 0.2; ctx.lineTo(px, py); }
      }
      ctx.stroke();
      mx += sx + TS / 2; my += sy + TS / 2;
    }
    if (cells.length) {
      mx /= cells.length; my /= cells.length;
      ctx.font = 'bold 44px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(60,10,10,0.85)'; ctx.strokeText(Math.ceil(left), mx, my);
      ctx.fillStyle = '#fff'; ctx.fillText(Math.ceil(left), mx, my);
    }
  }

  // 正面のタイル
  const pcol = ['#4ea3ff', '#ff5fb0'];
  g.players.forEach((p, i) => {
    if (p.fallT > 0 || !p.target?.tile) return;
    if (view.mode === 1 && i !== view.active) return;
    if (view.ai && i === 1) return;           // AI の狙いは出さない（画面をすっきりさせる）
    const tile = p.target.tile;
    if (!w.isSolid(tile)) return;
    const [tx, ty] = w.tilePos(tile);
    const sx = X(tx), sy = Y(ty) - H;
    // 天板を淡く塗り、四隅にかぎ括弧（点線の枠より見やすく、下の物を隠さない）
    const pulse = 0.5 + 0.5 * Math.sin(t * 6);
    ctx.fillStyle = i === 0 ? `rgba(78,163,255,${0.16 + 0.1 * pulse})` : `rgba(255,95,176,${0.16 + 0.1 * pulse})`;
    rr(ctx, sx + 2, sy + 2, TS - 4, TS - 4, 7); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    const c = 15, m = 3 - pulse * 1.5;
    const corners = () => {
      ctx.beginPath();
      ctx.moveTo(sx + m, sy + m + c); ctx.lineTo(sx + m, sy + m); ctx.lineTo(sx + m + c, sy + m);
      ctx.moveTo(sx + TS - m - c, sy + m); ctx.lineTo(sx + TS - m, sy + m); ctx.lineTo(sx + TS - m, sy + m + c);
      ctx.moveTo(sx + TS - m, sy + TS - m - c); ctx.lineTo(sx + TS - m, sy + TS - m); ctx.lineTo(sx + TS - m - c, sy + TS - m);
      ctx.moveTo(sx + m + c, sy + TS - m); ctx.lineTo(sx + m, sy + TS - m); ctx.lineTo(sx + m, sy + TS - m - c);
      ctx.stroke();
    };
    corners();
    ctx.strokeStyle = pcol[i]; ctx.lineWidth = 3.5; corners(); ctx.lineCap = 'butt';
  });

  // 落ちたシェフの復帰カウント
  g.players.forEach((p, i) => {
    if (p.fallT <= 0) return;
    const [sx, sy] = p.spawn;
    const x = X(sx + 0.5), y = Y(sy + 0.5);
    ctx.globalAlpha = 0.45; img(ctx, i === 0 ? 'p1' : 'p2', x, y - 20, TS * 0.8); ctx.globalAlpha = 1;
    progressRing(ctx, x, y - 20, 14, 1 - p.fallT / 5, '#ffd166');
    ctx.fillStyle = '#fff'; ctx.font = 'bold 16px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(Math.ceil(p.fallT), x, y - 19);
  });

  // 投げた物（空中）
  for (const pr of g.projectiles) {
    const h = Math.sin(Math.min(1, pr.dist / 5) * Math.PI) * 26 + 12;
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(X(pr.x), Y(pr.y) + 4, 10, 4, 0, 0, 7); ctx.fill();
    ctx.save(); ctx.translate(X(pr.x), Y(pr.y) - h); ctx.rotate(t * 12); drawItem(ctx, pr.item, 0, 0, TS * 0.5); ctx.restore();
  }

  for (const b of BUBBLES) drawBubble(ctx, b.x, b.y, b.items);
  drawFx(ctx, g, L);

  // 動く床の予告
  for (const p of w.platforms) {
    if (!(p.warn && !p.moving)) continue;
    const blink = Math.floor(t * 6) % 2;
    ctx.strokeStyle = blink ? '#ffd166' : '#e63946'; ctx.lineWidth = 4; ctx.setLineDash([12, 7]);
    ctx.strokeRect(X(p.ox) + 2, Y(p.oy) - H + 2, p.w * TS - 4, p.h * TS + H - 4); ctx.setLineDash([]);
    arrow(ctx, X(p.ox + p.w / 2), Y(p.oy + p.h / 2) - H / 2, p.dir, '#ffd166', 1.1);
  }
  // 傾き
  if (w.tilt) {
    ctx.globalAlpha = w.tilt.on ? 0.85 : (Math.floor(t * 6) % 2 ? 0.8 : 0.3);
    for (let k = 0; k < 3; k++) arrow(ctx, X(w.w * (0.25 + k * 0.25)), Y(w.h / 2), w.tilt.dir, w.tilt.on ? '#ffffff' : '#ffd166', 1.4);
    ctx.globalAlpha = 1;
  }
  // 停電
  if (w.blackout?.on) drawBlackout(ctx, g, L, w.blackout.radius, X, Y);
  else if (w.blackout?.warn && Math.floor(t * 4) % 2) { ctx.fillStyle = 'rgba(0,0,10,0.35)'; ctx.fillRect(0, HUD_H, L.W, L.H - HUD_H); }

  project(out, scene, L, view.flat);
  if (th.snowfall) drawSnowfall(out, L, t);
  {
    const ctx = out;
    // 暖かい光と周辺減光
    const lg = ctx.createRadialGradient(L.W * 0.45, L.H * 0.4, 10, L.W / 2, L.H / 2, Math.max(L.W, L.H) * 0.8);
    lg.addColorStop(0, 'rgba(255,230,180,0.10)'); lg.addColorStop(0.55, 'rgba(0,0,0,0)'); lg.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = lg; ctx.fillRect(0, 0, L.W, L.H);
    drawHud(ctx, g, view, L);

  // 予告バナー
  const warns = w.warnings();
  if (warns.length) {
    ctx.font = 'bold 20px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const msg = '⚠ ' + warns.join(' / ');
    const tw = ctx.measureText(msg).width + 36;
    ctx.fillStyle = 'rgba(200,40,50,0.92)'; rr(ctx, L.W / 2 - tw / 2, HUD_H + 8, tw, 34, 17); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.fillText(msg, L.W / 2, HUD_H + 26);
  }
  if (w.notice) {
    const a = Math.min(1, (w.notice.until - w.time) / 0.5);
    ctx.globalAlpha = a;
    ctx.font = 'bold 26px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const tw = ctx.measureText(w.notice.msg).width + 56, by = HUD_H + (warns.length ? 56 : 14);
    ctx.fillStyle = 'rgba(244,140,30,0.95)'; rr(ctx, L.W / 2 - tw / 2, by, tw, 46, 23); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.fillText(w.notice.msg, L.W / 2, by + 24);
    ctx.globalAlpha = 1;
  }
  if (view.paused) {
    ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(0, 0, L.W, L.H);
    ctx.fillStyle = '#fff'; ctx.font = 'bold 40px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('一時停止中（P で再開）', L.W / 2, L.H / 2);
  }
  if (view.debug) drawDebug(ctx, g);
  }
  out.restore();
}

// 橋: 出る・沈むときは0.5秒かけて動かす。沈む前は秒読みを出す
function drawBridgeTile(ctx, w, tile, x, y, sx, sy, t) {
  const since = Math.max(0, w.time - tile.bridgeAt);
  const sunk = tile.type === T.VOID;
  const anim = Math.min(1, since / 0.5);
  const k = sunk ? 1 - anim : anim;            // 1 = 出ている, 0 = 沈んでいる
  // 水しぶき（変わった直後）
  if (since < 0.8) {
    const r = 10 + since * 50;
    ctx.strokeStyle = `rgba(255,255,255,${0.7 * (1 - since / 0.8)})`; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.ellipse(sx + TS / 2, sy + TS / 2, r, r * 0.45, 0, 0, 7); ctx.stroke();
  }
  if (k <= 0) {
    ctx.fillStyle = 'rgba(120,80,40,0.22)'; ctx.fillRect(sx + 4, sy + 8, TS - 8, TS - 8);
    ctx.strokeStyle = 'rgba(255,255,255,0.45)'; ctx.lineWidth = 2; ctx.setLineDash([6, 5]);
    ctx.strokeRect(sx + 4, sy + 4, TS - 8, TS - 8); ctx.setLineDash([]);
    if (!tile.leverBridge && tile.bridgeLeft <= 3) {
      ctx.font = 'bold 18px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillText('↑' + Math.ceil(tile.bridgeLeft), sx + TS / 2, sy + TS / 2);
    }
    return;
  }
  const urgent = !sunk && tile.bridgeWarn;
  const jx = urgent ? Math.sin(t * 40) * (tile.bridgeLeft < 1 ? 2.5 : 1) : 0;
  ctx.save(); ctx.globalAlpha = 0.25 + 0.75 * k; ctx.translate(jx, (1 - k) * 20);
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.fillRect(sx + 3, sy + TS, TS, 8);
  for (let j = 0; j < 4; j++) { ctx.fillStyle = shade('#a8743f', hash(x, y, j) * 0.15 - 0.07); ctx.fillRect(sx + j * TS / 4 + 1, sy - 2, TS / 4 - 2, TS + 4); }
  if (tile.leverBridge) {
    // レバーで動く橋: 黄黒の縁
    for (const yy of [sy - 2, sy + TS - 4]) {
      ctx.save(); ctx.beginPath(); ctx.rect(sx, yy, TS, 6); ctx.clip();
      ctx.fillStyle = '#f2c230'; ctx.fillRect(sx, yy, TS, 6);
      ctx.fillStyle = '#2b2b2b'; for (let q = -1; q < 8; q++) ctx.fillRect(sx + q * 10 + ((yy * 0.5) % 10), yy, 5, 6);
      ctx.restore();
    }
  } else {
    ctx.fillStyle = '#5a3a1c'; ctx.fillRect(sx, sy + 6, TS, 4); ctx.fillRect(sx, sy + TS - 10, TS, 4);
  }
  ctx.fillStyle = '#6b4a2a'; ctx.fillRect(sx, sy + TS, TS, SLAB * 0.6);
  ctx.restore();
  if (urgent) {
    const blink = Math.floor(t * (tile.bridgeLeft < 1.5 ? 10 : 5)) % 2;
    ctx.fillStyle = blink ? 'rgba(230,57,70,0.45)' : 'rgba(230,57,70,0.15)'; ctx.fillRect(sx + 2, sy, TS - 4, TS);
    ctx.font = 'bold 28px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(60,10,10,0.9)'; ctx.strokeText(Math.ceil(tile.bridgeLeft), sx + TS / 2, sy + TS / 2);
    ctx.fillStyle = '#fff'; ctx.fillText(Math.ceil(tile.bridgeLeft), sx + TS / 2, sy + TS / 2);
  }
}

// 形が変わった直後の破片と砂ぼこり
function drawDebris(ctx, sx, sy, a, x, y, fell) {
  const u = a / 1.4;
  for (let k = 0; k < 6; k++) {
    const ang = hash(x, y, k) * 6.28, d = 6 + u * (18 + hash(y, x, k) * 22);
    const px = sx + TS / 2 + Math.cos(ang) * d, py = sy + TS / 2 + Math.sin(ang) * d * 0.6 + (fell ? u * u * 40 : -Math.sin(u * 3.14) * 14);
    ctx.fillStyle = `rgba(${fell ? '200,225,240' : '170,150,130'},${0.9 * (1 - u)})`;
    ctx.fillRect(px - 3, py - 3, 6 - u * 3, 6 - u * 3);
  }
  ctx.fillStyle = `rgba(230,225,215,${0.45 * (1 - u)})`;
  ctx.beginPath(); ctx.ellipse(sx + TS / 2, sy + TS / 2, 18 + u * 26, 9 + u * 12, 0, 0, 7); ctx.fill();
}

function drawWarp(ctx, sx, sy, tile, t) {
  const cx = sx + TS / 2, cy = sy + TS / 2;
  const gl = ctx.createRadialGradient(cx, cy, 2, cx, cy, TS * 0.48); gl.addColorStop(0, 'rgba(200,140,255,0.9)'); gl.addColorStop(1, 'rgba(120,60,220,0)');
  ctx.fillStyle = gl; circle(ctx, cx, cy, TS * 0.48); ctx.fill();
  ctx.save(); ctx.translate(cx, cy); ctx.scale(1, 0.85);
  for (let k = 0; k < 3; k++) { ctx.rotate(t * (1.5 + k * 0.5)); ctx.strokeStyle = `hsla(${275 + k * 15},90%,${70 - k * 8}%,0.95)`; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(0, 0, TS * (0.36 - k * 0.09), 0, 4.4); ctx.stroke(); }
  ctx.restore();
  ctx.fillStyle = '#fff'; ctx.font = 'bold 15px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(tile.warp, cx, cy);
}

function arrow(ctx, cx, cy, dir, color, scale = 1) {
  if (!dir || (!dir[0] && !dir[1])) return;
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.atan2(dir[1], dir[0])); ctx.scale(scale, scale);
  ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 8;
  ctx.fillStyle = color; ctx.strokeStyle = 'rgba(0,0,0,0.6)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-22, -9); ctx.lineTo(6, -9); ctx.lineTo(6, -20); ctx.lineTo(28, 0); ctx.lineTo(6, 20); ctx.lineTo(6, 9); ctx.lineTo(-22, 9); ctx.closePath();
  ctx.fill(); ctx.shadowBlur = 0; ctx.stroke(); ctx.restore();
}

let blackCanvas = null;
function drawBlackout(ctx, g, L, radius, X, Y) {
  if (!blackCanvas || blackCanvas.width !== L.W || blackCanvas.height !== L.H) blackCanvas = mk(L.W, L.H);
  const b = blackCanvas.getContext('2d');
  b.globalCompositeOperation = 'source-over';
  b.clearRect(0, 0, L.W, L.H);
  b.fillStyle = 'rgba(4,4,14,0.95)'; b.fillRect(0, HUD_H, L.W, L.H - HUD_H);
  b.globalCompositeOperation = 'destination-out';
  for (const p of g.players) {
    if (p.fallT > 0) continue;
    const x = X(p.x), y = Y(p.y) - TS * 0.3;
    const gr = b.createRadialGradient(x, y, radius * TS * 0.45, x, y, radius * TS);
    gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    b.fillStyle = gr; circle(b, x, y, radius * TS); b.fill();
  }
  ctx.drawImage(blackCanvas, 0, 0);
}

// ------------------------------------------------------------------ HUD
function drawHud(ctx, g, view, L) {
  const gr = ctx.createLinearGradient(0, 0, 0, HUD_H);
  gr.addColorStop(0, 'rgba(10,12,22,0.55)'); gr.addColorStop(1, 'rgba(10,12,22,0)');
  ctx.fillStyle = gr; ctx.fillRect(0, 0, L.W, HUD_H);
  // 注文伝票（上）: 上端の残り時間ストリップ、左にキッチンタイマー、右に料理と材料、下はミシン目
  let x = 12;
  g.orders.forEach((o, idx) => {
    const r = RECIPES[o.rid];
    const n = r.need.length;
    const CL = 60;                                   // 左のタイマー欄の幅
    const cw = CL + Math.max(92, n * 34 + 14);
    const mid = CL + (cw - CL) / 2;
    const v = o.t / o.max, urgent = v < 0.25;
    const shake = urgent ? Math.sin(g.time * 30) * 1.5 : 0;
    const enter = Math.min(1, (o.max - o.t) * 3);       // 出てきたときに上から下りてくる
    const hh = HUD_H - 18;
    ctx.save(); ctx.translate(x + shake, 6 - (1 - enter) * 70);
    // 影と紙（下端はギザギザ）
    const paper = (dx, dy) => {
      ctx.beginPath(); ctx.moveTo(dx, dy + 6); ctx.quadraticCurveTo(dx, dy, dx + 6, dy); ctx.lineTo(dx + cw - 6, dy); ctx.quadraticCurveTo(dx + cw, dy, dx + cw, dy + 6);
      const z = 8, k = Math.round(cw / z);
      ctx.lineTo(dx + cw, dy + hh);
      for (let i = k; i >= 0; i--) ctx.lineTo(dx + (cw * i) / k, dy + hh + (i % 2 ? 0 : 4));
      ctx.closePath();
    };
    ctx.fillStyle = 'rgba(0,0,0,0.38)'; paper(3, 5); ctx.fill();
    const pg = ctx.createLinearGradient(0, 0, 0, hh); pg.addColorStop(0, '#fffdf6'); pg.addColorStop(1, '#f3ead6');
    ctx.fillStyle = pg; paper(0, 0); ctx.fill();
    ctx.save(); paper(0, 0); ctx.clip();
    // 上端の残り時間ストリップ（目盛りつき）
    ctx.fillStyle = 'rgba(40,30,20,0.18)'; ctx.fillRect(0, 0, cw, 10);
    ctx.fillStyle = urgent && Math.floor(g.time * 4) % 2 ? '#ff8f5a' : timerColor(v); ctx.fillRect(0, 0, cw * v, 10);
    ctx.fillStyle = 'rgba(255,255,255,0.35)'; ctx.fillRect(0, 1, cw * v, 2);
    ctx.fillStyle = 'rgba(255,253,246,0.9)'; for (let k = 1; k < 8; k++) ctx.fillRect((cw * k) / 8 - 1, 0, 2, 10);
    // タイマー欄
    ctx.fillStyle = urgent ? 'rgba(230,57,70,0.14)' : 'rgba(120,90,50,0.07)'; ctx.fillRect(0, 10, CL, hh);
    ctx.strokeStyle = 'rgba(120,90,50,0.28)'; ctx.setLineDash([3, 3]); ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(CL + 0.5, 14); ctx.lineTo(CL + 0.5, hh - 2); ctx.stroke(); ctx.setLineDash([]);
    // 料理名の帯
    ctx.fillStyle = urgent ? '#e63946' : '#3a86d9';
    ctx.fillRect(CL + 1, 10, cw - CL, 17);
    ctx.restore();
    ctx.fillStyle = '#fff'; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(r.name, mid, 19, cw - CL - 8);
    const sample = r.need.map((nn) => { const [id, state] = nn.split(':'); return { kind: 'ing', id, state }; });
    drawPlate(ctx, sample, mid, 42, 30);
    drawOrderClock(ctx, CL / 2, hh / 2 + 6, 22, v, o.t, g.time);
    r.need.forEach((nn, k) => {
      const [id, st] = nn.split(':');
      const ix = mid + (k - (n - 1) / 2) * 34, iy = 68;
      ctx.fillStyle = '#ffffff'; rr(ctx, ix - 15, iy - 11, 30, 22, 6); ctx.fill();
      ctx.strokeStyle = 'rgba(120,90,50,0.25)'; ctx.lineWidth = 1; ctx.stroke();
      drawIngredient(ctx, id, st, ix, iy, 20);
      const proc = st === 'cut' && INGREDIENTS[id].cut ? iconKnife : st === 'grilled' ? iconPan : st === 'boiled' ? iconPot : null;
      if (proc) { ctx.fillStyle = '#dfe8f1'; circle(ctx, ix + 12, iy + 9, 8); ctx.fill(); ctx.strokeStyle = 'rgba(60,70,90,0.35)'; ctx.lineWidth = 1; ctx.stroke(); proc(ctx, ix + 12, iy + 9, 13); }
    });
    ctx.restore();
    x += cw + 10;
  });

  // スコア（左下）
  const py = L.H - 68;
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; rr(ctx, 16, py + 4, 236, 56, 14); ctx.fill();
  ctx.fillStyle = 'rgba(20,24,40,0.88)'; rr(ctx, 12, py, 236, 56, 14); ctx.fill();
  ctx.fillStyle = '#b07a12'; circle(ctx, 44, py + 29, 22); ctx.fill();
  ball(ctx, 44, py + 27, 21, '#f6c443', 0.5);
  ctx.strokeStyle = 'rgba(150,95,10,0.6)'; ctx.lineWidth = 2; circle(ctx, 44, py + 27, 15); ctx.stroke();
  ctx.fillStyle = '#9a6400'; ctx.font = 'bold 18px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('★', 44, py + 28);
  ctx.font = 'bold 32px sans-serif'; ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(0,0,0,0.5)'; ctx.fillText(String(g.score), 74, py + 26);
  ctx.fillStyle = '#ffffff'; ctx.fillText(String(g.score), 73, py + 24);
  const th = g.thresholds(view.mode), stars = th.filter((v) => g.score >= v).length;
  ctx.font = '14px sans-serif'; ctx.fillStyle = '#ffd166'; ctx.fillText('★'.repeat(stars) + '☆'.repeat(3 - stars), 72, py + 44);
  ctx.font = '11px sans-serif'; ctx.fillStyle = '#aab'; ctx.fillText(th.join(' / '), 130, py + 45);
  if (g.combo > 1) { ctx.fillStyle = '#e63946'; rr(ctx, 180, py + 10, 60, 22, 11); ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'center'; ctx.fillText(`連続×${g.combo}`, 210, py + 21); }

  // 時計（右下）
  const left = Math.max(0, g.timeLimit - g.time);
  const tx = L.W - 212;
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; rr(ctx, tx + 4, py + 4, 200, 56, 14); ctx.fill();
  ctx.fillStyle = 'rgba(20,24,40,0.88)'; rr(ctx, tx, py, 200, 56, 14); ctx.fill();
  const hx = tx + 26, hy = py + 28, sand = g.s.infiniteTime ? 0.5 : left / g.timeLimit;
  ctx.fillStyle = '#c9a36a'; ctx.fillRect(hx - 11, hy - 19, 22, 4); ctx.fillRect(hx - 11, hy + 15, 22, 4);
  ctx.fillStyle = 'rgba(220,240,255,0.35)'; ctx.beginPath(); ctx.moveTo(hx - 9, hy - 15); ctx.lineTo(hx + 9, hy - 15); ctx.lineTo(hx + 2, hy); ctx.lineTo(hx + 9, hy + 15); ctx.lineTo(hx - 9, hy + 15); ctx.lineTo(hx - 2, hy); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.moveTo(hx - 9 * sand, hy - 15 * sand); ctx.lineTo(hx + 9 * sand, hy - 15 * sand); ctx.lineTo(hx, hy); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(hx - 9, hy + 15); ctx.lineTo(hx + 9, hy + 15); ctx.lineTo(hx, hy + 15 - 13 * (1 - sand)); ctx.closePath(); ctx.fill();
  const low = left < 20 && !g.s.infiniteTime;
  ctx.fillStyle = low && Math.floor(g.time * 4) % 2 ? '#ff6b6b' : '#fff'; ctx.font = 'bold 30px sans-serif'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle';
  const mm = Math.floor(left / 60), ss = Math.floor(left % 60).toString().padStart(2, '0');
  ctx.fillText(g.s.infiniteTime ? '∞' : `${mm}:${ss}`, tx + 186, py + 24);
  ctx.fillStyle = 'rgba(255,255,255,0.15)'; rr(ctx, tx + 50, py + 42, 136, 7, 3.5); ctx.fill();
  ctx.fillStyle = low ? '#ff6b6b' : '#f4a261'; rr(ctx, tx + 50, py + 42, Math.max(7, 136 * (g.s.infiniteTime ? 1 : left / g.timeLimit)), 7, 3.5); ctx.fill();
}

// 残り時間の色: 緑 → 黄 → 赤
function timerColor(v) { return v > 0.5 ? '#2fb67c' : v > 0.25 ? '#f2a43a' : '#e63946'; }

// 注文ごとのキッチンタイマー: 残り時間の扇形が針と一緒に減っていく。真ん中に残り秒数
function drawOrderClock(ctx, cx, cy, r, v, left, t) {
  const urgent = v < 0.25;
  ctx.save(); ctx.translate(cx, cy);
  if (urgent) { const k = 1 + 0.08 * Math.max(0, Math.sin(t * 12)); ctx.scale(k, k); ctx.rotate(Math.sin(t * 30) * 0.06); }
  // 上のつまみ（キッチンタイマーらしく）
  ctx.fillStyle = '#3b3f4a'; rr(ctx, -5, -r - 7, 10, 7, 2); ctx.fill();
  // 文字盤
  ctx.fillStyle = 'rgba(0,0,0,0.3)'; circle(ctx, 1, 2, r + 2); ctx.fill();
  ctx.fillStyle = '#3b3f4a'; circle(ctx, 0, 0, r + 3); ctx.fill();
  ctx.fillStyle = '#ffffff'; circle(ctx, 0, 0, r); ctx.fill();
  // 残り時間の扇形（12時の位置から時計回りに、針より先の部分）
  const a0 = -Math.PI / 2 + (1 - v) * Math.PI * 2, a1 = Math.PI * 1.5;
  ctx.fillStyle = timerColor(v);
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, r - 2, a0, a1); ctx.closePath(); ctx.fill();
  // 目盛り
  ctx.strokeStyle = 'rgba(40,44,60,0.55)'; ctx.lineWidth = 1.5;
  for (let k = 0; k < 12; k++) {
    const a = k * Math.PI / 6, l = k % 3 === 0 ? 5 : 3;
    ctx.beginPath(); ctx.moveTo(Math.cos(a) * (r - 1), Math.sin(a) * (r - 1)); ctx.lineTo(Math.cos(a) * (r - 1 - l), Math.sin(a) * (r - 1 - l)); ctx.stroke();
  }
  // 針
  ctx.strokeStyle = '#23263a'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a0) * (r - 3), Math.sin(a0) * (r - 3)); ctx.stroke();
  ctx.lineCap = 'butt';
  ctx.fillStyle = '#23263a'; circle(ctx, 0, 0, 3); ctx.fill();
  // 残り秒数
  ctx.font = 'bold 17px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.lineWidth = 4; ctx.lineJoin = 'round'; ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.strokeText(Math.ceil(left), 0, 1);
  ctx.fillStyle = '#23263a'; ctx.fillText(Math.ceil(left), 0, 1);
  ctx.restore();
}

function drawDebug(ctx, g) {
  const w = g.world;
  const lines = [`time ${g.time.toFixed(1)}  gimmick ${g.gtime.toFixed(1)}  ×${g.s.gimmickSpeedMul}`];
  w.platforms.forEach((p, i) => lines.push(`床${i}: off=(${(p.ox - p.rx).toFixed(2)},${(p.oy - p.ry).toFixed(2)}) ${p.moving ? '移動中' : `停止 残り${p.left?.toFixed(1)}s`}`));
  w.gimmicks.forEach((x) => lines.push(`${x.type}: ${x.state?.on ? 'ON' : 'off'} ${x.state?.warn ? '予告' : ''}`));
  lines.push(`注文間隔 ${g.orderInterval.toFixed(1)}s  次まで ${(g.orderInterval - g.orderT).toFixed(1)}s`);
  ctx.font = '12px monospace'; ctx.textAlign = 'left'; ctx.textBaseline = 'top';
  ctx.fillStyle = 'rgba(0,0,0,0.7)'; ctx.fillRect(4, HUD_H + 4, 330, lines.length * 15 + 8);
  ctx.fillStyle = '#7fff7f'; lines.forEach((l, i) => ctx.fillText(l, 10, HUD_H + 8 + i * 15));
}
