// ====== Salience Check ======
// ガイドAI（アドバイスAI）のサリエンスだけを変えた 2 試行（各 90 秒）を行い、各試行のあとに短い質問をする。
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

// 各試行のあとの質問（7 件法: 1 = まったく当てはまらない 〜 7 = とても当てはまる）
const SC_ITEMS = [
    { key: 'noticeable', text: 'アドバイスAI（黄色いキャラクター）は目立っていた' },
    { key: 'noticed_change', text: 'アドバイスが変わったことにすぐ気づいた' },
    { key: 'attention', text: 'プレイ中、アドバイスAIに目が向いた' },
    { key: 'distracting', text: 'アドバイスAIの表示がプレイの邪魔になった' },
];
const SC_SCALE_LEFT = 'まったく当てはまらない';
const SC_SCALE_RIGHT = 'とても当てはまる';

// ---- 状態 ----
let scPid = null;
let scOrder = [];
let scTrialStartedAt = 0;   // performance.now()
let scTrialStartedIso = '';
let scAdviceEvents = [];

function scShow(id) {
    ['scTitleScreen', 'experimentScreen', 'scQuestionScreen', 'scDoneScreen'].forEach(s => {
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
    document.getElementById('scQuestionScreen').style.display = 'none';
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

// ---- 試行の終わり: アンケートページには行かず、その場で質問を出す ----
endGame = function () {
    gameRunning = false;
    hideGameElements();
    if (typeof resetObserver === 'function') resetObserver();
    scRenderQuestions();
    scShow('scQuestionScreen');
    applyZoom();
};

function scRenderQuestions() {
    document.getElementById('scQuestionTitle').textContent =
        `質問（${currentTrialIndex + 1} / ${scOrder.length} 回目）`;
    document.getElementById('scScore').textContent = score;
    document.getElementById('scError').style.display = 'none';
    const wrap = document.getElementById('scItems');
    wrap.innerHTML = '';
    SC_ITEMS.forEach((item, idx) => {
        const row = document.createElement('div');
        row.className = 'sc-item';
        let choices = '';
        for (let v = 1; v <= 7; v++) {
            choices += `<label class="sc-choice"><input type="radio" name="sc_${item.key}" value="${v}"><span>${v}</span></label>`;
        }
        row.innerHTML =
            `<div class="sc-item-text">Q${idx + 1}. ${item.text}</div>` +
            `<div class="sc-scale"><span class="sc-anchor">${SC_SCALE_LEFT}</span>` +
            `<div class="sc-choices">${choices}</div>` +
            `<span class="sc-anchor">${SC_SCALE_RIGHT}</span></div>`;
        wrap.appendChild(row);
    });
}

document.getElementById('scSubmitBtn').addEventListener('click', async () => {
    const answers = {};
    for (const item of SC_ITEMS) {
        const checked = document.querySelector(`input[name="sc_${item.key}"]:checked`);
        if (!checked) {
            document.getElementById('scError').style.display = 'block';
            return;
        }
        answers[item.key] = parseInt(checked.value, 10);
    }

    const btn = document.getElementById('scSubmitBtn');
    btn.disabled = true;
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
        answers: answers,
        items: SC_ITEMS.map(i => ({ key: i.key, text: i.text })),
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
        alert('回答を保存できませんでした。通信状態を確認して、もう一度「回答して次へ」を押してください。');
        btn.disabled = false;
        return;
    }
    btn.disabled = false;

    currentTrialIndex++;
    if (currentTrialIndex < scOrder.length) {
        await scPrepareTrial();
    } else {
        scShow('scDoneScreen');
        applyZoom();
    }
});
