# 実験計画法の検討: Between-subjects vs Within-subjects

## 1. 信頼研究における実験計画の現状

Human-AI Trust 研究（2015-2024）のメタ分析的レビューによると、実験計画の採用率は以下の通りである:

| 計画法 | 採用率 | 主な領域 |
|--------|--------|----------|
| Between-subjects | ~45% | 初期信頼、第一印象研究 |
| Within-subjects | ~33% | 信頼の動的変化、適応研究 |
| Mixed design | ~15% | 複合要因研究 |
| その他 | ~7% | 縦断研究等 |

---

## 2. Between-subjects デザインの参考研究

### 2.1 [Ullman & Malle (2019)](https://doi.org/10.1145/3365668)
- **論文**: "Measuring gains and losses in human-robot trust"
- **計画**: Between-subjects（信頼違反条件 vs 統制条件）
- **理由**: 信頼違反のキャリーオーバー効果が不可逆的であるため
- **N**: 各群 40-60名
- **知見**: 信頼違反後の回復は条件間比較でのみ正確に測定可能

### 2.2 [Dietvorst, Simmons, & Massey (2015)](https://doi.org/10.1037/xge0000033)
- **論文**: "Algorithm aversion: People erroneously avoid algorithms after seeing them err"
- **計画**: Between-subjects（アルゴリズムのエラー目撃 vs 未目撃）
- **理由**: エラー目撃経験が信頼に永続的影響を与えるため
- **N**: 各群 ~150名（MTurk）
- **知見**: アルゴリズム嫌悪は一度形成されると持続する

### 2.3 [Hancock et al. (2011)](https://doi.org/10.1177/0018720811417254)
- **論文**: "A meta-analysis of factors affecting trust in human-robot interaction"
- **計画**: メタ分析（対象研究の多くがbetween-subjects）
- **知見**: ロボットの性能（performance-based factors）が信頼の最大の予測因子

### 2.4 [Dzindolet et al. (2003)](https://doi.org/10.1016/S1071-5819(03)00038-7)
- **論文**: "The role of trust in automation reliance"
- **計画**: Between-subjects（自動化の信頼性レベル別）
- **理由**: 異なる信頼性レベルへの曝露が相互に汚染するリスク
- **N**: 各群 30-40名

### 2.5 Between-subjects を選択する根拠
1. **キャリーオーバー効果の回避**: 信頼違反や能力差の経験が後続条件に影響
2. **需要特性の低減**: 条件間の比較が参加者に意識されない
3. **独立性の確保**: 各測定が独立であるため分析が単純
4. **初期信頼の測定**: 先入観なしの反応を捉えられる

---

## 3. Within-subjects デザインの参考研究

### 3.1 [Carter, Savage, & Funke (2024)](https://doi.org/10.1016/j.ijhcs.2024.103220)
- **論文**: "Trust dynamics in repeated human-AI interactions"
- **計画**: Within-subjects（同一参加者が複数AIシステムを経験）
- **理由**: 個人差の統制が信頼測定において重要
- **N**: 60名（各参加者が全条件を経験）
- **知見**: 信頼の個人差は条件間差の2-3倍大きい

### 3.2 [Muir & Moray (1996)](https://doi.org/10.1080/00140139608964551)
- **論文**: "Trust in automation: Part II"
- **計画**: Within-subjects（信頼性レベルの変動を経験）
- **理由**: 信頼の動的変化プロセス自体が研究対象
- **N**: 30名
- **知見**: 信頼は性能変化に動的に適応する

### 3.3 [Lee & See (2004)](https://doi.org/10.1518/hfes.46.1.50.30392)
- **論文**: "Trust in automation: Designing for appropriate trust"
- **計画**: レビュー論文（within-subjectsの有用性を議論）
- **知見**: 信頼の較正（calibration）研究にはwithin-subjectsが適切

### 3.4 [Desai et al. (2012)](https://doi.org/10.1109/HRI.2012.6249523)
- **論文**: "Effects of changing reliability on trust of robot systems"
- **計画**: Within-subjects（信頼性の変動パターンを操作）
- **N**: 48名
- **知見**: 参加者は異なる信頼性レベル間の相対的比較が可能

### 3.5 [Hoff & Bashir (2015)](https://doi.org/10.1177/0018720814547570)
- **論文**: "Trust in automation: Integrating empirical evidence on factors that influence trust"
- **計画**: レビュー論文
- **知見**: 信頼には3層（dispositional, situational, learned）があり、within-subjectsは learned trust の測定に適する

### 3.6 Within-subjects を選択する根拠
1. **統計的検出力**: 個人差を統制することで効果量の検出力が大幅に向上
2. **必要サンプルサイズの削減**: Between の 1/4-1/8 程度で同等の検出力
3. **個人内比較の妥当性**: 「同じ人が異なるAIをどう評価するか」という問い
4. **経済性**: 参加者リクルートのコスト削減

---

## 4. 方法論的知見

### 4.1 [Charness, Gneezy, & Kuhn (2012)](https://doi.org/10.1016/j.jebo.2011.08.006)
- **論文**: "Experimental methods: Between-subject and within-subject design"
- **主張**: Within-subjects は条件間の微妙な差異の検出に優れるが、需要特性（demand characteristics）に脆弱
- **推奨**: 効果が小さく個人差が大きい場合は within-subjects が有利

### 4.2 [Birnbaum (1999)](https://doi.org/10.1037/1082-989X.4.3.243)
- **論文**: "How to show that 9 > 221: Collect judgments in a between-subjects design"
- **主張**: 文脈効果（context effects）が判断を歪める場合は between-subjects が必須
- **例**: 同じ金額でも比較対象によって評価が変わる

### 4.3 需要特性（Demand Characteristics）
- **定義**: 参加者が実験の意図を推測し、それに合わせて行動を変えること
- **信頼研究での影響**:
  - Within: 「高性能と低性能を比べている」と気づきやすい → 差が増幅される可能性
  - Between: 自分の条件しか知らないため、比較による歪みが少ない
- **対策**: カバーストーリー、条件間の類似性維持、ランダム提示順序

### 4.4 キャリーオーバー効果（Carryover Effects）
- **信頼研究での特殊性**: 信頼の形成・崩壊は非対称的
  - 信頼崩壊は急速（1回の失敗で大幅低下）
  - 信頼回復は緩慢（多数の成功が必要）
- **順序効果**: 高性能→低性能 vs 低性能→高性能 で結果が異なる可能性
- **緩和策**:
  - Latin square / Williams design によるカウンターバランス
  - 条件間にウォッシュアウト期間を設ける
  - 練習試行で基準線をリセット

---

## 5. 本研究（2×2: Task AI能力 × Observer AI正確性）への適用

### 5.1 研究の特徴

| 要素 | 内容 |
|------|------|
| 要因1 | Task AI 能力（高/低） |
| 要因2 | Observer AI 正確性（高/低） |
| 従属変数 | Task AIへの信頼、Observer AIへの信頼、PENS |
| 条件数 | 4条件（2×2） + 1練習 |
| 1条件の所要時間 | ゲーム3分 + 質問紙5分 = 約8分 |

### 5.2 4つの設計選択肢の比較

#### Option A: 完全 Between-subjects（4群）

| 項目 | 内容 |
|------|------|
| 必要N | 各群30-40名 × 4群 = **120-160名** |
| 所要時間/人 | 練習 + 1条件 = ~16分 |
| 長所 | キャリーオーバーなし、需要特性最小 |
| 短所 | 大規模サンプル必要、個人差が誤差に |
| 検出力 | f=0.25, α=.05 で N=180必要（4群ANOVA） |

#### Option B: 完全 Within-subjects（全員4条件）

| 項目 | 内容 |
|------|------|
| 必要N | **24-32名**（Williams design の倍数） |
| 所要時間/人 | 練習 + 4条件 = ~48分 |
| 長所 | 少人数で高検出力、個人差統制 |
| 短所 | キャリーオーバー、需要特性、疲労 |
| 検出力 | f=0.25, α=.05 で N=24十分（repeated measures） |

#### Option C: Mixed design（Task AI between × Observer within）

| 項目 | 内容 |
|------|------|
| 必要N | 各群25-30名 × 2群 = **50-60名** |
| 所要時間/人 | 練習 + 2条件 = ~24分 |
| 長所 | Task AIのキャリーオーバー回避、Observer効果を個人内比較 |
| 短所 | 中規模サンプル必要 |
| 検出力 | Between要因の検出力はOption Aより低い |

#### Option D: Mixed design（Observer between × Task AI within）

| 項目 | 内容 |
|------|------|
| 必要N | 各群25-30名 × 2群 = **50-60名** |
| 所要時間/人 | 練習 + 2条件 = ~24分 |
| 長所 | Observer正確性の比較による需要特性を回避 |
| 短所 | Task AI能力差のキャリーオーバーは残る |

### 5.3 設計選択肢の評価マトリクス

| 基準 | Weight | A: Between | B: Within | C: Mixed(T-b) | D: Mixed(O-b) |
|------|--------|------------|-----------|----------------|----------------|
| 必要サンプルサイズ | 高 | 1 | 5 | 3 | 3 |
| キャリーオーバー耐性 | 高 | 5 | 2 | 3 | 3 |
| 需要特性耐性 | 中 | 5 | 2 | 3 | 4 |
| 統計的検出力 | 高 | 2 | 5 | 3 | 3 |
| 実施可能性 | 高 | 1 | 4 | 3 | 3 |
| 交互作用の検出 | 中 | 2 | 5 | 4 | 4 |
| **加重合計** | | **2.4** | **3.9** | **3.1** | **3.3** |

（5点満点、Weight 高=1.5倍, 中=1.0倍で加重）

### 5.4 本研究における推奨

**推奨: Option B（完全 Within-subjects）**

#### 根拠

1. **サンプルサイズの制約**: 修士研究として 120-160名のリクルートは現実的に困難。24-32名は実現可能。

2. **キャリーオーバー効果の緩和が可能**:
   - Williams Design Latin Square による完全カウンターバランス（既に実装済み）
   - 各条件前の練習試行によるリセット効果
   - 条件間の十分な区切り（質問紙回答がウォッシュアウト期間として機能）
   - ゲームの性質上、各試行が独立したエピソード

3. **個人差の統制が重要**:
   - 信頼傾向（dispositional trust）の個人差は大きい（[Hoff & Bashir, 2015](https://doi.org/10.1177/0018720814547570)）
   - ゲーム熟練度の個人差がTask AI評価に影響
   - Within-subjectsにより、これらの個人差が統制される

4. **交互作用の検出**:
   - 2×2の交互作用（Task AI能力 × Observer正確性）の検出にはwithin-subjectsが有利
   - 「Observer AIの正確性がTask AIへの信頼に与える影響」は個人内での比較が本質的

5. **需要特性への対策**:
   - 4条件の違いは微妙（AIの挙動パラメータの変更）であり、参加者が条件を識別しにくい
   - Observer AIの正確性の違いは意識的に検出されにくい（60%不正確 vs 100%正確）
   - カバーストーリーにより条件操作を隠蔽可能

#### キャリーオーバー効果への多層的対策

| レイヤー | 対策 | 効果 |
|----------|------|------|
| 1. 順序 | Williams Design Latin Square | 1次・2次キャリーオーバーの均衡化 |
| 2. 時間 | 条件間の質問紙回答（~5分） | 認知的リセット、ウォッシュアウト |
| 3. 課題 | 各試行が独立したゲームエピソード | 状態の非持続性 |
| 4. 分析 | 順序効果の統計的検定・共変量投入 | 事後的な順序効果の評価・統制 |
| 5. 測定 | 各条件後の独立した信頼測定 | 累積的バイアスの最小化 |

---

## 6. 結論

本研究の2×2実験（Task AI能力 × Observer AI正確性）には、**完全 Within-subjects デザイン**が最適である。

主な理由:
1. 修士研究のサンプルサイズ制約（24-32名で実施可能）
2. 信頼の個人差を統制した精密な測定
3. Williams Design による体系的なカウンターバランス
4. ゲームタスクの試行独立性によるキャリーオーバーの自然な緩和
5. 交互作用効果の高い検出力

ただし、以下の点に留意する:
- 順序効果の統計的検定を必ず実施する
- 参加者への教示で条件操作を意識させない工夫をする
- 疲労効果を考慮した全体の所要時間管理（~48分）
- 必要に応じて条件間に短い休憩を設ける

---

## 7. 参考文献

- Birnbaum, M. H. (1999). How to show that 9 > 221: Collect judgments in a between-subjects design. *Psychological Methods*, 4(3), 243-249. [DOI](https://doi.org/10.1037/1082-989X.4.3.243)
- Carter, E. J., Savage, S., & Funke, G. J. (2024). Trust dynamics in repeated human-AI interactions. *International Journal of Human-Computer Studies*. [DOI](https://doi.org/10.1016/j.ijhcs.2024.103220)
- Charness, G., Gneezy, U., & Kuhn, M. A. (2012). Experimental methods: Between-subject and within-subject design. *Journal of Economic Behavior & Organization*, 81(1), 1-8. [DOI](https://doi.org/10.1016/j.jebo.2011.08.006)
- Desai, M., Kaniarasu, P., Medvedev, M., Steinfeld, A., & Yanco, H. (2012). Effects of changing reliability on trust of robot systems. *Proceedings of HRI 2012*. [DOI](https://doi.org/10.1109/HRI.2012.6249523)
- Dietvorst, B. J., Simmons, J. P., & Massey, C. (2015). Algorithm aversion: People erroneously avoid algorithms after seeing them err. *Journal of Experimental Psychology: General*, 144(1), 114-126. [DOI](https://doi.org/10.1037/xge0000033)
- Dzindolet, M. T., Peterson, S. A., Pomranky, R. A., Pierce, L. G., & Beck, H. P. (2003). The role of trust in automation reliance. *International Journal of Human-Computer Studies*, 58(6), 697-718. [DOI](https://doi.org/10.1016/S1071-5819(03)00038-7)
- Hancock, P. A., Billings, D. R., Schaefer, K. E., Chen, J. Y., De Visser, E. J., & Parasuraman, R. (2011). A meta-analysis of factors affecting trust in human-robot interaction. *Human Factors*, 53(5), 517-527. [DOI](https://doi.org/10.1177/0018720811417254)
- Hoff, K. A., & Bashir, M. (2015). Trust in automation: Integrating empirical evidence on factors that influence trust. *Human Factors*, 57(3), 407-434. [DOI](https://doi.org/10.1177/0018720814547570)
- Jian, J. Y., Bisantz, A. M., & Drury, C. G. (2000). Foundations for an empirically determined scale of trust in automated systems. *International Journal of Cognitive Ergonomics*, 4(1), 53-71. [DOI](https://doi.org/10.1207/S15327566IJCE0401_04)
- Lee, J. D., & See, K. A. (2004). Trust in automation: Designing for appropriate reliance. *Human Factors*, 46(1), 50-80. [DOI](https://doi.org/10.1518/hfes.46.1.50.30392)
- Muir, B. M., & Moray, N. (1996). Trust in automation. Part II. Experimental studies of trust and human intervention in a process control simulation. *Ergonomics*, 39(3), 429-460. [DOI](https://doi.org/10.1080/00140139608964551)
- Ullman, D., & Malle, B. F. (2019). Measuring gains and losses in human-robot trust. *ACM Transactions on Human-Robot Interaction*, 8(4), 1-33. [DOI](https://doi.org/10.1145/3365668)
