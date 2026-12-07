# Overcooked - 人間とAIの協調料理ゲーム

### [予備実験用リンク] **https://overcooked.onrender.com**
### [本実験用リンク] **https://overcooked-1.onrender.com**

人間プレイヤーとAIエージェントがリアルタイムで協力してサラダを作る、協調行動研究のためのWebベースゲームプラットフォーム

## 使用技術一覧

<p align="left">
  <img src="https://img.shields.io/badge/-JavaScript-F7DF1E.svg?logo=javascript&style=for-the-badge&logoColor=black">
  <img src="https://img.shields.io/badge/-HTML5-E34F26.svg?logo=html5&style=for-the-badge&logoColor=white">
  <img src="https://img.shields.io/badge/-CSS3-1572B6.svg?logo=css3&style=for-the-badge&logoColor=white">
  <img src="https://img.shields.io/badge/-Python-3776AB.svg?logo=python&style=for-the-badge&logoColor=white">
  <img src="https://img.shields.io/badge/-FastAPI-009688.svg?logo=fastapi&style=for-the-badge&logoColor=white">
  <img src="https://img.shields.io/badge/-WebSocket-010101.svg?logo=socketdotio&style=for-the-badge&logoColor=white">
</p>


<img src="images/scene.png" alt="ゲーム画面例"/>

## 目次

- [プロジェクト概要](#プロジェクト概要)
- [ゲームの特徴](#ゲームの特徴)
- [環境](#環境)
- [ディレクトリ構成](#ディレクトリ構成)
- [開発環境構築](#開発環境構築)
- [AIエージェント設定](#aiエージェント設定)
- [操作方法](#操作方法)
- [質問紙システム](#質問紙システム)
- [デプロイ（Render）](#デプロイrender)
- [Supabase 連携](#supabase-連携)
- [AI システム](#ai-システム)
- [テスト](#テスト)

## プロジェクト概要

Overcooked は、人間とAIの協調行動を研究するためのWebベースの料理ゲームです。人間プレイヤー（青）とAIエージェント（マゼンタ）が分割キッチン上で協力し、制限時間内にサラダの注文をこなします。

AIエージェントには「人間らしさ」を再現するパーソナリティパラメータとボルツマン合理性が組み込まれており、反応速度・判断精度・迷い・焦りなどを調整できます。実験は練習→ベースライン2試行（Task AIのみ）→Observer付き4試行（2×2参加者内計画：Task AI能力×Observer AI正確性、Williams Designラテン方格）の計6試行で構成され、ゲーム終了後にはPENS（Player Experience of Need Satisfaction）、Task AI信頼度、Observer AI信頼度の質問紙調査を実施し、AI間の信頼スピルオーバーやゲーム体験を定量的に評価します。

## ゲームの特徴

| 特徴 | 説明 |
| --- | --- |
| リアルタイム協調 | 人間とAIが同時にキッチンを動き回り、サラダを調理 |
| 分割キッチンマップ | 左右に分かれたキッチンで中継カウンターを介した連携プレイ |
| AIパーソナリティ | 12種のパラメータ + ボルツマン合理性で反応速度・精度・迷いなどを調整可能 |
| A*経路探索 | AIエージェントが最適経路を探索して移動 |
| デッドロック回避 | 人間とAIが衝突した際の自動回避機能 |
| 実験条件管理 | ベースライン2条件 + Observer付き4条件（2×2）をWilliams Designラテン方格で参加者に自動割当、全6試行の連続フローに対応 |
| PENS評価 | ゲーム終了後にTask AI信頼・Observer AI信頼・PENSの3部構成アンケートを実施 |

## 環境

| 技術 | バージョン・詳細 |
| --- | --- |
| JavaScript | ES6+ (バニラJS、ビルド不要) |
| Python | 3.x |
| FastAPI | WebSocket サーバー |
| Uvicorn | ASGI サーバー |
| HTML5 Canvas | 2D ゲーム描画 |

## ディレクトリ構成

```
.
├── index.html                 # ゲームのエントリーポイント
├── requirements.txt           # Python依存パッケージ（Render用）
├── render.yaml                # Render デプロイ設定
├── js/                        # フロントエンド（JavaScript）
│   ├── config.js              #   API/WebSocket URL動的解決
│   ├── constants.js           #   ゲーム定数（タイル種別・FSM状態）
│   ├── game.js                #   メインゲームループ・初期化
│   ├── state.js               #   グローバル状態管理
│   ├── player.js              #   人間プレイヤーの移動・操作
│   ├── agent.js               #   AIエージェントとのWebSocket通信
│   ├── observer.js            #   Observer AI とのWebSocket通信
│   ├── orders.js              #   注文管理システム
│   ├── drawing.js             #   Canvas描画処理
│   ├── map.js                 #   マップ読み込み・検証
│   └── map/                   #   マップ定義ファイル
│       ├── default.txt        #     対称キッチンレイアウト
│       └── test1.txt          #     非対称分割キッチン
├── server/                    # バックエンド（Python）
│   ├── main.py                #   FastAPI サーバー（API + 静的ファイル配信）
│   ├── agent_ai.py            #   AIエージェントファサード
│   ├── planner.py             #   TaskPlanner: 意思決定（ボルツマン合理性対応）
│   ├── executor.py            #   ActionExecutor: 経路探索・移動（ボルツマン合理性対応）
│   ├── observer_ai.py         #   Observer AI: 人間へのアドバイス生成
│   ├── models.py              #   共有データ構造・ユーティリティ・ボルツマン選択
│   ├── config.json            #   AIパーソナリティ設定
│   ├── condition.json         #   7条件のパラメータ定義（2×2 + 練習 + ベースライン2）
│   ├── laten.json             #   Williams Design ラテン方格（4×4）
│   ├── requirements.txt       #   Python依存パッケージ
│   └── start_server.sh        #   サーバー起動スクリプト
├── questionnaire/             # ゲーム後質問紙
│   ├── task_ai.html           #   質問紙HTML（Observer付き: 3ステップ / ベースライン: 2ステップ）
│   ├── questionnaire.js       #   質問紙ロジック・PENS
│   ├── styles.css             #   質問紙スタイル
│   ├── answer/                #   回答データ保存先（参加者ID・条件付きファイル名）
│   └── Instruction/           #   実験説明書（参加者配布用PDF・原稿）
├── css/                       # スタイルシート
│   └── styles.css             #   ゲーム画面のスタイル
├── images/                    # ゲームアセット（PNG画像）
├── test/                      # テストファイル
│   ├── *.test.js              #   JavaScriptテスト
│   ├── test_*.py              #   Pythonテスト
│   └── run-all.js             #   テストランナー
├── paper/                     # 論文関連
│   ├── 1.intro.md             #   Introduction構成メモ
│   ├── 2.related_work.md      #   Related Work構成メモ
│   ├── 3.experiment.md        #   Experiment構成メモ
│   └── interview_guide.md     #   半構造化インタビューガイド
└── chore/                     # 設計メモ・ドキュメント
    └── instruction.md         #   技術設計ノート
```

## 開発環境構築

### 1. リポジトリのクローン

```bash
git clone https://github.com/<your-username>/overcooked.git
cd overcooked
```

### 2. Python サーバーのセットアップ

```bash
cd server

# 仮想環境を作成・有効化
python -m venv venv
source venv/bin/activate   # Windows: venv\Scripts\activate

# 依存パッケージをインストール
pip install -r requirements.txt
```

### 3. サーバーの起動

```bash
# server/ ディレクトリ内で実行
./start_server.sh
# または
python main.py
```

サーバーが起動すると静的ファイル配信も含め、以下のエンドポイントが利用可能になります。

| エンドポイント | 種別 | 説明 |
| --- | --- | --- |
| `http://localhost:8765/` | 静的 | ゲーム画面（index.html） |
| `ws://localhost:8765/ws` | WebSocket | Task AI（AIエージェント）とのリアルタイム通信 |
| `ws://localhost:8765/ws/observer` | WebSocket | Observer AI（アドバイス生成）との通信 |
| `http://localhost:8765/config` | GET | AIパーソナリティ設定の取得 |
| `http://localhost:8765/map` | GET | マップデータの取得 |
| `http://localhost:8765/conditions` | GET | 全実験条件リストの取得 |
| `http://localhost:8765/condition` | POST | 実験条件の切替（config.json更新 + personality再読込） |
| `http://localhost:8765/latin/{pid}` | GET | 参加者IDに基づくラテン方格の条件順序取得 |
| `http://localhost:8765/questionnaire` | POST | 質問紙回答の保存（ローカルJSON + Supabase） |

ブラウザで `http://localhost:8765` を開くとゲームが開始します。別途フロントエンド用のHTTPサーバーを起動する必要はありません。

## AIエージェント設定

`server/config.json` でAIエージェントの振る舞いを細かく調整できます。

### パーソナリティパラメータ

| パラメータ | デフォルト値 | 説明 |
| --- | --- | --- |
| `think_time_base` | 0.3 | 反応速度のベース（秒）。低い=速い |
| `think_time_variance` | 0.3 | 反応速度のランダム幅（秒） |
| `accuracy` | 0.85 | 判断力（0.0=ミスだらけ, 1.0=完璧） |
| `optimal_rate` | 0.7 | 最適行動を取る確率 |
| `hesitation_rate` | 0.15 | タスク切替時に迷う確率 |
| `detour_rate` | 0.1 | 寄り道する確率（最短ルートを外れる） |
| `side_preference` | 0.5 | キッチンの好み（0.0=左, 1.0=右） |
| `urgency_threshold` | 12 | 焦り始める注文残り秒数 |
| `panic_error_bonus` | 0.15 | 焦り時のミス増加率 |
| `hl_boltzmann_rational` | false | 高レベル（タスク選択）にボルツマン合理性を適用 |
| `ll_boltzmann_rational` | false | 低レベル（移動・タイル選択）にボルツマン合理性を適用 |
| `hl_temp` | 1.0 | 高レベル温度（低い=ランダム, 高い=合理的） |
| `ll_temp` | 1.0 | 低レベル温度（高い=効率的, 低い=非効率） |

### ゲーム設定

| 設定 | デフォルト値 | 説明 |
| --- | --- | --- |
| `randomize` | `true` | パーソナリティパラメータを範囲内でランダム化 |
| `map` | `"test1"` | 使用するマップファイル名 |
| `spawn` | `true` | プレイヤーの初期配置を有効化 |
| `time_limit` | `30` | ゲームの制限時間（秒） |
| `observer_accuracy` | `"high"` | Observer AIの正確性モード（`"high"`: 正確 / `"low"`: 約60%不正確） |

## 操作方法

| キー | アクション |
| --- | --- |
| `↑` `↓` `←` `→` | プレイヤーの移動 |
| 方向キー2回押し | 対面のオブジェクトに対してアクション（拾う/置く/切る/配膳） |

### ゲームの流れ

1. **材料を取る** — トマト・レタスのクレートから素材を取得
2. **切る** — まな板に置いて切る（2秒）
3. **盛り付ける** — 皿スタックでカット済み材料を皿に乗せてサラダを完成
4. **配膳する** — 完成したサラダを配膳口に運んで得点（+10点）

注文には30秒の制限時間があり、次々と新しい注文が発生します。AIエージェントと役割分担しながら効率的にこなしましょう。

### 実験条件（condition.json）

実験条件は「Task AI能力」（高/低）×「Observer AI正確性」（高/低/なし）で構成されています。ベースライン2条件（Observer なし）+ Observer付き4条件（2×2参加者内計画）+ 練習1条件の計7条件です。

| 条件 | Task AI能力 | Observer AI正確性 | 略称 | hl_temp | accuracy |
| --- | --- | --- | --- | --- | --- |
| C1 | 高 | 高 | TH-OH | 3 | 0.92 |
| C2 | 高 | 低 | TH-OL | 3 | 0.92 |
| C3 | 低 | 高 | TL-OH | 35 | 0.40 |
| C4 | 低 | 低 | TL-OL | 35 | 0.40 |
| 練習 | 中 | 高 | - | 15 | 0.65 |
| BL1 | 高 | なし | Baseline高 | 3 | 0.92 |
| BL2 | 低 | なし | Baseline低 | 35 | 0.40 |

#### 実験フロー

```
練習 → BL1/BL2（ベースライン2試行） → C1〜C4（Observer付き4試行）
```

- ベースライン順序は参加者IDでカウンターバランス（奇数ID: 高→低、偶数ID: 低→高）
- Observer付き4条件はWilliams Designラテン方格（`laten.json`、4×4）により提示順序が自動決定され、順序効果と1次キャリーオーバー効果が統制されます
- ベースライン試行の質問紙はCPU信頼→PENSの2ステップ（Observer信頼の回答は-1で記録）

## 質問紙システム

ゲーム終了後、質問紙が表示されます。Observer付き試行では3ステップ、ベースライン試行では2ステップです。

**Observer付き試行（3ステップ）:**
1. **Task AI（CPU）信頼質問**（12問） — CPUの信頼性・誠実さ・協調性の7段階評価
2. **Observer AI（アドバイスAI）信頼質問**（12問） — アドバイスAIの信頼性・正確性の7段階評価
3. **PENS**（22問） — ゲーム体験の7段階評価（Ryan, Rigby, & Przybylski, 2006）

**ベースライン試行（2ステップ）:**
1. **Task AI（CPU）信頼質問**（12問）
2. **PENS**（22問）
※ Observer信頼の回答は `-1` としてDBに記録されます
   - 有能感（5問）、自律感（5問）、没入感（6問）、操作性（3問）、関係性（3問）

回答データは `questionnaire/answer/` ディレクトリにJSON形式で保存されます。ファイル名には参加者ID・条件番号・試行番号が含まれます（例: `ans_p1_c3_t2_20260204_123456.json`）。

## デプロイ（Render）

本プロジェクトは [Render](https://render.com/) の Web Service として1サービスでデプロイできます。

- **Render ダッシュボード**: https://dashboard.render.com/web/srv-d60qtsaqcgvc7384bm3g

### 自動デプロイ

1. GitHub リポジトリを Render に接続
2. リポジトリルートの `render.yaml` が自動検出され、サービスが作成される
3. デプロイ完了後、提供URLでゲームにアクセス可能

### 手動設定

| 項目 | 値 |
| --- | --- |
| Runtime | Python |
| Build Command | `pip install -r requirements.txt` |
| Start Command | `cd server && python main.py` |
| 環境変数 `PORT` | Render が自動設定（デフォルト 10000） |
| 環境変数 `SUPABASE_URL` | (任意) Supabase プロジェクト URL |
| 環境変数 `SUPABASE_KEY` | (任意) Supabase `anon` (公開) キー |

## Supabase 連携

アンケート回答を [Supabase](https://supabase.com/) に自動保存できます。設定はオプションで、未設定の場合は従来通りローカル JSON 保存のみで動作します。

- **Supabase ダッシュボード**: https://supabase.com/dashboard/project/nmvrhyjwcvjagkykzgsb

参加者ごとに動的テーブル（例: `20260209_121824_id_2`）が作成され、6試行分（ベースライン2 + Observer付き4）の回答が行として挿入されます。

### 1. Supabase プロジェクトを作成

[Supabase ダッシュボード](https://supabase.com/dashboard) で新規プロジェクトを作成します。

### 2. RPC 関数を作成

SQL Editor で以下を実行し、動的テーブル作成用の関数を登録します。

```sql
CREATE OR REPLACE FUNCTION create_experiment_table(table_name TEXT)
RETURNS VOID AS $$
BEGIN
    EXECUTE format('
        CREATE TABLE IF NOT EXISTS %I (
            id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
            participant_id INT,
            score INT,
            trial INT,
            condition INT,
            cpu_q1 INT, cpu_q2 INT, cpu_q3 INT, cpu_q4 INT,
            cpu_q5 INT, cpu_q6 INT, cpu_q7 INT, cpu_q8 INT,
            cpu_q9 INT, cpu_q10 INT, cpu_q11 INT, cpu_q12 INT,
            obs_q1 INT, obs_q2 INT, obs_q3 INT, obs_q4 INT,
            obs_q5 INT, obs_q6 INT, obs_q7 INT, obs_q8 INT,
            obs_q9 INT, obs_q10 INT, obs_q11 INT, obs_q12 INT,
            pens_comp_q1 INT, pens_comp_q2 INT, pens_comp_q3 INT,
            pens_comp_q4 INT, pens_comp_q5 INT,
            pens_auto_q1 INT, pens_auto_q2 INT, pens_auto_q3 INT,
            pens_auto_q4 INT, pens_auto_q5 INT,
            pens_pres_q1 INT, pens_pres_q2 INT, pens_pres_q3 INT,
            pens_pres_q4 INT, pens_pres_q5 INT, pens_pres_q6 INT,
            pens_ctrl_q1 INT, pens_ctrl_q2 INT, pens_ctrl_q3 INT,
            pens_relat_q1 INT, pens_relat_q2 INT, pens_relat_q3 INT,
            has_observer BOOLEAN,
            total_trials INT,
            created_at TIMESTAMPTZ DEFAULT NOW()
        );
    ', table_name);

    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', table_name);
    EXECUTE format(
        'CREATE POLICY "Allow insert" ON %I FOR INSERT WITH CHECK (true);', table_name
    );
    EXECUTE format(
        'CREATE POLICY "Allow select" ON %I FOR SELECT USING (true);', table_name
    );

    NOTIFY pgrst, ''reload schema'';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
```

### 3. 環境変数を設定

Supabase ダッシュボードの **Settings > API** から値を取得し、`server/.env` に設定します。

| 環境変数 | 値 |
| --- | --- |
| `SUPABASE_URL` | プロジェクト URL（例: `https://xxxxx.supabase.co`） |
| `SUPABASE_KEY` | `anon` `public` キー |

ローカル開発時は `SUPABASE_URL` / `SUPABASE_KEY` を設定しなければ Supabase 連携はスキップされます。

## AI システム

本プロジェクトには2つの AI が搭載されています。

### Task AI（agent_ai.py）

人間プレイヤーと一緒にゲームをプレイする AI エージェント。画面上でマゼンタ色のキャラクターとして表示されます。

**アーキテクチャ:**

| モジュール | 役割 |
| --- | --- |
| `agent_ai.py` | ファサード。性格パラメータに基づく遅延・揺らぎを加え、タスクコミットメントを管理 |
| `planner.py` | 盤面状態をスキャンし、優先度付きタスク候補から次の行動を決定 |
| `executor.py` | A\*経路探索でターゲットへ移動し、隣接時にインタラクトを実行 |

**主な挙動:**

1. **タスク決定** — 盤面上のカット済み材料・包丁台・注文状況をスキャンし、優先度付きの候補リストから次のタスクを選択（serve > assemble > cut > get_ingredient など）
2. **タスクコミットメント** — 一度決めたタスクを数ティック継続し、頻繁なタスク切替を防止。ただし完成サラダ提供など高優先度タスクは即座に割り込み可能
3. **人間との協調** — 人間が取り組んでいる材料を検出し、重複しない材料を優先的に担当
4. **リレー連携** — 分割マップでは中継カウンターを介してアイテムを受け渡し。自分のゾーンで完結できないタスク（提供口が反対側にある等）はリレーで対応
5. **人間らしさ** — 反応遅延・タスク切替時の迷い・パニック時のミス・方向ミスなどを性格パラメータで制御

### Observer AI（observer_ai.py）

ゲーム盤面と Task AI の内部状態を分析し、人間プレイヤーに最適な行動をリアルタイムでアドバイスする AI。画面上部のアドバイスボックスに表示されます。

**正確性モード:**

Observer AIには2つの正確性モードがあり、`condition.json`の`observer_accuracy`フィールドで条件ごとに切り替わります。

| モード | 設定値 | 動作 |
| --- | --- | --- |
| 高正確 | `"high"` | ゲーム状態を正確に分析し、Task AIの実際のタスクに基づいた適切な助言を生成 |
| 低正確 | `"low"` | 約60%の確率でAIタスク情報を改変した不正確な助言を生成（材料の入替、タスク種別の誤認等） |

**通信フロー:**

```
Frontend (observer.js)            Server (main.py)
  │                                  │
  ├─ WebSocket /ws/observer ────────►├─ observer_ai.py
  │   (2フレームごとに game state)   │   ├─ agent_ai の _committed_task を参照
  │                                  │   ├─ 人間の到達可能範囲を BFS で計算
  │◄──────── advice JSON ────────────┤   └─ 最適アドバイスを生成
  │                                  │
  └─ #adviceContent に表示           │
```

**AI 協調ロジック（中核）:**

Observer AI は Task AI の現在タスク（`_committed_task`）を直接参照し、人間と AI の役割分担を最適化するアドバイスを生成します。

| 状態 | 条件 | アドバイス例 |
| --- | --- | --- |
| 完成サラダ所持 | 提供口が到達可能 | 「完成サラダを提供口へ持っていきましょう！」 |
| 完成サラダ所持 | 提供口が到達不可 | 「リレーカウンターに置いてAIに届けてもらいましょう」 |
| 不完全サラダ所持 | AI が不足材料を準備中 | 「AIが○○を切っています。カット完了を待ちましょう」 |
| 皿所持 | AI がカット中 | 「AIが○○を切っています。カット完了したら盛り付けましょう」 |
| 生材料所持 | AI が同材料カット中 | 「AIが同じトマトを切っています。レタス側の作業を担当しましょう」 |
| 生材料所持 | AI が別材料カット中 | 「AIが別の材料を切っています。あなたはトマトを切って分担しましょう」 |
| カット済み所持 | AI が皿取得中 | 「AIが皿を取りに行っています。カウンターに置いてAIの盛り付けに備えましょう」 |
| 何も持っていない | リレーにアイテムあり | 「AIがリレーに完成サラダを置きました！受け取って提供口へ運びましょう」 |
| 何も持っていない | AI が提供中 | 「AIがサラダを提供中です。次の注文に向けて材料を準備しましょう」 |
| 何も持っていない | AI がリレー運搬中 | 「AIがリレーカウンターへ運んでいます。受け取る準備をしましょう」 |
| 何も持っていない | AI がトマト担当 | 「AIがトマトを取りに行っています。あなたはレタスを担当しましょう」 |

**アドバイスの表示タイプ:**

| タイプ | 色 | 用途 |
| --- | --- | --- |
| `urgent` | 赤 | 即座に行動すべき状況（完成サラダの提供、リレーの受取など） |
| `action` | 青 | 具体的な次のアクション（切る、盛り付ける、材料を取るなど） |
| `info` | グレー | 状況説明・待機指示 |

## テスト

```bash
# JavaScript テスト
node test/run-all.js

# Python テスト（test/ ディレクトリ内で実行）
cd test
python -m pytest test_planner.py test_models.py test_observer.py -v
```

[トップへ戻る](#overcooked---人間とaiの協調料理ゲーム)
