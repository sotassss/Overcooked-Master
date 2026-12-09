"""Salience High の試行で、ガイド（シェフ＋吹き出し）を見る割合が高いかを調べる（予備実験 12/9、P1〜P5）

使い方: python analyze_gaze.py <pilot_rows.json のあるフォルダー> <視線計測結果フォルダー>
  入力: pilot_rows.json（fetch_pilot_rows.py）、各録画の PI world v1 ps1.time と <録画>_gaze_overlay_aoi.csv（gaze_map.py）
  出力: <視線計測結果>/guide_gaze_by_trial.csv（試行ごとの集計）、検定の結果は標準出力
"""
import json, sys, os
import numpy as np, pandas as pd
import statsmodels.formula.api as smf
from scipy import stats

S, R = sys.argv[1], sys.argv[2]
REC = {1: "2026-12-09-15-03-19", 2: "2026-12-09-15-14-18", 3: "2026-12-09-15-28-57",
       4: "2026-12-09-16-24-37", 5: "2026-12-09-16-44-07"}

rows = json.load(open(os.path.join(S, "pilot_rows.json"), encoding="utf-8"))
trials = []
for r in rows:
    raw = r["raw"]
    pid = raw["participant_id"]
    if pid not in REC:
        continue
    trials.append(dict(pid=pid, trial=raw["trial"], condition=raw["condition"], salience=raw["salience"],
                       accuracy=raw["accuracy_level"][0].upper(), behavior=raw["behavior_level"][0].upper(),
                       start_ns=int(raw["started_epoch_ms"] * 1e6), dur=raw["duration_sec"],
                       attention=raw["answers"]["guide_attention"], ability=raw["answers"]["guide_ability"]))

out = []
for t in trials:
    rec = REC[t["pid"]]
    wt = np.fromfile(os.path.join(R, rec, "PI world v1 ps1.time"), dtype="<u8").astype(np.int64)
    a = pd.read_csv(os.path.join(R, rec + "_gaze_overlay_aoi.csv"))
    a["ns"] = wt[a["frame"].values]
    w = a[(a["ns"] >= t["start_ns"]) & (a["ns"] < t["start_ns"] + int(t["dur"] * 1e9))]
    tr = w[w["tracked"] == 1]
    n = len(tr)
    lay = tr["salience_layout"].value_counts()
    chef = (tr["aoi"] == "Guide_chef").sum()
    bub = (tr["aoi"] == "Guide_bubble").sum()
    board = (tr["aoi"] == "Board").sum()
    out.append(dict(t, frames=len(w), tracked=n / max(len(w), 1),
                    layout_H=lay.get("H", 0) / max(n, 1),
                    guide=(chef + bub) / max(n, 1), chef=chef / max(n, 1), bubble=bub / max(n, 1),
                    board=board / max(n, 1)))
d = pd.DataFrame(out).drop(columns=["start_ns"])
d["sal"] = d["salience"].map({"high": "H", "low": "L"})
pd.set_option("display.width", 200)
print(d[["pid", "trial", "condition", "sal", "accuracy", "behavior", "frames", "tracked", "layout_H",
         "guide", "chef", "bubble", "board", "attention"]].round(3).to_string(index=False))

# 配置の判定（シェフの位置）と、記録の Salience が合っているか（時計のずれの確認）
ok = ((d["sal"] == "H") == (d["layout_H"] > 0.5)).mean()
print(f"\n配置の判定と記録の Salience の一致: {ok:.0%}")

print("\n参加者ごとの平均（ガイドを見ていた割合）")
pm = d.pivot_table(index="pid", columns="sal", values=["guide", "chef", "bubble"], aggfunc="mean")
print(pm.round(3))
print("\n全体の平均")
print(d.groupby("sal")[["guide", "chef", "bubble", "board", "attention"]].agg(["mean", "std"]).round(3))

# 試行の配置の判定の一致（試行内で配置 H のフレームの割合）
d["layout_match"] = np.where(d["sal"] == "H", d["layout_H"], 1 - d["layout_H"])
print(f"試行内の配置の一致: 最小 {d['layout_match'].min():.1%}、ゲームが映っていたフレーム: {d['tracked'].mean():.1%}")

# 面積あたり（10 万 px あたり）。注視領域の大きさ（gaze_map.py の LAYOUT）
AREA = {"H": {"chef": 166 * 166, "bubble": 599 * 132}, "L": {"chef": 98 * 98, "bubble": 674 * 78}}
d["guide_pa"] = [r.guide / ((AREA[r.sal]["chef"] + AREA[r.sal]["bubble"]) / 1e5) for r in d.itertuples()]
d["bubble_pa"] = [r.bubble / (AREA[r.sal]["bubble"] / 1e5) for r in d.itertuples()]

print("\n全体の平均（試行単位）")
print(d.groupby("sal")[["guide", "chef", "bubble", "board", "attention", "guide_pa", "bubble_pa"]]
      .agg(["mean", "std", "count"]).round(3).T)

# [1] 参加者内の対比：参加者ごとの H と L の平均の差 d
print("\n[1] 参加者内の対比（参加者平均の差。割合はポイント）")
for v in ["guide", "chef", "bubble", "board"]:
    g = d.pivot_table(index="pid", columns="sal", values=v) * 100
    dd = g["H"] - g["L"]
    n = len(dd); m, sd = dd.mean(), dd.std(ddof=1)
    half = stats.t.ppf(0.975, n - 1) * sd / np.sqrt(n)
    p = stats.ttest_rel(g["H"], g["L"]).pvalue
    print(f"  {v:7s} H={g['H'].mean():5.1f} L={g['L'].mean():5.1f} diff={m:+5.1f} SD={sd:4.1f} "
          f"dz={m / sd:5.2f} CI=[{m - half:.1f}, {m + half:.1f}] p={p:.3f} (n={n})")
    if v == "guide":
        print(pd.DataFrame({"H": g["H"], "L": g["L"], "diff": dd}).round(1).to_string())

# [2] 混合モデル（参加者を変量効果）
def mixed(formula, label):
    m = smf.mixedlm(formula, d, groups=d["pid"]).fit(reml=True)
    print(f"\n[2] {label}")
    print(m.summary().tables[1])
mixed("guide ~ C(sal, Treatment('L'))", "guide ~ Salience + (1|参加者)")
mixed("guide ~ C(sal, Treatment('L')) + C(accuracy, Treatment('H')) + C(behavior, Treatment('H'))",
      "guide ~ Salience + 正確性 + 挙動 + (1|参加者)")
mixed("bubble ~ C(sal, Treatment('L'))", "bubble ~ Salience + (1|参加者)")
mixed("attention ~ C(sal, Treatment('L'))", "attention ~ Salience + (1|参加者)")
mixed("guide_pa ~ C(sal, Treatment('L'))", "面積あたり guide ~ Salience + (1|参加者)")
mixed("bubble_pa ~ C(sal, Treatment('L'))", "面積あたり bubble ~ Salience + (1|参加者)")

# [3] 参加者の中で Salience のラベルを入れ替える並べ替え検定（H と L の平均の差）
def perm(v, N=20000):
    rng = np.random.default_rng(0)
    diff = lambda lab: d.loc[lab == "H", v].mean() - d.loc[lab == "L", v].mean()
    obs, cnt = diff(d["sal"].values), 0
    for _ in range(N):
        lab = d["sal"].values.copy()
        for p in d["pid"].unique():
            idx = np.where(d["pid"].values == p)[0]
            lab[idx] = rng.permutation(lab[idx])
        cnt += abs(diff(lab)) >= abs(obs) - 1e-12
    print(f"\n[3] 並べ替え検定 {v}: 差={obs * 100:+.1f} ポイント, {cnt}/{N} 回, p={cnt / N:.4f}（両側）")
perm("guide"); perm("bubble")

# [4] 主観評価との相関
r, p = stats.pearsonr(d["guide"], d["attention"])
print(f"\n[4] ガイドを見た割合と注意評価の相関: r={r:.2f}, p={p:.4f}（{len(d)} 試行）")

d.drop(columns=["layout_match", "guide_pa", "bubble_pa"]).to_csv(os.path.join(R, "guide_gaze_by_trial.csv"), index=False, encoding="utf-8-sig")
