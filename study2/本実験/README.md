# Study 2: ガイドAIのサリエンスを高めた Overcooked 実験

[研究計画.md](../../docs/研究計画.md) の Study 2 の実装。Study 1（[study1/](../../study1/)）の構成をそのまま使い、
**2×2×2 の被験者内計画**で行う: Task AI 能力［高/低］× ガイドAI 能力［高/低］× ガイドAI サリエンス［高/低］の 8 試行（各 90 秒）。

| 要因 | 高 | 低 |
| --- | --- | --- |
| Task AI（CPU）の能力 | Study 1 の T+（`condition.json` の personality） | Study 1 の T− |
| ガイドAI の能力 | 予備実験の C1: 正確性 100%、欠落・過剰更新なし | 予備実験の C9: 正確性 60%、欠落・過剰更新を試行時間のそれぞれ 10%（2 区間ずつ） |
| ガイドAI のサリエンス | 大きいキャラクター・動き・チャイム（下の表の「Study 2」） | Study 1 と同じ小さい静止画と文字の箱 |

- 条件 1〜8 は [server/condition.json](server/condition.json)（1 = TH-GH-SH … 8 = TL-GL-SL）。9 は練習用（Task AI 中、ガイドAI は正確な助言だけ）
- 順番は 8×8 の Williams Design（[server/laten.json](server/laten.json)）。参加者 ID → 行は `(ID - 1) mod 8 + 1`。
  各条件が各試行位置に 1 回ずつ、どの条件の直後にどの条件が来るかも 8 行でちょうど 1 回ずつになる。**参加者数は 8 の倍数にする**
- ガイドAI の能力（C1 / C9）の根拠は [SalienceCheck/評価集計結果.md](../SalienceCheck/評価集計結果.md)（能力評価 5.20 対 2.60、d<sub>z</sub> = 1.13）。
  サリエンスの操作の根拠は [SalienceCheck/視線分析結果.md](../SalienceCheck/視線分析結果.md)（ガイドを見る時間の割合 25.0% 対 2.3%）

## study2 のフォルダー

| フォルダー | 中身 |
| --- | --- |
| 本実験/ | このフォルダー。ゲーム・サーバー・質問紙・テスト・サリエンス計算ツール |
| [SalienceCheck/](../SalienceCheck/) | ガイドAI が動く／動かないの 2 条件（各 90 秒）だけのタスク。このフォルダーのサーバーが `/salience-check/` で配信する |
| [UMSIモデル/](../UMSIモデル/) | UMSI などによる視覚的サリエンスの事前検証の結果 |
| 謝礼/ | 謝礼のギフトカード（git に入れない） |

## Study 1 との違い

| | Study 1（サリエンス低） | Study 2（サリエンス高） |
| --- | --- | --- |
| キャラクター | 100 px の静止画（吹き出しの右） | 160 px。待機中も揺れ、後ろが黄色く光る（吹き出しの左） |
| アドバイスの表示 | 白い箱、文字 1.15em | 黄色い枠の吹き出し、文字 1.6em、影付き |
| アドバイスが変わったとき | 文字が変わるだけ | キャラクターが跳ねる、光が広がる、吹き出しが弾む、チャイムが鳴る |
| 急ぎのアドバイス（urgent） | 同上 | キャラクターが震える、赤く光る、3 音のチャイム |
| アドバイスAIがいない試行 | 灰色の箱 | キャラクターを灰色で止め、吹き出しも灰色 |
| タイトル画面 | — | 「音を確認」ボタンと、動き・音の説明を 1 行追加 |
| 試行 | ウォームアップ 1 ＋ ベースライン（アドバイスなし）2 ＋ 2×2 の 4（計 7） | **2×2×2 の 8 試行**（全試行でアドバイスAI が出る。試行 1〜8）。サリエンス低の 4 試行は Study 1 と同じ見た目 |
| ガイドAI の能力 | 誤り率 40% のトマト↔レタス入れ替え | 予備実験の C1 / C9（上の表） |
| 試行ごとの質問 | 信頼尺度 2 つ＋PENS | 同じ＋アドバイスAI の信頼尺度のあとに 2 問（`mc_guide_ability`「このアドバイスAIの能力は高かった」、`mc_guide_attention`「アドバイスAIのアドバイスに注目した」。予備実験と同じ文言の操作チェック） |

変えていないもの（Study 1 と比べられるように揃えている）

- マップ、制限時間（90 秒）、Task AI のパラメータ
- 正しいアドバイスの**中身とタイミング**（`server/observer_ai.py`、`js/observer.js` の表示ロジック）
- 質問紙（Task AI 信頼・ガイドAI 信頼・PENS）

## 実装の場所

| ファイル | 内容 |
| --- | --- |
| [js/guide_salience.js](js/guide_salience.js) | サリエンスの切り替え、効果音（Web Audio、音声ファイルなし）、アニメーションの開始。本番の試行では条件の `salience` で決める |
| [js/guide_ability.js](js/guide_ability.js) | ガイドAI の能力（C1 / C9）。誤りの混ぜ方・欠落・過剰更新は予備実験（`SalienceCheck/salience_check.js`）と同じで、乱数の種も C1・C9 と同じ。試行の記録をアンケートに渡す |
| [css/styles.css](css/styles.css) の末尾 | `body.salience-high` の見た目とアニメーション |
| [js/observer.js](js/observer.js) | `applyAdvice` から `guideOnAdvice` を呼ぶ（2 行追加） |
| [server/config.json](server/config.json) | `"guide_salience": "high"`（タイトル画面での見え方。練習ではアドバイスAI を出さない）、`"study": "study2"` |
| [server/condition.json](server/condition.json)、[server/laten.json](server/laten.json) | 2×2×2 の 8 条件と練習用の条件、8×8 の Williams Design |
| [server/main.py](server/main.py) | `/latin` が 8 試行（条件・`task_ability`・`guide_ability`・`salience`）を返す。ガイドAI は常に正確な助言と候補（`candidates`）を返す。回答 JSON に `teammate_ability`（CPU の能力）・`guide_ability`・`guide_salience` を記録 |
| [questionnaire/questionnaire.js](questionnaire/questionnaire.js) | 操作チェック 2 問を足し、ガイドAI の記録（`guide_log`）を回答と一緒に送る |
| [server/sessions.py](server/sessions.py) | 参加者（ブラウザーのタブ）ごとに Task AI・ガイドAI・条件を分けて持つ。オンラインで同時に何人参加しても条件が混ざらない |
| [server/db.py](server/db.py)、[supabase/schema.sql](supabase/schema.sql) | 回答を Supabase の `s2_answers`（本実験）と `s2_salience_check`（SalienceCheck）に保存する |

本番の試行のサリエンスは条件（`condition.json` の `salience`）で決まる。タイトル画面は `server/config.json` の `guide_salience`（`high`）。練習ではアドバイスAI を表示しない。
URL の `?salience=low` はタイトル画面と練習の見え方だけを変える（事前検証や見比べ用。本番の試行には効かない）。

## 記録（回答 1 行 ＝ 1 試行）

- `condition`（1〜8）、`teammate_ability`（CPU の能力）・`guide_ability`・`guide_salience`（アドバイスAI の能力・サリエンス。どれも `high` / `low`）
- `answers`: `cpu_q1〜12`、`obs_q1〜12`、`mc_guide_ability`、`mc_guide_attention`、`pens_*`
- `raw.guide_log`: ガイドAI の記録。`advice_presentations`（画面の文が変わるたびの時刻・状態〔normal / dropout / overupdate〕・文・誤りか・本来の正しい文）、
  `behavior_schedule`（欠落・過剰更新の区間）、`summary`（実際に出た助言の数と正答率、欠落・過剰更新の秒数）。
  60% は 10 回ずつのブロックで決めるので、1 試行の実際の正答率は少しぶれる（予備実験の C9 で 0.54〜0.61）

効果音の大きさと最短間隔は [js/guide_salience.js](js/guide_salience.js) の先頭の
`GUIDE_SOUND_GAIN`（既定 0.18）と `GUIDE_SOUND_MIN_INTERVAL_MS`（既定 1200 ms）で変えられる。

## 起動

```
pip install -r requirements.txt
cd server
python main.py          # http://localhost:8765/
```

`PORT` 環境変数でポートを変えられる（クライアントはページを配信したサーバーにつなぐ）。
入口は 2 つ。

| 入口 | URL | 流れ |
| --- | --- | --- |
| 本番用 | `http://localhost:8765/` | 参加者ID → **同意書**（Google フォームを新しいタブで開いて回答・送信 → 元のタブで「同意書を送信しました」にチェックすると「次へ」が押せる）→ 流れの説明・チュートリアル → 練習（1 人で操作練習。最初の 1 皿は手順を案内し、60 点以上で合格。CPU と協力する練習はない）→ 本番 8 試行 → **実験後インタビュー**（自由記述 4 問） |
| チェック用 | `http://localhost:8765/check.html` | 参加者ID → すぐ本番の試行 1。8 試行と各試行後のアンケートは本番用と同じ |

- 同意書（Google フォーム）の URL は [server/config.json](server/config.json) の `pre_survey_url`（回答用の `.../viewform`）
- 回答の `run_mode` に `main`（本番用）/ `check`（チェック用）が入る。分析では `main` だけを使う
- 旧来の `index.html?demo=1` はチェック用と同じ動きになる
- 実験後インタビュー（[questionnaire/interview.html](questionnaire/interview.html)）は、8 試行目のアンケートのあとに 1 回だけ出る（チェック用でも出る）。
  Study 1 のインタビューの Q1・Q3・Q4・Q5 を自由記述にしたもの（「AIパートナー」は「CPU」に言い換え）。回答は Supabase の `s2_interview`（1 人 1 行）
`debug.html` は 1 条件だけを確かめる開発用の画面（本番とは画面の構成が違う）。

## オンライン実験（Render + Supabase）

サーバーを Render に置き、回答を Supabase に保存する。手順は [DEPLOY.md](DEPLOY.md)。
設定はリポジトリのトップの [render.yaml](../../render.yaml)（サービス名 `overcooked-study2`。Study 1 のサービスとは別）。

- 条件はセッション（タブ）ごとに切り替わる。`/condition` は `config.json` を書き換えない
- Supabase の環境変数（`SUPABASE_URL`・`SUPABASE_SECRET_KEY`）がなければ、ローカルの JSON 保存だけになる
- ローカルで動かすとき（対面の予備実験など）も DB に入れたいときは、`server/.env` に `SUPABASE_URL=...`・`SUPABASE_SECRET_KEY=...` を書いてからサーバーを起動する（`.env` は Git に入らない）。効いているかは `http://localhost:8765/healthz` の `"db": true` で確かめる
- DB なしで保存した予備実験の記録（`SalienceCheck/answer/`）は `python tools/upload_salience_check.py` で一覧を確認し、`--upload` を付けて送る（DB に既にある記録は送らない）
- Supabase の設定があるのに保存に失敗したときは、参加者の画面に「もう一度送信してください」と出る

## 事前検証（視覚的サリエンス）

研究計画の「設定した UI・CG 表現で本当に視覚的サリエンスが上がっているかを事前に確認する」ためのスクリプト。

```
pip install numpy pillow playwright
python tools/saliency_check.py            # サーバー起動中に実行。Edge で low / high の画面を撮って計算
```

UMSI を使うには、初回だけ [tools/umsi/README.md](tools/umsi/README.md) の準備（Python 3.11 の別環境とモデルのダウンロード）が要る。
準備していないときは UMSI だけ飛ばして残り 2 つで計算する（`--no-umsi` で明示的に外せる）。

- 撮る画面: 普段の画面（idle）と、アドバイスが変わった直後（pop、アニメーションの途中）
- モデル
  - **UMSI**（Fosco et al., UIST 2020）: グラフィックデザイン・UI の重要度と自然画像のサリエンスを予測する深層学習モデル。ゲーム画面は UI なので、主な根拠にはこれを使う
  - Spectral Residual（Hou & Zhang, 2007）: 古典的な画像サリエンスモデル
  - Itti-Koch 型のコントラストモデル（Itti et al., 1998 の簡略版）
- 指標: 画面全体のサリエンスのうちガイドAI の領域（キャラクター＋吹き出し）に入る割合（mass_share）、面積あたりの集中度（lift。1 で画面平均と同じ）、領域内の平均 z 値（nss_roi）
- 出力: `tools/saliency_out/`（`--out フォルダー` で変えられる）に report.md、ヒートマップ画像、results.json、検証に使ったページ（MHTML）、capture_info.json

2026-12-03 に条件 C1（TH-OH）で試した結果（1440×1000。ガイドAI の面積は low 4.3%、high 6.5%。low・high とも同じアドバイス文が出ていた）。
ページ、スクリーンショット、ヒートマップ、比較図は [UMSIモデル/](../UMSIモデル/) に保存してある。

| モデル | 画面 | ガイドAI に入る割合（low → high） | 面積あたりの集中度（low → high） |
| --- | --- | --- | --- |
| UMSI | idle | 10.1% → **23.1%**（2.3 倍） | 2.35 → **3.54** |
| UMSI | pop | 9.8% → **26.3%**（2.7 倍） | 2.28 → **4.03** |
| Spectral Residual | idle | 7.1% → 12.8%（1.8 倍） | 1.65 → 1.96 |
| Spectral Residual | pop | 7.2% → 11.9%（1.7 倍） | 1.67 → 1.82 |
| Itti 型 | idle | 8.9% → 12.7%（1.4 倍） | 2.08 → 1.95 |
| Itti 型 | pop | 8.9% → 14.0%（1.6 倍） | 2.07 → 2.14 |

- UMSI では、ガイドAI に集まる重要度が 2.3〜2.7 倍になった。うち約 1.5 倍は面積が大きくなった分で、残りは面積あたりの集中度が上がった分（約 1.5〜1.8 倍）。
- 古典的な 2 モデルでは 1.4〜1.8 倍で、面積あたりの集中度はあまり変わらない（増えた分の多くは大きさによる）。
- 画面全体で最も重要度が高い点は、UMSI では low・high ともガイドAI の領域（吹き出しのアドバイス文）にあった。
- ゲームは動いたまま撮るので、low と high で盤面は少し違う。1 条件・各 2 枚だけの比較。

静止画モデルなので、**動き（揺れ・跳ねる）と音の効果は入っていない**。これらを含めて確かめるには、
動画サリエンスモデル（TASED-Net、ViNet など）か視線計測が必要。

## テスト

```
node test/run-all.js
cd test && python -m pytest -q
```

Study 1 から引き継いだテストのうち、一部（JS 1 件、Python 18 件）は Study 1 の時点でコードとずれていて失敗する。
サーバーのロジックは Study 1 から変えていない（import の書き方と、上の表の変更だけ）。
