// 起動・画面遷移・ループ
import { Game, DT, DEFAULT_SETTINGS } from './game.js';
import { STAGES, stageById } from './data/stages.js';
import { RECIPES } from './data/recipes.js';
import { render, loadImages, layout, onEvent } from './render.js';
import { Input, KEYS_HELP } from './input.js';
import { Sfx } from './sfx.js';
import { advise, adviseSelect, adviseResult, stageTip } from './advisor.js';
import { TeammateAI, AI_PRESETS } from './agent.js';
import { RobotLink, makeSchedule } from './robot.js';

const $ = (s) => document.querySelector(s);
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* 保存できなくても遊べる */ } },
};

const SLIDERS = [
  ['timeMul', '制限時間', 0.5, 2, 0.1],
  ['orderIntervalMul', '注文の間隔', 0.4, 2, 0.1],
  ['orderTimeMul', '注文の制限時間', 0.4, 2, 0.1],
  ['gimmickSpeedMul', 'ギミックの速さ', 0.25, 2.5, 0.05],
  ['cookTimeMul', '調理時間', 0.4, 2, 0.1],
  ['moveSpeedMul', '移動速度', 0.6, 1.6, 0.05],
  ['thresholdMul', '星のしきい値', 0.5, 1.5, 0.05],
];
const PRESETS = {
  やさしい: { timeMul: 1.2, orderIntervalMul: 1.3, orderTimeMul: 1.4, gimmickSpeedMul: 0.7, cookTimeMul: 0.8, moveSpeedMul: 1.1, thresholdMul: 0.8 },
  ふつう: { ...DEFAULT_SETTINGS },
  むずかしい: { timeMul: 1, orderIntervalMul: 0.75, orderTimeMul: 0.75, gimmickSpeedMul: 1.4, cookTimeMul: 1.15, moveSpeedMul: 1, thresholdMul: 1.2 },
};

const state = {
  settings: { ...DEFAULT_SETTINGS, ...store.get('kr.settings', {}) },
  mode: store.get('kr.mode', 1),
  best: store.get('kr.best', {}),
  flat: store.get('kr.flat', false),
  aiLevel: store.get('kr.aiLevel', 'high'),   // mode 3（1人＋AI）での teammate AI の能力
  ai: null,
  game: null, stage: null, active: 0, paused: false, debug: false, acc: 0, last: 0, ended: false,
};
// ------------------------------------------------------------------ アドバイスAI（画面上部・全画面共通）
const advisor = {
  slots: [...document.querySelectorAll('.advisor-slot')],
  shown: [null, null],   // { text, type, pri, at }
  t: 0,
  off: store.get('kr.advisorOff', false),
  set(i, a, who = '') {
    const el = this.slots[i];
    el.hidden = false;
    const cur = this.shown[i];
    if (cur && cur.text === a.text && cur.type === a.type) return;
    el.className = 'advisor-slot ' + a.type;
    void el.offsetWidth; el.classList.add('fresh');
    el.querySelector('.who').textContent = who;
    el.querySelector('.msg').textContent = a.text;
    this.shown[i] = { ...a, at: performance.now() };
  },
  hide(i) { this.slots[i].hidden = true; this.shown[i] = null; },
  // ゲーム中: チラつかないよう、表示から1.5秒は「より優先度の高い助言」以外で差し替えない
  offer(i, a, who) {
    if (i === 0 && performance.now() < (this.lockUntil ?? 0)) return;   // ロボットと同時に出した助言は3秒固定
    const cur = this.shown[i];
    const age = cur ? performance.now() - cur.at : Infinity;
    if (!cur || age > 1500 || (a.pri ?? 0) > (cur.pri ?? 0) + 5 || (a.type === 'urgent' && cur.type !== 'urgent')) this.set(i, a, who);
  },
  apply() {
    document.body.classList.toggle('advisor-off', this.off);
    $('#advisor-toggle').textContent = this.off ? 'H 表示する' : 'H 隠す';
  },
};
$('#advisor-toggle').onclick = (e) => { advisor.off = !advisor.off; store.set('kr.advisorOff', advisor.off); advisor.apply(); e.currentTarget.blur(); fit(); };
window.addEventListener('keydown', (e) => { if (e.code === 'KeyH' && !e.repeat && !(e.target instanceof HTMLInputElement)) $('#advisor-toggle').click(); });
advisor.apply();

// アドバイス枠は、選択画面ではヘッダーの下、ゲーム中はゲーム画面の真上に置く（ref と同じ位置）
function placeAdvisor() {
  const row = $('#advice-row');
  if (state.game) $('#play').insertBefore(row, $('.stagewrap'));
  else $('#select').insertBefore(row, $('#select .layout'));
}

function adviseNow() {
  const g = state.game;
  if (!g) { advisor.set(0, adviseSelect(STAGES, state.best, state.mode)); advisor.hide(1); return; }
  if (state.ended) { advisor.set(0, adviseResult(g, state.mode)); advisor.hide(1); return; }
  if (state.paused) { advisor.set(0, { text: '一時停止中です。P で再開します', type: 'info', pri: 0 }); advisor.hide(1); return; }
  if (state.mode === 3) {
    const a = advise(g, 0, { mode: 2 });
    advisor.offer(0, { ...a, text: a.text.replaceAll('相方', 'AI') }, ''); advisor.hide(1);
  } else if (state.mode === 1) {
    advisor.offer(0, advise(g, state.active, { mode: 1 }), state.active ? '2P' : '1P'); advisor.hide(1);
  } else {
    advisor.offer(0, advise(g, 0, { mode: 2 }), '1P');
    advisor.offer(1, advise(g, 1, { mode: 2 }), '2P');
  }
}

const input = new Input();
const sfx = new Sfx();
sfx.muted = store.get('kr.muted', true);   // 効果音は初期状態で消音（M で切り替え、設定は保存）
const canvas = $('#game');
const ctx = canvas.getContext('2d');

// ------------------------------------------------------------------ ひょっこりシェフ（物理ロボット）
// ?robot=1 … 高 salience（予定時刻に助言を出し、ロボットも出す）
// ?robot=0 … 低 salience（同じ時刻に同じ助言を出すが、ロボットは出さない）
// ?seed=123 … ポップ予定表の乱数シード（参加者ごとに固定したいとき）
const robot = {
  link: new RobotLink(),
  cond: null, sched: [], next: 0, seed: 0, ui: null,
  log(e) { state.game?.log.push({ t: +(state.game.time.toFixed(2)), kind: 'robot', ...e }); },
  setupUI() {
    const box = document.createElement('span');
    box.className = 'robot-ui';
    box.innerHTML = `<b>ロボット${this.cond === 1 ? '（高: 出す）' : '（低: 出さない）'}</b>
      <button class="ghost" id="robot-connect">接続</button>
      <button class="ghost" id="robot-test">テスト</button>
      <span id="robot-status">未接続</span>`;
    $('#play .bar').insertBefore(box, $('#btn-restart'));
    $('#robot-connect').onclick = async (e) => {
      e.currentTarget.blur();
      if (await this.link.connect()) setTimeout(() => this.link.enable(this.cond === 1), 2000);
    };
    $('#robot-test').onclick = (e) => { e.currentTarget.blur(); this.link.test(); };
    this.ui = box;
    this.link.onStatus = (st) => {
      $('#robot-status').textContent = { connected: '接続中', error: '切断・エラー', unsupported: 'このブラウザは非対応（Chrome / Edge を使う）', none: '未接続' }[st] ?? st;
      $('#robot-status').className = st === 'connected' ? 'ok' : 'ng';
    };
    this.link.onStatus(this.link.status);
    this.link.onLine = (m) => {
      if (m.type === 'sync') { $('#robot-status').textContent = '接続中（時刻合わせ済み）'; return; }
      if (['ack', 'up', 'down', 'suppressed'].includes(m.type)) this.log({ ev: m.type, id: m.id, arduinoMs: m.ms, pcMs: +m.pc.toFixed(1) });
    };
  },
  start(g) {
    if (this.cond == null) return;
    this.sched = makeSchedule(this.seed, g.timeLimit);
    this.next = 0;
    g.robotCond = this.cond;
    this.log({ ev: 'schedule', cond: this.cond, seed: this.seed, times: this.sched });
    if (this.link.connected) this.link.ping();
  },
  // ループの中で呼ぶ。予定時刻を過ぎたら、助言を出し（両条件）、高条件ならロボットも出す
  tick(g) {
    if (this.cond == null) return;
    while (this.next < this.sched.length && g.time >= this.sched[this.next]) {
      const id = ++this.next;
      const a = advise(g, 0, { mode: 2 });
      const text = state.mode === 3 ? a.text.replaceAll('相方', 'AI') : a.text;
      advisor.shown[0] = null;
      advisor.set(0, { ...a, text }, '');
      advisor.lockUntil = performance.now() + 3000;
      const pcMs = +performance.now().toFixed(1);
      if (this.cond === 1) {
        const sent = this.link.connected;
        if (sent) this.link.pop(id, 3000);
        this.log({ ev: sent ? 'pop_sent' : 'pop_not_connected', id, pcMs, text });
      } else {
        this.log({ ev: 'pop_suppressed', id, pcMs, text });
      }
    }
  },
};

// ------------------------------------------------------------------ ステージ選択
const GIMMICK_TAGS = (s) => {
  const tags = [];
  if (s.platforms?.length) tags.push(s.platforms.some((p) => p.style === 'floe') ? '流氷' : s.platforms.some((p) => p.under === ' ') ? '動く台' : '動く床');
  for (const g of s.gimmicks ?? []) tags.push(g.type === 'bridge' && g.lever ? 'レバー' : { bridge: '沈む橋', rotator: '回転台', tilt: '傾く床', blackout: '停電', traffic: '車' }[g.type]);
  if (s.script?.length) tags.push('途中で厨房が変わる');
  if (s.map.includes('>') || s.map.includes('<') || s.map.includes('^') || s.map.includes('v')) tags.push('コンベア');
  if (s.map.includes('_')) tags.push('すべる床');
  if (/[1-9]/.test(s.map)) tags.push('ワープ');
  if (s.dirtyPlates) tags.push('汚れた皿');
  return [...new Set(tags)];
};

function renderSelect() {
  const grid = $('#stages');
  grid.innerHTML = '';
  let world = null;
  for (const s of STAGES) {
    if (s.world !== world) {
      world = s.world;
      const h = document.createElement('h3');
      h.className = 'world';
      h.textContent = { 1: 'World 1 基本', 2: 'World 2 動く会場', 3: 'World 3 流れる会場', 4: 'World 4 揺れる会場', 5: 'World 5 総合', R: 'R 研究用（人間×AIの信頼）', EX: 'EX 確認用' }[world];
      grid.appendChild(h);
    }
    const best = state.best[s.id + ':' + state.mode];
    const g = new Game(s, state.settings);
    const th = g.thresholds(state.mode);
    const stars = best ? th.filter((v) => best >= v).length : 0;
    const card = document.createElement('button');
    card.className = 'card';
    card.innerHTML = `
      <div class="card-top"><span class="sid">${s.id}</span><span class="stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</span></div>
      <div class="name">${s.name}</div>
      <div class="tags">${GIMMICK_TAGS(s).map((t) => `<span class="tag">${t}</span>`).join('')}</div>
      <div class="note">${s.note}</div>
      <div class="meta">${Math.round(g.timeLimit)}秒 ・ 注文${g.orderInterval.toFixed(0)}秒ごと ・ ${Object.keys(s.recipes).map((r) => RECIPES[r].name).join('、')}</div>
      <div class="meta">★ ${th.join(' / ')}　ベスト ${best ?? '-'}</div>`;
    card.onclick = () => startStage(s.id);
    grid.appendChild(card);
  }
}

function renderSettings() {
  const box = $('#sliders');
  box.innerHTML = '';
  for (const [key, label, min, max, step] of SLIDERS) {
    const row = document.createElement('label');
    row.className = 'slider';
    row.innerHTML = `<span>${label}</span><input type="range" min="${min}" max="${max}" step="${step}" value="${state.settings[key]}"><output>×${(+state.settings[key]).toFixed(2)}</output>`;
    const inp = row.querySelector('input'), out = row.querySelector('output');
    inp.oninput = () => { state.settings[key] = +inp.value; out.textContent = '×' + (+inp.value).toFixed(2); saveSettings(); };
    box.appendChild(row);
  }
  const dp = document.createElement('label');
  dp.className = 'slider';
  dp.innerHTML = `<span>汚れた皿</span><select><option value="stage">ステージ通り</option><option value="on">常にあり</option><option value="off">なし</option></select><output></output>`;
  dp.querySelector('select').value = state.settings.dirtyPlates;
  dp.querySelector('select').onchange = (e) => { state.settings.dirtyPlates = e.target.value; saveSettings(); };
  box.appendChild(dp);
  const inf = document.createElement('label');
  inf.className = 'slider';
  inf.innerHTML = `<span>時間無制限</span><input type="checkbox" ${state.settings.infiniteTime ? 'checked' : ''}><output></output>`;
  inf.querySelector('input').onchange = (e) => { state.settings.infiniteTime = e.target.checked; saveSettings(); };
  box.appendChild(inf);

  const pre = $('#presets');
  pre.innerHTML = '';
  for (const [name, v] of Object.entries(PRESETS)) {
    const b = document.createElement('button');
    b.textContent = name;
    b.onclick = () => { state.settings = { ...state.settings, ...v }; saveSettings(); renderSettings(); };
    pre.appendChild(b);
  }
  document.querySelectorAll('input[name=mode]').forEach((r) => {
    r.checked = +r.value === state.mode;
    r.onchange = () => { state.mode = +r.value; store.set('kr.mode', state.mode); syncAiSelect(); renderSelect(); adviseNow(); };
  });
  const sel = $('#ai-level');
  sel.value = state.aiLevel;
  sel.onchange = () => { state.aiLevel = sel.value; store.set('kr.aiLevel', state.aiLevel); };
  syncAiSelect();
}
function syncAiSelect() { $('.ai-level').hidden = state.mode !== 3; }
function saveSettings() { store.set('kr.settings', state.settings); renderSelect(); }

// ------------------------------------------------------------------ ゲーム
function startStage(id) {
  const stage = stageById(id);
  state.stage = stage;
  state.game = new Game(stage, state.settings, { seed: Date.now() & 0xffff });
  state.ai = state.mode === 3 ? new TeammateAI(1, state.aiLevel, Date.now() & 0xffff) : null;
  state.game.aiLevel = state.ai ? state.aiLevel : null;   // ログ用（画面には出さない）
  robot.start(state.game);
  state.active = 0; state.paused = false; state.ended = false; state.acc = 0;
  document.activeElement?.blur(); // ボタンにフォーカスが残ると Space / Enter で押されてしまう
  const L = layout(state.game.world);
  canvas.width = L.W; canvas.height = L.H;
  $('#select').hidden = true; $('#play').hidden = false; $('#result').hidden = true;
  placeAdvisor();
  $('#stage-title').textContent = `${stage.id} ${stage.name}`;
  $('#stage-note').textContent = stage.note;
  advisor.shown = [null, null]; advisor.hide(1);
  advisor.set(0, { text: `${stage.id}「${stage.name}」。${stageTip(stage)}`, type: 'info', pri: 0 });
  advisor.t = -2.5; // 最初の説明を少し見せてから盤面の助言へ
  $('#keys').innerHTML = state.mode === 3
    ? `<b>あなた（1P）</b>：${KEYS_HELP.p1}<br>（矢印＋Enter でも可）　ピンクのシェフは teammate AI です`
    : state.mode === 1
    ? `<b>1人で確認</b>：${KEYS_HELP.p1}<br>（矢印＋Enter でも可）　<b>Tab</b> 操作するシェフを交代`
    : `<b>1P</b>：${KEYS_HELP.p1}<br><b>2P</b>：${KEYS_HELP.p2}`;
  fit();
}

function toSelect() {
  state.game = null;
  $('#select').hidden = false; $('#play').hidden = true; $('#result').hidden = true;
  placeAdvisor();
  renderSelect();
  adviseNow();
}

// 研究用ステージ: 依存行動の集計を結果画面に出す
function researchTable(g) {
  const r = g.researchSummary?.();
  if (!r) return '';
  const pct = (v) => (v == null ? '-' : Math.round(v * 100) + '%');
  return `<h3 class="research-h">行動ログ（1P）</h3><table>
      <tr><td>AIに渡した回数</td><td>${r.handoffs}</td></tr>
      <tr><td>チームの配膳口で配膳</td><td>${r.teamServes}</td></tr>
      <tr><td>自分で運んで配膳</td><td>${r.selfServes}</td></tr>
      <tr><td>AIへの依存率</td><td>${pct(r.reliance)}</td></tr>
      ${g.robotCond != null ? `<tr><td>ロボット条件</td><td>${g.robotCond === 1 ? '高（出す）' : '低（出さない）'}</td></tr>
      <tr><td>予定時刻の助言</td><td>${r.log.filter((e) => e.kind === 'robot' && /^pop_/.test(e.ev)).length} 回</td></tr>` : ''}
    </table>
    <button class="ghost" id="btn-savelog">ログを保存（JSON）</button>`;
}

function endStage() {
  const g = state.game;
  state.ended = true;
  const key = state.stage.id + ':' + state.mode;
  if (!(state.best[key] >= g.score)) { state.best[key] = g.score; store.set('kr.best', state.best); }
  const th = g.thresholds(state.mode), stars = g.starsFor(g.score, state.mode);
  $('#result').hidden = false;
  $('#result-body').innerHTML = `
    <div class="big-stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</div>
    <div class="big-score">${g.score} 点</div>
    <table>
      <tr><td>配膳した数</td><td>${g.stats.served}</td></tr>
      <tr><td>時間切れの注文</td><td>${g.stats.failed}</td></tr>
      <tr><td>間違った料理</td><td>${g.stats.wrong}</td></tr>
      <tr><td>チップ合計</td><td>${g.stats.tips}</td></tr>
      <tr><td>星のしきい値</td><td>${th.join(' / ')}</td></tr>
    </table>${researchTable(g)}`;
  const idx = STAGES.findIndex((s) => s.id === state.stage.id);
  $('#btn-next').hidden = idx >= STAGES.length - 1;
  const save = $('#btn-savelog');
  if (save) save.onclick = () => {
    const data = { savedAt: new Date().toISOString(), stage: state.stage.id, mode: state.mode, score: g.score, stats: g.stats,
      robotCond: g.robotCond ?? null, robotSeed: robot.cond != null ? robot.seed : null, summary: g.researchSummary() };
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url; a.download = `log_${state.stage.id}_${Date.now()}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  sfx.play('end');
  adviseNow();
}

input.onKey = (e) => {
  if (!state.game) return;
  if (e.code === 'Escape') { toSelect(); return; }
  if (e.code === 'KeyR' && !e.ctrlKey) { startStage(state.stage.id); return; }
  if (state.ended) { if (e.code === 'Enter' || e.code === 'Space') startStage(state.stage.id); return; }
  if (e.code === 'KeyP') { state.paused = !state.paused; adviseNow(); }
  if (e.code === 'F2') { state.debug = !state.debug; e.preventDefault(); }
  if (e.code === 'Tab' && state.mode === 1) state.active = 1 - state.active;
  if (e.code === 'KeyM') { sfx.muted = !sfx.muted; store.set('kr.muted', sfx.muted); }
  if (e.code === 'KeyV') { state.flat = !state.flat; store.set('kr.flat', state.flat); }
};

function loop(now) {
  requestAnimationFrame(loop);
  const g = state.game;
  if (!g) { state.last = now; return; }
  let elapsed = Math.min(0.1, (now - state.last) / 1000 || 0);
  state.last = now;
  if (!state.paused && !state.ended) {
    state.acc += elapsed;
    while (state.acc >= DT) {
      const inp = input.frame(state.mode === 3 ? 1 : state.mode, state.mode === 3 ? 0 : state.active);
      if (state.ai) inp[1] = state.ai.step(g);
      g.step(inp);
      robot.tick(g);
      state.acc -= DT;
      for (const ev of g.events) { sfx.play(ev.type); onEvent(g, ev); }
      g.events.length = 0;
      if (g.over) { endStage(); break; }
    }
  } else input.frame(state.mode === 3 ? 1 : state.mode, state.active);
  advisor.t += elapsed;
  if (advisor.t >= 0.25 && !state.ended && !state.paused) { advisor.t = 0; adviseNow(); }
  render(ctx, g, { mode: state.mode, ai: !!state.ai, active: state.active, paused: state.paused, debug: state.debug, flat: state.flat });
}

function fit() {
  if (!state.game) return;
  const maxW = window.innerWidth - 24, maxH = window.innerHeight - 150 - ($('#advice-row').offsetHeight || 0);
  const scale = Math.min(maxW / canvas.width, maxH / canvas.height, 1.4);
  canvas.style.width = Math.floor(canvas.width * scale) + 'px';
  canvas.style.height = Math.floor(canvas.height * scale) + 'px';
}
window.addEventListener('resize', fit);

$('#btn-retry').onclick = () => startStage(state.stage.id);
$('#btn-next').onclick = () => { const i = STAGES.findIndex((s) => s.id === state.stage.id); startStage(STAGES[i + 1].id); };
$('#btn-select').onclick = toSelect;
$('#btn-back').onclick = toSelect;
$('#btn-restart').onclick = () => startStage(state.stage.id);
$('#btn-reset').onclick = () => { state.settings = { ...DEFAULT_SETTINGS }; saveSettings(); renderSettings(); };

await loadImages();
renderSettings();
renderSelect();
placeAdvisor();
adviseNow();
// ?stage=2-1 で直接開始（確認用）
const q = new URLSearchParams(location.search);
// ?ai=high / ?ai=low で「AIと協力」モードとAIの能力を指定（実験用）
if (q.get('ai') && AI_PRESETS[q.get('ai')]) { state.mode = 3; state.aiLevel = q.get('ai'); }
if (q.get('robot') === '1' || q.get('robot') === '0') {
  robot.cond = +q.get('robot');
  robot.seed = q.get('seed') ? +q.get('seed') : (Date.now() & 0xffff);
  robot.setupUI();
}
if (q.get('stage') && stageById(q.get('stage'))) startStage(q.get('stage'));
if (q.get('demo') && state.game) {
  // 見た目の確認用: 調理中の設備や持ち物をあらかじめ置く
  const g = state.game, all = g.world.allTiles();
  const grill = all.find((t) => t.type === 'grill'), pot = all.find((t) => t.type === 'pot');
  if (grill) g.addToCook(grill, { kind: 'ing', id: 'meat', state: 'cut', prog: 0 });
  if (pot) for (let i = 0; i < 2; i++) g.addToCook(pot, { kind: 'ing', id: 'onion', state: 'cut', prog: 0 });
  const counters = all.filter((t) => t.type === 'counter' && !t.item);
  if (counters[2]) counters[2].item = { kind: 'plate', contents: [{ kind: 'ing', id: 'bread', state: 'raw' }, { kind: 'ing', id: 'meat', state: 'grilled' }, { kind: 'ing', id: 'cheese', state: 'cut' }] };
  if (counters[5]) counters[5].item = { kind: 'ing', id: 'fish', state: 'raw', prog: 0 };
  const board = all.find((t) => t.type === 'board');
  if (board) board.item = { kind: 'ing', id: 'tomato', state: 'raw', prog: 0.5 };
  g.players[0].holding = { kind: 'ing', id: 'cucumber', state: 'raw', prog: 0 };
  g.players[1].face = [0, -1]; // 上向きで持つ見た目の確認
  g.players[1].holding = { kind: 'plate', contents: [{ kind: 'ing', id: 'tomato', state: 'cut' }, { kind: 'ing', id: 'lettuce', state: 'cut' }] };
}
if (q.get('t')) { const g = state.game; for (let i = 0; i < +q.get('t') * 60; i++) g.step([]); g.events.length = 0; advisor.t = 1; }
requestAnimationFrame(loop);
