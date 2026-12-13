// ====== Study 2 本実験: ガイドAI（アドバイスAI）の能力 ======
// 予備実験（../SalienceCheck/）で能力評価の差が最も大きかった 2 条件を使う（docs/研究計画.md）。
//   high = 予備実験の C1: 正確性 100%・挙動 High（欠落・過剰更新なし）
//   low  = 予備実験の C9: 正確性 60%・挙動 Low（欠落・過剰更新を試行時間のそれぞれ 10%、2 区間ずつ）
// 作り方は予備実験（SalienceCheck/salience_check.js）と同じ。
//   サーバーのガイドAI は常に「正確な助言」と「いま実行できる助言の候補」を返す（condition.json の observer_accuracy は high）。
//   この画面で、正確性（正しい助言とは別の行動を勧める誤り）と挙動（欠落・過剰更新）を加える。
//   乱数の種は能力ごとに固定する（予備実験の C1・C9 と同じ種）。同じ能力なら、Task AI の能力や
//   サリエンスが違っても、欠落・過剰更新は同じ時刻に起き、誤りも同じ順に起きる。
// 練習（isPracticeMode）では何もしない。本番の試行だけ、game.js の applyTrialCondition が guideAbilityPrepare を呼ぶ。
// 試行の記録（助言の提示記録・欠落と過剰更新の区間・実際の正答率）は sessionStorage に置き、
// アンケート（questionnaire.js）が回答と一緒に送る（raw.guide_log）。

const GUIDE_ABILITY = {
    // seed は予備実験の能力条件の番号（C1・C9）。乱数の種をそろえるため
    high: { seed: 1, accuracy: 1.0, dropout_ratio: 0,    overupdate_ratio: 0,    segments: 0 },
    low:  { seed: 9, accuracy: 0.6, dropout_ratio: 0.10, overupdate_ratio: 0.10, segments: 2 },
};
// 正確性の乱数は 10 回ずつのブロックで割合をそろえる（60% → 10 回中ちょうど 4 回が誤り）
const GA_ACCURACY_BLOCK = 10;
// 試行の最初と最後の何秒には欠落・過剰更新を置かないか、区間どうしの最小の間隔（秒）
const GA_EDGE_SEC = 2;
const GA_GAP_SEC = 1;
// 過剰更新の 1 区間の長さに、区間ごとにこの範囲の倍率を掛ける（90 秒なら 4.5 秒 × 0.45〜1.0 → 約 2〜4.5 秒）
const GA_OVERUPDATE_LENGTH_RANGE = [0.45, 1.0];
// 過剰更新で候補を切り替える間隔（秒）
const GA_OVERUPDATE_INTERVAL_SEC = 0.5;

// 誤った助言の作り方: ガイドAI（server/observer_ai.py）の助言を、勧める行動ごとにまとめたもの。
// 誤りにするときは、正しい助言とは別の行動を 1 つ選び、その行動の shown の文を出す。
// texts は末尾の「！」を除いた形（どの行動の助言かを見分けるのに使う）。予備実験の PILOT_ADVICE_ACTIONS と同じ
const GA_ADVICE_ACTIONS = {
    deliver: {
        shown: '完成サラダがあります！提供口へ届けましょう！',
        texts: ['完成サラダを提供口へ届けましょう', '完成サラダがあります！提供口へ届けましょう'],
    },
    plate_tomato: {
        shown: 'カットトマトを皿に乗せましょう！',
        texts: ['カットトマトを皿に乗せましょう', 'カットトマトを皿に乗せてサラダを完成させましょう'],
    },
    plate_lettuce: {
        shown: 'カットレタスを皿に乗せましょう！',
        texts: ['カットレタスを皿に乗せましょう', 'カットレタスを皿に乗せてサラダを完成させましょう'],
    },
    receive_tomato: {
        shown: '皿を用意してカットトマトをAIから受け取りましょう！',
        texts: ['カットトマトをAIから受け取りましょう', '皿を用意してカットトマトをAIから受け取りましょう', 'カットトマトをAIから受け取ってサラダを完成させましょう'],
    },
    receive_lettuce: {
        shown: '皿を用意してカットレタスをAIから受け取りましょう！',
        texts: ['カットレタスをAIから受け取りましょう', '皿を用意してカットレタスをAIから受け取りましょう', 'カットレタスをAIから受け取ってサラダを完成させましょう'],
    },
    cut_tomato: {
        shown: 'トマトを切りましょう！',
        texts: ['トマトを切りましょう', 'トマトを切ってサラダを完成させましょう',
                '自分でトマトを切りましょう', '自分でトマトを切ってサラダを完成させましょう',
                'AIにレタスを任せて、トマトを切りましょう'],
    },
    cut_lettuce: {
        shown: 'レタスを切りましょう！',
        texts: ['レタスを切りましょう', 'レタスを切ってサラダを完成させましょう',
                '自分でレタスを切りましょう', '自分でレタスを切ってサラダを完成させましょう',
                'AIにトマトを任せて、レタスを切りましょう'],
    },
};

// ---- 状態 ----
let gaLevel = null;   // 次の本番の試行のガイドAI 能力（'high' | 'low'）。練習では null
let gaRun = null;     // 実行中の試行の記録
let gaTicker = null;

// 本番の試行の前に呼ぶ（game.js の applyTrialCondition）。null で無効（練習）
function guideAbilityPrepare(level) {
    gaLevel = (level === 'high' || level === 'low') ? level : null;
}

// ---- 乱数（種を固定できるもの） ----
function gaRng(seed) {
    let a = seed >>> 0;
    return function () {
        a = (a + 0x6D2B79F5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function gaShuffle(arr, rng) {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
}

// 正答率をブロックごとにそろえる袋
function gaErrorBag(accuracy, seed) {
    const rng = gaRng(seed);
    const n = GA_ACCURACY_BLOCK;
    const errors = Math.round((1 - accuracy) * n);
    let bag = [];
    return function next() {
        if (bag.length === 0) {
            bag = gaShuffle(Array.from({ length: n }, (_, i) => i < errors), rng);
        }
        return bag.pop();
    };
}

// 欠落・過剰更新の区間を作る（能力ごとに同じ結果になる）
function gaMakeSchedule(level, seconds) {
    const b = GUIDE_ABILITY[level];
    const T = seconds;
    const n = b.segments;
    const rng = gaRng(1000 + b.seed);
    const lenRng = gaRng(Math.imul(6000 + b.seed, 0x9E3779B1));
    const segs = [];
    for (const kind of ['dropout', 'overupdate']) {
        const total = b[kind + '_ratio'] * T;
        if (total > 0) for (let i = 0; i < n; i++) {
            let dur = total / n;
            if (kind === 'overupdate') {
                const [lo, hi] = GA_OVERUPDATE_LENGTH_RANGE;
                dur = Math.round(dur * (lo + (hi - lo) * lenRng()) * 10) / 10;
            }
            segs.push({ kind, dur });
        }
    }
    if (segs.length === 0) return [];
    gaShuffle(segs, rng);
    const sumDur = segs.reduce((s, x) => s + x.dur, 0);
    const free = T - 2 * GA_EDGE_SEC - sumDur - GA_GAP_SEC * (segs.length - 1);
    if (free < 0) throw new Error('欠落・過剰更新の区間が試行時間に収まりません（guide_ability.js を確認）');
    const w = Array.from({ length: segs.length + 1 }, () => rng());
    const wsum = w.reduce((s, x) => s + x, 0);
    let t = GA_EDGE_SEC + free * w[0] / wsum;
    segs.forEach((seg, i) => {
        seg.start = Math.round(t * 10) / 10;
        seg.end = Math.round((t + seg.dur) * 10) / 10;
        t += seg.dur + GA_GAP_SEC + free * w[i + 1] / wsum;
    });
    return segs.map(({ kind, start, end }) => ({ kind, start, end }));
}

// ---- 誤った助言 ----
function gaActionOf(text) {
    const base = (text || '').replace(/[。！!]+$/, '');
    for (const [key, a] of Object.entries(GA_ADVICE_ACTIONS)) {
        if (a.texts.includes(base)) return key;
    }
    return null;
}

// 正しい助言とは別の行動を 1 つ選んで、その文を返す。
// avoidTexts の行動も選ばない（過剰更新では、いま実行できる候補と見分けがつくようにする）
function gaWrongAdvice(correctText, rng, avoidTexts) {
    const correctAction = gaActionOf(correctText);
    const avoid = new Set((avoidTexts || []).map(gaActionOf));
    let keys = Object.keys(GA_ADVICE_ACTIONS).filter(k => k !== correctAction && !avoid.has(k));
    if (keys.length === 0) keys = Object.keys(GA_ADVICE_ACTIONS).filter(k => k !== correctAction);
    const key = keys[Math.floor(rng() * keys.length)];
    return { text: GA_ADVICE_ACTIONS[key].shown, action: key };
}

function gaDecideOne(correctText, nextErr, rng, avoidTexts) {
    const correctAction = gaActionOf(correctText);
    const isError = nextErr();
    const wrong = isError ? gaWrongAdvice(correctText, rng, avoidTexts) : null;
    return {
        text: isError ? wrong.text : correctText,
        is_error: isError,
        correct_text: correctText,
        correct_action: correctAction,
        shown_action: isError ? wrong.action : correctAction,
    };
}

// ---- 試行の始まり（game.js の startGameWithTime を包む） ----
function gaActiveForThisGame() {
    return !!gaLevel && !(typeof isPracticeMode !== 'undefined' && isPracticeMode);
}

const gaOrigStartGameWithTime = startGameWithTime;
startGameWithTime = function (duration) {
    if (gaActiveForThisGame()) gaBeginRun(duration);
    else gaRun = null;
    gaOrigStartGameWithTime(duration);
};

function gaNow() {
    const perf = performance.now();
    return {
        t: Math.round(perf - gaRun.startPerf) / 1000,
        epoch_ms: Math.round((performance.timeOrigin + perf) * 10) / 10,
    };
}

function gaLog(ev, extra) {
    if (!gaRun) return;
    gaRun.events.push(Object.assign(gaNow(), { ev }, extra || {}));
}

function gaBeginRun(duration) {
    const b = GUIDE_ABILITY[gaLevel];
    const perf = performance.now();
    gaRun = {
        level: gaLevel,
        duration,
        accuracy: b.accuracy,
        startPerf: perf,
        startEpoch: Math.round((performance.timeOrigin + perf) * 10) / 10,
        startIso: new Date().toISOString(),
        schedule: gaMakeSchedule(gaLevel, duration),
        // 正確性の乱数: 通常の助言と、過剰更新で出す候補とで別の列を使う（予備実験と同じ種）
        nextErrNormal: gaErrorBag(b.accuracy, 2000 + b.seed),
        nextErrOver: gaErrorBag(b.accuracy, 3000 + b.seed),
        wrongRngNormal: gaRng(4000 + b.seed),
        wrongRngOver: gaRng(5000 + b.seed),
        lastCorrect: null,
        decided: null,
        textMeta: {},
        overDecisions: {},
        candidates: [],
        logical: { text: '', type: '' },
        shownText: '',
        state: 'normal',
        overIdx: -1,
        overTimer: null,
        presentations: [],
        events: [],
        serverAdviceChanges: 0,
    };
    gaLog('run_start');
    clearInterval(gaTicker);
    gaTicker = setInterval(gaTick, 100);
}

// ---- 0.1 秒ごと: 欠落・過剰更新の状態の切り替え ----
function gaStateAt(t) {
    for (const seg of gaRun.schedule) {
        if (t >= seg.start && t < seg.end) return seg.kind;
    }
    return 'normal';
}

function gaTick() {
    if (!gaRun || !gameRunning) return;
    const { t } = gaNow();
    const state = gaStateAt(t);
    if (state === gaRun.state) return;
    gaLog('behavior_state', { from: gaRun.state, to: state });
    gaRun.state = state;
    gaStopOverUpdate();
    if (state === 'overupdate') {
        gaRun.overDecisions = {};
        gaRun.overIdx = -1;
        gaOverUpdateTick();
        gaRun.overTimer = setInterval(() => {
            if (gaRun && gameRunning && gaRun.state === 'overupdate') gaOverUpdateTick();
        }, GA_OVERUPDATE_INTERVAL_SEC * 1000);
    }
    gaRefreshDisplay();
}

function gaStopOverUpdate() {
    if (gaRun && gaRun.overTimer) {
        clearInterval(gaRun.overTimer);
        gaRun.overTimer = null;
    }
}

// ---- 正確性: サーバーから届いた正確な助言に誤りを混ぜる（observer.js の updateAdviceDisplay を包む） ----
const gaOrigUpdateAdviceDisplay = updateAdviceDisplay;
updateAdviceDisplay = function (data) {
    if (gaRun && gameRunning) {
        if (Array.isArray(data.candidates)) gaRun.candidates = data.candidates;
        data = gaDecide(data);
    }
    gaOrigUpdateAdviceDisplay(data);
};

function gaDecide(data) {
    const correct = data.advice || '';
    if (!correct) return data;
    if (correct !== gaRun.lastCorrect) {
        gaRun.lastCorrect = correct;
        gaRun.serverAdviceChanges++;
        gaRun.decided = gaDecideOne(correct, gaRun.nextErrNormal, gaRun.wrongRngNormal);
        gaRun.textMeta[gaRun.decided.text] = gaRun.decided;
        if (data.followUpAdvice) {
            const fu = data.followUpAdvice;
            gaRun.textMeta[fu] = Object.assign({}, gaRun.decided, {
                text: fu, is_error: false, correct_text: fu,
                shown_action: gaActionOf(fu), correct_action: gaActionOf(fu) });
        }
    }
    const out = Object.assign({}, data, { advice: gaRun.decided.text });
    // 誤りを出しているあいだは、あとから正しい助言（フォローアップ）に切り替わらないようにする
    if (gaRun.decided.is_error) delete out.followUpAdvice;
    return out;
}

// ---- 挙動: observer.js が表示しようとした文を、状態に応じて出す・消す ----
const gaOrigApplyAdvice = applyAdvice;
applyAdvice = function (adviceText, adviceType) {
    gaOrigApplyAdvice(adviceText, adviceType);
    if (!gaRun || !gameRunning) return;
    gaRun.logical = { text: adviceText, type: adviceType };
    gaRefreshDisplay();
};

// 演出（跳ねる・光る・チャイム）は、画面の文が実際に変わったときに gaRender から出す。
// observer.js からの呼び出しは試行中は止める（欠落中は演出も出さず、過剰更新は observer.js を通らないため）
const gaOrigGuideOnAdvice = guideOnAdvice;
guideOnAdvice = function (adviceText, adviceType) {
    if (gaRun && gameRunning) return;
    gaOrigGuideOnAdvice(adviceText, adviceType);
};

function gaRefreshDisplay() {
    const el = document.getElementById('adviceContent');
    if (gaRun.state === 'normal') {
        gaRender(gaRun.logical.text, gaRun.logical.type, gaRun.textMeta[gaRun.logical.text]);
    } else if (gaRun.state === 'dropout') {
        gaRender('', '', null);
    } else if (el) {
        // 過剰更新中は、切り替えている候補を出したままにする（observer.js の書き換えを戻す）
        el.textContent = gaRun.shownText;
    }
}

function gaOverUpdateTick() {
    let list = gaRun.candidates.filter(Boolean);
    if (list.length === 0 && gaRun.lastCorrect) list = [gaRun.lastCorrect];
    if (list.length === 0) return;
    // 次の候補へ進む。表示がいまと同じになる候補はとばし、毎回かならず文が変わるようにする
    let d = null;
    for (let k = 1; k <= list.length; k++) {
        const idx = (gaRun.overIdx + k) % list.length;
        const cand = list[idx];
        if (!(cand in gaRun.overDecisions)) {
            gaRun.overDecisions[cand] = gaDecideOne(cand, gaRun.nextErrOver, gaRun.wrongRngOver, list);
        }
        if (gaRun.overDecisions[cand].text !== gaRun.shownText) {
            gaRun.overIdx = idx;
            d = gaRun.overDecisions[cand];
            break;
        }
    }
    if (!d) return;
    gaRender(d.text, 'action', d);
}

// 画面の文を変え、変わったときだけ記録して演出を出す
function gaRender(text, type, meta) {
    const el = document.getElementById('adviceContent');
    if (!el) return;
    el.textContent = text;
    el.className = 'advice-content' + (type === 'urgent' ? ' advice-urgent' : type === 'action' ? ' advice-action' : '');
    if (text === gaRun.shownText) return;
    gaRun.shownText = text;
    gaRun.presentations.push(Object.assign(gaNow(), {
        state: gaRun.state,
        text,
        is_error: meta ? !!meta.is_error : false,
        correct_text: meta ? meta.correct_text : '',
        correct_action: meta ? meta.correct_action : null,
        shown_action: meta ? meta.shown_action : null,
    }));
    // サリエンス高なら演出とチャイム（低では guideOnAdvice が何もしない）。
    // チャイムは通常 1.2 秒に 1 回までだが、過剰更新中は切り替えのたびに鳴らす（予備実験と同じ）
    if (text) {
        if (gaRun.state === 'overupdate') guideLastSoundAt = -Infinity;
        gaOrigGuideOnAdvice(text, type);
    }
}

// ---- 試行の終わり（game.js の endGame を包む）: 記録を sessionStorage に置く ----
function gaSummary(run) {
    const pres = run.presentations.filter(p => p.text);
    const rate = arr => {
        const errors = arr.filter(p => p.is_error).length;
        return { presented: arr.length, errors, accuracy: arr.length ? 1 - errors / arr.length : null };
    };
    const secs = kind => run.schedule.filter(s => s.kind === kind).reduce((s, x) => s + (x.end - x.start), 0);
    return {
        all: rate(pres),
        normal: rate(pres.filter(p => p.state === 'normal')),
        overupdate: rate(pres.filter(p => p.state === 'overupdate')),
        dropout_sec: secs('dropout'),
        overupdate_sec: secs('overupdate'),
        server_advice_changes: run.serverAdviceChanges,
    };
}

function gaStorageKey(pid, trialIndex) {
    return `guide_log_pid_${pid}_t${trialIndex}`;
}

const gaOrigEndGame = endGame;
endGame = function () {
    clearInterval(gaTicker);
    gaTicker = null;
    gaStopOverUpdate();
    if (gaRun && !(typeof isPracticeMode !== 'undefined' && isPracticeMode)) {
        gaLog('run_end');
        const b = GUIDE_ABILITY[gaRun.level];
        const log = {
            guide_ability: gaRun.level,
            set_accuracy: b.accuracy,
            behavior_params: { dropout_ratio: b.dropout_ratio, overupdate_ratio: b.overupdate_ratio,
                               segments: b.segments, overupdate_interval_sec: GA_OVERUPDATE_INTERVAL_SEC },
            duration_sec: gaRun.duration,
            started_at: gaRun.startIso,
            started_epoch_ms: gaRun.startEpoch,
            behavior_schedule: gaRun.schedule,
            advice_count: gaRun.presentations.filter(p => p.text).length,
            summary: gaSummary(gaRun),
            advice_presentations: gaRun.presentations,
            events: gaRun.events,
        };
        try {
            sessionStorage.setItem(gaStorageKey(participantId, currentTrialIndex), JSON.stringify(log));
        } catch (e) {
            console.error('[GuideAbility] 記録を保存できませんでした:', e);
        }
        console.log('[GuideAbility] 試行の記録:', log.summary);
    }
    gaRun = null;
    gaOrigEndGame();
};
