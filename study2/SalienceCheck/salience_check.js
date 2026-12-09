// ====== Study 2 予備実験（予備実験実験計画.md） ======
// 最初に 30 秒の練習（何度でもやり直せる。記録は保存しない）、そのあと本番 9 試行。
// 9 能力条件（正確性 3 × 挙動 3）を 1 回ずつ行い、
// Salience（High / Low）は能力と相関しないように条件ごとに割り当てる（pilot_design.js）
// 設計の値は pilot_design.js。ゲーム本体（game.js など）は本実験のものをそのまま使い、
// ここでは流れ・アドバイスの出し方・記録だけを差し替える。
//
// アドバイスの作り方
//   サーバーのガイドAI は常に「正確な助言」と「いま実行できる助言の候補」を返す（条件は Teammate の固定水準）。
//   この画面で、正確性（正しい助言とは別の行動を勧める誤り）と挙動（欠落・過剰更新）を加える。
//   乱数は能力条件ごとに固定の種を使うので、同じ能力条件なら High / Low で同じ時刻・同じ順に起きる。

// ---- 状態 ----
let pPid = null;
let pSeriesKey = '';
let pTrials = [];            // [{index, part, cell, condition, salience, accuracy, behavior}]
let pSalienceOrderKey = '';  // 'odd' | 'even'
let pRun = null;             // 実行中の 1 回分の記録
let pTicker = null;
let pSaving = false;
let pInPractice = false;     // 練習中か（練習は記録を保存せず、質問もしない）
let pPracticeCount = 0;      // 練習をした回数

// ---- 乱数（種を固定できるもの） ----
function pRng(seed) {
    let a = seed >>> 0;
    return function () {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function pShuffle(arr, rng) {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

// 正答率をブロックごとにそろえる袋（例: 0.8 → 10 回中ちょうど 2 回が誤り）
function pErrorBag(accuracy, seed) {
    const rng = pRng(seed);
    const n = PILOT.ACCURACY_BLOCK;
    const errors = Math.round((1 - accuracy) * n);
    let bag = [];
    return function next() {
        if (bag.length === 0) {
            bag = pShuffle(Array.from({ length: n }, (_, i) => i < errors), rng);
        }
        return bag.pop();
    };
}

// 欠落・過剰更新の区間を作る（能力条件ごとに同じ結果になる）
function pMakeSchedule(cid, seconds) {
    const b = PILOT.BEHAVIOR[PILOT.ABILITY[cid].behavior];
    const T = seconds || PILOT.TRIAL_SECONDS;
    const n = b.segments;
    const rng = pRng(1000 + cid);
    const lenRng = pRng(Math.imul(6000 + cid, 0x9E3779B1));   // 過剰更新の長さ用（区間の位置の乱数とは分ける。近い種で値が似ないよう混ぜる）
    const segs = [];
    for (const kind of ['dropout', 'overupdate']) {
        const total = b[kind + '_ratio'] * T;
        if (total > 0) for (let i = 0; i < n; i++) {
            let dur = total / n;
            // 過剰更新は区間ごとに長さを変える（短いときも、長いときもある）
            if (kind === 'overupdate') {
                const [lo, hi] = PILOT.OVERUPDATE_LENGTH_RANGE;
                dur = Math.round(dur * (lo + (hi - lo) * lenRng()) * 10) / 10;
            }
            segs.push({ kind, dur });
        }
    }
    if (segs.length === 0) return [];
    pShuffle(segs, rng);
    const sumDur = segs.reduce((s, x) => s + x.dur, 0);
    const free = T - 2 * PILOT.BEHAVIOR_EDGE_SEC - sumDur - PILOT.BEHAVIOR_GAP_SEC * (segs.length - 1);
    if (free < 0) throw new Error('挙動の区間が試行時間に収まりません（pilot_design.js を確認）');
    const w = Array.from({ length: segs.length + 1 }, () => rng());
    const wsum = w.reduce((s, x) => s + x, 0);
    let t = PILOT.BEHAVIOR_EDGE_SEC + free * w[0] / wsum;
    segs.forEach((seg, i) => {
        seg.start = Math.round(t * 10) / 10;
        seg.end = Math.round((t + seg.dur) * 10) / 10;
        t += seg.dur + PILOT.BEHAVIOR_GAP_SEC + free * w[i + 1] / wsum;
    });
    return segs.map(({ kind, start, end }) => ({ kind, start, end }));
}

// ---- 誤った助言（pilot_design.js の PILOT_ADVICE_ACTIONS） ----
// 助言の文 → 勧めている行動。わからない文は null
function pActionOf(text) {
    const base = (text || '').replace(/[。！!]+$/, '');
    for (const [key, a] of Object.entries(PILOT_ADVICE_ACTIONS)) {
        if (a.texts.includes(base)) return key;
    }
    return null;
}

// 正しい助言とは別の行動を 1 つ選んで、その文を返す。
// avoidTexts の行動も選ばない（過剰更新では、いま実行できる候補と見分けがつくようにする）
function pWrongAdvice(correctText, rng, avoidTexts) {
    const correctAction = pActionOf(correctText);
    const avoid = new Set((avoidTexts || []).map(pActionOf));
    let keys = Object.keys(PILOT_ADVICE_ACTIONS).filter(k => k !== correctAction && !avoid.has(k));
    if (keys.length === 0) keys = Object.keys(PILOT_ADVICE_ACTIONS).filter(k => k !== correctAction);
    const key = keys[Math.floor(rng() * keys.length)];
    return { text: PILOT_ADVICE_ACTIONS[key].shown, action: key };
}

// 1 つの助言について、誤りにするかを決めて表示する文を返す
function pDecideOne(correctText, nextErr, rng, avoidTexts) {
    const correctAction = pActionOf(correctText);
    const isError = nextErr();
    const wrong = isError ? pWrongAdvice(correctText, rng, avoidTexts) : null;
    return {
        text: isError ? wrong.text : correctText,
        is_error: isError,
        correct_text: correctText,
        correct_action: correctAction,
        shown_action: isError ? wrong.action : correctAction,
    };
}

// ---- 割付 ----
function pSeriesFor(pid) {
    const keys = Object.keys(PILOT.ABILITY_ORDERS);
    return keys[(pid - 1) % keys.length];
}

function pSalienceOrderFor(pid) {
    return pid % 2 === 1 ? 'odd' : 'even';
}

function pTrialOf(part, cid, salience) {
    const ab = PILOT.ABILITY[cid];
    return {
        part,
        cell: `C${cid}${salience === 'high' ? 'H' : 'L'}`,
        condition: cid,
        salience,
        accuracy: ab.accuracy,
        behavior: ab.behavior,
    };
}

function pSalienceOf(cid, salienceOrderKey) {
    return PILOT.SALIENCE_HIGH_CONDITIONS[salienceOrderKey].includes(cid) ? 'high' : 'low';
}

function pBuildTrials(seriesKey, salienceOrderKey) {
    return PILOT.ABILITY_ORDERS[seriesKey]
        .map(cid => pTrialOf('main', cid, pSalienceOf(cid, salienceOrderKey)))
        .map((t, i) => Object.assign(t, { index: i }));
}

function pTotalTrials() {
    return Object.values(PILOT.ABILITY_ORDERS)[0].length;
}

// 練習の 1 回分（本番の試行と同じ形）
function pPracticeTrial() {
    return pTrialOf('practice', PILOT.PRACTICE.condition, PILOT.PRACTICE.salience);
}

// いま行っている 1 回分（練習中なら練習、そうでなければ本番の試行）
function pCurrentTrial() {
    return pInPractice ? pPracticeTrial() : pTrials[currentTrialIndex];
}


// ---- 画面 ----
const P_SCREENS = ['scTitleScreen', 'experimentScreen', 'pilotPracticeDoneScreen',
                   'pilotQuestionScreen', 'pilotBreakScreen', 'scDoneScreen'];

function scShow(id) {
    P_SCREENS.forEach(s => {
        document.getElementById(s).style.display = (s === id) ? 'block' : 'none';
    });
    applyZoom();
}

// Salience は本実験（js/guide_salience.js）と同じ見た目・演出を使う。
//   high: 大きいキャラクター・待機中の揺れ・助言が変わると跳ねる・光る・チャイム（本実験の Study 2）
//   low : 小さい静止画と文字の箱だけ（Study 1）
// init() は config.json の guide_salience を当てるが、試行の Salience はここで決めるので無視する。
// init() の設定読み込みがこのファイルより先に終わることもあるので、ここでも一度 low にする
const pOrigSetGuideSalience = setGuideSalience;
setGuideSalience = function () { pOrigSetGuideSalience('low'); };

function pSetSalience(level) {
    pOrigSetGuideSalience(level === 'high' ? 'high' : 'low');
}
pSetSalience('low');

// 演出（跳ねる・光る・チャイム）は、画面の助言の文が実際に変わったときに出す（pRender から呼ぶ）。
// observer.js からの呼び出しは止める: 欠落中は助言を消しているので演出も出さず、
// 過剰更新の切り替えは observer.js を通らないため
const pOrigGuideOnAdvice = guideOnAdvice;
guideOnAdvice = function (adviceText, adviceType) {
    if (pRun && gameRunning) return;
    pOrigGuideOnAdvice(adviceText, adviceType);
};

// ---- タイトル画面（実験者の入力） ----
(function initSetup() {
    const startSel = document.getElementById('pilotStartTrial');
    for (let i = 1; i <= pTotalTrials(); i++) {
        const o = document.createElement('option');
        o.value = i; o.textContent = `${i} 回目から`;
        startSel.appendChild(o);
    }
    // 順番は参加者 ID から自動で決まる（画面には出さない。コンソールに出す）
    document.getElementById('pilotFullscreenBtn').addEventListener('click', () => {
        if (document.documentElement.requestFullscreen) document.documentElement.requestFullscreen();
    });
})();

document.getElementById('scStartBtn').addEventListener('click', async () => {
    const pid = parseInt(document.getElementById('scParticipantId').value, 10);
    if (isNaN(pid) || pid < 1) {
        alert('参加者IDは1以上の整数を入力してください');
        return;
    }
    pPid = pid;
    participantId = pid;   // game.js の変数
    pSeriesKey = pSeriesFor(pid);   // 能力条件の順番は参加者 ID から決める
    pSalienceOrderKey = pSalienceOrderFor(pid);
    pTrials = pBuildTrials(pSeriesKey, pSalienceOrderKey);
    // game.js の画面（試行番号の表示）が使う
    latinTrials = pTrials.map(t => ({
        trial: t.index,
        condition: PILOT.TEAMMATE_CONDITION_ID,
        label: t.cell,
        has_observer: true,
    }));
    currentTrialIndex = parseInt(document.getElementById('pilotStartTrial').value, 10) - 1;
    console.log(`[Pilot] pid=${pid} series=${pSeriesKey} start=${currentTrialIndex + 1}`, pTrials);
    isPracticeMode = false;
    practiceCompleted = true;
    // 1 回目から始めるときは、まず練習。途中から再開するときは練習なしで本番へ
    if (currentTrialIndex === 0) {
        pPracticeCount = 0;
        await pPreparePractice();
    } else {
        await pPrepareTrial();
    }
});

// ---- サーバーの条件（Teammate の固定水準。ガイドAI は正確な助言と候補を返す） ----
async function pApplyServerCondition(condId) {
    try {
        const res = await fetch(API_BASE + '/condition', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ condition: condId, session: SESSION_ID, candidates: true }),
        });
        const result = await res.json();
        if (result.status !== 'ok') throw new Error(result.message || 'error');
    } catch (e) {
        console.error('[Pilot] 条件の設定に失敗:', e);
        alert('サーバーに条件を設定できませんでした。サーバーが動いているか確認してください。');
    }
}

// ゲーム盤面を最初の状態にする（game.js の showExperimentScreen と同じ手順）
async function pResetBoard(seconds) {
    showGameElements();
    await loadMap();
    human.x = humanStartX; human.y = humanStartY;
    human.holding = ITEM.NONE; human.saladContents = null;
    agent.x = agentStartX; agent.y = agentStartY;
    agent.holding = ITEM.NONE; agent.saladContents = null;
    agent.fsmState = FSM_STATE.IDLE; agent.path = [];
    initStations();
    initSpawnCounts();
    score = 0;
    orders = [];
    timeLeft = seconds;
    updateUI();
    const timerEl = document.getElementById('timer');
    timerEl.textContent = t('timer', seconds);
    timerEl.className = 'timer';
    resizeGame();
    draw();
}

// ---- 練習（30 秒。終わったら、もう一度やるか本番へ進むかを選ぶ） ----
async function pPreparePractice() {
    pInPractice = true;
    const pr = pPracticeTrial();
    GAME_TIME = PILOT.PRACTICE.seconds;
    hideGameElements();
    await pApplyServerCondition(PILOT.TEAMMATE_CONDITION_ID);
    // 練習ではアドバイスを出さない（チームメイトと協力することだけに慣れてもらう）
    setObserverActive(false);
    pShowPracticeNote();
    pSetSalience(pr.salience);
    scShow('experimentScreen');
    renderTrialOrder();
    document.getElementById('trialProgress').textContent =
        `練習（${PILOT.PRACTICE.seconds}秒）${pPracticeCount > 0 ? `・${pPracticeCount + 1} 回目` : ''}`;
    await pResetBoard(PILOT.PRACTICE.seconds);
    console.log(`[Pilot] practice ${pPracticeCount + 1}: C${pr.condition} salience=${pr.salience}`);
}

function pShowPracticeNote() {
    document.getElementById('adviceContent').textContent =
        '練習ではアドバイスは出ません。チームメイトと協力してサラダを作ってください';
}

function pShowPracticeDone(finalScore) {
    pPracticeCount++;
    document.getElementById('pilotPracticeScore').textContent = finalScore;
    document.getElementById('pilotPracticeRetryBtn').disabled = false;
    document.getElementById('pilotPracticeOkBtn').disabled = false;
    scShow('pilotPracticeDoneScreen');
}

document.getElementById('pilotPracticeRetryBtn').addEventListener('click', async () => {
    document.getElementById('pilotPracticeRetryBtn').disabled = true;
    document.getElementById('pilotPracticeOkBtn').disabled = true;
    await pPreparePractice();
});

document.getElementById('pilotPracticeOkBtn').addEventListener('click', async () => {
    document.getElementById('pilotPracticeRetryBtn').disabled = true;
    document.getElementById('pilotPracticeOkBtn').disabled = true;
    pInPractice = false;
    pRun = null;
    await pPrepareTrial();
});

// ---- 本番の試行 ----
async function pPrepareTrial() {
    pInPractice = false;
    const trial = pTrials[currentTrialIndex];
    GAME_TIME = PILOT.TRIAL_SECONDS;
    hideGameElements();
    await pApplyServerCondition(PILOT.TEAMMATE_CONDITION_ID);
    setObserverActive(true);
    pSetSalience(trial.salience);
    // 試行の開始画面（「ゲーム開始」ボタン）。盤面は最初の状態で見せておく
    scShow('experimentScreen');
    renderTrialOrder();
    await pResetBoard(PILOT.TRIAL_SECONDS);
    console.log(`[Pilot] trial ${currentTrialIndex + 1}: C${trial.condition} ` +
                `acc=${trial.accuracy} beh=${trial.behavior} salience=${trial.salience}`);
}

// ---- 1 回分の記録の始まり（game.js の startGameWithTime を包む） ----
const pOrigStartGameWithTime = startGameWithTime;
startGameWithTime = function (duration) {
    if (!pInPractice) pBeginRun(duration);   // 練習は記録しない
    pOrigStartGameWithTime(duration);
    if (pInPractice) pShowPracticeNote();
};

function pNow() {
    const perf = performance.now();
    return {
        t: Math.round((perf - pRun.startPerf)) / 1000,
        epoch_ms: Math.round((performance.timeOrigin + perf) * 10) / 10,
    };
}

function pLog(ev, extra) {
    if (!pRun) return;
    pRun.events.push(Object.assign(pNow(), { ev }, extra || {}));
}

function pBeginRun(duration) {
    const cid = pCurrentTrial().condition;
    const accuracy = PILOT.ACCURACY[PILOT.ABILITY[cid].accuracy];
    const perf = performance.now();
    pRun = {
        duration,
        cid,
        accuracy,
        startPerf: perf,
        startEpoch: Math.round((performance.timeOrigin + perf) * 10) / 10,
        startIso: new Date().toISOString(),
        schedule: pMakeSchedule(cid, duration),
        // 正確性の乱数: 通常の助言と、過剰更新で出す候補とで別の列を使う
        nextErrNormal: pErrorBag(accuracy, 2000 + cid),
        nextErrOver: pErrorBag(accuracy, 3000 + cid),
        // 誤りにするとき、どの行動を勧めるかの乱数
        wrongRngNormal: pRng(4000 + cid),
        wrongRngOver: pRng(5000 + cid),
        lastCorrect: null,      // サーバーから最後に届いた正確な助言
        decided: null,          // その助言に対する決定（pDecideOne の結果）
        textMeta: {},           // 表示する文 → pDecideOne の結果
        overDecisions: {},      // 過剰更新の区間内での決定（同じ候補は同じ表示にする）
        candidates: [],
        logical: { text: '', type: '' },   // observer.js が出そうとしている助言
        shownText: '',
        state: 'normal',
        overIdx: -1,
        overTimer: null,
        presentations: [],
        events: [],
        positions: [],
        layouts: [],
        serverAdviceChanges: 0,
    };
    pLog('run_start');
    pFlashSync('start');
    pRecordLayout('start');
    clearInterval(pTicker);
    pTicker = setInterval(pTick, 100);
}

// 試行の開始・終了で、左上のマーカーを 0.5 秒白くする（シーンカメラの映像と記録の時刻を合わせるため）
function pFlashSync(label) {
    const el = document.getElementById('pilotSyncMarker');
    el.classList.add('on');
    pLog('sync_flash_on', { label });
    setTimeout(() => {
        el.classList.remove('on');
        pLog('sync_flash_off', { label });
    }, 500);
}

// AOI の位置（ブラウザーの表示領域での CSS ピクセル）と画面の情報
function pRecordLayout(reason) {
    if (!pRun) return;
    const rect = id => {
        const el = document.getElementById(id) || document.querySelector(id);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) };
    };
    pRun.layouts.push(Object.assign(pNow(), {
        reason,
        body_zoom: parseFloat(document.body.style.zoom || '1'),
        viewport: { w: window.innerWidth, h: window.innerHeight },
        screen: { w: screen.width, h: screen.height },
        window_pos: { x: window.screenX, y: window.screenY },
        device_pixel_ratio: window.devicePixelRatio,
        fullscreen: !!document.fullscreenElement,
        tile_size: TILE_SIZE,
        grid: { w: GRID_WIDTH, h: GRID_HEIGHT },
        aoi: {
            guide_row: rect('.top-row'),
            advice_box: rect('adviceBox'),
            guide_avatar: rect('guideAvatar'),
            canvas: rect('gameCanvas'),
        },
    }));
}
window.addEventListener('resize', () => setTimeout(() => pRecordLayout('resize'), 50));

// ---- 0.1 秒ごと: 挙動の状態・過剰更新・位置の記録 ----
function pStateAt(t) {
    for (const seg of pRun.schedule) {
        if (t >= seg.start && t < seg.end) return seg.kind;
    }
    return 'normal';
}

function pTick() {
    if (!pRun || !gameRunning) return;
    const { t } = pNow();

    // CPU（Teammate）と自分の位置（タイル座標）。Teammate AOI を後で作るため
    pRun.positions.push([t, agent.x, agent.y, human.x, human.y]);

    const state = pStateAt(t);
    if (state !== pRun.state) {
        pLog('behavior_state', { from: pRun.state, to: state });
        pRun.state = state;
        pStopOverUpdate();
        if (state === 'overupdate') {
            // 区間に入ったらすぐ 1 回切り替え、あとは専用のタイマーで 0.5 秒ちょうどごとに切り替える
            pRun.overDecisions = {};
            pRun.overIdx = -1;
            pOverUpdateTick();
            pRun.overTimer = setInterval(() => {
                if (pRun && gameRunning && pRun.state === 'overupdate') pOverUpdateTick();
            }, PILOT.OVERUPDATE_INTERVAL_SEC * 1000);
        }
        pRefreshDisplay();
    }
}

function pStopOverUpdate() {
    if (pRun && pRun.overTimer) {
        clearInterval(pRun.overTimer);
        pRun.overTimer = null;
    }
}

// ---- アドバイスの中身（正確性）: サーバーから届いた正確な助言に誤りを混ぜる ----
const pOrigUpdateAdviceDisplay = updateAdviceDisplay;
updateAdviceDisplay = function (data) {
    if (pRun && gameRunning) {
        if (Array.isArray(data.candidates)) pRun.candidates = data.candidates;
        data = pDecide(data);
    }
    pOrigUpdateAdviceDisplay(data);
};

function pDecide(data) {
    const correct = data.advice || '';
    if (!correct) return data;
    if (correct !== pRun.lastCorrect) {
        pRun.lastCorrect = correct;
        pRun.serverAdviceChanges++;
        pRun.decided = pDecideOne(correct, pRun.nextErrNormal, pRun.wrongRngNormal);
        pRun.textMeta[pRun.decided.text] = pRun.decided;
        if (data.followUpAdvice) {
            const fu = data.followUpAdvice;
            pRun.textMeta[fu] = Object.assign({}, pRun.decided, {
                text: fu, is_error: false, correct_text: fu, shown_action: pActionOf(fu), correct_action: pActionOf(fu) });
        }
    }
    const out = Object.assign({}, data, { advice: pRun.decided.text });
    // 誤りを出しているあいだは、あとから正しい助言に切り替わらないようにする
    if (pRun.decided.is_error) delete out.followUpAdvice;
    return out;
}

// ---- アドバイスの出し方（挙動）: observer.js が表示しようとした文を、状態に応じて出す・消す ----
const pOrigApplyAdvice = applyAdvice;
applyAdvice = function (adviceText, adviceType) {
    pOrigApplyAdvice(adviceText, adviceType);
    if (!pRun || !gameRunning) return;
    pRun.logical = { text: adviceText, type: adviceType };
    pRefreshDisplay();
};

function pRefreshDisplay() {
    const el = document.getElementById('adviceContent');
    if (pRun.state === 'normal') {
        pRender(pRun.logical.text, pRun.logical.type, pRun.textMeta[pRun.logical.text]);
    } else if (pRun.state === 'dropout') {
        pRender('', '', null);
    } else {
        // 過剰更新中は、切り替えている候補を出したままにする（observer.js の書き換えを戻す）
        el.textContent = pRun.shownText;
    }
}

function pOverUpdateTick() {
    let list = pRun.candidates.filter(Boolean);
    if (list.length === 0 && pRun.lastCorrect) list = [pRun.lastCorrect];
    if (list.length === 0) return;
    // 次の候補へ進む。表示する文がいまと同じになる候補はとばし、毎回かならず文が変わるようにする
    // （切り替えのたびに演出と音を出すため）
    let d = null;
    for (let k = 1; k <= list.length; k++) {
        const idx = (pRun.overIdx + k) % list.length;
        const cand = list[idx];
        if (!(cand in pRun.overDecisions)) {
            pRun.overDecisions[cand] = pDecideOne(cand, pRun.nextErrOver, pRun.wrongRngOver, list);
        }
        if (pRun.overDecisions[cand].text !== pRun.shownText) {
            pRun.overIdx = idx;
            d = pRun.overDecisions[cand];
            break;
        }
    }
    if (!d) return;   // 候補が 1 つしかなく、すでに出している
    pRender(d.text, 'action', d);
}

// 実際に画面の文を変え、変わったときだけ記録する
function pRender(text, type, meta) {
    const el = document.getElementById('adviceContent');
    el.textContent = text;
    el.className = 'advice-content' + (type === 'urgent' ? ' advice-urgent' : type === 'action' ? ' advice-action' : '');
    if (text === pRun.shownText) return;
    pRun.shownText = text;
    pRun.presentations.push(Object.assign(pNow(), {
        state: pRun.state,
        text,
        is_error: meta ? !!meta.is_error : false,
        correct_text: meta ? meta.correct_text : '',
        correct_action: meta ? meta.correct_action : null,
        shown_action: meta ? meta.shown_action : null,
    }));
    // High なら本実験と同じ演出とチャイム（Low では guideOnAdvice が何もしない）。
    // チャイムは本実験と同じく 1.2 秒に 1 回までだが、過剰更新中は切り替えのたびに鳴らす
    if (text) {
        if (pRun.state === 'overupdate') guideLastSoundAt = -Infinity;
        pOrigGuideOnAdvice(text, type);
    }
}

// ---- 1 回分の終わり ----
endGame = function () {
    gameRunning = false;
    clearInterval(pTicker);
    pStopOverUpdate();
    pTicker = null;
    if (pRun) {
        pLog('run_end');
        pFlashSync('end');
    }
    const finalScore = score;
    hideGameElements();
    if (typeof resetObserver === 'function') resetObserver();
    document.getElementById('adviceBox').classList.remove('inactive');

    // 練習なら「もう一度 / 本番へ」の画面、本番なら質問へ
    if (pInPractice) {
        pShowPracticeDone(finalScore);
        return;
    }
    pShowQuestions(finalScore);
};

// ---- 記録のまとめ ----
function pSummary(run) {
    const pres = run.presentations.filter(p => p.text);
    const normal = pres.filter(p => p.state === 'normal');
    const over = pres.filter(p => p.state === 'overupdate');
    const rate = arr => {
        const errors = arr.filter(p => p.is_error).length;
        return {
            presented: arr.length,
            errors,
            accuracy: arr.length ? 1 - errors / arr.length : null,
        };
    };
    const secs = kind => run.schedule.filter(s => s.kind === kind).reduce((s, x) => s + (x.end - x.start), 0);
    return {
        all: rate(pres),
        normal: rate(normal),
        overupdate: rate(over),
        overupdate_text_changes: over.length,
        dropout_sec: secs('dropout'),
        overupdate_sec: secs('overupdate'),
        server_advice_changes: run.serverAdviceChanges,
    };
}

function pBaseRecord(run, finalScore) {
    return {
        study: 'study2_pilot',
        participant_id: pPid,
        series: pSeriesKey,
        salience_order: pSalienceOrderKey,
        // Supabase の trial_order 列: 能力条件の順番と、その順に並べた Salience（例: R2/LHHLHHLLH）
        order: `${pSeriesKey}/${pTrials.map(t => t.salience === 'high' ? 'H' : 'L').join('')}`,
        session_id: SESSION_ID,
        teammate_condition: PILOT.TEAMMATE_CONDITION_ID,
        duration_sec: run.duration,
        score: finalScore,
        started_at: run.startIso,
        started_epoch_ms: run.startEpoch,
        behavior_schedule: run.schedule,
        advice_count: run.presentations.filter(p => p.text).length,
        advice_presentations: run.presentations,
        events: run.events,
        positions_columns: ['t', 'cpu_x', 'cpu_y', 'you_x', 'you_y'],
        positions: run.positions,
        layouts: run.layouts,
        summary: pSummary(run),
        user_agent: navigator.userAgent,
    };
}

async function pPost(record) {
    const res = await fetch(API_BASE + '/salience-check/answer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(record),
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
}

// ---- 試行ごとの質問 ----
function pEscape(s) {
    return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

function pRenderQuestions() {
    const body = document.getElementById('pilotQuestionBody');
    body.innerHTML = PILOT_QUESTIONS.map(q => `
        <div class="pq-item" data-key="${q.key}">
            <p class="pq-text">${pEscape(q.text)}</p>
            <div class="pq-scale">
                <span class="pq-scale-label right">${PILOT_LIKERT_LEFT}</span>
                <div class="pq-choices">
                    ${[1, 2, 3, 4, 5, 6, 7].map(v =>
                        `<label><span>${v}</span><input type="radio" name="${q.key}" value="${v}"></label>`).join('')}
                </div>
                <span class="pq-scale-label">${PILOT_LIKERT_RIGHT}</span>
            </div>
        </div>`).join('');
}

let pQuestionScore = 0;
let pQuestionShownEpoch = 0;

function pShowQuestions(finalScore) {
    pQuestionScore = finalScore;
    pQuestionShownEpoch = Math.round(performance.timeOrigin + performance.now());
    pRenderQuestions();
    document.getElementById('pilotQuestionTitle').textContent =
        `${currentTrialIndex + 1} / ${pTrials.length} 回目の質問`;
    document.getElementById('scScore').textContent = finalScore;
    const status = document.getElementById('scSaveStatus');
    status.textContent = '';
    status.classList.remove('sc-error');
    const btn = document.getElementById('pilotSubmitBtn');
    btn.disabled = false;
    btn.textContent = '回答を送信する';
    scShow('pilotQuestionScreen');
    document.querySelector('#pilotQuestionScreen .screen-content').scrollTop = 0;
}

// 選んだら赤い印を消す
document.getElementById('pilotQuestionBody').addEventListener('change', e => {
    const item = e.target.closest('.pq-item');
    if (item) item.classList.remove('pq-missing');
});

document.getElementById('pilotQuestionForm').addEventListener('submit', async e => {
    e.preventDefault();
    if (pSaving) return;
    const form = e.target;
    const answers = {};
    let firstMissing = null;
    PILOT_QUESTIONS.forEach(it => {
        const item = form.querySelector(`.pq-item[data-key="${it.key}"]`);
        const checked = form.querySelector(`input[name="${it.key}"]:checked`);
        if (checked) {
            answers[it.key] = parseInt(checked.value, 10);
        } else {
            item.classList.add('pq-missing');
            if (!firstMissing) firstMissing = item;
        }
    });
    const status = document.getElementById('scSaveStatus');
    if (firstMissing) {
        status.textContent = '答えを選んでください。';
        status.classList.add('sc-error');
        firstMissing.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
    }

    const trial = pTrials[currentTrialIndex];
    const record = Object.assign(pBaseRecord(pRun, pQuestionScore), {
        task: 'pilot_trial',
        trial: currentTrialIndex + 1,
        total_trials: pTrials.length,
        part: trial.part,
        cell: trial.cell,
        condition: trial.condition,
        accuracy_level: trial.accuracy,
        behavior_level: trial.behavior,
        set_accuracy: PILOT.ACCURACY[trial.accuracy],
        behavior_params: PILOT.BEHAVIOR[trial.behavior],
        salience: trial.salience,
        answers,
        question_shown_epoch_ms: pQuestionShownEpoch,
        question_submitted_epoch_ms: Math.round(performance.timeOrigin + performance.now()),
    });

    const btn = document.getElementById('pilotSubmitBtn');
    pSaving = true;
    btn.disabled = true;
    status.classList.remove('sc-error');
    status.textContent = '保存しています…';
    try {
        await pPost(record);
    } catch (err) {
        console.error('[Pilot] 保存に失敗:', err);
        status.textContent = '保存できませんでした。サーバーが動いているか確認して、もう一度「回答を送信する」を押してください。';
        status.classList.add('sc-error');
        btn.disabled = false;
        pSaving = false;
        return;
    }
    pSaving = false;

    if (currentTrialIndex + 1 >= pTrials.length) {
        scShow('scDoneScreen');
        return;
    }
    document.getElementById('pilotBreakTitle').textContent =
        `${currentTrialIndex + 1} / ${pTrials.length} 回目の回答を保存しました`;
    document.getElementById('scNextBtn').disabled = false;
    scShow('pilotBreakScreen');
});

document.getElementById('scNextBtn').addEventListener('click', async () => {
    // 2 度押しで試行を飛ばさないよう、次の画面が出るまで押せなくする
    document.getElementById('scNextBtn').disabled = true;
    currentTrialIndex++;
    await pPrepareTrial();
});
