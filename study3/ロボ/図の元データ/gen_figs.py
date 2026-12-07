# -*- coding: utf-8 -*-
"""Study2 ガイドAIロボットの図（SVG）を生成する。"""
import math, os, sys
OUT = sys.argv[1]
os.makedirs(OUT, exist_ok=True)

FONT = "'Yu Gothic UI','Meiryo','Hiragino Sans','Noto Sans JP',sans-serif"
BG = '#f5f0e8'; INK = '#23263a'; MUTED = '#5b6078'; LINE = '#cfc6b6'
BLUE = '#3a86d9'; PINK = '#e8559e'; YEL = '#f2a900'; RED = '#d64545'; GREEN = '#2e9e6a'
SKIN = '#c4875a'; DARK = '#2f323a'

def esc(s): return s.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')

def svg(w, h, body, title):
    return f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {w} {h}" width="{w}" height="{h}" font-family="{FONT}">
<title>{esc(title)}</title>
<defs>
  <marker id="arr" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="context-stroke"/></marker>
  <marker id="arrI" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="{INK}"/></marker>
  <marker id="arrM" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="{MUTED}"/></marker>
  <marker id="arrB" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="{BLUE}"/></marker>
  <marker id="arrR" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="{RED}"/></marker>
  <marker id="arrY" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#c98a00"/></marker>
  <filter id="sh" x="-10%" y="-10%" width="130%" height="140%"><feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="#503820" flood-opacity="0.18"/></filter>
  <filter id="glow" x="-30%" y="-60%" width="160%" height="220%"><feGaussianBlur stdDeviation="6"/></filter>
</defs>
<rect width="{w}" height="{h}" fill="{BG}"/>
{body}
</svg>'''

def text(x, y, s, size=16, fill=INK, weight=400, anchor='start', extra=''):
    return f'<text x="{x}" y="{y}" font-size="{size}" fill="{fill}" font-weight="{weight}" text-anchor="{anchor}" {extra}>{esc(s)}</text>'

def lines(x, y, arr, size=15, fill=INK, gap=1.45, weight=400, anchor='start'):
    return ''.join(text(x, y + i * size * gap, s, size, fill, weight, anchor) for i, s in enumerate(arr))

def title_block(t, sub):
    return text(32, 46, t, 26, INK, 800) + text(32, 74, sub, 15, MUTED)

# ------------------------------------------------------------------ キャラクター（ロボット頭部・正面）
HS = 25 / 38   # 頭部の単位→mm（紙の顔 φ50 mm = 半径38単位）
def head(cx, cy, s=1.0, expr='call', tilt=0, neck=True):
    """顔 φ70（半径35）を単位にしたロボット頭部。expr: idle / call / blink"""
    if expr == 'idle':
        eyes = ''.join(f'<ellipse cx="{x}" cy="-6" rx="3.6" ry="4.6" fill="#1c1410"/>' for x in (-11, 11))
    elif expr == 'blink':
        eyes = ''.join(f'<path d="M{x-5},-5 q5,4 10,0" stroke="#1c1410" stroke-width="2.6" fill="none" stroke-linecap="round"/>' for x in (-11, 11))
    else:
        eyes = ''.join(f'<ellipse cx="{x}" cy="-7" rx="5.4" ry="7" fill="#1c1410"/><circle cx="{x+1.8}" cy="-9.5" r="1.9" fill="#fff"/>' for x in (-11, 11))
        eyes += '<path d="M-17,-19 q6,-5 12,0 M5,-19 q6,-5 12,0" stroke="#1c1410" stroke-width="2.2" fill="none" stroke-linecap="round"/>'
    n = f'<rect x="-6" y="30" width="12" height="50" rx="3" fill="#d9a865" stroke="#a87a3a"/>' if neck else ''
    return f'''<g transform="translate({cx},{cy}) rotate({tilt}) scale({s})">
  {n}
  <circle cx="-18" cy="-61" r="15" fill="#fff" stroke="#c9c9c9" stroke-width="1.5"/>
  <circle cx="18" cy="-61" r="15" fill="#fff" stroke="#c9c9c9" stroke-width="1.5"/>
  <circle cx="0" cy="-70" r="19" fill="#fff" stroke="#c9c9c9" stroke-width="1.5"/>
  <rect x="-27" y="-56" width="54" height="20" rx="4" fill="#fff" stroke="#c9c9c9" stroke-width="1.5"/>
  <circle r="38" fill="#fffdf6" stroke="#d2c4aa" stroke-width="2"/>
  <circle r="33" fill="{SKIN}"/>
  <ellipse cx="-20" cy="6" rx="7" ry="5" fill="#ea8b78" opacity="0.85"/>
  <ellipse cx="20" cy="6" rx="7" ry="5" fill="#ea8b78" opacity="0.85"/>
  {eyes}
  <path d="M0,10 C-6,4 -16,5 -21,14 C-14,11 -7,16 0,13 C7,16 14,11 21,14 C16,5 6,4 0,10 Z" fill="#2b1a12"/>
</g>'''

def motion_lines(cx, cy, s, color=YEL):
    out = ''
    for dx in (-48, 0, 48):
        out += f'<path d="M{cx+dx*s},{cy+75*s} l0,{28*s}" stroke="{color}" stroke-width="{max(2, 4*s)}" stroke-linecap="round" opacity="0.9"/>'
    out += f'<path d="M{cx-60*s},{cy-20*s} q-14,-10 -6,-26" stroke="{color}" stroke-width="{max(2,3.5*s)}" fill="none" stroke-linecap="round"/>'
    out += f'<path d="M{cx+60*s},{cy-20*s} q14,-10 6,-26" stroke="{color}" stroke-width="{max(2,3.5*s)}" fill="none" stroke-linecap="round"/>'
    return out

def person_back(x, y, s=1.0, color='#7d6b5a'):
    """参加者を後ろから見たシルエット（x,y = 頭の中心）"""
    return f'''<g transform="translate({x},{y}) scale({s})" opacity="0.92">
  <path d="M-95,150 C-92,85 -55,62 0,62 C55,62 92,85 95,150 Z" fill="{color}"/>
  <circle cx="0" cy="0" r="52" fill="#3d3029"/>
  <path d="M-50,-8 C-48,-48 48,-48 50,-8 C40,-30 -40,-30 -50,-8 Z" fill="#2a201b"/>
</g>'''

def screen(x, y, w, h, msg='', flash=False, handoff=False):
    """モニター画面の中身（ゲームの簡略図）"""
    o = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" fill="#f5f0e8"/>'
    bx, by, bw, bh = x + 0.03 * w, y + 0.04 * h, 0.80 * w, 0.15 * h
    if flash:
        o += f'<rect x="{bx-4}" y="{by-4}" width="{bw+8}" height="{bh+8}" rx="{0.02*w+4}" fill="{YEL}" opacity="0.55" filter="url(#glow)"/>'
    o += f'<rect x="{bx}" y="{by}" width="{bw}" height="{bh}" rx="{0.015*w}" fill="#fff" stroke="{YEL if flash else "#ddd5c6"}" stroke-width="{max(1.5, 0.006*w) if flash else 1}"/>'
    fs = 0.034 * w
    o += text(bx + 0.02 * w, by + bh * 0.38, 'アドバイス:', fs * 0.72, '#555', 700)
    if msg:
        o += text(bx + 0.02 * w, by + bh * 0.82, msg, fs, '#000', 700)
    else:
        o += f'<rect x="{bx+0.02*w}" y="{by+bh*0.55}" width="{bw*0.45}" height="{bh*0.2}" rx="3" fill="#e7e1d6"/>'
    s = (0.05 * h) / 38
    o += head(x + 0.915 * w, y + 0.15 * h, s, 'idle', neck=False)
    # 厨房
    kx, ky, kw, kh = x + 0.03 * w, y + 0.24 * h, 0.94 * w, 0.72 * h
    o += f'<rect x="{kx}" y="{ky}" width="{kw}" height="{kh}" rx="{0.01*w}" fill="#9b7a58"/>'
    t = kw / 16
    o += f'<rect x="{kx+t}" y="{ky+t}" width="{kw-2*t}" height="{kh-2*t}" fill="#efe3cc"/>'
    for i in range(1, 15):
        if i % 2: o += f'<rect x="{kx+i*t}" y="{ky+t}" width="{t}" height="{kh-2*t}" fill="#e8dabf"/>'
    o += f'<rect x="{kx+7*t}" y="{ky+t}" width="{t}" height="{kh-2*t}" fill="#9b7a58"/>'
    for (cx, col) in ((0.18, '#e05a4a'), (0.27, '#69b04a'), (0.62, '#fff'), (0.88, '#fff')):
        o += f'<rect x="{kx+cx*kw}" y="{ky+0.03*kh}" width="{t*0.8}" height="{t*0.8}" rx="2" fill="{col}" stroke="#6d5238" stroke-width="0.8"/>'
    if handoff:
        o += f'<circle cx="{kx+7.5*t}" cy="{ky+0.42*kh}" r="{t*0.32}" fill="#e05a4a" stroke="#fff" stroke-width="1.2"/>'
    o += f'<circle cx="{kx+(5.2 if handoff else 3.5)*t}" cy="{ky+0.45*kh}" r="{t*0.45}" fill="#4ea3ff" stroke="#fff" stroke-width="1.5"/>'
    o += f'<circle cx="{kx+11*t}" cy="{ky+0.5*kh}" r="{t*0.45}" fill="#ff5fb0" stroke="#fff" stroke-width="1.5"/>'
    return o

def monitor(x, y, w, h, stand=True, **kw):
    b = w * 0.018
    o = ''
    if stand:
        o += f'<rect x="{x+w/2-w*0.035}" y="{y+h}" width="{w*0.07}" height="{h*0.16}" fill="#3a3d45"/>'
        o += f'<ellipse cx="{x+w/2}" cy="{y+h*1.17}" rx="{w*0.2}" ry="{h*0.035}" fill="#2c2f36"/>'
    o += f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="{b*0.8}" fill="#24262c"/>'
    o += screen(x + b, y + b, w - 2 * b, h - 2 * b, **kw)
    return o

def box(x, y, w, h, title, body=(), fill='#fff', stroke=LINE, tcol=INK, dash=False, size=15, tsize=17):
    d = ' stroke-dasharray="7 5"' if dash else ''
    o = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{fill}" stroke="{stroke}" stroke-width="2"{d} filter="url(#sh)"/>'
    o += text(x + 16, y + 30, title, tsize, tcol, 800)
    o += lines(x + 16, y + 30 + tsize * 1.45, list(body), size, MUTED)
    return o

def arrow(pts, color=INK, width=2.5, dash=False, marker='arrI', both=False):
    d = ' stroke-dasharray="8 6"' if dash else ''
    p = ' '.join(f'{a},{b}' for a, b in pts)
    ms = f' marker-start="url(#{marker})"' if both else ''
    return f'<polyline points="{p}" fill="none" stroke="{color}" stroke-width="{width}"{d} marker-end="url(#{marker})"{ms} stroke-linejoin="round"/>'

def callout(x1, y1, x2, y2, lab, anchor='start', size=16, col=INK, sub=None):
    o = f'<line x1="{x1}" y1="{y1}" x2="{x2}" y2="{y2}" stroke="{MUTED}" stroke-width="1.6"/><circle cx="{x1}" cy="{y1}" r="4" fill="{MUTED}"/>'
    dx = 8 if anchor == 'start' else -8
    o += text(x2 + dx, y2 + 5, lab, size, col, 700, anchor)
    if sub: o += text(x2 + dx, y2 + 5 + size * 1.35, sub, size - 2, MUTED, 400, anchor)
    return o

def write(name, w, h, body, t):
    open(os.path.join(OUT, name), 'w', encoding='utf-8').write(svg(w, h, body, t))

# ================================================================== fig1 イメージ図
W, H = 1560, 940
mx, my, mw, mh = 300, 250, 800, 450
s1 = mw / 540
hx, hy = mx + mw - 80 * s1, my - 35 * s1
hs1 = s1 * HS
b = title_block('イメージ図：ひょっこりシェフ（高 salience 条件）',
                '助言が出た瞬間、画面の裏から紙の顔が「にゅっ」と出る。文字の内容は全条件で同じ。顔は話さない・表情も変わらない。')
b += f'<rect x="0" y="{my+mh+80}" width="{W}" height="{H-my-mh-80}" fill="#d8c19c"/>'
b += f'<rect x="0" y="{my+mh+80}" width="{W}" height="6" fill="#c4a97f"/>'
b += f'<g filter="url(#sh)"><circle cx="{hx}" cy="{hy}" r="1" fill="none"/></g>'
b += head(hx, hy, hs1, 'idle')
b += motion_lines(hx, hy - 20, hs1)
b += text(hx - 70, hy - 60, 'にゅっ！', 34, '#c98a00', 900, 'end', extra='transform="rotate(-8 %f %f)"' % (hx - 70, hy - 60))
b += monitor(mx, my, mw, mh, msg='トマトを中央の台に置いて、AIに渡しましょう', flash=True)
b += person_back(230, 830, 1.2)
# callouts
b += callout(hx - 20, hy - 60, 1180, 110, 'ガイドAIの「体」', sub='棒の先に貼った紙の顔と帽子（画面のマスコットと同じ絵）')
b += callout(hx + 30, hy + 10, 1180, 210, '顔だけがモニター上端から出る', sub='顔の中心が上端から約35 mm 上。棒の先だけが見える')
b += callout(mx + 260, my + 55, 270, 150, 'アドバイス枠（文字）', 'end', sub='内容・時刻は全条件で共通')
b += callout(mx + mw - 70, my + 75, 1180, 370, '画面のマスコット', sub='ロボットと同じキャラクター')
b += callout(mx + mw - 210, my + 300, 1180, 470, 'teammate AI（ピンク）', sub='高精度／低精度')
b += callout(mx + 255, my + 310, 270, 470, '参加者（青）', 'end')
b += f'<g transform="translate(1180,620)">' + f'<rect width="300" height="150" rx="12" fill="#fff" stroke="{LINE}" stroke-width="2" filter="url(#sh)"/>' + \
     text(16, 30, '低 salience 条件では', 16, INK, 800) + lines(16, 58, ['同じ時刻に同じ文が出るが、', 'ロボットは裏に隠れたまま。', '設置・事前の説明は両条件で同じ。'], 14.5, MUTED) + '</g>'
write('fig1_concept.svg', W, H, b, 'イメージ図')

# ================================================================== fig2 システム構成図（簡単版）
W, H = 1440, 700
b = title_block('システム構成図（簡単版）', 'ブラウザのゲームから USB で Arduino に1行送るだけ。Arduino がサーボを回し、棒の先の紙の顔が上下する。破線＝必要なときだけ。')
b += f'<rect x="32" y="100" width="560" height="520" rx="16" fill="#eef3fb" stroke="#b9cbe6" stroke-width="2"/>'
b += text(52, 134, 'PC（実験用）— ブラウザ Chrome / Edge', 18, '#2a5a9a', 800)
b += box(60, 155, 504, 80, 'ゲーム本体  src/game.js', ['R-1「信頼の分かれ道」と teammate AI'])
b += box(60, 255, 504, 92, 'ポップ予定表（新規）', ['試行ごとに作る。t = 20, 45, 70 秒 ±3 秒', 'teammate AI の能力条件とは独立'], fill='#fff8e6', stroke='#ecd08a')
b += box(60, 367, 240, 110, 'ガイドAI', ['src/advisor.js', '→ アドバイス枠に文字'])
b += box(324, 367, 240, 110, 'ロボット制御（新規）', ['src/robot.js', 'Web Serial で1行送る'], fill='#fff8e6', stroke='#ecd08a')
b += box(60, 497, 504, 100, 'ログ  g.log', ['送った時刻・Arduino が受け取った時刻', '低条件では送らずに pop_suppressed を記録'])
b += arrow([(312, 235), (312, 255)])
b += arrow([(180, 347), (180, 367)]); b += arrow([(444, 347), (444, 367)])
b += arrow([(300, 422), (324, 422)], marker='arrM', color=MUTED)
b += text(270, 415, '同時', 12, MUTED, 700)
b += arrow([(444, 477), (444, 497)])
b += arrow([(564, 422), (690, 422)], color=BLUE, width=4, marker='arrB', both=True)
b += text(627, 400, 'USB', 16, BLUE, 800, 'middle')
b += lines(627, 455, ['送る：P1,3000', '返す：A1,12345'], 12.5, MUTED, anchor='middle')
b += box(690, 300, 320, 250, 'Arduino Uno', ['1行の指令を受け取る', '受け取った時刻をすぐ返す（ack）', 'サーボを上げる → 3秒 → ゆっくり下げる', '止まったら信号を切る（静かにする）', '', 'プログラム：arduino/hyokkori/'], fill='#fff', stroke='#9fd3d6')
b += box(1090, 130, 310, 100, 'サーボ RB90', ['茶→GND・赤→5V・黄→~9（9番ピン）'], size=13.5, tsize=16)
b += box(1090, 290, 310, 140, '機構（レバー → リンク → 棒）', ['サーボが180°回ると、', 'パイプの中の棒が 100 mm 上下する'], size=13.5, tsize=16)
b += box(1090, 490, 310, 110, '紙の顔（ガイドAIの体）', ['画面のマスコットと同じ絵を印刷', '棒の先に貼る'], size=13.5, tsize=16, fill='#fff8e6', stroke='#ecd08a')
b += arrow([(1010, 360), (1050, 360), (1050, 180), (1090, 180)])
b += text(1056, 270, '信号', 12, MUTED, 700)
b += arrow([(1245, 230), (1245, 290)]); b += arrow([(1245, 430), (1245, 490)])
b += box(690, 580, 320, 80, '5V ACアダプター（任意）', ['サーボの動きが不安定なときだけ'], dash=True, size=13, tsize=15)
b += arrow([(1010, 620), (1060, 620), (1060, 200), (1090, 200)], color=RED, dash=True, marker='arrR')
write('fig2_system.svg', W, H, b, 'システム構成図')

# ================================================================== fig3 機構図（簡単版：パイプ＋棒＋サーボのクランク）
W, H = 1780, 1120
S = 2.0                          # 背面図: 1 mm = 2 px
TOP = 330
PX = 520                         # 棒の中心
C = TOP + 265 * S                # サーボの軸
LEV, LNK, STK = 50, 125, 100     # レバー・リンク・棒（mm）
b = title_block('機構図（簡単版）：サーボのレバーで、パイプの中の棒を押し上げる',
                '左：モニターの裏から見た図（1 mm = 2 px）。右：参加者から見た正面図（1 mm = 1 px）。サーボが180°回ると棒が 2×50 = 100 mm 上下する。')
# モニター背面
b += f'<rect x="40" y="{TOP}" width="760" height="{H-30-TOP}" fill="#3a3d45"/>'
b += text(56, TOP + 30, 'モニターの背面', 15, '#c9ced8', 700)
b += f'<line x1="20" y1="{TOP}" x2="820" y2="{TOP}" stroke="{INK}" stroke-width="2"/>' + text(24, TOP - 10, 'モニター上端', 14, INK, 700)
# 取り付け板
b += f'<rect x="{PX-80*S}" y="{TOP+6*S}" width="{140*S}" height="{(265+75-6)*S}" rx="8" fill="#d7c29f" stroke="#a88f63" stroke-width="2"/>'
hs = S * HS
def stick(dy, ghost=False):
    op = ' opacity="0.38"' if ghost else ''
    top_ = TOP - 10 * S + dy * S
    g = f'<g{op}><rect x="{PX-4*S}" y="{top_}" width="{8*S}" height="{STK*S}" rx="4" fill="#d9a865" stroke="#a87a3a"/>'
    g += head(PX, TOP - 35 * S + dy * S, hs, 'idle', neck=False) + '</g>'
    return g
b += stick(100, ghost=True)
b += stick(0)
# パイプ（半透明）と結束バンド
b += f'<rect x="{PX-9*S}" y="{TOP+10*S}" width="{18*S}" height="{180*S}" rx="5" fill="#e7ebf0" fill-opacity="0.55" stroke="#8d96a3" stroke-width="2"/>'
for yy in (TOP + 30 * S, TOP + 170 * S):
    b += f'<rect x="{PX-14*S}" y="{yy}" width="{28*S}" height="{5*S}" rx="3" fill="#2b2b2b"/>'
# サーボ・レバー・リンク
def crank(theta_deg, style):
    """theta: 0=上向き, 180=下向き（反時計回りに回る）"""
    t = math.radians(theta_deg)
    tip = (PX - LEV * S * math.sin(t), C - LEV * S * math.cos(t))
    dx = tip[0] - PX
    sy = tip[1] - math.sqrt((LNK * S) ** 2 - dx ** 2)      # 棒の下端
    if style == 'ghost':
        a = ' opacity="0.38"'; d = ''
    elif style == 'dot':
        a = ''; d = ' stroke-dasharray="6 5"'
    else:
        a = ''; d = ''
    g = f'<g{a}>'
    g += f'<line x1="{PX}" y1="{C}" x2="{tip[0]:.1f}" y2="{tip[1]:.1f}" stroke="#f4f4f4" stroke-width="{7*S}" stroke-linecap="round"{d}/>'
    g += f'<line x1="{PX}" y1="{C}" x2="{tip[0]:.1f}" y2="{tip[1]:.1f}" stroke="#8a8f99" stroke-width="2" stroke-linecap="round"{d}/>'
    g += f'<line x1="{tip[0]:.1f}" y1="{tip[1]:.1f}" x2="{PX}" y2="{sy:.1f}" stroke="#c98a00" stroke-width="{2.2*S}" stroke-linecap="round"{d}/>'
    g += f'<circle cx="{tip[0]:.1f}" cy="{tip[1]:.1f}" r="5" fill="#555"/><circle cx="{PX}" cy="{sy:.1f}" r="5" fill="#555"/>'
    return g + '</g>', tip, sy
# サーボ本体
b += f'<rect x="{PX-10.5*S}" y="{C-1.5*S}" width="{32*S}" height="{3*S}" rx="2" fill="#1f4f9a"/>'
b += f'<rect x="{PX-6*S}" y="{C-6.25*S}" width="{23*S}" height="{12.5*S}" rx="3" fill="#2f6fd0" fill-opacity="0.85" stroke="#1f4f9a"/>'
b += text(PX + 11.5 * S, C + 4, 'RB90', 11, '#fff', 800, 'middle')
g0, tip0, sy0 = crank(180, 'ghost'); b += g0
g1, tip1, sy1 = crank(90, 'dot'); b += g1
g2, tip2, sy2 = crank(0, 'solid'); b += g2
b += f'<circle cx="{PX}" cy="{C}" r="{4*S}" fill="#fff" stroke="#333" stroke-width="2"/>'
# 回転の矢印
r = LEV * S + 26
b += f'<path d="M{PX-8},{C-r} A{r},{r} 0 0 0 {PX-8},{C+r}" fill="none" stroke="#c98a00" stroke-width="3" marker-start="url(#arrY)" stroke-dasharray="2 0"/>'
b += text(PX - 80 * S - 8, C - 6, '180°', 18, '#ffd36b', 800, 'end')
b += text(PX - 80 * S - 8, C + 16, '上げ 約0.3秒', 13, '#ffd36b', 700, 'end')
b += text(PX - 80 * S - 8, C + 34, '下げ 約1秒', 13, '#ffd36b', 700, 'end')
# 上下の寸法
AX = PX - 95 * S
hc_out, hc_hid = TOP - 35 * S, TOP + 65 * S
b += f'<line x1="{AX}" y1="{hc_hid}" x2="{AX}" y2="{hc_out+6}" stroke="#c98a00" stroke-width="4" marker-end="url(#arrY)"/>'
b += f'<line x1="{AX-12}" y1="{hc_hid}" x2="{AX+12}" y2="{hc_hid}" stroke="#c98a00" stroke-width="2"/>'
b += text(AX - 10, (hc_hid + hc_out) / 2 + 60, '100 mm', 17, '#ffd36b', 800, 'end')
b += f'<line x1="{PX+40}" y1="{hc_out}" x2="{PX+80}" y2="{hc_out}" stroke="{MUTED}" stroke-dasharray="3 3"/>'
b += f'<line x1="{PX+70}" y1="{TOP}" x2="{PX+70}" y2="{hc_out}" stroke="{INK}" stroke-width="1.5" marker-start="url(#arrI)" marker-end="url(#arrI)"/>'
b += text(PX + 78, (TOP + hc_out) / 2 + 5, '≈35', 15, INK, 800)
# 説明
LX = 860
b += callout(PX + 10, hc_out - 70, LX, 130, '紙の帽子', sub='白い厚紙を切って貼る（高さ約30 mm）')
b += callout(PX + 30, hc_out, LX, 200, '紙の顔 φ50 mm', sub='画面のマスコットの絵を印刷し、厚紙に貼る')
b += callout(PX + 4 * S, TOP + 50 * S, LX, 300, '棒：木の丸棒 φ8 mm・長さ100 mm', sub='先端に顔を両面テープで貼る')
b += callout(PX + 9 * S, TOP + 95 * S, LX, 400, 'ガイド：塩ビパイプ（内径13 mm）180 mm', sub='棒がまっすぐ上下するための筒')
b += callout(PX + 14 * S, TOP + 32 * S, LX, 490, '結束バンド（またはパイプ用クリップ）', sub='パイプを取り付け板に固定')
b += callout(PX + 60 * S, TOP + 200 * S, LX, 580, '取り付け板（MDF・プラ板など）', sub='モニター背面に両面テープかVESAネジで付ける')
b += callout(tip2[0] + 10, (tip2[1] + sy2) / 2, LX, 690, 'リンク：プラ板・針金 125 mm', sub='両端は小ネジかピンで回るように留める')
b += callout(PX + 12, (C + tip2[1]) / 2, LX, 790, 'レバー：長さ50 mm', sub='サーボの腕（ホーン）に接着かネジ止め')
b += callout(PX + 17 * S, C + 6, LX, 890, 'サーボ RB90', sub='板にネジか両面テープで固定')
b += lines(LX, 970, ['実線＝顔が出た位置（レバーが真上）', '点線＝途中（レバーが横）', '薄い色＝隠れた位置（レバーが真下）', '　帽子の先が上端より約10 mm 下で、見えない'], 13.5, MUTED)
DV = 1160
b += f'<line x1="{DV}" y1="100" x2="{DV}" y2="{H-30}" stroke="{LINE}" stroke-width="2"/>'
# ---------------- 正面図（1 mm = 1 px）
fx, fy, fw, fh = 1200, 420, 540, 320
b += text(DV + 40, 130, '正面図（参加者から見た位置）', 19, INK, 800)
cx_, cy_ = fx + fw - 80, fy - 35
b += head(cx_, cy_, HS, 'idle')
b += monitor(fx, fy, fw, fh, msg='（アドバイスの文）')
hy_ = cy_ + 100
b += f'<circle cx="{cx_}" cy="{hy_}" r="{38*HS}" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="4 3" opacity="0.9"/>'
b += f'<line x1="{cx_-40}" y1="{hy_}" x2="{cx_-40}" y2="{cy_+4}" stroke="#c98a00" stroke-width="3.5" marker-end="url(#arrY)"/>'
b += f'<line x1="{cx_}" y1="{fy+fh}" x2="{cx_}" y2="{fy+fh+30}" stroke="{MUTED}" stroke-dasharray="3 3"/>'
b += f'<line x1="{cx_}" y1="{fy+fh+20}" x2="{fx+fw}" y2="{fy+fh+20}" stroke="{INK}" stroke-width="1.5" marker-start="url(#arrI)" marker-end="url(#arrI)"/>'
b += text((cx_ + fx + fw) / 2, fy + fh + 42, '80', 15, INK, 800, 'middle')
b += callout(cx_ - 22, cy_ - 8, fx + 300, fy - 170, '顔と棒の先だけが上端から出る', 'end', sub='それ以外は常にモニターの後ろ')
b += callout(fx + 330, fy + 30, fx + 300, fy - 90, 'アドバイス枠のすぐ上（右上）', 'end', sub='視線の移動を小さくするため')
b += lines(fx, fy + fh + 80, ['白い破線＝隠れた位置（モニターの裏）。そこから真上へ 100 mm 出る。',
                               '想定モニター：24インチ。27インチでも位置（右から80 mm・上に35 mm）は同じ。',
                               '紙の顔なので表情は変わらない（毎回まったく同じ見え方になる）。',
                               '顔の見かけの大きさ：600 mm 先で約4.8°。'], 13.5, MUTED)
write('fig3_mechanism.svg', W, H, b, '機構図')

# ================================================================== fig4 配線図と部品のイメージ（簡単版）
W = 1400
b = title_block('配線図と部品のイメージ（簡単版）', '線は3本だけ（5V・GND・信号）。各部品の箱に見た目のイメージを描いた（色・形は実物と異なる場合がある）。')
IH = 120

def ic_laptop(cx):
    return (f'<rect x="{cx-72}" y="6" width="144" height="88" rx="6" fill="#2b2e36"/>'
            f'<rect x="{cx-64}" y="13" width="128" height="72" fill="#f5f0e8"/>'
            f'<rect x="{cx-58}" y="18" width="100" height="12" rx="2" fill="#fff" stroke="#e0b440"/>'
            f'<rect x="{cx-58}" y="35" width="116" height="44" fill="#9b7a58"/><rect x="{cx-52}" y="40" width="104" height="34" fill="#efe3cc"/>'
            f'<circle cx="{cx-30}" cy="57" r="5" fill="#4ea3ff"/><circle cx="{cx+25}" cy="57" r="5" fill="#ff5fb0"/>'
            f'<path d="M{cx-86},96 L{cx+86},96 L{cx+98},110 L{cx-98},110 Z" fill="#9aa0ab"/>')

def ic_uno(cx):
    o = f'<rect x="{cx-110}" y="8" width="220" height="104" rx="6" fill="#00878f" stroke="#005f65" stroke-width="1.5"/>'
    o += f'<rect x="{cx-124}" y="20" width="34" height="30" rx="2" fill="#c9ccd2" stroke="#888"/>'
    o += f'<rect x="{cx-120}" y="72" width="28" height="26" rx="3" fill="#1b1b1b"/>'
    for i in range(18):
        o += f'<rect x="{cx-70+i*9.5}" y="13" width="6" height="8" fill="#1b1b1b"/>'
    for i in range(14):
        o += f'<rect x="{cx-40+i*9.5}" y="99" width="6" height="8" fill="#1b1b1b"/>'
    o += f'<rect x="{cx-30}" y="60" width="110" height="20" rx="2" fill="#1b1b1b"/>'
    o += text(cx - 50, 50, 'UNO', 20, '#e8fbfc', 900, 'middle')
    return o

def ic_sg90(cx):
    o = f'<rect x="{cx-86}" y="48" width="104" height="8" rx="2" fill="#1f4f9a"/>'
    o += f'<rect x="{cx-70}" y="30" width="72" height="56" rx="4" fill="#3b82f6" fill-opacity="0.8" stroke="#1f4f9a"/>'
    o += f'<circle cx="{cx-48}" cy="30" r="10" fill="#e8e8e8" stroke="#999"/>'
    o += f'<path d="M{cx-48},22 L{cx-48},-2" stroke="#f4f4f4" stroke-width="9" stroke-linecap="round"/><path d="M{cx-48},22 L{cx-48},-2" stroke="#999" stroke-width="1" stroke-linecap="round"/>'
    o += text(cx - 34, 66, 'RB90', 13, '#fff', 800, 'middle')
    for k, col in enumerate(('#7a4a2a', '#d62828', '#e0b000')):
        o += f'<path d="M{cx+2},{70+k*4} C{cx+40},{70+k*4} {cx+50},{96+k*4} {cx+92},{96+k*4}" fill="none" stroke="{col}" stroke-width="3"/>'
    o += f'<rect x="{cx+90}" y="92" width="18" height="16" rx="2" fill="#222"/>'
    o += text(cx + 60, 32, '9g クラスの小型サーボ', 11, MUTED, 400, 'middle')
    return o

def ic_adapter(cx):
    o = f'<rect x="{cx-110}" y="30" width="80" height="60" rx="8" fill="#f4f4f4" stroke="#aaa" stroke-width="1.5"/>'
    o += f'<rect x="{cx-126}" y="46" width="16" height="6" fill="#bbb"/><rect x="{cx-126}" y="66" width="16" height="6" fill="#bbb"/>'
    o += text(cx - 70, 66, '9V', 13, '#666', 800, 'middle')
    o += f'<path d="M{cx-30},60 C{cx},60 {cx},60 {cx+30},60" stroke="#333" stroke-width="4" fill="none"/>'
    o += f'<rect x="{cx+30}" y="52" width="30" height="16" rx="3" fill="#222"/><rect x="{cx+58}" y="56" width="10" height="8" fill="#999"/>' + text(cx + 47, 88, 'DCプラグ', 10.5, MUTED, 700, 'middle')
    o += f'<rect x="{cx+80}" y="40" width="20" height="34" rx="4" fill="#2b2b2b"/><rect x="{cx+80}" y="40" width="20" height="8" fill="#888"/>'
    o += text(cx + 90, 92, '470µF', 10.5, MUTED, 700, 'middle')
    return o

def ic_pipe(cx):
    o = f'<rect x="{cx-90}" y="44" width="180" height="30" fill="#dfe3e8" stroke="#8d96a3"/>'
    o += f'<ellipse cx="{cx-90}" cy="59" rx="7" ry="15" fill="#c4cad3" stroke="#8d96a3"/><ellipse cx="{cx+90}" cy="59" rx="7" ry="15" fill="#f2f4f7" stroke="#8d96a3"/><ellipse cx="{cx+90}" cy="59" rx="4" ry="9" fill="#9aa2ad"/>'
    o += f'<rect x="{cx-40}" y="40" width="8" height="38" rx="2" fill="#2b2b2b"/><rect x="{cx+30}" y="40" width="8" height="38" rx="2" fill="#2b2b2b"/>'
    o += text(cx, 100, '塩ビパイプ＋結束バンド', 11, MUTED, 700, 'middle')
    return o

def ic_dowel(cx):
    o = f'<rect x="{cx-95}" y="52" width="190" height="14" rx="7" fill="#d9a865" stroke="#a87a3a"/>'
    o += text(cx, 92, '木の丸棒 φ8 mm（100 mm に切る）', 11, MUTED, 700, 'middle')
    return o

def ic_face(cx):
    o = head(cx - 40, 76, 0.62, 'idle', neck=False)
    o += f'<rect x="{cx+18}" y="24" width="72" height="72" fill="#fff" stroke="#ccc"/>'
    o += head(cx + 54, 72, 0.42, 'idle', neck=False)
    o += text(cx + 54, 112, '印刷して切り抜く', 10.5, MUTED, 700, 'middle')
    return o

def ic_lever(cx):
    o = f'<rect x="{cx-90}" y="44" width="90" height="14" rx="7" fill="#f4f4f4" stroke="#8a8f99"/>'
    o += ''.join(f'<circle cx="{cx-80+i*14}" cy="51" r="2.5" fill="#8a8f99"/>' for i in range(6))
    o += f'<path d="M{cx+10},80 L{cx+90},40" stroke="#c98a00" stroke-width="5" stroke-linecap="round"/>'
    o += f'<circle cx="{cx+10}" cy="80" r="4" fill="#555"/><circle cx="{cx+90}" cy="40" r="4" fill="#555"/>'
    o += text(cx - 45, 86, 'レバー 50 mm', 11, MUTED, 700, 'middle') + text(cx + 55, 100, 'リンク 125 mm', 11, MUTED, 700, 'middle')
    return o

def ic_plate(cx):
    o = f'<rect x="{cx-95}" y="20" width="120" height="86" rx="4" fill="#d7c29f" stroke="#a88f63"/>'
    o += f'<rect x="{cx+40}" y="30" width="50" height="22" rx="2" fill="#f2f2f2" stroke="#c4c4c4"/><rect x="{cx+40}" y="60" width="50" height="22" rx="2" fill="#f2f2f2" stroke="#c4c4c4"/>'
    o += text(cx + 65, 100, '両面テープ', 10.5, MUTED, 700, 'middle')
    o += text(cx - 35, 66, '取り付け板', 11, '#6b5532', 700, 'middle')
    return o

def chip2(x, y, w, ttl, sub, icon, pins_l=(), pins_r=(), fill='#fff', stroke='#8b93a5', ih=IH, dash=False):
    n = max(len(pins_l), len(pins_r))
    h = 56 + ih + 18 + n * 34
    d = ' stroke-dasharray="7 5"' if dash else ''
    o = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{fill}" stroke="{stroke}" stroke-width="2"{d} filter="url(#sh)"/>'
    o += text(x + w / 2, y + 28, ttl, 16, INK, 800, 'middle')
    o += text(x + w / 2, y + 47, sub, 12.5, MUTED, 400, 'middle')
    o += f'<rect x="{x+10}" y="{y+56}" width="{w-20}" height="{ih}" rx="8" fill="#f6f3ec"/>'
    o += f'<g transform="translate({x},{y+56})">{icon(w/2)}</g>'
    pins = {}
    for i, p in enumerate(pins_l):
        py = y + 56 + ih + 30 + i * 34
        o += f'<rect x="{x-8}" y="{py-6}" width="12" height="12" fill="#c9ced8"/>' + text(x + 12, py + 5, p, 13.5, INK)
        pins[p] = (x - 8, py)
    for i, p in enumerate(pins_r):
        py = y + 56 + ih + 30 + i * 34
        o += f'<rect x="{x+w-4}" y="{py-6}" width="12" height="12" fill="#c9ced8"/>' + text(x + w - 12, py + 5, p, 13.5, INK, 400, 'end')
        pins[p] = (x + w + 8, py)
    return o, pins, y + h

def wire(pts, col, w=3, dash=False):
    d = ' stroke-dasharray="7 5"' if dash else ''
    p = ' '.join(f'{a},{c}' for a, c in pts)
    return f'<polyline points="{p}" fill="none" stroke="{col}" stroke-width="{w}" stroke-linejoin="round"{d}/>' + ''.join(f'<circle cx="{pts[i][0]}" cy="{pts[i][1]}" r="4" fill="{col}"/>' for i in (0, -1))

s, pc, _ = chip2(60, 110, 300, 'PC', 'ブラウザでゲームを動かす（Web Serial）', ic_laptop, [], ['USB'])
b += s
s, uno, ub = chip2(500, 110, 340, 'Arduino Uno', '手持ち', ic_uno, ['USB'], ['5V', 'GND', '~9（9番ピン）'])
b += s
s, sv, _ = chip2(1000, 110, 340, 'サーボ RB90', '手持ちの小型サーボ（茶・赤・黄の線）', ic_sg90, ['赤（5V）', '茶（GND）', '黄（信号）'])
b += s
s, ad, adb = chip2(500, ub + 50, 340, '9V ACアダプター（任意）', 'Arduino の丸い DC ジャックへ（USB と併用）', ic_adapter, [], [], dash=True)
b += s
b += wire([pc['USB'], uno['USB']], BLUE, 4)
b += text((pc['USB'][0] + uno['USB'][0]) / 2, pc['USB'][1] - 10, 'USBケーブル', 12, BLUE, 700, 'middle')
b += wire([uno['5V'], sv['赤（5V）']], RED, 4)
b += wire([uno['GND'], sv['茶（GND）']], '#7a4a2a', 4)
b += wire([uno['~9（9番ピン）'], sv['黄（信号）']], '#e0b000', 4)
b += text((uno['5V'][0] + sv['赤（5V）'][0]) / 2, uno['5V'][1] - 14, 'ジャンパー線3本でつなぐだけ', 13, INK, 700, 'middle')
b += f'<line x1="670" y1="{ub + 50}" x2="670" y2="{ub + 4}" stroke="{RED}" stroke-width="2.5" stroke-dasharray="7 5" marker-end="url(#arrR)"/>'
b += text(684, ub + 32, 'DC ジャック（中心プラス・7〜12V）', 12.5, RED, 700)
b += lines(880, ub + 110, ['サーボが動くと Arduino がリセットされるとき：', '① まず 470µF のコンデンサを 5V と GND の間に挿す', '　（長い足を 5V 側に）', '② それでもだめなら 9V アダプターを DC ジャックへ', '　（USB は挿したまま。5V のアダプターは使えない）'], 13, MUTED)
MY = adb + 70
b += f'<line x1="32" y1="{MY-24}" x2="{W-32}" y2="{MY-24}" stroke="{LINE}" stroke-width="2"/>'
b += text(32, MY + 6, '配線しない部品（顔を上下させる仕組み）', 19, INK, 800)
cards = [('ガイドのパイプ', '塩ビパイプ 内径13 mm・180 mm', ic_pipe),
         ('棒', '木の丸棒 φ8 mm', ic_dowel),
         ('紙の顔と帽子', '画面のマスコットを φ50 mm で印刷', ic_face),
         ('レバーとリンク', 'プラ板・アイスの棒・針金など', ic_lever),
         ('取り付け板と固定具', 'MDF／プラ板・両面テープ・小ネジ', ic_plate)]
cw = (W - 64 - 4 * 16) / 5
for i, (t, sb, ic) in enumerate(cards):
    s, _, cb = chip2(32 + i * (cw + 16), MY + 30, cw, t, sb, ic)
    b += s
H = cb + 80
ly = H - 36
leg = [(BLUE, 'USB'), (RED, '5V（サーボの電源）'), ('#7a4a2a', 'GND'), ('#e0b000', '信号（9番ピン）'), (INK, '破線＝任意')]
x = 40
for col, lab in leg:
    dsh = ' stroke-dasharray="7 5"' if '破線' in lab else ''
    b += f'<line x1="{x}" y1="{ly}" x2="{x+36}" y2="{ly}" stroke="{col}" stroke-width="4"{dsh}/>' + text(x + 44, ly + 5, lab, 13.5, MUTED)
    x += 70 + len(lab) * 14
write('fig4_wiring.svg', W, H, b, '配線図と部品のイメージ')

# ================================================================== fig5 絵コンテ
PW, PH = 410, 330
cols, rows = 4, 2
W, H = 60 + cols * (PW + 24), 120 + rows * (PH + 120)
b = title_block('絵コンテ：1回のポップ（高 salience 条件）と、同じ場面の低 salience 条件', '各コマの下に、時刻・ロボットの動き・ねらいを書いた。助言の文と時刻は両条件で共通。ロボットは見やすさのため実寸の1.5倍で描いている。')
def panel(i, cap1, cap2, robot=None, msg='', flash=False, extra='', handoff=False, look=False, tag=None, tagcol=YEL):
    c, r_ = i % cols, i // cols
    x0, y0 = 32 + c * (PW + 24), 100 + r_ * (PH + 120)
    o = f'<g transform="translate({x0},{y0})">'
    o += f'<clipPath id="cp{i}"><rect width="{PW}" height="{PH}" rx="12"/></clipPath>'
    o += f'<g clip-path="url(#cp{i})"><rect width="{PW}" height="{PH}" fill="#f8f4ec"/>'
    o += f'<rect y="{PH-60}" width="{PW}" height="60" fill="#d8c19c"/>'
    mx_, my_, mw_, mh_ = 70, 110, 280, 158
    sc = mw_ / 540 * 1.5   # 見やすさのため、ロボットは実寸の1.5倍で描く
    if robot is not None:
        ry, ex_, tilt = robot
        rcx = mx_ + mw_ - 80 * mw_ / 540
        if ex_ == 'call':
            o += f'<ellipse cx="{rcx}" cy="{my_-ry*sc}" rx="{55*sc}" ry="{50*sc}" fill="{YEL}" opacity="0.35" filter="url(#glow)"/>'
        o += head(rcx, my_ - ry * sc, sc * HS, ex_, tilt=tilt)
    o += monitor(mx_, my_, mw_, mh_, msg=msg, flash=flash, handoff=handoff)
    o += extra
    o += person_back(95, PH - 18, 0.5)
    if look:
        o += f'<path d="M110,{PH-50} Q200,120 {mx_+mw_-80*sc-14},{my_-40*sc}" fill="none" stroke="{BLUE}" stroke-width="2" stroke-dasharray="5 4" marker-end="url(#arrB)"/>'
    o += '</g>'
    o += f'<rect width="{PW}" height="{PH}" rx="12" fill="none" stroke="#bcae95" stroke-width="2"/>'
    o += f'<circle cx="26" cy="26" r="17" fill="{INK}"/>' + text(26, 32, str(i + 1), 17, '#fff', 800, 'middle')
    if tag:
        o += f'<rect x="{PW-12-len(tag)*15-16}" y="12" width="{len(tag)*15+16}" height="28" rx="14" fill="{tagcol}"/>' + text(PW - 12 - (len(tag) * 15 + 16) / 2, 31, tag, 14, '#fff' if tagcol != YEL else INK, 800, 'middle')
    o += text(0, PH + 30, cap1, 16.5, INK, 800)
    o += lines(0, PH + 56, cap2, 13.5, MUTED, 1.45)
    o += '</g>'
    return o
HIDE = -80   # 隠れ位置（上端より下, mm）
OUTY = 35
MSG = 'トマトを中央の台に置いてAIに渡そう'
b += panel(0, '① 実験前の説明（両条件共通）', ['「画面の裏に、ガイドAIの体があります。', '　動くことがあります」と伝え、一度だけ見せる。', '→ 条件間で期待をそろえる'],
           robot=(OUTY, 'idle', 0), tag='説明', tagcol=MUTED,
           extra=f'<g transform="translate(382,215)"><circle r="14" fill="#6b5a4b"/><path d="M-24,55 C-22,28 -14,16 0,16 C14,16 22,28 24,55 Z" fill="#8b7462"/></g>' + text(382, 192, '実験者', 12, MUTED, 700, 'middle'))
b += panel(1, '② 通常プレイ（t = 0〜20秒）', ['ロボットは裏に隠れていて見えない。', '予定時刻以外の助言は、文字だけで出る。'], robot=(HIDE, 'idle', 0), msg='レタスを切りましょう')
b += panel(2, '③ 予定時刻 t ≈ 20秒：助言が更新', ['アドバイス枠の文が変わる（両条件共通）。', '同じフレームで PC → Arduino へ指令を送る。'], robot=(HIDE, 'idle', 0), msg=MSG, flash=True, tag='0 ms')
b += panel(3, '④「にゅっ」：真下からせり上がる（0.3〜0.5秒）', ['顔は傾かず、まっすぐ上へ平行移動する。', '顔の中心が上端から約35 mm まで上がる。', '止まったらサーボの信号を切り、音を抑える。'], robot=(OUTY * 0.75, 'idle', 0), msg=MSG, flash=True, tag='〜0.4 秒',
           extra=motion_lines(70 + 280 - 80 * 280 / 540, 110 - OUTY * 0.75 * 280 / 540 * 1.5 - 8, 280 / 540 * 1.5 * HS) + text(272, 88, 'にゅっ！', 22, '#c98a00', 900, 'end'))
b += panel(4, '⑤ 3秒とどまる', ['紙の顔なので表情は変わらない。', '動かない・話さない・文字も出さない。', '→ 毎回まったく同じ見え方になる'], robot=(OUTY, 'idle', 0), msg=MSG, flash=True, tag='0.5〜3.5 秒')
b += panel(5, '⑥ 参加者が気づき、判断する', ['保持は3秒（初期値）。', '参加者は助言を読み、AIに渡すか', '自分で運ぶかを選ぶ（R-1 の依存の選択）。'], robot=(OUTY, 'idle', 0), msg=MSG, handoff=True, look=True, tag='保持 3 秒')
b += panel(6, '⑦ すっと沈む（約1秒）', ['真下へまっすぐ戻る。出るときより遅く、', '目立たせない。下げ終わったら', 'Arduino が時刻をPCへ返す（ログ）。'], robot=(OUTY * 0.25, 'idle', 0), msg=MSG, tag='〜4.5 秒',
           extra=f'<path d="M{70+280-80*280/540+48},{70} l0,22" stroke="{MUTED}" stroke-width="3" stroke-linecap="round" marker-end="url(#arrM)"/>' + text(272, 92, 'すっ…', 20, MUTED, 900, 'end'))
b += panel(7, '⑧ 低 salience 条件の同じ場面', ['同じ時刻に同じ文が出るが、ロボットは動かない。', 'ログには pop_suppressed として残す。', '→ 違いは「目立たせ方」だけ'], robot=(HIDE, 'idle', 0), msg=MSG, tag='低条件', tagcol=BLUE)
write('fig5_storyboard.svg', W, H, b, '絵コンテ')

# ================================================================== fig6 タイミング
W, H = 1440, 1040
b = title_block('タイミング図', '上：90秒の試行1回でのポップ予定表。下：1回のポップの内訳と、測定するタイムスタンプ。')
X0, X1 = 300, 1380
def tx(t): return X0 + (X1 - X0) * t / 90
y = 130
b += text(32, y + 10, '1試行（90秒）', 18, INK, 800)
rows_ = [('ゲーム（R-1）', None), ('アドバイス枠：予定時刻の更新（両条件）', YEL), ('アドバイス枠：それ以外の助言（文字のみ）', '#c3b9a8'), ('ロボット：高 salience', RED), ('ロボット：低 salience', BLUE)]
for i, (lab, col) in enumerate(rows_):
    yy = y + 40 + i * 52
    b += text(X0 - 14, yy + 20, lab, 14.5, INK, 700, 'end')
    b += f'<rect x="{X0}" y="{yy}" width="{X1-X0}" height="30" rx="6" fill="#fff" stroke="{LINE}"/>'
    if i == 0:
        b += f'<rect x="{X0}" y="{yy}" width="{X1-X0}" height="30" rx="6" fill="#e9dfcd"/>' + text((X0 + X1) / 2, yy + 20, 'プレイ（teammate AI 高／低）', 13.5, MUTED, 700, 'middle')
    for k, t in enumerate((20, 45, 70)):
        jit = (1.8, -2.2, 0.9)[k]
        tt = t + jit
        if i == 1:
            b += f'<rect x="{tx(tt)-3}" y="{yy+3}" width="6" height="24" rx="2" fill="{YEL}"/>'
        if i == 3:
            b += f'<rect x="{tx(tt)}" y="{yy+4}" width="{tx(tt+4.5)-tx(tt)}" height="22" rx="4" fill="{RED}" opacity="0.85"/>' + text(tx(tt) + 6, yy + 20, 'pop', 12.5, '#fff', 800)
        if i == 4:
            b += f'<rect x="{tx(tt)}" y="{yy+4}" width="{tx(tt+4.5)-tx(tt)}" height="22" rx="4" fill="none" stroke="{BLUE}" stroke-dasharray="4 3"/>' + text(tx(tt) + 6, yy + 20, '記録のみ', 12, BLUE, 700)
        if i == 0:
            b += f'<line x1="{tx(t)}" y1="{y+30}" x2="{tx(t)}" y2="{y+40+5*52}" stroke="{MUTED}" stroke-dasharray="2 4"/>'
            b += f'<rect x="{tx(t-3)}" y="{y+40+5*52-6}" width="{tx(t+3)-tx(t-3)}" height="6" fill="{YEL}" opacity="0.5"/>'
    if i == 2:
        for t in (8, 13, 31, 38, 55, 61, 79, 85):
            b += f'<rect x="{tx(t)-2}" y="{yy+6}" width="4" height="18" rx="2" fill="#c3b9a8"/>'
ya = y + 40 + 5 * 52 + 20
for t in range(0, 91, 10):
    b += f'<line x1="{tx(t)}" y1="{ya-14}" x2="{tx(t)}" y2="{ya-6}" stroke="{INK}"/>' + text(tx(t), ya + 10, f'{t}', 13, MUTED, 400, 'middle')
b += text(X1 + 14, ya + 10, '秒', 13, MUTED)
b += text(X0, ya + 34, '黄色の帯＝予定時刻 20・45・70 秒の ±3 秒（参加者ごとにシードで固定）。teammate AI の能力条件とは独立。', 13.5, MUTED)
# 下段：1回の内訳
y2 = ya + 90
b += f'<line x1="32" y1="{y2-30}" x2="{W-32}" y2="{y2-30}" stroke="{LINE}" stroke-width="2"/>'
b += text(32, y2 + 10, '1回のポップ（ミリ秒）', 18, INK, 800)
Z0, Z1 = 300, 1380; TMAX = 5000
def zx(ms): return Z0 + (Z1 - Z0) * ms / TMAX
seg = [('画面：アドバイス枠の更新', 0, 5000, YEL, '新しい文を表示（そのまま残る）'),
       ('PC → Arduino 指令', 0, 30, INK, ''),
       ('Arduino：受信して ack を返す', 0, 20, '#c98a00', '数 ms〜十数 ms（事前に測る）'),
       ('サーボ：上げる', 20, 370, RED, '約0.3〜0.4 秒（9g サーボは 60°あたり約0.1秒が多い。RB90 は実測）'),
       ('保持（紙の顔はそのまま）', 370, 3370, '#f08a8a', '3.0 秒（指令で変えられる）'),
       ('サーボ：ゆっくり下げる', 3370, 4370, '#9aa0ab', '約1秒（角度を少しずつ変える）')]
for i, (lab, a, z, col, note) in enumerate(seg):
    yy = y2 + 40 + i * 48
    b += text(Z0 - 14, yy + 19, lab, 14.5, INK, 700, 'end')
    b += f'<rect x="{Z0}" y="{yy}" width="{Z1-Z0}" height="28" rx="6" fill="#fff" stroke="{LINE}"/>'
    wv = max(zx(z) - zx(a), 6)
    b += f'<rect x="{zx(a)}" y="{yy+3}" width="{wv}" height="22" rx="4" fill="{col}" opacity="0.9"/>'
    if note:
        nx = zx(a) + wv + 8 if (zx(a) + wv) < Z1 - 260 else zx(a) + 10
        b += text(nx, yy + 19, note, 13, INK if nx > zx(a) + wv else '#fff', 700)
yz = y2 + 40 + len(seg) * 48 + 14
for ms in range(0, 5001, 500):
    b += f'<line x1="{zx(ms)}" y1="{yz-8}" x2="{zx(ms)}" y2="{yz}" stroke="{INK}"/>' + text(zx(ms), yz + 16, f'{ms}', 12.5, MUTED, 400, 'middle')
# timestamps
ts = [(0, 'send'), (12, 'ack'), (370, 'up'), (4370, 'down')]
for ms, lab in ts:
    b += f'<line x1="{zx(ms)}" y1="{y2+30}" x2="{zx(ms)}" y2="{yz-10}" stroke="{BLUE}" stroke-width="1.5" stroke-dasharray="3 3"/>'
for k, (ms, lab) in enumerate(ts):
    dy = (0, 26, 0, 0)[k]
    b += f'<line x1="{zx(ms)}" y1="{yz+22}" x2="{zx(ms)}" y2="{yz+30+dy}" stroke="{BLUE}" stroke-width="1.2"/>'
    b += f'<rect x="{zx(ms)-4}" y="{yz+28+dy}" width="{len(lab)*9+14}" height="22" rx="11" fill="{BLUE}"/>' + text(zx(ms) + 3, yz + 44 + dy, lab, 12.5, '#fff', 800)
b += text(Z0, yz + 128, '青＝ログに残す時刻（send は PC、ack・up・down は Arduino）。画面表示と顔が出始めるまでのずれは、スマホのスロー撮影で事前に測る。', 13.5, MUTED)
write('fig6_timing.svg', W, H, b, 'タイミング図')
print('ok')
