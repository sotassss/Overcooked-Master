# Study 2: ガイドAIのサリエンスを高めた Overcooked 実験

[研究計画.md](../../docs/研究計画.md) の Study 2 の実装。Study 1（[study1/](../../study1/)）の構成をそのまま使い、
**ガイドAI（アドバイスAI）の見せ方だけ**を変えている。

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
| 試行 | ウォームアップ 1 ＋ ベースライン（アドバイスなし）2 ＋ 2×2 の 4（計 7） | **2×2 の 4 試行だけ**（全試行でアドバイスAI が出る。試行 1〜4） |

変えていないもの（Study 1 と比べられるように揃えている）

- 要因計画: Task AI 能力［高/低］× ガイドAI 正確性［高/低］の 2×2、Williams Design のラテン方格（`server/condition.json`、`server/laten.json`）
- マップ、制限時間、Task AI のパラメータ
- アドバイスの**中身とタイミング**（`server/observer_ai.py`、`js/observer.js` の表示ロジック）
- 質問紙（Task AI 信頼・ガイドAI 信頼・PENS）

## 実装の場所

| ファイル | 内容 |
| --- | --- |
| [js/guide_salience.js](js/guide_salience.js) | サリエンスの切り替え、効果音（Web Audio、音声ファイルなし）、アニメーションの開始 |
| [css/styles.css](css/styles.css) の末尾 | `body.salience-high` の見た目とアニメーション |
| [js/observer.js](js/observer.js) | `applyAdvice` から `guideOnAdvice` を呼ぶ（2 行追加） |
| [server/config.json](server/config.json) | `"guide_salience": "high"`、`"study": "study2"` |
| [server/main.py](server/main.py) | `/latin` が 2×2 の 4 試行だけを返す（ウォームアップ・ベースラインなし）。回答 JSON に `study` と `guide_salience` を記録 |
| [server/sessions.py](server/sessions.py) | 参加者（ブラウザーのタブ）ごとに Task AI・ガイドAI・条件を分けて持つ。オンラインで同時に何人参加しても条件が混ざらない |
| [server/db.py](server/db.py)、[supabase/schema.sql](supabase/schema.sql) | 回答を Supabase の `s2_answers`（本実験）と `s2_salience_check`（SalienceCheck）に保存する |

サリエンスは `server/config.json` の `guide_salience`（`high` / `low`）で決まる。
URL に `?salience=low` を付けると Study 1 と同じ見た目になる（事前検証や見比べ用）。

効果音の大きさと最短間隔は [js/guide_salience.js](js/guide_salience.js) の先頭の
`GUIDE_SOUND_GAIN`（既定 0.18）と `GUIDE_SOUND_MIN_INTERVAL_MS`（既定 1200 ms）で変えられる。

## 起動

```
pip install -r requirements.txt
cd server
python main.py          # http://localhost:8765/
```

`PORT` 環境変数でポートを変えられる（クライアントはページを配信したサーバーにつなぐ）。
デモ（本番の流れから事前説明・チュートリアル・練習だけを抜いたもの）は `http://localhost:8765/index.html?demo=1`。
参加者 ID を入れると「これから本番です！」から始まり、試行 1〜4 とアンケートは本番と同じ。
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
