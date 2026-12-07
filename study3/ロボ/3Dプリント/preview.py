# -*- coding: utf-8 -*-
"""組み立て状態と各部品の確認用の画像を preview/ に出力する（make_parts.py と同じフォルダーで実行）"""
import math, os
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from mpl_toolkits.mplot3d.art3d import Poly3DCollection
import manifold3d as mf
import make_parts as P

plt.rcParams['font.family'] = ['Yu Gothic', 'Meiryo', 'MS Gothic', 'sans-serif']

def tris(m):
    me = m.to_mesh(); v = np.asarray(me.vert_properties)[:, :3]; t = np.asarray(me.tri_verts)
    return v[t]

def servo_dummy():
    xs0 = -P.SV_SHAFT_FROM_END
    body = P.cube(xs0, xs0 + P.SV_L, P.AXIS_Y - P.SV_W / 2, P.AXIS_Y + P.SV_W / 2, P.BASE_T, P.BASE_T + P.SV_BELOW_TAB + 2.5 + 4.3)
    cx = xs0 + P.SV_L / 2
    tab = P.cube(cx - 16.2, cx + 16.2, P.AXIS_Y - P.SV_W / 2, P.AXIS_Y + P.SV_W / 2, P.BASE_T + P.SV_BELOW_TAB, P.BASE_T + P.SV_BELOW_TAB + 2.5)
    shaft = P.cyl(0, P.AXIS_Y, P.BASE_T + P.SV_BELOW_TAB, P.HORN_TOP, 3.0)
    return body + tab + shaft

def crank(theta_deg, dy):
    """theta: 0 = レバーが真上, 180 = 真下"""
    t = math.radians(theta_deg)
    tip = np.array([-P.LEVER * math.sin(t), P.AXIS_Y + P.LEVER * math.cos(t)])
    lev = P.lever_part().rotate((0, 0, theta_deg)).translate((0, P.AXIS_Y, P.HORN_TOP))
    pin = np.array([0.0, P.PIN_OUT_Y + dy])
    ang = math.degrees(math.atan2(pin[0] - tip[0], pin[1] - tip[1]))
    lk = P.link_part().rotate((0, 0, -ang)).translate((tip[0], tip[1], P.HORN_TOP + 3))
    sp = P.cyl(0, pin[1], P.BASE_T + 0.3 + P.PL_T + P.BOSS_H, P.HORN_TOP + 3, 3.5)
    return lev, lk, sp, tip, pin

def link_dy(theta_deg):
    t = math.radians(theta_deg)
    tx, ty = -P.LEVER * math.sin(t), P.AXIS_Y + P.LEVER * math.cos(t)
    py = ty + math.sqrt(P.LINK ** 2 - tx ** 2)
    return py - P.PIN_OUT_Y

COL = {'ub': '#c9b48f', 'lb': '#b8a27a', 'pl': '#f4d9a7', 'sv': '#3b82f6', 'lev': '#e8e8e8', 'lk': '#c98a00', 'sp': '#888888'}

LIGHT = np.array([-0.4, 0.5, 0.75]); LIGHT = LIGHT / np.linalg.norm(LIGHT)
def add(ax, m, col, alpha=1.0):
    T = tris(m)
    n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); ln = np.linalg.norm(n, axis=1, keepdims=True); ln[ln == 0] = 1; n = n / ln
    k = 0.45 + 0.55 * np.clip(np.abs(n @ LIGHT), 0, 1)
    base = np.array(matplotlib.colors.to_rgb(col))
    fc = np.clip(base[None, :] * k[:, None], 0, 1)
    pc = Poly3DCollection(T, facecolors=fc, edgecolor='none', alpha=alpha, linewidths=0)
    ax.add_collection3d(pc)

def assembly(ax, theta, title):
    dy = link_dy(theta)
    lev, lk, sp, tip, pin = crank(theta, dy)
    add(ax, P.upper_base(), COL['ub']); add(ax, P.lower_base(), COL['lb'])
    add(ax, P.plate(dy), COL['pl']); add(ax, servo_dummy(), COL['sv'])
    add(ax, lev, COL['lev']); add(ax, lk, COL['lk']); add(ax, sp, COL['sp'])
    # モニター上端の面
    xx, zz = np.meshgrid([-55, 55], [-30, 0]); ax.plot_surface(xx, np.zeros_like(xx), zz, color='#3a3d45', alpha=0.35)
    ylo, yhi = P.LB_BOT - 15, P.PL_TOP_OUT + 15
    ax.set_xlim(-60, 60); ax.set_ylim(ylo, yhi); ax.set_zlim(-30, 50)
    ax.set_box_aspect((120, yhi - ylo, 80))
    ax.set_xlabel('X'); ax.set_ylabel('Y（上）'); ax.set_zlabel('Z（背面から外）')
    ax.set_title(title, fontsize=12)

def shade(ax):
    for c in ax.collections:
        pass

if __name__ == '__main__':
    fig = plt.figure(figsize=(16, 9), dpi=110)
    for i, (th, tt) in enumerate(((0, '出た位置（レバー真上）'), (90, '途中（レバー横）'), (180, '隠れた位置（レバー真下）'))):
        ax = fig.add_subplot(1, 3, i + 1, projection='3d')
        assembly(ax, th, tt)
        ax.view_init(elev=28, azim=-125)
    fig.suptitle('組み立ての確認（モニターの裏側から見た図。灰色の面がモニター上端）', fontsize=14)
    fig.tight_layout(); fig.savefig(os.path.join(P.OUT_PV, 'assembly.png')); plt.close(fig)

    # 部品ごと（印刷する向き）
    fig = plt.figure(figsize=(16, 9), dpi=110)
    for i, (key, (name, m)) in enumerate(P.PARTS.items()):
        ax = fig.add_subplot(2, 3, i + 1, projection='3d')
        mb = P.to_bed(m); add(ax, mb, '#e9c46a')
        b = mb.bounding_box(); sx, sy, sz = b[3] - b[0], b[4] - b[1], b[5] - b[2]
        r = max(sx, sy, sz) / 2 + 2
        ax.set_xlim(-r, r); ax.set_ylim(-r, r); ax.set_zlim(0, 2 * r)
        ax.set_box_aspect((1, 1, 1)); ax.view_init(elev=40, azim=-55)
        ax.set_title(f'{key}\n{name}  {sx:.0f}×{sy:.0f}×{sz:.0f} mm', fontsize=10)
        ax.set_xticks([]); ax.set_yticks([]); ax.set_zticks([])
    fig.suptitle('印刷する部品（すべて平らな面を下にして、サポートなしで印刷）', fontsize=14)
    fig.tight_layout(); fig.savefig(os.path.join(P.OUT_PV, 'parts.png')); plt.close(fig)

    # 干渉チェック（数値）
    print('theta  dy   link角  plate-pin   lever-tip')
    for th in range(0, 181, 30):
        dy = link_dy(th); t = math.radians(th)
        tx = -P.LEVER * math.sin(t)
        print(f'{th:4d} {dy:7.1f} {math.degrees(math.asin(abs(tx)/P.LINK)):6.1f}°  {P.PIN_OUT_Y+dy:7.1f}')
    # 固体同士の重なり（動く部品と固定部品）
    fixed = P.upper_base() + P.lower_base() + servo_dummy()
    for th in (0, 45, 90, 135, 180):
        dy = link_dy(th); lev, lk, sp, tip, pin = crank(th, dy)
        moving = {'plate': P.plate(dy), 'link': lk, 'spacer': sp}
        for k, mm in moving.items():
            v = (fixed ^ mm).volume()
            if v > 0.5: print(f'  !! theta={th} {k} が固定部品と重なる: {v:.1f} mm3')
        v = (lk ^ P.plate(dy)).volume()
        if v > 0.5: print(f'  !! theta={th} link と plate が重なる {v:.1f}')
    print('spacer length needed =', round(P.HORN_TOP + 3 - (P.BASE_T + 0.3 + P.PL_T + P.BOSS_H), 1), 'mm')
    print('check done')
