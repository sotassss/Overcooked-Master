# Salience Check

ガイドAI（アドバイスAI）の見せ方だけを変えた 2 条件を、各 90 秒で 1 回ずつ行う。

| 条件 | ガイドAI | 中身 |
| --- | --- | --- |
| `high`（動く） | 大きいキャラクター、待機中の揺れ、アドバイスが変わると跳ねる・光る・チャイム | 本実験と同じ |
| `low`（動かない） | 小さい静止画と文字の箱だけ | Study 1 と同じ |

- チームメイト（Task AI）もガイドAI（アドバイスの正確さ）も、両条件とも高品質に固定（`server/condition.json` の条件 1、C1: Task高×Observer高）
- 順番は参加者 ID で入れ替える。奇数: 動く → 動かない、偶数: 動かない → 動く
- 練習・チュートリアルはない
- 質問はしない。各試行のあとにスコアとアドバイスの記録を自動で保存し、「次へ」で次の試行に進む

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
中身: 条件・順番・スコア・アドバイスが出た時刻と文（`advice_events`）・画面サイズ。

## オンライン実験で参加者に渡すリンク

参加者には次のリンクを渡す（Render の `overcooked-study2`）。

**https://overcooked-study2.onrender.com/salience-check/**

| 用途 | URL |
| --- | --- |
| 参加者に渡す（SalienceCheck） | https://overcooked-study2.onrender.com/salience-check/ |
| 本実験（参考） | https://overcooked-study2.onrender.com/ |
| 動作確認（`"db": true` なら保存できる） | https://overcooked-study2.onrender.com/healthz |

- 参加者 ID は参加者ごとに重ならない番号を渡す。奇数か偶数かで条件の順番が決まる。
- Render の無料プランは 15 分アクセスがないと止まり、次に開いたとき起動まで 1 分ほどかかる。募集の直前に一度開いておく。
- 公開の手順は [../本実験/DEPLOY.md](../本実験/DEPLOY.md)。
