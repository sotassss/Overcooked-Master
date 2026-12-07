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
BASE_T = 3.0         # ベースの厚さ
BASE_W = 50.0        # ベースの幅（ThinkPad X の天板に貼る小型版）
# 顔プレート（動く板）
PL_W, PL_T = 24.0, 3.0
FACE_R = 10.0        # 顔の半径（直径 20 mm）
FACE_CY = 14.0       # 出たときの顔の中心（上端からの高さ）。顔の下端が上端から 4 mm 上
PL_BOT_OUT = -38.0   # 出たときの板の下端
PIN_FROM_BOT = 4.0   # リンクをつなぐ穴（板の下端から）
STROKE = 44.0        # 上下の移動量（= レバー × 2）
# レール
RAIL_TOP = -5.0
RAIL_BOT = PL_BOT_OUT - STROKE - 2.0   # 隠れたときの板の下端より少し下
GROOVE_H = PL_T + 0.6
WALL_W, LIP_W, LIP_T = 4.0, 3.0, 1.6
# クランク
LEVER = STROKE / 2   # 22
LINK = 2.5 * LEVER    # 55
PIN_OUT_Y = PL_BOT_OUT + PIN_FROM_BOT        # -34
AXIS_Y = PIN_OUT_Y - (LINK + LEVER)          # -111
# サーボ（RB90 を SG90 と同じ大きさと仮定。実物を測って直す）
SV_L, SV_W = 22.8, 12.4          # 本体の長さ・幅（すき間込み）
SV_HOLE = 27.6                   # 取り付け穴の間隔
SV_BELOW_TAB = 15.9              # 底面から耳（取り付け板）の下面まで
SV_SHAFT_FROM_END = 5.9          # 出力軸の中心から本体の近い方の端まで
HORN_TOP = 33.0                  # ホーン上面の高さ（Z）。実物で測る（スペーサーの長さに効く）
# 下ベース
LB_BOT = AXIS_Y - 23.0
M3 = 3.3; M2_PILOT = 1.7
CABLE_WIN_W = 9.0    # 柱の下の配線用の窓の幅（柱の幅は 13 mm。左右に 2 mm の壁が残る）
CABLE_WIN_H = 9.0    # 同じく高さ（ベースの上面から）
PILOT_DEPTH = 6.0    # 小ネジの下穴の深さ（窓の天井との間に約 1 mm 残る）
CABLE_GROOVE_W = 2.6 # 配線側の柱を上から窓まで縦に割る溝の幅（Y）。配線の厚さ約 1.3 mm ＋ 余裕
CABLE_SLOT_W = 9.0  # 配線の根元を逃がす床の切り欠きの幅（Y）。ベースの板を貫通し、端まで抜ける
CABLE_SLOT_IN = 6.0  # 切り欠きがサーボ本体の下に入り込む長さ（本体の配線側の端から）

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
    y0, y1 = RAIL_BOT, RAIL_BOT + 12
    return poly([(-6 - clear, y0 - 0.01), (6 + clear, y0 - 0.01), (9 + clear, y1 + clear), (-9 - clear, y1 + clear)])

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
        # 配線を外へ出す窓（柱の下の部分をくりぬく）。RB90 の配線の根元がぶつからないよう大きめ。両方の柱に開ける
        post -= cube(px0 - 1, px1 + 1, AXIS_Y - CABLE_WIN_W / 2, AXIS_Y + CABLE_WIN_W / 2, BASE_T - 0.01, BASE_T + CABLE_WIN_H)
        if hx > 0:
            # 配線側の柱（出力軸と反対側）。RB90 の配線は本体の端の一番下から横に出るので、
            # サーボを上から下ろすと配線が柱の上面に当たる。柱の真ん中に上から窓まで縦の溝を切り、
            # 配線（3本が縦に重なった向き、厚さ約 1.3 mm）を溝に通して下ろせるようにする。
            # 溝が下穴の位置と重なるので、この柱ではネジを使わない（耳は溝の両側の壁に載る）
            post -= cube(px0 - 1, px1 + 1, AXIS_Y - CABLE_GROOVE_W / 2, AXIS_Y + CABLE_GROOVE_W / 2,
                         BASE_T + 1.0, BASE_T + SV_BELOW_TAB + 1)
        else:
            # 小ネジの下穴（窓の天井まで届かない深さ）
            post -= cyl(hx, AXIS_Y, BASE_T + SV_BELOW_TAB - PILOT_DEPTH, BASE_T + SV_BELOW_TAB + 1, M2_PILOT / 2)
        m += post
    # 本体の位置決めの低い壁
    for s in (1, -1):
        y0, y1 = sorted((AXIS_Y + s * (SV_W / 2), AXIS_Y + s * (SV_W / 2 + 2.0)))
        m += cube(xs0, xs0 + SV_L, y0, y1, BASE_T, BASE_T + 5)
    # 配線を下から外へ逃がす切り欠き（配線側＝出力軸と反対側の端）。
    # 本体の端の下から柱の下を通ってベースの端まで、板を貫通して抜く。
    # 配線の根元（ゴムのブッシュ）が床に当たらず、配線を下へ曲げて横へ出せる
    xe = xs0 + SV_L
    m -= cube(xe - CABLE_SLOT_IN, BASE_W / 2 + 1, AXIS_Y - CABLE_SLOT_W / 2, AXIS_Y + CABLE_SLOT_W / 2, -1, BASE_T + 0.01)
    return m

K = FACE_R / 25.0     # 帽子の形は直径 50 mm の顔を基準にして縮める
HAT = [('rect', -25 * K, 25 * K, FACE_CY + 21 * K, FACE_CY + 31 * K),
       ('circle', -16 * K, FACE_CY + 37 * K, 12 * K), ('circle', 16 * K, FACE_CY + 37 * K, 12 * K),
       ('circle', 0, FACE_CY + 41 * K, 14 * K)]
SHOULDER_TOP = FACE_CY - FACE_R + 1.0
PL_TOP_OUT = FACE_CY + 55 * K                                       # 帽子の先
def plate_cs():
    cs = rect2(-PL_W / 2, PL_W / 2, PL_BOT_OUT, SHOULDER_TOP)
    cs = cs + circle2(0, FACE_CY, FACE_R)
    for h in HAT:
        cs = cs + (rect2(*h[1:]) if h[0] == 'rect' else circle2(*h[1:]))
    cs = cs - rect2(-PL_W / 2 + 6, PL_W / 2 - 6, PIN_OUT_Y + 9, SHOULDER_TOP - 8)   # 軽くするための窓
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
    cs = mf.CrossSection.batch_hull([circle2(0, 0, 7.5), circle2(0, LEVER, 5.5)])
    cs = cs - circle2(0, 0, 3.25) - circle2(0, LEVER, M3 / 2)
    pocket = min(20.0, LEVER - 8.0)
    for y in (0.25 * LEVER, 0.5 * LEVER):
        for s in (1, -1):
            cs = cs - circle2(s * 4.2, y, 1.1)                        # 結束バンド用
    m = ext(cs, 0, 3)
    m -= cube(-3.4, 3.4, 0, pocket, -0.01, 1.6)                      # ホーンの腕が入るくぼみ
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
    '04_lever': (f'レバー（{LEVER:.0f} mm）', lever_part()),
    '05_link': (f'リンク（{LINK:.0f} mm）', link_part()),
    '06_spacers_washers': ('スペーサー5本と座金4枚', spacers()),
}

def write_template(path):
    """顔の型紙（実寸 SVG）。顔プレートの上の部分と同じ形"""
    Y = lambda y: PL_TOP_OUT + 2 - y
    def shapes(fill, stroke, sw):
        o = f'<circle cx="0" cy="{Y(FACE_CY):.2f}" r="{FACE_R}"/>'
        for h in HAT:
            if h[0] == 'rect': o += f'<rect x="{h[1]:.2f}" y="{Y(h[4]):.2f}" width="{h[2]-h[1]:.2f}" height="{h[4]-h[3]:.2f}"/>'
            else: o += f'<circle cx="{h[1]:.2f}" cy="{Y(h[2]):.2f}" r="{h[3]:.2f}"/>'
        o += f'<rect x="{-PL_W/2}" y="{Y(SHOULDER_TOP):.2f}" width="{PL_W}" height="{SHOULDER_TOP - 0:.2f}"/>'
        return f'<g fill="{fill}" stroke="{stroke}" stroke-width="{sw}">{o}</g>'
    s = FACE_R / 25.0
    fc = Y(FACE_CY)
    art = (f'<rect x="{-PL_W/2}" y="{Y(SHOULDER_TOP):.2f}" width="{PL_W}" height="{SHOULDER_TOP:.2f}" fill="#f2c200"/>'
           f'<circle cx="0" cy="{fc:.2f}" r="{FACE_R}" fill="#c4875a"/>'
           f'<g transform="translate(0,{fc:.2f}) scale({s:.3f})">'
           '<ellipse cx="-13" cy="4" rx="4.6" ry="3.4" fill="#ea8b78"/><ellipse cx="13" cy="4" rx="4.6" ry="3.4" fill="#ea8b78"/>'
           '<ellipse cx="-7.5" cy="-4" rx="2.6" ry="3.3" fill="#1c1410"/><circle cx="-6.7" cy="-5" r="0.9" fill="#fff"/>'
           '<ellipse cx="7.5" cy="-4" rx="2.6" ry="3.3" fill="#1c1410"/><circle cx="8.3" cy="-5" r="0.9" fill="#fff"/>'
           '<path transform="translate(0,7) scale(0.68)" d="M0,0 C-6,-6 -16,-5 -21,4 C-14,1 -7,6 0,3 C7,6 14,1 21,4 C16,-5 6,-6 0,0 Z" fill="#2b1a12"/></g>')
    clip = shapes('#000', 'none', 0)
    clip = clip[clip.index('>') + 1:-len('</g>')]
    one = shapes('#999', '#999', 0.8) + f'<g clip-path="url(#c)"><rect x="-40" y="0" width="80" height="200" fill="#fff"/>{art}</g>'
    cells = ''.join(f'<g transform="translate({x},{y})">{one}</g>' for y in (55, 115, 175) for x in (40, 80, 120, 160))
    svg = f'''<svg xmlns="http://www.w3.org/2000/svg" width="210mm" height="297mm" viewBox="0 0 210 297" font-family="Yu Gothic UI, Meiryo, sans-serif">
<defs><clipPath id="c">{clip}</clipPath></defs>
<text x="15" y="18" font-size="6" font-weight="bold">ひょっこりシェフ 顔の型紙（実寸・顔 直径 {FACE_R*2:.0f} mm）</text>
<text x="15" y="26" font-size="3.6">「実際のサイズ（100%）」で印刷し、下の 50 mm の線を定規で測って確かめる。</text>
<text x="15" y="31" font-size="3.6">灰色の線に沿って切り、顔プレートの上の部分に貼る。黄色い帯（肩）は四角い部分の上端に合わせる。</text>
<line x1="15" y1="38" x2="65" y2="38" stroke="#000" stroke-width="0.4"/><line x1="15" y1="35" x2="15" y2="41" stroke="#000" stroke-width="0.4"/><line x1="65" y1="35" x2="65" y2="41" stroke="#000" stroke-width="0.4"/>
<text x="70" y="39.5" font-size="3.6">← 50 mm</text>
{cells}
</svg>'''
    open(path, 'w', encoding='utf-8').write(svg)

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
    write_template(os.path.join(HERE, '顔の型紙.svg'))
    print('AXIS_Y =', AXIS_Y, ' RAIL_BOT =', RAIL_BOT, ' PL_TOP_OUT =', round(PL_TOP_OUT, 1), ' 隠れたときの帽子の先 =', round(PL_TOP_OUT - STROKE, 1), ' 全体の下端 =', LB_BOT)
