# -*- coding: utf-8 -*-
"""ひょっこりシェフ（簡単版）の 3D プリント部品を作る。

必要なもの: Python 3 と manifold3d（pip install manifold3d numpy matplotlib）
実行: python make_parts.py   → stl/ に STL、preview/ に確認用の画像を出力する

座標（組み立てたときの向き。単位 mm）
  X: 横（モニターの幅の方向）、Y: 上下（モニター上端が 0、上が＋）、Z: モニター背面から外向き（背面が 0）
"""
import math, os, struct, sys
import numpy as np
import manifold3d as mf

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_STL = os.path.join(HERE, 'stl'); OUT_PV = os.path.join(HERE, 'preview')
os.makedirs(OUT_STL, exist_ok=True); os.makedirs(OUT_PV, exist_ok=True)
SEG = 64

# ------------------------------------------------------------------ 寸法（ここを変えれば作り直せる）
CLR = 0.3            # はめあいのすき間
BASE_T = 4.0         # ベースの厚さ
BASE_W = 90.0        # ベースの幅
# 顔プレート（動く板）
PL_W, PL_T = 56.0, 3.0
PL_TOP_OUT = 86.0    # 出たときの帽子の先（上端からの高さ）
PL_BOT_OUT = -90.0   # 出たときの板の下端
PIN_FROM_BOT = 6.0   # リンクをつなぐ穴（板の下端から）
STROKE = 100.0       # 上下の移動量（= レバー × 2）
# レール
RAIL_TOP, RAIL_BOT = -12.0, -190.0
GROOVE_H = PL_T + 0.6
WALL_W, LIP_W, LIP_T = 4.0, 3.0, 1.6
# クランク
LEVER = STROKE / 2   # 50
LINK = 125.0
PIN_OUT_Y = PL_BOT_OUT + PIN_FROM_BOT        # -84
AXIS_Y = PIN_OUT_Y - (LINK + LEVER)          # -259
# サーボ（RB90 を SG90 と同じ大きさと仮定。実物を測って直す）
SV_L, SV_W = 22.8, 12.4          # 本体の長さ・幅（すき間込み）
SV_HOLE = 27.6                   # 取り付け穴の間隔
SV_BELOW_TAB = 15.9              # 底面から耳（取り付け板）の下面まで
SV_SHAFT_FROM_END = 5.9          # 出力軸の中心から本体の近い方の端まで
HORN_TOP = 33.0                  # ホーン上面の高さ（Z）。実物で測る（スペーサーの長さに効く）
# 下ベース
LB_BOT = AXIS_Y - 23.0
M3 = 3.3; M2_PILOT = 1.7

def cube(x0, x1, y0, y1, z0, z1):
    return mf.Manifold.cube((x1 - x0, y1 - y0, z1 - z0)).translate((x0, y0, z0))
def cyl(x, y, z0, z1, r, seg=SEG):
    return mf.Manifold.cylinder(z1 - z0, r, r, seg).translate((x, y, z0))
def poly(points):
    return mf.CrossSection([points])
def circle2(x, y, r):
    return mf.CrossSection.circle(r, SEG).translate((x, y))
def rect2(x0, x1, y0, y1):
    return mf.CrossSection.square((x1 - x0, y1 - y0)).translate((x0, y0))
def ext(cs, z0, z1):
    return cs.extrude(z1 - z0).translate((0, 0, z0))
def union(items):
    out = items[0]
    for it in items[1:]: out = out + it
    return out

# ------------------------------------------------------------------ 部品
def dovetail(clear=0.0):
    # 上ベースの下端（y=RAIL_BOT）に掘る「あり溝」。下ベースの「あり」が上から入る
    y0, y1 = RAIL_BOT, RAIL_BOT + 15
    return poly([(-12 - clear, y0 - 0.01), (12 + clear, y0 - 0.01), (17 + clear, y1 + clear), (-17 - clear, y1 + clear)])

def upper_base():
    m = cube(-BASE_W / 2, BASE_W / 2, RAIL_BOT, RAIL_TOP, 0, BASE_T)
    gi = PL_W / 2 + 0.4                      # 溝の内側
    for s in (1, -1):
        x0, x1 = sorted((s * gi, s * (gi + WALL_W)))
        m += cube(x0, x1, RAIL_BOT, RAIL_TOP, BASE_T, BASE_T + GROOVE_H)
        lx0, lx1 = sorted((s * (gi - LIP_W), s * (gi + WALL_W)))
        m += cube(lx0, lx1, RAIL_BOT, RAIL_TOP, BASE_T + GROOVE_H, BASE_T + GROOVE_H + LIP_T)
    m -= ext(dovetail(0.25), -1, BASE_T + 1)
    return m

def lower_base():
    m = cube(-BASE_W / 2, BASE_W / 2, LB_BOT, RAIL_BOT - 0.0, 0, BASE_T)
    m += ext(dovetail(0.0), 0, BASE_T)
    # サーボの台（耳を2本の柱で受ける。出力軸が X=0, Y=AXIS_Y に来る）
    xs0 = -SV_SHAFT_FROM_END
    cx = xs0 + SV_L / 2
    for hx, (px0, px1) in ((cx - SV_HOLE / 2, (cx - SV_HOLE / 2 - 3.2, xs0 - 0.3)),
                           (cx + SV_HOLE / 2, (xs0 + SV_L + 0.3, cx + SV_HOLE / 2 + 3.2))):
        post = cube(px0, px1, AXIS_Y - 6.5, AXIS_Y + 6.5, BASE_T, BASE_T + SV_BELOW_TAB)
        post -= cube(px0 - 1, px1 + 1, AXIS_Y - 3, AXIS_Y + 3, BASE_T - 0.01, BASE_T + 4)   # 配線を通す切り欠き
        post -= cyl(hx, AXIS_Y, BASE_T + SV_BELOW_TAB - 12, BASE_T + SV_BELOW_TAB + 1, M2_PILOT / 2)
        m += post
    # 本体の位置決めの低い壁
    for s in (1, -1):
        y0, y1 = sorted((AXIS_Y + s * (SV_W / 2), AXIS_Y + s * (SV_W / 2 + 2.0)))
        m += cube(xs0, xs0 + SV_L, y0, y1, BASE_T, BASE_T + 5)
    return m

def plate_cs():
    cs = rect2(-PL_W / 2, PL_W / 2, PL_BOT_OUT, 10)
    fc = 31.0
    cs = cs + circle2(0, fc, 25)
    cs = cs + rect2(-25, 25, 52, 62) + circle2(-16, 68, 12) + circle2(16, 68, 12) + circle2(0, 72, 14)
    cs = cs - rect2(-15, 15, -70, -15)                              # 軽くするための窓
    cs = cs - circle2(0, PIN_OUT_Y, M3 / 2)
    return cs

BOSS_H = 3.0          # 顔プレートのリンク穴の周りの盛り上がり
def plate(dy=0.0):
    z0 = BASE_T + 0.3
    m = ext(plate_cs(), z0, z0 + PL_T)
    m += cyl(0, PIN_OUT_Y, z0 + PL_T - 0.01, z0 + PL_T + BOSS_H, 5.0)
    m -= cyl(0, PIN_OUT_Y, z0 - 1, z0 + PL_T + BOSS_H + 1, M3 / 2)
    # 裏側にネジ頭（M3 の六角ボルトか鍋ネジ）を沈めるくぼみ。板の裏を平らに保つため
    hexcs = mf.CrossSection.circle(5.9 / math.sqrt(3), 6).translate((0, PIN_OUT_Y))
    m -= ext(hexcs, z0 - 0.01, z0 + 2.3)
    return m.translate((0, dy, 0))

def lever_part():
    cs = mf.CrossSection.batch_hull([circle2(0, 0, 8), circle2(0, LEVER, 5)])
    cs = cs - circle2(0, 0, 3.25) - circle2(0, LEVER, M3 / 2)
    for y in (8, 15):
        for s in (1, -1):
            cs = cs - circle2(s * 5.2, y, 1.1)                        # 結束バンド用
    m = ext(cs, 0, 3)
    m -= cube(-3.4, 3.4, 0, 20, -0.01, 1.6)                          # ホーンの腕が入るくぼみ
    m -= cyl(0, 0, -0.01, 1.6, 4.3)
    return m

def link_part():
    cs = mf.CrossSection.batch_hull([circle2(0, 0, 4.5), circle2(0, LINK, 4.5)])
    cs = cs - circle2(0, 0, M3 / 2) - circle2(0, LINK, M3 / 2)
    return ext(cs, 0, 3)

def spacers():
    parts = []
    for i, L in enumerate((22, 24, 26, 28, 30)):
        t = cyl(0, 0, 0, L, 3.5) - cyl(0, 0, -1, L + 1, 1.75)
        parts.append(t.translate((i * 11, 0, 0)))
    for i in range(4):
        w = cyl(0, 0, 0, 1.2, 4.0) - cyl(0, 0, -1, 3, 1.75)
        parts.append(w.translate((i * 11, 12, 0)))
    return union(parts)

# ------------------------------------------------------------------ 出力
def to_bed(m):
    (x0, y0, z0), (x1, y1, z1) = m.bounding_box()[:3], m.bounding_box()[3:]
    return m.translate((-(x0 + x1) / 2, -(y0 + y1) / 2, -z0))

def write_stl(m, path):
    mesh = m.to_mesh()
    v = np.asarray(mesh.vert_properties)[:, :3]; t = np.asarray(mesh.tri_verts)
    with open(path, 'wb') as f:
        f.write(b'hyokkori-chef'.ljust(80, b' ')); f.write(struct.pack('<I', len(t)))
        for a, b_, c in t:
            p0, p1, p2 = v[a], v[b_], v[c]
            n = np.cross(p1 - p0, p2 - p0); ln = np.linalg.norm(n); n = n / ln if ln else n
            f.write(struct.pack('<12fH', *n, *p0, *p1, *p2, 0))

def size(m):
    b = m.bounding_box(); return (b[3] - b[0], b[4] - b[1], b[5] - b[2])

PARTS = {
    '01_upper_base_rail': ('上ベース（レール付き）', upper_base()),
    '02_lower_base_servo': ('下ベース（サーボ台）', lower_base()),
    '03_face_plate': ('顔プレート（動く板）', plate()),
    '04_lever': ('レバー（50 mm）', lever_part()),
    '05_link': ('リンク（125 mm）', link_part()),
    '06_spacers_washers': ('スペーサー5本と座金4枚', spacers()),
}

if __name__ == '__main__':
    report = []
    for key, (name, m) in PARTS.items():
        assert m.status() == mf.Error.NoError if hasattr(mf, 'Error') else True
        mb = to_bed(m)
        write_stl(mb, os.path.join(OUT_STL, key + '.stl'))
        sx, sy, sz = size(mb)
        report.append((key, name, sx, sy, sz, mb.volume() / 1000))
    for r in report:
        print(f'{r[0]:24s} {r[1]:22s} {r[2]:6.1f} x {r[3]:6.1f} x {r[4]:5.1f} mm  体積 {r[5]:5.1f} cm3')
    print('AXIS_Y =', AXIS_Y)
