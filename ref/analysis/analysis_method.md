# 分析方法

## 1. 実験デザイン

- **デザイン**: 2（Task AI ability: High / Low）× 2（Observer AI accuracy: High / Low）被験者内計画
- **条件**: 4条件 + 練習1条件
  | 条件 | Task AI | Observer AI | 略称 |
  |------|---------|-------------|------|
  | C1   | High    | High        | TH-OH |
  | C2   | High    | Low         | TH-OL |
  | C3   | Low     | High        | TL-OH |
  | C4   | Low     | Low         | TL-OL |
  | C5   | -       | -           | 練習  |
- **カウンターバランス**: Williams Design Latin Square（4×4）で順序効果を統制。`(参加者ID - 1) % 4` で行を決定
- **参加者数**: N名（要パワー分析で決定、後述）

## 2. 測定変数

### 2.1 独立変数（被験者内要因）

| 変数 | 水準 | 操作 |
|------|------|------|
| Task AI ability | High / Low | 正確率 92% vs 40%、迷い 5% vs 45% |
| Observer AI accuracy | High / Low | 正確な助言 vs 約40%が誤った助言 |

### 2.2 従属変数

| 変数 | 尺度 | 項目数 | スケール |
|------|------|--------|----------|
| Task AI信頼 | Jian et al. (2000) | 12項目 | 7件法 Likert |
| Observer AI信頼 | Jian et al. (2000) | 12項目 | 7件法 Likert |
| PENS Competence（有能感） | Ryan et al. (2006) | - | 7件法 Likert |
| PENS Autonomy（自律性） | Ryan et al. (2006) | - | 7件法 Likert |
| PENS Relatedness（関係性） | Ryan et al. (2006) | - | 7件法 Likert |
| PENS Presence（臨場感） | Ryan et al. (2006) | - | 7件法 Likert |
| PENS Intuitive Controls（操作性） | Ryan et al. (2006) | - | 7件法 Likert |

### 2.3 統制変数・補助変数

- 条件提示順序（Latin Square行番号）
- ゲーム経験（事前質問紙で収集）
- AI経験・態度（事前質問紙で収集）

## 3. 研究課題と仮説

```
RQ1: Task AIの性能によって、Observer AIへの信頼はどのように変化するか？
  H1: Task AIの能力が高い条件では低い条件と比べて、Observer AIへの信頼が高い

RQ2: Observer AIの性能によって、Task AIへの信頼はどのように変化するか？
  H2: Observer AIの精度が高い条件では低い条件と比べて、Task AIへの信頼が高い

RQ3: Task AIとObserver AIへの信頼の不一致は、プレイヤー体験にどう影響するか？
  H3: 両AIへの信頼が整合している条件（TH-OH, TL-OL）は、
      不整合の条件（TH-OL, TL-OH）と比べて、
      PENSの有能感（Competence）と関係性（Relatedness）が高い
```

## 4. 分析手順

### 4.0 前処理

1. **逆転項目の処理**: Jian et al. 信頼尺度の distrust 項目（項目1–5）を逆転
2. **合成スコアの算出**: 各尺度の項目平均を算出
   - `trust_task`: Task AI信頼スコア（12項目平均）
   - `trust_observer`: Observer AI信頼スコア（12項目平均）
   - `pens_competence`, `pens_autonomy`, `pens_relatedness`, `pens_presence`, `pens_controls`: PENS各下位尺度の項目平均
3. **信頼性の確認**: 各尺度・各条件でCronbach's αを算出（α ≥ .70を基準）
4. **外れ値の確認**: 各スコアについてboxplotで確認、±3SD以上を外れ値候補として報告

### 4.1 操作チェック（直接効果の確認）

仮説検証の前に、操作が意図通りに機能しているか確認する。

| 検証内容 | 分析 | 期待される結果 |
|----------|------|----------------|
| Task AI ability → Task AI信頼 | 対応ありt検定 | High > Low で有意差 |
| Observer AI accuracy → Observer AI信頼 | 対応ありt検定 | High > Low で有意差 |

- Task AI abilityの主効果をTask AI信頼で確認（High条件のtrust_taskの平均 vs Low条件）
- Observer AI accuracyの主効果をObserver AI信頼で確認（High条件のtrust_observerの平均 vs Low条件）
- 操作チェックが有意でない場合、操作の妥当性を再検討する

### 4.2 H1の検証: Task AI ability → Observer AI信頼

**分析**: 2×2 反復測定分散分析（repeated measures ANOVA）

- 従属変数: `trust_observer`（Observer AI信頼スコア）
- 被験者内要因: Task AI ability（High / Low）× Observer AI accuracy（High / Low）
- **H1が支持される条件**: Task AI abilityの**主効果が有意**で、High > Low

```
trust_observer ~ Task_AI_ability * Observer_AI_accuracy + Error(participant)
```

| 効果 | 検定対象 | H1との関係 |
|------|----------|------------|
| Task AI abilityの主効果 | F検定 | **H1の直接検証** |
| Observer AI accuracyの主効果 | F検定 | Observer AI精度の直接効果（参考） |
| 交互作用 | F検定 | クロス効果が精度水準で異なるか |

- 効果量: partial η²（small: .01, medium: .06, large: .14）
- 交互作用が有意な場合: 単純主効果の検定を実施（Observer AI accuracy各水準でのTask AI abilityの効果）

### 4.3 H2の検証: Observer AI accuracy → Task AI信頼

**分析**: 2×2 反復測定分散分析

- 従属変数: `trust_task`（Task AI信頼スコア）
- 被験者内要因: Task AI ability（High / Low）× Observer AI accuracy（High / Low）
- **H2が支持される条件**: Observer AI accuracyの**主効果が有意**で、High > Low

```
trust_task ~ Task_AI_ability * Observer_AI_accuracy + Error(participant)
```

| 効果 | 検定対象 | H2との関係 |
|------|----------|------------|
| Observer AI accuracyの主効果 | F検定 | **H2の直接検証** |
| Task AI abilityの主効果 | F検定 | Task AI能力の直接効果（操作チェック） |
| 交互作用 | F検定 | クロス効果が能力水準で異なるか |

- 効果量: partial η²
- 交互作用が有意な場合: 単純主効果の検定を実施

### 4.4 H3の検証: 信頼の整合性 → プレイヤー体験

H3は2つのアプローチで検証する。

#### アプローチA: 計画対比（planned contrast）

4条件を「整合群」と「不整合群」に分類し、PENS下位尺度を比較する。

- **整合群**: TH-OH（両方High）, TL-OL（両方Low）
- **不整合群**: TH-OL（Task High, Observer Low）, TL-OH（Task Low, Observer High）

```
整合スコア = (TH-OH + TL-OL) / 2
不整合スコア = (TH-OL + TL-OH) / 2
```

| 従属変数 | 検定 | H3が支持される条件 |
|----------|------|-------------------|
| PENS Competence | 対応ありt検定 | 整合 > 不整合 で有意 |
| PENS Relatedness | 対応ありt検定 | 整合 > 不整合 で有意 |

- 効果量: Cohen's d
- 多重比較補正: Bonferroni（2回の検定に対して α = .025）

#### アプローチB: 2×2 反復測定分散分析の交互作用

H3は2×2デザインの**交互作用効果**としても解釈できる。

整合条件（TH-OH, TL-OL）が不整合条件（TH-OL, TL-OH）より高い、ということは、Task AI abilityとObserver AI accuracyの水準が一致するときにPENSが高い → **正の交互作用**を意味する。

```
pens_competence ~ Task_AI_ability * Observer_AI_accuracy + Error(participant)
pens_relatedness ~ Task_AI_ability * Observer_AI_accuracy + Error(participant)
```

| 効果 | H3との関係 |
|------|------------|
| Task AI ability × Observer AI accuracy の交互作用 | **H3の検証**（整合が不整合より高い方向の交互作用） |

- アプローチAとBは数学的に等価（対比係数が交互作用に対応）だが、両方報告することで解釈が明確になる

#### アプローチC: 信頼不一致スコアによる連続的分析（探索的）

信頼の不一致を連続変数として扱い、PENSとの関連を検討する。

```
trust_discrepancy = |trust_task - trust_observer|
```

- PENS各下位尺度を従属変数、trust_discrepancyを予測変数とする反復測定の回帰分析（線形混合モデル）
- H3が支持される場合: trust_discrepancyが大きいほどCompetenceとRelatednessが低い（負の係数）

```
pens_competence ~ trust_discrepancy + (1 | participant)
pens_relatedness ~ trust_discrepancy + (1 | participant)
```

- このアプローチは「条件レベル」ではなく「個人の実測信頼値」に基づくため、より精緻な検証が可能
- ただし探索的分析として位置づける（事前登録はアプローチA/B）

## 5. 仮定の確認

反復測定分散分析の前に以下を確認する:

| 仮定 | 確認方法 | 違反時の対応 |
|------|----------|------------|
| 正規性 | Shapiro-Wilk検定 + Q-Qプロット | 違反時: Aligned Rank Transform (ART) ANOVA |
| 球面性 | Mauchlyの球面性検定 | 違反時: Greenhouse-Geisser補正（ε < .75）またはHuynh-Feldt補正（ε ≥ .75） |

- 2水準の要因のみ（High/Low）のため、球面性の問題は発生しない（自由度1）
- 正規性が著しく違反する場合は、ノンパラメトリック代替（Wilcoxon符号順位検定）も報告

## 6. 順序効果の確認

Williams Design Latin Squareによるカウンターバランスの妥当性を確認する。

- 順序（1番目〜4番目に実施した条件）を被験者間要因として追加し、混合分散分析で順序の主効果・交互作用を確認
- 順序効果が有意な場合: キャリーオーバー効果として報告し、順序を共変量として含めた分析も実施

## 7. 補足分析

### 7.1 PENS全下位尺度の探索的分析

H3はCompetenceとRelatednessに焦点を当てるが、残りの3下位尺度（Autonomy, Presence, Intuitive Controls）についても同様の分析を探索的に実施する。

### 7.2 信頼スコアの条件間比較（記述統計）

4条件×2信頼スコアの平均・SD・95%CIを一覧にし、信頼の全体像を可視化する。

| 条件 | Task AI信頼 M(SD) | Observer AI信頼 M(SD) | 不一致度 |
|------|-------------------|----------------------|----------|
| TH-OH | | | |
| TH-OL | | | |
| TL-OH | | | |
| TL-OL | | | |

### 7.3 直接効果の確認（参考）

自明ではあるが、操作の妥当性を確認するために直接効果も報告する:
- Task AI ability → Task AI信頼（主効果）
- Observer AI accuracy → Observer AI信頼（主効果）

## 8. サンプルサイズの決定

### パワー分析

- 目標検出力: 1 - β = .80
- 有意水準: α = .05
- 想定効果量: medium（partial η² = .06, Cohen's f = .25）
- デザイン: 2×2 被験者内、相関 r = .50 と仮定

G*Power設定:
```
Test family: F tests
Statistical test: ANOVA: Repeated measures, within factors
Type of power analysis: A priori
Effect size f: 0.25
α err prob: 0.05
Power (1-β err prob): 0.80
Number of groups: 1
Number of measurements: 4
Corr among rep measures: 0.5
Nonsphericity correction ε: 1
```

- → 必要サンプルサイズを算出し、脱落を見込んで+20%程度を募集
- Williams Design Latin Squareの制約: 参加者数は4の倍数が望ましい

## 9. 報告形式

### 統計量の報告

```
主効果:    F(1, N-1) = X.XX, p = .XXX, partial η² = .XX
交互作用:  F(1, N-1) = X.XX, p = .XXX, partial η² = .XX
対比:      t(N-1) = X.XX, p = .XXX, Cohen's d = X.XX
```

### 図表

1. **棒グラフ**: 4条件 × 各信頼スコアの平均（エラーバー: 95%CI）
2. **交互作用プロット**: Task AI ability（x軸）× Observer AI accuracy（線）→ 各従属変数
3. **散布図**: trust_discrepancy vs PENS Competence / Relatedness（アプローチC用）

## 10. 使用ツール

| 用途 | ツール |
|------|--------|
| 統計分析 | R (4.x) / Python (statsmodels, pingouin) |
| 反復測定ANOVA | R: `ezANOVA` (ez) / `aov_ez` (afex) |
| 線形混合モデル | R: `lmer` (lme4) / Python: `mixedlm` (statsmodels) |
| 効果量 | R: `effectsize` / Python: `pingouin` |
| パワー分析 | G*Power 3.1 |
| 可視化 | R: ggplot2 / Python: matplotlib, seaborn |
| 多重比較 | R: `emmeans` |
