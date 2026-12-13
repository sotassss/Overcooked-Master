// ====== 実験後インタビュー（自由記述） ======
// 8 試行のアンケートがすべて終わったあとに 1 回だけ出す（questionnaire.js の showPostSubmit から来る）。
// 質問は Study 1 のインタビュー（study1/docs/interview/）の Q1・Q3・Q4・Q5 と同じ内容。
// Study 2 の画面では Task AI を「CPU」と呼んでいるので、「AIパートナー」を「CPU」に置き換えている。
// 回答はサーバーの /interview に送り、Supabase の s2_interview に 1 人 1 行で入る。

const INTERVIEW_QUESTIONS = [
    { key: 'q1_impression', study1: 'Q1',
      text: '今日のゲーム全体を振り返って、どんな印象が残っていますか？' },
    { key: 'q3_relation', study1: 'Q3',
      text: 'アドバイスAIの内容と、CPUの実際の動きとの関係を、どのように捉えていましたか？' },
    { key: 'q4_guide_to_cpu', study1: 'Q4',
      text: 'アドバイスAIが信頼できないと感じたとき、CPUへの見方に影響はありましたか？' },
    { key: 'q5_cpu_to_guide', study1: 'Q5',
      text: '逆に、CPUの動きが良かった（または悪かった）とき、アドバイスAIへの見方に影響はありましたか？' },
];

const ivParams = new URLSearchParams(window.location.search);
const ivPid = ivParams.get('pid');
if (ivPid) document.getElementById('experimentInfo').textContent = `参加者ID: ${ivPid}`;

function ivEscape(s) {
    return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

document.getElementById('interviewQuestions').innerHTML = INTERVIEW_QUESTIONS.map((q, i) => `
    <div class="interview-item question-block" data-key="${q.key}">
        <p class="question-text">${i + 1}. ${ivEscape(q.text)} <span class="required">*</span></p>
        <textarea name="${q.key}" maxlength="4000" placeholder="ご自由にお書きください。"></textarea>
    </div>`).join('');

// 書き始めたら赤い印を消す
document.getElementById('interviewQuestions').addEventListener('input', e => {
    const item = e.target.closest('.interview-item');
    if (item && e.target.value.trim()) item.classList.remove('unanswered');
});

let ivSubmitting = false;
document.getElementById('interviewForm').addEventListener('submit', async e => {
    e.preventDefault();
    if (ivSubmitting) return;

    const answers = {};
    let firstMissing = null;
    for (const q of INTERVIEW_QUESTIONS) {
        const item = document.querySelector(`.interview-item[data-key="${q.key}"]`);
        const val = item.querySelector('textarea').value.trim();
        if (!val) {
            item.classList.add('unanswered');
            if (!firstMissing) firstMissing = item;
        } else {
            answers[q.key] = val;
        }
    }
    if (firstMissing) {
        alert('すべての質問に回答してください。');
        firstMissing.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
    }

    const btn = document.getElementById('interviewSubmitBtn');
    ivSubmitting = true;
    btn.disabled = true;
    btn.textContent = '送信中...';
    const record = {
        id: ivPid ? parseInt(ivPid, 10) : null,
        run_mode: (ivPid && sessionStorage.getItem(`run_mode_pid_${ivPid}`)) || 'main',
        session_id: typeof SESSION_ID !== 'undefined' ? SESSION_ID : null,
        timestamp: new Date().toISOString(),
        questions: INTERVIEW_QUESTIONS.map(q => ({ key: q.key, study1: q.study1, text: q.text })),
        answers,
    };
    try {
        const res = await fetch(API_BASE + '/interview', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(record),
        });
        if (!res.ok) throw new Error('HTTP ' + res.status);
    } catch (err) {
        console.error('インタビューの送信エラー:', err);
        alert('回答を保存できませんでした。通信状態を確認して、もう一度「回答を送信する」を押してください。');
        ivSubmitting = false;
        btn.disabled = false;
        btn.textContent = '回答を送信する';
        return;
    }
    if (ivPid) sessionStorage.removeItem(`run_mode_pid_${ivPid}`);
    document.getElementById('interviewStep').style.display = 'none';
    document.getElementById('thankYou').style.display = 'block';
    allowPageLeave();  // 送信が済んだら閉じてよい
    window.scrollTo({ top: 0, behavior: 'smooth' });
});
