// ====== Study 2: ガイドAI（アドバイスAI）のサリエンス（目立ちやすさ）制御 ======
// アドバイスの「中身」とタイミングは Study 1 と同じ（observer.js / observer_ai.py は共通）。
// ここでは見せ方だけを変える。
//   high（Study 2 の本番）: 大きいキャラクター、待機中の動き、アドバイスが変わるたびに
//                           跳ねる・光る・吹き出しが弾む・効果音（チャイム）
//   low （Study 1 と同じ）: 小さい静止画と文字の箱だけ
// 決め方: 本番の試行では条件（condition.json の salience）で決める（force）。
// それ以外の画面（タイトル・練習）は URL の ?salience=low|high、なければ server/config.json の guide_salience。

let guideSalience = 'high';
let guideAudioCtx = null;
let guideLastSoundAt = 0;
let guideAnimTimer = null;

const GUIDE_SOUND_MIN_INTERVAL_MS = 1200;   // 効果音の最短間隔（鳴りすぎ防止）
const GUIDE_SOUND_GAIN = 0.18;               // 効果音の音量（0〜1）

function setGuideSalience(level, force) {
    const q = new URLSearchParams(location.search).get('salience');
    if (!force && (q === 'low' || q === 'high')) level = q;
    guideSalience = (level === 'low') ? 'low' : 'high';
    document.body.classList.toggle('salience-high', guideSalience === 'high');
    document.body.classList.toggle('salience-low', guideSalience === 'low');
    console.log('[Guide] salience =', guideSalience);
}

function isGuideSalienceHigh() {
    return guideSalience === 'high';
}

// ---- 効果音（Web Audio。音声ファイル不要） ----

// ブラウザは操作の前に音を鳴らせないので、最初のキー・クリックで AudioContext を作る
function unlockGuideAudio() {
    try {
        if (!guideAudioCtx) {
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return;
            guideAudioCtx = new AC();
        }
        if (guideAudioCtx.state === 'suspended') guideAudioCtx.resume();
    } catch (e) {
        console.warn('[Guide] audio unavailable:', e);
    }
}
window.addEventListener('keydown', unlockGuideAudio);
window.addEventListener('pointerdown', unlockGuideAudio);

function playTone(freq, start, dur, gain) {
    const ctx = guideAudioCtx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(gain, start + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + dur + 0.02);
}

// type: 'urgent' は3音、それ以外は2音の「ピコン」
function playGuideChime(type, force) {
    if (!guideAudioCtx || guideAudioCtx.state !== 'running') return;
    const now = performance.now();
    if (!force && now - guideLastSoundAt < GUIDE_SOUND_MIN_INTERVAL_MS) return;
    guideLastSoundAt = now;
    const t0 = guideAudioCtx.currentTime + 0.01;
    const notes = (type === 'urgent') ? [988, 1319, 1760] : [880, 1319];
    notes.forEach((f, i) => playTone(f, t0 + i * 0.09, 0.22, GUIDE_SOUND_GAIN));
}

// ---- アドバイスが変わったとき（observer.js の applyAdvice から呼ばれる） ----

function guideOnAdvice(adviceText, adviceType) {
    if (!isGuideSalienceHigh()) return;
    if (!adviceText) return;
    if (typeof gameRunning !== 'undefined' && !gameRunning) return;

    const row = document.querySelector('.top-row');
    if (!row || row.classList.contains('guide-absent')) return;

    // アニメーションを最初から再生し直す（クラスを外して付け直す）
    row.classList.remove('guide-pop', 'guide-pop-urgent');
    void row.offsetWidth;
    row.classList.add(adviceType === 'urgent' ? 'guide-pop-urgent' : 'guide-pop');
    clearTimeout(guideAnimTimer);
    guideAnimTimer = setTimeout(() => row.classList.remove('guide-pop', 'guide-pop-urgent'), 1400);

    playGuideChime(adviceType, false);
}

// ベースライン試行（アドバイスAIなし）ではキャラクターを灰色で止める
function guideSetAbsent(absent) {
    const row = document.querySelector('.top-row');
    if (row) row.classList.toggle('guide-absent', !!absent);
}

// タイトル画面の「音を確認」ボタン
function initGuideSoundCheck() {
    const btn = document.getElementById('soundCheckBtn');
    if (!btn) return;
    const next = document.getElementById('toNextBtn');
    // 本番用は、「音を確認」を押すまで「次へ」を灰色にしておく（チェック用はそのまま進める）
    const gate = next && !(typeof CHECK_MODE !== 'undefined' && CHECK_MODE);
    let soundChecked = false;
    if (gate) next.classList.add('locked');

    btn.addEventListener('click', () => {
        unlockGuideAudio();
        setTimeout(() => playGuideChime('action', true), 60);
        btn.textContent = '🔊 もう一度鳴らす';
        btn.classList.remove('attention');
        soundChecked = true;
        if (gate) next.classList.remove('locked');
        const st = document.getElementById('soundStatus');
        if (st) { st.classList.remove('warn'); st.classList.add('done'); }
        setSoundStatus('✓ 聞こえたら、参加者IDを入れて「次へ」を押してください。' +
                       '聞こえないときは、音量・ミュート・イヤホンの接続を確かめて、もう一度鳴らしてください。');
    });

    // 確認前に「次へ」を押したら、進まずに「音を確認」を光らせて知らせる
    if (gate) {
        next.addEventListener('click', (e) => {
            if (soundChecked) return;
            e.preventDefault();
            e.stopImmediatePropagation();
            const st = document.getElementById('soundStatus');
            if (st) { st.classList.remove('done'); st.classList.add('warn'); }
            setSoundStatus('先に「🔊 音を確認」を押して、音が聞こえるか確かめてください。');
            btn.classList.remove('attention');
            void btn.offsetWidth;  // アニメーションを最初から流し直す
            btn.classList.add('attention');
            btn.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }, true);
    }
}

function setSoundStatus(text) {
    const el = document.getElementById('soundStatus');
    if (el) el.textContent = text;
}
