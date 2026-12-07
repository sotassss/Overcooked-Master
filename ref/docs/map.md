# Overcooked サラダ系先行研究のマップ一覧

## 1. gym-cooking（Wang, Wu et al., 2020）

**論文**: "Too many cooks: Bayesian inference for coordinating multi-agent collaboration"
**コード**: [gym-cooking](https://github.com/rosewang2008/gym-cooking)

### マップ形式

- グリッドサイズ: 7 x 7
- テキストファイルで定義（`gym_cooking/utils/levels/` 配下）
- 記号: `-`/`|` = カウンター, `t` = トマト, `l` = レタス, `o` = オニオン, `p` = 皿, `/` = まな板, `*` = 配膳台

### 3 種類のレイアウト

#### Open Divider

- 仕切りなしの 7x7 空間
- エージェントが自由に全領域を移動可能
- 最も協調の自由度が高い

#### Partial Divider

- 中央に部分的な仕切りがある 7x7 空間
- 仕切りの両端を通って全体を移動可能
- 仕切りによる空間的制約がありつつも協力可能
- **最も多く引用・使用されるレイアウト**

#### Full Divider

- 中央に長い仕切りがある 7x7 空間
- エージェントが片方の半分に制限される
- カウンター越しのアイテム受け渡しが必須
- 協調の制約が最も強い

### 対応レシピ

各レイアウトで以下のレシピに対応:

- `tomato`: トマトのみ（最も単純）
- `tl`: トマト + レタス（2 材料）
- `salad`: トマト + レタス + オニオン（3 材料、最も複雑）

---

## 2. gym-macro-overcooked（Tan et al.）

**コード**: [gym-macro-overcooked](https://github.com/WeihaoTan/gym-macro-overcooked)
**使用論文**: Xiao et al. (2022, NeurIPS), Yang et al. (2022, NeurIPS) 他

### マップ形式

- グリッドサイズ: 7x7 または 9x9（パラメータで選択可能）
- エンティティ: トマト、レタス、オニオン、皿 x2、まな板 x2、配膳カウンター
- 2 エージェントまたは 3 エージェントに対応

### 3 種類のレイアウト

#### Map A

- コンパクトなレイアウト
- 全エンティティが近距離に配置
- マクロアクションに "go to counter" なし
- **移動コストが低く、タスク分割の判断がメインの課題**

#### Map B

- エンティティが空間的に分散
- "go to counter" マクロアクションが追加
- Map A よりナビゲーションの要素が増加

#### Map C

- 最も分散したレイアウト
- "go to counter" マクロアクションが追加
- **空間移動と協調判断の両方が要求される**

### 対応レシピ

- レタス + トマト + オニオンのサラダ（固定）
- レシピは未知の設定でも使用可能（エージェントが発見する必要がある）

---

## 3. OvercookedGPT（Shi et al., 2023）

**コード**: [OvercookedGPT](https://github.com/BladeTransformerLLC/OvercookedGPT)

### マップ形式

- gym-cooking ベースの環境
- `envs/` ディレクトリにレイアウトファイル

### 使用レイアウト

- **partial-divider_salad** が主要な評価レイアウト
- GPT-4 / Claude によるタスク分解の評価に使用

---

## 4. Overcooked Plus（早稲田大, 2024）

**出典**: [IEEE ACSOS-C 2024](https://ieeexplore.ieee.org/document/10766284/)

### マップ形式

- gym-cooking を拡張したカスタム環境
- 新エンティティ（肉、追加の調理器具）を導入
- 動的な環境変化（レイアウトの変更等）をサポート

### レイアウト

- 従来の gym-cooking レイアウトを基盤としつつ、タスク難易度を制御可能
- 具体的なレイアウト名は論文参照

---

## 5. Collab-Overcooked（2025）

**出典**: [arXiv:2502.20073](https://arxiv.org/abs/2502.20073) / [GitHub](https://github.com/YusaeMeow/Collab-Overcooked)

### マップ形式

- overcooked-ai ベースの拡張環境
- レイアウトファイルは `data/layouts/` に格納
- レシピ・材料の変更はレイアウトファイルの修正のみで対応可能

### レイアウト

- 多様なタスクを含むマルチレシピ環境
- サラダを含む複数レシピに対応

---

## 6. 参考: overcooked-ai の 5 標準レイアウト（オニオンスープ）

Carroll et al. (2019) が定義した標準レイアウト。大多数の RL 論文がこれを使用。

| レイアウト | サイズ | 特徴 | テスト対象 |
| --- | --- | --- | --- |
| Cramped Room | 5 x 4 | 狭い空間、全操作が両者可能 | 基本的な動作協調 |
| Asymmetric Advantages | 9 x 5 | 左右非対称の配置 | 役割分担・非対称協調 |
| Coordination Ring | 5 x 5 | 環状の通路 | 動線の衝突回避 |
| Forced Coordination | 9 x 5 | カウンター分離 | 強制的なアイテム受け渡し |
| Counter Circuit | 9 x 5 | 長いカウンター | 長距離の受け渡し・計画 |

---

## 7. 本研究へのおすすめ

### 結論: gym-cooking の Partial Divider 型レイアウトを推奨

### 推奨理由

#### (1) 研究目的との適合性

本研究の目的は Observer AI の信頼性が Task AI への信頼に及ぼす影響の測定であり、マップの協調難易度ではなく **Task AI の行動品質と Observer AI の助言の正確性** が知覚の焦点となる。Partial Divider は:

- 適度な空間制約があり、Task AI の行動が参加者から観察しやすい
- 仕切りにより自然な役割分担が生まれ、Observer AI の助言（「あなたはこちらを担当しましょう」）が文脈的に意味を持つ
- Open Divider ほど自由すぎず、Full Divider ほど制約が強すぎない

#### (2) 先行研究の裏付け

- Wang et al. (2020) の **メイン評価に使用** されたレイアウト
- OvercookedGPT (Shi et al., 2023) でも **主要なテスト環境** として採用
- サラダ系研究で最も実績のあるレイアウト

#### (3) サラダレシピとの組み合わせ

- **tl（トマト + レタス）レシピ** を推奨
  - 2 材料なので参加者の認知負荷が低い
  - 「トマトを担当 / レタスを担当」という明確な分業が可能
  - Observer AI が「CPU はトマトを切っています。あなたはレタスを担当しましょう」と具体的な助言を出せる
  - 3 材料（salad）だと工程が複雑になり、Observer AI の助言の正確/不正確の知覚が難しくなる

#### (4) 現在のプロジェクトとの互換性

本プロジェクトのマップ形式（テキストファイル、記号ベース）は gym-cooking と類似しており、Partial Divider 的なレイアウトの実装が容易。現在の `default.txt`（16x10、左右対称）は既にこの方向性に近い。

### 次点の候補

| レイアウト | 環境 | 適性 | 懸念 |
| --- | --- | --- | --- |
| Open Divider | gym-cooking | 最も自由な協調 | 仕切りがなく Observer の助言が曖昧になりやすい |
| Full Divider | gym-cooking | 強制的な受け渡し | 制約が強すぎて Task AI 能力差が出にくい |
| Map A (7x7) | gym-macro-overcooked | コンパクトで分かりやすい | 3 材料固定、環境の移植コストが高い |
| Cramped Room | overcooked-ai | 最も研究実績が多い | オニオンスープ専用、サラダ非対応 |

### 現在の default.txt との比較

```
現在の default.txt（16x10）:
----------------
-t-          -l-
- -          - -
-              -
-x            x-
-              -
-              -
-p-          -p-
- -          - -
----////**///----
```

このマップは左右対称で、トマト（左上）とレタス（右上）が分離配置されており、Partial Divider の思想に近い。ただし:

- サイズが大きめ（16x10）で、移動距離が長い
- 中央に仕切りがなく Open Divider に近い
- 配膳台（`*`）とまな板（`/`）が下部に集中

Partial Divider の設計思想を取り入れる場合、中央付近に部分的なカウンターを追加し、左右の緩やかな分離を作ることで、Observer AI の助言がより自然に機能するようになる。

---

## 8. 本実験マップ（test2.txt）の妥当性

### レイアウト

```
  Col: 0  1  2  3  4  5  6  7  8  9  10
    ┌──────────────────────────────────┐
  0 │ W  W  W  W  W  W  W  P  P  W  W │
  1 │ X  .  .  .  .  L  .  .  .  .  W │
  2 │ W  .  .  .  .  W  .  .  .  .  CB│
  3 │CB  .  .  .  .  W  .  .  .  .  CB│
  4 │CB  .  .  .  .  W  .  .  .  .  W │
  5 │SV  .  .  .  .  T  .  .  .  .  X │
  6 │ W  W  P  P  W  W  W  W  W  W  W │
    └──────────────────────────────────┘

W = 壁, P = 皿置き場, X = ゴミ箱, L = レタスクレート,
T = トマトクレート, CB = まな板, SV = 提供口, . = 床

人間初期位置: (1, 3) — 左側
AI初期位置:   (9, 3) — 右側
```

### 設計根拠

本マップは、先行研究で確立された複数のレイアウト設計原理を組み合わせて構成されている。以下、各設計要素と対応する先行研究の根拠を示す。

#### (1) 部分的中央壁による適度な協調強制

**対応する先行研究**: Carroll et al. (2019, NeurIPS) — Forced Coordination, Wang et al. (2020) — Partial Divider

test2.txt は中央列（col 5, row 2–4）に 3 タイルの壁を配置し、キッチンを左右に**部分的に分離**している。プレイヤーは上部通路（row 1）または下部通路（row 5）を経由して反対側へ移動可能である。

Carroll et al. (2019) の Forced Coordination レイアウトは物理的な完全分離により強制的な協調を実現したが、一方のプレイヤーが自力で料理を完成できないため自由度が極めて低い。Wang et al. (2020) の Partial Divider は部分的な仕切りにより空間制約を設けつつも両者が全領域に移動可能な設計であり、サラダ系協調研究において**最も多く引用・使用されるレイアウト**である（OvercookedGPT (Shi et al., 2023) でも主要テスト環境として採用）。

本マップはこの Partial Divider の設計思想を踏襲し、完全分離と完全開放の中間に位置する**適度な協調強制**を実現している。

#### (2) 非対称な機能配置による役割分担の促進

**対応する先行研究**: Carroll et al. (2019, NeurIPS) — Asymmetric Advantages

Carroll et al. (2019) の Asymmetric Advantages レイアウトでは、各プレイヤーが異なる機能要素に近接して配置されることで、**自然な役割の専門化（specialization）** が促進される。

本マップでは以下の非対称配置を採用している:

| 要素 | 左側 | 右側 | 非対称性の効果 |
| --- | --- | --- | --- |
| 提供口（SV） | 1 箇所 | なし | 右側プレイヤーは自力でサーブ不可 → 連携必須 |
| まな板（CB） | 2 枚（row 3, 4） | 2 枚（row 2, 3） | 切る作業は左右対称 |
| 皿（P） | 下壁（col 2, 3） | 上壁（col 7, 8） | 取得経路が左右で異なる |
| ゴミ箱（X） | 上部（col 0） | 下部（col 10） | 廃棄経路の対称性を確保 |

特に**提供口が左側にのみ存在**する点が重要である。右側の AI エージェントが完成品を届けるには左側の通路を通るか、リレーカウンターを介した受け渡しが必要となり、Carroll et al. の Forced Coordination 的な協調要素が自然に組み込まれている。

#### (3) 共有リソースへのアクセスによる動線の交差

**対応する先行研究**: Carroll et al. (2019, NeurIPS) — Coordination Ring, Cramped Room

食材クレート（レタス: col 5, row 1 / トマト: col 5, row 5）は中央壁の上下端に配置されており、**両プレイヤーがアクセスする共有リソース**である。食材取得のために両者が中央付近に集まることで、Carroll et al. (2019) の Cramped Room で見られるような低レベル動作協調（衝突回避）の課題が発生する。

さらに、皿の配置が左上・右下に分散しているため、**プレイヤーの移動動線が交差**し、Coordination Ring レイアウトに見られる方向調整の課題も内包している。

#### (4) ボトルネック通路による衝突調整

**対応する先行研究**: Fontaine et al. (2021, RSS) — 環境形状と協調行動の関係

Fontaine et al. (2021) は「環境の形状がエージェントの協調行動を根本的に変える」ことを示し、狭い空間は不均等な作業分担を促進し、広い空間は均等な分担を可能にすることを明らかにした。

本マップの中央壁により形成される上下 2 つの通路はボトルネックとして機能し、両プレイヤーが同時に通過しようとする際の**動的な調整判断**を要求する。これは環境の空間構造を利用した協調課題の付与であり、Fontaine et al. の知見と整合する。

#### (5) マップサイズの妥当性

**先行研究との比較**:

| レイアウト | 出典 | サイズ | 内部歩行面積 |
| --- | --- | --- | --- |
| Cramped Room | Carroll et al. (2019) | 5 × 4 | 約 6 タイル |
| Partial Divider | Wang et al. (2020) | 7 × 7 | 約 25 タイル |
| Asymmetric Advantages | Carroll et al. (2019) | 9 × 5 | 約 20 タイル |
| **test2.txt** | **本研究** | **11 × 7** | **約 36 タイル（片側約 15 タイル）** |

全体の歩行面積は先行研究よりやや広いが、中央壁による分割を考慮すると各半分の実効面積は約 15 タイルとなり、Asymmetric Advantages（約 20 タイル）と同等の規模である。この広さは:

- 参加者が操作に慣れるまでの余裕を確保しつつ
- 移動距離が長すぎず、制限時間内に十分な試行が可能
- Observer AI の助言が空間的に意味を持つ（「あちら側へ行きましょう」等）程度の空間的分離を実現

#### (6) 本研究の独立変数との適合性

本実験の独立変数は「Task AI 能力」と「Observer AI 正確性」の 2 要因であり、マップの協調難易度自体は操作対象ではない。したがって、マップには以下の性質が求められる:

1. **Task AI の能力差が観察可能**: 部分的分離により AI の移動・判断パターンが見えやすく、能力の高低が行動品質として知覚されやすい
2. **Observer AI の助言が文脈的に意味を持つ**: 空間分離があるため「あなたはこちらを担当しましょう」「AI がリレーに置きました」等の助言が具体的状況と対応する
3. **難易度が極端でない**: 簡単すぎると天井効果、難しすぎると床効果が生じ、条件間の差異が検出困難になる

test2.txt の Partial Divider + 非対称配置の組み合わせは、これら 3 条件を同時に満たす設計である。

### 総合評価

| 設計原則 | 先行研究 | test2.txt の対応 |
| --- | --- | --- |
| 部分的空間分離 | Wang et al. (2020) Partial Divider | 中央壁（3 タイル）で実現 |
| 非対称な機能配置 | Carroll et al. (2019) Asymmetric Advantages | 提供口が左側のみ |
| 強制的協調要素 | Carroll et al. (2019) Forced Coordination | 提供口の片側集中による連携必須化 |
| 共有リソースの衝突 | Carroll et al. (2019) Cramped Room / Coordination Ring | 中央食材への共有アクセス |
| ボトルネック通路 | Fontaine et al. (2021, RSS) | 上下通路による動的調整 |
| 適切なマップサイズ | Carroll et al. (2019), Wang et al. (2020) | 片側約 15 タイル ≒ 先行研究と同等 |
| 解決可能性 | Ruhdorfer et al. (2024, TMLR) | 両者とも全要素にアクセス可能 |

### 引用文献

- Carroll, M., Shah, R., Ho, M. K., Griffiths, T., Seshia, S., Abbeel, P., & Dragan, A. (2019). On the Utility of Learning about Humans for Human-AI Coordination. *Advances in Neural Information Processing Systems (NeurIPS)*, 32.
- Wang, R., Wu, S., Evans, J. A., Tenenbaum, J. B., Parkes, D. C., & Kleiman-Weiner, M. (2020). Too many cooks: Bayesian inference for coordinating multi-agent collaboration. *Topics in Cognitive Science*, 12(2), 414–432.
- Shi, H., et al. (2023). OvercookedGPT: Collaborative task planning with LLMs. *GitHub*. https://github.com/BladeTransformerLLC/OvercookedGPT
- Fontaine, M. C., Hsu, Y.-C., Zhang, Y., Tjanaka, B., & Nikolaidis, S. (2021). On the Importance of Environments in Human-Robot Coordination. *Robotics: Science and Systems (RSS)*.
- Ruhdorfer, T., et al. (2024). The Overcooked Generalisation Challenge. *Transactions on Machine Learning Research (TMLR)*.
