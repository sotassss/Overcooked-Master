"""視線分析レポートの図（fig4〜fig6）を作る

使い方: python gaze_figures.py <pilot_rows.json のあるフォルダー> <視線計測結果フォルダー> <figures フォルダー>
"""
import sys, json, numpy as np, pandas as pd, cv2
import matplotlib; matplotlib.use("Agg"); import matplotlib.pyplot as plt
S, R, F = sys.argv[1:4]
plt.rcParams.update({"font.family": ["Yu Gothic", "Meiryo", "MS Gothic", "sans-serif"], "font.size": 10,
    "axes.spines.top": False, "axes.spines.right": False, "axes.grid": True, "grid.color": "#e5e5e5",
    "axes.axisbelow": True, "figure.dpi": 150})
C_MUTED = "#9a9a9a"; C = {"guide": "#0072B2", "chef": "#D55E00", "bubble": "#009E73"}
d = pd.read_csv(R + "/guide_gaze_by_trial.csv")

# 図 1: 参加者ごとの平均（Low → High）
fig, axes = plt.subplots(1, 3, figsize=(9.0, 3.4), sharey=True)
for ax, (v, name) in zip(axes, [("guide", "ガイド全体（シェフ＋吹き出し）"), ("chef", "シェフ"), ("bubble", "吹き出し")]):
    g = d.pivot_table(index="pid", columns="sal", values=v) * 100
    ly = {}   # ラベルが重ならないよう、High 側の値の順に最低 1.6 ポイント離す
    for pid in g["H"].sort_values().index:
        ly[pid] = max(g.loc[pid, "H"], max(ly.values(), default=-9) + 1.6)
    for pid in g.index:
        ax.plot([0, 1], [g.loc[pid, "L"], g.loc[pid, "H"]], color=C_MUTED, lw=1.2, marker="o", ms=4)
        ax.annotate(f"P{pid}", (1, ly[pid]), xytext=(6, 0), textcoords="offset points", va="center", fontsize=7.5, color="#777")
    lo, hi = g["L"].mean(), g["H"].mean()
    ax.plot([0, 1], [lo, hi], color=C[v], lw=3, marker="o", ms=8, mec="white", mew=1.5, zorder=3)
    ax.annotate(f"平均 {lo:.1f}%", (0, lo), xytext=(-8, 0), textcoords="offset points", ha="right", va="center", fontsize=8.5, color=C[v])
    ax.annotate(f"{hi:.1f}%", (1, hi), xytext=(26, 0), textcoords="offset points", va="center", fontsize=8.5, color=C[v])
    ax.set_xticks([0, 1], ["Salience Low", "Salience High"]); ax.set_xlim(-0.45, 1.45)
    ax.set_title(name, fontsize=10.5, loc="left")
axes[0].set_ylabel("ガイドを見ていた割合（%）"); axes[0].set_ylim(0, max(40, 10 * np.ceil(10 * d.pivot_table(index="pid", columns="sal", values="guide").values.max())))
fig.tight_layout(); fig.savefig(F + "/fig4_gaze_guide_by_participant.png", bbox_inches="tight"); plt.close(fig)

# 図 2: 試行ごとの値（参加者 × Salience）
fig, ax = plt.subplots(figsize=(1.5 + 1.9 * d.pid.nunique(), 3.4))
rng = np.random.default_rng(0)
for k, pid in enumerate(sorted(d.pid.unique())):
    for j, (sal, col) in enumerate([("L", "#9a9a9a"), ("H", "#0072B2")]):
        y = d[(d.pid == pid) & (d.sal == sal)]["guide"] * 100
        x = k * 3 + j + rng.uniform(-0.12, 0.12, len(y))
        ax.plot(x, y, "o", color=col, ms=6, mec="white", mew=1, alpha=0.9, label=f"Salience {'High' if sal == 'H' else 'Low'}" if k == 0 else None)
        ax.plot([k * 3 + j - 0.25, k * 3 + j + 0.25], [y.mean()] * 2, color=col, lw=2.5)
pids = sorted(d.pid.unique()); ax.set_xticks([k * 3 + 0.5 for k in range(len(pids))], [f"P{p}" for p in pids]); ax.set_ylabel("ガイドを見ていた割合（%）")
ax.legend(frameon=False, fontsize=8.5, loc="upper left")
fig.tight_layout(); fig.savefig(F + "/fig5_gaze_guide_by_trial.png", bbox_inches="tight"); plt.close(fig)

# 図 3: 注視領域の例（P3 の High と Low の試行から 1 フレームずつ）
rows = json.load(open(S + "/pilot_rows.json", encoding="utf-8"))
rec = "2026-12-09-15-28-57"
wt = np.fromfile(f"{R}/{rec}/PI world v1 ps1.time", dtype="<u8").astype(np.int64)
cap = cv2.VideoCapture(f"{R}/{rec}_gaze_overlay.mp4")
ims = []
for trial in (2, 1):   # P3 の 2 回目 = High、1 回目 = Low
    raw = [r["raw"] for r in rows if r["raw"]["participant_id"] == 3 and r["raw"]["trial"] == trial][0]
    fi = int(np.searchsorted(wt, int((raw["started_epoch_ms"] + 20000) * 1e6)))
    cap.set(cv2.CAP_PROP_POS_FRAMES, fi); ok, f = cap.read()
    ims.append(cv2.cvtColor(f[60:900, 150:1000], cv2.COLOR_BGR2RGB))
fig, axes = plt.subplots(1, 2, figsize=(9.0, 4.6))
for ax, im, t in zip(axes, ims, ["Salience High（シェフが左・大きい）", "Salience Low（シェフが右・小さい）"]):
    ax.imshow(im); ax.set_title(t, fontsize=10, loc="left"); ax.axis("off")
fig.tight_layout(); fig.savefig(F + "/fig6_gaze_aoi_example.png", bbox_inches="tight"); plt.close(fig)
print("ok")
