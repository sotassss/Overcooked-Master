"""予備実験：条件ごとの能力評価（guide_ability）・注意評価（guide_attention）の集計レポート。

入力 : result.csv（本番 45 行 = 5 人 × 9 条件）
出力 : 評価集計結果.md（Markdown レポート）と figures/*.png

    python analyze_ratings.py
"""
import sys
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from scipy import stats

HERE = Path(__file__).resolve().parent
SRC = HERE / "result.csv"
OUT = HERE / "評価集計結果.md"
FIG = HERE / "figures"
FIG.mkdir(exist_ok=True)

plt.rcParams.update({
    "font.family": ["Yu Gothic", "Meiryo", "MS Gothic", "sans-serif"],
    "font.size": 10,
    "axes.spines.top": False,
    "axes.spines.right": False,
    "axes.grid": True,
    "grid.color": "#e5e5e5",
    "grid.linewidth": 0.8,
    "axes.axisbelow": True,
    "figure.dpi": 150,
    "savefig.bbox": "tight",
})
COL = {"H": "#0072B2", "M": "#E69F00", "L": "#009E73"}  # Okabe–Ito（色覚多様性に配慮）
C_AB, C_AT, C_MUTED = "#0072B2", "#D55E00", "#9a9a9a"

VARS = {"guide_ability": "能力評価", "guide_attention": "注意評価"}
LV = ["H", "M", "L"]
LVJ = {"H": "High", "M": "Medium", "L": "Low"}
ACC_PCT = {"H": "100%", "M": "80%", "L": "60%"}
BEH_PCT = {"H": "0%", "M": "各10%", "L": "各20%"}

df = pd.read_csv(SRC, encoding="utf-8-sig")
N = df.participant_id.nunique()
lines = []


def out(s=""):
    lines.append(s)


def fmt(x, d=2):
    return "—" if pd.isna(x) else f"{x:.{d}f}"


def sgn(x, d=2):
    return "—" if pd.isna(x) else f"{x:+.{d}f}".replace("-", "−")


def p_fmt(p):
    return "—" if pd.isna(p) else ("<.001" if p < 0.001 else f"{p:.3f}")


def paired(a, b):
    """a−b の対応のある比較：平均差・差分SD・d_z・95% CI・p"""
    d = np.asarray(a) - np.asarray(b)
    n = len(d)
    m, sd = d.mean(), d.std(ddof=1)
    se = sd / np.sqrt(n)
    tc = stats.t.ppf(0.975, n - 1)
    if sd == 0:
        return dict(diff=m, sdd=0.0, dz=np.nan, lo=m, hi=m, p=np.nan)
    p = 2 * stats.t.sf(abs(m / se), n - 1)
    return dict(diff=m, sdd=sd, dz=m / sd, lo=m - tc * se, hi=m + tc * se, p=p)


def rm_anova_2way(var):
    """正確性(3)×挙動(3) 2 要因被験者内分散分析（各セル 1 観測）"""
    y = df.pivot_table(index="participant_id", columns=["accuracy", "behavior"], values=var)
    Y = np.array([[[y.loc[s, (a, b)] for b in LV] for a in LV] for s in y.index])
    n, A, B = Y.shape
    g = Y.mean()
    ms, ma, mb = Y.mean(axis=(1, 2)), Y.mean(axis=(0, 2)), Y.mean(axis=(0, 1))
    msa, msb, mab = Y.mean(axis=2), Y.mean(axis=1), Y.mean(axis=0)
    ss_a = n * B * ((ma - g) ** 2).sum()
    ss_b = n * A * ((mb - g) ** 2).sum()
    ss_ab = n * ((mab - ma[:, None] - mb[None, :] + g) ** 2).sum()
    ss_sa = B * ((msa - ms[:, None] - ma[None, :] + g) ** 2).sum()
    ss_sb = A * ((msb - ms[:, None] - mb[None, :] + g) ** 2).sum()
    resid = (Y - msa[:, :, None] - msb[:, None, :] - mab[None]
             + ms[:, None, None] + ma[None, :, None] + mb[None, None, :] - g)
    ss_sab = (resid ** 2).sum()
    rows = []
    for name, ss, sse, d1 in [("正確性", ss_a, ss_sa, A - 1), ("挙動", ss_b, ss_sb, B - 1),
                              ("正確性×挙動", ss_ab, ss_sab, (A - 1) * (B - 1))]:
        d2 = d1 * (n - 1)
        F = (ss / d1) / (sse / d2)
        rows.append(dict(effect=name, df1=d1, df2=d2, F=F, p=stats.f.sf(F, d1, d2), eta=ss / (ss + sse)))
    return rows


# ================= 集計 =================
cond = []
for c, g in df.groupby("condition"):
    row = dict(cond=f"C{c}", acc=g.accuracy.iloc[0], beh=g.behavior.iloc[0], n=len(g),
               nh=int((g.salience == "high").sum()), score=g.score.mean(), adv=g.advice_count.mean())
    for v in VARS:
        row[v + "_m"], row[v + "_sd"] = g[v].mean(), g[v].std()
        row[v + "_se"] = row[v + "_sd"] / np.sqrt(len(g))
    cond.append(row)
cond = pd.DataFrame(cond)

contr = []
for v, vj in VARS.items():
    for fac, fj, (h, m, l) in [("accuracy", "正確性", ("H", "M", "L")), ("behavior", "挙動", ("H", "M", "L")),
                               ("salience", "Salience", ("high", None, "low"))]:
        pm = df.pivot_table(index="participant_id", columns=fac, values=v, aggfunc="mean")
        r = paired(pm[h], pm[l])
        r.update(var=v, label=f"{vj} × {fj}", fac=fac, high=pm[h].mean(), low=pm[l].mean(),
                 mid=pm[m].mean() if m else np.nan)
        contr.append(r)
contr = pd.DataFrame(contr)
C = {(r.var, r.fac): r for r in contr.itertuples()}

sal = df.pivot_table(index="participant_id", columns="salience",
                     values=list(VARS), aggfunc="mean")
anova = {v: rm_anova_2way(v) for v in VARS}
r_all = df.guide_ability.corr(df.guide_attention)
n_up = int((sal[("guide_attention", "high")] > sal[("guide_attention", "low")]).sum())


# ---------- Study 1（Teammate AI）との比較 ----------
S1_PILOT = HERE / "study1_ref" / "pilot_data"          # Study 1 予備実験（git 3d9e0d4 から取り出し）
S1_MAIN = HERE.parent.parent / "study1" / "analysis" / "data"  # Study 1 本実験


def trust12(d, prefix="cpu_q"):
    """Study 1 と同じ信頼尺度：12 項目、項目 1–5 を 8 − x で反転して平均"""
    v = d[[f"{prefix}{i}" for i in range(1, 13)]].astype(float).replace(-1, np.nan)
    for i in range(5):
        v.iloc[:, i] = 8 - v.iloc[:, i]
    return v.mean(axis=1)


def dz_ci(hi, lo):
    """参加者内の High − Low：n・平均・d_z と 95% CI（近似 SE = √(1/n + d²/2n)、Study 1 予備と同じ式）"""
    both = pd.concat([hi, lo], axis=1, keys=["h", "l"]).dropna()
    d = both.h - both.l
    n, dz = len(d), d.mean() / d.std(ddof=1)
    se = np.sqrt(1 / n + dz ** 2 / (2 * n))
    return dict(n=n, high=both.h.mean(), low=both.l.mean(), diff=d.mean(), dz=dz, lo=dz - 1.96 * se, hi=dz + 1.96 * se)


ref = []
# Study 1 予備：条件 1 = 判断力 H × 実行力 H、条件 9 = 判断力 L × 実行力 L
p1 = pd.concat([pd.read_csv(f) for f in sorted(S1_PILOT.glob("*.csv"))], ignore_index=True)
p1 = p1.sort_values("timestamp").drop_duplicates(subset=["id", "condition"], keep="last")
p1["trust"] = trust12(p1)
pv = p1.pivot_table(index="id", columns="condition", values="trust")
ref.append(dict(key="s1_pilot", study="Study 1 予備", label="Teammate AI：C1(HH) vs C9(LL)", measure="信頼尺度 12 項目",
                **dz_ci(pv[1], pv[9])))
# Study 1 本実験：condition 1/2 = ベースライン（Guide なし、Teammate 高/低）、3–6 = 2×2
m1 = pd.concat([pd.read_csv(f) for f in sorted(S1_MAIN.glob("*.csv"))], ignore_index=True)
m1 = m1[~((m1.participant_id == 2) & m1.created_at.str.contains("2026-02-12"))]
m1 = m1.drop_duplicates(subset=["participant_id", "trial", "condition"], keep="first")
m1["trust"] = trust12(m1)
mv = m1.pivot_table(index="participant_id", columns="condition", values="trust")
ref.append(dict(key="s1_base", study="Study 1 本実験", label="Teammate AI 高 vs 低（ベースライン、Guide なし）",
                measure="信頼尺度 12 項目", **dz_ci(mv[1], mv[2])))
full = mv[[3, 4, 5, 6]].dropna()
ref.append(dict(key="s1_main", study="Study 1 本実験", label="Teammate AI 高 vs 低（Guide あり 4 条件の平均）",
                measure="信頼尺度 12 項目", **dz_ci(full[[3, 4]].mean(axis=1), full[[5, 6]].mean(axis=1))))
# Study 2 予備：Guide AI の条件ペア（能力評価）
gv = df.pivot_table(index="participant_id", columns="condition", values="guide_ability")
gat = df.pivot_table(index="participant_id", columns="condition", values="guide_attention")
GPAIRS = [(c, 9, "推奨" if c == 1 else "") for c in range(1, 9)]  # 各条件を C9（LL）と比べる
CLAB = {r.condition: f"C{r.condition}({r.accuracy}{r.behavior})" for r in df.drop_duplicates("condition").itertuples()}
for a, b, note in GPAIRS:
    ref.append(dict(key=f"s2_{a}_{b}", study="Study 2 予備", label=f"Guide AI：{CLAB[a]} vs {CLAB[b]}",
                    measure="能力評価 1 項目", note=note, att_diff=(gat[a] - gat[b]).mean(), **dz_ci(gv[a], gv[b])))
ref = pd.DataFrame(ref)
R = ref.set_index("key")
plot_ref = ref[~ref.key.isin(["s1_pilot", "s1_base"])].reset_index(drop=True)  # 図 4・表：Study 1 本実験（Guide あり）+ Guide AI 8 ペア
S1_DZ, S1_DIFF = R.loc["s1_main", "dz"], R.loc["s1_main", "diff"]  # 比較の基準：Study 1 本実験の Teammate AI 高・低

# ================= 図 =================
# 図1：High − Low の対比（平均差と 95% CI）
order = [("guide_ability", "accuracy"), ("guide_ability", "behavior"), ("guide_ability", "salience"),
         ("guide_attention", "accuracy"), ("guide_attention", "behavior"), ("guide_attention", "salience")]
fig, ax = plt.subplots(figsize=(7.2, 3.6))
for i, k in enumerate(order):
    r = C[k]
    y = len(order) - 1 - i
    col = C_AB if k[0] == "guide_ability" else C_AT
    ax.plot([r.lo, r.hi], [y, y], color=col, lw=2, solid_capstyle="round")
    ax.plot(r.diff, y, "o", color=col, ms=7, mec="white", mew=1.5, zorder=3)
    ax.annotate(f"{sgn(r.diff)}（d$_z$ {fmt(r.dz).replace('-', '−')}）", (r.diff, y), textcoords="offset points",
                xytext=(0, 7), ha="center", fontsize=8.5, color="#333",
                bbox=dict(boxstyle="square,pad=0.1", fc="white", ec="none"))
ax.axvline(0, color="#555", lw=1)
ax.axvline(S1_DIFF, color="#888", lw=1.2, ls="--")
ax.text(S1_DIFF, len(order) - 0.05, f"Study 1 本実験 {S1_DIFF:.2f}", ha="center", va="bottom", fontsize=8.5, color="#555",
        bbox=dict(boxstyle="square,pad=0.15", fc="white", ec="none"))
ax.set_yticks(range(len(order)))
ax.set_yticklabels([C[k].label for k in reversed(order)])
ax.set_ylim(-0.6, len(order) + 0.25)
ax.set_xlabel("平均差 High − Low（点、7 件法）")
ax.grid(axis="y", visible=False)
fig.savefig(FIG / "fig1_contrasts.png")
plt.close(fig)

# 図2：条件別平均（横軸＝挙動、線＝正確性、±1 SE）
fig, axes = plt.subplots(1, 2, figsize=(8.4, 3.4), sharey=True)
xpos = {"H": 0, "M": 1, "L": 2}
dodge = {"H": -0.1, "M": 0, "L": 0.1}
lab_off = {"H": ((-8, 0), "right"), "M": ((0, 9), "center"), "L": ((8, 0), "left")}
for ax, (v, vj) in zip(axes, VARS.items()):
    for a in LV:
        s = cond[cond.acc == a].set_index("beh").loc[LV]
        x = [xpos[b] + dodge[a] for b in LV]
        ax.errorbar(x, s[v + "_m"], yerr=s[v + "_se"], color=COL[a], lw=2, marker="o", ms=6,
                    mec="white", mew=1.2, capsize=0, elinewidth=1.2, label=f"正確性 {LVJ[a]}（{ACC_PCT[a]}）")
        for xi, (ci, m) in zip(x, zip(s.cond, s[v + "_m"])):
            ax.annotate(ci, (xi, m), textcoords="offset points", xytext=lab_off[a][0], ha=lab_off[a][1],
                        va="center", fontsize=7.5, color=COL[a],
                        bbox=dict(boxstyle="square,pad=0.05", fc="white", ec="none", alpha=0.8))
    ax.set_xticks([0, 1, 2])
    ax.set_xticklabels([f"{LVJ[b]}\n({BEH_PCT[b]})" for b in LV])
    ax.set_xlabel("挙動（欠落・過剰更新の時間割合）")
    ax.set_title(vj, fontsize=11, loc="left")
    ax.set_ylim(1, 7)
    ax.set_xlim(-0.45, 2.45)
axes[0].set_ylabel("平均（1–7）")
h, l = axes[0].get_legend_handles_labels()
fig.legend([x[0] for x in h], l, loc="lower center", ncol=3, fontsize=8.5, frameon=False, bbox_to_anchor=(0.5, 0.98))
fig.savefig(FIG / "fig2_condition_means.png")
plt.close(fig)

# 図3：Salience 参加者別（Low → High）
fig, axes = plt.subplots(1, 2, figsize=(7.2, 3.4), sharey=True)
for ax, (v, vj), col in zip(axes, VARS.items(), [C_AB, C_AT]):
    lo, hi = sal[(v, "low")], sal[(v, "high")]
    for pid in sal.index:
        ax.plot([0, 1], [lo[pid], hi[pid]], color=C_MUTED, lw=1.2, marker="o", ms=4)
    ax.plot([0, 1], [lo.mean(), hi.mean()], color=col, lw=3, marker="o", ms=8, mec="white", mew=1.5, zorder=3)
    ax.annotate(f"平均 {fmt(lo.mean())}", (0, lo.mean()), textcoords="offset points", xytext=(-8, 0), ha="right",
                va="center", fontsize=8.5, color=col)
    ax.annotate(f"{fmt(hi.mean())}", (1, hi.mean()), textcoords="offset points", xytext=(10, 0), ha="left",
                va="center", fontsize=8.5, color=col)
    ax.set_xticks([0, 1])
    ax.set_xticklabels(["Salience Low", "Salience High"])
    ax.set_xlim(-0.45, 1.3)
    ax.set_ylim(1, 7)
    ax.set_title(vj, fontsize=11, loc="left")
    ax.grid(axis="x", visible=False)
axes[0].set_ylabel("参加者内平均（1–7）")
fig.savefig(FIG / "fig3_salience_by_participant.png")
plt.close(fig)

# 図4：Study 1 Teammate AI と Study 2 Guide AI の操作の強さ
C_S1, C_S2 = "#0072B2", "#E69F00"
rows4 = plot_ref.iloc[::-1].reset_index(drop=True)  # 上から Study 1 本実験 → Study 2
fig, (axm, axd) = plt.subplots(1, 2, figsize=(10, 5.3), sharey=True, gridspec_kw=dict(width_ratios=[1, 1.15], wspace=0.08))
axd.axvline(S1_DZ, color=C_S1, lw=1.2, ls="--", alpha=0.7)
axd.text(S1_DZ, len(rows4) - 0.35, f"Study 1 本実験 {S1_DZ:.2f}", ha="center", va="bottom", fontsize=8.5, color=C_S1,
         bbox=dict(boxstyle="square,pad=0.1", fc="white", ec="none"))
axd.axvline(0, color="#555", lw=1)
for y, r in rows4.iterrows():
    col = C_S1 if r.study.startswith("Study 1") else C_S2
    strong = r.key in ("s1_main", "s2_1_9")
    # 左：Low → High の平均
    axm.plot([r.low, r.high], [y, y], color=col, lw=2, alpha=0.9 if strong else 0.45)
    axm.plot(r.low, y, "o", color="white", mec=col, mew=1.8, ms=7)
    axm.plot(r.high, y, "o", color=col, mec="white", mew=1.2, ms=7)
    axm.annotate(f"差 {sgn(r['diff'])}", (r.high, y), textcoords="offset points", xytext=(8, 0), va="center", fontsize=8, color="#444")
    # 右：d_z と 95% CI
    axd.plot([r.lo, r.hi], [y, y], color=col, lw=2, alpha=0.9 if strong else 0.45, solid_capstyle="round")
    axd.plot(r.dz, y, "D" if r.study.startswith("Study 2") else "o", color=col, mec="white", mew=1.2, ms=7, zorder=3)
    axd.annotate(f"{fmt(r.dz)}", (r.dz, y), textcoords="offset points", xytext=(0, 7), ha="center", fontsize=8.5, color="#333",
                 bbox=dict(boxstyle="square,pad=0.1", fc="white", ec="none"))
labels = [f"{r.study}｜{r.label}\n（{r.measure}、n = {r.n}）" for r in rows4.itertuples()]
axm.set_yticks(range(len(rows4)))
axm.set_yticklabels(labels, fontsize=8.5)
for t, r in zip(axm.get_yticklabels(), rows4.itertuples()):
    if r.key in ("s1_main", "s2_1_9"):
        t.set_fontweight("bold")
axm.set_xlim(1, 7)
axm.set_xlabel("平均（○ Low 側 → ● High 側、1–7）")
axm.set_title("評価の平均", fontsize=10.5, loc="left")
axd.set_xlabel("効果量 d$_z$（95% CI）")
axd.set_title("効果量", fontsize=10.5, loc="left")
axd.set_ylim(-0.6, len(rows4) - 0.1)
for ax in (axm, axd):
    ax.grid(axis="y", visible=False)
    ax.axhline(len(rows4) - 1.5, color="#ccc", lw=0.8)  # Study 1 と Study 2 の境
fig.savefig(FIG / "fig4_study1_comparison.png")
plt.close(fig)

# ================= レポート =================
ab_acc, ab_beh, ab_sal = C[("guide_ability", "accuracy")], C[("guide_ability", "behavior")], C[("guide_ability", "salience")]
at_acc, at_beh, at_sal = C[("guide_attention", "accuracy")], C[("guide_attention", "behavior")], C[("guide_attention", "salience")]
c5 = cond.set_index("cond").loc["C5"]
ab_inter = anova["guide_ability"][2]

out("# 予備実験 評価集計レポート：能力評価・注意評価")
out()
out(f"Study 2 予備実験（SalienceCheck）本番データ ／ N = {N}、{len(df)} 試行 ／ データ：`result.csv`")
out()
out("## 要点")
out()
out(f"- **Salience の操作は注意評価に効いている。** High は Low より {sgn(at_sal.diff)} 点（d<sub>z</sub> = {fmt(at_sal.dz)}、"
    f"95% CI [{fmt(at_sal.lo)}, {fmt(at_sal.hi)}]）。{N} 人中 {n_up} 人で High のほうが高い。能力評価への影響は {sgn(ab_sal.diff)} 点と小さい。")
out(f"- **正確性の操作は能力評価に効いている。** High（100%）と Low（60%）の差は {sgn(ab_acc.diff)} 点（d<sub>z</sub> = {fmt(ab_acc.dz)}、"
    f"95% CI [{fmt(ab_acc.lo)}, {fmt(ab_acc.hi)}]）で、Study 1 本実験の Teammate AI の高・低（d<sub>z</sub> = {fmt(S1_DZ)}、平均差 {fmt(S1_DIFF)}）に近い。")
out(f"- **Study 1 の Teammate AI 高・低に当たる Guide AI の区別は C1（HH）と C9（LL）。** 能力評価 {fmt(R.loc['s2_1_9', 'high'])} vs {fmt(R.loc['s2_1_9', 'low'])}、"
    f"d<sub>z</sub> = {fmt(R.loc['s2_1_9', 'dz'])} で、Study 1 本実験の Teammate AI（d<sub>z</sub> = {fmt(S1_DZ)}）と同程度。"
    f"Study 1 予備実験（d<sub>z</sub> = {fmt(R.loc['s1_pilot', 'dz'])}）よりはるかに大きい（§3）。")
out(f"- **挙動の操作は順序どおりに効いていない。** 能力評価の水準平均は High {fmt(ab_beh.high)} → Medium {fmt(ab_beh.mid)} → Low {fmt(ab_beh.low)} で、"
    f"Medium が最も低い。主因は C5（正確性 Medium × 挙動 Medium）の {fmt(c5.guide_ability_m)} で、交互作用 F({ab_inter['df1']}, {ab_inter['df2']}) = {fmt(ab_inter['F'])}、"
    f"p = {p_fmt(ab_inter['p'])} もこのセルによる。")
out(f"- 能力評価と注意評価の相関は r = {fmt(r_all)} で、参加者は 2 つの質問を別のものとして答えている。")
out(f"- N = {N} のため 95% CI はすべて 0 をまたぐ。p 値は参考値とし、効果の向きと大きさを見る（実験計画 §4.3）。")
out()

out("## 1. データと方法")
out()
out(f"- **参加者・試行**：{N} 人 × 9 条件 ＝ {len(df)} 試行（Supabase `s2_salience_check` から、動作確認のテスト行 id 1–9 を除外）。各参加者は系列 R1–R5 のいずれか 1 つ。")
out("- **能力条件**：正確性 3 水準（High 100% / Medium 80% / Low 60%）× 挙動 3 水準（High 欠落・過剰更新 0% / Medium 各 5% / Low 各 10%）の 9 条件（C1–C9）、被験者内。")
out("- **Salience**：各参加者に High 5 試行・Low 4 試行を割り付けた不完全交差。")
out("- **評価**：Guide AI の能力評価（`guide_ability`）と注意評価（`guide_attention`）、いずれも 7 件法（1–7）。")
out("- **対比**：参加者ごとに各水準の平均をとり、High − Low の差 d について 平均差・差分 SD・d<sub>z</sub> = mean(d)/SD(d)・95% CI（t 分布、df = N − 1）・対応のある t 検定の p を算出。")
out("- **分散分析**：正確性 × 挙動の 2 要因被験者内分散分析（各セル 1 観測、球面性補正なし）。Salience は条件と不完全交差のため含めない。")
out()

out("## 2. 結果")
out()
out("### 2.1 High と Low の差")
out()
out("![High − Low の平均差と 95% CI](figures/fig1_contrasts.png)")
out()
out("*図 1. 参加者内の High − Low の平均差（点）と 95% CI（線）。青＝能力評価、橙＝注意評価。破線は Study 1 本実験の Teammate AI 高・低の平均差（信頼尺度）。*")
out()
out("| 評価 × 要因 | High | Medium | Low | 差 H−L | 差分 SD | d<sub>z</sub> | 95% CI | p |")
out("| --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | ---: |")
for k in order:
    r = C[k]
    out(f"| {r.label} | {fmt(r.high)} | {fmt(r.mid)} | {fmt(r.low)} | {sgn(r.diff)} | {fmt(r.sdd)} | {fmt(r.dz)} "
        f"| [{fmt(r.lo)}, {fmt(r.hi)}] | {p_fmt(r.p)} |")
out()

out("### 2.2 条件別の平均")
out()
out("![条件別平均](figures/fig2_condition_means.png)")
out()
out("*図 2. 9 条件の平均（±1 SE、各条件 n = 5）。横軸は挙動、線の色は正確性の水準。*")
out()
for v, vj in VARS.items():
    tab = df.pivot_table(index="accuracy", columns="behavior", values=v, aggfunc="mean").loc[LV, LV]
    out(f"**{vj}の平均（正確性 × 挙動）**")
    out()
    out("| 正確性 ＼ 挙動 | High | Medium | Low | 行平均 |")
    out("| --- | ---: | ---: | ---: | ---: |")
    for a in LV:
        out(f"| {LVJ[a]}（{ACC_PCT[a]}） | " + " | ".join(fmt(tab.loc[a, b]) for b in LV) + f" | **{fmt(tab.loc[a].mean())}** |")
    out("| 列平均 | " + " | ".join(f"**{fmt(tab[b].mean())}**" for b in LV) + f" | {fmt(tab.values.mean())} |")
    out()
out(f"能力評価は正確性 Low の行（C7–C9）が全体に低く、正確性の効果はおおむね順序どおり。"
    f"ただし C5（Medium × Medium）が {fmt(c5.guide_ability_m)} と、同じ正確性 Medium の C4・C6 より大きく落ち込んでいる。"
    f"注意評価には能力条件による一貫したパターンは見られない。")
out()

out("### 2.3 Salience：参加者ごとの変化")
out()
out("![Salience 参加者別](figures/fig3_salience_by_participant.png)")
out()
out("*図 3. 参加者ごとの Salience Low / High の平均（灰色の線）と 5 人の平均（太線）。参加者別の値は下の表。*")
out()
out("| 参加者 | 系列 | 能力 Low | 能力 High | 能力 差 | 注意 Low | 注意 High | 注意 差 |")
out("| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |")
for pid in sal.index:
    s = sal.loc[pid]
    ser = df[df.participant_id == pid].series.iloc[0]
    out(f"| P{pid} | {ser} | {fmt(s[('guide_ability', 'low')])} | {fmt(s[('guide_ability', 'high')])} "
        f"| {sgn(s[('guide_ability', 'high')] - s[('guide_ability', 'low')])} "
        f"| {fmt(s[('guide_attention', 'low')])} | {fmt(s[('guide_attention', 'high')])} "
        f"| {sgn(s[('guide_attention', 'high')] - s[('guide_attention', 'low')])} |")
out()
out("Salience の High / Low は能力条件と完全には交差していないため、この差には条件の偏りがわずかに混ざりうる（各条件の H/L 割付は 3/2 または 2/3）。")
out()

out("### 2.4 2 要因被験者内分散分析（正確性 × 挙動）")
out()
out("| 評価 | 効果 | F | df | p | 偏 η² |")
out("| --- | --- | ---: | --- | ---: | ---: |")
for v, vj in VARS.items():
    for r in anova[v]:
        out(f"| {vj} | {r['effect']} | {fmt(r['F'])} | ({r['df1']}, {r['df2']}) | {p_fmt(r['p'])} | {fmt(r['eta'])} |")
out()

out("### 2.5 9 条件の記述統計")
out()
out("| 条件 | 正確性 | 挙動 | 能力 M (SD) | 注意 M (SD) | Salience H/L | スコア M | 助言数 M |")
out("| --- | --- | --- | ---: | ---: | :---: | ---: | ---: |")
for r in cond.itertuples():
    out(f"| {r.cond} | {LVJ[r.acc]} | {LVJ[r.beh]} | {fmt(r.guide_ability_m)} ({fmt(r.guide_ability_sd)}) "
        f"| {fmt(r.guide_attention_m)} ({fmt(r.guide_attention_sd)}) | {r.nh}/{r.n - r.nh} | {fmt(r.score, 1)} | {fmt(r.adv, 1)} |")
out()
out("ゲームスコアは条件によらず 40–52 点程度で、どの条件でもゲームは成立している。助言数は挙動 Low（過剰更新が多い）で多い。")
out()

out("### 2.6 参加者別の回答傾向")
out()
out("| 参加者 | 系列 | 能力 M (範囲) | 注意 M (範囲) | 能力 × 注意 r |")
out("| --- | --- | ---: | ---: | ---: |")
for pid, g in df.groupby("participant_id"):
    out(f"| P{pid} | {g.series.iloc[0]} | {fmt(g.guide_ability.mean())} ({g.guide_ability.min()}–{g.guide_ability.max()}) "
        f"| {fmt(g.guide_attention.mean())} ({g.guide_attention.min()}–{g.guide_attention.max()}) "
        f"| {fmt(g.guide_ability.corr(g.guide_attention))} |")
out()
out(f"全 {len(df)} 試行での能力評価と注意評価の相関：r = {fmt(r_all)}（参加者の入れ子は無視）。")
out()

out("## 3. Study 1 の Teammate AI との比較")
out()
out("Study 1 では、予備実験（N = 5、3×3 条件）の結果から Teammate AI の高・低として C1（判断力 H × 実行力 H）と C9（判断力 L × 実行力 L）を選んだ。"
    "Study 2 の Guide AI について、9 条件のそれぞれを最も低い C9（LL）と比べた 8 つの効果量 d<sub>z</sub>（参加者内の差の平均 ÷ 差の SD）を、"
    "Study 1 本実験の Teammate AI 高・低の効果量と並べる。"
    "Study 1 本実験の値は、Guide AI の 2 条件（High・Low）を平均した Teammate AI 高 vs 低の差。")
out()
out("![Study 1 との比較](figures/fig4_study1_comparison.png)")
out()
out("*図 4. 左：Low 側（○）と High 側（●）の評価平均。右：d<sub>z</sub> と 95% CI。青＝Study 1 の Teammate AI（信頼尺度）、"
    "橙＝Study 2 の Guide AI（能力評価）。破線は Study 1 本実験の d<sub>z</sub>。*")
out()
out("| 研究 | 比較 | 指標 | n | High 側 M | Low 側 M | 差 | d<sub>z</sub> | 95% CI | 注意評価の差 |")
out("| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | --- | ---: |")
for r in plot_ref.itertuples():
    star = " **（推奨）**" if getattr(r, "note", "") == "推奨" else ""
    att = sgn(r.att_diff) if not pd.isna(getattr(r, "att_diff", np.nan)) else "—"
    out(f"| {r.study} | {r.label}{star} | {r.measure} | {r.n} | {fmt(r.high)} | {fmt(r.low)} | {sgn(r.diff)} | **{fmt(r.dz)}** "
        f"| [{fmt(r.lo)}, {fmt(r.hi)}] | {att} |")
out()
out("d<sub>z</sub> の 95% CI は近似式 d<sub>z</sub> ± 1.96 × √(1/n + d<sub>z</sub>²/2n)（Study 1 予備実験の分析と同じ式）。"
    f"参考：Study 1 予備実験の Teammate AI C1(HH) vs C9(LL) は d<sub>z</sub> = {fmt(R.loc['s1_pilot', 'dz'])}"
    f"（信頼尺度、C9 が 1 人欠測のため n = {R.loc['s1_pilot', 'n']}）。")
out()
out("**読み取り**")
out()
out(f"- Study 1 の Teammate AI は、予備実験では d<sub>z</sub> = {fmt(R.loc['s1_pilot', 'dz'])} と小さかったが、本実験では "
    f"{fmt(S1_DZ)} と大きな差になった。予備実験の値は本実験の値を大きく下回っていた。")
out(f"- Guide AI の C1（HH）と C9（LL）は d<sub>z</sub> = {fmt(R.loc['s2_1_9', 'dz'])} で、Study 1 本実験の Teammate AI と同程度。"
    f"Study 1 と同じく両軸を同じ向きにそろえた組み合わせで、注意評価の差も {sgn(R.loc['s2_1_9', 'att_diff'])} と小さく、Salience 操作と分けて扱える。")
g8 = plot_ref[plot_ref.study == "Study 2 予備"]
out(f"- 数値だけなら Study 1 本実験の {fmt(S1_DZ)} に最も近いのは C3(HL)（{fmt(R.loc['s2_3_9', 'dz'])}）と C2(HM)（{fmt(R.loc['s2_2_9', 'dz'])}）で、"
    f"C1(HH)（{fmt(R.loc['s2_1_9', 'dz'])}）と C4(MH)（{fmt(R.loc['s2_4_9', 'dz'])}）がやや下。N = 5 のため 95% CI はどれも大きく重なり、この差で順位は決められない。"
    f"C2(HM)・C3(HL)・C6(ML) は d<sub>z</sub> が {fmt(R.loc['s2_3_9', 'dz'])}–{fmt(R.loc['s2_6_9', 'dz'])} と大きいが、High 側にも欠落・過剰更新があり「有能な Guide AI」として見せるのに向かず、"
    f"C2・C6 は注意評価の差（{sgn(R.loc['s2_2_9', 'att_diff'])}、{sgn(R.loc['s2_6_9', 'att_diff'])}）も大きい。"
    f"C5(MM)・C8(LM) は C9 との差が小さい（{fmt(R.loc['s2_5_9', 'dz'])}、{fmt(R.loc['s2_8_9', 'dz'])}）。")
out("- ただし指標が異なる（Study 1 は信頼尺度 12 項目、Study 2 は能力評価 1 項目）。また N = 5 で CI が広く、P4 が C1 を 2 点と逆向きに評価している影響が大きい。"
    "同じ物差しで比べるには、残りの予備実験で Guide AI についても Study 1 と同じ信頼尺度を取る。")
out()

out("## 4. 考察と本実験への示唆")
out()
out("- **Salience 操作**：主観的な注意評価では操作が意図どおりの方向に効いている。視線データ（Guide AOI 滞在割合）で同じ方向の差が出るかを次に確認する。")
out("- **能力条件の選定**：Study 1 の Teammate AI 高・低に当たる区別として C1（HH）と C9（LL）を第一候補とする（§3）。")
out("- **正確性**：100% / 60% の対比は Study 1 本実験の Teammate AI と同程度の効果。80% は能力評価で中間に位置しており、3 水準として使える見込み。")
out("- **挙動**：現在の欠落・過剰更新の割合では、能力評価が水準の順に下がっていない。C5 の落ち込みが偶然か（N = 5）、Medium 設定の実装の問題かを、助言ログ（実際の欠落時間・切り替え回数）で確かめる必要がある。挙動 Low の割合を強める、または水準を 2 つに絞ることも検討対象。")
out("- **限界**：N = 5 で各条件 1 試行のため推定は不安定。試行順・系列の効果は統制していない。")
out()
out("---")
out()
out("このレポートは `analyze_ratings.py` で `result.csv` から生成（`python analyze_ratings.py`）。図は `figures/`。")

OUT.write_text("\n".join(lines) + "\n", encoding="utf-8")
sys.stdout.reconfigure(encoding="utf-8")
print(f"wrote {OUT.name} and {len(list(FIG.glob('*.png')))} figures")
