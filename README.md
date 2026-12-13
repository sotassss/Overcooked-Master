# Overcooked-Master

人間×AI 協調クッキングゲームを使った、AI への信頼（トラスト・スピルオーバー）に関する修士研究のリポジトリ。
研究全体の構成と各 Study の位置づけは [docs/研究計画.md](docs/研究計画.md) を参照。

## オンライン実験（Study 2 本実験、Render）

| 用途 | URL |
| --- | --- |
| 本番用（同意書 → 練習 → 8 試行 → 実験後インタビュー） | https://overcooked-study2.onrender.com/ |
| チェック用（すぐ試行 1 から。回答は `run_mode = check`） | https://overcooked-study2.onrender.com/check.html |
| SalienceCheck（予備実験） | https://overcooked-study2.onrender.com/salience-check/ |
| サーバーの状態（`"db": true` なら Supabase に保存できる） | https://overcooked-study2.onrender.com/healthz |

`main` に push すると自動でデプロイし直される（実験の時間帯は push しない）。無料プランなので、15 分アクセスがないと止まり、次に開くと起動に 1 分ほどかかる。
手順は [study2/本実験/DEPLOY.md](study2/本実験/DEPLOY.md)。

| フォルダー | 中身 |
| --- | --- |
| [docs/](docs/) | 研究計画（研究全体のストーリーと Study の分割方針） |
| [study1/](study1/) | **Study 1：現象の発見。** CHI PLAY 2026 の実験。ゲーム・サーバー・質問紙・分析・論文原稿・インタビュー記録。公開版の論文 PDF は [study1/publications/](study1/publications/) |
| [study2/](study2/) | **Study 2：メカニズムの検証。** Study 1 と同じ盤面で、タスクAIの能力 × ガイドAIの能力 × ガイドAIのサリエンスの 2×2×2 参加者内計画。本実験・SalienceCheck・UMSI による事前検証 |
| [study3/](study3/) | **Study 3：応用（動的な信頼校正）。** 新しいゲーム [Kitchen Rush（仮）](study3/kitchen-rush/) と、ひょっこり型ロボット（[ロボ/](study3/ロボ/)） |

## git に入れていないもの

- `study1/Overcooked/`：Study 1 の元リポジトリ（別の git リポジトリ）
- `*.h5`：UMSI の学習済みモデル（GitHub の 100MB 上限を超えるため）
- `study1/questionnaire/AmazonGift/`、`study2/謝礼/`：謝礼のギフトカード
- `.venv/`、`node_modules/`、`__pycache__/`
