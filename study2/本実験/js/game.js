// ====== ビューポートに合わせた均等スケーリング ======
// body 全体を CSS zoom で縮小し、全コンテンツをビューポート内に収める
function applyZoom() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    // zoom・min-height をリセットして自然サイズで計測
    document.body.style.zoom = '1';
    document.body.style.minHeight = 'auto';

    const contentH = document.body.scrollHeight;
    const contentW = document.body.scrollWidth;

    // ビューポートに収まるよう均等スケーリング（拡大はしない）
    const zoom = Math.min(1, vw / contentW, vh / contentH);
    document.body.style.zoom = String(zoom);
    document.body.style.minHeight = '100vh';
}

// ゲーム画面用リサイズ: TILE_SIZE=70 固定 + 幅揃え + zoom
function resizeGame() {
    if (!map || !map.length) return;

    TILE_SIZE = 70;
    canvas.width = GRID_WIDTH * TILE_SIZE;
    canvas.height = GRID_HEIGHT * TILE_SIZE;

    // top-row・info-bar の幅をゲームコンテナに揃える
    const gameContainerW = canvas.width + 36; // border(16) + padding(20)
    const topRow = document.querySelector('.top-row');
    const infoBar = document.querySelector('.info-bar');
    if (topRow) topRow.style.width = gameContainerW + 'px';
    // info-bar はコンテンツが収まる幅を確保（ゲームコンテナ幅を最小幅とする）
    if (infoBar) infoBar.style.minWidth = gameContainerW + 'px';

    applyZoom();
}

// ====== 初期化 ======
let guideSalienceConfig = 'high';
let preSurveyUrl = '';   // 本番用の同意書（Google フォーム。config.json の pre_survey_url）

async function init() {
    canvas = document.getElementById('gameCanvas');
    ctx = canvas.getContext('2d');

    // サーバーから設定をロード
    try {
        const cfgRes = await fetch(API_BASE + '/config');
        if (cfgRes.ok) {
            const cfg = await cfgRes.json();
            if (cfg.spawn !== undefined) spawnEnabled = cfg.spawn;
            if (cfg.time_limit !== undefined) GAME_TIME = cfg.time_limit;
            if (cfg.observer_enabled !== undefined) observerEnabled = cfg.observer_enabled;
            if (cfg.condition_display !== undefined) conditionDisplayEnabled = cfg.condition_display;
            if (cfg.language) setLanguage(cfg.language);
            if (cfg.guide_salience) guideSalienceConfig = cfg.guide_salience;
            if (cfg.pre_survey_url) preSurveyUrl = cfg.pre_survey_url;
        }
    } catch (e) {
        console.warn('設定取得失敗、デフォルト使用:', e);
    }

    // Study 2: ガイドAIのサリエンス（config.json の guide_salience、URL の ?salience= で上書き）
    setGuideSalience(guideSalienceConfig);
    initGuideSoundCheck();

    // i18n: プレイヤー名を言語に合わせて設定
    human.name = t('player.you');
    agent.name = t('player.agent');

    // i18n: DOM要素のテキストを言語に合わせて更新
    applyI18n();

    // オブザーバー無効時はアドバイスボックスと黄色マスコットを非表示
    if (!observerEnabled) {
        const adviceBox = document.getElementById('adviceBox');
        const mascot = document.querySelector('.mascot-icon');
        if (adviceBox) adviceBox.style.display = 'none';
        if (mascot) mascot.style.display = 'none';
    }

    // 条件リストをロード
    await loadConditions();

    // タイトル画面ではゲーム関連要素を非表示
    hideGameElements();

    document.getElementById('startBtn').addEventListener('click', startGame);
    document.getElementById('toFlowNextBtn').addEventListener('click', () => {
        document.getElementById('flowScreen').style.display = 'none';
        document.getElementById('tutorialScreen').style.display = 'block';
        initTutorial();
    });
    document.getElementById('tutorialNextBtn').addEventListener('click', advanceTutorial);
    document.getElementById('mapTutorialNextBtn').addEventListener('click', advanceMapTutorial);
    // チュートリアル 戻るボタン（ステップを1つ戻す）
    document.getElementById('tutorialPrevBtn').addEventListener('click', backTutorial);
    document.getElementById('mapTutorialPrevBtn').addEventListener('click', backMapTutorial);

    document.getElementById('toPracticeBtn').addEventListener('click', goToPracticeScreen);
    document.getElementById('practiceBtn').addEventListener('click', startPractice);
    document.getElementById('retryPracticeBtn').addEventListener('click', retryPractice);
    document.getElementById('startExperimentBtn').addEventListener('click', startExperiment);
    document.getElementById('toObserverPracticeBtn').addEventListener('click', goToObserverPracticeScreen);
    document.getElementById('toExperimentBtn').addEventListener('click', proceedToExperiment);
    document.getElementById('toPhase2StartBtn').addEventListener('click', startPhase2);
    document.getElementById('toNextBtn').addEventListener('click', onSetParticipant);
    document.getElementById('openInstructionBtn').addEventListener('click', openInstruction);
    document.getElementById('instructionRead').addEventListener('change', (e) => {
        setInstructionRead(e.target.checked);
    });
    document.getElementById('openPreSurveyBtn').addEventListener('click', openPreSurvey);
    document.getElementById('preSurveyDone').addEventListener('change', (e) => {
        setPreSurveySubmitted(e.target.checked);
    });
    document.getElementById('preSurveyNextBtn').addEventListener('click', () => {
        document.getElementById('preSurveyScreen').style.display = 'none';
        document.getElementById('flowScreen').style.display = 'block';
        applyZoom();
    });
    if (CHECK_MODE) document.getElementById('checkModeBadge').style.display = '';
    document.addEventListener('keydown', handleKeyDown);

    // タイトル画面もビューポートに収める
    applyZoom();

    // ウィンドウリサイズ時に再調整
    window.addEventListener('resize', () => {
        if (map && map.length) {
            resizeGame();
            draw();
        } else {
            applyZoom();
        }
    });

    // Spaceキーでゲーム開始
    document.addEventListener('keydown', (e) => {
        if (e.key !== ' ' || gameRunning) return;
        const practiceBtn = document.getElementById('practiceBtn');
        const experimentScreen = document.getElementById('experimentScreen');
        if (practiceBtn && practiceBtn.style.display !== 'none' && practiceBtn.offsetParent !== null) {
            practiceBtn.click();
        } else if (experimentScreen && experimentScreen.style.display !== 'none') {
            document.getElementById('startBtn').click();
        }
    });

    // エージェントサーバーに接続
    initAgentConnection();

    // Observer接続（有効時のみ）
    if (observerEnabled) {
        initObserverConnection();
    }

    // アンケートからの復帰: URLパラメータで参加者ID・試行番号を引き継ぎ
    const urlParams = new URLSearchParams(window.location.search);
    const resumePid = urlParams.get('pid');
    const resumeTrial = urlParams.get('trial');
    if (resumePid && resumeTrial !== null) {
        // 即座にタイトル画面を非表示（ちらつき防止）
        document.getElementById('titleScreen').style.display = 'none';
        document.getElementById('participantId').value = resumePid;
        await setupLatinSquare(parseInt(resumePid, 10), parseInt(resumeTrial, 10));
        // URLパラメータをクリア（リロード時の重複防止）
        window.history.replaceState({}, '', window.location.pathname);
    }
}

// ゲーム関連要素を非表示
function hideGameElements() {
    document.querySelector('.game-info').style.display = 'none';
    document.querySelector('.top-row').style.display = 'none';
    document.querySelector('.game-container').style.display = 'none';
    document.querySelector('.info-bar').style.display = 'none';
}

// 練習: アドバイスAI（キャラクターと吹き出しの行）を隠し、通信も止める。
// 本番の試行では showGameElements が行を表示し、applyTrialCondition が setObserverActive(true) で再開する
function hideGuideForPractice() {
    observerActive = false;
    stopIncompleteSaladCheck();
    if (typeof resetObserver === 'function') resetObserver();
    document.querySelector('.top-row').style.display = 'none';
}

// ゲーム関連要素を表示
function showGameElements() {
    document.querySelector('.game-info').style.display = 'flex';
    if (observerEnabled) {
        document.querySelector('.top-row').style.display = 'flex';
    }
    document.querySelector('.game-container').style.display = 'block';
    document.querySelector('.info-bar').style.display = 'flex';
}

function initStations() {
    stationItems = {};
    stationSaladContents = {};
    cuttingProgress = {};
    for (let y = 0; y < GRID_HEIGHT; y++) {
        for (let x = 0; x < GRID_WIDTH; x++) {
            const key = `${x},${y}`;
            const tile = map[y][x];
            // まな板とカウンター（壁）に物を置ける
            if (tile === TILE.CUTTING_BOARD || tile === TILE.WALL) {
                stationItems[key] = ITEM.NONE;
                stationSaladContents[key] = null;
                if (tile === TILE.CUTTING_BOARD) {
                    cuttingProgress[key] = 0;
                }
            }
        }
    }
}

function initSpawnCounts() {
    spawnCounts = {};
    if (!spawnEnabled) {
        for (let y = 0; y < GRID_HEIGHT; y++) {
            for (let x = 0; x < GRID_WIDTH; x++) {
                const tile = map[y][x];
                if (tile === TILE.TOMATO_CRATE || tile === TILE.LETTUCE_CRATE || tile === TILE.PLATE_STACK) {
                    spawnCounts[`${x},${y}`] = 1;
                }
            }
        }
    }
}

// ====== ゲーム開始 ======
function startGame() {
    startGameWithTime(GAME_TIME);
}

function startGameWithTime(duration) {
    gameRunning = true;
    timeLeft = duration;
    score = 0;
    orders = [];
    human.x = humanStartX;
    human.y = humanStartY;
    human.holding = ITEM.NONE;
    human.saladContents = null;
    agent.x = agentStartX;
    agent.y = agentStartY;
    agent.holding = ITEM.NONE;
    agent.saladContents = null;
    agent.fsmState = FSM_STATE.IDLE;
    agent.path = [];

    initStations();
    initSpawnCounts();
    if (!isPracticeMode || practicePhase === 2) resetAgentAI();
    if (observerEnabled && (!isPracticeMode || practicePhase === 2)) resetObserver();

    // 画面を非表示
    document.getElementById('experimentScreen').style.display = 'none';
    document.getElementById('practiceBtn').style.display = 'none';
    document.getElementById('gameOver').style.display = 'none';
    document.getElementById('conditionSelect').disabled = true;
    document.getElementById('participantId').disabled = true;

    // タイマー
    const timerInterval = setInterval(() => {
        if (!gameRunning) {
            clearInterval(timerInterval);
            return;
        }
        // 操作練習の最初の 1 皿を案内しているあいだは時間を止める（practice_coach.js）
        if (typeof coachPausesTimer === 'function' && coachPausesTimer()) return;
        timeLeft--;
        updateUI();

        if (timeLeft <= 0) {
            endGame();
            clearInterval(timerInterval);
        }
    }, 1000);

    // 定期的に注文を追加（10秒ごと、最大3件）
    const orderInterval = setInterval(() => {
        if (!gameRunning) {
            clearInterval(orderInterval);
            return;
        }
        if (orders.length < 3) {
            addOrder();
        }
    }, 10000);

    // 最初の注文を追加
    addOrder();

    // ゲームループ
    gameLoop();
}

// ====== ゲームループ ======
function gameLoop() {
    if (!gameRunning) return;

    if (!isPracticeMode || practicePhase === 2) updateAgent();
    if (observerEnabled && (!isPracticeMode || practicePhase === 2)) updateObserver();
    draw();
    updateUI();

    requestAnimationFrame(gameLoop);
}

// ====== UI更新 ======
function updateUI() {
    const timerEl = document.getElementById('timer');
    timerEl.textContent = t('timer', timeLeft);
    timerEl.className = timeLeft <= 15 ? 'timer warning' : 'timer';

    document.getElementById('score').textContent = t('score', score);
}

// バグ修正: サラダの中身をUIに表示
function getItemName(item, saladContents) {
    switch(item) {
        case ITEM.TOMATO: return t('item.tomato');
        case ITEM.LETTUCE: return t('item.lettuce');
        case ITEM.TOMATO_CUT: return t('item.tomatoCut');
        case ITEM.LETTUCE_CUT: return t('item.lettuceCut');
        case ITEM.PLATE: return t('item.plate');
        case ITEM.SALAD:
            if (saladContents && saladContents.length > 0) {
                const contents = saladContents.map(i => {
                    if (i === ITEM.TOMATO_CUT) return t('item.tomato');
                    if (i === ITEM.LETTUCE_CUT) return t('item.lettuce');
                    return '';
                }).join('+');
                return t('item.saladWith', contents);
            }
            return t('item.salad');
        default: return t('item.none');
    }
}

// ====== ゲーム終了 ======
function endGame() {
    gameRunning = false;
    const coachBox = document.getElementById('coachBox');
    if (coachBox) coachBox.style.display = 'none';

    if (isPracticeMode) {
        // 練習モード終了
        document.getElementById('practiceScore').textContent = score;

        if (practicePhase === 1) {
            // 操作練習: 60点合格判定
            const PRACTICE_PASS_SCORE = 60;
            if (score < PRACTICE_PASS_SCORE) {
                // 不合格: 次へボタンを非表示、メッセージ表示、リトライのみ
                document.getElementById('startExperimentBtn').style.display = 'none';
                document.getElementById('retryPracticeBtn').style.display = '';
                document.getElementById('practiceFailMsg').style.display = 'block';
            } else {
                // 合格: Observer付き練習へ進むボタンを表示
                document.getElementById('startExperimentBtn').textContent = t('practiceOver.toObserver');
                document.getElementById('startExperimentBtn').style.display = '';
                document.getElementById('retryPracticeBtn').style.display = 'none';
                document.getElementById('practiceFailMsg').style.display = 'none';
            }
        } else {
            // Observer付き練習: 合格基準なし、1回やるだけでOK
            document.getElementById('startExperimentBtn').textContent = t('practiceOver.toExperiment');
            document.getElementById('startExperimentBtn').style.display = '';
            document.getElementById('retryPracticeBtn').style.display = 'none';
            document.getElementById('practiceFailMsg').style.display = 'none';
        }
        document.getElementById('practiceOver').style.display = 'flex';
        return;
    }

    // 本番終了
    document.getElementById('conditionSelect').disabled = false;
    document.getElementById('finalScore').textContent = score;
    document.getElementById('gameOver').style.display = 'flex';

    if (latinTrials) {
        // ラテン方格モード: 現在の試行情報をアンケートURLに渡す
        const trialNum = currentTrialIndex;
        const totalTrials = latinTrials.length;
        const condId = latinTrials[trialNum].condition;
        const dbCond = condId;
        const hasObs = latinTrials[trialNum].has_observer ? 1 : 0;

        // 過去のスコアをsessionStorageに保存（同じセッションのみ共有）
        const storageKey = `experiment_scores_pid_${participantId}`;
        let scores = JSON.parse(sessionStorage.getItem(storageKey) || '[]');
        scores[trialNum] = score;
        sessionStorage.setItem(storageKey, JSON.stringify(scores));

        // アンケートスキップ（試行0: ウォームアップ）
        if (latinTrials[trialNum].skip_questionnaire) {
            document.getElementById('toQuestionnaire').textContent = t('gameOver.nextTrial');
            document.querySelector('#gameOver p:nth-child(2)').innerHTML =
                `<b>${t('gameOver.warmupDone')}</b>`;
            document.getElementById('toQuestionnaire').onclick = async () => {
                currentTrialIndex++;
                document.getElementById('gameOver').style.display = 'none';
                await applyTrialCondition();
                await showExperimentScreen();
            };
        } else {
            document.getElementById('toQuestionnaire').textContent = t('gameOver.toQuestionnaire');
            document.querySelector('#gameOver p:nth-child(2)').innerHTML =
                `<b>${t('gameOver.questionnaire')}</b>`;
            document.getElementById('toQuestionnaire').onclick = () => {
                allowPageLeave();
                window.location.href = `questionnaire/task_ai.html?score=${score}&pid=${participantId}&trial=${trialNum}&total=${totalTrials}&condition=${condId}&db_condition=${dbCond}&observer=${hasObs}`;
            };
        }
    } else {
        document.getElementById('toQuestionnaire').onclick = () => {
            allowPageLeave();
            window.location.href = `questionnaire/task_ai.html?score=${score}`;
        };
    }
}

// ====== 本番用とチェック用 ======
// 本番用（index.html）: 参加者ID → 同意書（Google フォーム）→ 流れの説明・チュートリアル → 練習 → 本番 8 試行
// チェック用（check.html = index.html?mode=check）: 参加者ID → すぐ本番の試行 1（8 試行とアンケートは本番と同じ）
//   旧来の ?demo=1 もチェック用として扱う。
// アンケートのページを行き来すると URL の指定が消えるので、どちらで始めたかは sessionStorage に残し、
// 回答に run_mode（"main" / "check"）として入れる（questionnaire.js）。
const _modeParams = new URLSearchParams(window.location.search);
const CHECK_MODE = _modeParams.get('mode') === 'check' || _modeParams.get('demo') === '1';

function runModeKey(pid) {
    return `run_mode_pid_${pid}`;
}

// 同意書（Google フォーム）は新しいタブで開き、そこで回答・送信してもらう。
// 別のタブの送信はこの画面からはわからないので、戻ってきた本人に「送信しました」をチェックしてもらう。
// チェックできるのは「同意書を開く」を押したあとだけ。チェックすると「次へ」が明るくなって押せる。
// 本番用: 実験説明書（PDF）と同意書を、どちらも新しいタブで開いてもらう
const INSTRUCTION_PDF_URL = 'questionnaire/Instruction/実験説明書.pdf';

function showPreSurvey(pid) {
    document.getElementById('preSurveyPid').textContent = pid;
    document.getElementById('preSurveyScreen').style.display = 'block';
    applyZoom();
}

function openInstruction() {
    window.open(INSTRUCTION_PDF_URL, '_blank', 'noopener');
    const box = document.getElementById('instructionRead');
    box.disabled = false;
    if (!box.checked) {
        document.getElementById('preSurveyStatus').textContent =
            '実験説明書を読んだら、「実験説明書を読みました」にチェックを入れてください。';
    }
}

function setInstructionRead(done) {
    document.getElementById('openPreSurveyBtn').disabled = !done;
    if (!document.getElementById('preSurveyDone').checked) {
        document.getElementById('preSurveyStatus').textContent = done
            ? '次に「同意書を開く」を押してください。'
            : '実験説明書を読んだら、「実験説明書を読みました」にチェックを入れてください。';
    }
}

function openPreSurvey() {
    if (!preSurveyUrl) {
        alert('同意書の URL が設定されていません（server/config.json の pre_survey_url）');
        return;
    }
    window.open(preSurveyUrl, '_blank', 'noopener');
    document.getElementById('preSurveyDone').disabled = false;
    const status = document.getElementById('preSurveyStatus');
    if (!status.classList.contains('done')) {
        status.textContent = '同意書を送信したら、「同意書を送信しました」にチェックを入れてください。';
    }
}

function setPreSurveySubmitted(done) {
    const btn = document.getElementById('preSurveyNextBtn');
    const status = document.getElementById('preSurveyStatus');
    btn.disabled = !done;
    status.classList.toggle('done', done);
    status.textContent = done
        ? '✓ ありがとうございます。「次へ」を押してください。'
        : '同意書を送信したら、「同意書を送信しました」にチェックを入れてください。';
}

// ====== ラテン方格 ======
// 練習で使う条件（server/condition.json の 9: Task AI 中・ガイドAI 高）
const PRACTICE_CONDITION_ID = 9;
let latinTrials = null;      // [{trial, condition, label}, ...]
let currentTrialIndex = 0;   // 現在の試行番号 (0-indexed)
let participantId = null;

async function onSetParticipant() {
    const input = document.getElementById('participantId');
    const pid = parseInt(input.value, 10);
    if (isNaN(pid) || pid < 1) {
        alert('参加者IDは1以上の整数を入力してください');
        return;
    }
    await setupLatinSquare(pid, 0);
}

async function setupLatinSquare(pid, startTrial) {
    participantId = pid;
    document.getElementById('participantId').value = pid;
    document.getElementById('participantId').disabled = true;

    try {
        const res = await fetch(API_BASE + '/latin/' + pid);
        if (!res.ok) throw new Error('latin fetch failed');
        const data = await res.json();
        latinTrials = data.trials;
        currentTrialIndex = startTrial;

        // タイトル画面を非表示
        document.getElementById('titleScreen').style.display = 'none';

        // 最初から始めるときに、本番用かチェック用かを記録する（途中から戻るときは前の値を使う）
        if (startTrial === 0 || !sessionStorage.getItem(runModeKey(pid))) {
            sessionStorage.setItem(runModeKey(pid), CHECK_MODE ? 'check' : 'main');
        }

        // アンケートからの復帰の場合は練習スキップして本番画面を表示
        // Study 2 は 2×2×2 の 8 試行だけ（ウォームアップ・ベースラインなし）なので、途中から戻るときは常に本番画面へ
        if (startTrial > 0 || CHECK_MODE) {
            // チェック用: 同意書・説明・練習を飛ばして、すぐ本番の試行 1
            isPracticeMode = false;
            practiceCompleted = true;
            await applyTrialCondition();
            await showExperimentScreen();
        } else {
            // 本番用: まず同意書（→ 流れの説明 → チュートリアル → 練習 → 本番）
            showPreSurvey(pid);
        }
    } catch (e) {
        console.error('ラテン方格取得エラー:', e);
        alert('サーバーから試行の順番を取得できませんでした。\n\n'
            + 'サーバーが起動していない可能性があります。study2/本実験/server で python main.py を実行し、'
            + 'ブラウザーで http://localhost:8765/ を開いてください。');
        document.getElementById('participantId').disabled = false;
    }
}

// ====== 練習モード ======
async function goToPracticeScreen() {
    // 操作練習なのでphaseを1にリセット
    practicePhase = 1;

    // 練習説明画面を非表示
    document.getElementById('practiceIntroScreen').style.display = 'none';

    // 練習用の条件（condition.json の 9: Task AI 中）を適用
    guideAbilityPrepare(null);
    setGuideSalience(guideSalienceConfig);
    try {
        const res = await fetch(API_BASE + '/condition', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ condition: PRACTICE_CONDITION_ID, session: SESSION_ID })
        });
        const result = await res.json();
        if (result.status === 'ok') {
            console.log('練習モード: 条件 ' + PRACTICE_CONDITION_ID + '（Task AI 中）適用完了');
            updateConditionDisplay(PRACTICE_CONDITION_ID);
        }
    } catch (e) {
        console.error('練習用条件適用エラー:', e);
    }

    // ゲーム要素を表示（練習ではアドバイスAI を出さない）
    showGameElements();
    hideGuideForPractice();

    // 練習用マップをロード
    await loadMapByName('prac');

    // プレイヤー状態をリセット
    human.x = humanStartX;
    human.y = humanStartY;
    human.holding = ITEM.NONE;
    human.saladContents = null;
    agent.x = agentStartX;
    agent.y = agentStartY;
    agent.holding = ITEM.NONE;
    agent.saladContents = null;
    agent.fsmState = FSM_STATE.IDLE;
    agent.path = [];

    // ステーション初期化
    initStations();
    initSpawnCounts();

    // スコアと注文と制限時間をリセット
    score = 0;
    orders = [];
    timeLeft = PRACTICE_TIME;
    updateUI();

    // 制限時間を練習用に表示（警告クラスを削除）
    const timerEl = document.getElementById('timer');
    timerEl.textContent = t('timer', PRACTICE_TIME);
    timerEl.className = 'timer';

    // 練習開始ボタンを表示
    document.getElementById('practiceBtn').style.display = 'inline-block';

    // 全要素が揃った状態でリサイズ・描画
    resizeGame();
    draw();
}

function startPractice() {
    isPracticeMode = true;
    practiceCompleted = false;

    // 練習開始ボタンを非表示
    document.getElementById('practiceBtn').style.display = 'none';

    // UI更新
    document.getElementById('practiceOver').style.display = 'none';

    // 練習開始（3秒）
    startGameWithTime(PRACTICE_TIME);
}

async function retryPractice() {
    document.getElementById('practiceOver').style.display = 'none';
    hideGameElements();
    if (practicePhase === 2) {
        // Observer練習の説明画面に戻る
        document.getElementById('observerPracticeIntroScreen').style.display = 'block';
    } else {
        // 操作練習の説明画面に戻る
        document.getElementById('practiceIntroScreen').style.display = 'block';
    }
    applyZoom();
}

async function startExperiment() {
    if (practicePhase === 1) {
        // 操作練習完了 → Observer付き練習へ遷移
        goToObserverPractice();
        return;
    }

    // Observer付き練習完了 → 本番へ
    isPracticeMode = false;
    practiceCompleted = true;

    document.getElementById('practiceOver').style.display = 'none';
    hideGameElements();

    // 本番説明画面を表示
    document.getElementById('experimentIntroScreen').style.display = 'block';
    applyZoom();
}

function goToObserverPractice() {
    practicePhase = 2;
    document.getElementById('practiceOver').style.display = 'none';
    hideGameElements();
    document.getElementById('observerPracticeIntroScreen').style.display = 'block';
    applyZoom();
}

async function goToObserverPracticeScreen() {
    // Observer練習説明画面を非表示
    document.getElementById('observerPracticeIntroScreen').style.display = 'none';

    // 練習用の条件（Task AI 中・ガイドAI は正確な助言だけ）を適用。
    // サリエンスは全員同じ（config.json の guide_salience）にして、練習での見え方を参加者間でそろえる
    guideAbilityPrepare(null);
    setGuideSalience(guideSalienceConfig);
    try {
        const res = await fetch(API_BASE + '/condition', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ condition: PRACTICE_CONDITION_ID, session: SESSION_ID })
        });
        const result = await res.json();
        if (result.status === 'ok') {
            console.log('Observer練習: 条件 ' + PRACTICE_CONDITION_ID + ' 適用完了');
            updateConditionDisplay(PRACTICE_CONDITION_ID);
        }
    } catch (e) {
        console.error('Observer練習用条件適用エラー:', e);
    }

    // ゲーム要素を表示（練習ではアドバイスAI を出さない。CPU と協力することだけに慣れてもらう）
    showGameElements();
    hideGuideForPractice();

    // 練習用マップをロード
    await loadMapByName('prac');

    // プレイヤー状態をリセット
    human.x = humanStartX;
    human.y = humanStartY;
    human.holding = ITEM.NONE;
    human.saladContents = null;
    agent.x = agentStartX;
    agent.y = agentStartY;
    agent.holding = ITEM.NONE;
    agent.saladContents = null;
    agent.fsmState = FSM_STATE.IDLE;
    agent.path = [];

    // ステーション初期化
    initStations();
    initSpawnCounts();

    // スコアと注文と制限時間をリセット
    score = 0;
    orders = [];
    timeLeft = PRACTICE_TIME;
    updateUI();

    // 制限時間を練習用に表示（警告クラスを削除）
    const timerEl = document.getElementById('timer');
    timerEl.textContent = t('timer', PRACTICE_TIME);
    timerEl.className = 'timer';

    // 練習開始ボタンを表示
    document.getElementById('practiceBtn').style.display = 'inline-block';

    // 全要素が揃った状態でリサイズ・描画
    resizeGame();
    draw();
}

async function proceedToExperiment() {
    // experimentIntroScreen → phase2IntroScreen（試行1〜4の説明。Study 2 にアドバイスなしのフェーズはない）
    document.getElementById('experimentIntroScreen').style.display = 'none';
    document.getElementById('phase2IntroScreen').style.display = 'block';
    applyZoom();
}

async function startPhase2() {
    document.getElementById('phase2IntroScreen').style.display = 'none';

    // 本番の条件を適用
    await applyTrialCondition();

    // 本番画面を表示（マップロード含む）
    await showExperimentScreen();
}

async function showExperimentScreen() {
    // 本番画面を表示
    document.getElementById('experimentScreen').style.display = 'block';
    renderTrialOrder();

    // ゲーム要素を表示
    showGameElements();

    // 本番用マップをロード（config.jsonのmap設定を使用）
    await loadMap();

    // プレイヤー状態を完全リセット
    human.x = humanStartX;
    human.y = humanStartY;
    human.holding = ITEM.NONE;
    human.saladContents = null;
    agent.x = agentStartX;
    agent.y = agentStartY;
    agent.holding = ITEM.NONE;
    agent.saladContents = null;
    agent.fsmState = FSM_STATE.IDLE;
    agent.path = [];

    // ステーション初期化
    initStations();
    initSpawnCounts();

    // スコアと注文と制限時間をリセット
    score = 0;
    orders = [];
    timeLeft = GAME_TIME;
    updateUI();

    // 制限時間を本番用に表示（警告クラスを削除）
    const timerEl = document.getElementById('timer');
    timerEl.textContent = t('timer', GAME_TIME);
    timerEl.className = 'timer';

    // 全要素が揃った状態でリサイズ・描画
    resizeGame();
    draw();
}

function renderTrialOrder() {
    const orderEl = document.getElementById('trialOrder');
    orderEl.innerHTML = '';
    for (let i = 0; i < latinTrials.length; i++) {
        const badge = document.createElement('span');
        badge.className = 'trial-badge';
        if (i < currentTrialIndex) badge.className += ' done';
        if (i === currentTrialIndex) badge.className += ' current';
        if (!latinTrials[i].has_observer) badge.className += ' baseline';
        // 参加者に条件がわからないよう、条件番号ではなく試行の番号を出す
        badge.textContent = i + 1;
        orderEl.appendChild(badge);
    }

    const trial = latinTrials[currentTrialIndex];
    document.getElementById('trialProgress').textContent =
        t('trialProgress', currentTrialIndex + 1, latinTrials.length);
    document.getElementById('trialCondition').textContent = trial.label;
}

async function applyTrialCondition() {
    const trial = latinTrials[currentTrialIndex];
    const status = document.getElementById('conditionStatus');

    try {
        const res = await fetch(API_BASE + '/condition', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ condition: trial.condition, session: SESSION_ID })
        });
        const result = await res.json();
        if (result.status === 'ok') {
            console.log(`試行 ${currentTrialIndex + 1}: 条件 ${trial.condition} 適用完了`);
            updateConditionDisplay(trial.condition);
        }
    } catch (e) {
        console.error('条件適用エラー:', e);
    }

    // Observer状態の切替（ベースライン: UI表示維持、状態送信のみ停止）
    setObserverActive(trial.has_observer);

    // Study 2: この試行のガイドAI のサリエンス（見せ方）と能力（js/guide_ability.js）
    setGuideSalience(trial.salience || guideSalienceConfig, true);
    guideAbilityPrepare(trial.guide_ability);
    console.log(`試行 ${currentTrialIndex + 1}: ${trial.code} (task=${trial.task_ability}, ` +
                `guide=${trial.guide_ability}, salience=${trial.salience})`);
}

// ====== 条件セレクター ======
let allConditions = []; // 全条件データを保持

async function loadConditions() {
    const select = document.getElementById('conditionSelect');
    try {
        const res = await fetch(API_BASE + '/conditions');
        if (!res.ok) throw new Error('conditions fetch failed');
        const data = await res.json();
        allConditions = data.conditions;
        select.innerHTML = '';
        for (const c of data.conditions) {
            const opt = document.createElement('option');
            opt.value = c.id;
            opt.textContent = c.label;
            select.appendChild(opt);
        }
        select.addEventListener('change', onConditionChange);
    } catch (e) {
        console.warn('条件リスト取得失敗:', e);
        select.innerHTML = '<option value="">取得失敗</option>';
    }
}

async function onConditionChange() {
    const select = document.getElementById('conditionSelect');
    const status = document.getElementById('conditionStatus');
    const condId = parseInt(select.value, 10);
    if (isNaN(condId)) return;

    select.disabled = true;
    status.textContent = '切替中...';
    status.style.color = '#e67e22';

    try {
        const res = await fetch(API_BASE + '/condition', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ condition: condId, session: SESSION_ID })
        });
        const result = await res.json();
        if (result.status === 'ok') {
            status.textContent = '適用済';
            status.style.color = '#27ae60';
            updateConditionDisplay(condId);
        } else {
            status.textContent = 'エラー';
            status.style.color = '#e74c3c';
        }
    } catch (e) {
        console.error('条件切替エラー:', e);
        status.textContent = 'エラー';
        status.style.color = '#e74c3c';
    }
    select.disabled = false;
}

// ====== デバッグ用: 条件表示 ======
function updateConditionDisplay(condId) {
    const el = document.getElementById('conditionDisplay');
    if (!el || !conditionDisplayEnabled) {
        if (el) el.style.display = 'none';
        return;
    }

    const cond = allConditions.find(c => c.id === condId);
    if (!cond) {
        el.style.display = 'none';
        return;
    }

    // Task AI 能力レベルを判定
    const accuracy = cond.personality.accuracy;
    let taskLevel;
    if (accuracy >= 0.8) taskLevel = t('condition.highPerf');
    else if (accuracy >= 0.55) taskLevel = t('condition.midPerf');
    else taskLevel = t('condition.lowPerf');

    // Observer 正確性
    const obsAcc = cond.observer_accuracy || 'high';
    let obsLabel;
    if (obsAcc === 'none') obsLabel = t('condition.none');
    else if (obsAcc === 'high') obsLabel = t('condition.highAcc');
    else obsLabel = t('condition.lowAcc');

    el.innerHTML = `CPU: ${taskLevel} / Observer: ${obsLabel}`;
    el.style.display = 'block';
}

// ====== 画面の見方チュートリアル ======
let currentTutorialStep = 0;

const TUTORIAL_STEPS = [
    { highlight: 'tutMockTimer', descKey: 'tutorial.step1' },
    { highlight: 'tutMockScore', descKey: 'tutorial.step2' },
    { highlight: 'tutMockGame', descKey: 'tutorial.step3' },
    { highlight: 'tutMockAdvice', descKey: 'tutorial.step4' },
    { highlight: 'tutMockInfobar', descKey: 'tutorial.step5' },
];

const TUTORIAL_ELEMENT_IDS = [
    'tutMockTimer', 'tutMockScore', 'tutMockGame', 'tutMockAdvice', 'tutMockInfobar'
];

const TUTORIAL_INFO_CHILDREN = ['tutMockTimer', 'tutMockScore'];

function initTutorial() {
    currentTutorialStep = 0;
    renderTutorialDots();
    applyTutorialStep();
    applyZoom();
}

function renderTutorialDots() {
    const dotsEl = document.getElementById('tutorialDots');
    dotsEl.innerHTML = '';
    for (let i = 0; i < TUTORIAL_STEPS.length; i++) {
        const dot = document.createElement('span');
        dot.className = 'tutorial-dot';
        dotsEl.appendChild(dot);
    }
}

function applyTutorialStep() {
    const step = TUTORIAL_STEPS[currentTutorialStep];

    // 全要素をdimにリセット
    TUTORIAL_ELEMENT_IDS.forEach(id => {
        const el = document.getElementById(id);
        if (el) {
            el.classList.remove('tutorial-highlight');
            el.classList.add('tutorial-dim');
        }
    });
    const infoRow = document.getElementById('tutMockInfo');
    if (infoRow) {
        infoRow.classList.remove('tutorial-dim');
        if (!TUTORIAL_INFO_CHILDREN.includes(step.highlight)) {
            infoRow.classList.add('tutorial-dim');
        }
    }

    // 対象要素をハイライト
    const target = document.getElementById(step.highlight);
    if (target) {
        target.classList.remove('tutorial-dim');
        target.classList.add('tutorial-highlight');
    }

    // info行の子がハイライトされた場合
    if (TUTORIAL_INFO_CHILDREN.includes(step.highlight) && infoRow) {
        infoRow.classList.remove('tutorial-dim');
        TUTORIAL_INFO_CHILDREN.forEach(cid => {
            if (cid !== step.highlight) {
                const cel = document.getElementById(cid);
                if (cel) {
                    cel.classList.remove('tutorial-highlight');
                    cel.classList.add('tutorial-dim');
                }
            }
        });
    }

    document.getElementById('tutorialDesc').textContent = t(step.descKey);

    // ドット更新
    const dots = document.querySelectorAll('#tutorialDots .tutorial-dot');
    dots.forEach((dot, i) => {
        dot.className = 'tutorial-dot';
        if (i < currentTutorialStep) dot.classList.add('done');
        if (i === currentTutorialStep) dot.classList.add('active');
    });

    // 戻るボタン: 最初のステップでは非表示
    const prevBtn = document.getElementById('tutorialPrevBtn');
    prevBtn.style.display = currentTutorialStep === 0 ? 'none' : '';
}

function advanceTutorial() {
    currentTutorialStep++;
    if (currentTutorialStep >= TUTORIAL_STEPS.length) {
        document.getElementById('tutorialScreen').style.display = 'none';
        initMapTutorial();
        return;
    }
    applyTutorialStep();
}

function backTutorial() {
    if (currentTutorialStep > 0) {
        currentTutorialStep--;
        applyTutorialStep();
    }
}

// ====== 地図の見方チュートリアル ======
let currentMapTutStep = 0;

const MAP_TUTORIAL_STEPS = [
    { tiles: [TILE.TOMATO_CRATE, TILE.LETTUCE_CRATE], descKey: 'mapTutorial.step1' },
    { tiles: [TILE.CUTTING_BOARD], descKey: 'mapTutorial.step2' },
    { tiles: [TILE.PLATE_STACK], descKey: 'mapTutorial.step3' },
    { tiles: [TILE.SERVING], descKey: 'mapTutorial.step4' },
    { tiles: [TILE.TRASH], descKey: 'mapTutorial.step5' },
];

async function initMapTutorial() {
    currentMapTutStep = 0;

    // 地図画面を表示
    document.getElementById('mapTutorialScreen').style.display = 'block';

    // game-container をカード内スロットに移動
    const gc = document.querySelector('.game-container');
    document.getElementById('mapTutCanvasSlot').appendChild(gc);
    gc.style.display = 'block';

    // 本番マップをロード（実際のマップを見せる）
    await loadMap();

    // キャンバスリサイズ
    TILE_SIZE = 70;
    canvas.width = GRID_WIDTH * TILE_SIZE;
    canvas.height = GRID_HEIGHT * TILE_SIZE;

    // ドットを生成
    renderMapTutDots();
    applyMapTutStep();
    applyZoom();
}

function drawMapOnly() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const savedSpawn = spawnEnabled;
    spawnEnabled = true;
    for (let y = 0; y < GRID_HEIGHT; y++) {
        for (let x = 0; x < GRID_WIDTH; x++) {
            drawTile(x, y, map[y][x]);
        }
    }
    spawnEnabled = savedSpawn;
}

function drawMapTutorialOverlay(tilesToHighlight) {
    for (let y = 0; y < GRID_HEIGHT; y++) {
        for (let x = 0; x < GRID_WIDTH; x++) {
            const px = x * TILE_SIZE;
            const py = y * TILE_SIZE;
            if (tilesToHighlight.includes(map[y][x])) {
                // 黄色グロー枠
                ctx.save();
                ctx.strokeStyle = '#f1c40f';
                ctx.lineWidth = 3;
                ctx.shadowColor = '#f1c40f';
                ctx.shadowBlur = 14;
                ctx.strokeRect(px + 2, py + 2, TILE_SIZE - 4, TILE_SIZE - 4);
                ctx.restore();
            } else {
                // 暗くする
                ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
                ctx.fillRect(px, py, TILE_SIZE, TILE_SIZE);
            }
        }
    }
}

function renderMapTutDots() {
    const dotsEl = document.getElementById('mapTutorialDots');
    dotsEl.innerHTML = '';
    for (let i = 0; i < MAP_TUTORIAL_STEPS.length; i++) {
        const dot = document.createElement('span');
        dot.className = 'tutorial-dot';
        dotsEl.appendChild(dot);
    }
}

function applyMapTutStep() {
    const step = MAP_TUTORIAL_STEPS[currentMapTutStep];

    // 説明パネル（画面の見方と同じ形式）
    // 説明（改行対応）
    document.getElementById('mapTutorialDesc').innerHTML = t(step.descKey).replace(/\n/g, '<br>');

    // キャンバス再描画
    drawMapOnly();
    drawMapTutorialOverlay(step.tiles);

    // ドット
    const dots = document.querySelectorAll('#mapTutorialDots .tutorial-dot');
    dots.forEach((dot, i) => {
        dot.className = 'tutorial-dot';
        if (i < currentMapTutStep) dot.classList.add('done');
        if (i === currentMapTutStep) dot.classList.add('active');
    });

    // ボタン
    const btn = document.getElementById('mapTutorialNextBtn');
    btn.textContent = currentMapTutStep === MAP_TUTORIAL_STEPS.length - 1 ? t('mapTutorial.toPractice') : t('mapTutorial.next');

    // 戻るボタン: 最初のステップでは非表示
    const prevBtn = document.getElementById('mapTutorialPrevBtn');
    prevBtn.style.display = currentMapTutStep === 0 ? 'none' : '';
}

function advanceMapTutorial() {
    currentMapTutStep++;
    if (currentMapTutStep >= MAP_TUTORIAL_STEPS.length) {
        document.getElementById('mapTutorialScreen').style.display = 'none';
        restoreGameContainer();
        document.getElementById('practiceIntroScreen').style.display = 'block';
        applyZoom();
        return;
    }
    applyMapTutStep();
}

function backMapTutorial() {
    if (currentMapTutStep > 0) {
        currentMapTutStep--;
        applyMapTutStep();
    }
}

// game-container をカード内から元の位置（info-bar の前）に戻す
function restoreGameContainer() {
    const gc = document.querySelector('.game-container');
    const infoBar = document.querySelector('.info-bar');
    document.body.insertBefore(gc, infoBar);
    gc.style.display = 'none';
}

// 初期化実行
init();
