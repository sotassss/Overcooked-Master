// ====== 実験後インタビュー（自由記述） ======
// 8 試行のアンケートがすべて終わったあとに 1 回だけ出す（questionnaire.js の showPostSubmit から来る）。
// Study 2 の中心はアドバイスAI（ガイドAI）→ CPU（チームメイトAI）への信頼の波及なので、
// 1 問目のウォームアップのあと、その向きを「信頼が下がる回」「上がる回」に分けて直接聞き（2・3 問目）、
// 表示の目立ち方で波及の強さが違ったか（4 問目）、比べるために逆向き（CPU → アドバイスAI、5 問目）を聞く。
// 聞き返しができないので、質問文に「どう変わったか・なぜか」まで書いてもらうよう入れ、入力欄に書き方の例を出す。
// Study 2 の画面では Task AI を「CPU」、ガイドAI を「アドバイスAI」と呼んでいる。
// 回答はサーバーの /interview に送り、Supabase の s2_interview に 1 人 1 行で入る。

const IV_EXAMPLE = 'どの回で、どう感じたかを具体的に書いてください。';
const INTERVIEW_QUESTIONS = [
    { key: 'q1_impression',
      text: 'ゲーム全体を通して、どんな印象が残りましたか？',
      placeholder: 'ご自由にお書きください。' },
    { key: 'q2_guide_to_cpu_low',
      text: 'アドバイスAIが頼りないと感じた回で、CPUへの信頼は変わりましたか？ どう変わったか（変わらなかったか）と、その理由を書いてください。',
      placeholder: IV_EXAMPLE },
    { key: 'q3_guide_to_cpu_high',
      text: 'アドバイスAIが頼りになると感じた回で、CPUへの信頼は変わりましたか？ どう変わったか（変わらなかったか）と、その理由を書いてください。',
      placeholder: IV_EXAMPLE },
    { key: 'q4_salience',
      text: '2・3で答えたことは、アドバイスの表示が目立つ回と目立たない回で違いましたか？',
      placeholder: 'どう違ったか（違わなかったか）を書いてください。' },
    { key: 'q5_cpu_to_guide',
      text: '逆に、CPUの動きが良かった回や悪かった回で、アドバイスAIへの信頼は変わりましたか？ どう変わったか（変わらなかったか）と、その理由を書いてください。',
      placeholder: IV_EXAMPLE },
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
        <textarea name="${q.key}" maxlength="4000" placeholder="${ivEscape(q.placeholder)}"></textarea>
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
        questions: INTERVIEW_QUESTIONS.map(q => ({ key: q.key, text: q.text })),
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
