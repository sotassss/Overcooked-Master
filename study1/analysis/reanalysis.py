#!/usr/bin/env python3
"""Overcooked実験 再解析スクリプト"""

import pandas as pd
import numpy as np
import glob
import os
from scipy import stats
import pingouin as pg
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import matplotlib.font_manager as fm
import seaborn as sns
import warnings
warnings.filterwarnings('ignore')

# 日本語フォント設定
plt.rcParams['font.family'] = 'Hiragino Sans'
plt.rcParams['axes.unicode_minus'] = False

OUTPUT_DIR = 'result'
FIG_DIR = os.path.join(OUTPUT_DIR, 'fig')
os.makedirs(FIG_DIR, exist_ok=True)

# ============================================================
# 1. データ読み込み & 前処理
# ============================================================
files = glob.glob('data/*.csv')
dfs = [pd.read_csv(f) for f in files]
all_data = pd.concat(dfs, ignore_index=True)

# 参加者2: 2セッションある → 後のセッション(2026-02-15)のみ使用
mask_p2_old = (all_data['participant_id'] == 2) & (all_data['created_at'].str.contains('2026-02-12'))
all_data = all_data[~mask_p2_old].copy()

# 参加者101: 完全重複 → 重複削除
all_data = all_data.drop_duplicates(subset=['participant_id', 'trial', 'condition'], keep='first')

print(f"前処理後: {len(all_data)} rows, {all_data['participant_id'].nunique()} participants")
print(f"参加者ID: {sorted(all_data['participant_id'].unique())}")

# ============================================================
# 条件マッピング
# data condition → 実験条件
# 1: BL1 (Task High, No Observer)
# 2: BL2 (Task Low, No Observer)
# 3: C1 = TH-OH (Task High, Observer High)
# 4: C2 = TH-OL (Task High, Observer Low)
# 5: C3 = TL-OH (Task Low, Observer High)
# 6: C4 = TL-OL (Task Low, Observer Low)
# ============================================================

cond_map = {
    1: 'BL1', 2: 'BL2',
    3: 'TH-OH', 4: 'TH-OL',
    5: 'TL-OH', 6: 'TL-OL'
}
all_data['cond_label'] = all_data['condition'].map(cond_map)

# Task AI ability & Guide AI condition (3 levels: High, Low, Absent)
task_level_map = {1: 'High', 2: 'Low', 3: 'High', 4: 'High', 5: 'Low', 6: 'Low'}
guide_level_map = {1: 'Absent', 2: 'Absent', 3: 'High', 4: 'Low', 5: 'High', 6: 'Low'}
# obs_level for backward compatibility (2×2 analysis for trust_observer)
obs_level_map = {3: 'High', 4: 'Low', 5: 'High', 6: 'Low'}

all_data['task_level'] = all_data['condition'].map(task_level_map)
all_data['guide_level'] = all_data['condition'].map(guide_level_map)
all_data['obs_level'] = all_data['condition'].map(obs_level_map)

# ============================================================
# 2. 合成スコア算出
# ============================================================
cpu_cols = [f'cpu_q{i}' for i in range(1, 13)]
obs_cols = [f'obs_q{i}' for i in range(1, 13)]
pens_comp_cols = [f'pens_comp_q{i}' for i in range(1, 6)]
pens_auto_cols = [f'pens_auto_q{i}' for i in range(1, 6)]
pens_pres_cols = [f'pens_pres_q{i}' for i in range(1, 7)]
pens_ctrl_cols = [f'pens_ctrl_q{i}' for i in range(1, 4)]
pens_relat_cols = [f'pens_relat_q{i}' for i in range(1, 4)]

# Trust scores (reverse code items 1-5: 8 - x)
def calc_trust(df, cols):
    vals = df[cols].copy().astype(float)
    # Replace -1 with NaN
    vals = vals.replace(-1, np.nan)
    # Reverse code first 5 items
    for i in range(5):
        vals.iloc[:, i] = 8 - vals.iloc[:, i]
    return vals.mean(axis=1)

all_data['trust_task'] = calc_trust(all_data, cpu_cols)
all_data['trust_observer'] = calc_trust(all_data, obs_cols)

# PENS scores
all_data['pens_competence'] = all_data[pens_comp_cols].mean(axis=1)
# Autonomy: Q5 reverse coded
auto_vals = all_data[pens_auto_cols].copy().astype(float)
auto_vals['pens_auto_q5'] = 8 - auto_vals['pens_auto_q5']
all_data['pens_autonomy'] = auto_vals.mean(axis=1)

all_data['pens_presence'] = all_data[pens_pres_cols].mean(axis=1)
all_data['pens_controls'] = all_data[pens_ctrl_cols].mean(axis=1)
all_data['pens_relatedness'] = all_data[pens_relat_cols].mean(axis=1)

# ============================================================
# 3. データ抽出
# ============================================================
main4 = all_data[all_data['condition'].isin([3, 4, 5, 6])].copy()
baselines = all_data[all_data['condition'].isin([1, 2])].copy()

# 6条件すべて揃っている参加者（2×3 ANOVA用）
pid_counts_all6 = all_data.groupby('participant_id')['condition'].apply(
    lambda x: set(x.unique()) >= {1, 2, 3, 4, 5, 6})
complete_pids_6 = pid_counts_all6[pid_counts_all6].index.tolist()
all6_complete = all_data[all_data['participant_id'].isin(complete_pids_6) &
                         all_data['condition'].isin([1, 2, 3, 4, 5, 6])].copy()
N6 = len(complete_pids_6)
print(f"\n6条件完了参加者: N = {N6}")
print(f"参加者ID: {sorted(complete_pids_6)}")

# 4条件すべて揃っている参加者（2×2 ANOVA: trust_observer用）
pid_counts = main4.groupby('participant_id')['condition'].nunique()
complete_pids = pid_counts[pid_counts == 4].index.tolist()
main4_complete = main4[main4['participant_id'].isin(complete_pids)].copy()
N = len(complete_pids)
print(f"4条件完了参加者: N = {N}")

# ベースライン完了参加者
bl_pids = baselines.groupby('participant_id')['condition'].nunique()
bl_complete_pids = bl_pids[bl_pids == 2].index.tolist()
bl_complete = baselines[baselines['participant_id'].isin(bl_complete_pids)].copy()
N_bl = len(bl_complete_pids)
print(f"ベースライン完了参加者: N = {N_bl}")

# ============================================================
# 4. Cronbach's Alpha
# ============================================================
print("\n" + "="*60)
print("信頼性分析 (Cronbach's α)")
print("="*60)

def cronbach_alpha(df):
    """Calculate Cronbach's alpha"""
    items = df.values
    n_items = items.shape[1]
    item_vars = items.var(axis=0, ddof=1)
    total_var = items.sum(axis=1).var(ddof=1)
    return (n_items / (n_items - 1)) * (1 - item_vars.sum() / total_var)

# Task AI trust (main 4 conditions, reverse coded)
trust_task_items = main4_complete[cpu_cols].copy().astype(float)
for i in range(5):
    trust_task_items.iloc[:, i] = 8 - trust_task_items.iloc[:, i]
alpha_task = cronbach_alpha(trust_task_items)

# Observer AI trust
trust_obs_items = main4_complete[obs_cols].copy().astype(float)
for i in range(5):
    trust_obs_items.iloc[:, i] = 8 - trust_obs_items.iloc[:, i]
alpha_obs = cronbach_alpha(trust_obs_items)

# PENS subscales
alpha_comp = cronbach_alpha(main4_complete[pens_comp_cols].astype(float))

auto_items = main4_complete[pens_auto_cols].copy().astype(float)
auto_items['pens_auto_q5'] = 8 - auto_items['pens_auto_q5']
alpha_auto = cronbach_alpha(auto_items)

alpha_pres = cronbach_alpha(main4_complete[pens_pres_cols].astype(float))
alpha_ctrl = cronbach_alpha(main4_complete[pens_ctrl_cols].astype(float))
alpha_relat = cronbach_alpha(main4_complete[pens_relat_cols].astype(float))

alphas = {
    'Task AI信頼': (12, alpha_task),
    'Observer AI信頼': (12, alpha_obs),
    'PENS Competence': (5, alpha_comp),
    'PENS Autonomy': (5, alpha_auto),
    'PENS Presence': (6, alpha_pres),
    'PENS Controls': (3, alpha_ctrl),
    'PENS Relatedness': (3, alpha_relat),
}

for name, (n_items, a) in alphas.items():
    print(f"  {name}: {n_items}項目, α = {a:.3f}")

# ============================================================
# 5. 記述統計
# ============================================================
print("\n" + "="*60)
print("記述統計 (全6条件)")
print("="*60)

dvs = ['score', 'trust_task', 'trust_observer', 'pens_competence',
       'pens_autonomy', 'pens_presence', 'pens_controls', 'pens_relatedness']
dv_labels = ['スコア', 'Task AI信頼', 'Observer AI信頼', 'PENS有能感',
             'PENS自律感', 'PENS没入感', 'PENS操作性', 'PENS関係性']

# DVs for 2×3 analysis (trust_observer excluded)
dvs_2x3 = ['score', 'trust_task', 'pens_competence',
            'pens_autonomy', 'pens_presence', 'pens_controls', 'pens_relatedness']
dv_labels_2x3 = ['スコア', 'Task AI信頼', 'PENS有能感',
                  'PENS自律感', 'PENS没入感', 'PENS操作性', 'PENS関係性']

desc_stats = {}
for cond in [1, 2, 3, 4, 5, 6]:
    sub = all6_complete[all6_complete['condition'] == cond]
    label = cond_map[cond]
    desc_stats[label] = {}
    for dv in dvs:
        if dv == 'trust_observer' and cond in [1, 2]:
            desc_stats[label][dv] = (np.nan, np.nan)
            continue
        m = sub[dv].mean()
        s = sub[dv].std()
        desc_stats[label][dv] = (m, s)

all_labels = ['BL1', 'BL2', 'TH-OH', 'TH-OL', 'TL-OH', 'TL-OL']
print(f"{'変数':<18}", end='')
for label in all_labels:
    print(f" {label:>16}", end='')
print()

for dv, dv_label in zip(dvs, dv_labels):
    print(f"{dv_label:<18}", end='')
    for label in all_labels:
        m, s = desc_stats[label][dv]
        if np.isnan(m):
            print(f" {'---':>16}", end='')
        else:
            print(f" {m:>6.2f} ({s:>5.2f})", end='')
    print()

# ============================================================
# 6. 反復測定ANOVA
#    - trust_observer: 2×2 (task_level × obs_level, 4条件のみ)
#    - その他: 2×3 (task_level × guide_level, 6条件)
# ============================================================
print("\n" + "="*60)
print("2×3 反復測定ANOVA (task_level × guide_level)")
print("="*60)

from statsmodels.stats.anova import AnovaRM

def rm_anova_2x3(data, dv, subject='participant_id', factor_a='task_level', factor_b='guide_level'):
    """2×3 repeated measures ANOVA using statsmodels, returns DataFrame like pingouin."""
    aov = AnovaRM(data=data, depvar=dv, subject=subject, within=[factor_a, factor_b])
    res = aov.fit()
    tbl = res.anova_table

    rows = []
    for src in tbl.index:
        f_val = tbl.loc[src, 'F Value']
        p_val = tbl.loc[src, 'Pr > F']
        num_df = tbl.loc[src, 'Num DF']
        den_df = tbl.loc[src, 'Den DF']
        # partial eta squared = SS_effect / (SS_effect + SS_error)
        # statsmodels doesn't directly give SS, so compute from F
        np2 = (f_val * num_df) / (f_val * num_df + den_df)
        rows.append({
            'Source': src.replace(':', ' * '),
            'F': f_val,
            'p-unc': p_val,
            'np2': np2,
            'ddof1': num_df,
            'ddof2': den_df,
        })
    return pd.DataFrame(rows)

def rm_anova_2x2(data, dv, subject='participant_id', factor_a='task_level', factor_b='obs_level'):
    """2×2 repeated measures ANOVA using statsmodels."""
    aov = AnovaRM(data=data, depvar=dv, subject=subject, within=[factor_a, factor_b])
    res = aov.fit()
    tbl = res.anova_table

    rows = []
    for src in tbl.index:
        f_val = tbl.loc[src, 'F Value']
        p_val = tbl.loc[src, 'Pr > F']
        num_df = tbl.loc[src, 'Num DF']
        den_df = tbl.loc[src, 'Den DF']
        np2 = (f_val * num_df) / (f_val * num_df + den_df)
        rows.append({
            'Source': src.replace(':', ' * '),
            'F': f_val,
            'p-unc': p_val,
            'np2': np2,
            'ddof1': num_df,
            'ddof2': den_df,
        })
    return pd.DataFrame(rows)

anova_results_2x3 = {}
for dv, dv_label in zip(dvs_2x3, dv_labels_2x3):
    aov = rm_anova_2x3(all6_complete, dv)
    anova_results_2x3[dv] = aov

    print(f"\n--- {dv_label} ---")
    for _, row in aov.iterrows():
        src = row['Source']
        f_val = row['F']
        p_val = row['p-unc']
        np2 = row['np2']
        ddof1 = int(row['ddof1'])
        ddof2 = int(row['ddof2'])

        sig = ''
        if p_val < .001: sig = '***'
        elif p_val < .01: sig = '**'
        elif p_val < .05: sig = '*'
        elif p_val < .10: sig = '†'
        else: sig = 'n.s.'

        print(f"  {src:<30} F({ddof1},{ddof2}) = {f_val:>7.3f}, p = {p_val:.3f}, ηp² = {np2:.3f}  {sig}")

# trust_observer: 2×2 ANOVA (Guide AIがない条件ではデータなし)
print("\n" + "="*60)
print("2×2 反復測定ANOVA (trust_observer)")
print("="*60)

aov_obs = rm_anova_2x2(main4_complete, 'trust_observer')
anova_results_obs = aov_obs

print("\n--- Observer AI信頼 ---")
for _, row in aov_obs.iterrows():
    src = row['Source']
    f_val = row['F']
    p_val = row['p-unc']
    np2 = row['np2']
    ddof1 = int(row['ddof1'])
    ddof2 = int(row['ddof2'])

    sig = ''
    if p_val < .001: sig = '***'
    elif p_val < .01: sig = '**'
    elif p_val < .05: sig = '*'
    elif p_val < .10: sig = '†'
    else: sig = 'n.s.'

    print(f"  {src:<30} F({ddof1},{ddof2}) = {f_val:>7.3f}, p = {p_val:.3f}, ηp² = {np2:.3f}  {sig}")

# Post-hoc: guide_level の対比較 (Bonferroni補正付きt検定)
print("\n" + "="*60)
print("Post-hoc: guide_level 対比較 (Bonferroni)")
print("="*60)

guide_levels = ['High', 'Low', 'Absent']
guide_pairs = [('High', 'Low'), ('High', 'Absent'), ('Low', 'Absent')]

posthoc_guide_results = {}

for dv, dv_label in zip(dvs_2x3, dv_labels_2x3):
    aov = anova_results_2x3[dv]
    guide_row = aov[aov['Source'] == 'guide_level']

    if len(guide_row) > 0 and guide_row['p-unc'].values[0] < 0.10:
        print(f"\n--- {dv_label}: guide_level pairwise ---")
        posthoc_guide_results[dv] = {}
        for g1, g2 in guide_pairs:
            vals1 = []
            vals2 = []
            for pid in complete_pids_6:
                sub = all6_complete[all6_complete['participant_id'] == pid]
                v1 = sub[sub['guide_level'] == g1][dv].mean()
                v2 = sub[sub['guide_level'] == g2][dv].mean()
                vals1.append(v1)
                vals2.append(v2)
            t_stat, p_val = stats.ttest_rel(vals1, vals2)
            p_bonf = min(p_val * 3, 1.0)  # Bonferroni: 3 comparisons
            d = np.mean(np.array(vals1) - np.array(vals2)) / np.std(np.array(vals1) - np.array(vals2), ddof=1)
            sig = '***' if p_bonf < .001 else '**' if p_bonf < .01 else '*' if p_bonf < .05 else '†' if p_bonf < .10 else 'n.s.'
            print(f"  {g1} vs {g2}: t({N6-1}) = {t_stat:.3f}, p_bonf = {p_bonf:.3f}, d = {d:.3f}  {sig}")
            posthoc_guide_results[dv][(g1, g2)] = {'t': t_stat, 'p_bonf': p_bonf, 'd': d}

# ============================================================
# 6b. 交互作用の単純主効果分析
# ============================================================
print("\n" + "="*60)
print("交互作用の単純主効果分析")
print("="*60)

for dv, dv_label in zip(dvs_2x3, dv_labels_2x3):
    aov = anova_results_2x3[dv]
    inter_row = aov[aov['Source'] == 'task_level * guide_level']

    if len(inter_row) > 0 and inter_row['p-unc'].values[0] < 0.10:
        print(f"\n{'='*50}")
        print(f"--- {dv_label}: 交互作用 p = {inter_row['p-unc'].values[0]:.3f} ---")

        # Simple effect of guide_level at each task_level
        print(f"\n  [guide_level の単純主効果]")
        for tl in ['High', 'Low']:
            sub = all6_complete[all6_complete['task_level'] == tl]
            try:
                aov_simple = AnovaRM(data=sub, depvar=dv, subject='participant_id', within=['guide_level'])
                res_simple = aov_simple.fit()
                tbl = res_simple.anova_table
                f_val = tbl.iloc[0]['F Value']
                p_val = tbl.iloc[0]['Pr > F']
                num_df = tbl.iloc[0]['Num DF']
                den_df = tbl.iloc[0]['Den DF']
                np2 = (f_val * num_df) / (f_val * num_df + den_df)
                sig = '***' if p_val < .001 else '**' if p_val < .01 else '*' if p_val < .05 else '†' if p_val < .10 else 'n.s.'
                print(f"    Task={tl}: F({num_df:.0f},{den_df:.0f}) = {f_val:.3f}, p = {p_val:.3f}, ηp² = {np2:.3f}  {sig}")

                # If simple effect is significant, do pairwise
                if p_val < 0.10:
                    for g1, g2 in guide_pairs:
                        vals1 = []
                        vals2 = []
                        for pid in complete_pids_6:
                            s = sub[sub['participant_id'] == pid]
                            v1_rows = s[s['guide_level'] == g1][dv]
                            v2_rows = s[s['guide_level'] == g2][dv]
                            if len(v1_rows) > 0 and len(v2_rows) > 0:
                                vals1.append(v1_rows.values[0])
                                vals2.append(v2_rows.values[0])
                        if len(vals1) >= 2:
                            t_stat, p_raw = stats.ttest_rel(vals1, vals2)
                            p_bonf = min(p_raw * 3, 1.0)
                            d_val = np.mean(np.array(vals1) - np.array(vals2)) / np.std(np.array(vals1) - np.array(vals2), ddof=1)
                            sig = '***' if p_bonf < .001 else '**' if p_bonf < .01 else '*' if p_bonf < .05 else '†' if p_bonf < .10 else 'n.s.'
                            print(f"      {g1} vs {g2}: t = {t_stat:.3f}, p_bonf = {p_bonf:.3f}, d = {d_val:.3f}  {sig}")
            except Exception as e:
                print(f"    Task={tl}: Error - {e}")

        # Simple effect of task_level at each guide_level
        print(f"\n  [task_level の単純主効果]")
        for gl in ['High', 'Low', 'Absent']:
            sub = all6_complete[all6_complete['guide_level'] == gl]
            vals_high = []
            vals_low = []
            for pid in complete_pids_6:
                s = sub[sub['participant_id'] == pid]
                vh = s[s['task_level'] == 'High'][dv]
                vl = s[s['task_level'] == 'Low'][dv]
                if len(vh) > 0 and len(vl) > 0:
                    vals_high.append(vh.values[0])
                    vals_low.append(vl.values[0])
            if len(vals_high) >= 2:
                t_stat, p_val = stats.ttest_rel(vals_high, vals_low)
                d_val = np.mean(np.array(vals_high) - np.array(vals_low)) / np.std(np.array(vals_high) - np.array(vals_low), ddof=1)
                sig = '***' if p_val < .001 else '**' if p_val < .01 else '*' if p_val < .05 else '†' if p_val < .10 else 'n.s.'
                print(f"    Guide={gl}: t({len(vals_high)-1}) = {t_stat:.3f}, p = {p_val:.3f}, d = {d_val:.3f}  {sig}")
                print(f"      High: M={np.mean(vals_high):.2f}, Low: M={np.mean(vals_low):.2f}")

# ============================================================
# 7. H3検証: 整合性 vs 不整合性 (計画対比, 4条件のみ)
# ============================================================
print("\n" + "="*60)
print("H3検証: 整合 vs 不整合 (計画対比)")
print("="*60)

h3_dvs = ['pens_competence', 'pens_relatedness', 'pens_autonomy', 'pens_presence', 'pens_controls']
h3_labels = ['PENS有能感', 'PENS関係性', 'PENS自律感', 'PENS没入感', 'PENS操作性']

for dv, label in zip(h3_dvs, h3_labels):
    congruent = []
    incongruent = []
    for pid in complete_pids:
        sub = main4_complete[main4_complete['participant_id'] == pid]
        th_oh = sub[sub['condition'] == 3][dv].values[0]
        tl_ol = sub[sub['condition'] == 6][dv].values[0]
        th_ol = sub[sub['condition'] == 4][dv].values[0]
        tl_oh = sub[sub['condition'] == 5][dv].values[0]
        congruent.append((th_oh + tl_ol) / 2)
        incongruent.append((th_ol + tl_oh) / 2)

    cong = np.array(congruent)
    incong = np.array(incongruent)
    t_stat, p_val = stats.ttest_rel(cong, incong)
    d = (cong.mean() - incong.mean()) / np.sqrt(((cong - incong)**2).sum() / (len(cong) - 1))

    sig = ''
    if p_val < .001: sig = '***'
    elif p_val < .01: sig = '**'
    elif p_val < .05: sig = '*'
    elif p_val < .10: sig = '†'
    else: sig = 'n.s.'

    print(f"  {label}: 整合={np.mean(cong):.2f}, 不整合={np.mean(incong):.2f}, "
          f"t({N-1}) = {t_stat:.3f}, p = {p_val:.3f}, d = {d:.3f}  {sig}")

# ============================================================
# 8. guide_level 各水準の記述統計サマリ (2×3用)
# ============================================================
print("\n" + "="*60)
print("guide_level 各水準の周辺平均")
print("="*60)

for dv, dv_label in zip(dvs_2x3, dv_labels_2x3):
    print(f"\n--- {dv_label} ---")
    for gl in ['High', 'Low', 'Absent']:
        sub = all6_complete[all6_complete['guide_level'] == gl]
        print(f"  Guide {gl}: M = {sub[dv].mean():.2f}, SD = {sub[dv].std():.2f}")
    for tl in ['High', 'Low']:
        sub = all6_complete[all6_complete['task_level'] == tl]
        print(f"  Task {tl}: M = {sub[dv].mean():.2f}, SD = {sub[dv].std():.2f}")

# ============================================================
# 9. 図表作成
# ============================================================

# Helper function: significance bracket
def add_bracket(ax, x1, x2, y, text, lw=1.2, color='black'):
    """Add a significance bracket between two x positions."""
    h = 0.08
    ax.plot([x1, x1, x2, x2], [y, y + h, y + h, y], lw=lw, color=color, clip_on=False)
    fs = 40 if '*' in text else 18
    if '*' in text:
        offset = -0.05
        ax.text((x1 + x2) / 2, y + h + offset, text, ha='center', va='center', fontsize=fs, color=color, clip_on=False)
    else:
        ax.text((x1 + x2) / 2, y + h + 0.02, text, ha='center', va='bottom', fontsize=fs, color=color, clip_on=False)

def sig_label(p):
    if p < .05: return '*'
    elif p < .10: return '\u2020'
    else: return ''

# --- Fig 1: Trust Boxplot (G+, None, G- × T+, T- with baselines, no sig brackets) ---
from matplotlib.patches import Patch

cond_order = ['TH-OH', 'TH-OL', 'TL-OH', 'TL-OL']
cond_display = ['T+/G+', 'T+/G\u2212', 'T\u2212/G+', 'T\u2212/G\u2212']

# 6 boxes per panel: T+ (G+, None, G-) then T- (G+, None, G-)
positions_trust6 = [0.7, 1.1, 1.5, 2.3, 2.7, 3.1]
box_colors_trust6 = ['#4C72B0', '#8FBC8F', '#C44E52', '#4C72B0', '#8FBC8F', '#C44E52']

fig, axes = plt.subplots(1, 2, figsize=(14, 6))

for ax, dv, title in zip(axes, ['trust_task', 'trust_observer'],
                          ['Trust in Teammate AI', 'Trust in Guide AI']):
    # T+ group: G+ (TH-OH), None (BL1), G- (TH-OL)
    d_th_gp = main4_complete[main4_complete['cond_label'] == 'TH-OH'][dv].values
    d_th_bl = bl_complete[bl_complete['condition'] == 1][dv].values
    d_th_gm = main4_complete[main4_complete['cond_label'] == 'TH-OL'][dv].values
    # T- group: G+ (TL-OH), None (BL2), G- (TL-OL)
    d_tl_gp = main4_complete[main4_complete['cond_label'] == 'TL-OH'][dv].values
    d_tl_bl = bl_complete[bl_complete['condition'] == 2][dv].values
    d_tl_gm = main4_complete[main4_complete['cond_label'] == 'TL-OL'][dv].values

    # For Guide AI trust, baselines have no data — use empty arrays
    if dv == 'trust_observer':
        d_th_bl = []
        d_tl_bl = []

    data_list = [d_th_gp, d_th_bl, d_th_gm, d_tl_gp, d_tl_bl, d_tl_gm]
    # Filter out empty datasets for boxplot
    valid_pos = [p for p, d in zip(positions_trust6, data_list) if len(d) > 0]
    valid_colors = [c for c, d in zip(box_colors_trust6, data_list) if len(d) > 0]
    valid_data = [d for d in data_list if len(d) > 0]

    bp = ax.boxplot(valid_data, positions=valid_pos, patch_artist=True, widths=0.3)
    for patch, c in zip(bp['boxes'], valid_colors):
        patch.set_facecolor(c)
        patch.set_alpha(0.6)

    ax.set_xticks([1.1, 2.7])
    ax.set_xticklabels(['T+\nTeammate High', 'T\u2212\nTeammate Low'], fontsize=13)
    ax.set_title(title, fontsize=16)
    ax.set_ylabel('Trust Score', fontsize=14)
    ax.set_ylim(0.5, 8.2)
    ax.set_yticks([1, 2, 3, 4, 5, 6, 7])
    ax.tick_params(axis='y', labelsize=12)
    ax.grid(axis='y', alpha=0.3)

    # Significance brackets from ANOVA results
    if dv == 'trust_task':
        # 2×3 ANOVA: Task main effect ***
        aov = anova_results_2x3[dv]
        task_p = aov[aov['Source'] == 'task_level']['p-unc'].values[0]
        s = sig_label(task_p)
        if s:
            # Bracket spanning T+ group to T- group
            add_bracket(ax, 1.1, 2.7, 7.6, s)
        pass
    else:
        # trust_observer: 2×2 ANOVA
        aov = anova_results_obs
        task_p = aov[aov['Source'] == 'task_level']['p-unc'].values[0]
        obs_p = aov[aov['Source'] == 'obs_level']['p-unc'].values[0]
        ts = sig_label(task_p)
        os_ = sig_label(obs_p)
        if ts:
            add_bracket(ax, 1.1, 2.7, 7.6, ts)
        # Show Guide accuracy significance between G+ and G- within each Task level
        if os_:
            # T+ group: G+ (pos 0.7) vs G- (pos 1.5)
            add_bracket(ax, 0.7, 1.5, 6.8, os_, color='#555555')
            # T- group: G+ (pos 2.3) vs G- (pos 3.1)
            add_bracket(ax, 2.3, 3.1, 6.8, os_, color='#555555')
        pass

    # Re-enforce fixed ylim after brackets
    ax.set_ylim(0.5, 8.2)

    # Legend
    if dv == 'trust_observer':
        legend_elements = [Patch(facecolor='#4C72B0', alpha=0.6, label='G+ (Guide High)'),
                           Patch(facecolor='#C44E52', alpha=0.6, label='G\u2212 (Guide Low)')]
    else:
        legend_elements = [Patch(facecolor='#4C72B0', alpha=0.6, label='G+ (Guide High)'),
                           Patch(facecolor='#8FBC8F', alpha=0.6, label='G0 (No Guide)'),
                           Patch(facecolor='#C44E52', alpha=0.6, label='G\u2212 (Guide Low)')]
    ax.legend(handles=legend_elements, fontsize=11, loc='lower left')

plt.tight_layout()
plt.savefig(os.path.join(FIG_DIR, 'fig1_trust_boxplot.png'), dpi=150, bbox_inches='tight')
plt.close()

# --- Fig 2: PENS Boxplot (G+, None, G- × T+, T- with significance brackets) ---
pens_dvs = ['pens_competence', 'pens_autonomy', 'pens_presence', 'pens_controls', 'pens_relatedness']
pens_labels_en = ['Competence', 'Autonomy', 'Presence', 'Controls', 'Relatedness']

# 6 boxes: T+ group (G+, None, G-) then T- group (G+, None, G-)
positions_pens6 = [0.7, 1.1, 1.5, 2.3, 2.7, 3.1]
box_colors_pens6 = ['#4C72B0', '#8FBC8F', '#C44E52', '#4C72B0', '#8FBC8F', '#C44E52']

fig, axes_grid = plt.subplots(2, 3, figsize=(18, 12))
axes_flat = axes_grid.flatten()
for idx, (ax, dv, title) in enumerate(zip(axes_flat[:5], pens_dvs, pens_labels_en)):
    # T+ group: G+ (TH-OH), None (BL1), G- (TH-OL)
    d_th_gp = main4_complete[main4_complete['cond_label'] == 'TH-OH'][dv].values
    d_th_bl = bl_complete[bl_complete['condition'] == 1][dv].values
    d_th_gm = main4_complete[main4_complete['cond_label'] == 'TH-OL'][dv].values
    # T- group: G+ (TL-OH), None (BL2), G- (TL-OL)
    d_tl_gp = main4_complete[main4_complete['cond_label'] == 'TL-OH'][dv].values
    d_tl_bl = bl_complete[bl_complete['condition'] == 2][dv].values
    d_tl_gm = main4_complete[main4_complete['cond_label'] == 'TL-OL'][dv].values

    data_list = [d_th_gp, d_th_bl, d_th_gm, d_tl_gp, d_tl_bl, d_tl_gm]
    bp = ax.boxplot(data_list, positions=positions_pens6, patch_artist=True, widths=0.3)
    for patch, c in zip(bp['boxes'], box_colors_pens6):
        patch.set_facecolor(c)
        patch.set_alpha(0.6)

    ax.set_xticks([1.1, 2.7])
    ax.set_xticklabels(['T+\nTeammate High', 'T\u2212\nTeammate Low'], fontsize=13)
    ax.set_ylabel('Score', fontsize=14)
    ax.tick_params(axis='y', labelsize=12)
    ax.set_ylim(0.5, 8.2)
    ax.set_yticks([1, 2, 3, 4, 5, 6, 7])
    ax.grid(axis='y', alpha=0.3)

    # Add significance brackets from 2×3 ANOVA
    aov = anova_results_2x3[dv]
    task_p = aov[aov['Source'] == 'task_level']['p-unc'].values[0]
    guide_p = aov[aov['Source'] == 'guide_level']['p-unc'].values[0]
    inter_p = aov[aov['Source'] == 'task_level * guide_level']['p-unc'].values[0]

    ts = sig_label(task_p)
    gs = sig_label(guide_p)
    ins = sig_label(inter_p)

    # Task main effect bracket: T+ group center vs T- group center
    if ts:
        add_bracket(ax, 1.1, 2.7, 7.6, ts)

    # Guide main effect: show pairwise post-hoc brackets (G+ vs None, G- vs None)
    if gs and dv in posthoc_guide_results:
        ph = posthoc_guide_results[dv]
        for pair, res in ph.items():
            if res['p_bonf'] < 0.05:
                sl = sig_label(res['p_bonf'])
                if pair == ('High', 'Absent'):
                    # G+ vs None: T+ (0.7 vs 1.1), T- (2.3 vs 2.7)
                    add_bracket(ax, 0.7, 1.1, 7.0, sl, color='#555555')
                    add_bracket(ax, 2.3, 2.7, 7.0, sl, color='#555555')
                elif pair == ('Low', 'Absent'):
                    # G- vs None: T+ (1.1 vs 1.5), T- (2.7 vs 3.1)
                    add_bracket(ax, 1.1, 1.5, 6.6, sl, color='#555555')
                    add_bracket(ax, 2.7, 3.1, 6.6, sl, color='#555555')
                elif pair == ('High', 'Low'):
                    # G+ vs G-: T+ (0.7 vs 1.5), T- (2.3 vs 3.1)
                    add_bracket(ax, 0.7, 1.5, 7.4, sl, color='#555555')
                    add_bracket(ax, 2.3, 3.1, 7.4, sl, color='#555555')

    # Re-enforce fixed ylim after brackets
    ax.set_ylim(0.5, 8.2)
    ax.set_title(title, fontsize=16, fontweight='bold')

# Hide the 6th (empty) subplot
axes_flat[5].set_visible(False)

# Add shared legend to the empty area (bottom-right)
legend_elements = [Patch(facecolor='#4C72B0', alpha=0.6, label='G+ (Guide High)'),
                   Patch(facecolor='#8FBC8F', alpha=0.6, label='G0 (No Guide)'),
                   Patch(facecolor='#C44E52', alpha=0.6, label='G\u2212 (Guide Low)')]
fig.legend(handles=legend_elements, fontsize=14, loc='lower right',
           bbox_to_anchor=(0.95, 0.08), frameon=True, edgecolor='#ccc')

plt.tight_layout()
plt.savefig(os.path.join(FIG_DIR, 'fig2_pens_boxplot.png'), dpi=150, bbox_inches='tight')
plt.close()

# --- Fig 3: Interaction Plots (2×3: 3 lines for Guide High/Absent/Low) ---
all_dvs_for_interaction = dvs_2x3
all_labels_en = ['Game Score', 'Trust in Teammate AI', 'PENS Competence',
                 'PENS Autonomy', 'PENS Presence', 'PENS Controls', 'PENS Relatedness']

fig, axes = plt.subplots(2, 4, figsize=(18, 10))
axes_flat = axes.flatten()

for idx, (dv, label) in enumerate(zip(all_dvs_for_interaction, all_labels_en)):
    ax = axes_flat[idx]
    means = {}
    sems = {}
    for tl in ['High', 'Low']:
        for gl in ['High', 'Absent', 'Low']:
            sub = all6_complete[(all6_complete['task_level'] == tl) & (all6_complete['guide_level'] == gl)]
            means[(tl, gl)] = sub[dv].mean()
            sems[(tl, gl)] = sub[dv].sem()

    x = [0, 1]
    for gl, color, marker in [('High', '#2166AC', 'o'), ('Absent', '#8FBC8F', 'D'), ('Low', '#B2182B', 's')]:
        y_vals = [means[('High', gl)], means[('Low', gl)]]
        yerr = [sems[('High', gl)], sems[('Low', gl)]]
        gl_label = 'G+' if gl == 'High' else ('None' if gl == 'Absent' else 'G\u2212')
        ax.errorbar(x, y_vals, yerr=yerr, marker=marker, color=color,
                   label=gl_label, linewidth=2, markersize=8, capsize=4)

    ax.set_xticks([0, 1])
    ax.set_xticklabels(['T+', 'T\u2212'])

    ax.set_title(label, fontsize=11)
    ax.legend(fontsize=9)
    ax.grid(axis='y', alpha=0.3)

# Hide unused subplot
axes_flat[7].set_visible(False)

plt.tight_layout()
plt.savefig(os.path.join(FIG_DIR, 'fig3_interaction_plots.png'), dpi=150, bbox_inches='tight')
plt.close()

# --- Fig 3b: Interaction Plot for trust_observer (2×2) ---
fig, ax = plt.subplots(figsize=(6, 5))
means = {}
sems = {}
for tl in ['High', 'Low']:
    for ol in ['High', 'Low']:
        sub = main4_complete[(main4_complete['task_level'] == tl) & (main4_complete['obs_level'] == ol)]
        means[(tl, ol)] = sub['trust_observer'].mean()
        sems[(tl, ol)] = sub['trust_observer'].sem()

x = [0, 1]
for ol, color, marker in [('High', '#2166AC', 'o'), ('Low', '#B2182B', 's')]:
    y_vals = [means[('High', ol)], means[('Low', ol)]]
    yerr = [sems[('High', ol)], sems[('Low', ol)]]
    ax.errorbar(x, y_vals, yerr=yerr, marker=marker, color=color,
               label=f'G{"+" if ol == "High" else "\u2212"}', linewidth=2, markersize=8, capsize=4)

ax.set_xticks([0, 1])
ax.set_xticklabels(['T+', 'T\u2212'])
ax.set_title('Trust in Guide AI (2×2)', fontsize=13)
ax.set_ylabel('Trust Score')
ax.legend(fontsize=11)
ax.grid(axis='y', alpha=0.3)
plt.tight_layout()
plt.savefig(os.path.join(FIG_DIR, 'fig3b_trust_observer_interaction.png'), dpi=150, bbox_inches='tight')
plt.close()

# --- Fig 4: ANOVA F-value Heatmap (2×3) ---
sources_2x3 = ['task_level', 'guide_level', 'task_level * guide_level']
source_labels_2x3 = ['Teammate AI ability', 'Guide AI condition', 'Teammate × Guide']
dv_short_2x3 = ['Score', 'Trust\nTeammate', 'Comp.', 'Auto.', 'Pres.', 'Ctrl.', 'Relat.']

f_matrix = np.zeros((len(sources_2x3), len(dvs_2x3)))
p_matrix = np.zeros((len(sources_2x3), len(dvs_2x3)))

for j, dv in enumerate(dvs_2x3):
    aov = anova_results_2x3[dv]
    for i, src in enumerate(sources_2x3):
        row = aov[aov['Source'] == src]
        if len(row) > 0:
            f_matrix[i, j] = row['F'].values[0]
            p_matrix[i, j] = row['p-unc'].values[0]

fig, ax = plt.subplots(figsize=(12, 4))
sns.heatmap(f_matrix, annot=True, fmt='.2f', xticklabels=dv_short_2x3,
            yticklabels=source_labels_2x3, cmap='YlOrRd', ax=ax)

for i in range(len(sources_2x3)):
    for j in range(len(dvs_2x3)):
        p = p_matrix[i, j]
        marker = '***' if p < .001 else '**' if p < .01 else '*' if p < .05 else '†' if p < .10 else ''
        if marker:
            ax.text(j + 0.5, i + 0.8, marker, ha='center', va='center', fontsize=8, color='black')

ax.set_title('2×3 ANOVA F-values', fontsize=14)
plt.tight_layout()
plt.savefig(os.path.join(FIG_DIR, 'fig4_anova_heatmap.png'), dpi=150, bbox_inches='tight')
plt.close()

# --- Fig 5: Effect Size Heatmap (2×3) ---
eta_matrix = np.zeros((len(sources_2x3), len(dvs_2x3)))
for j, dv in enumerate(dvs_2x3):
    aov = anova_results_2x3[dv]
    for i, src in enumerate(sources_2x3):
        row = aov[aov['Source'] == src]
        if len(row) > 0:
            eta_matrix[i, j] = row['np2'].values[0]

fig, ax = plt.subplots(figsize=(12, 4))
sns.heatmap(eta_matrix, annot=True, fmt='.3f', xticklabels=dv_short_2x3,
            yticklabels=source_labels_2x3, cmap='YlOrRd', ax=ax, vmin=0, vmax=0.8)
ax.set_title('2×3 Effect Size (partial $\\eta^2$)', fontsize=14)
plt.tight_layout()
plt.savefig(os.path.join(FIG_DIR, 'fig5_effectsize_heatmap.png'), dpi=150, bbox_inches='tight')
plt.close()

# --- Fig 7: Individual Trajectories (6 conditions) ---
cond_order_6 = [1, 3, 4, 2, 5, 6]  # BL1, TH-OH, TH-OL, BL2, TL-OH, TL-OL
cond_display_6 = ['BL1\n(T+/None)', 'T+/G+', 'T+/G\u2212', 'BL2\n(T\u2212/None)', 'T\u2212/G+', 'T\u2212/G\u2212']
fig7_dvs = dvs_2x3
fig7_labels = all_labels_en

fig, axes_grid = plt.subplots(2, 4, figsize=(20, 10))
axes_flat7 = axes_grid.flatten()

for idx, (dv, label) in enumerate(zip(fig7_dvs, fig7_labels)):
    ax = axes_flat7[idx]
    for pid in complete_pids_6:
        sub = all6_complete[all6_complete['participant_id'] == pid]
        vals = []
        for c in cond_order_6:
            row = sub[sub['condition'] == c]
            vals.append(row[dv].values[0] if len(row) > 0 else np.nan)
        ax.plot(range(6), vals, color='gray', alpha=0.3, linewidth=0.8)

    # Group means
    group_means = []
    for c in cond_order_6:
        group_means.append(all6_complete[all6_complete['condition'] == c][dv].mean())
    ax.plot(range(6), group_means, color='red', linewidth=2.5, marker='o', markersize=6)

    ax.set_xticks(range(6))
    ax.set_xticklabels(cond_display_6, fontsize=8)
    ax.set_title(label, fontsize=12)
    ax.grid(axis='y', alpha=0.3)

axes_flat7[7].set_visible(False)
plt.tight_layout()
plt.savefig(os.path.join(FIG_DIR, 'fig7_individual_trajectories.png'), dpi=150, bbox_inches='tight')
plt.close()

# --- Fig 8: Correlation Heatmap ---
dv_short_all = ['Score', 'Trust\nTeammate', 'Trust\nGuide', 'Comp.', 'Auto.', 'Pres.', 'Ctrl.', 'Relat.']
corr_data = main4_complete[dvs].copy()
corr_data.columns = dv_short_all
corr_matrix = corr_data.corr()

fig, ax = plt.subplots(figsize=(10, 8))
mask = np.triu(np.ones_like(corr_matrix, dtype=bool), k=1)
sns.heatmap(corr_matrix, mask=mask, annot=True, fmt='.2f', cmap='RdBu_r',
            vmin=-1, vmax=1, center=0, ax=ax, square=True)
ax.set_title('Inter-variable Correlations', fontsize=14)
plt.tight_layout()
plt.savefig(os.path.join(FIG_DIR, 'fig8_correlation_heatmap.png'), dpi=150, bbox_inches='tight')
plt.close()

# --- Fig 9: H3 Congruence comparison ---
h3_labels_en = ['Competence', 'Relatedness', 'Autonomy', 'Presence', 'Controls']

fig, axes = plt.subplots(1, 5, figsize=(20, 5))
for ax, dv, label in zip(axes, h3_dvs, h3_labels_en):
    cong_vals = []
    incong_vals = []
    for pid in complete_pids:
        sub = main4_complete[main4_complete['participant_id'] == pid]
        th_oh = sub[sub['condition'] == 3][dv].values[0]
        tl_ol = sub[sub['condition'] == 6][dv].values[0]
        th_ol = sub[sub['condition'] == 4][dv].values[0]
        tl_oh = sub[sub['condition'] == 5][dv].values[0]
        cong_vals.append((th_oh + tl_ol) / 2)
        incong_vals.append((th_ol + tl_oh) / 2)

    bp = ax.boxplot([cong_vals, incong_vals], labels=['Congruent', 'Incongruent'],
                   patch_artist=True, widths=0.5)
    bp['boxes'][0].set_facecolor('#66C2A5')
    bp['boxes'][1].set_facecolor('#FC8D62')
    ax.set_title(label, fontsize=13)
    ax.set_ylabel('Score')
    ax.grid(axis='y', alpha=0.3)

    # Compute significance dynamically
    cong = np.array(cong_vals)
    incong = np.array(incong_vals)
    _, p_val = stats.ttest_rel(cong, incong)
    s = sig_label(p_val)
    if s:
        ylim = ax.get_ylim()
        ax.set_ylim(ylim[0], ylim[1] + (ylim[1] - ylim[0]) * 0.12)
        add_bracket(ax, 1, 2, ylim[1] + (ylim[1] - ylim[0]) * 0.02, s)

plt.suptitle('Congruent vs. Incongruent Conditions (PENS)', fontsize=15, y=1.02)
plt.tight_layout()
plt.savefig(os.path.join(FIG_DIR, 'fig9_h3_congruence.png'), dpi=150, bbox_inches='tight')
plt.close()

print("\n図表作成完了")
print("="*60)
print("全解析完了")
