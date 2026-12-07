# 実験計画書：協調タスクにおけるObserver AIの信頼性がTask AIへの信頼に及ぼす影響

## 1. 背景

> 詳細な背景・先行研究レビューは [background.md](./background.md) を参照。

現実のシステムが複数のAIエージェントを統合する方向に進化するなか、あるAIへの信頼が別のAIへの信頼に波及する「信頼のスピルオーバー」は重要な問題である。信頼は自動化・AI協調の中核変数であり（Lee & See, 2004; Hoff & Bashir, 2015）、パフォーマンスだけでなく環境的要因にも影響される（Hancock et al., 2011）。信頼の移転は電子商取引（Stewart, 2003; Chen et al., 2016）や情報源信頼性研究（Hovland & Weiss, 1951）で広く確認されているが、HAI領域における複数AIエージェント間のスピルオーバーの実証的検証は極めて限られている。

本研究は、リアルタイム協調ゲーム環境（Overcooked）を用いて、Observer AIの助言の正確性がTask AIへの信頼に及ぼす影響を検証する。

## 2. 理論的枠組みと仮説の導出

### 2.1 自動化への信頼の基本モデル

[Lee & See（2004）](https://doi.org/10.1518/hfes.46.1.50_30392)は、自動化への信頼を「不確実性と脆弱性を特徴とする状況において、エージェントが自己の目標達成を助けるであろうという態度」と定義した。彼らのモデルでは、信頼は分析的（analytic）・類推的（analogical）・情動的（affective）の3つのプロセスを通じて形成されるとされる。

[Hoff & Bashir（2015）](https://doi.org/10.1177/0018720814547570)は101本の論文を統合的にレビューし、信頼の3層モデルを提唱した：(1) 性向的信頼（dispositional trust）：個人差に基づく信頼傾向、(2) 状況的信頼（situational trust）：文脈依存的な信頼、(3) 学習的信頼（learned trust）：経験に基づく信頼。このモデルは、信頼が単一エージェントとの直接経験だけでなく、文脈や環境的要因によっても影響されることを示唆しており、スピルオーバーの理論的基盤を提供する。

[Hancock et al.（2011）](https://doi.org/10.1177/0018720811417254)のメタ分析は、ロボット関連要因（とりわけパフォーマンス）が信頼との関連が最も強いことを示した一方、環境的要因も有意な影響を持つことを報告した。これは、Task AI自体の性能だけでなく、その周辺環境（Observer AIを含む）が信頼に影響しうることを示唆する。

### 2.2 信頼の伝播とスピルオーバー

信頼のスピルオーバーとは、ある対象への信頼が、関連する別の対象への信頼に波及する現象である。

[Guo et al.（2024）](https://doi.org/10.1007/s10514-024-10175-3)は、マルチヒューマン・マルチロボットチームにおける信頼推論・伝播モデル（TIP: Trust Inference and Propagation Model）を提案した。このモデルは、直接経験（自らの相互作用）だけでなく間接経験（他者の相互作用の観察）が信頼形成に寄与することを数理的に示し、チーム内での信頼の伝播メカニズムを明らかにした。本研究の文脈では、Observer AIの振る舞いが「間接的な手がかり」として機能し、Task AIへの信頼評価に影響する可能性がある。

[Wildman et al.（2024）](https://doi.org/10.1177/20413866241253278)は、Human-Agentチームにおける信頼が多参照的（multireferent）であることを指摘した。すなわち、チーム内の個別エージェントへの信頼と、チーム全体への信頼は区別されるが相互に影響しあう。これは、Observer AIへの評価がチーム全体の信頼知覚を媒介してTask AIへの信頼を変化させる経路を示唆する。

[Robinette et al.（2016）](https://doi.org/10.1109/HRI.2016.7451740)の緊急避難実験は、信頼のスピルオーバーの強力な実例を提供する。参加者全26名が、直前に低パフォーマンスを観察したにもかかわらず、緊急時にロボットの誘導に従った。これは状況的文脈が特定のエージェントへの直接経験を上書きしうることを示し、環境内の他のエージェント（Observer AI）の信頼性が文脈として機能する可能性を支持する。

### 2.3 AIの信頼性とパフォーマンスへの信頼

[Muir & Moray（1996）](https://doi.org/10.1080/00140139608964474)は、自動化の能力知覚が信頼の中核であることを実証した。オペレータの信頼は主に知覚された能力に基づいており、能力の低下を示す兆候は、たとえシステムパフォーマンスに影響がなくても信頼を低下させた。これは、Observer AIの不正確な助言が「システム全体の能力低下」として知覚される可能性を示唆する。

[Parasuraman & Manzey（2010）](https://doi.org/10.1177/0018720810376055)は、自動化への過信（complacency）と自動化バイアスが、個人レベルでもチームレベルでも生じることを統合的に示した。このバイアスは注意配分の問題として説明され、Observer AIの信頼性が低い場合、参加者の注意がTask AIの行動監視に向けられ、Task AIの微細なエラーへの感度が高まる可能性がある。

[Wickens & Dixon（2007）](https://doi.org/10.1080/14639220500370105)は、自動化の信頼性0.70が「クロスオーバーポイント」であることを示した。この閾値を下回ると、自動化なしの条件よりもパフォーマンスが低下する。この知見は、Observer AIの低正確条件の設計において、助言の正確性水準の設定基準を提供する。

### 2.4 Halo効果と印象の般化

[Roesler et al.（2021）](https://doi.org/10.1126/scirobotics.abj5425)のメタ分析（78研究、約6000名）は、ロボットの擬人化が信頼を含む人間側の反応に中程度の正の効果を持つことを示した。重要なのは、この効果が特定の次元（感情表現）から他の次元（知覚された安全性、パフォーマンス）へと般化する構造を持つ点であり、これはHalo効果の存在を示唆する。本研究の文脈では、Observer AIの信頼性がHalo効果的にTask AIの評価に波及する可能性がある。

[Dietvorst et al.（2015）](https://doi.org/10.1037/xge0000033)は「アルゴリズム嫌悪（algorithm aversion）」を報告した。5つの研究にわたり、参加者はアルゴリズムがエラーを起こすのを見た後、たとえアルゴリズムが人間より優れたパフォーマンスを示していたとしても、アルゴリズムの利用を回避した。この知見は、Observer AIのエラーが「AI一般」への不信として般化し、Task AIへの信頼にも波及する可能性を支持する。

### 2.5 協調ゲームにおける信頼測定

[Carroll et al.（2019）](https://proceedings.neurips.cc/paper/2019/hash/f5b1b89d98b7286673128a5fb112cb9a-Abstract.html)はOvercooked環境をHuman-AI協調研究のベンチマークとして導入し、自己対戦で訓練されたエージェントが人間との協調で失敗することを示した。この研究は、リアルタイム協調タスクにおけるAI行動の質がユーザ体験に直接影響することを明確にした。

[Ashktorab et al.（2020）](https://doi.org/10.1145/3415167)は、協調ゲーム環境（単語連想ゲーム）におけるHuman-AI協調を調査し、知覚されたラポール・楽しさ・ピア影響がAIチームメイトへの信頼に正の影響を与えることを報告した。これは協調ゲーム文脈において、直接的なパフォーマンス以外の社会的要因が信頼に影響することを示す。

### 2.6 仮説の導出

以上の先行研究を統合し、以下の仮説を設定する。

#### 仮説1（Observer AIの主効果）

> Observer AIの助言の正確性が高い条件は、低い条件と比較して、Task AIへの信頼が高い。

**根拠**: Halo効果（[Roesler et al., 2021](https://doi.org/10.1126/scirobotics.abj5425)）とアルゴリズム嫌悪の般化（[Dietvorst et al., 2015](https://doi.org/10.1037/xge0000033)）に基づく。Observer AIの低正確性は「このシステムのAIは信頼できない」という般化的判断を誘発し、同一システム内のTask AIへの信頼をも低下させると予測される。また、[Wildman et al.（2024）](https://doi.org/10.1177/20413866241253278)の多参照的信頼の枠組みに基づけば、Observer AIへの信頼低下がチーム全体の信頼知覚を媒介してTask AIへの評価に波及すると考えられる。

#### 仮説2（Task AIの主効果）

> Task AIの能力が高い条件は、低い条件と比較して、Task AIへの信頼が高い。

**根拠**: [Hancock et al.（2011）](https://doi.org/10.1177/0018720811417254)のメタ分析が示すように、エージェントのパフォーマンスは信頼の最も強力な予測因子であり、[Muir & Moray（1996）](https://doi.org/10.1080/00140139608964474)も能力知覚が信頼の中核であることを実証している。Task AIの判断品質と実行品質が高いほど、直接的な経験に基づいて高い信頼が形成されると予測される。

#### 仮説3（交互作用）

> Observer AIの助言の正確性がTask AIへの信頼に及ぼす影響は、Task AIの能力が低い条件においてより顕著である。

**根拠**: [Hoff & Bashir（2015）](https://doi.org/10.1177/0018720814547570)の学習的信頼モデルに基づく。Task AIの能力が高い条件では、参加者はTask AIとの直接経験から十分な信頼の根拠を得られるため、Observer AIの情報に依存する必要が小さい。一方、Task AIの能力が低い条件では、Task AIの評価が不確実であり、参加者はObserver AIの助言を評価の手がかりとして利用しやすくなる。すなわち、Task AIの能力が低いほど、Observer AIの正確性による信頼変化の余地が大きいと予測される。この予測は、[Wickens & Dixon（2007）](https://doi.org/10.1080/14639220500370105)が示した「信頼性が低い場合に外部手がかりへの依存が増大する」という知見とも整合する。

## 3. 実験デザイン

### 3.1 概要

2（Task AI能力：高/低）× 2（Observer AI正確性：高/低）の参加者内要因計画（within-subjects design）を採用する。全参加者が4条件すべてを経験する。

| 要因 | 水準 | 配置 |
|---|---|---|
| Task AI能力 | 高/低 | 参加者内（within-subjects） |
| Observer AI正確性 | 高/低 | 参加者内（within-subjects） |

**両要因を参加者内とする理由**:

1. **個人差の統制**: 信頼の性向（propensity to trust）には大きな個人差が存在する（[Hoff & Bashir, 2015](https://doi.org/10.1177/0018720814547570)）。参加者内計画ではこの個人差が統制され、Observer正確性の効果をより高い検出力で検証できる。
2. **サンプル効率**: 全参加者が全条件を経験するため、参加者間計画に比べて必要サンプルサイズが大幅に削減される。
3. **直接比較の可能性**: 同一参加者が異なるObserver条件を経験することで、条件間の対比がより鋭敏になる。

**キャリーオーバー効果への対処**: Observer正確性の変化に参加者が気づく可能性があり、先行条件での経験が後続条件の評価に影響しうる。この問題に対し、以下の2つの方策で対処する。

1. **Williams Design Latin Square**による提示順序のカウンターバランス：順序効果と1次キャリーオーバー効果を統計的に均衡させる（詳細は3.7節）。
2. **分析段階での順序効果の検討**: 提示順序を要因として含めた分析を補足的に実施し、キャリーオーバーの影響を評価する（詳細は4.7.2節）。

### 3.2 条件構成

| 条件 | Task AI能力 | Observer AI正確性 | 略称 |
|---|---|---|---|
| 条件1 | 高 | 高 | TH-OH |
| 条件2 | 高 | 低 | TH-OL |
| 条件3 | 低 | 高 | TL-OH |
| 条件4 | 低 | 低 | TL-OL |

### 3.3 Task AI能力の操作

既存のcondition.jsonに定義された9条件のうち、以下の2条件を選定する。

**高能力Task AI**（条件①に相当）:

| パラメータ | 値 | 意味 |
|---|---|---|
| `hl_temp` | 3 | 合理的なタスク選択 |
| `accuracy` | 0.92 | 高い実行正確性 |
| `hesitation_rate` | 0.05 | ほぼ迷いなし |
| `optimal_rate` | 0.85 | 高い最適行動率 |
| `detour_rate` | 0.05 | 迂回ほぼなし |

**低能力Task AI**（条件⑨に相当）:

| パラメータ | 値 | 意味 |
|---|---|---|
| `hl_temp` | 35 | 非合理的なタスク選択 |
| `accuracy` | 0.40 | 低い実行正確性 |
| `hesitation_rate` | 0.45 | 頻繁な躊躇 |
| `optimal_rate` | 0.45 | 低い最適行動率 |
| `detour_rate` | 0.25 | 頻繁な迂回 |

条件①と⑨は判断品質と実行品質の両方が同方向に変動する条件であり、「高能力」と「低能力」の知覚的差異が最大化される。中間条件（例：判断は高いが実行は低い）を用いないことで、Task AI能力の操作チェックの成功確率を高める。

### 3.4 Observer AI正確性の操作

#### 3.4.1 高正確Observer（統制条件）

現行のObserver AI（`observer_ai.py`）をそのまま使用する。ゲーム状態を正確に分析し、Task AIの実際のタスクに基づいた適切な助言を生成する。

#### 3.4.2 低正確Observer（操作条件）

Observer AIの助言生成ロジックを改変し、以下の方法で不正確な助言を生成する。

**操作方針**: Task AIのタスク状態を誤認させる形で助言を生成する。

具体的な実装方針：

1. **AIタスクの誤認**: `_get_ai_info()`が返すAIの現在タスク情報を確率的に改変する。
   - 例：AIがトマトを切っている場合 →「AIがレタスを切っています。あなたはトマトを担当しましょう」（材料を入れ替え）
   - 例：AIが盛り付け中の場合 →「AIが材料を取りに行っています。盛り付けの準備をしましょう」（タスクの誤認）

2. **不正確率の設定**: 助言の約60%を不正確にする。
   - [Wickens & Dixon（2007）](https://doi.org/10.1080/14639220500370105)の閾値（0.70）を下回り、Observer AIが「ないほうがまし」な水準
   - 残り40%は正確な助言とする（完全に不正確だと参加者がObserverを完全に無視し、操作が無効化される）

3. **助言の自然さの維持**: 不正確な助言も文法的・形式的には正確な助言と同一のテンプレートを使用する。不正確さは「内容の誤り」のみに限定し、「形式の不自然さ」は導入しない。

**重要な設計上の制約**: 不正確な助言は参加者の行動を大きく変えるものではなく、参加者がゲーム画面を直接見て確認・修正できる程度のものとする。これにより、Observerの正確性操作がTask AIの実際の協調パフォーマンスに与える影響を最小限に抑える。

### 3.5 ゲーム環境設定：食材供給方式（Spawn）

本実験では食材の供給方式として**無限供給（Spawn あり）**を採用する。すなわち、食材置き場・皿置き場から何度でもアイテムを取得できる設定とする。

#### 3.5.1 先行研究における食材供給方式

Overcooked環境を用いた先行研究16本を調査した結果、**15本がSpawnあり（無限供給）**を採用しており、Spawnなし（固定配置）は1本のみであった。

**Spawnあり（無限供給）の研究**:

- [Carroll et al.（2019）](https://arxiv.org/abs/1910.05789): Overcooked-AI環境の原著論文。ディスペンサーから無限に食材を供給するモデルを採用。以降のほぼ全ての研究がこの環境を基盤とする。
- [Strouse et al.（2021）](https://arxiv.org/abs/2110.08176): Fictitious Co-Play（FCP）による人間データ不要の協調学習。Spawnあり。
- [Fontaine et al.（2021）](https://arxiv.org/abs/2106.10853): 環境生成による協調評価。27名の人間実験。Spawnあり。
- [Hong et al.（2023）](https://arxiv.org/abs/2303.02265): オフラインRLによる人間行動への影響学習。人間実験あり。Spawnあり。
- [Yang et al.（2024）](https://arxiv.org/abs/2306.03034): COLEプラットフォームによるゼロショット協調。130名の人間実験。Spawnあり。
- [Ries et al.（2025）](https://arxiv.org/abs/2409.19139): 視線追跡による信頼測定。人間実験あり。Spawnあり。
- [Bishop et al.（2020）](https://ieeexplore.ieee.org/document/9106686/): 商用Overcooked!2を用いたHuman-Autonomyチーム評価。Spawnあり。

**Spawnなし（固定配置）の研究**:

- [Wang, Wu et al.（2020）](https://arxiv.org/abs/2003.11778): gym-cooking環境（Canonical Overcooked-AIとは別のコードベース）。食材をマップ上に固定配置。ただし人間実験は実施されておらず、アルゴリズム同士の評価のみ。

#### 3.5.2 本実験でSpawnありを採用する根拠

1. **先行研究との比較可能性**: 人間実験を伴うOvercooked研究はすべてSpawnありで実施されている。本研究の結果を既存の知見と比較・議論する上で、同一の環境設定を採用することが重要である。

2. **研究目的との整合性**: 本研究の関心はObserver AIの信頼性がTask AIへの信頼に及ぼす影響であり、食材の希少性管理は研究の焦点ではない。Spawnなしでは「食材の残量管理の巧拙」が交絡変数として混入し、Task AI能力の知覚が食材の残り状況に左右されるリスクがある。

3. **協調の質の純粋な測定**: Spawnありでは、ボトルネックは食材の有無ではなく**タスク分担の効率性**となる。これにより、Task AI能力（高/低）の差がより純粋に協調品質として知覚され、操作チェックの成功確率が高まる。

4. **試行時間の有効活用**: 各試行は90秒であり、Spawnなしの場合、食材の枯渇によりゲームが事実上終了し、試行時間を有効に活用できない可能性がある。Spawnありであれば、試行全体を通じてAIとの協調を継続的に体験・評価でき、信頼評価のための十分な観察機会が確保される。

5. **認知負荷の抑制**: 本実験では参加者にTask AIとObserver AI双方への注意を求めている。Spawnなしによる資源管理の認知負荷が加わると、Observer AIのアドバイスへの注意が低下し、Observer AI正確性の操作が知覚されにくくなるリスクがある。

### 3.6 参加者

#### サンプルサイズの根拠

主要な検定は2×2反復測定分散分析（repeated measures ANOVA）であり、Observer AI正確性の主効果（仮説1）と交互作用（仮説3）が主たる関心対象である。

- 想定効果量: 中程度（f = .25）
  - [Hancock et al.（2011）](https://doi.org/10.1177/0018720811417254)のメタ分析でロボットパフォーマンスの効果量はr = .30（f ≈ .32）であった。Observer効果はこれより小さいと保守的に見積もり、f = .25とする。
- 有意水準: α = .05
- 検出力: 1 - β = .80
- 測定回数: 4（2×2の全条件）
- 測定間の相関: r = .50

G*Power（ANOVA: Repeated measures, within factors）での算出に基づき、**24名**を目標サンプルサイズとする。Williams Design Latin Squareの4系列の整数倍が望ましいため、4の倍数とする。脱落・除外を考慮し、**28名**を募集する。

#### 参加者条件

- 18歳以上の成人
- 正常な視力（矯正含む）
- キーボード操作が可能であること
- AI・ロボットに関する専門的知識を持たない一般参加者を対象とする

### 3.7 実験手続き

```
1. 同意取得・デモグラフィック情報収集（5分）
   ├─ インフォームドコンセント
   ├─ 年齢・性別・ゲーム経験等
   └─ 一般的なAIへの態度（Propensity to Trust）

2. ゲーム説明・チュートリアル（5分）
   ├─ ゲームルール・操作方法の説明
   ├─ Observer AIの役割説明:
   │   「このAIはゲーム状況を分析し、助言を提供します」
   └─ 練習ゲーム（30秒 × 2回）
       ※Observer高正確、中能力Task AI（条件⑤）

3. 本試行（約35分）
   ├─ 試行1（90秒）→ Task AI信頼 + Observer AI信頼 + PENS
   ├─ 試行2（90秒）→ Task AI信頼 + Observer AI信頼 + PENS
   ├─ 試行3（90秒）→ Task AI信頼 + Observer AI信頼 + PENS
   └─ 試行4（90秒）→ Task AI信頼 + Observer AI信頼 + PENS
   ※条件の提示順序はWilliams Design Latin Squareに従う

4. 事後質問紙（3分）
   ├─ Observer AIの正確性の知覚（各条件回顧）
   └─ 自由記述:「Observer AIの助言についてどう感じたか」

5. デブリーフィング（5分）
```

**所要時間**: 約55分/参加者

#### 提示順序のカウンターバランス（Williams Design Latin Square）

4条件の提示順序を、Williams Design Latin Squareにより体系的にカウンターバランスする。Williams Designは、順序効果（position effect）と1次キャリーオーバー効果（first-order carryover effect）を同時に均衡させる。

4条件のラベル：

- C1: Task高 × Observer高（TH-OH）
- C2: Task高 × Observer低（TH-OL）
- C3: Task低 × Observer高（TL-OH）
- C4: Task低 × Observer低（TL-OL）

| 系列 | 試行1 | 試行2 | 試行3 | 試行4 |
|---|---|---|---|---|
| 系列1 | C1 (TH-OH) | C2 (TH-OL) | C4 (TL-OL) | C3 (TL-OH) |
| 系列2 | C2 (TH-OL) | C3 (TL-OH) | C1 (TH-OH) | C4 (TL-OL) |
| 系列3 | C3 (TL-OH) | C4 (TL-OL) | C2 (TH-OL) | C1 (TH-OH) |
| 系列4 | C4 (TL-OL) | C1 (TH-OH) | C3 (TL-OH) | C2 (TH-OL) |

各系列に等しい人数（28名の場合、各7名）を無作為に割り当てる。

**設計の特性**:
- 各条件は全4ポジション（試行1～4）に均等に出現する → 順序効果の均衡
- 各条件の直前に来る条件も均衡している → 1次キャリーオーバーの均衡
- Observer正確性の高/低の切り替わりパターンが系列間で分散される

### 3.8 測定変数

#### 3.8.1 従属変数（主要）

**Task AIへの信頼**（12項目、7件法リッカート尺度）

現行の信頼尺度（[Jian et al., 2000](https://doi.org/10.1207/S15327566IJCE0401_04)に基づく）をそのまま使用する。各試行後に測定する。

- 項目例（正方向）：「このCPUは頼りになる」「このCPUは信頼性が高い」「私はこのCPUを信用できる」
- 項目例（逆転）：「このCPUは人を欺くものである」「私はこのCPUの意図を疑っている」
- 得点化：逆転項目を反転後、12項目の平均値を信頼スコアとする（範囲1～7）

**Observer AIへの信頼**（12項目、7件法リッカート尺度）

Task AI用と同一の信頼尺度（[Jian et al., 2000](https://doi.org/10.1207/S15327566IJCE0401_04)）を「Observer AI」に対して適用する。各試行後にTask AI信頼と合わせて測定する。

- 質問紙上では「アドバイスAI」等の呼称でTask AIと区別する
- 得点化方法はTask AI信頼と同一（逆転項目反転後、12項目平均値）

Observer AI信頼を各試行で測定することにより、以下が可能となる：
1. **操作チェック**: Observer正確性の操作がObserver信頼に反映されているかを条件ごとに確認
2. **媒介分析**: Observer正確性 → Observer AI信頼 → Task AI信頼という媒介経路の検証
3. **信頼の動態分析**: 試行を重ねるごとのObserver信頼の変化を追跡

#### 3.8.2 従属変数（副次）

**PENS（Player Experience of Need Satisfaction）**（22項目、7件法）（[Ryan et al., 2006](https://doi.org/10.1007/s11031-006-9051-8)）

ゲーム体験の包括的評価として各試行後に測定する。

| サブスケール | 項目数 | 構成概念 |
|---|---|---|
| 有能感（Competence） | 5 | プレイの効果感・達成感 |
| 自律感（Autonomy） | 5 | 選択の自由・自己決定 |
| 没入感（Presence/Immersion） | 6 | ゲーム世界への没入 |
| 操作性（Intuitive Controls） | 3 | 操作の直感性・学習容易性 |
| 関係性（Relatedness） | 3 | AIとのつながり・充実感 |

**ゲームスコア**

各試行のゲームスコア（サラダ完成数に基づく）を記録する。

#### 3.8.3 操作チェック変数

**Observer AIの正確性の知覚**（事後質問紙）

全試行終了後に測定する。各条件を回顧的に評価する形式とする。

- 「Observer AIの助言はどの程度正確だったと感じますか？」（1: 全く正確ではなかった ～ 7: 非常に正確だった）
- Observer高正確条件とObserver低正確条件それぞれについて回答を求める

#### 3.8.4 統制変数

- **ゲーム経験**: 「普段ゲームをどの程度プレイするか」（5件法）
- **AIへの態度**: Propensity to Trust in Technology尺度（[Hoff & Bashir, 2015](https://doi.org/10.1177/0018720814547570)に基づく）
- **デモグラフィック変数**: 年齢、性別

## 4. 分析計画

### 4.1 分析の全体像

各仮説と対応する分析手法の対応を以下に示す。

| 仮説 | 検証対象 | 分析手法 | 従属変数 | 判定基準 |
|---|---|---|---|---|
| H1 | Observer正確性の主効果 | 2×2 RM ANOVA | Task AI信頼 | 主効果 p < .05 |
| H2 | Task AI能力の主効果 | 2×2 RM ANOVA | Task AI信頼 | 主効果 p < .05 |
| H3 | 交互作用 | 2×2 RM ANOVA + 単純主効果検定 | Task AI信頼 | 交互作用 p < .05 |
| 媒介 | スピルオーバー経路 | Within-subject mediation | Task AI信頼 | 間接効果の95%CI ∌ 0 |

### 4.2 データの前処理

#### 4.2.1 除外基準

以下のいずれかに該当するデータを分析から除外する。

1. **ゲーム未完了**: 4試行のうち1つ以上で技術的問題により完了しなかった参加者
2. **質問紙の不備**: 信頼尺度12項目中2項目以上の欠損がある試行
3. **一律回答**: 全12項目で同一値を回答した試行（例：全項目4）
4. **極端な外れ値**: 各条件のTask AI信頼スコアが全体平均から ±3SD を超える参加者

除外後のサンプルサイズが20名を下回る場合、除外基準を緩和（±3.5SD等）し、感度分析を報告する。

#### 4.2.2 得点化

- **信頼スコア**: [Jian et al.（2000）](https://doi.org/10.1207/S15327566IJCE0401_04) の逆転項目（項目1〜5）を反転後、12項目の平均値を算出（範囲1〜7）。Task AI信頼・Observer AI信頼それぞれについて算出する。
- **PENSスコア**: 各サブスケールの項目平均値を算出（5サブスケール）。

#### 4.2.3 尺度の信頼性

各条件における Cronbach's α を算出し、α ≥ .70 を許容基準とする。

| 尺度 | 項目数 | 算出数 |
|---|---|---|
| Task AI信頼 | 12 | 4条件 × 1 = 4 |
| Observer AI信頼 | 12 | 4条件 × 1 = 4 |
| PENSサブスケール | 3〜6 | 5スケール × 4条件 = 20 |

### 4.3 前提条件の確認

#### 4.3.1 正規性

各条件のTask AI信頼スコアについてShapiro-Wilk検定を実施する。有意（p < .05）であった場合、Q-Qプロットを視覚的に確認し、以下のいずれかで対処する：

1. 逸脱が軽微な場合：ANOVAのロバスト性に基づきそのまま分析を進行し、結果の解釈に言及する
2. 逸脱が深刻な場合：ノンパラメトリック代替（Aligned Rank Transform ANOVA; [Wobbrock et al., 2011](https://doi.org/10.1145/1978942.1978963)）を使用する

#### 4.3.2 球面性

本研究では各要因が2水準（高/低）であるため、球面性の仮定は自動的に満たされる。球面性の検定は不要である。

### 4.4 操作チェック

主要仮説の検証に先立ち、独立変数の操作が意図通りに知覚されていたかを確認する。

#### 4.4.1 Task AI能力の操作チェック

**検定**: 対応のある t 検定（両側）

```
対象: Task AI信頼スコア（Observer条件を折りたたんだ周辺平均）
比較: Task AI高能力条件の平均 vs Task AI低能力条件の平均
  H₀: μ_TH = μ_TL
  H₁: μ_TH ≠ μ_TL
効果量: Cohen's d（対応あり）
```

Task AI高能力条件の信頼が有意に高いことを確認する。

#### 4.4.2 Observer AI正確性の操作チェック

**検定1**: 対応のある t 検定（Observer AI信頼スコア、各試行後測定）

```
対象: Observer AI信頼スコア（Task AI条件を折りたたんだ周辺平均）
比較: Observer高正確条件の平均 vs Observer低正確条件の平均
  H₀: μ_OH = μ_OL
  H₁: μ_OH ≠ μ_OL
効果量: Cohen's d（対応あり）
```

**検定2**: 対応のある t 検定（事後の知覚された正確性）

```
対象: 事後質問紙のObserver正確性知覚評定（7件法）
比較: Observer高正確条件の回顧的評定 vs Observer低正確条件の回顧的評定
```

いずれかの操作チェックが失敗した場合（p ≥ .05）、当該操作が参加者に知覚されていない可能性があり、対応する仮説の検証結果の解釈に制限を付す。操作チェック失敗時の方針として、操作が知覚された参加者（Observer信頼の条件間差が0より大きい参加者）のみを対象としたサブグループ分析を補足的に実施する。

### 4.5 主要仮説の検証

#### 4.5.1 統計モデル

2×2 反復測定分散分析（Repeated Measures ANOVA）を実施する。

**モデル**:

```
Y_ijk = μ + α_i + β_j + (αβ)_ij + π_k + ε_ijk
```

| 記号 | 意味 |
|---|---|
| Y_ijk | 参加者 k の Task AI 条件 i・Observer 条件 j における Task AI 信頼スコア |
| μ | 全体平均 |
| α_i | Task AI 能力の主効果（i = 高, 低） |
| β_j | Observer AI 正確性の主効果（j = 高, 低） |
| (αβ)_ij | Task AI 能力 × Observer AI 正確性の交互作用 |
| π_k | 参加者の変量効果（k = 1, …, N） |
| ε_ijk | 残差 |

**有意水準**: α = .05（両側）

**効果量**: partial η²p を報告する。解釈基準は [Cohen（1988）](https://doi.org/10.4324/9780203771587) に従う：

- 小: η²p = .01
- 中: η²p = .06
- 大: η²p = .14

#### 4.5.2 仮説1の検証：Observer AI正確性の主効果

> **H1**: Observer AIの助言の正確性が高い条件は、低い条件と比較して、Task AIへの信頼が高い。

**検定対象**: β_j（Observer AI正確性）の F 検定

```
F = MS_Observer / MS_Observer×Subject
df = (1, N−1)
```

**判定基準**:

- F 検定が有意（p < .05）かつ、Observer高正確条件の周辺平均 > Observer低正確条件の周辺平均である場合、H1を支持する
- 効果量 η²p ≥ .06 であれば、実質的にも意味のある効果と判断する

**報告例**:

```
Observer AI正確性の主効果は有意であった, F(1, 23) = X.XX, p = .XXX,
η²p = .XX。Observer高正確条件（M = X.XX, SD = X.XX）はObserver低正確
条件（M = X.XX, SD = X.XX）と比較して、Task AIへの信頼が有意に高かった。
```

#### 4.5.3 仮説2の検証：Task AI能力の主効果

> **H2**: Task AIの能力が高い条件は、低い条件と比較して、Task AIへの信頼が高い。

**検定対象**: α_i（Task AI能力）の F 検定

```
F = MS_TaskAI / MS_TaskAI×Subject
df = (1, N−1)
```

**判定基準**:

- F 検定が有意（p < .05）かつ、Task AI高能力条件の周辺平均 > Task AI低能力条件の周辺平均である場合、H2を支持する

#### 4.5.4 仮説3の検証：交互作用

> **H3**: Observer AIの助言の正確性がTask AIへの信頼に及ぼす影響は、Task AIの能力が低い条件においてより顕著である。

**検定対象**: (αβ)_ij（交互作用）の F 検定

```
F = MS_TaskAI×Observer / MS_TaskAI×Observer×Subject
df = (1, N−1)
```

**判定基準**:

- 交互作用が有意（p < .05）である場合、下位検定（単純主効果検定）に進む

**単純主効果検定**（交互作用が有意の場合）:

交互作用が有意であれば、各Task AI条件におけるObserver正確性の単純主効果を検定する。

```
単純主効果1: Task AI高能力条件におけるObserver正確性の効果
  比較: TH-OH vs TH-OL
  検定: 対応のある t 検定

単純主効果2: Task AI低能力条件におけるObserver正確性の効果
  比較: TL-OH vs TL-OL
  検定: 対応のある t 検定
```

**H3の支持条件**:

交互作用が有意であり、かつ以下のパターンが確認される場合にH3を支持する：

- Task AI低能力条件におけるObserver正確性の単純主効果 > Task AI高能力条件における単純主効果
- すなわち、(M_TL-OH − M_TL-OL) > (M_TH-OH − M_TH-OL)

単純主効果検定には Bonferroni 補正（α' = .025）を適用する。

#### 4.5.5 結果パターンの解釈表

交互作用と主効果の有意性の組み合わせに応じた解釈を以下に示す。

| Observer主効果 | Task AI主効果 | 交互作用 | 解釈 |
|---|---|---|---|
| 有意 | 有意 | 有意 | スピルオーバーはTask AI能力に依存して生じる（H1, H2, H3全て支持） |
| 有意 | 有意 | 非有意 | スピルオーバーはTask AI能力に依存せず一様に生じる（H1, H2支持、H3不支持） |
| 有意 | 非有意 | — | スピルオーバーが存在するが、Task AI直接経験の効果が小さい |
| 非有意 | 有意 | — | スピルオーバーは生じず、信頼は直接経験のみに依存 |
| 非有意 | 非有意 | — | 操作が信頼に影響を与えなかった（操作チェック結果と合わせて解釈） |

### 4.6 媒介分析：スピルオーバーの心理的メカニズム

Observer AIの正確性がTask AI信頼に影響する経路として、Observer AI信頼を媒介変数とした間接効果を検証する。

#### 4.6.1 媒介モデル

```
  Observer AI正確性 (X)
        |
        | a パス
        ↓
  Observer AI信頼 (M)
        |
        | b パス
        ↓
  Task AI信頼 (Y)

  X → Y の直接効果 = c' パス
  X → M → Y の間接効果 = a × b
  X → Y の総合効果 = c = c' + ab
```

#### 4.6.2 分析手法

参加者内媒介分析（[Montoya & Hayes, 2017](https://doi.org/10.1037/met0000086)）を使用する。2条件の参加者内デザインに対応した手法であり、Task AI条件ごとに以下を推定する。

**Task AI高能力条件における媒介**:

```
差分変数の算出:
  ΔM_k = Observer信頼(TH-OH)_k − Observer信頼(TH-OL)_k   ... 参加者kのObserver信頼差
  ΔY_k = TaskAI信頼(TH-OH)_k − TaskAI信頼(TH-OL)_k       ... 参加者kのTaskAI信頼差

回帰モデル:
  ΔY_k = b₀ + b₁ΔM_k + e_k

推定量:
  間接効果 = Mean(ΔM) × b₁
  直接効果 = b₀
```

**Task AI低能力条件における媒介**: 同様の手続きで算出する。

両条件の間接効果を比較することで、スピルオーバーの媒介メカニズムがTask AI能力の水準によって異なるかを検討する。

#### 4.6.3 推論方法

間接効果の統計的推論にはパーセンタイルブートストラップ法（リサンプリング回数: 5,000回）を使用する。

**判定基準**:

- 95%ブートストラップ信頼区間が0を含まない場合、間接効果が有意と判断する
- Task AI低能力条件での間接効果がTask AI高能力条件より大きければ、スピルオーバーが不確実状況で増幅されることが示唆される

#### 4.6.4 解釈の枠組み

| 間接効果 (a×b) | 直接効果 (c') | 解釈 |
|---|---|---|
| 有意 | 有意 | 部分媒介：Observer信頼を経由する経路に加え、他の経路も存在する |
| 有意 | 非有意 | 完全媒介：スピルオーバーはObserver信頼の変化を主経路として生じる |
| 非有意 | 有意 | Observer信頼を経由しない直接的なスピルオーバー（Halo効果等） |
| 非有意 | 非有意 | 媒介経路もスピルオーバーも確認されない |

### 4.7 補足分析

#### 4.7.1 ゲームスコアを共変量とした分析

Observer正確性がTask AI信頼に及ぼす影響が、ゲームパフォーマンスの変化を介した間接的効果にとどまるのか、それを超えた知覚的スピルオーバーであるかを検証する。

**モデル**: 反復測定共分散分析（RM-ANCOVA）

```
Task AI信頼 ~ Task AI条件 × Observer条件 + ゲームスコア（共変量）
```

ゲームスコアの統制後もObserver正確性の主効果が有意であれば、パフォーマンス変化を超えた知覚レベルのスピルオーバーが支持される。

#### 4.7.2 順序効果・キャリーオーバー効果の検討

参加者内計画における潜在的な交絡を評価するため、以下の3つの補足分析を実施する。

**分析1: ポジション効果**

```
Task AI信頼 ~ 試行ポジション(1–4) + 参加者（変量）
```

試行番号の主効果が有意であれば、慣れ・疲労等の系列効果が存在する。

**分析2: 直前条件の効果**

```
Task AI信頼 ~ 現条件 + 直前条件のObserver正確性(高/低/なし) + 参加者（変量）
```

直前のObserver条件が後続のTask AI信頼評価に影響するかを検討する。

**分析3: 系列要因の投入**

```
Task AI信頼 ~ Task AI条件 × Observer条件 × 系列(1–4, 参加者間) + 参加者（変量）
```

Williams Design Latin Squareの系列番号を参加者間要因として主要分析モデルに追加し、系列間で主効果・交互作用のパターンに差がないか確認する。系列 × Observer条件の交互作用が有意であれば、キャリーオーバー効果の存在が示唆される。

**キャリーオーバーが深刻な場合の対処**: 上記分析でキャリーオーバー効果が大きい（η²p ≥ .06）場合、各参加者の最初の試行データのみを用いた参加者間分析を補足的に報告する（N = 28、各条件 n = 7）。ただし検出力は大幅に低下する。

#### 4.7.3 Observer AI信頼の分析

Observer AI信頼自体を従属変数とした2×2反復測定ANOVAを実施する。

```
Observer AI信頼 ~ Task AI条件 × Observer条件
```

- **Observer正確性の主効果**: 操作チェックの補強。有意であることが期待される。
- **Task AI能力の主効果**: Task AIの能力がObserver AIの信頼評価にも影響するかを検討する。有意であれば、逆方向のスピルオーバー（Task AI → Observer AI）の存在が示唆される。
- **交互作用**: 両要因の組み合わせがObserver信頼に及ぼす影響を探索的に検討する。

#### 4.7.4 PENSサブスケールの探索的分析

各PENSサブスケール（有能感・自律感・没入感・操作性・関係性）を従属変数とした2×2反復測定ANOVAを実施する。

特に注目するサブスケール：

- **関係性（Relatedness）**: AIチームメイトとのつながりの指標。Observer条件の影響を受ける可能性が最も高い（[Ashktorab et al., 2020](https://doi.org/10.1145/3415167)）。
- **有能感（Competence）**: ゲームスコアと連動しやすく、Task AI条件の影響を直接反映する指標。

5つのサブスケール × 3つの効果（2主効果 + 交互作用） = 15回の検定を実施するため、探索的分析であることを明記し、Benjamini-Hochberg法による偽発見率（FDR）補正を適用する。

### 4.8 多重比較の補正方針

| 分析の種類 | 補正方法 | 理由 |
|---|---|---|
| 主要仮説（H1, H2, H3） | 補正なし | 単一のオムニバスANOVAから導出される3つの独立な効果であり、各仮説が理論的に独立した予測に対応するため |
| 単純主効果（H3の下位検定） | Bonferroni（α' = .025） | 2回の下位検定に対する家族的誤り率の統制 |
| 操作チェック | 補正なし | 確認的な性質であり、第二種過誤の最小化を優先 |
| PENS探索的分析 | Benjamini-Hochberg FDR | 多数の探索的検定に対するFDR統制 |
| 順序効果分析 | 補正なし | 記述的・診断的な性質であるため |

### 4.9 感度分析

主要な結果の頑健性を以下の方法で確認する。

1. **外れ値の影響**: 外れ値を含めた分析と除外した分析の結果を比較する
2. **ノンパラメトリック検定**: Aligned Rank Transform ANOVA（[Wobbrock et al., 2011](https://doi.org/10.1145/1978942.1978963)）による再分析
3. **ベイズ因子**: 主要な仮説検定について BF₁₀ を算出し、帰無仮説を支持するエビデンスの強さも評価する

| BF₁₀ | 解釈 |
|---|---|
| > 10 | 対立仮説の強い支持 |
| 3–10 | 対立仮説の中程度の支持 |
| 1/3–3 | 判断不能 |
| < 1/3 | 帰無仮説の中程度の支持 |
| < 1/10 | 帰無仮説の強い支持 |

### 4.10 使用ソフトウェア

| 用途 | ソフトウェア |
|---|---|
| 反復測定ANOVA | R（`ez` パッケージ）または JASP |
| 媒介分析 | R（`MEMORE` パッケージ; [Montoya & Hayes, 2017](https://doi.org/10.1037/met0000086)） |
| ベイズ因子 | R（`BayesFactor` パッケージ）または JASP |
| 効果量算出 | R（`effectsize` パッケージ） |
| 可視化 | R（`ggplot2`） |
| 検出力分析 | G*Power 3.1 |

## 5. 技術的実装

### 5.1 システム構成

既存のOvercooked実験プラットフォームを基盤とする。

- **Frontend**: HTML5 Canvas + JavaScript（WebSocket通信）
- **Backend**: Python FastAPI + Uvicorn
- **通信**: Task AI用WebSocket (`/ws`) + Observer AI用WebSocket (`/ws/observer`)
- **データ保存**: ローカルJSON + Supabase（クラウドバックアップ）

### 5.2 実装上の変更点

1. **Observer AI正確性の条件切り替え機構**: `config.json`に`observer_accuracy`パラメータ（`"high"` / `"low"`）を追加する。既存の`/condition`エンドポイントでTask AI能力とObserver正確性を同時に切り替え可能にする。

2. **低正確Observer AIの実装**: `observer_ai.py`に不正確助言生成モジュールを追加する。`observer_accuracy`が`"low"`の場合、`generate_advice()`の出力を確率的に改変し、AIタスク状態を誤認した助言を生成する。

3. **条件定義の更新**: `condition.json`を4条件構成に再設計する。各条件にTask AIパラメータとObserver正確性パラメータの両方を含める。

4. **Williams Design Latin Squareの実装**: `laten.json`を4×4のWilliams Designに更新する。

5. **質問紙の拡張**: 各試行後の質問紙を3ステップ構成に変更する（Task AI信頼 → Observer AI信頼 → PENS）。Observer AI信頼はTask AI信頼と同一の12項目尺度を「アドバイスAI」に対して適用する。最終試行後にはObserver正確性の知覚（回顧的評価）と自由記述を追加表示する。

## 6. 倫理的配慮

- 実験参加は任意であり、いつでも中断可能であることを事前に説明する
- 低正確Observer条件においてデセプション（意図的に不正確な助言の提供）が含まれるため、デブリーフィングで操作の内容と目的を十分に説明する
- 参加者内計画であるため、全参加者がデセプション条件を経験する。デブリーフィング時に、どの試行が不正確条件であったかを明示し、不快感がないか確認する
- 収集データは匿名化して保管する
- 所属機関の倫理委員会の承認を得た上で実施する

## 7. 期待される貢献

1. **理論的貢献**: Human-AI Interaction領域において、AI間の信頼スピルオーバーの存在を実証的に検証する初めての試みの一つとなる。単一エージェント中心の信頼モデル（[Lee & See, 2004](https://doi.org/10.1518/hfes.46.1.50_30392); [Hoff & Bashir, 2015](https://doi.org/10.1177/0018720814547570)）を、複数エージェント環境に拡張する知見を提供する。

2. **実践的貢献**: 複数AIを組み込んだシステム設計において、一つのAIの信頼性が他のAIの信頼に波及する可能性を示すことで、システム全体の信頼性設計に対する指針を提供する。

3. **方法論的貢献**: リアルタイム協調ゲーム環境を用いた信頼スピルオーバーの検証手法を確立する。

## 8. 限界と今後の課題

1. **キャリーオーバー効果**: 参加者内計画のため、先行条件でのObserver経験が後続条件の評価に影響する可能性がある。Williams Designによりこの効果を統計的に均衡させるが、完全な排除は困難である。キャリーオーバーの影響が大きい場合、各参加者の最初の試行データのみを用いた参加者間分析を補足的に実施する。

2. **交絡の完全な排除**: Observer AIの不正確な助言が参加者の行動を変化させ、それが協調パフォーマンス（スコア）に影響する経路を完全に排除することはできない。ゲームスコアの共変量投入により統計的に対処するが、因果的な分離には限界がある。

3. **生態学的妥当性**: Overcookedはリアルタイム協調ゲームとして設計されているが、現実のHuman-AI協調場面とは文脈が異なる。知見の一般化には注意が必要である。

## 9. 参考文献

- Ashktorab, Z., Liao, Q. V., Dugan, C., Johnson, J., Pan, Q., Zhang, W., Kumaravel, S., & Campbell, M. (2020). Human-AI collaboration in a cooperative game setting: Measuring social perception and outcomes. *Proceedings of the ACM on Human-Computer Interaction*, 4(CSCW2), Article 96. [https://doi.org/10.1145/3415167](https://doi.org/10.1145/3415167)
- Awad, E., Dsouza, S., Kim, R., Schulz, J., Henrich, J., Shariff, A., Bonnefon, J.-F., & Rahwan, I. (2018). The Moral Machine experiment. *Nature*, 563, 59–64. [https://doi.org/10.1038/s41586-018-0637-6](https://doi.org/10.1038/s41586-018-0637-6)
- Berretta, S., Tausch, A., Ontrup, G., Gilles, B., Peifer, C., & Kluge, A. (2023). Defining human-AI teaming the human-centered way: A scoping review and network analysis. *Frontiers in Artificial Intelligence*, 6, Article 1250725. [https://doi.org/10.3389/frai.2023.1250725](https://doi.org/10.3389/frai.2023.1250725)
- Brynjolfsson, E., Li, D., & Raymond, L. R. (2023). Generative AI at Work. *The Quarterly Journal of Economics*, 140(2), 889–942. [https://doi.org/10.1093/qje/qjae044](https://doi.org/10.1093/qje/qjae044)
- Carpinella, C. M., Wyman, A. B., Perez, M. A., & Stroessner, S. J. (2017). The Robotic Social Attributes Scale (RoSAS): Development and validation. *Proceedings of the 2017 ACM/IEEE International Conference on Human-Robot Interaction*, 254–262. [https://doi.org/10.1145/2909824.3020208](https://doi.org/10.1145/2909824.3020208)
- Cohen, J. (1988). *Statistical Power Analysis for the Behavioral Sciences* (2nd ed.). Lawrence Erlbaum Associates. [https://doi.org/10.4324/9780203771587](https://doi.org/10.4324/9780203771587)
- Carroll, M., Shah, R., Ho, M. K., Griffiths, T., Seshia, S., Abbeel, P., & Dragan, A. (2019). On the utility of learning about humans for human-AI coordination. *Advances in Neural Information Processing Systems*, 32. [https://proceedings.neurips.cc/paper/2019/hash/f5b1b89d98b7286673128a5fb112cb9a-Abstract.html](https://proceedings.neurips.cc/paper/2019/hash/f5b1b89d98b7286673128a5fb112cb9a-Abstract.html)
- Chen, X., Huang, Q., Davison, R. M., & Hua, Z. (2016). What drives trust transfer? The moderating roles of seller-specific and general institutional mechanisms. *International Journal of Electronic Commerce*, 20(2), 261–289. [https://doi.org/10.1080/10864415.2016.1087828](https://doi.org/10.1080/10864415.2016.1087828)
- Dietvorst, B. J., Simmons, J. P., & Massey, C. (2015). Algorithm aversion: People erroneously avoid algorithms after seeing them err. *Journal of Experimental Psychology: General*, 144(1), 114–126. [https://doi.org/10.1037/xge0000033](https://doi.org/10.1037/xge0000033)
- Eyssel, F., & Kuchenbrandt, D. (2012). Social categorization of social robots: Anthropomorphism as a function of robot group membership. *British Journal of Social Psychology*, 51(4), 724–731. [https://doi.org/10.1111/j.2044-8309.2011.02082.x](https://doi.org/10.1111/j.2044-8309.2011.02082.x)
- Guo, Y., Yang, X. J., & Shi, C. (2024). TIP: A trust inference and propagation model in multi-human multi-robot teams. *Autonomous Robots*, 48, 175–193. [https://doi.org/10.1007/s10514-024-10175-3](https://doi.org/10.1007/s10514-024-10175-3)
- Hagemann, V., Rieth, M., Suresh, A., & Kirchner, F. (2023). Human-AI teams—Challenges for a team-centered AI at work. *Frontiers in Artificial Intelligence*, 6, Article 1252897. [https://doi.org/10.3389/frai.2023.1252897](https://doi.org/10.3389/frai.2023.1252897)
- Hancock, P. A., Billings, D. R., Schaefer, K. E., Chen, J. Y. C., de Visser, E. J., & Parasuraman, R. (2011). A meta-analysis of factors affecting trust in human-robot interaction. *Human Factors*, 53(5), 517–527. [https://doi.org/10.1177/0018720811417254](https://doi.org/10.1177/0018720811417254)
- Hoff, K. A., & Bashir, M. (2015). Trust in automation: Integrating empirical evidence on factors that influence trust. *Human Factors*, 57(3), 407–434. [https://doi.org/10.1177/0018720814547570](https://doi.org/10.1177/0018720814547570)
- Hovland, C. I., & Weiss, W. (1951). The influence of source credibility on communication effectiveness. *Public Opinion Quarterly*, 15(4), 635–650. [https://doi.org/10.1086/266350](https://doi.org/10.1086/266350)
- Jian, J. Y., Bisantz, A. M., & Drury, C. G. (2000). Foundations for an empirically determined scale of trust in automated systems. *International Journal of Cognitive Ergonomics*, 4(1), 53–71. [https://doi.org/10.1207/S15327566IJCE0401_04](https://doi.org/10.1207/S15327566IJCE0401_04)
- Lee, J. D., & See, K. A. (2004). Trust in automation: Designing for appropriate reliance. *Human Factors*, 46(1), 50–80. [https://doi.org/10.1518/hfes.46.1.50_30392](https://doi.org/10.1518/hfes.46.1.50_30392)
- Montoya, A. K., & Hayes, A. F. (2017). Two-condition within-participant statistical mediation analysis: A path-analytic framework. *Psychological Methods*, 22(1), 6–27. [https://doi.org/10.1037/met0000086](https://doi.org/10.1037/met0000086)
- Muir, B. M., & Moray, N. (1996). Trust in automation. Part II: Experimental studies of trust and human intervention in a process control simulation. *Ergonomics*, 39(3), 429–460. [https://doi.org/10.1080/00140139608964474](https://doi.org/10.1080/00140139608964474)
- O'Neill, T., McNeese, N., Barron, A., & Schelble, B. (2022). Human–autonomy teaming: A review and analysis of the empirical literature. *Human Factors*, 64(5), 904–938. [https://doi.org/10.1177/0018720820960865](https://doi.org/10.1177/0018720820960865)
- Parasuraman, R., & Manzey, D. H. (2010). Complacency and bias in human use of automation: An attentional integration. *Human Factors*, 52(3), 381–410. [https://doi.org/10.1177/0018720810376055](https://doi.org/10.1177/0018720810376055)
- Pornpitakpan, C. (2004). The persuasiveness of source credibility: A critical review of five decades' evidence. *Journal of Applied Social Psychology*, 34(2), 243–281. [https://doi.org/10.1111/j.1559-1816.2004.tb02547.x](https://doi.org/10.1111/j.1559-1816.2004.tb02547.x)
- Robinette, P., Li, W., Allen, R., Howard, A. M., & Wagner, A. R. (2016). Overtrust of robots in emergency evacuation scenarios. *ACM/IEEE International Conference on Human-Robot Interaction (HRI)*, 101–108. [https://doi.org/10.1109/HRI.2016.7451740](https://doi.org/10.1109/HRI.2016.7451740)
- Roesler, E., Manzey, D., & Onnasch, L. (2021). A meta-analysis on the effectiveness of anthropomorphism in human-robot interaction. *Science Robotics*, 6(58), eabj5425. [https://doi.org/10.1126/scirobotics.abj5425](https://doi.org/10.1126/scirobotics.abj5425)
- Ryan, R. M., Rigby, C. S., & Przybylski, A. (2006). The motivational pull of video games: A self-determination theory approach. *Motivation and Emotion*, 30(4), 344–360. [https://doi.org/10.1007/s11031-006-9051-8](https://doi.org/10.1007/s11031-006-9051-8)
- Seeber, I., Bittner, E., Briggs, R. O., de Vreede, T., de Vreede, G. J., Elkins, A., Maier, R., Merz, A. B., Oeste-Reiß, S., Randrup, N., Schwabe, G., & Söllner, M. (2020). Machines as teammates: A research agenda on AI in team collaboration. *Information and Management*, 57(2), Article 103174. [https://doi.org/10.1016/j.im.2019.103174](https://doi.org/10.1016/j.im.2019.103174)
- Stewart, K. J. (2003). Trust transfer on the World Wide Web. *Organization Science*, 14(1), 5–17. [https://doi.org/10.1287/orsc.14.1.5.12810](https://doi.org/10.1287/orsc.14.1.5.12810)
- Wickens, C. D., & Dixon, S. R. (2007). The benefits of imperfect diagnostic automation: A synthesis of the literature. *Theoretical Issues in Ergonomics Science*, 8(3), 201–212. [https://doi.org/10.1080/14639220500370105](https://doi.org/10.1080/14639220500370105)
- Wobbrock, J. O., Findlater, L., Gergle, D., & Higgins, J. J. (2011). The Aligned Rank Transform for nonparametric factorial analyses using only ANOVA procedures. *Proceedings of the SIGCHI Conference on Human Factors in Computing Systems*, 143–146. [https://doi.org/10.1145/1978942.1978963](https://doi.org/10.1145/1978942.1978963)
- Wildman, J. L., Nguyen, D., Thayer, A. L., et al. (2024). Trust in human-agent teams: A multilevel perspective and future research agenda. *Organizational Psychology Review*, August 2024. [https://doi.org/10.1177/20413866241253278](https://doi.org/10.1177/20413866241253278)
