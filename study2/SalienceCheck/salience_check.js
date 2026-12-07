// ====== Salience Check ======
// ガイドAI（アドバイスAI）のサリエンスだけを変えた 2 試行（各 90 秒）を行う。質問はしない。
// 各試行のあとに、スコアとアドバイスが出た時刻・文（advice_events）をサーバーに保存する。
//   high: ガイドAI が動く（大きいキャラクター・揺れ・跳ねる・光る・チャイム）… 本実験と同じ
//   low : ガイドAI が動かない（小さい静止画と文字の箱だけ）… Study 1 と同じ
// ゲーム本体（game.js など）は本実験のものをそのまま使い、ここでは流れだけを差し替える。
// Task AI とアドバイスの中身は両試行で同じ条件（SC_CONDITION_ID）にそろえる。

// ---- 設定 ----
const SC_TRIAL_SECONDS = 90;
// server/condition.json の条件 ID。両試行とも 1 = C1: Task高×Observer高 (TH-OH) に固定
// （チームメイト（Task AI）もガイドAI（アドバイスAI）も高品質。変えるのはガイドAI の見せ方だけ）
const SC_CONDITION_ID = 1;

// 試行の順番は参加者 ID で入れ替える（奇数: 動く→動かない、偶数: 動かない→動く）
function scOrderFor(pid) {
    return (pid % 2 === 1) ? ['high', 'low'] : ['low', 'high'];
}

// ---- 状態 ----
let scPid = null;
let scOrder = [];
let scTrialStartedAt = 0;   // performance.now()
let scTrialStartedIso = '';
let scAdviceEvents = [];
let scSaved = false;        // いまの試行の記録を保存できたか

function scShow(id) {
    ['scTitleScreen', 'experimentScreen', 'scTrialEndScreen', 'scDoneScreen'].forEach(s => {
        document.getElementById(s).style.display = (s === id) ? 'block' : 'none';
    });
}

// ---- タイトル画面 → 試行 1 ----
document.getElementById('scStartBtn').addEventListener('click', async () => {
    const pid = parseInt(document.getElementById('scParticipantId').value, 10);
    if (isNaN(pid) || pid < 1) {
        alert('参加者IDは1以上の整数を入力してください');
        return;
    }
    scPid = pid;
    participantId = pid;   // game.js の変数
    scOrder = scOrderFor(pid);
    latinTrials = scOrder.map((sal, i) => ({
        trial: i,
        condition: SC_CONDITION_ID,
        label: `Salience Check: ${sal}`,
        has_observer: true,
    }));
    currentTrialIndex = 0;
    isPracticeMode = false;
    practiceCompleted = true;
    await scPrepareTrial();
});

async function scPrepareTrial() {
    const sal = scOrder[currentTrialIndex];
    setGuideSalience(sal);          // 体のクラスを切り替える（動く / 動かない）
    GAME_TIME = SC_TRIAL_SECONDS;
    document.getElementById('scTitleScreen').style.display = 'none';
    document.getElementById('scTrialEndScreen').style.display = 'none';
    await applyTrialCondition();    // Task AI・アドバイスAI の条件をサーバーに設定
    await showExperimentScreen();   // マップ読み込み・盤面リセット・「ゲーム開始」画面
    console.log(`[SalienceCheck] pid=${scPid} trial=${currentTrialIndex + 1} salience=${sal}`);
}

// ---- 記録のためのフック（game.js / observer.js の関数を包む） ----
const scOrigStartGameWithTime = startGameWithTime;
startGameWithTime = function (duration) {
    scAdviceEvents = [];
    scTrialStartedAt = performance.now();
    scTrialStartedIso = new Date().toISOString();
    scOrigStartGameWithTime(duration);
};

const scOrigGuideOnAdvice = guideOnAdvice;
guideOnAdvice = function (adviceText, adviceType) {
    if (gameRunning && adviceText) {
        scAdviceEvents.push({
            t: Math.round(performance.now() - scTrialStartedAt) / 1000,
            type: adviceType || '',
            text: adviceText,
        });
    }
    scOrigGuideOnAdvice(adviceText, adviceType);
};

// ---- 試行の終わり: アンケートページには行かず、記録を保存して次の試行へ ----
endGame = function () {
    gameRunning = false;
    hideGameElements();
    if (typeof resetObserver === 'function') resetObserver();
    document.getElementById('scTrialEndTitle').textContent =
        `${currentTrialIndex + 1} / ${scOrder.length} 回目 終了`;
    document.getElementById('scScore').textContent = score;
    scShow('scTrialEndScreen');
    applyZoom();
    scSaveTrial();
};

function scSetSaveStatus(text, isError) {
    const el = document.getElementById('scSaveStatus');
    el.textContent = text;
    el.classList.toggle('sc-error', !!isError);
}

async function scSaveTrial() {
    const btn = document.getElementById('scNextBtn');
    scSaved = false;
    btn.disabled = true;
    btn.textContent = '次へ';
    scSetSaveStatus('記録を保存しています…', false);

    const record = {
        task: 'salience_check',
        participant_id: scPid,
        trial: currentTrialIndex + 1,
        salience: scOrder[currentTrialIndex],
        order: scOrder.join('-'),
        condition: SC_CONDITION_ID,
        duration_sec: SC_TRIAL_SECONDS,
        score: score,
        started_at: scTrialStartedIso,
        advice_count: scAdviceEvents.length,
        advice_events: scAdviceEvents,
        viewport: { w: window.innerWidth, h: window.innerHeight },
        user_agent: navigator.userAgent,
        session_id: SESSION_ID,
    };
    try {
        const res = await fetch(API_BASE + '/salience-check/answer', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(record),
        });
        if (!res.ok) throw new Error(res.status);
    } catch (e) {
        console.error('[SalienceCheck] 保存に失敗:', e);
        scSetSaveStatus('記録を保存できませんでした。通信状態を確認して「もう一度保存する」を押してください。', true);
        btn.textContent = 'もう一度保存する';
        btn.disabled = false;
        return;
    }
    scSaved = true;
    const isLast = currentTrialIndex + 1 >= scOrder.length;
    scSetSaveStatus(isLast ? '' : '次のゲームに進んでください。', false);
    btn.textContent = isLast ? '終了する' : '次へ';
    btn.disabled = false;
}

document.getElementById('scNextBtn').addEventListener('click', async () => {
    if (!scSaved) {
        await scSaveTrial();
        return;
    }
    // 2 度押しで試行を飛ばさないよう、次の画面が出るまで押せなくする
    document.getElementById('scNextBtn').disabled = true;
    scSaved = false;
    currentTrialIndex++;
    if (currentTrialIndex < scOrder.length) {
        await scPrepareTrial();
    } else {
        scShow('scDoneScreen');
        applyZoom();
    }
});
