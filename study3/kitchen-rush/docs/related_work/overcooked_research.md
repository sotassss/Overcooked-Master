# 関連研究：Overcooked を題材にした HCI・チーム研究

- 作成日: 2026-11-19 ／ 更新: 2026-11-22（各リンク先のアブストラクト・本文を確認して書き直し）
- 目的: 「動く会場・多食材で難易度を上げた協力クッキングゲーム」（[../requirements.md](../requirements.md)）の研究上の位置づけを整理する
- ⚠ は本文で数値を確認できなかった項目

Overcooked 研究は「A. 市販の Overcooked! 2 をそのまま使う（難しいが改造・AI統合ができない）」と「B. 研究用の再現環境を使う（制御しやすいが単純すぎるという批判がある）」の2系統に分かれる。

---

〇 市販 Overcooked! 2 を使った研究（系統A）

[CHAOPT: A Testbed for Evaluating Human-Autonomy Team Collaboration Using the Video Game Overcooked!2](https://par.nsf.gov/biblio/10173020-chaopt-testbed-evaluating-human-autonomy-team-collaboration-using-video-game-overcooked)（2020, IEEE SIEDS）
→ 改造なしの Overcooked! 2 を、人間×自律エージェントのチーム研究用テストベッドとして提案した。AI役は Wizard of Oz（人間が音声を加工してAIを演じる）で再現している。COVID-19 のためパイロットのみで、参加者は9名（熟練した協力者とペアで6ステージ）。ゲームログから生産的な行動（PCA）、チームの熟練度スコア、役割への貢献度（CRC）を定義し、これらがステージ間・プレイヤー間の差を区別できることを示した。PCA の長さとスコアは負に相関した（r = −.75）。今後の課題として、難易度を「動線の効率・レシピの工程数・注文の種類数」で定量化することを挙げている。また、市販版では「キッチンの配置がプレイ中に突然変わる」ことが役割の組み直しを強いると記述している。

[Two Many Cooks: Understanding Dynamic Human-Agent Team Communication and Perception Using Overcooked 2](https://arxiv.org/abs/2110.03071)（2021, AAAI Fall Symposium AI-HRI）
→ CHAOPT の後続となる**研究計画で、結果はない**。相手を人間と信じさせる条件とAIと信じさせる条件を比べる計画で、実際の相手はどちらも Wizard of Oz の協力者である。低負荷3ステージ・高負荷3ステージで、コミュニケーションの質（指示が受け入れられた割合）、チームの知覚、負荷、成績を測る。参加者は約102名を予定。「タスク負荷が高いほどコミュニケーションと成績が下がり、AI条件ではより大きく下がる」と仮説を立てている。

[Motivational Climate Effects on Communications, Emotional-Social States, and Performance in Collaborative Gaming Environment](https://arxiv.org/abs/2511.17513)（2025, arXiv プレプリント）
→ 3人チーム20組（各チームに協力者1名、未経験の参加者40名）を、支援的な雰囲気（PS）と中立・非支援的な雰囲気（NU）に分け、**難易度が上がる3ステージ**を遊ばせた。PS は**低難易度では有意に高い成績を出したが、難易度が上がるとその差は消えた**。PS では行動志向・事実的・感情的な発話が多く、NU では不確実性やタスクに関係のない発話が多かった。どちらの条件でも難易度とともに発話の割合が増えた。PS はすべての難易度で集団効力感が高かった。⚠ 統計値は未確認。

[A Recipe for Success: The Effect of Dyadic Communication and Cooperative Gameplay on Subsequent Non-gaming Task Performance](https://pure.psu.edu/en/publications/a-recipe-for-success-the-effect-of-dyadic-communication-and-coope/)（2021, Human Communication Research 47(4)）
→ Overcooked 2 を「1人で遊ぶ」「会話ありのペアで遊ぶ」「会話なしのペアで遊ぶ」の条件で比べ、その後にコミュニケーションが必要なパズル課題を2つ行わせた。ゲーム中の会話は後の課題の成績には不要で、むしろ悪影響の可能性があった。協力プレイの効果は、会話を通じた協力規範の形成では説明しにくいと論じている。⚠ サンプルサイズは未確認。

---

〇 研究用環境を拡張・高難度化した研究（系統B）

[OvercookedV2: Rethinking Overcooked for Zero-Shot Coordination](https://arxiv.org/abs/2503.17821)（2025, arXiv, Oxford FLAIR）
→ 元の Overcooked-AI で起きるゼロショット協調の失敗は、協調そのものの難しさではなく、**経験していない状態に入ること（状態の網羅不足）**が主な原因だと示した。学習の開始状態を増やすだけで、self-play と cross-play の差が大きく縮んだ。そのため元の環境はベンチマークとして不十分だと結論し、部分観測、複数の食材、一部のエージェントにしか見えないレシピ表示、途中で変わるレシピ、レシピを動作で「やって見せる」ステージを追加した。既存の手法はどれも新しいステージを解けなかった。

[The Overcooked Generalisation Challenge: Evaluating Cooperation with Novel Partners in Unknown Environments Using Unsupervised Environment Design](https://arxiv.org/abs/2406.17949)（2024/2025, TMLR）
→ 見たことのないステージで、初めて組む相手と協調できるかを評価するベンチマーク。教師エージェントがステージ（壁・食材・鍋などの配置）を自動生成し、それで学習させる（OvercookedUED、JAX 実装）。既存の手法は新しいステージにほとんど汎化せず、部分的に汎化できたのは PAIRED と SoftMoE の組み合わせだけだった。狭い通路や物同士の距離が長いステージで失敗が多かった。ステージは静的で、プレイ中の構造の変化は扱っていない。

[Co-Overcooked: Cognitive Constraints on Partner Modeling in Human-AI Team Composition](https://escholarship.org/uc/item/39n1g8g6)（2026, CogSci）
→ 人間と LLM エージェントが4人で協力する自作のクッキングゲーム。被験者内計画（N = 40）で、人間とAIの比率（4:0、3:1、2:2、1:3）を変えた。比率の効果は非線形で、3:1 と 1:3 は AI だけのチームより成績が低く、2:2 は人間とAIが自然に1対1で組むことで成績が高かった。複数の人間が同じAIについて異なる予測を持つ「期待の衝突」を、混成チームに特有の難しさとして挙げ、AIごとに担当する人間を決める「認知的オーナーシップ」を設計原則として提案している。

[Improving the State of the Art for Training Human-AI Teams: Technical Report #3 — Analysis of Testbed Alternatives](https://arxiv.org/abs/2309.03213)（2023, Sonalysts / ASU 技術レポート）
→ 人間×AIチーム研究のテストベッド候補を、150点満点の基準で比べた。CHAOPT（改造なしの市販版）は改造できずAIと接続できないため「自分たちの研究には適さない」とし、改造版なら候補になりうるとして Overcooked 風の再現環境5つも評価した。しかし最終評価では、**Overcooked 系はすべて下位**だった（市販版 36/27点、Carroll らの Onion Soup 59/59点、Salad 62/66点）。上位は ASIST（Minecraft）、Neverwinter Nights、BW4T だった。評価では、物理的な忠実度よりも心理的・認知的な忠実度が重要だと論じている。

[Overcooked-AI（GitHub）](https://github.com/HumanCompatibleAI/overcooked_ai) — Carroll et al.,「On the Utility of Learning about Humans for Human-AI Coordination」（2019, NeurIPS）
→ 人間×AI協調の標準ベンチマーク。標準の5ステージ（Cramped Room、Asymmetric Advantages、Coordination Ring、Forced Coordination、Counter Circuit）が広く使われている。関連する他の環境（gym-cooking など）は [../map.md](../map.md) を参照。

---

## 本研究の位置づけ（案）

1. **難しさと制御の両立**: 市販版は心理的忠実度が高いが、改造もAI統合もできない（CHAOPT、TR3）。研究用環境は制御しやすいが、状態空間が狭く簡単すぎる（OvercookedV2）。TR3 では Overcooked 系の再現環境も低く評価されており、「再現版を作れば十分」とは言えない。**市販版の難しさ（時間的な圧力、役割の組み直し、レシピの複雑さ）を研究用の制御下で再現すること**に意味がある。
2. **動的に変わる環境構造**: 市販版にはもともと「プレイ中に配置が変わる」キッチンがある（CHAOPT が言及）。ただし、それを**統制した独立変数**として人間×AI協調を調べた研究は、今回の調査範囲では見当たらなかった。先行研究で操作された難しさは、タスク負荷（Two Many Cooks、計画のみ）、難易度の段階（Motivational Climate）、レシピの変化（OvercookedV2）、未知のステージ（OGC）である。
3. **難易度の定義**: CHAOPT が提案した「動線の効率・レシピの工程数・注文の種類数」は、自作ゲームの難易度パラメータの根拠として使える。
4. **`study1/` の研究との接続**: 人間×AI の信頼研究（Task AI / Observer AI）を、より難しく動的な状況へ広げる。Co-Overcooked の「期待の衝突」や Two Many Cooks の「AIだと信じることによる知覚の違い」は、信頼の測定項目を設計するときの参考になる。

---

## 今後の調査 TODO

- [ ] ACM DL で「Overcooked」×「CHI / CHI PLAY / CSCW」を検索し、HCI系の会議論文を補う
- [ ] Motivational Climate と A Recipe for Success の統計値・サンプルサイズを本文で確認する
- [ ] 動的環境（moving platforms / changing layouts）での協調を扱ったゲーム研究を、Overcooked 以外も含めて探す
- [ ] 各論文の BibTeX を `references.bib` にまとめる
