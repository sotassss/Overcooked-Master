# Salience Check

ガイドAI（アドバイスAI）の見せ方だけを変えた 2 条件を、各 90 秒で 1 回ずつ行う。

| 条件 | ガイドAI | 中身 |
| --- | --- | --- |
| `high`（動く） | 大きいキャラクター、待機中の揺れ、アドバイスが変わると跳ねる・光る・チャイム | 本実験と同じ |
| `low`（動かない） | 小さい静止画と文字の箱だけ | Study 1 と同じ |

- チームメイト（Task AI）もガイドAI（アドバイスの正確さ）も、両条件とも高品質に固定（`server/condition.json` の条件 1、C1: Task高×Observer高）
- 順番は参加者 ID で入れ替える。奇数: 動く → 動かない、偶数: 動かない → 動く
- 練習・チュートリアルはない
- 各試行のあとに 4 問（7 件法）。項目は [salience_check.js](salience_check.js) 先頭の `SC_ITEMS` で変えられる

## 起動

ゲーム本体（js・css・images・サーバー）は [../本実験/](../本実験/) のものをそのまま使う。

```
cd ../本実験/server
python main.py
```

ブラウザーで `http://localhost:8765/salience-check/` を開く。

## データ

`answer/sc_p{参加者ID}_t{試行}_{high|low}_{日時}.json` に 1 試行 1 ファイルで保存する。
Supabase の設定があれば、本実験とは別のテーブル `s2_salience_check` にも入れる（[../本実験/DEPLOY.md](../本実験/DEPLOY.md)）。
オンラインでは `https://<Render の URL>/salience-check/` を参加者に渡す。
中身: 条件・順番・スコア・質問の回答・アドバイスが出た時刻と文（`advice_events`）・画面サイズ。
