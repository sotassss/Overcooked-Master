# 先行研究まとめ：AIの salience（目立ち）を変える研究、ロボットが動いて介入する研究

- 作成日: 2026-12-01
- 目的: Study 2（ガイドAIを物理ロボット「ひょっこりシェフ」で目立たせ、teammate AI への信頼が変わるかを調べる）の関連研究を整理する
- 重視した観点: **HCI の研究であること**、**人間とAIが一緒に作業する場面であること**
- 調べ方: Web 検索（2026-12-01）。**ほとんどの論文はアブストラクトと書誌情報しか確認していない**。引用する前に本文で、手法・参加者数・効果量を確認すること（各表の「確認」の列を参照）

---

## 1. 結論

1. **「ロボットが動いて目立つことで、別のAIへの信頼が変わるか」を直接調べた研究は、今回の検索では見つからなかった**（検索は網羅的ではない）。
2. 関連する研究は、次の5つの流れに分かれる。本研究はこれらが交わる位置にある。

| 流れ | 主な知見 | 本研究で使うところ |
| --- | --- | --- |
| A. 物理ロボットと画面上のエージェントの比較 | 同じ部屋にいるロボットのほうが、説得力・好感・従いやすさが高い。効くのは「体があること」より「同じ空間にいること」 | ロボットを参加者の目の前に置く根拠 |
| B. ロボットが動いて人の作業に割り込む研究 | 動きの速さや向きだけで「急ぎ度」が伝わる。割り込みは役に立っても、相手の評価を下げることがある | 出方の速さを毎回そろえる根拠。作業妨害を測る根拠 |
| C. 動きや形の変化で知らせる通知（形が変わるインタフェース） | 速い動きは見落とされにくく、すぐ気づかれる。視野の中心に近いほど気づかれやすい | 「にゅっ」と速く出す・画面のすぐ上に出す根拠 |
| D. 人間とAIの共同作業でのAIの見せ方・介入の仕方（HCI） | AIの「存在の見せ方」や介入のタイミングで、効率と作業妨害の釣り合いが変わる。意図を説明すると信頼が上がる | 本研究の直接の土台（HCI・人間とAIの共同作業） |
| E. 複数の自動化・AIの間での信頼の波及 | 1つの自動化の失敗が、ほかの自動化への信頼も下げる（system-wide trust）。逆に、別々に評価される場合もある | 本研究の従属変数（ガイドAI → teammate AI への波及）の理論的な背景 |

3. **本研究の新しさ**（この整理から言えること）
   - これまでの研究は、**同じ1つのエージェント**を、ロボットと画面とで比べるものがほとんど。本研究は**片方のAI（ガイド）の目立ち方だけを変え、もう片方のAI（teammate）への信頼を測る**。
   - 信頼の波及（E）の研究は、**信頼性（当たり外れ）**を操作している。**目立ち方（salience）**を操作した研究は見当たらない。
   - 割り込みや通知の研究（B、C）は、**気づきやすさや受け入れやすさ**を測っている。**信頼**までは扱っていない。
   - 人間とAIの共同作業の HCI 研究（D）は、画面の中で完結しており、**物理的な体**による介入は扱っていない。

---

## 2. 研究の一覧

「確認」の列: ◎ 本文を確認／○ アブストラクトと書誌を確認／△ 他の論文での紹介や検索結果の要約だけで確認（書誌も要確認）。今回、本文まで確認したものはない。

### A. 物理ロボットと画面上のエージェントの比較（存在感）

| 文献 | 何をしたか | 主な結果 | 本研究との関係 | 確認 |
| --- | --- | --- | --- | --- |
| Bainbridge, Hart, Kim, Scassellati (2011). The Benefits of Interactions with Physically Present Robots over Video-Displayed Agents. *Int. J. Social Robotics* 3(1) | 人型ロボットと本を動かす共同作業。同じ部屋にいる条件と、ライブ映像で映す条件を比べた | あいさつや協力は差がなかった。一方、**変わった依頼に従う割合**と、ロボットとの距離のとり方は、同じ部屋にいるときに大きかった | 「物理的にいると従いやすい」の代表例。ガイドAIの助言に従う割合が上がる可能性がある | ○ |
| Li (2015). The benefit of being physically present: A survey of experimental works comparing copresent robots, telepresent robots and virtual agents. *IJHCS* 77 | 33の実験を整理したレビュー | ロボットは**同じ空間にいるとき**、画面に映すときより説得力が高く好まれる。画面に映すと、ロボットも画面上のエージェントも差がない → 効くのは「体」より「同じ空間にいること」 | ロボットを画面に映すのではなく、**物理的に出す**必要がある根拠 | ○ |
| Wainer, Feil-Seifer, Shell, Matarić (2006, 2007). RO-MAN | ハノイの塔をコーチするロボット。目の前のロボット、遠隔のロボット、シミュレーションを比べた | 目の前のロボットが、最も「役に立つ」「見守ってくれる」「楽しい」と評価された | 課題を手伝う役のロボットでも存在感の効果がある | ○ |
| Kiesler, Powers, Fussell, Torrey (2008). Anthropomorphic Interactions with a Robot and Robot-like Agent. *Social Cognition* 26(2) ／ Powers et al. (HRI 2007) | 健康についての会話。ロボットと、ロボットのような画面上のエージェントを比べた（113人） | ロボットのほうが長く関わってもらえ、生き生きして個性が強いと評価された | ロボットは**目新しさ**でも注目を集める → 操作チェックと練習試行が必要 | ○ |
| Pan & Steed (2016). *Frontiers in Robotics and AI* 3:12 | 専門家と非専門家の助言者を、ビデオ・アバター・ロボットで見せ、どちらの助言を求めるかを調べた | 参加者は専門家の助言を見分けられたが、見せ方による偏りがあった。ビデオとロボットでは差がなく、アバターは信頼の形成に悪く働いた | **助言者の見せ方が、助言への信頼を変える**例 | ○ |
| Correia et al. (2020). The Dark Side of Embodiment – Teaming Up With Robots VS Disembodied Agents. RSS 2020 | 協力的なエージェントと自分勝手なエージェントがいるチームで、体の有無を比べた | 体がないとき、協力的なエージェントはより良く、自分勝手なエージェントはより悪く評価された。**体があることで評価が良くなるとは限らない** | ガイドAIを目立たせると、評価が両方向に動く可能性がある | △ |

### B. ロボットが動いて人の作業に割り込む研究（HRI）

| 文献 | 何をしたか | 主な結果 | 本研究との関係 | 確認 |
| --- | --- | --- | --- | --- |
| Saulnier, Sharlin, Greenberg (2011). Exploring Minimal Nonverbal Interruption in Social HRI. RO-MAN 2011 | ロボットが話しかける前の、動きだけの割り込み（動きの速さ、視線、頭の動き、向き、近づく距離）を設計して評価した | 人は、最小限の動きからでもロボットの割り込みの**急ぎ度**を読み取れた | 出る速さが違うと「急ぎ度」が伝わってしまう → **速さは毎回同じにする**（交絡を防ぐ） | ○ |
| 割り込みの受けやすさを予測するロボット（arXiv:1804.06383、HRI 系。著者は要確認） | 模擬の組み立て作業（42人）。相手が割り込まれてもよいタイミングを予測するロボット | タイミングを考えるロボットは「思いやりがある」と評価されたが、作業の成績は上がらなかった | 割り込みのタイミングは、成績より**相手への評価**に効く | △ |
| 人間とロボットのチームでの割り込みのコスト（arXiv:2311.00785） | ロボットが質問するタイミング・内容・距離を変え、相手の作業への影響を調べた | 作業成績はわずかに下がるだけだったが、割り込むロボットは**「役に立たない」と評価された** | ポップが多すぎると、ガイドAIの評価が下がる可能性がある → 回数は予備実験で決める | △ |
| 立ち休憩を促すロボット（*Int. J. Social Robotics*, 2023, DOI 10.1007/s12369-023-01086-x） | 机の上のロボットと、体のない休憩通知を2日間比べた | ロボットのほうが楽しく、関わってもらえた。ただし、決まったタイミングで促すことが弱点だった | 机の上で物理的に促すロボットの近い例 | △ |
| The Haunted Desk（Kim et al., HRI 2021 Late-Breaking Report） | 自動で動く昇降デスクで、姿勢の変化を促す | 予備的な研究（結果は未報告） | 「家具が動く」型の介入 | △ |

### C. 動きや形の変化で知らせる通知（HCI）

| 文献 | 何をしたか | 主な結果 | 本研究との関係 | 確認 |
| --- | --- | --- | --- | --- |
| Dimitriadis & Alexander (2014). Evaluating the effectiveness of physical shape-change for in-pocket mobile device notifications. CHI 2014 | ポケットの中の端末が形を変えて知らせる方式を、振動と比べた（2つの実験） | **速く脈打つ形の変化**は、普通の振動より見落とされにくく、早く気づかれた。変化の種類で急ぎ度も伝わった | 「にゅっ」と速く出す設計の根拠 | ○ |
| 視野の周辺での形が変わる通知（Carleton 大学、ISS） | 主作業をしながら、視野の中心に近い位置と遠い位置に出る通知を比べた | **中心に近い位置**のほうが、正しく気づかれた | ロボットを**アドバイス枠のすぐ上**に出す根拠 | △ |
| Lee, Lee, Choe (2023). Decorative, Evocative, and Uncanny: Reactions on Ambient-to-Disruptive Health Notifications via Plant-Mimicking Shape-Changing Interfaces. CHI 2023 | 植物を模した、形が変わる物体による健康通知。どこまで邪魔してよいかを10人に聞いた | 自然に見せたデザインが、ときに「不気味」「陰気」と受け取られた | 動く物体の印象が意図とずれる危険 → 外見の事前評価が必要 | ○ |
| 机の上の自律ランプ（UCL） | オフィス作業を支えるランプの動きで、メッセージを伝える方法を探った | 動きでメッセージを表現できる可能性を示した | 机の上の動く物による通知の例 | △ |

### D. 人間とAIの共同作業でのAIの見せ方・介入（HCI）

| 文献 | 何をしたか | 主な結果 | 本研究との関係 | 確認 |
| --- | --- | --- | --- | --- |
| Pu, Lazaro, Arawjo, Xia, Xiao, Grossman, Chen (2025). Assistance or Disruption? Exploring and Evaluating the Design and Trade-offs of Proactive AI Programming Support. CHI 2025 | プログラミングを手伝うAI。①頼まれたら答える、②自分から手伝う、③自分から手伝い、**存在と文脈を見せる**、の3条件を比べた（18人、参加者内計画） | 自分から手伝うAIは効率を上げたが、**作業を中断させる**こともあった。介入のタイミングを工夫すると、返答を理解するまでの時間が短くなった | **人間とAIの共同作業で「AIの存在の見せ方」を操作した HCI 研究**として最も近い。本研究はこれを物理的な体に広げる | ○ |
| Buçinca, Malaya, Gajos (2021). To Trust or to Think: Cognitive Forcing Functions Can Reduce Overreliance on AI in AI-assisted Decision-making. CSCW 2021 | AIの助言の出し方を変える設計（3種類）を、説明つきAIと比べた（199人） | 考えさせる設計は、AIへの過剰な依存を減らした。ただし、利用者からの評価は低かった | 助言の**出し方**で依存が変わる → 本研究では助言の文は固定し、見せ方だけを変える | ○ |
| Le Guillou, Prévot, Berberian (2023). Trusting Artificial Agents: Communication Trumps Performance. AAMAS 2023 | Overcooked で、AIの意図を説明するかどうかを変えた | 意図を説明すると、信頼と任せる気持ちが上がった。信頼はチームの成績とは切り離されていた | **Overcooked で信頼を測った例**。成績と信頼が一致しないことに注意 | ○ |
| de Visser et al. (2016). Almost Human: Anthropomorphism Increases Trust Resilience in Cognitive Agents. *J. Exp. Psychol.: Applied* 22(3) | 信頼性が徐々に下がる助言を、コンピュータ・アバター・人から受けた（3実験） | 人間らしいエージェントほど、信頼が崩れにくかった。ただし後の追試では、支持は弱い | ロボット化（人間らしさの付加）が信頼の崩れにくさに効く可能性 | ○ |
| Carroll et al. (2019). On the Utility of Learning about Humans for Human-AI Coordination. NeurIPS 2019 | Overcooked を人間とAIの協調の課題として整備した | 人間のデータで学習したAIのほうが、人間とうまく協調した | 本研究のゲーム環境の出発点（前研究と同じ） | △（前研究で引用済み） |

### E. 複数の自動化・AIの間での信頼の波及

| 文献 | 何をしたか | 主な結果 | 本研究との関係 | 確認 |
| --- | --- | --- | --- | --- |
| Geels-Blair, Rice, Schwark (2013). 複数の自動化の誤警報・見逃しが、ほかの自動化への従い方に波及する研究（*Int. J. Aviation Psychology*。題名は要確認） | 8つの計器それぞれに自動の補助がつく監視作業 | 信頼性70%の補助が1つあるだけで、信頼性100%のほかの補助への従い方・頼り方も下がった（**system-wide trust**） | ガイドAI → teammate AI への波及の理論的な背景 | △ |
| Foroughi et al. (2023) | 4つの自律エージェントで目標を見つける課題 | 信頼性70%のエージェント1つが、完璧なほかの3つへの信頼も下げた | 同上 | △ |
| Chung & Yang (2026). System-Wide Trust (SWT) Versus Component-Specific Trust (CST) in Multi-Agent Human–Agent Teams. *Human Factors*（DOI 10.1177/00187208261464006） | 複数エージェントのチームで、信頼が一体として動くか、個別に動くかを調べた | 信頼が**似てくる人**（同化）、**独立な人**、**差が広がる人**（対比）がいた。個人差が大きい | 前研究の「非対称な波及」と比べる材料。分析では個人差を扱う | △ |
| Ikejima et al. (2026). CHI PLAY 2026（DOI 10.1145/3831338）【前研究】 | Overcooked 型ゲームで、teammate AI とガイドAIの能力を操作した | 波及は非対称で、salience の違いで説明された | **本研究の出発点** | ◎（自分の論文） |

---

## 3. 本研究の設計への示唆

| 示唆 | 根拠 | ロボットの設計（要件定義書）への反映 |
| --- | --- | --- |
| ロボットは画面に映すのではなく、**同じ空間に物理的に置く** | Li 2015、Bainbridge 2011 | 実装済みの方針（モニターの裏から出る） |
| 出る**速さと動き方は毎回同じ**にする | Saulnier 2011（動きの速さで急ぎ度が伝わる） | 速さは固定（0.3〜0.5 秒）。急ぎの助言だけ速く出す、などはしない |
| **速く**、**視野の中心の近く**に出す | Dimitriadis & Alexander 2014、Carleton の周辺視野の研究 | 画面右上・アドバイス枠のすぐ上に出す |
| 割り込みが多すぎると評価が下がる | arXiv:2311.00785、Pu et al. 2025 | ポップの回数（1試行3回）は予備実験で調整し、作業成績も測る |
| 目新しさの影響を取り除く | Kiesler et al. 2008 | 練習で一度見せる。条件の順序をカウンターバランスする |
| 目立たせると、評価がどちらの方向にも動きうる | Correia et al. 2020 | 仮説は方向つきにするか、両側検定にするかを事前に決める |
| 信頼の波及には個人差が大きい | Chung & Yang 2026 | 個人ごとの傾き（混合モデル）で分析する |
| 質問紙の信頼と、行動としての依存は別物 | Le Guillou et al. 2023、Buçinca et al. 2021 | R-1 の依存率（行動）と信頼尺度（質問紙）を両方とる |

---

## 4. 次に調べるとよいこと

1. 上の表の論文の**本文**（特に Pu et al. 2025、Bainbridge 2011、Li 2015、Geels-Blair et al. 2013）。
2. ACM Digital Library で CHI・CSCW・CHI PLAY・HRI（2020〜2026年）を対象に検索する。検索語の例: "agent salience"、"agent presence"、"embodied notification"、"physical notification robot"、"human-AI teaming embodiment"、"trust spillover multi-agent"、"system-wide trust AI"。
3. **ゲームの中でのAIアドバイザー**（コーチ・ナビゲーター）を物理ロボットで出した研究。今回の検索では見つからなかった。

---

## 参考リンク

- [Bainbridge et al. 2011（Springer）](https://link.springer.com/doi/10.1007/s12369-010-0082-7) ／ [同 ROMAN 2008 版](https://scazlab.yale.edu/sites/default/files/files/Bainbridge-ROMAN-2008.pdf)
- [Li 2015（Napier 大学リポジトリ）](https://napier-repository.worktribe.com/output/3636900/the-benefit-of-being-physically-present-a-survey-of-experimental-works-comparing-copresent-robots-telepresent-robots-and-virtual-agents)
- [Wainer et al. 2006（USC）](https://robotics.usc.edu/publications/498) ／ [Wainer et al. 2007（USC）](https://robotics.usc.edu/publications/521)
- [Kiesler et al. 2008（CMU）](https://www.cs.cmu.edu/~kiesler/anthropomorphism-org/interaction.html) ／ [Powers et al. HRI 2007](https://collablab.northwestern.edu/CollabolabDistro/nucmc/Powers_Kiesler_HRI2007.pdf)
- [Pan & Steed 2016（Frontiers）](https://www.frontiersin.org/articles/10.3389/frobt.2016.00012/pdf)
- [Correia et al. 2020（RSS）](https://roboticsconference.org/2020/program/papers/10.html)
- [Saulnier et al. 2011（Calgary）](https://prism.ucalgary.ca/items/ca8496c4-8b18-4f0f-9cec-5d252ca37f90/full)
- [割り込みの受けやすさを予測するロボット（arXiv:1804.06383）](https://arxiv.org/abs/1804.06383)
- [人間とロボットのチームでの割り込みのコスト（arXiv:2311.00785）](https://arxiv.org/pdf/2311.00785)
- [立ち休憩を促すロボット（IJSR 2023）](https://link.springer.com/article/10.1007/s12369-023-01086-x)
- [The Haunted Desk（HRI 2021）](https://sensifylab.cis.udel.edu/docs/2021-Kim-HRI-TheHauntedDesk-Abstract.pdf)
- [Dimitriadis & Alexander 2014（Bath）](https://researchportal.bath.ac.uk/en/publications/evaluating-the-effectiveness-of-physical-shape-change-for-in-pock/)
- [周辺視野の形が変わる通知（Carleton）](https://cil.csit.carleton.ca/b/wp-content/uploads/2017/09/ISS-Ambient-Notifications-Finalv1.pdf)
- [Lee et al. の学位論文（UMD、CHI 2023 の元）](https://drum.lib.umd.edu/handle/1903/28751)
- [机の上の自律ランプ（UCL）](https://discovery-pp.ucl.ac.uk/id/eprint/10040093/1/proceedings.pdf)
- [Pu et al. 2025（arXiv）](https://arxiv.org/pdf/2502.18658)
- [Buçinca et al. 2021（Harvard）](https://www.eecs.harvard.edu/~kgajos/papers/2021/bucinca2021trust.shtml)
- [Le Guillou et al. 2023（AAMAS）](https://www.southampton.ac.uk/~eg/AAMAS2023/pdfs/p299.pdf)
- [de Visser et al. 2016（eScholarship）](https://escholarship.org/uc/item/3bz0w09k)
- [Chung & Yang 2026（Human Factors）](https://sage.cnpereading.com/doi/10.1177/00187208261464006)
- [信頼の伝染：人間・人間・AIのチーム（Georgia Tech）](https://repository.gatech.edu/entities/publication/6270ebdb-9c3d-44f8-ad19-03c470715266)
