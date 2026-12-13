# Study 2 をオンライン実験として公開する手順

サーバーは Render に置き、回答は Supabase に保存する。
最初に 1 回だけ、1 と 2 を行う。

| 置き場所 | 中身 |
| --- | --- |
| Render（`overcooked-study2`） | ゲーム・Task AI・ガイドAI のサーバー。本実験は `/`、SalienceCheck は `/salience-check/` |
| Supabase（Study 2 用の新しいプロジェクト） | `s2_answers`（本実験のアンケート）、`s2_salience_check`（SalienceCheck） |

## 1. Supabase の準備

1. https://supabase.com/dashboard で **New project** を作る（Region は Tokyo）。
2. 左の **SQL Editor** を開き、[supabase/schema.sql](supabase/schema.sql) の中身をすべて貼り付けて **Run** を押す。
   - テーブル `s2_answers`・`s2_salience_check` と、分析用のビュー `s2_answers_flat` ができる。
   - **予備実験のときに作ったプロジェクトをそのまま使う場合も、もう一度全部を Run する**（2×2×2 の列 `teammate_ability`・`guide_ability`・`guide_salience` がそろい、`has_observer` は消え、ビューが作り直される。既存のデータは消えない）。
3. **Project Settings → API Keys** で、次の 2 つを控える。
   - Project URL（`https://xxxxx.supabase.co`）
   - **Secret key**（`sb_secret_...`）。Legacy タブの `service_role` キーでもよい。
   - `publishable` / `anon` キーは使わない。テーブルは RLS で閉じてあり、公開キーでは書き込めない。

Secret key はデータベースを自由に読み書きできるキーなので、Render の環境変数以外には書かない（git に入れない）。

## 2. Render の準備

1. https://dashboard.render.com で **New → Blueprint** を選び、GitHub のリポジトリ `sotassss/Overcooked-Master` をつなぐ。
2. Branch に `main` を選ぶ。リポジトリのトップの [render.yaml](../../render.yaml) が読み込まれ、サービス `overcooked-study2` が表示される。
3. 環境変数を聞かれるので、1 で控えた値を入れる。
   - `SUPABASE_URL`: Project URL
   - `SUPABASE_SECRET_KEY`: Secret key
4. **Apply** を押すとビルドとデプロイが始まる。数分で `https://overcooked-study2-xxxx.onrender.com` のような URL ができる。

以後は `main` に push するたびに自動でデプロイし直される（`study2/` の中が変わったときだけ）。

## 3. 動作確認（毎回の募集の前に）

1. `https://<URL>/healthz` を開き、`"db": true` になっていることを確かめる。`false` なら環境変数が入っていない。
2. `https://<URL>/check.html` を開き、参加者 ID に確認用の番号（例: `9001`）を入れて 8 試行を最後まで通す。
   本番用の `https://<URL>/` でも、同意書のフォームがログインなしで開けることを確かめる。
3. Supabase の **Table Editor** で `s2_answers` に 8 行（試行 1〜8）入っていて、`teammate_ability`・`guide_ability`・`guide_salience` が埋まっていることを確かめる。
4. SalienceCheck も使うなら `https://<URL>/salience-check/` で同じように確かめ、`s2_salience_check` を見る。
5. 確認用の行は Table Editor で消しておく（または分析で参加者 ID 9000 番台を除く）。

## 参加者に渡す URL

| 実験 | URL |
| --- | --- |
| 本実験（本番用: 同意書 → 練習 → 8 試行） | `https://<URL>/` |
| 本実験（チェック用: すぐ 8 試行。動作確認・見比べ用。回答は `run_mode = check`） | `https://<URL>/check.html` |
| SalienceCheck | `https://<URL>/salience-check/` |

参加者 ID は Williams Design の行（`(ID - 1) mod 8 + 1`）を決めるので、参加者ごとに重ならない番号を 1 から順に渡す。
8 人ごとに全行がそろう。途中で抜けた人が出たら、同じ行になる番号（抜けた ID ＋ 8 の倍数）で補充する。

## データの取り出し

- Table Editor で `s2_answers_flat`（本実験。信頼尺度を 1 項目 1 列にしたもの）または `s2_salience_check` を開き、**Export → CSV**。
- `answers` 列に全項目（`cpu_q*`・`obs_q*`・`pens_*`）、`raw` 列にブラウザーが送った内容がそのまま入っている。
- 同じ参加者が送信をやり直すと、同じ試行の行が 2 つ入ることがある。`received_at` の新しいほうを使う。

## 知っておくこと

- **Render の無料プランは、15 分アクセスがないと止まる。** 次のアクセスで起動するまで 1 分ほどかかる。募集の直前に一度 URL を開いておく。
  参加者が多い期間だけ有料プラン（Starter）にすると止まらなくなる。
- **Render のディスクは消える。** サーバーも回答を `questionnaire/answer/` に JSON で書くが、デプロイし直すと消える。残るのは Supabase だけ。
- **同時参加:** 参加者（ブラウザーのタブ）ごとに Task AI・ガイドAI・条件を分けて持つので、同時に何人参加しても条件は混ざらない。
  ただし同じ人が同じ実験を 2 つのタブで開くと、それぞれ別の参加者として扱われる。
- **ローカルで動かすとき**は今までどおり `cd server && python main.py`。環境変数を設定しなければ Supabase には送らない。
