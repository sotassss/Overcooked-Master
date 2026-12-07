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
HS = 23 / 38   # 頭部の単位→mm（顔の外径 φ46 mm = 半径38単位）
def head(cx, cy, s=1.0, expr='call', tilt=0, neck=True):
    """顔 φ70（半径35）を単位にしたロボット頭部。expr: idle / call / blink"""
    if expr == 'idle':
        eyes = ''.join(f'<ellipse cx="{x}" cy="-6" rx="3.6" ry="4.6" fill="#1c1410"/>' for x in (-11, 11))
    elif expr == 'blink':
        eyes = ''.join(f'<path d="M{x-5},-5 q5,4 10,0" stroke="#1c1410" stroke-width="2.6" fill="none" stroke-linecap="round"/>' for x in (-11, 11))
    else:
        eyes = ''.join(f'<ellipse cx="{x}" cy="-7" rx="5.4" ry="7" fill="#1c1410"/><circle cx="{x+1.8}" cy="-9.5" r="1.9" fill="#fff"/>' for x in (-11, 11))
        eyes += '<path d="M-17,-19 q6,-5 12,0 M5,-19 q6,-5 12,0" stroke="#1c1410" stroke-width="2.2" fill="none" stroke-linecap="round"/>'
    n = f'<rect x="-9" y="30" width="18" height="40" rx="3" fill="#9aa0ab"/>' if neck else ''
    return f'''<g transform="translate({cx},{cy}) rotate({tilt}) scale({s})">
  {n}
  <circle cx="-18" cy="-61" r="15" fill="#fff" stroke="#c9c9c9" stroke-width="1.5"/>
  <circle cx="18" cy="-61" r="15" fill="#fff" stroke="#c9c9c9" stroke-width="1.5"/>
  <circle cx="0" cy="-70" r="19" fill="#fff" stroke="#c9c9c9" stroke-width="1.5"/>
  <rect x="-27" y="-56" width="54" height="20" rx="4" fill="#fff" stroke="#c9c9c9" stroke-width="1.5"/>
  <circle r="38" fill="{DARK}"/>
  <circle r="31" fill="{SKIN}"/>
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
hx, hy = mx + mw - 80 * s1, my - 50 * s1
hs1 = s1 * HS
b = title_block('イメージ図：ひょっこりシェフ（高 salience 条件）',
                '助言が出た瞬間、画面の裏からガイドAIの顔が「にゅっ」と出る。文字の内容は全条件で同じ。ロボットは話さない・書かない。')
b += f'<rect x="0" y="{my+mh+80}" width="{W}" height="{H-my-mh-80}" fill="#d8c19c"/>'
b += f'<rect x="0" y="{my+mh+80}" width="{W}" height="6" fill="#c4a97f"/>'
b += f'<g filter="url(#sh)"><circle cx="{hx}" cy="{hy}" r="1" fill="none"/></g>'
b += f'<ellipse cx="{hx}" cy="{hy-25}" rx="{130*hs1}" ry="{120*hs1}" fill="{YEL}" opacity="0.30" filter="url(#glow)"/>'
b += head(hx, hy, hs1, 'call')
b += motion_lines(hx, hy - 20, hs1)
b += text(hx - 70, hy - 60, 'にゅっ！', 34, '#c98a00', 900, 'end', extra='transform="rotate(-8 %f %f)"' % (hx - 70, hy - 60))
b += monitor(mx, my, mw, mh, msg='トマトを中央の台に置いて、AIに渡しましょう', flash=True)
b += person_back(230, 830, 1.2)
# callouts
b += callout(hx - 20, hy - 60, 1180, 110, 'ガイドAIの「体」', sub='白いコック帽＋丸型LCDの顔（表情だけ動く）')
b += callout(hx + 30, hy + 10, 1180, 210, '顔だけがモニター上端から出る', sub='顔の中心が上端から約50 mm 上。体は見せない')
b += callout(mx + 260, my + 55, 270, 150, 'アドバイス枠（文字）', 'end', sub='内容・時刻は全条件で共通')
b += callout(mx + mw - 70, my + 75, 1180, 370, '画面のマスコット', sub='ロボットと同じキャラクター')
b += callout(mx + mw - 210, my + 300, 1180, 470, 'teammate AI（ピンク）', sub='高精度／低精度')
b += callout(mx + 255, my + 310, 270, 470, '参加者（青）', 'end')
b += f'<g transform="translate(1180,620)">' + f'<rect width="300" height="150" rx="12" fill="#fff" stroke="{LINE}" stroke-width="2" filter="url(#sh)"/>' + \
     text(16, 30, '低 salience 条件では', 16, INK, 800) + lines(16, 58, ['同じ時刻に同じ文が出るが、', 'ロボットは裏に隠れたまま。', '設置・事前の説明は両条件で同じ。'], 14.5, MUTED) + '</g>'
write('fig1_concept.svg', W, H, b, 'イメージ図')

# ================================================================== fig2 システム構成図
W, H = 1440, 900
b = title_block('システム構成図', 'ブラウザのゲームから USB（Web Serial）で直接ロボットを動かす。サーバー不要。実線＝必須、破線＝フェーズ2／検証時のみ。')
b += f'<rect x="32" y="100" width="560" height="660" rx="16" fill="#eef3fb" stroke="#b9cbe6" stroke-width="2"/>'
b += text(52, 134, 'PC（実験用）— ブラウザ Chrome / Edge', 18, '#2a5a9a', 800)
b += box(60, 155, 504, 92, 'ゲーム本体  src/game.js', ['R-1「信頼の分かれ道」、teammate AI（src/agent.js）'])
b += box(60, 270, 504, 92, 'ポップ予定表（新規）', ['試行ごとに作る。t = 20, 45, 70 秒 ±3 秒。シード固定', 'teammate AI の能力条件とは独立'], fill='#fff8e6', stroke='#ecd08a')
b += box(60, 385, 240, 110, 'ガイドAI', ['src/advisor.js', '→ アドバイス枠に文字'])
b += box(324, 385, 240, 110, 'ロボット制御（新規）', ['src/robot.js', 'Web Serial / 心拍 / 時刻合わせ'], fill='#fff8e6', stroke='#ecd08a')
b += box(60, 520, 504, 92, 'ログ  g.log / researchSummary()', ['{kind:"robot", id, 送信, ack, start, out, home, 条件}'])
b += box(60, 635, 504, 100, '実験条件の切り替え', ['?robot=1 … 高 salience（ポップを送る）', '?robot=0 … 低 salience（送らず pop_suppressed を記録）'])
b += arrow([(312, 247), (312, 270)])
b += arrow([(180, 362), (180, 385)]); b += arrow([(444, 362), (444, 385)])
b += arrow([(300, 440), (324, 440)], marker='arrM', color=MUTED)
b += text(270, 433, '同時', 12, MUTED, 700)
b += arrow([(444, 495), (444, 520)]); b += arrow([(180, 495), (180, 520)])
# USB
b += arrow([(564, 440), (700, 440)], color=BLUE, width=4, marker='arrB', both=True)
b += text(632, 418, 'USB', 16, BLUE, 800, 'middle')
b += lines(640, 476, ['Web Serial', '115200 bps', 'JSON 1行=1件'], 13, MUTED, anchor='middle')
# controller
b += box(700, 330, 330, 250, '制御基板  ROBOTIS OpenRB-150', ['Arduino 互換・DYNAMIXEL 端子つき', '', 'ファームウェア', '・指令の受信と状態遷移', '・µs 単位のタイムスタンプ', '・安全停止（心拍途絶／過負荷／非常停止）'], fill='#fff', stroke='#9fb7d9')
# devices
dev = [
    (110, 'サーボ1  DYNAMIXEL XL330-M077（ID 1）', ['上下軸：ラック＆ピニオンで120 mm 上下'], False, '#fff'),
    (215, 'サーボ2  DYNAMIXEL XL330-M288（ID 2）', ['首振り軸：うなずき・助言の方を向く'], True, '#fff'),
    (320, '顔  1.28インチ丸型LCD（GC9A01）', ['目の表情：待機／呼びかけ／まばたき'], False, '#fff'),
    (425, 'ホームセンサー（ホール素子）', ['隠れ位置にいるかを確認'], False, '#fff'),
    (530, 'フォトダイオード（検証時のみ）', ['画面右上の角に貼り、表示とのずれを測る'], True, '#fff'),
]
for y, t, bd, dash, f in dev:
    b += box(1110, y, 300, 85, t, bd, fill=f, dash=dash, size=13.5, tsize=15)
b += arrow([(1030, 380), (1070, 380), (1070, 152), (1110, 152)], color=INK)
b += arrow([(1070, 257), (1110, 257)], color=INK, dash=True)
b += text(1076, 205, 'TTL', 12, MUTED, 700)
b += arrow([(1030, 430), (1080, 430), (1080, 362), (1110, 362)], color=GREEN)
b += text(1086, 418, 'SPI', 12, GREEN, 700)
b += arrow([(1110, 467), (1030, 467)], color='#c46a00')
b += arrow([(1110, 572), (1090, 572), (1090, 520), (1030, 520)], color='#c46a00', dash=True)
# power & estop
b += box(700, 640, 330, 95, '電源  USB-C PD（5 V 3 A）', ['サーボ用。PCのUSB給電に頼らない'], size=13.5, tsize=15)
b += box(1110, 650, 300, 85, '非常停止ボタン（赤・ラッチ式）', ['サーボ電源を物理的に切る。実験者の手元'], fill='#fff1f1', stroke='#f0b4b4', size=13.5, tsize=15)
b += arrow([(1030, 690), (1110, 690)], color=RED, width=3, marker='arrR')
b += arrow([(1260, 650), (1260, 610), (1425, 610), (1425, 135), (1410, 135)], color=RED, width=3, marker='arrR')
b += text(1300, 628, '5 V（非常停止を通す）', 12.5, RED, 700)
b += arrow([(865, 640), (865, 580)], color=RED, width=2, marker='arrR')
b += text(875, 616, '停止状態を検出', 12, RED, 700)
# legend
ly = 800
b += f'<line x1="40" y1="{ly}" x2="90" y2="{ly}" stroke="{INK}" stroke-width="2.5"/>' + text(98, ly + 5, 'データ', 14, MUTED)
b += f'<line x1="170" y1="{ly}" x2="220" y2="{ly}" stroke="{RED}" stroke-width="3"/>' + text(228, ly + 5, 'サーボ電源', 14, MUTED)
b += f'<line x1="330" y1="{ly}" x2="380" y2="{ly}" stroke="{INK}" stroke-width="2.5" stroke-dasharray="8 6"/>' + text(388, ly + 5, 'フェーズ2／検証時のみ', 14, MUTED)
b += f'<rect x="560" y="{ly-11}" width="40" height="22" rx="5" fill="#fff8e6" stroke="#ecd08a"/>' + text(608, ly + 5, 'ゲーム側で新しく作る部分', 14, MUTED)
b += text(40, ly + 50, '部品の型番は候補（2026-11 時点で在庫・価格は未確認）。代替案は要件定義書 §7.3。', 14, MUTED)
write('fig2_system.svg', W, H, b, 'システム構成図')

# ================================================================== fig3 機構図
W, H = 1900, 1170
S = 2.0                    # 側面図: 1 mm = 2 px
TOP = 420; FRONT = 330; BACK = FRONT + 20 * S
STROKE = 120               # mm
OUT_C = 50                 # 出現位置: 顔の中心が上端から 50 mm 上
MXC = BACK + 25 * S        # マスト中心（背面から25 mm 後ろ）
RAIL_X = BACK + 42 * S     # レール（マストの後ろ）
PIN_Y = TOP + 120 * S      # ピニオン（固定）
SHADE_X = 1160
b = title_block('機構図：下からまっすぐせり上がる1軸スライド（ラック＆ピニオン）',
                '左：側面図（1 mm = 2 px）。右：参加者から見た正面図（1 mm = 1 px）。顔は傾かず、真下から平行移動して出る。寸法は初期案。')
ex, ey = FRONT - 600 * S, TOP + 40 * S
def sight_y(x): return ey + (TOP - ey) * (x - ex) / (FRONT - ex)
b += f'<polygon points="{FRONT},{TOP} {SHADE_X},{sight_y(SHADE_X)} {SHADE_X},{H-30} {FRONT},{H-30}" fill="#7d8aa3" opacity="0.10"/>'
b += f'<line x1="20" y1="{sight_y(20)}" x2="{SHADE_X}" y2="{sight_y(SHADE_X)}" stroke="{BLUE}" stroke-width="2" stroke-dasharray="10 6"/>'
b += lines(24, sight_y(24) + 30, ['参加者の視線', '目は上端の約40 mm 下', '画面から約600 mm'], 14, BLUE, weight=700)
b += text(SHADE_X - 20, H - 50, '網かけ＝参加者から見えない範囲', 14, '#5d6a85', 700, 'end')
# モニター側面
b += f'<path d="M{FRONT},{TOP} L{BACK},{TOP} L{BACK},{TOP+150*S} L{BACK+25*S},{TOP+190*S} L{BACK+25*S},{TOP+290*S} L{BACK},{TOP+320*S} L{FRONT},{TOP+320*S} Z" fill="#3a3d45"/>'
b += f'<rect x="{FRONT-3}" y="{TOP}" width="5" height="{320*S}" fill="#7fa7d9"/>'
b += text(FRONT - 12, TOP + 175 * S, '画面（前）', 15, INK, 700, 'end')
b += text(FRONT - 12, TOP + 175 * S + 22, '← 参加者', 14, BLUE, 700, 'end')
# ブラケットとレール（固定）
BR = RAIL_X + 9 * S
b += f'<path d="M{BACK+25*S},{TOP+235*S} L{BR+6},{TOP+235*S} L{BR+6},{TOP+105*S}" fill="none" stroke="#8a8f99" stroke-width="7" stroke-linejoin="round"/>'
b += f'<rect x="{RAIL_X}" y="{TOP+112*S}" width="{9*S}" height="{160*S}" rx="3" fill="#b8bcc4" stroke="#7b808a" stroke-width="1.5"/>'
hs = S * HS
def pose(dy, ghost=False):
    """dy: 出現位置からの下がり量（mm）"""
    op = ' opacity="0.42"' if ghost else ''
    hc = TOP - OUT_C * S + dy * S
    g = f'<g{op}>'
    # マスト（支柱）とラック
    g += f'<rect x="{MXC-5*S}" y="{hc+20*S}" width="{10*S}" height="{180*S}" rx="3" fill="#9aa0ab" stroke="#6b707a" stroke-width="1.5"/>'
    teeth = ''.join(f'M{MXC+5*S},{hc+(40+k*4)*S} l{3*S},{2*S} l{-3*S},{2*S} ' for k in range(30))
    g += f'<path d="{teeth}" fill="none" stroke="#6b707a" stroke-width="1.4"/>'
    # キャリッジ（マスト下端とレールをつなぐ）
    g += f'<rect x="{MXC+5*S}" y="{hc+170*S}" width="{RAIL_X-MXC-5*S+9*S}" height="{30*S}" rx="4" fill="#7d8796" stroke="#5c636e" stroke-width="1.5"/>'
    # 頭部（側面）
    g += f'<rect x="{MXC-10*S}" y="{hc-38*hs}" width="{20*S}" height="{76*hs}" rx="{7*S}" fill="{DARK}"/>'
    g += f'<rect x="{MXC-12*S}" y="{hc-31*hs}" width="{4*S}" height="{62*hs}" rx="{2*S}" fill="{SKIN}"/>'
    g += f'<path d="M{MXC-9*S},{hc-36*hs} C{MXC-14*S},{hc-100*hs} {MXC+14*S},{hc-100*hs} {MXC+9*S},{hc-36*hs} Z" fill="#fff" stroke="#c9c9c9" stroke-width="1.5"/>'
    g += '</g>'
    return g, hc
gh, hc_hid = pose(STROKE, ghost=True)
og, hc_out = pose(0)
b += gh + og
# ピニオン＋サーボ（固定・マストの横で噛み合う）
b += f'<rect x="{MXC+2*S}" y="{PIN_Y-12*S}" width="{34*S}" height="{24*S}" rx="4" fill="none" stroke="#2f6fb8" stroke-width="2" stroke-dasharray="6 4"/>'
b += f'<circle cx="{MXC+6*S}" cy="{PIN_Y}" r="{12*S}" fill="#2f6fb8" fill-opacity="0.25" stroke="#2f6fb8" stroke-width="2.5"/>'
b += f'<circle cx="{MXC+6*S}" cy="{PIN_Y}" r="4" fill="#2f6fb8"/>'
# 上下の矢印
AX = RAIL_X + 75 * S
b += f'<line x1="{AX}" y1="{hc_hid}" x2="{AX}" y2="{hc_out+6}" stroke="#c98a00" stroke-width="4" marker-end="url(#arrY)"/>'
b += f'<line x1="{AX-12}" y1="{hc_hid}" x2="{AX+12}" y2="{hc_hid}" stroke="#c98a00" stroke-width="2"/>'
# 寸法: 出現の高さ
b += f'<line x1="{FRONT-60}" y1="{TOP}" x2="{FRONT}" y2="{TOP}" stroke="{MUTED}" stroke-dasharray="3 3"/>'
b += f'<line x1="{FRONT-60}" y1="{hc_out}" x2="{MXC-12*S}" y2="{hc_out}" stroke="{MUTED}" stroke-dasharray="3 3"/>'
b += f'<line x1="{FRONT-50}" y1="{TOP}" x2="{FRONT-50}" y2="{hc_out}" stroke="{INK}" stroke-width="1.5" marker-start="url(#arrI)" marker-end="url(#arrI)"/>'
b += text(FRONT - 58, (TOP + hc_out) / 2 + 5, '≈50', 15, INK, 800, 'end')
b += callout(MXC - 12 * S, hc_out, 250, hc_out - 80, '出現位置', 'end', sub='顔は正面を向いたまま')
b += text(AX + 12, (hc_hid + hc_out) / 2 + 22, '120 mm', 18, '#a87200', 800)
b += text(AX + 12, (hc_hid + hc_out) / 2 + 44, 'まっすぐ上下', 14, '#a87200', 700)
b += text(AX + 12, (hc_hid + hc_out) / 2 + 64, '出る 0.3〜0.5秒／戻る 約1秒', 13, '#a87200', 700)
LX = 880
b += callout(MXC + 6, hc_out - 70, LX, TOP - 250, 'コック帽', sub='高さ約35 mm（白・PLA）')
b += callout(MXC + 10 * S, hc_out + 6, LX, TOP - 175, '顔：外径 φ46 mm', sub='前面に1.28インチ丸型LCD（表示 φ32 mm）')
b += callout(MXC + 5 * S, TOP + 30 * S, LX, TOP - 100, 'マスト（支柱）長さ約180 mm', sub='背面にラック（モジュール1、POM）')
b += callout(MXC + 6 * S + 12 * S, PIN_Y, LX, PIN_Y - 40, 'ピニオン＋サーボ1（固定）', sub='XL330-M077・24歯（ピッチ円 φ24 mm）・約1.6回転')
b += callout(RAIL_X + 9 * S, TOP + 190 * S, LX, TOP + 175 * S, 'リニアガイド MGN9（約160 mm）', sub='キャリッジでマストを支え、ぶれずに直進させる')
b += callout(MXC + 12, hc_hid - 50, LX, TOP + 290, '隠れ位置（薄い色）', sub='帽子の先端が上端より約10 mm 下＝見えない')
b += callout(BACK + 60 * S, TOP + 235 * S, LX, TOP + 245 * S + 50, 'L字ブラケット', sub='VESA 100 のネジで共締め（工具1本で脱着）')
DV = 1200
b += f'<line x1="{DV}" y1="100" x2="{DV}" y2="{H-30}" stroke="{LINE}" stroke-width="2"/>'
# ---------------- 正面図（1 mm = 1 px）
fx, fy, fw, fh = 1290, 420, 540, 320
b += text(DV + 40, 130, '正面図（参加者から見た位置）', 19, INK, 800)
cx_, cy_ = fx + fw - 80, fy - OUT_C
b += head(cx_, cy_, HS, 'call')
b += monitor(fx, fy, fw, fh, msg='（アドバイスの文）')
# 隠れ位置（モニターの裏）を破線で
hy_ = cy_ + STROKE
b += f'<circle cx="{cx_}" cy="{hy_}" r="{38*HS}" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="4 3" opacity="0.9"/>'
b += f'<path d="M{cx_-27*HS},{hy_-36*HS} C{cx_-30*HS},{hy_-100*HS} {cx_+30*HS},{hy_-100*HS} {cx_+27*HS},{hy_-36*HS}" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="4 3" opacity="0.9"/>'
b += f'<line x1="{cx_-40}" y1="{hy_}" x2="{cx_-40}" y2="{cy_+4}" stroke="#c98a00" stroke-width="3.5" marker-end="url(#arrY)"/>'
b += f'<line x1="{cx_}" y1="{fy+fh}" x2="{cx_}" y2="{fy+fh+30}" stroke="{MUTED}" stroke-dasharray="3 3"/>'
b += f'<line x1="{cx_}" y1="{fy+fh+20}" x2="{fx+fw}" y2="{fy+fh+20}" stroke="{INK}" stroke-width="1.5" marker-start="url(#arrI)" marker-end="url(#arrI)"/>'
b += text((cx_ + fx + fw) / 2, fy + fh + 42, '80', 15, INK, 800, 'middle')
b += f'<line x1="{fx+fw+22}" y1="{fy}" x2="{fx+fw+22}" y2="{cy_}" stroke="{INK}" stroke-width="1.5" marker-start="url(#arrI)" marker-end="url(#arrI)"/>'
b += f'<line x1="{cx_+25}" y1="{cy_}" x2="{fx+fw+32}" y2="{cy_}" stroke="{MUTED}" stroke-dasharray="3 3"/>'
b += text(fx + fw + 30, (fy + cy_) / 2 + 5, '50', 15, INK, 800)
b += callout(cx_ - 22, cy_ - 8, fx + 300, fy - 170, '顔と支柱の先だけが上端から出る', 'end', sub='それ以外は常にモニターの後ろ')
b += callout(fx + 330, fy + 30, fx + 300, fy - 90, 'アドバイス枠のすぐ上（右上）', 'end', sub='視線の移動を小さくするため')
b += lines(fx, fy + fh + 80, ['白い破線＝隠れ位置（モニターの裏）。そこから真上へ 120 mm 平行移動して出る（黄色の矢印）。', '想定モニター：24インチ（表示部 約531×299 mm）。27インチでも位置（80 mm・50 mm）は同じ。',
                               '頭部の重さ 60 g 以下（LCD 込み）。ラックとピニオンの噛み合い部はカバーで覆い、トルクを制限する。',
                               '顔の見かけの大きさ：600 mm 先で約4.4°（親指の幅の約2倍）。'], 13.5, MUTED)
ex0 = DV + 40
b += text(ex0, fy + fh + 235, '顔の表情（LCD。拡大図）', 16, INK, 800)
for i, (e, lab) in enumerate((('idle', '待機'), ('call', '呼びかけ'), ('blink', 'まばたき'))):
    b += head(ex0 + 90 + i * 190, fy + fh + 330, 0.95, e, neck=False)
    b += text(ex0 + 90 + i * 190, fy + fh + 386, lab, 14, MUTED, 700, 'middle')
write('fig3_mechanism.svg', W, H, b, '機構図')

# ================================================================== fig4 配線図（部品のイメージつき）
W = 1800
b = title_block('配線図と部品のイメージ（初期案）', '各部品の箱に、見た目のイメージを描いた（色・形は実物と異なる場合がある）。GND はすべて共通。ピン番号は実装時に決める。')

IH = 120   # イメージ欄の高さ

def ic_laptop(cx):
    return (f'<rect x="{cx-72}" y="6" width="144" height="88" rx="6" fill="#2b2e36"/>'
            f'<rect x="{cx-64}" y="13" width="128" height="72" fill="#f5f0e8"/>'
            f'<rect x="{cx-58}" y="18" width="100" height="12" rx="2" fill="#fff" stroke="#e0b440"/>'
            f'<rect x="{cx-58}" y="35" width="116" height="44" fill="#9b7a58"/><rect x="{cx-52}" y="40" width="104" height="34" fill="#efe3cc"/>'
            f'<circle cx="{cx-30}" cy="57" r="5" fill="#4ea3ff"/><circle cx="{cx+25}" cy="57" r="5" fill="#ff5fb0"/>'
            f'<path d="M{cx-86},96 L{cx+86},96 L{cx+98},110 L{cx-98},110 Z" fill="#9aa0ab"/>')

def ic_board(cx):
    o = f'<rect x="{cx-118}" y="6" width="236" height="108" rx="8" fill="#22313f" stroke="#111" stroke-width="1.5"/>'
    for i in range(14):
        o += f'<rect x="{cx-100+i*14}" y="12" width="8" height="8" rx="1" fill="#d9b44a"/>'
    o += f'<rect x="{cx-128}" y="48" width="22" height="22" rx="5" fill="#c9ccd2" stroke="#888"/>'
    o += text(cx - 100, 104, 'USB-C', 10, '#cfd6e0', 700, 'start')
    o += f'<rect x="{cx-30}" y="42" width="40" height="40" rx="3" fill="#0d0d0d"/>' + text(cx - 10, 66, 'MCU', 10, '#bbb', 700, 'middle')
    for k in range(3):
        o += f'<rect x="{cx+60}" y="{30+k*24}" width="40" height="18" rx="2" fill="#f2f2f2" stroke="#999"/>'
        o += ''.join(f'<rect x="{cx+66+j*11}" y="{35+k*24}" width="6" height="8" fill="#888"/>' for j in range(3))
    o += text(cx + 80, 104, 'DXL端子', 10, '#cfd6e0', 700, 'middle')
    return o

def ic_servo(cx, label='XL330'):
    o = f'<rect x="{cx-58}" y="28" width="116" height="74" rx="8" fill="#2b2b2e"/>'
    o += f'<rect x="{cx-58}" y="28" width="116" height="16" rx="6" fill="#3a3a3e"/>'
    o += f'<circle cx="{cx-22}" cy="30" r="24" fill="#e4e4e4" stroke="#999" stroke-width="1.5"/>'
    for a in range(0, 360, 60):
        o += f'<circle cx="{cx-22+14*math.cos(math.radians(a))}" cy="{30+14*math.sin(math.radians(a))}" r="2.5" fill="#999"/>'
    o += f'<circle cx="{cx-22}" cy="30" r="5" fill="#bbb"/>'
    o += text(cx + 18, 76, label, 15, '#eee', 800, 'middle')
    o += f'<rect x="{cx+60}" y="46" width="16" height="16" rx="2" fill="#f2f2f2" stroke="#999"/><rect x="{cx+60}" y="70" width="16" height="16" rx="2" fill="#f2f2f2" stroke="#999"/>'
    o += text(cx, 118, '約 20×34×26 mm・18 g 前後', 11, MUTED, 400, 'middle')
    return o

def ic_lcd(cx):
    o = f'<rect x="{cx-12}" y="98" width="24" height="18" rx="2" fill="#1f5fa8"/>'
    o += ''.join(f'<rect x="{cx-10+j*3}" y="108" width="2" height="10" fill="#d9b44a"/>' for j in range(8))
    o += f'<circle cx="{cx}" cy="56" r="50" fill="#1f5fa8" stroke="#123e72" stroke-width="2"/>'
    o += f'<circle cx="{cx}" cy="56" r="40" fill="#111"/>'
    o += f'<circle cx="{cx}" cy="56" r="36" fill="{SKIN}"/>'
    o += f'<ellipse cx="{cx-18}" cy="62" rx="6" ry="4" fill="#ea8b78"/><ellipse cx="{cx+18}" cy="62" rx="6" ry="4" fill="#ea8b78"/>'
    o += ''.join(f'<ellipse cx="{cx+dx}" cy="48" rx="4.5" ry="6" fill="#1c1410"/><circle cx="{cx+dx+1.5}" cy="46" r="1.6" fill="#fff"/>' for dx in (-10, 10))
    o += f'<path transform="translate({cx},56)" d="M0,9 C-5,4 -14,5 -18,12 C-12,10 -6,14 0,11 C6,14 12,10 18,12 C14,5 5,4 0,9 Z" fill="#2b1a12"/>'
    return o

def ic_hall(cx):
    o = f'<path d="M{cx-60},30 L{cx-28},30 L{cx-28},62 L{cx-60},62 Q{cx-70},46 {cx-60},30 Z" fill="#1a1a1a"/>'
    o += text(cx - 44, 50, '3144', 9, '#aaa', 700, 'middle')
    o += ''.join(f'<line x1="{cx-54+j*10}" y1="62" x2="{cx-54+j*10}" y2="104" stroke="#b8b8b8" stroke-width="3"/>' for j in range(3))
    o += f'<ellipse cx="{cx+40}" cy="74" rx="34" ry="10" fill="#8f949c"/><rect x="{cx+6}" y="58" width="68" height="16" fill="#c4c8cf"/><ellipse cx="{cx+40}" cy="58" rx="34" ry="10" fill="#dfe2e7" stroke="#9aa0ab"/>'
    o += text(cx + 40, 62, 'N', 12, '#555', 800, 'middle')
    o += text(cx - 44, 22, 'ホール素子', 11, MUTED, 700, 'middle') + text(cx + 40, 40, 'ネオジム磁石 φ6程度', 11, MUTED, 700, 'middle')
    return o

def ic_photo(cx):
    o = f'<rect x="{cx-70}" y="22" width="140" height="66" rx="6" fill="#1f5fa8"/>'
    o += f'<rect x="{cx-50}" y="40" width="26" height="26" rx="2" fill="#151515"/><rect x="{cx-44}" y="46" width="14" height="14" fill="#3b3b52"/>'
    o += f'<circle cx="{cx+5}" cy="53" r="5" fill="#ff4b4b"/><rect x="{cx+20}" y="38" width="20" height="30" rx="2" fill="#2d6fc2" stroke="#ddd"/>'
    o += ''.join(f'<rect x="{cx+52}" y="{36+j*12}" width="12" height="8" fill="#d9b44a"/>' for j in range(3))
    o += text(cx, 108, '光を受けると出力が変わる', 11, MUTED, 400, 'middle')
    return o

def ic_estop(cx):
    o = f'<rect x="{cx-56}" y="54" width="112" height="56" rx="8" fill="#f2c200" stroke="#b89300" stroke-width="2"/>'
    o += f'<rect x="{cx-22}" y="40" width="44" height="22" fill="#a11"/>'
    o += f'<ellipse cx="{cx}" cy="40" rx="48" ry="18" fill="#d62828"/><ellipse cx="{cx}" cy="34" rx="44" ry="13" fill="#ef4444"/>'
    o += text(cx, 92, 'EMERGENCY STOP', 10, '#5a4500', 800, 'middle')
    return o

def ic_power(cx):
    o = f'<rect x="{cx-112}" y="34" width="70" height="60" rx="8" fill="#f4f4f4" stroke="#aaa" stroke-width="1.5"/>'
    o += f'<rect x="{cx-128}" y="50" width="16" height="6" fill="#bbb"/><rect x="{cx-128}" y="70" width="16" height="6" fill="#bbb"/>'
    o += text(cx - 77, 68, '5V 3A', 11, '#666', 800, 'middle')
    o += f'<path d="M{cx-42},64 C{cx-20},64 {cx-20},60 {cx+8},60" fill="none" stroke="#333" stroke-width="4"/>'
    o += f'<rect x="{cx+8}" y="40" width="88" height="42" rx="4" fill="#227a4b"/>'
    o += f'<rect x="{cx+4}" y="52" width="18" height="18" rx="5" fill="#c9ccd2" stroke="#888"/>'
    o += f'<rect x="{cx+60}" y="46" width="30" height="30" rx="2" fill="#2f74d0"/><circle cx="{cx+68}" cy="61" r="4" fill="#ddd"/><circle cx="{cx+82}" cy="61" r="4" fill="#ddd"/>'
    o += text(cx - 77, 112, 'ACアダプター', 11, MUTED, 700, 'middle') + text(cx + 52, 112, 'PDトリガー基板', 11, MUTED, 700, 'middle')
    return o

def chip2(x, y, w, ttl, sub, icon, pins_l=(), pins_r=(), fill='#fff', stroke='#8b93a5', ih=IH):
    n = max(len(pins_l), len(pins_r))
    h = 56 + ih + 18 + n * 34
    o = f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" fill="{fill}" stroke="{stroke}" stroke-width="2" filter="url(#sh)"/>'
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

# ---- 部品
s, pc, _ = chip2(70, 110, 270, 'PC', 'ブラウザでゲームを動かす（Web Serial）', ic_laptop, [], ['USB'])
b += s
s, pd, _ = chip2(70, 390, 270, '電源（サーボ用）', 'ACアダプター 5V 3A ＋ USB-C PDトリガー', ic_power, [], ['GND', '5V OUT'])
b += s
s, es, _ = chip2(380, 720, 220, '非常停止ボタン', 'ラッチ式・赤（NC接点）', ic_estop, ['入'], ['出'], fill='#fff5f5', stroke='#e5a3a3')
b += s
s, mc, mc_bot = chip2(650, 110, 360, '制御基板 OpenRB-150', 'ROBOTIS・Arduino 互換・DYNAMIXEL 端子つき', ic_board,
                      ['USB-C（PC）', 'GND', 'VIN 5V（サーボ電源）', 'A0（停止検出）'],
                      ['DXL TTL ポート', 'SPI SCK', 'SPI MOSI', 'LCD CS / DC / RST', '3.3V', 'GND ', 'D?（ホームセンサー）', 'A1（フォトダイオード）'])
b += s
s, ph, _ = chip2(650, mc_bot + 40, 360, 'フォトダイオード（検証時のみ）', '画面右上の角に貼り、表示のタイミングを測る', ic_photo, [], ['OUT → A1'])
b += s
RXX = 1190
s, s1, b1 = chip2(RXX, 110, 380, 'サーボ1  XL330-M077（ID 1）', '上下軸：ピニオンを回して顔を上下させる', lambda c: ic_servo(c, 'M077'), ['DATA / VDD / GND', '→ ID2 へ（数珠つなぎ）'])
b += s
s, s2, b2 = chip2(RXX, b1 + 24, 380, 'サーボ2  XL330-M288（ID 2）', '首振り軸（フェーズ2）', lambda c: ic_servo(c, 'M288'), ['DATA / VDD / GND'], fill='#fbfbfb')
b += s
s, lc, b3 = chip2(RXX, b2 + 24, 380, '顔ディスプレイ 1.28インチ丸型LCD', 'GC9A01・240×240・表示 φ32 mm', ic_lcd, ['SCL', 'SDA', 'CS / DC / RST', 'VCC 3.3V / GND'])
b += s
s, hl, hb = chip2(RXX, b3 + 24, 380, 'ホームセンサー', 'ホール素子＋磁石（磁石はマスト側）', ic_hall, ['OUT / VCC / GND'])
b += s

# ---- 配線
P = lambda d, k: d[k]
u0 = P(pc, 'USB'); u1 = P(mc, 'USB-C（PC）')
b += wire([u0, (380, u0[1]), (380, u1[1]), u1], BLUE, 4)
g0 = P(pd, 'GND'); g1 = P(mc, 'GND')
b += wire([g0, (560, g0[1]), (560, g1[1]), g1], '#222', 3)
v0 = P(pd, '5V OUT'); e0 = P(es, '入'); e1 = P(es, '出'); v1 = P(mc, 'VIN 5V（サーボ電源）')
b += wire([v0, (358, v0[1]), (358, e0[1]), e0], RED, 4)
b += wire([e1, (622, e1[1]), (622, v1[1]), v1], RED, 4)
a0 = P(mc, 'A0（停止検出）')
b += wire([(622, a0[1] + 120), (636, a0[1] + 120), (636, a0[1]), a0], '#c46a00', 2.5)
b += text(606, a0[1] + 125, '分圧して', 12, '#c46a00', 700, 'end') + text(606, a0[1] + 141, '検出', 12, '#c46a00', 700, 'end')
d0 = P(mc, 'DXL TTL ポート'); d1 = P(s1, 'DATA / VDD / GND')
b += wire([d0, (1130, d0[1]), (1130, d1[1]), d1], BLUE, 3.5)
c0 = P(s1, '→ ID2 へ（数珠つなぎ）'); c1 = P(s2, 'DATA / VDD / GND')
b += wire([c0, (1160, c0[1]), (1160, c1[1]), c1], BLUE, 3.5, dash=True)
for k, (src, dst, xv, col) in enumerate([('SPI SCK', 'SCL', 1100, GREEN), ('SPI MOSI', 'SDA', 1090, GREEN),
                                         ('LCD CS / DC / RST', 'CS / DC / RST', 1080, GREEN), ('3.3V', 'VCC 3.3V / GND', 1070, '#d08a00')]):
    p0 = P(mc, src); p1 = P(lc, dst)
    b += wire([p0, (xv, p0[1]), (xv, p1[1]), p1], col, 3)
h0 = P(mc, 'D?（ホームセンサー）'); h1 = P(hl, 'OUT / VCC / GND')
b += wire([h0, (1058, h0[1]), (1058, h1[1]), h1], '#7a4fb5', 3)
f0 = P(mc, 'A1（フォトダイオード）'); f1 = P(ph, 'OUT → A1')
b += wire([f0, (1040, f0[1]), (1040, f1[1]), f1], '#c46a00', 2.5, dash=True)
b += text(1120, d0[1] - 26, 'DXLケーブル', 11.5, BLUE, 700, 'end')
b += text(1120, d0[1] - 11, '（電源も一緒）', 11, BLUE, 400, 'end')

# ---- 配線しない機構部品
MY = hb + 70
H = MY + 30 + 56 + IH + 18 + 80
b += f'<line x1="32" y1="{MY-24}" x2="{W-32}" y2="{MY-24}" stroke="{LINE}" stroke-width="2"/>'
b += text(32, MY + 6, '配線しない機構部品（顔を上下させる仕組み）', 19, INK, 800)
def gear_path(cx, cy, r, n=12, t=7):
    pts = []
    w = math.pi / n
    for i in range(n):
        a0 = 2 * math.pi * i / n
        for ang, rr in ((a0 - w * 0.55, r), (a0 - w * 0.3, r + t), (a0 + w * 0.3, r + t), (a0 + w * 0.55, r)):
            pts.append((cx + rr * math.cos(ang), cy + rr * math.sin(ang)))
    return 'M' + ' L'.join(f'{x:.1f},{y:.1f}' for x, y in pts) + ' Z'
def ic_rail(cx):
    o = f'<rect x="{cx-150}" y="56" width="300" height="20" rx="3" fill="#c7ccd4" stroke="#8a919c"/>'
    o += ''.join(f'<circle cx="{cx-130+i*40}" cy="66" r="4" fill="#8a919c"/>' for i in range(7))
    o += f'<rect x="{cx-30}" y="40" width="70" height="44" rx="5" fill="#59606b"/><rect x="{cx-24}" y="46" width="58" height="10" rx="2" fill="#7b838f"/>'
    o += text(cx - 110, 104, 'レール', 11, MUTED, 700, 'middle') + text(cx + 5, 30, 'ブロック（キャリッジ）', 11, MUTED, 700, 'middle')
    return o
def ic_rack(cx):
    o = f'<rect x="{cx-140}" y="80" width="280" height="18" rx="2" fill="#f7f7f2" stroke="#9a9a8e" stroke-width="1.5"/>'
    o += ''.join(f'<path d="M{cx-136+i*12},81 L{cx-133+i*12},72 L{cx-127+i*12},72 L{cx-124+i*12},81 Z" fill="#f7f7f2" stroke="#9a9a8e" stroke-width="1.2"/>' for i in range(23))
    o += f'<path d="{gear_path(cx-10, 42, 22)}" fill="#f7f7f2" stroke="#9a9a8e" stroke-width="1.5"/><circle cx="{cx-10}" cy="42" r="6" fill="#c8c8be"/>'
    o += f'<path d="M{cx+28},40 a14,14 0 1,0 -6,-20" fill="none" stroke="#c98a00" stroke-width="2.5" marker-end="url(#arrY)"/>'
    o += f'<line x1="{cx+110}" y1="72" x2="{cx+110}" y2="30" stroke="#c98a00" stroke-width="2.5" marker-end="url(#arrY)"/>'
    o += text(cx - 50, 22, 'ピニオン（歯車）', 11, MUTED, 700, 'end') + text(cx + 100, 112, 'ラック（歯のついた棒）', 11, MUTED, 700, 'end')
    o += text(cx + 104, 26, '回すと', 10.5, '#a87200', 700, 'end') + text(cx + 104, 40, '上下する', 10.5, '#a87200', 700, 'end')
    return o
def ic_print(cx):
    o = head(cx - 70, 70, 0.55, 'idle', neck=False)
    o += f'<rect x="{cx-76}" y="88" width="12" height="26" fill="#9aa0ab"/>'
    o += f'<rect x="{cx+10}" y="20" width="16" height="90" rx="3" fill="#9aa0ab"/>'
    o += f'<rect x="{cx+50}" y="58" width="80" height="44" rx="6" fill="#e7e1d6" stroke="#b9b09f"/>'
    o += text(cx - 70, 16, '頭部・帽子', 11, MUTED, 700, 'middle') + text(cx + 18, 14, 'マスト', 11, MUTED, 700, 'middle') + text(cx + 90, 50, 'カバー', 11, MUTED, 700, 'middle')
    return o
def ic_bracket(cx):
    o = f'<path d="M{cx-120},90 L{cx+60},90 L{cx+60},20 L{cx+80},20 L{cx+80},108 L{cx-120},108 Z" fill="#a5abb5" stroke="#6b707a" stroke-width="1.5"/>'
    o += ''.join(f'<circle cx="{cx-100+i*30}" cy="99" r="4" fill="#5c626c"/>' for i in range(4))
    o += f'<circle cx="{cx+70}" cy="36" r="4" fill="#5c626c"/><circle cx="{cx+70}" cy="60" r="4" fill="#5c626c"/>'
    o += text(cx - 30, 80, 'VESA のネジ穴に共締め', 11, MUTED, 700, 'middle')
    return o
cards = [('リニアガイド MGN9', 'レール 約150 mm＋ブロック1個', ic_rail),
         ('ラック＆ピニオン', 'モジュール1・POM（白い樹脂）', ic_rack),
         ('3Dプリント部品', '頭部・帽子・マスト・カバー（PLA/PETG）', ic_print),
         ('L字ブラケット', 'モニター背面に固定する金具', ic_bracket)]
cw = (W - 64 - 3 * 20) / 4
for i, (t, sb, ic) in enumerate(cards):
    s, _, _ = chip2(32 + i * (cw + 20), MY + 30, cw, t, sb, ic)
    b += s
# 凡例
ly = H - 40
leg = [(BLUE, 'USB・DXL データ'), (RED, 'サーボ電源 5 V（非常停止経由）'), ('#222', 'GND'), (GREEN, 'SPI（液晶）'), ('#d08a00', '3.3 V'), ('#7a4fb5', 'ホームセンサー'), ('#c46a00', 'アナログ入力')]
x = 40
for col, lab in leg:
    b += f'<line x1="{x}" y1="{ly}" x2="{x+36}" y2="{ly}" stroke="{col}" stroke-width="4"/>' + text(x + 44, ly + 5, lab, 13.5, MUTED)
    x += 64 + len(lab) * 14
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
OUTY = 50
MSG = 'トマトを中央の台に置いてAIに渡そう'
b += panel(0, '① 実験前の説明（両条件共通）', ['「画面の裏に、ガイドAIの体があります。', '　動くことがあります」と伝え、一度だけ見せる。', '→ 条件間で期待をそろえる'],
           robot=(OUTY, 'idle', 0), tag='説明', tagcol=MUTED,
           extra=f'<g transform="translate(382,215)"><circle r="14" fill="#6b5a4b"/><path d="M-24,55 C-22,28 -14,16 0,16 C14,16 22,28 24,55 Z" fill="#8b7462"/></g>' + text(382, 192, '実験者', 12, MUTED, 700, 'middle'))
b += panel(1, '② 通常プレイ（t = 0〜20秒）', ['ロボットは裏に隠れていて見えない。', '予定時刻以外の助言は、文字だけで出る。'], robot=(HIDE, 'idle', 0), msg='レタスを切りましょう')
b += panel(2, '③ 予定時刻 t ≈ 20秒：助言が更新', ['アドバイス枠の文が変わる（両条件共通）。', '同じフレームで PC → ロボットへ pop を送信。'], robot=(HIDE, 'idle', 0), msg=MSG, flash=True, tag='0 ms')
b += panel(3, '④「にゅっ」：真下からせり上がる（0.3〜0.5秒）', ['顔は傾かず、まっすぐ上へ平行移動する。', '顔の中心が上端から約50 mm まで上がる。', '動作音は小さく抑える（NFR-05）。'], robot=(OUTY * 0.75, 'idle', 0), msg=MSG, flash=True, tag='〜0.4 秒',
           extra=motion_lines(70 + 280 - 80 * 280 / 540, 110 - OUTY * 0.75 * 280 / 540 * 1.5 - 8, 280 / 540 * 1.5 * HS) + text(272, 88, 'にゅっ！', 22, '#c98a00', 900, 'end'))
b += panel(4, '⑤ 呼びかけ', ['目を見開いてまばたきする。', 'フェーズ2では、助言の枠の方へ首をかしげる。', '文字・音声では何も伝えない。'], robot=(OUTY, 'call', -12), msg=MSG, flash=True, tag='0.5〜3.5 秒')
b += panel(5, '⑥ 参加者が気づき、判断する', ['保持は3秒（初期値）。', '参加者は助言を読み、AIに渡すか', '自分で運ぶかを選ぶ（R-1 の依存の選択）。'], robot=(OUTY, 'blink', 0), msg=MSG, handoff=True, look=True, tag='保持 3 秒')
b += panel(6, '⑦ すっと沈む（約1秒）', ['真下へ平行移動して戻る。出るときより遅く、目立たせない。', 'ホームセンサーで隠れ位置を確認し、', '時刻をPCへ返す（ログ）。'], robot=(OUTY * 0.25, 'idle', 0), msg=MSG, tag='〜4.5 秒',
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
       ('PC → pop 送信', 0, 30, INK, ''),
       ('ロボット：動き出し', 0, 50, '#c98a00', '≤ 50 ms（NFR-01）'),
       ('ロボット：出る', 50, 450, RED, '0.3〜0.5 秒（NFR-02）'),
       ('ロボット：保持（呼びかけの顔）', 450, 3450, '#f08a8a', '3.0 秒（指令で 0.5〜10 秒）'),
       ('ロボット：戻る', 3450, 4450, '#9aa0ab', '約1秒（NFR-03）')]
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
ts = [(0, 'send'), (8, 'ack'), (50, 'start'), (450, 'out'), (4450, 'home')]
for ms, lab in ts:
    b += f'<line x1="{zx(ms)}" y1="{y2+30}" x2="{zx(ms)}" y2="{yz-10}" stroke="{BLUE}" stroke-width="1.5" stroke-dasharray="3 3"/>'
for k, (ms, lab) in enumerate(ts):
    dy = (0, 26, 52, 0, 0)[k]
    b += f'<line x1="{zx(ms)}" y1="{yz+22}" x2="{zx(ms)}" y2="{yz+30+dy}" stroke="{BLUE}" stroke-width="1.2"/>'
    b += f'<rect x="{zx(ms)-4}" y="{yz+28+dy}" width="{len(lab)*9+14}" height="22" rx="11" fill="{BLUE}"/>' + text(zx(ms) + 3, yz + 44 + dy, lab, 12.5, '#fff', 800)
b += text(Z0, yz + 128, '青＝ログに残すタイムスタンプ。画面表示と「動き出し」のずれは ±100 ms 以内を目標（NFR-04、フォトダイオードで検証）。', 13.5, MUTED)
write('fig6_timing.svg', W, H, b, 'タイミング図')
print('ok')
