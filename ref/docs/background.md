# 研究背景：協調タスクにおけるObserver AIの信頼性がTask AIへの信頼に及ぼす影響

## 1.1 複数AIが協働する時代の到来

人工知能（AI）技術の急速な発展に伴い、人間がAIと協調して作業を行う場面は多様な領域に拡大している。[Brynjolfsson et al.（2023）](https://doi.org/10.1093/qje/qjae044)は5,179名のカスタマーサポート担当者を対象とした大規模調査において、生成AIアシスタントの導入が平均14%の生産性向上をもたらすことを報告した。この研究は、現代の業務環境においてAIが単なる道具ではなく作業パートナーとして機能しつつある実態を示している。

とりわけ注目すべきは、現実のシステムが単一のAIではなく**複数のAIエージェント**を統合する方向に進化している点である。自動運転車は知覚・判断・制御を担う複数のAIサブシステムの協調により動作し（[Awad et al., 2018](https://doi.org/10.1038/s41586-018-0637-6)）、医療現場では診断支援AI・画像解析AI・意思決定支援AIが併存する。[Seeber et al.（2020）](https://doi.org/10.1016/j.im.2019.103174)は65名の協調研究者による国際的イニシアティブにおいて、AIを受動的なツールではなく能動的なチームメンバーとして捉える研究アジェンダを提唱し、AIがチーム内で果たす役割の多様化と複数AI共存環境の設計の重要性を論じた。

こうした複数AIシステムにおいて、ユーザが各AIエージェントに対してどのように信頼を形成し、それらの信頼がエージェント間でどのように影響しあうかは、システム設計上の重要な問いである。

## 1.2 自動化・AIへの信頼

信頼は、人間とAIの協調の成否を左右する中核的な心理変数として位置づけられている。[Lee & See（2004）](https://doi.org/10.1518/hfes.46.1.50_30392)は自動化への信頼を「不確実性と脆弱性を特徴とする状況において、エージェントが自己の目標達成を助けるであろうという態度」と定義し、信頼が分析的・類推的・情動的プロセスを通じて形成されるモデルを提唱した。[Hoff & Bashir（2015）](https://doi.org/10.1177/0018720814547570)は101本の論文を統合レビューし、信頼を性向的（個人差）・状況的（文脈依存）・学習的（経験基盤）の3層で捉えるモデルを提案した。このモデルは、信頼がエージェントとの直接経験だけでなく、文脈や環境的要因からも影響を受けることを示唆する。

信頼の規定因に関して、[Hancock et al.（2011）](https://doi.org/10.1177/0018720811417254)のメタ分析は、ロボット関連要因（とりわけパフォーマンス）が信頼との関連が最も強いことを示した一方、環境的要因も有意な影響を持つことを報告した。[Muir & Moray（1996）](https://doi.org/10.1080/00140139608964474)はプロセス制御シミュレーションを用いた実験で、自動化の能力知覚が信頼の中核であることを実証し、能力の低下を示す兆候がシステムパフォーマンスに実質的な影響がなくとも信頼を低下させることを報告した。

近年では、AIをチームメンバーとして捉える「Human-AI Teaming」の枠組みが発展している。[O'Neill et al.（2022）](https://doi.org/10.1177/0018720820960865)は人間−自律エージェントのチーミングに関する実証研究を包括的にレビューし、人間がAIをチームメンバーとして認識しない限りチーミングは成立しないことを指摘した。[Berretta et al.（2023）](https://doi.org/10.3389/frai.2023.1250725)はスコーピングレビューにおいて、コミュニケーション・状況認識・共有メンタルモデルといったチームワーク構成概念がHuman-AIチームにどう適用されるかを整理し、チームとしてのAIとの信頼構築の重要性を論じた。[Hagemann et al.（2023）](https://doi.org/10.3389/frai.2023.1252897)は、複雑な作業領域におけるHuman-AIチーミングの成功要件として、応答性・状況認識・柔軟な意思決定を挙げ、過度な信頼と不信の両方がパフォーマンスを損なう点を強調した。

## 1.3 信頼の移転とスピルオーバー：関連領域の知見

「信頼のスピルオーバー」、すなわちある対象への信頼が関連する別の対象への信頼に波及する現象は、社会心理学や電子商取引の領域で広く研究されてきた。

[Stewart（2003）](https://doi.org/10.1287/orsc.14.1.5.12810)はWeb上での信頼移転の認知モデルを開発・検証し、ハイパーリンクで結ばれた組織間で知覚された相互関係と類似性に基づいて信頼が移転することを示した。[Chen et al.（2016）](https://doi.org/10.1080/10864415.2016.1087828)は294名のオンライン購買者を対象とした研究で、プラットフォームへの信頼が個別の売り手への信頼に正の影響を与えること（信頼のスピルオーバー）を実証し、制度的メカニズムがこの移転を調整することを報告した。これらの研究は、ある実体への信頼がその実体と関連する（あるいは同一システムに属する）別の実体への信頼に波及しうるという、信頼移転の一般的メカニズムを支持する。

こうした信頼のスピルオーバーを支える心理的メカニズムの一つとして、情報源の信頼性効果が挙げられる。[Hovland & Weiss（1951）](https://doi.org/10.1086/266350)は古典的研究において、情報源の信頼性（専門性と誠実さ）がメッセージの説得力に影響することを実証した。[Pornpitakpan（2004）](https://doi.org/10.1111/j.1559-1816.2004.tb02547.x)は50年にわたる実証研究のレビューにおいて、高信頼性の情報源が低信頼性の情報源よりも一般に態度変容をもたらすことを確認した。本研究の文脈では、Observer AIが一種の「情報源」として機能しており、その信頼性がTask AIに関する判断（信頼）に波及する経路として、情報源信頼性効果が理論的基盤を提供する。

また、人々がAIやロボットに対してカテゴリレベルの判断を行うことも、スピルオーバーの基盤となる。[Eyssel & Kuchenbrandt（2012）](https://doi.org/10.1111/j.2044-8309.2011.02082.x)はヒューマノイドロボットに対して人間が社会的カテゴリ化を適用することを示し、内集団ロボットと外集団ロボットで擬人化や心理的距離の評価が異なることを報告した。[Carpinella et al.（2017）](https://doi.org/10.1145/2909824.3020208)はロボットの社会的属性尺度（RoSAS）を開発し、人々が温かさ・能力・不快感という人間社会と同じ基本次元でロボットをカテゴリ的に評価することを示した。これらの知見は、Observer AIとTask AIが「AI」という同一カテゴリに属するものとして知覚され、一方への評価が他方へと般化する可能性を支持する。

## 1.4 複数AIシステムにおける信頼：未解明の課題

上述の先行研究は、信頼が文脈・環境・関連する他の実体から影響を受けること、そして信頼が実体間で移転しうることを示している。しかし、**Human-AI Interaction（HAI）領域において、同一システム内の複数AIエージェント間での信頼スピルオーバーを直接的に検証した研究は極めて限られている**。

既存の複数AI信頼研究は、主にマルチロボットチームにおける信頼のモデリングに焦点を当てている。[Guo et al.（2024）](https://doi.org/10.1007/s10514-024-10175-3)はマルチヒューマン・マルチロボットチームにおける信頼推論・伝播モデル（TIP）を提案し、直接経験と間接経験の両方が信頼形成に寄与することを数理的に示した。[Wildman et al.（2024）](https://doi.org/10.1177/20413866241253278)はHuman-Agentチームにおける信頼の多参照的（multireferent）・多水準的（multilevel）な性質を指摘し、個別エージェントへの信頼とチーム全体への信頼が区別されつつも相互に影響しあう構造を論じた。しかし、これらは理論的枠組みの提案や計算モデルの構築が主であり、実際の協調タスクにおける実証的検証は不足している。

## 1.5 本研究の位置づけ

本研究は、リアルタイム協調ゲーム環境（Overcooked; [Carroll et al., 2019](https://proceedings.neurips.cc/paper/2019/hash/f5b1b89d98b7286673128a5fb112cb9a-Abstract.html)）を用いて、Observer AIの助言の正確性がTask AIへの信頼に及ぼす影響を実証的に検証する。具体的には、助言を提供するObserver AIの正確性（高/低）とTask AIの能力（高/低）を実験的に操作し、Observer AIの信頼性がTask AIへの信頼に波及するか（スピルオーバー）、またその効果がTask AIの能力水準によって調整されるかを検討する。

## 参考文献

- Ashktorab, Z., et al. (2020). Human-AI collaboration in a cooperative game setting. *Proc. ACM Hum.-Comput. Interact.*, 4(CSCW2), Article 96. [DOI](https://doi.org/10.1145/3415167)
- Awad, E., et al. (2018). The Moral Machine experiment. *Nature*, 563, 59–64. [DOI](https://doi.org/10.1038/s41586-018-0637-6)
- Berretta, S., et al. (2023). Defining human-AI teaming the human-centered way. *Front. Artif. Intell.*, 6, 1250725. [DOI](https://doi.org/10.3389/frai.2023.1250725)
- Brynjolfsson, E., et al. (2023). Generative AI at Work. *Q. J. Econ.*, 140(2), 889–942. [DOI](https://doi.org/10.1093/qje/qjae044)
- Carpinella, C. M., et al. (2017). The Robotic Social Attributes Scale (RoSAS). *ACM/IEEE HRI*, 254–262. [DOI](https://doi.org/10.1145/2909824.3020208)
- Carroll, M., et al. (2019). On the utility of learning about humans for human-AI coordination. *NeurIPS*, 32. [Link](https://proceedings.neurips.cc/paper/2019/hash/f5b1b89d98b7286673128a5fb112cb9a-Abstract.html)
- Chen, X., et al. (2016). What drives trust transfer? *Int. J. Electron. Commer.*, 20(2), 261–289. [DOI](https://doi.org/10.1080/10864415.2016.1087828)
- Dietvorst, B. J., et al. (2015). Algorithm aversion. *J. Exp. Psychol. Gen.*, 144(1), 114–126. [DOI](https://doi.org/10.1037/xge0000033)
- Eyssel, F., & Kuchenbrandt, D. (2012). Social categorization of social robots. *Br. J. Soc. Psychol.*, 51(4), 724–731. [DOI](https://doi.org/10.1111/j.2044-8309.2011.02082.x)
- Guo, Y., et al. (2024). TIP: A trust inference and propagation model. *Auton. Robots*, 48, 175–193. [DOI](https://doi.org/10.1007/s10514-024-10175-3)
- Hagemann, V., et al. (2023). Human-AI teams—Challenges for a team-centered AI. *Front. Artif. Intell.*, 6, 1252897. [DOI](https://doi.org/10.3389/frai.2023.1252897)
- Hancock, P. A., et al. (2011). A meta-analysis of factors affecting trust in HRI. *Hum. Factors*, 53(5), 517–527. [DOI](https://doi.org/10.1177/0018720811417254)
- Hoff, K. A., & Bashir, M. (2015). Trust in automation. *Hum. Factors*, 57(3), 407–434. [DOI](https://doi.org/10.1177/0018720814547570)
- Hovland, C. I., & Weiss, W. (1951). The influence of source credibility. *Public Opin. Q.*, 15(4), 635–650. [DOI](https://doi.org/10.1086/266350)
- Jian, J. Y., et al. (2000). Foundations for a scale of trust in automated systems. *Int. J. Cogn. Ergon.*, 4(1), 53–71. [DOI](https://doi.org/10.1207/S15327566IJCE0401_04)
- Lee, J. D., & See, K. A. (2004). Trust in automation. *Hum. Factors*, 46(1), 50–80. [DOI](https://doi.org/10.1518/hfes.46.1.50_30392)
- Muir, B. M., & Moray, N. (1996). Trust in automation. Part II. *Ergonomics*, 39(3), 429–460. [DOI](https://doi.org/10.1080/00140139608964474)
- O'Neill, T., et al. (2022). Human–autonomy teaming. *Hum. Factors*, 64(5), 904–938. [DOI](https://doi.org/10.1177/0018720820960865)
- Parasuraman, R., & Manzey, D. H. (2010). Complacency and bias in human use of automation. *Hum. Factors*, 52(3), 381–410. [DOI](https://doi.org/10.1177/0018720810376055)
- Pornpitakpan, C. (2004). The persuasiveness of source credibility. *J. Appl. Soc. Psychol.*, 34(2), 243–281. [DOI](https://doi.org/10.1111/j.1559-1816.2004.tb02547.x)
- Robinette, P., et al. (2016). Overtrust of robots in emergency evacuation. *ACM/IEEE HRI*, 101–108. [DOI](https://doi.org/10.1109/HRI.2016.7451740)
- Roesler, E., et al. (2021). A meta-analysis on anthropomorphism in HRI. *Sci. Robot.*, 6(58), eabj5425. [DOI](https://doi.org/10.1126/scirobotics.abj5425)
- Ryan, R. M., et al. (2006). The motivational pull of video games. *Motiv. Emot.*, 30(4), 344–360. [DOI](https://doi.org/10.1007/s11031-006-9051-8)
- Seeber, I., et al. (2020). Machines as teammates. *Inf. Manag.*, 57(2), 103174. [DOI](https://doi.org/10.1016/j.im.2019.103174)
- Stewart, K. J. (2003). Trust transfer on the World Wide Web. *Organ. Sci.*, 14(1), 5–17. [DOI](https://doi.org/10.1287/orsc.14.1.5.12810)
- Wickens, C. D., & Dixon, S. R. (2007). The benefits of imperfect diagnostic automation. *Theor. Issues Ergon. Sci.*, 8(3), 201–212. [DOI](https://doi.org/10.1080/14639220500370105)
- Wildman, J. L., et al. (2024). Trust in human-agent teams. *Organ. Psychol. Rev.*, Aug 2024. [DOI](https://doi.org/10.1177/20413866241253278)
