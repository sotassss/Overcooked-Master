// アドバイスAI（ref の Observer AI を参考にした、ルールベースの助言）
// 盤面を見て、そのシェフがいま一番やるべきことを1つ返す。DOM に依存しない（node のテストからも使う）。
// 返り値: { text, type }  type = 'urgent'（赤: すぐ動く）/ 'action'（青: 次の一手）/ 'info'（灰: 状況の説明）
import { T } from './world.js';
import { INGREDIENTS, COOK } from './data/ingredients.js';
import { RECIPES, matchRecipe, isPartialOf } from './data/recipes.js';
import { canPlate } from './game.js';

const STATE_JP = { raw: '', cut: '切った', grilled: '焼いた', boiled: '煮た', burnt: '焦げた' };
const nameOf = (id) => INGREDIENTS[id].name;
const label = (id, state) => (STATE_JP[state] ?? '') + nameOf(id);
const needLabel = (n) => { const [id, st] = n.split(':'); return label(id, st); };
const STATION_JP = { board: 'まな板', grill: 'フライパン', pot: '鍋', serve: '配膳口', plates: '皿置き場', sink: 'シンク', trash: 'ゴミ箱', dirty: '返却口' };

const A = (text, type = 'action', pri = 0) => ({ text, type, pri });

// ---------------------------------------------------------------- 盤面の下調べ
// プレイヤーの位置から歩いて手が届く設備（奈落と固いタイルは通れない。ワープはつながる）
function reachableFrom(g, p) {
  const w = g.world;
  const start = w.tileAt(p.x, p.y);
  const seen = new Set(), stations = new Set();
  if (!start || w.isSolid(start) || start.type === T.VOID) return stations;
  const q = [[Math.floor(p.x), Math.floor(p.y)]]; seen.add(start);
  while (q.length) {
    const [x, y] = q.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = w.tileAt(x + dx + 0.5, y + dy + 0.5);
      if (!n || seen.has(n)) continue;
      seen.add(n);
      if (w.isSolid(n)) { stations.add(n); continue; }
      if (n.type === T.VOID) continue;
      q.push([x + dx, y + dy]);
      if (n.type === T.WARP) {
        const o = w.allTiles().find((z) => z.type === T.WARP && z.warp === n.warp && z !== n);
        if (o && !seen.has(o)) { const [ox, oy] = w.tilePos(o); seen.add(o); q.push([Math.round(ox), Math.round(oy)]); }
      }
    }
  }
  return stations;
}
const has = (set, pred) => { for (const t of set) if (pred(t)) return true; return false; };

// 注文の材料のうち、まだ誰も用意していないもの（古い注文から）
function missingForOrders(g) {
  const w = g.world;
  // 用意済み・用意中の材料（持ち物、台の上、皿の上、鍋の中）
  const pool = [];
  const addItem = (it) => {
    if (!it) return;
    if (it.kind === 'ing') pool.push(it);
    if (it.kind === 'plate') pool.push(...it.contents);
  };
  for (const p of g.players) addItem(p.holding);
  for (const t of w.allTiles()) { addItem(t.item); if (t.cook) pool.push(...t.cook.contents.filter((c) => c.state !== 'burnt')); }
  for (const fi of g.floorItems) addItem(fi.item);
  for (const pr of g.projectiles) addItem(pr.item);
  const left = [...pool];
  const out = [];
  for (const o of g.orders) {
    for (const n of RECIPES[o.rid].need) {
      const [id] = n.split(':');
      const i = left.findIndex((x) => x.id === id);
      if (i >= 0) left.splice(i, 1); else out.push({ id, need: n, order: o });
    }
  }
  return out;
}

// 食材 it を注文の状態 target にするための次の作業
function nextStepFor(it, target) {
  const d = INGREDIENTS[it.id];
  if (it.state === target) return 'plate';
  if (it.state === 'burnt') return 'trash';
  if (target === 'grilled' && it.state === d.grill) return 'grill';
  if (target === 'boiled' && it.state === d.boil) return 'pot';
  if (it.state === 'raw' && d.cut) return 'board';
  return 'trash';
}

// その食材を使う一番古い注文の状態
function targetStateFor(g, id) {
  for (const o of g.orders) for (const n of RECIPES[o.rid].need) { const [i, st] = n.split(':'); if (i === id) return { state: st, order: o }; }
  return null;
}

// ---------------------------------------------------------------- 本体
export function advise(g, idx, { mode = 2 } = {}) {
  const p = g.players[idx];
  const w = g.world;
  const mate = g.players[1 - idx];
  const cands = [];
  const reach = reachableFrom(g, p);
  const canReach = (type, pred = () => true) => has(reach, (t) => t.type === type && pred(t));
  const handOff = mode === 1 ? 'カウンターに置いて、Tab で相方に切り替えましょう' : 'カウンターに置くか Q で投げて相方に渡しましょう';
  const h = p.holding;

  // ---- 落ちている
  if (p.fallT > 0) return A(`落ちてしまいました。${Math.ceil(p.fallT)}秒で戻ります。持っていた物は元の場所に戻ります`, 'info');
  if (p.stunT > 0) return A('車にはねられました。道路は信号が点滅したら渡らないように', 'info');

  // ---- 足もとが危ない（最優先）
  const here = w.tileAt(p.x, p.y);
  if (here?.bridge && here.bridgeWarn) cands.push(A(`この橋はあと${Math.ceil(here.bridgeLeft)}秒で沈みます！渡りきりましょう`, 'urgent', 100));
  if (w.scriptWarn?.cells.some(([x, y]) => x === Math.floor(p.x) && y === Math.floor(p.y)) && w.tileAt(p.x, p.y)?.type !== T.WALL) {
    cands.push(A(`足もとが${Math.ceil(w.scriptWarn.left)}秒後に崩れます！赤い場所から離れましょう`, 'urgent', 100));
  }
  if (here?.plat && here.plat.warn && !here.plat.moving) cands.push(A('乗っている床がまもなく動きます。降りるか、動きに備えましょう', 'urgent', 60));

  // ---- 火事
  const fires = w.allTiles().filter((t) => t.fire);
  if (fires.length) {
    if (h?.kind === 'ext') cands.push(A('火に向かって E を長押しして消火しましょう', 'urgent', 95));
    else if (!mate?.holding || mate.holding.kind !== 'ext') cands.push(A('火事です！赤い消火器を取って消しましょう', 'urgent', 90));
  } else if (h?.kind === 'ext') cands.push(A('火は消えました。消火器はカウンターに置いておきましょう', 'action', 20));

  // ---- 焦げそう
  for (const t of w.allTiles()) {
    if (!(t.type === T.POT || t.type === T.GRILL) || !t.cook.done || t.cook.burnt || !t.cook.contents.length) continue;
    const v = t.cook.burnT / (COOK.burn * g.cookMul);
    if (v > 0.25 && reach.has(t)) {
      const what = label(t.cook.contents[0].id, t.cook.contents[0].state);
      const how = h?.kind === 'plate' ? 'その皿に盛りましょう' : t.cook.contents.length === 1 && !h ? '取り出すか、皿を持って盛りましょう' : '皿を持って盛りに行きましょう';
      cands.push(A(`${STATION_JP[t.type]}の${what}が焦げそう！${how}`, 'urgent', 80 + v * 10));
    }
    if (t.cook.burnt && !t.fire) cands.push(A(`${STATION_JP[t.type]}が焦げました。中身を取り出してゴミ箱へ。放っておくと火事になります`, 'urgent', 85));
  }

  // ---- 注文の時間切れ
  const late = g.orders.find((o) => o.t < Math.min(15, o.max * 0.2));
  if (late) cands.push(A(`「${RECIPES[late.rid].name}」があと${Math.ceil(late.t)}秒で時間切れ。先に仕上げましょう`, 'urgent', 50));

  // ---- 持っている物で決まること
  if (h?.kind === 'plate') {
    const rid = h.contents.length ? matchRecipe(h.contents) : null;
    if (rid && g.orders.some((o) => o.rid === rid)) {
      if (canReach(T.SERVE)) cands.push(A(`「${RECIPES[rid].name}」の完成！配膳口へ運びましょう`, 'urgent', 70));
      else cands.push(A(`「${RECIPES[rid].name}」の完成！配膳口は向こう側です。${handOff}`, 'urgent', 70));
    } else if (h.contents.length) {
      const target = g.orders.find((o) => isPartialOf(h.contents, o.rid));
      if (!target) cands.push(A('皿の中身がどの注文にも合いません。ゴミ箱で中身を捨てましょう', 'action', 40));
      else {
        const need = [...RECIPES[target.rid].need];
        for (const c of h.contents) need.splice(need.indexOf(`${c.id}:${c.state}`), 1);
        const ready = readyFor(g, need, reach);
        cands.push(A(`「${RECIPES[target.rid].name}」まであと ${need.map(needLabel).join('・')}。${ready ?? '用意できたら盛りましょう'}`, 'action', 35));
      }
    } else {
      const ready = readyFor(g, g.orders.flatMap((o) => RECIPES[o.rid].need), reach);
      cands.push(A(ready ?? '空の皿です。カウンターに置いて、材料をその上に集めましょう', 'action', 30));
    }
  } else if (h?.kind === 'dirty') {
    cands.push(A(canReach(T.SINK) ? '汚れた皿をシンクに入れて、E 長押しで洗いましょう' : `シンクは向こう側です。${handOff}`, 'action', 45));
  } else if (h?.kind === 'ing') {
    const tg = targetStateFor(g, h.id);
    const step = tg ? nextStepFor(h, tg.state) : 'trash';
    const what = label(h.id, h.state);
    const where = { board: T.BOARD, grill: T.GRILL, pot: T.POT }[step];
    if (!tg) cands.push(A(`${what}は今の注文には使いません。ゴミ箱に捨てるか、台に置いておきましょう`, 'info', 25));
    else if (step === 'trash') cands.push(A(`${what}は使えません。ゴミ箱へ捨てましょう`, 'action', 40));
    else if (step === 'plate') {
      const plateOn = has(reach, (t) => t.item?.kind === 'plate');
      cands.push(A(plateOn ? `${what}をカウンターの皿に盛りましょう` : `${what}はこのまま盛れます。皿の上に置きましょう`, 'action', 35));
    } else if (!canReach(where)) {
      cands.push(A(`${STATION_JP[step]}は向こう側です。${what}を${handOff}`, 'action', 38));
    } else {
      const verb = { board: `まな板に置いて E 長押しで切りましょう`, grill: `フライパンで焼きましょう（放っておくと焦げます）`, pot: `鍋に入れて煮ましょう` }[step];
      cands.push(A(`${what}は${verb}`, 'action', 35));
    }
  } else if (!h) {
    // まな板の上に切りかけ
    const board = [...reach].find((t) => t.type === T.BOARD && t.item?.kind === 'ing' && t.item.state === 'raw' && INGREDIENTS[t.item.id].cut);
    if (board && !g.players.some((q) => q !== p && q.chopping > 0 && q.target?.tile === board)) {
      cands.push(A(`まな板の${nameOf(board.item.id)}を E 長押しで切りましょう`, 'action', 33));
    }
    // 皿が足りない
    const plates = w.findTiles(T.PLATES);
    if (g.dirtyOn && plates.every((t) => t.plates === 0)) {
      const sink = w.findTiles(T.SINK)[0];
      if (sink?.clean > 0) cands.push(A('洗った皿がシンクにあります。取り出して使いましょう', 'action', 42));
      else if (sink?.dirty > 0 && reach.has(sink)) cands.push(A('皿がありません！シンクで E 長押しして皿を洗いましょう', 'urgent', 55));
      else if (w.findTiles(T.DIRTY).some((t) => t.dirty > 0)) cands.push(A('皿がありません！返却口の汚れた皿をシンクへ運びましょう', 'urgent', 55));
    }
    // 調理済みを盛る皿が要る
    const done = w.allTiles().find((t) => t.cook?.done && !t.cook.burnt && t.cook.contents.length && reach.has(t));
    if (done && !g.players.some((q) => q.holding?.kind === 'plate')) {
      cands.push(A(`${STATION_JP[done.type]}の${label(done.cook.contents[0].id, done.cook.contents[0].state)}ができました。皿を取って盛りましょう`, 'action', 45));
    }
    // 相方と分担して、足りない材料を取りに行く
    const miss = missingForOrders(g);
    const mateIng = mate?.holding?.kind === 'ing' ? mate.holding.id : null;
    // 2人とも手が空いているときは、2P が 1P と別の材料を担当する（同じ物を取りに行かない）
    let mateChoice = null;
    if (mode === 2 && idx === 1 && mate && !mate.holding && mate.fallT <= 0) {
      const mateReach = reachableFrom(g, mate);
      mateChoice = miss.find((m) => has(mateReach, (t) => t.type === T.CRATE && t.ing === m.id)) ?? null;
    }
    const mine = miss.find((m) => m !== mateChoice && m.id !== mateIng && canReach(T.CRATE, (t) => t.ing === m.id));
    if (mine) {
      const recipe = RECIPES[mine.order.rid].name;
      const busy = mateIng ?? mateChoice?.id;
      const share = busy ? `相方は${nameOf(busy)}を担当。あなたは` : '';
      cands.push(A(`${share}「${recipe}」の${nameOf(mine.id)}を箱から取りましょう`, 'action', 30));
    } else if (miss.length) {
      const m = miss.find((x) => x !== mateChoice) ?? miss[0];
      const far = !canReach(T.CRATE, (t) => t.ing === m.id);
      if (far) cands.push(A(`${mode === 1 ? nameOf(m.id) + 'の箱' : '材料の箱'}は向こう側です。${mode === 1 ? 'Tab で相方に切り替えて取りましょう' : '相方が投げた材料を受け取って調理しましょう'}`, 'info', 22));
      else cands.push(A(`相方が${nameOf(m.id)}を取りに行きます。あなたは皿を用意しておきましょう`, 'info', 22));
    } else if (g.orders.length) {
      cands.push(A('今の注文の材料はそろっています。盛り付けと配膳を手伝いましょう', 'info', 15));
    }
  }

  // ---- ギミックのコツ（ほかに言うことがないとき）
  if (has(reach, (t) => t.type === T.LEVER) && w.gimmicks.some((x) => x.lever)) cands.push(A('黄色いレバーを Space で引くと橋が入れ替わります。相方が橋の上にいないか確認を', 'info', 5));
  if (w.scriptWarn) cands.push(A(`${w.scriptWarn.msg}（あと${Math.ceil(w.scriptWarn.left)}秒）。赤い場所に物や人を置かないように`, 'urgent', 58));
  if (w.blackout?.warn) cands.push(A('まもなく停電します。設備の位置を覚えておきましょう', 'info', 18));
  if (w.tilt?.warn) cands.push(A('床が傾きます。手すりのない端から離れましょう', 'info', 18));

  cands.sort((a, b) => b.pri - a.pri);
  return cands[0] ?? A('注文を見て、材料を箱から取りましょう', 'info', 0);
}

// 皿に盛れるものがどこかにあれば、その案内文
function readyFor(g, needs, reach) {
  for (const n of needs) {
    const [id, st] = n.split(':');
    for (const t of reach) {
      if (t.item?.kind === 'ing' && t.item.id === id && t.item.state === st && canPlate(t.item)) return `カウンターの${label(id, st)}を盛りましょう`;
      if (t.cook?.done && !t.cook.burnt && t.cook.contents[0]?.id === id && t.cook.contents[0].state === st) return `${STATION_JP[t.type]}の${label(id, st)}を盛りましょう`;
    }
  }
  return null;
}

// ---------------------------------------------------------------- ゲーム以外の画面
export function adviseSelect(stages, best, mode) {
  const next = stages.find((s) => s.world !== 'EX' && best[s.id + ':' + mode] == null);
  if (!next) return A('全ステージを遊びました。星3つを目指すか、むずかしさ調整で倍率を上げてみましょう', 'info');
  const tip = stageTip(next);
  return A(`次は ${next.id}「${next.name}」がおすすめ。${tip}`, 'action');
}

export function stageTip(s) {
  if (s.script?.length) return '途中で厨房の形が変わります。赤く点滅した場所からは離れましょう';
  if (s.gimmicks?.some((g) => g.lever)) return 'レバーで橋を入れ替えて渡ります';
  if (s.gimmicks?.some((g) => g.type === 'bridge')) return '橋は沈む3秒前から秒読みが出ます';
  if (s.gimmicks?.some((g) => g.type === 'traffic')) return '信号が点滅したら車が来ます';
  if (s.gimmicks?.some((g) => g.type === 'blackout')) return '停電中は自分の周りしか見えません';
  if (s.gimmicks?.some((g) => g.type === 'tilt')) return '床が傾く向きの矢印を見て端から離れましょう';
  if (s.gimmicks?.some((g) => g.type === 'rotator')) return '回転台に置いた物は反対側へ届きます';
  if (s.platforms?.length) return '動く床は黄色い点線と矢印が出たら動きます';
  if (/[1-9]/.test(s.map)) return '同じ数字のワープ床どうしがつながっています';
  if (/[<>^v]/.test(s.map)) return 'ベルトに置くと隣の部屋へ運ばれます';
  if (s.map.includes('_')) return '氷の上は急に止まれません';
  if (s.dirtyPlates) return '配膳した皿は汚れて戻ってきます。シンクで洗いましょう';
  if (s.map.includes('g') || s.map.includes('s')) return '焼く・煮るは放っておくと焦げて火事になります';
  return '箱から取る → まな板で切る → 皿に盛る → 配膳口、の順です';
}

export function adviseResult(g, nPlayers) {
  const th = g.thresholds(nPlayers), stars = g.starsFor(g.score, nPlayers);
  const s = g.stats;
  if (stars === 3) return A('星3つ！見事です。次のステージに進みましょう', 'info');
  const short = th[stars] - g.score;
  if (s.wrong > 0) return A(`注文にない料理を${s.wrong}回出しました。皿の中身は吹き出しで確認できます。星${stars + 1}まであと${short}点`, 'action');
  if (s.failed > s.served) return A(`時間切れが${s.failed}件。左端の古い注文から順に作るとコンボのチップが増えます。星${stars + 1}まであと${short}点`, 'action');
  if (s.served === 0) return A('まだ配膳できていません。まずは一番簡単な注文を1つ仕上げてみましょう', 'action');
  return A(`星${stars + 1}まであと${short}点。待ち時間に次の材料を切っておくと速くなります`, 'action');
}
