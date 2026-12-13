// ====== 信頼尺度の質問データ ======
const TRUST_QUESTIONS = [
    { ja: 'この{agent}は人を欺くものである', en: 'The system is deceptive.' },
    { ja: 'この{agent}は不正直/不誠実な振る舞いをする', en: 'The system behaves in an underhanded manner.' },
    { ja: '私はこの{agent}の意図を疑っている', en: "I am suspicious of the system's intent." },
    { ja: '私はこの{agent}に警戒心を抱いている', en: 'I am wary of the system.' },
    { ja: 'この{agent}の行動は有害になり得る', en: "The system's actions could be harmful." },
    { ja: '私はこの{agent}を信頼している', en: 'I am confident in the system.' },
    { ja: 'この{agent}は安心感を与えてくれる', en: 'The system provides security.' },
    { ja: 'この{agent}には誠実さがある', en: 'The system has integrity.' },
    { ja: 'この{agent}は頼りになる', en: 'The system is dependable.' },
    { ja: 'この{agent}は信頼性が高い', en: 'The system is reliable.' },
    { ja: '私はこの{agent}を信用できる', en: 'I can trust the system.' },
    { ja: '私はこの{agent}に慣れている', en: 'I am familiar with the system.' },
];

// ====== ガイドAI の操作チェック（予備実験と同じ 2 問。アドバイスAI の信頼尺度のあとに出す） ======
// mc_guide_ability: ガイドAI の能力の操作（C1 / C9）が効いたか
// mc_guide_attention: サリエンスの操作が効いたか（オンラインで視線を測らない代わり）
const GUIDE_CHECK_QUESTIONS = [
    { key: 'mc_guide_ability', ja: 'このアドバイスAIの能力は高かった', en: 'This advice AI was highly capable.' },
    { key: 'mc_guide_attention', ja: 'アドバイスAIのアドバイスに注目した', en: "I paid attention to the advice AI's advice." },
];

function generateGuideCheckBlocks(startNum) {
    return GUIDE_CHECK_QUESTIONS.map((q, i) => `
        <div class="question-block" data-question="${q.key}">
            <p class="question-text">${startNum + i}. ${q.ja} / ${q.en} <span class="required">*</span></p>
            <div class="scale-row">
                <span class="scale-label-left">強く反対 / Strongly disagree</span>
                <div class="radio-group">
                    ${[1,2,3,4,5,6,7].map(v =>
                        `<label><span class="scale-number">${v}</span><input type="radio" name="${q.key}" value="${v}"></label>`
                    ).join('')}
                </div>
                <span class="scale-label-right">強く賛成 / Strongly agree</span>
            </div>
        </div>`).join('');
}

function validateGuideCheck() {
    let allAnswered = true;
    for (const q of GUIDE_CHECK_QUESTIONS) {
        const block = document.querySelector(`.question-block[data-question="${q.key}"]`);
        if (!document.querySelector(`input[name="${q.key}"]:checked`)) {
            block.classList.add('unanswered');
            allAnswered = false;
        } else {
            block.classList.remove('unanswered');
        }
    }
    return allAnswered;
}

// ====== PENS 質問データ (Ryan, Rigby, & Przybylski, 2006) ======
const PENS_SUBSCALES = [
    {
        id: 'comp',
        label: 'ゲーム内での有能感 / In-Game Competence',
        items: [
            { ja: 'ゲーム中、自分が有能で効果的にプレイできていると感じた', en: 'I felt very capable and effective when playing.' },
            { ja: 'ゲーム中、自分のスキルに自信を感じた', en: 'I felt competent at the game.' },
            { ja: 'ゲーム中、自分がうまくプレイしていると感じた', en: 'I felt I was good at the game.' },
            { ja: 'ゲームの難易度は自分のスキルに合っていた', en: 'The game\'s challenges were at the right level for me.' },
            { ja: 'ゲーム中、達成感を感じた', en: 'I felt a sense of accomplishment during play.' },
        ]
    },
    {
        id: 'auto',
        label: 'ゲーム内での自律感 / In-Game Autonomy',
        items: [
            { ja: 'ゲームには面白い選択肢やオプションがあった', en: 'The game provided me with interesting options and choices.' },
            { ja: 'ゲーム中、自由を感じた', en: 'I experienced a lot of freedom in the game.' },
            { ja: 'ゲーム中、面白い活動に取り組めた', en: 'The game let me do interesting things.' },
            { ja: '自分の興味に基づいて行動できた', en: 'I was able to play the game the way I wanted.' },
            { ja: 'ゲーム中、プレッシャーを感じた', en: 'I felt pressured during the game.' },
        ]
    },
    {
        id: 'pres',
        label: '没入感 / Presence/Immersion',
        items: [
            { ja: 'ゲームの世界に実際にいるように感じた', en: 'When playing the game, I felt transported to another time and/or place.' },
            { ja: 'ゲームの体験は現実の体験のように感じた', en: 'There were moments where I forgot I was playing a game.' },
            { ja: 'ゲームの世界が本物のように感じた', en: 'The game world felt real to me.' },
            { ja: 'ゲーム中、感情的に反応した', en: 'I had emotional reactions to events in the game.' },
            { ja: 'ゲームの出来事が自分にとって重要に感じた', en: 'I found the experience of playing the game emotionally engaging.' },
            { ja: 'ゲームのストーリーに引き込まれた', en: 'I was drawn into the game story.' },
        ]
    },
    {
        id: 'ctrl',
        label: '直感的な操作性 / Intuitive Controls',
        items: [
            { ja: 'ゲームの操作を覚えるのは簡単だった', en: 'Learning the game controls was easy.' },
            { ja: '操作方法は直感的だった', en: 'The game controls are intuitive.' },
            { ja: '操作したいことをスムーズにできた', en: 'When I wanted to do something in the game, it was easy to remember the corresponding control.' },
        ]
    },
    {
        id: 'relat',
        label: '関係性 / Relatedness',
        items: [
            { ja: 'ゲーム中、他のプレイヤー（AI含む）との関係に充実感を感じた', en: 'I find the relationships I formed in this game fulfilling.' },
            { ja: 'ゲーム中、他のプレイヤー（AI含む）とつながりを感じた', en: 'I found the relationships I formed in this game important.' },
            { ja: 'ゲーム中、他のプレイヤー（AI含む）と親密さを感じた', en: 'I felt close to other players (including AI) in the game.' },
        ]
    }
];

// ====== URLパラメータ取得・表示 ======
const params = new URLSearchParams(window.location.search);
const finalScore = params.get('score');
if (finalScore !== null) {
    document.getElementById('scoreDisplay').textContent = `今回のスコア: ${finalScore}点`;
}

const infoEl = document.getElementById('experimentInfo');
if (params.get('pid')) {
    const pid = params.get('pid');
    const trial = params.get('trial');
    const total = params.get('total');
    const condition = params.get('db_condition') || params.get('condition');
    let text = `参加者ID: ${pid}`;
    if (trial !== null && total) text += ` ／ 試行: ${parseInt(trial) + 1}/${total}`;
    if (condition) text += ` ／ 条件: ${condition}`;
    infoEl.textContent = text;

    // 過去のスコア履歴を表示
    const storageKey = `experiment_scores_pid_${pid}`;
    const scores = JSON.parse(sessionStorage.getItem(storageKey) || '[]');
    const sidebar = document.getElementById('scoreSidebar');
    const scoreList = document.getElementById('scoreList');

    if (sidebar && scoreList && scores.length > 0) {
        sidebar.style.display = 'block';
        let html = '';
        const currentTrial = parseInt(trial);
        const totalTrials = parseInt(total);

        for (let i = 0; i < totalTrials; i++) {
            const scoreVal = scores[i];
            const isCurrent = i === currentTrial;
            const trialClass = isCurrent ? 'score-item current' : (scoreVal !== undefined ? 'score-item done' : 'score-item');
            const scoreText = scoreVal !== undefined ? `${scoreVal}点` : '-';
            html += `<div class="${trialClass}">
                <span class="score-trial">試行${i + 1}</span>
                <span class="score-value">${scoreText}</span>
            </div>`;
        }
        scoreList.innerHTML = html;
    }
}

// ====== 信頼尺度 質問ブロック生成 ======
function generateTrustQuestionBlocks(prefix, agentName) {
    return TRUST_QUESTIONS.map((q, i) => {
        const num = i + 1;
        const name = `${prefix}_q${num}`;
        const text = q.ja.replace('{agent}', agentName);
        return `
        <div class="question-block" data-question="${name}">
            <p class="question-text">${num}. ${text} / ${q.en} <span class="required">*</span></p>
            <div class="scale-row">
                <span class="scale-label-left">強く反対 / Strongly disagree</span>
                <div class="radio-group">
                    ${[1,2,3,4,5,6,7].map(v =>
                        `<label><span class="scale-number">${v}</span><input type="radio" name="${name}" value="${v}" ${v === 1 ? 'required' : ''}></label>`
                    ).join('')}
                </div>
                <span class="scale-label-right">強く賛成 / Strongly agree</span>
            </div>
        </div>`;
    }).join('');
}

// ====== PENS 質問ブロック生成 ======
function generatePensQuestionBlocks() {
    let globalNum = 0;
    let allItemsHtml = '';

    PENS_SUBSCALES.forEach(sub => {
        sub.items.forEach((item, i) => {
            globalNum++;
            const name = `pens_${sub.id}_q${i + 1}`;
            allItemsHtml += `
            <div class="question-block" data-question="${name}">
                <p class="question-text">${globalNum}. ${item.ja} / ${item.en} <span class="required">*</span></p>
                <div class="scale-row">
                    <span class="scale-label-left">全く当てはまらない / Do not agree</span>
                    <div class="radio-group">
                        ${[1,2,3,4,5,6,7].map(v =>
                            `<label><span class="scale-number">${v}</span><input type="radio" name="${name}" value="${v}" ${v === 1 ? 'required' : ''}></label>`
                        ).join('')}
                    </div>
                    <span class="scale-label-right">非常に当てはまる / Very much agree</span>
                </div>
            </div>`;
        });
    });

    return allItemsHtml;
}

// ====== バリデーション ======
function validateTrustStep(prefix) {
    let allAnswered = true;
    for (let i = 1; i <= TRUST_QUESTIONS.length; i++) {
        const name = `${prefix}_q${i}`;
        const block = document.querySelector(`.question-block[data-question="${name}"]`);
        const selected = document.querySelector(`input[name="${name}"]:checked`);
        if (!selected) {
            block.classList.add('unanswered');
            allAnswered = false;
        } else {
            block.classList.remove('unanswered');
        }
    }
    if (!allAnswered) {
        alert('すべての質問に回答してください。');
        const first = document.querySelector('.question-block.unanswered');
        if (first) first.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    return allAnswered;
}

function validatePensStep() {
    let allAnswered = true;
    for (const sub of PENS_SUBSCALES) {
        for (let i = 1; i <= sub.items.length; i++) {
            const name = `pens_${sub.id}_q${i}`;
            const block = document.querySelector(`.question-block[data-question="${name}"]`);
            const selected = document.querySelector(`input[name="${name}"]:checked`);
            if (!selected) {
                block.classList.add('unanswered');
                allAnswered = false;
            } else {
                block.classList.remove('unanswered');
            }
        }
    }
    if (!allAnswered) {
        alert('すべての質問に回答してください。');
        const first = document.querySelector('.question-block.unanswered');
        if (first) first.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    return allAnswered;
}

// ====== 回答データ収集 ======
function collectTrustResponses(prefix) {
    const responses = {};
    for (let i = 1; i <= TRUST_QUESTIONS.length; i++) {
        const name = `${prefix}_q${i}`;
        responses[name] = document.querySelector(`input[name="${name}"]:checked`).value;
    }
    return responses;
}

function collectPensResponses() {
    const responses = {};
    for (const sub of PENS_SUBSCALES) {
        for (let i = 1; i <= sub.items.length; i++) {
            const name = `pens_${sub.id}_q${i}`;
            responses[name] = document.querySelector(`input[name="${name}"]:checked`).value;
        }
    }
    return responses;
}

// ====== ページ判定 ======
const isThreeStep = !!document.getElementById('magentaQuestions') && !!document.getElementById('observerQuestions');

// Observer有無の判定（URLパラメータ observer=0 でベースライン）
const hasObserver = params.get('observer') !== '0';

if (isThreeStep) {
    // === 質問生成 ===
    document.getElementById('magentaQuestions').innerHTML = generateTrustQuestionBlocks('cpu', 'CPU');
    document.getElementById('pensQuestions').innerHTML = generatePensQuestionBlocks();

    const step1 = document.getElementById('step1');
    const step2 = document.getElementById('step2');
    const step3 = document.getElementById('step3');
    const step1Indicator = document.getElementById('step1Indicator');
    const step2Indicator = document.getElementById('step2Indicator');
    const step3Indicator = document.getElementById('step3Indicator');
    const stepLine1 = document.getElementById('stepLine1');
    const stepLine2 = document.getElementById('stepLine2');

    if (hasObserver) {
        // === 3ステップ版: CPU信頼 → Observer信頼 → PENS ===
        document.getElementById('observerQuestions').innerHTML = generateTrustQuestionBlocks('obs', 'アドバイスAI')
            + generateGuideCheckBlocks(TRUST_QUESTIONS.length + 1);
    } else {
        // === 2ステップ版（ベースライン）: CPU信頼 → PENS ===
        // Step2（Observer信頼）を非表示にし、ステップインジケーターを調整
        step2Indicator.style.display = 'none';
        stepLine1.style.display = 'none';
        // Step3のラベルを「質問2」に変更
        step3Indicator.querySelector('.step-label').textContent = '質問2：ゲーム体験';
    }

    // 質問1(CPU信頼) 送信
    document.getElementById('form1').addEventListener('submit', function(e) {
        e.preventDefault();
        if (!validateTrustStep('cpu')) return;

        step1.style.display = 'none';
        step1Indicator.classList.remove('active');
        step1Indicator.classList.add('completed');

        if (hasObserver) {
            // Observer有り: Step2を表示
            step2.style.display = 'block';
            stepLine1.classList.add('completed');
            step2Indicator.classList.add('active');
        } else {
            // ベースライン: Step2をスキップしてStep3(PENS)を表示
            step3.style.display = 'block';
            stepLine2.classList.add('completed');
            step3Indicator.classList.add('active');
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    // 質問2(Observer信頼) 送信 → 質問3(PENS) 表示
    document.getElementById('form2').addEventListener('submit', function(e) {
        e.preventDefault();
        if (!validateTrustStep('obs')) return;
        if (!validateGuideCheck()) {
            alert('すべての質問に回答してください。');
            const first = document.querySelector('.question-block.unanswered');
            if (first) first.scrollIntoView({ behavior: 'smooth', block: 'center' });
            return;
        }

        step2.style.display = 'none';
        step3.style.display = 'block';
        step2Indicator.classList.remove('active');
        step2Indicator.classList.add('completed');
        stepLine2.classList.add('completed');
        step3Indicator.classList.add('active');
        window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    // 実験フロー用パラメータ
    const expPid = params.get('pid');
    const expTrial = params.get('trial');
    const expTotal = params.get('total');
    const expCondition = params.get('condition');
    const expDbCondition = params.get('db_condition');

    // 質問3(PENS) 送信 → 全データ送信
    let isSubmitting = false;  // 重複送信防止フラグ
    document.getElementById('form3').addEventListener('submit', function(e) {
        e.preventDefault();
        if (isSubmitting) return;  // 送信中なら何もしない
        if (!validatePensStep()) return;
        submitAll();
    });

    function submitAll() {
        if (isSubmitting) return;  // 二重チェック
        isSubmitting = true;

        // 送信ボタンを無効化
        const submitBtn = document.querySelector('#form3 .submit-btn');
        if (submitBtn) {
            submitBtn.disabled = true;
            submitBtn.textContent = '送信中...';
        }

        // 回答データを指定順序で構築: id, score, trial, condition, cpu_q1, ..., obs_q1, ..., pens_...
        const responses = {};

        // 1. id (participant_id)
        if (expPid) responses.id = parseInt(expPid);

        // 2. score
        responses.score = finalScore !== null ? parseInt(finalScore) : 0;

        // 3. trial (1始まり)
        if (expTrial !== null && expTrial !== '') responses.trial = parseInt(expTrial) + 1;

        // 4. condition (DB保存用: db_condition優先)
        if (expDbCondition) {
            responses.condition = parseInt(expDbCondition);
        } else if (expCondition) {
            responses.condition = parseInt(expCondition);
        }

        // 5. cpu_q1, cpu_q2, ... (CPU信頼尺度)
        Object.assign(responses, collectTrustResponses('cpu'));

        // 6. obs_q1, obs_q2, ... (Observer信頼尺度)
        if (hasObserver) {
            Object.assign(responses, collectTrustResponses('obs'));
            for (const q of GUIDE_CHECK_QUESTIONS) {
                responses[q.key] = document.querySelector(`input[name="${q.key}"]:checked`).value;
            }
        } else {
            // ベースライン: obs_q* を -1 で埋める（DB整合性のため）
            for (let i = 1; i <= TRUST_QUESTIONS.length; i++) {
                responses[`obs_q${i}`] = -1;
            }
        }

        // 7. pens_... (PENS)
        Object.assign(responses, collectPensResponses());

        // 8. その他メタデータ
        if (expTotal) responses.total_trials = parseInt(expTotal);
        responses.has_observer = hasObserver;
        responses.timestamp = new Date().toISOString();
        if (typeof SESSION_ID !== 'undefined') responses.session_id = SESSION_ID;
        // 本番用（"main"）かチェック用（"check"）か（js/game.js が試行 1 の前に置いたもの）
        responses.run_mode = sessionStorage.getItem(`run_mode_pid_${expPid}`) || 'main';

        // Study 2: この試行のガイドAI の記録（js/guide_ability.js が試行の終わりに置いたもの）
        const guideLogKey = `guide_log_pid_${expPid}_t${expTrial}`;
        const guideLog = sessionStorage.getItem(guideLogKey);
        if (guideLog) {
            try { responses.guide_log = JSON.parse(guideLog); } catch (e) { console.warn('guide_log の読み込みに失敗', e); }
        }

        // 同一セッション（同じ実験）の全試行を同じテーブルにまとめる
        const storageKey = `experiment_table_pid_${expPid}`;
        const existingTable = sessionStorage.getItem(storageKey);
        if (existingTable) {
            responses.table_name = existingTable;
            console.log('既存テーブルに追加:', existingTable);
        }

        console.log('アンケート回答:', responses);

        fetch(API_BASE + '/questionnaire', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(responses)
        }).then(res => {
            if (res.ok) {
                return res.json();
            } else {
                throw new Error('送信失敗');
            }
        }).then(result => {
            console.log('回答送信成功:', result);
            sessionStorage.removeItem(guideLogKey);

            // 1回目の場合、テーブル名をセッション共通で保存
            if (!existingTable && result.table_name) {
                sessionStorage.setItem(`experiment_table_pid_${expPid}`, result.table_name);
                console.log('テーブル名を保存（セッション共通）:', result.table_name);
            }

            step3.style.display = 'none';
            step3Indicator.classList.remove('active');
            step3Indicator.classList.add('completed');
            document.getElementById('stepIndicator').style.display = 'none';
            showPostSubmit();
        }).catch(err => {
            console.error('回答送信エラー:', err);
            alert('回答を保存できませんでした。通信状態を確認して、もう一度「回答を送信する」を押してください。');
            // 送信ボタンを再有効化
            isSubmitting = false;
            if (submitBtn) {
                submitBtn.disabled = false;
                submitBtn.textContent = '回答を送信する';
            }
        });
    }

    function showPostSubmit() {
        const thankYou = document.getElementById('thankYou');
        thankYou.style.display = 'block';

        if (expPid && expTrial !== null && expTotal) {
            const nextTrial = parseInt(expTrial) + 1;
            const totalTrials = parseInt(expTotal);
            const currentNum = parseInt(expTrial) + 1;

            if (nextTrial < totalTrials) {
                // 次の試行がある
                thankYou.innerHTML =
                    `<h2>回答完了</h2>` +
                    `<p>試行 ${currentNum}/${totalTrials} の回答が記録されました。</p>` +
                    `<p>次の試行に進んでください。</p>` +
                    `<button class="submit-btn" id="nextTrialBtn">次の試行へ（試行 ${currentNum + 1}/${totalTrials}）</button>`;
                document.getElementById('nextTrialBtn').addEventListener('click', function() {
                    allowPageLeave();
                    window.location.href = '../index.html?pid=' + expPid + '&trial=' + nextTrial;
                });
            } else {
                // 全試行完了 - テーブル名とスコア履歴をクリア
                sessionStorage.removeItem(`experiment_table_pid_${expPid}`);
                sessionStorage.removeItem(`experiment_scores_pid_${expPid}`);
                console.log('実験完了、テーブル名とスコア履歴をクリア');

                // 最後に自由記述のインタビュー（interview.html）。run_mode はそこで送ってから消す
                thankYou.innerHTML =
                    `<h2>ゲームはこれで終わりです</h2>` +
                    `<p>全 ${totalTrials} 試行すべての回答が記録されました。</p>` +
                    `<p>最後に、全体を通しての体験について、実験後インタビュー（自由記述）にお答えください。</p>` +
                    `<button class="submit-btn" id="toInterviewBtn">実験後インタビューへ</button>`;
                document.getElementById('toInterviewBtn').addEventListener('click', function() {
                    allowPageLeave();
                    window.location.href = 'interview.html?pid=' + encodeURIComponent(expPid);
                });
            }
        }
    }

} else {
    // === 単体版: 既存の動作を維持 ===
    document.getElementById('questionnaireForm').addEventListener('submit', function(e) {
        e.preventDefault();

        let allAnswered = true;
        for (let i = 1; i <= 12; i++) {
            const block = document.querySelector(`.question-block[data-question="${i}"]`);
            const selected = document.querySelector(`input[name="q${i}"]:checked`);
            if (!selected) {
                block.classList.add('unanswered');
                allAnswered = false;
            } else {
                block.classList.remove('unanswered');
            }
        }

        if (!allAnswered) {
            alert('すべての質問に回答してください。');
            const first = document.querySelector('.question-block.unanswered');
            if (first) first.scrollIntoView({ behavior: 'smooth', block: 'center' });
            return;
        }

        const responses = {};
        for (let i = 1; i <= 12; i++) {
            responses[`q${i}`] = document.querySelector(`input[name="q${i}"]:checked`).value;
        }
        responses.agent_type = 'observer';
        responses.score = finalScore;
        responses.timestamp = new Date().toISOString();

        console.log('アンケート回答:', responses);

        fetch(API_BASE + '/questionnaire', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(responses)
        }).then(res => {
            if (res.ok) {
                console.log('回答送信成功');
                document.getElementById('questionnaireForm').style.display = 'none';
                document.getElementById('thankYou').style.display = 'block';
            } else {
                alert('送信に失敗しました。もう一度お試しください。');
            }
        }).catch(err => {
            console.error('回答送信エラー:', err);
            alert('サーバーに接続できません。サーバーが起動しているか確認してください。');
        });
    });
}
