// ====== Study 2 予備実験の設計（予備実験実験計画.md に対応） ======
// 値を変えるときはこのファイルだけを直す。salience_check.js が流れを動かす。

const PILOT = {
    // 予備実験なので 1 試行 40 秒（計画書の 90 秒から短縮）
    TRIAL_SECONDS: 40,

    // 最初の練習（本番の 1 回目から始めるときだけ）。終わったら「もう一度練習する」か
    // 「OK（本番へ）」を選ぶ。質問はなく、記録も保存しない。
    // 練習ではアドバイスを出さない（チームメイトとの協力に慣れるだけ）。condition / salience は記録上の値
    PRACTICE: {
        seconds: 30,
        condition: 1,
        salience: 'low',
    },

    // Teammate AI（CPU）の固定水準: server/condition.json の条件 ID。
    // 1 = Study 1 の T+（τ=3, p_acc=.92 …）。計画書 §5.1 で「要決定」の項目
    TEAMMATE_CONDITION_ID: 1,

    // 正確性: 提示する助言のうち正しいものの割合（計画書 §2.1）
    ACCURACY: { high: 1.0, medium: 0.8, low: 0.6 },
    // 正確性の乱数は 10 回ずつのブロックで割合をそろえる（例: 80% → 10 回中 2 回が誤り）
    ACCURACY_BLOCK: 10,

    // 挙動: 試行時間のうち、欠落（助言を消す）と過剰更新（候補を切り替える）の時間の割合（計画書 §2.1）
    // segments は、欠落・過剰更新をそれぞれ何区間に分けるか。
    // 40 秒なら Medium は 欠落 2 秒×1 回＋過剰更新 2 秒×1 回、Low は それぞれ 2 秒×2 回。
    // （はじめは Medium 10%／10%、Low 20%／20% だったが、Medium の不安定さが強すぎたので半分にした。
    //   いまの Low がもとの Medium にあたる）
    BEHAVIOR: {
        high:   { dropout_ratio: 0,    overupdate_ratio: 0,    segments: 0 },
        medium: { dropout_ratio: 0.05, overupdate_ratio: 0.05, segments: 1 },
        low:    { dropout_ratio: 0.10, overupdate_ratio: 0.10, segments: 2 },
    },
    // 試行の最初と最後の何秒には置かないか、区間どうしの最小の間隔（秒）
    BEHAVIOR_EDGE_SEC: 2,
    BEHAVIOR_GAP_SEC: 1,
    // 過剰更新の 1 区間の長さに幅を持たせる。上の割合から決まる長さ（40 秒なら 2 秒）に、
    // この範囲の倍率を区間ごとに掛ける（0.45〜1.0 → 約 0.9〜2 秒）。欠落の長さは変えない
    OVERUPDATE_LENGTH_RANGE: [0.45, 1.0],
    // 過剰更新で候補を切り替える間隔（秒）
    OVERUPDATE_INTERVAL_SEC: 0.5,

    // 能力 9 条件（行: 正確性、列: 挙動）。計画書 §2.1 の C1〜C9
    ABILITY: {
        1: { accuracy: 'high',   behavior: 'high' },
        2: { accuracy: 'high',   behavior: 'medium' },
        3: { accuracy: 'high',   behavior: 'low' },
        4: { accuracy: 'medium', behavior: 'high' },
        5: { accuracy: 'medium', behavior: 'medium' },
        6: { accuracy: 'medium', behavior: 'low' },
        7: { accuracy: 'low',    behavior: 'high' },
        8: { accuracy: 'low',    behavior: 'medium' },
        9: { accuracy: 'low',    behavior: 'low' },
    },

    // ---- 9 試行: 9 能力条件を 1 回ずつ。Salience は試行ごとに High / Low ----
    // 能力条件の順番。参加者 ID → 順番は (ID - 1) mod 5 + 1。
    // 計画書 §3.1 の割付表（9 行のラテン方格）から、条件の出る位置がいちばん均等になる 5 行を選んだもの
    // （元の P01・P02・P04・P06・P07。各条件の平均の位置は 4.6〜5.4 回目、同じ前後の並びは 2 回まで）
    ABILITY_ORDERS: {
        R1: [1, 2, 9, 3, 8, 4, 7, 5, 6],
        R2: [2, 3, 1, 4, 9, 5, 8, 6, 7],
        R3: [4, 5, 3, 6, 2, 7, 1, 8, 9],
        R4: [6, 7, 5, 8, 4, 9, 3, 1, 2],
        R5: [7, 8, 6, 9, 5, 1, 4, 2, 3],
    },
    // Salience を High にする能力条件（残りは Low）。参加者 ID が奇数なら odd、偶数なら even。
    //   odd  = 四隅＋中央（C1 C3 C5 C7 C9）: High 5 回・Low 4 回
    //   even = 十字（C2 C4 C6 C8）          : High 4 回・Low 5 回
    // どちらの型でも、High の試行と Low の試行で正確性・挙動の平均がそろう
    // （参加者の中で、Salience と正確性・挙動の相関が 0）。
    // 5 人なら、各能力条件は 2〜3 人で High、残りで Low になる。
    // R1〜R5 と組み合わせたとき、High と Low の平均の位置（何回目か）の差は 5 人の合計で 0.45 回
    SALIENCE_HIGH_CONDITIONS: {
        odd:  [1, 3, 5, 7, 9],
        even: [2, 4, 6, 8],
    },
};

// ====== 誤った助言の作り方（正確性） ======
// ガイドAI（server/observer_ai.py）が出す助言を、勧める行動ごとにまとめたもの。
// 誤りにするときは、正しい助言とは別の行動を 1 つ選び、その行動の shown の文を出す。
// 例: 完成サラダがないのに「完成サラダがあります！提供口へ届けましょう！」
//     完成サラダがあるのに「レタスを切りましょう！」
// texts は末尾の「！」を除いた形で書く（どの行動の助言かを見分けるのに使う）
const PILOT_ADVICE_ACTIONS = {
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

// ====== 試行ごとの質問（7 段階のリッカート尺度） ======
const PILOT_QUESTIONS = [
    { key: 'guide_ability', text: 'このアドバイスAIの能力は高かった' },
    { key: 'guide_attention', text: 'アドバイスAIのアドバイスに注目した' },
];

const PILOT_LIKERT_LEFT = '強く反対';
const PILOT_LIKERT_RIGHT = '強く賛成';
