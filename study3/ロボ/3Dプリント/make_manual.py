# -*- coding: utf-8 -*-
"""組み立て説明書（../組み立て説明書.html と ../組み立て説明書/*.png）を作る。

make_parts.py と同じ寸法・同じ形から図を描くので、寸法を変えたら make_parts.py → make_manual.py の順に実行する。
必要なもの: manifold3d, numpy, pillow
"""
import math, os, html as H
import numpy as np
from PIL import Image
import manifold3d as mf
import make_parts as P

ROOT = os.path.dirname(P.HERE)
REL = '組み立て説明書'
OUT = os.path.join(ROOT, REL)
os.makedirs(OUT, exist_ok=True)

SS = 3          # 内部の解像度（CSS px あたり）
DS = 2          # PNG の解像度（CSS px あたり）
INK = '#1d1f24'
NEW, OLD = '#ffc94d', '#f1efea'
SV, SV_OLD = '#4f86d9', '#cfdaeb'
MET, MET_OLD = '#9fa7b3', '#e3e5e9'
WHITE = '#fbfbf8'
ACC = '#e8542a'
FONT = '"Yu Gothic UI","Meiryo",sans-serif'
AY = P.AXIS_Y

def rgb(h):
    h = h.lstrip('#'); return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])

# ================================================================== レンダラー（線画風）
class Fig:
    def __init__(self, name, W=900, H=560, az=35, el=28, mode='table'):
        self.name, self.W, self.H, self.mode = name, W, H, mode
        self.items, self.ann, self.defs = [], [], []
        self.R = np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float) if mode == 'table' else np.eye(3)
        a, e = math.radians(az), math.radians(el)
        d = np.array([math.sin(a) * math.cos(e), math.sin(e), math.cos(a) * math.cos(e)])
        u = np.cross([0, 1.0, 0], d); u /= np.linalg.norm(u)
        self.u, self.v, self.d = u, np.cross(d, u), d
        self.scale, self.ox, self.oy = 1.0, 0.0, 0.0

    def add(self, m, color):
        me = m.to_mesh()
        v = np.asarray(me.vert_properties, float)[:, :3] @ self.R.T
        self.items.append((v, np.asarray(me.tri_verts, np.int64), rgb(color)))
        return self

    def fit(self, pad=(30, 30, 30, 30), pts=None, scale=None):
        if pts is None:
            pts = np.vstack([it[0] for it in self.items])
        else:
            pts = np.asarray(pts, float) @ self.R.T
        U, V = pts @ self.u, pts @ self.v
        l, t, r, b = pad
        s = scale or min((self.W - l - r) / max(np.ptp(U), 1e-6), (self.H - t - b) / max(np.ptp(V), 1e-6))
        self.scale = s
        self.ox = l + (self.W - l - r) / 2 - (U.max() + U.min()) / 2 * s
        self.oy = t + (self.H - t - b) / 2 + (V.max() + V.min()) / 2 * s
        return self

    def P(self, p):
        q = self.R @ np.asarray(p, float)
        return (self.ox + q @ self.u * self.scale, self.oy - q @ self.v * self.scale)

    # ---------------------------------------------------------- 描画
    def render(self):
        k = SS; Wi, Hi = self.W * k, self.H * k
        zb = np.full((Hi, Wi), -np.inf, np.float32)
        tid = np.full((Hi, Wi), -1, np.int32)
        L = 0.45 * self.u + 0.85 * self.v + 0.6 * self.d; L /= np.linalg.norm(L)
        Ns, Cs, Ps = [], [], []
        gid = 0
        for pi, (V, T, col) in enumerate(self.items):
            sx = (self.ox + V @ self.u * self.scale) * k
            sy = (self.oy - V @ self.v * self.scale) * k
            sz = V @ self.d
            A, B, C = V[T[:, 0]], V[T[:, 1]], V[T[:, 2]]
            n = np.cross(B - A, C - A); ln = np.linalg.norm(n, axis=1); ok = ln > 1e-12
            n[ok] /= ln[ok, None]
            keep = np.nonzero(ok & ((n @ self.d) > 1e-7))[0]
            for ti in keep:
                ia, ib, ic = T[ti]
                x = (sx[ia], sx[ib], sx[ic]); y = (sy[ia], sy[ib], sy[ic]); z = (sz[ia], sz[ib], sz[ic])
                x0 = max(int(math.floor(min(x))), 0); x1 = min(int(math.ceil(max(x))), Wi - 1)
                y0 = max(int(math.floor(min(y))), 0); y1 = min(int(math.ceil(max(y))), Hi - 1)
                if x1 < x0 or y1 < y0: continue
                area = (x[1] - x[0]) * (y[2] - y[0]) - (x[2] - x[0]) * (y[1] - y[0])
                if abs(area) < 1e-9: continue
                X = np.arange(x0, x1 + 1)[None, :] + 0.5; Y = np.arange(y0, y1 + 1)[:, None] + 0.5
                w0 = ((x[1] - X) * (y[2] - Y) - (x[2] - X) * (y[1] - Y)) / area
                w1 = ((x[2] - X) * (y[0] - Y) - (x[0] - X) * (y[2] - Y)) / area
                w2 = 1 - w0 - w1
                m = (w0 >= -1e-4) & (w1 >= -1e-4) & (w2 >= -1e-4)
                if not m.any(): continue
                Z = (w0 * z[0] + w1 * z[1] + w2 * z[2]).astype(np.float32)
                sub = zb[y0:y1 + 1, x0:x1 + 1]; st = tid[y0:y1 + 1, x0:x1 + 1]
                upd = m & (Z > sub)
                sub[upd] = Z[upd]; st[upd] = gid
                Ns.append(n[ti]); Cs.append(col); Ps.append(pi); gid += 1
        has = tid >= 0
        if gid == 0:
            img = np.zeros((Hi, Wi, 4), np.uint8)
        else:
            N = np.array(Ns, np.float32); Cc = np.array(Cs, np.float32); Pp = np.array(Ps, np.int32)
            lam = np.clip(N @ L, 0, 1)
            tcol = Cc * (0.66 + 0.34 * lam)[:, None]
            t0 = np.where(has, tid, 0)
            pid = np.where(has, Pp[t0], -1)
            nn = N[t0]
            px_mm = 1.0 / (self.scale * k)
            dthr = max(0.45, 5 * px_mm)
            sil = np.zeros_like(has); cre = np.zeros_like(has)
            for sl_a, sl_b in (((slice(None), slice(0, -1)), (slice(None), slice(1, None))),
                               ((slice(0, -1), slice(None)), (slice(1, None), slice(None)))):
                pa, pb = pid[sl_a], pid[sl_b]; za, zb2 = zb[sl_a], zb[sl_b]
                both = (pa >= 0) & (pb >= 0)
                with np.errstate(invalid='ignore'):
                    jump = (pa != pb) | (both & (np.abs(za - zb2) > dthr))
                    near_a = za >= zb2
                sil[sl_a] |= jump & near_a; sil[sl_b] |= jump & ~near_a
                dot = np.sum(nn[sl_a] * nn[sl_b], axis=2)
                c = both & (pa == pb) & (dot < 0.87)
                cre[sl_a] |= c
            edge = dilate(sil, 2) | dilate(cre, 1)
            img = np.zeros((Hi, Wi, 4), np.float32)
            img[..., :3] = 1.0
            img[has, :3] = tcol[tid[has]]
            img[edge, :3] = rgb(INK)
            img[..., 3] = (has | edge).astype(np.float32)
            img = (img * 255).astype(np.uint8)
        im = Image.fromarray(img, 'RGBA').convert('RGBa').resize((self.W * DS, self.H * DS), Image.BOX).convert('RGBA')
        im.save(os.path.join(OUT, self.name + '.png'), optimize=True)
        return self

    # ---------------------------------------------------------- 書き込み（SVG）
    def text(self, x, y, s, size=15, weight=700, anchor='start', color=INK, halo=True):
        h = ' stroke="#fff" stroke-width="4" paint-order="stroke" stroke-linejoin="round"' if halo else ''
        self.ann.append(f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" font-weight="{weight}" text-anchor="{anchor}" fill="{color}"{h}>{H.escape(s)}</text>')

    def lines(self, x, y, ss, size=14, weight=700, anchor='start', color=INK, gap=1.35):
        for i, s in enumerate(ss): self.text(x, y + i * size * gap, s, size, weight, anchor, color)

    def label(self, p3, letter, dx, dy, r=15, fill='#fff', txt=None):
        x, y = self.P(p3); cx, cy = x + dx, y + dy
        d = math.hypot(dx, dy) or 1
        ex, ey = cx - dx / d * r, cy - dy / d * r
        self.ann.append(f'<line x1="{x:.1f}" y1="{y:.1f}" x2="{ex:.1f}" y2="{ey:.1f}" stroke="{INK}" stroke-width="1.4"/>'
                        f'<circle cx="{x:.1f}" cy="{y:.1f}" r="2.6" fill="{INK}"/>'
                        f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{r}" fill="{fill}" stroke="{INK}" stroke-width="2"/>'
                        f'<text x="{cx:.1f}" y="{cy + r * 0.38:.1f}" font-size="{r * 1.1:.0f}" font-weight="800" text-anchor="middle" fill="{INK}">{H.escape(letter)}</text>')
        if txt:
            right = dx >= 0
            ss = txt if isinstance(txt, (list, tuple)) else [txt]
            self.lines(cx + (r + 6) * (1 if right else -1), cy + 5 - (len(ss) - 1) * 9, ss, 13.5, 700, 'start' if right else 'end')

    def note(self, p3, s, dx, dy, size=14, anchor='start'):
        x, y = self.P(p3); tx, ty = x + dx, y + dy
        self.ann.append(f'<line x1="{x:.1f}" y1="{y:.1f}" x2="{tx:.1f}" y2="{ty:.1f}" stroke="{INK}" stroke-width="1.2"/>'
                        f'<circle cx="{x:.1f}" cy="{y:.1f}" r="2.4" fill="{INK}"/>')
        ss = s if isinstance(s, (list, tuple)) else [s]
        off = 4 if dy >= 0 else -(len(ss) - 1) * size * 1.3 - 4
        ax = {'start': 4, 'end': -4, 'middle': 0}[anchor]
        self.lines(tx + ax, ty + off + size * 0.35 + (size * 0.5 if dy >= 0 else 0), ss, size, 700, anchor)

    def arrow2(self, x1, y1, x2, y2, col=ACC, w=7, head=18):
        d = math.hypot(x2 - x1, y2 - y1) or 1; ux, uy = (x2 - x1) / d, (y2 - y1) / d
        bx, by = x2 - ux * head, y2 - uy * head
        hw = head * 0.62
        tri = f'{x2:.1f},{y2:.1f} {bx - uy * hw:.1f},{by + ux * hw:.1f} {bx + uy * hw:.1f},{by - ux * hw:.1f}'
        for c, extra in (('#fff', 5), (col, 0)):
            self.ann.append(f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{bx + ux * 2:.1f}" y2="{by + uy * 2:.1f}" stroke="{c}" stroke-width="{w + extra}" stroke-linecap="round"/>'
                            f'<polygon points="{tri}" fill="{c}" stroke="{c}" stroke-width="{extra}" stroke-linejoin="round"/>')

    def arrow(self, a3, b3, **kw):
        (x1, y1), (x2, y2) = self.P(a3), self.P(b3); self.arrow2(x1, y1, x2, y2, **kw)

    def dash(self, a3, b3, col='#555'):
        (x1, y1), (x2, y2) = self.P(a3), self.P(b3)
        self.ann.append(f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="{col}" stroke-width="1.5" stroke-dasharray="6 5"/>')

    def raw(self, s): self.ann.append(s)

    def badge(self, x, y, kind, s, size=14):
        col = {'ok': '#2e9e6a', 'ng': '#d23c3c', 'warn': '#d08a00', 'info': '#2f6fb8'}[kind]
        sym = {'ok': '✓', 'ng': '✕', 'warn': '!', 'info': 'i'}[kind]
        self.ann.append(f'<circle cx="{x + 11:.1f}" cy="{y - size * 0.35:.1f}" r="11" fill="{col}"/>'
                        f'<text x="{x + 11:.1f}" y="{y - size * 0.35 + 5:.1f}" font-size="15" font-weight="800" text-anchor="middle" fill="#fff">{sym}</text>')
        self.lines(x + 28, y, s if isinstance(s, list) else [s], size)

    def bubble(self, sub, cx, cy, r, anchor3=None, ar=12, caption=None):
        cid = f'c_{self.name}_{len(self.defs)}'
        self.defs.append(f'<clipPath id="{cid}"><circle cx="{cx}" cy="{cy}" r="{r}"/></clipPath>')
        if anchor3 is not None:
            x, y = self.P(anchor3)
            d = math.hypot(cx - x, cy - y) or 1
            ex, ey = cx - (cx - x) / d * r, cy - (cy - y) / d * r
            sx, sy = x + (cx - x) / d * ar, y + (cy - y) / d * ar
            self.ann.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{ar}" fill="none" stroke="{INK}" stroke-width="2"/>'
                            f'<line x1="{sx:.1f}" y1="{sy:.1f}" x2="{ex:.1f}" y2="{ey:.1f}" stroke="{INK}" stroke-width="2"/>')
        self.ann.append(f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="#fff"/>'
                        f'<image href="{REL}/{sub.name}.png" x="{cx - r}" y="{cy - r}" width="{2 * r}" height="{2 * r}" clip-path="url(#{cid})"/>')
        self.ann.extend(f'<g clip-path="url(#{cid})"><g transform="translate({cx - r},{cy - r})">{a}</g></g>' for a in sub.ann)
        self.ann.append(f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="none" stroke="{INK}" stroke-width="2.5"/>')
        if caption: self.text(cx, cy + r + 20, caption, 13.5, 700, 'middle')

    def panel(self, x, y, w, h, title=None):
        self.ann.append(f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" fill="#fff" stroke="{INK}" stroke-width="2"/>')
        if title:
            self.ann.append(f'<rect x="{x}" y="{y}" width="{w}" height="26" rx="10" fill="{INK}"/><rect x="{x}" y="{y + 14}" width="{w}" height="12" fill="{INK}"/>')
            self.text(x + 12, y + 18, title, 13.5, 700, 'start', '#fff', halo=False)

    def plane_matrix(self, o3, ex3, ey3):
        o = np.array(self.P(o3)); a = np.array(self.P(np.add(o3, ex3))) - o; b = np.array(self.P(np.add(o3, ey3))) - o
        return f'matrix({a[0]:.5f},{a[1]:.5f},{b[0]:.5f},{b[1]:.5f},{o[0]:.3f},{o[1]:.3f})'

    def svg(self, cls='fig'):
        return (f'<svg class="{cls}" viewBox="0 0 {self.W} {self.H}" xmlns="http://www.w3.org/2000/svg" font-family=\'{FONT}\'>'
                f'<defs>{"".join(self.defs)}</defs>'
                f'<image href="{REL}/{self.name}.png" x="0" y="0" width="{self.W}" height="{self.H}"/>'
                + ''.join(self.ann) + '</svg>')

def dilate(m, r):
    out = m.copy()
    Hh, Ww = m.shape
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            if dx == dy == 0 or dx * dx + dy * dy > r * r + r: continue
            ys = slice(max(dy, 0), Hh + min(dy, 0)); yd = slice(max(-dy, 0), Hh + min(-dy, 0))
            xs = slice(max(dx, 0), Ww + min(dx, 0)); xd = slice(max(-dx, 0), Ww + min(-dx, 0))
            out[yd, xd] |= m[ys, xs]
    return out

# ================================================================== 部品（組み立てたときの位置。単位 mm）
def hexp(x, y, z0, z1, af):
    r = af / math.sqrt(3); return mf.Manifold.cylinder(z1 - z0, r, r, 6).translate((x, y, z0))

def slot_cross(x, y, z0, z1, r):
    a = P.cube(x - r, x + r, y - 0.35, y + 0.35, z0, z1); b = P.cube(x - 0.35, x + 0.35, y - r, y + r, z0, z1)
    return a + b

def bolt40(x, y, z0):            # 六角ボルト M3×40（頭が下）
    return hexp(x, y, z0, z0 + 2, 5.5) + P.cyl(x, y, z0 + 1.99, z0 + 2 + 40, 1.5, 24)

def screw12(x, y, z0):           # 鍋ネジ M3×12（頭が下、十字は下面）
    head = P.cyl(x, y, z0, z0 + 2, 2.75, 32) - slot_cross(x, y, z0 - 0.1, z0 + 0.9, 2.0)
    return head + P.cyl(x, y, z0 + 1.99, z0 + 2 + 12, 1.5, 24)

def nut(x, y, z0):               # M3 ナイロンナット
    return hexp(x, y, z0, z0 + 4, 5.5) - P.cyl(x, y, z0 - 1, z0 + 5, 1.55, 24)

def washer(x, y, z0, t=1.2):
    return P.cyl(x, y, z0, z0 + t, 4.0) - P.cyl(x, y, z0 - 1, z0 + t + 1, 1.75)

def spacer(x, y, z0, z1):
    return P.cyl(x, y, z0, z1, 3.5) - P.cyl(x, y, z0 - 1, z1 + 1, 1.75)

def m2screw(x, y, z0):           # サーボ付属の小ネジ（頭が上）
    head = P.cyl(x, y, z0, z0 + 1.3, 2.0, 24) - slot_cross(x, y, z0 + 0.6, z0 + 1.4, 1.5)
    return head + P.cyl(x, y, z0 - 8, z0 + 0.01, 1.0, 16)

XS0 = -P.SV_SHAFT_FROM_END; SCX = XS0 + P.SV_L / 2
ZTAB = P.BASE_T + P.SV_BELOW_TAB; ZTOP = ZTAB + 2.5 + 4.3
HOLES = (SCX - P.SV_HOLE / 2, SCX + P.SV_HOLE / 2)

def servo_body():
    hw = P.SV_W / 2 - 0.25
    body = P.cube(XS0 + 0.25, XS0 + P.SV_L - 0.25, AY - hw, AY + hw, P.BASE_T, ZTOP)
    tab = P.cube(SCX - 16.0, SCX + 16.0, AY - hw, AY + hw, ZTAB, ZTAB + 2.5)
    for hx in HOLES: tab -= P.cyl(hx, AY, ZTAB - 1, ZTAB + 4, 1.0, 16)
    top = P.cyl(0, AY, ZTOP - 0.01, ZTOP + 1.5, 5.9) + P.cyl(7.2, AY, ZTOP - 0.01, ZTOP + 1.2, 2.6)
    shaft = P.cyl(0, AY, ZTOP + 1.49, P.HORN_TOP - 4.5, 2.4, 24)
    return body + tab + top + shaft

def wires(length=24):
    x0 = XS0 + P.SV_L - 0.3
    out = []
    for i, c in enumerate(('#7a4a2a', '#d83a32', '#f2c200')):
        y = AY - 0.95 + i * 0.95
        out.append((P.cube(x0, x0 + length, y - 0.45, y + 0.45, P.BASE_T + 0.9, P.BASE_T + 1.9), c))
    return out

def horn(theta):
    hub = P.cyl(0, 0, P.HORN_TOP - 4.6, P.HORN_TOP + 1.5, 3.6)
    arm = P.ext(mf.CrossSection.batch_hull([P.circle2(0, 0, 3.0), P.circle2(0, 12.0, 2.0)]), P.HORN_TOP, P.HORN_TOP + 1.5)
    for y in (5.0, 8.0, 11.0): arm -= P.cyl(0, y, P.HORN_TOP - 1, P.HORN_TOP + 3, 0.5, 12)
    h = (hub + arm) - P.cyl(0, 0, P.HORN_TOP - 1, P.HORN_TOP + 2, 1.0, 16)
    return h.rotate((0, 0, theta)).translate((0, AY, 0))

def zip_tie_local(y):
    ring = P.cube(-4.65, 4.65, y - 1.0, y + 1.0, -0.9, 3.9) - P.cube(-3.75, 3.75, y - 1.5, y + 1.5, 0.0, 3.0)
    head = P.cube(0.8, 4.9, y - 1.6, y + 1.6, 3.0, 5.4)
    return ring + head

def lever_at(theta, dz=0.0):
    return P.lever_part().rotate((0, 0, theta)).translate((0, AY, P.HORN_TOP + dz))

def ties_at(theta, dz=0.0):
    t = zip_tie_local(0.25 * P.LEVER) + zip_tie_local(0.5 * P.LEVER)
    return t.rotate((0, 0, theta)).translate((0, AY, P.HORN_TOP + dz))

def tip_xy(th):
    t = math.radians(th); return (-P.LEVER * math.sin(t), AY + P.LEVER * math.cos(t))

def link_dy(th):
    tx, ty = tip_xy(th); return ty + math.sqrt(P.LINK ** 2 - tx ** 2) - P.PIN_OUT_Y

def link_at(th, dy, dz=0.0):
    tx, ty = tip_xy(th); px, py = 0.0, P.PIN_OUT_Y + dy
    ang = math.degrees(math.atan2(px - tx, py - ty))
    return P.link_part().rotate((0, 0, -ang)).translate((tx, ty, P.HORN_TOP + 3 + dz))

Z_PL0 = P.BASE_T + 0.3                 # 顔プレートの下面
Z_BOSS = Z_PL0 + P.PL_T + P.BOSS_H     # ボスの上面
Z_LINK = P.HORN_TOP + 3                # リンクの下面

def assembly(th, ex=None):
    """クランク角 th の組み立て状態。ex: {部品名: (dx,dy,dz)} で分解図用にずらす"""
    ex = ex or {}
    dy = link_dy(th); py = P.PIN_OUT_Y + dy; tx, ty = tip_xy(th)
    d = {
        'ub': P.upper_base(), 'lb': P.lower_base(), 'plate': P.plate(dy),
        'bolt40': bolt40(0, py, Z_PL0 + 0.1),
        'spacer': spacer(0, py, Z_BOSS, Z_LINK - 1.0), 'washer1': washer(0, py, Z_LINK - 1.0, 1.0),
        'link': link_at(th, dy), 'washer2': washer(0, py, Z_LINK + 3), 'nut1': nut(0, py, Z_LINK + 4.2),
        'servo': servo_body(), 'horn': horn(th), 'lever': lever_at(th), 'ties': ties_at(th),
        'screw12': screw12(tx, ty, P.HORN_TOP - 2), 'nut2': nut(tx, ty, Z_LINK + 3),
    }
    for k, v in ex.items():
        if k in d: d[k] = d[k].translate(v)
    return d

COLOR = {'ub': NEW, 'lb': NEW, 'plate': NEW, 'bolt40': MET, 'spacer': NEW, 'washer1': NEW, 'link': NEW, 'washer2': NEW,
         'nut1': MET, 'servo': SV, 'horn': WHITE, 'lever': NEW, 'ties': WHITE, 'screw12': MET, 'nut2': MET}
OLDC = {NEW: OLD, MET: MET_OLD, SV: SV_OLD, WHITE: '#f6f6f3'}

def add_asm(f, d, new=(), keys=None, wires_ex=None, old_all=False):
    for k in (keys or d.keys()):
        c = COLOR[k]
        if old_all or (k not in new): c = OLDC.get(c, c)
        f.add(d[k], c)
    if wires_ex is not None:
        for m, c in wires():
            f.add(m.translate(wires_ex), c)

def bbox_pts(ms):
    pts = []
    for m in ms:
        b = m.bounding_box()
        for x in (b[0], b[3]):
            for y in (b[1], b[4]):
                for z in (b[2], b[5]): pts.append((x, y, z))
    return pts

# ================================================================== 顔の絵（SVG。顔プレートの面に貼り付けて描く）
def face_art(dy=0.0):
    K = P.K; fc = P.FACE_CY + dy
    Y = lambda y: -y
    o = f'<rect x="{-P.PL_W / 2}" y="{Y(P.SHOULDER_TOP + dy):.2f}" width="{P.PL_W}" height="{P.SHOULDER_TOP:.2f}" fill="#f2c200"/>'
    hat = ''
    for h in P.HAT:
        if h[0] == 'rect': hat += f'<rect x="{h[1]:.2f}" y="{Y(h[4] + dy):.2f}" width="{h[2] - h[1]:.2f}" height="{h[4] - h[3]:.2f}"/>'
        else: hat += f'<circle cx="{h[1]:.2f}" cy="{Y(h[2] + dy):.2f}" r="{h[3]:.2f}"/>'
    o += f'<g fill="#ffffff" stroke="#b9b9b9" stroke-width="0.35">{hat}</g>'
    o += f'<circle cx="0" cy="{Y(fc):.2f}" r="{P.FACE_R}" fill="#c4875a" stroke="#8a5a36" stroke-width="0.35"/>'
    o += (f'<g transform="translate(0,{Y(fc):.2f}) scale({K:.3f})">'
          '<ellipse cx="-13" cy="4" rx="4.6" ry="3.4" fill="#ea8b78"/><ellipse cx="13" cy="4" rx="4.6" ry="3.4" fill="#ea8b78"/>'
          '<ellipse cx="-7.5" cy="-4" rx="2.6" ry="3.3" fill="#1c1410"/><circle cx="-6.7" cy="-5" r="0.9" fill="#fff"/>'
          '<ellipse cx="7.5" cy="-4" rx="2.6" ry="3.3" fill="#1c1410"/><circle cx="8.3" cy="-5" r="0.9" fill="#fff"/>'
          '<path transform="translate(0,7) scale(0.68)" d="M0,0 C-6,-6 -16,-5 -21,4 C-14,1 -7,6 0,3 C7,6 14,1 21,4 C16,-5 6,-6 0,0 Z" fill="#2b1a12"/></g>')
    return o

# ================================================================== 図
FIGS = {}
def done(f):
    f.render(); FIGS[f.name] = f; print('  ', f.name); return f

def make_tiles():
    tiles = {}
    def tile(key, items, az=35, el=32, W=230, H=160, pad=16):
        f = Fig('tile_' + key, W, H, az, el)
        for m, c in items: f.add(m, c)
        f.fit((pad, pad, pad, pad)); done(f); tiles[key] = f
    T = lambda m: P.to_bed(m)
    tile('A', [(T(P.upper_base()), NEW)])
    tile('B', [(T(P.lower_base()), NEW)])
    tile('C', [(T(P.plate()), NEW)])
    tile('D', [(T(P.lever_part()), NEW)])
    tile('E', [(T(P.link_part()), NEW)])
    tile('F', [(T(P.spacers()), NEW)])
    tile('G', [(bolt40(0, 0, 0).rotate((0, 90, 0)), MET)], az=20, el=30)
    tile('H', [(screw12(0, 0, 0).rotate((0, 90, 0)), MET)], az=20, el=30)
    tile('J', [(nut(-5, 0, 0), MET), (nut(5, 0, 0), MET)], el=45)
    sv = servo_body().translate((0, -AY, 0)) + horn(180).translate((0, -AY, 0))
    items = [(servo_body().translate((0, -AY, 0)), SV), (horn(0).translate((0, -AY, 0)), WHITE)]
    items += [(m.translate((0, -AY, 0)), c) for m, c in wires(30)]
    items += [(m2screw(-14, 14, 0), MET), (m2screw(-8, 14, 0), MET)]
    tile('K', items, el=30)
    tie = P.cube(0, 70, -1.0, 1.0, 0, 0.9) + P.cube(-4, 0, -1.6, 1.6, 0, 2.4)
    tile('L', [(tie, WHITE), (tie.translate((0, 6, 0)), WHITE)], el=50)
    return tiles

def tc(m):
    b = m.bounding_box(); return ((b[0] + b[3]) / 2, (b[1] + b[4]) / 2, b[5])

def fig_overview():
    th = 180
    ex = {'plate': (0, 0, 15), 'bolt40': (0, 0, 15), 'spacer': (0, 0, 30), 'washer1': (0, 0, 36), 'link': (0, 0, 44),
          'washer2': (0, 0, 50), 'nut1': (0, 0, 56), 'servo': (0, 0, 10), 'horn': (0, 0, 18), 'lever': (0, 0, 36),
          'ties': (0, 0, 36), 'nut2': (0, 0, 52)}
    d = assembly(th, ex)
    f = Fig('overview', 900, 640, az=38, el=30)
    add_asm(f, d, new=set(d.keys()), wires_ex=(0, 0, 10))
    f.fit((60, 40, 60, 40))
    L = [('A', d['ub'], (P.BASE_W / 2, -30, P.BASE_T), (60, 40), '上ベース'),
         ('B', d['lb'], (-P.BASE_W / 2, P.LB_BOT + 12, P.BASE_T), (-60, 40), '下ベース'),
         ('C', d['plate'], (P.PL_W / 2, 8, Z_PL0 + 15 + 3), (60, -30), '顔プレート'),
         ('G', None, (1.5, P.PIN_OUT_Y + link_dy(th), Z_BOSS + 15 + 10), (70, 30), 'ボルト M3×40'),
         ('F', d['spacer'], None, (70, 0), 'スペーサー'),
         ('E', d['link'], None, (-70, -30), 'リンク'),
         ('J', d['nut1'], None, (60, -10), 'ナット'),
         ('K', d['servo'], (SCX + 16, AY, ZTAB + 10 + 2.5), (70, 40), 'サーボ'),
         ('D', d['lever'], None, (-70, -10), 'レバー'),
         ('H', d['screw12'], (tip_xy(th)[0] + 2.75, tip_xy(th)[1], P.HORN_TOP - 1), (-70, 30), 'ネジ M3×12'),
         ('L', d['ties'], None, (-70, 30), '結束バンド')]
    for k, m, p, (dx, dy_), t in L:
        f.label(p if p is not None else tc(m), k, dx, dy_, txt=t)
    py = P.PIN_OUT_Y + link_dy(th)
    f.dash((0, py, Z_BOSS + 15), (0, py, Z_LINK + 56 + 5))
    tx, ty = tip_xy(th)
    f.dash((tx, ty, P.HORN_TOP), (tx, ty, Z_LINK + 52 + 5))
    f.text(20, 628, 'A〜F は 3D プリントする部品、G・H・J・L は買う部品、K は持っているサーボ', 13.5, 700)
    return done(f)

def fig_print_bed():
    f = Fig('s_print', 900, 500, az=30, el=42)
    bed = P.cube(-95, 95, -95, 95, -2, 0)
    f.add(bed, '#d9dde3')
    lay = [(P.upper_base(), (-58, 28)), (P.lower_base(), (2, 32)), (P.plate(), (48, 28)), (P.lever_part(), (78, 40)),
           (P.link_part(), (78, -40)), (P.spacers(), (-20, -55))]
    for m, (x, y) in lay:
        f.add(P.to_bed(m).translate((x, y, 0)), NEW)
    f.fit((40, 30, 40, 30))
    for k, (x, y), (dx, dy) in zip('ABCDEF', [(-58, 28), (2, 32), (48, 28), (78, 40), (78, -40), (-20, -55)],
                                   [(-50, -50), (-10, -80), (20, -95), (60, -50), (60, 30), (-60, 40)]):
        f.label((x, y, 4), k, dx, dy)
    f.text(450, 488, 'すべて平らな面を下にして置く。サポートは不要（F だけブリムを付ける）', 14, 700, 'middle')
    return done(f)

def fig_s3_bolt():
    """③ 顔プレートにボルトを入れる（裏返して上から差す）"""
    f = Fig('s3_bolt', 900, 540, az=40, el=32)
    flip = lambda m: m.rotate((0, 180, 0)).translate((0, 0, Z_PL0 + P.PL_T + P.BOSS_H))
    plate = flip(P.plate())
    f.add(plate, NEW)
    zf = Z_PL0 + P.PL_T + P.BOSS_H - Z_PL0       # 裏返したときのくぼみ面の高さ (=6)
    b = bolt40(0, P.PIN_OUT_Y, 0).rotate((0, 180, 0)).translate((0, 0, zf + 2 + 40 + 30))
    f.add(b, MET)
    f.fit((80, 30, 380, 50))
    f.arrow((9, P.PIN_OUT_Y, zf + 42), (9, P.PIN_OUT_Y, zf + 10))
    f.dash((0, P.PIN_OUT_Y, zf + 30), (0, P.PIN_OUT_Y, zf))
    f.label((-P.PL_W / 2, 10, zf), 'C', -50, -20)
    f.label((2.7, P.PIN_OUT_Y, zf + 30 + 41), 'G', 50, -20)
    f.note((-4, P.PIN_OUT_Y, zf), ['六角のくぼみ', '（参加者から見える面）'], -60, 36, anchor='end')
    f.text(30, 40, '裏返して置く', 16, 800)
    s = Fig('s3_bolt_zoom', 300, 300, az=35, el=35)
    s.add(P.plate(), OLD); s.add(bolt40(0, P.PIN_OUT_Y, Z_PL0 + 0.1), MET)
    s.fit((0, 0, 0, 0), pts=[(-14, P.PIN_OUT_Y - 12, 0), (14, P.PIN_OUT_Y + 12, 30)])
    done(s)
    f.bubble(s, 720, 250, 150, caption='表に返すと、ボルトが真上に立つ')
    return done(f)

def fig_s4_rail():
    f = Fig('s4_rail', 900, 500, az=35, el=30)
    f.add(P.upper_base(), NEW)
    lift = 70
    f.add(P.plate(lift), OLD); f.add(bolt40(0, P.PIN_OUT_Y + lift, Z_PL0 + 0.1), MET_OLD)
    f.fit((40, 30, 360, 30))
    f.arrow((P.PL_W / 2 + 14, P.PL_BOT_OUT + lift + 10, 10), (P.PL_W / 2 + 14, P.PL_BOT_OUT + 8, 10))
    f.label((P.BASE_W / 2, -60, P.BASE_T), 'A', 50, 30)
    f.label((-P.PL_W / 2, 10 + lift, Z_PL0 + 3), 'C', -50, -20)
    f.note((-P.PL_W / 2 - 2, P.RAIL_TOP, P.BASE_T + 3), ['レールの上の口から', '差し込む'], -120, -40)
    # 断面パネル
    x0, y0, w, h = 560, 30, 320, 250
    f.panel(x0, y0, w, h, '断面（レールを上から見たところ）')
    sc = 5.6; cx, by = x0 + w / 2, y0 + 190
    def R_(xa, xb, za, zb, fill, sw=1.6):
        f.raw(f'<rect x="{cx + xa * sc:.1f}" y="{by - zb * sc:.1f}" width="{(xb - xa) * sc:.1f}" height="{(zb - za) * sc:.1f}" fill="{fill}" stroke="{INK}" stroke-width="{sw}"/>')
    gi = P.PL_W / 2 + 0.4
    R_(-P.BASE_W / 2, P.BASE_W / 2, 0, P.BASE_T, OLD)
    for s_ in (1, -1):
        a, b_ = sorted((s_ * gi, s_ * (gi + P.WALL_W))); R_(a, b_, P.BASE_T, P.BASE_T + P.GROOVE_H, OLD)
        a, b_ = sorted((s_ * (gi - P.LIP_W), s_ * (gi + P.WALL_W))); R_(a, b_, P.BASE_T + P.GROOVE_H, P.BASE_T + P.GROOVE_H + P.LIP_T, OLD)
    R_(-P.PL_W / 2, P.PL_W / 2, Z_PL0, Z_PL0 + P.PL_T, NEW)
    f.raw(f'<line x1="{cx - 150}" y1="{by + 22}" x2="{cx + 150}" y2="{by + 22}" stroke="#888" stroke-width="1"/>')
    f.text(cx, by + 38, 'モニター（天板）の背面', 12.5, 700, 'middle', '#666')
    f.text(cx, by - (Z_PL0 + P.PL_T) * sc - 10, '顔プレート C', 13, 800, 'middle')
    f.text(cx + (gi + 2) * sc, by - 60, 'つば', 13, 700, 'middle')
    f.lines(x0 + 14, y0 + 52, ['すき間は片側 0.3〜0.4 mm。', 'つばが板の両端を押さえる。'], 13)
    f.badge(560, 330, 'ok', ['指で押すとスッと上下に動く'])
    f.badge(560, 375, 'ng', ['固い・引っかかる → 板の両端を', '紙やすりで少し削る'])
    return done(f)

def fig_s5_servo():
    f = Fig('s5_servo', 900, 560, az=35, el=32)
    f.add(P.lower_base(), NEW)
    up = 26
    f.add(servo_body().translate((0, 0, up)), SV)
    for m, c in wires(): f.add(m.translate((0, 0, up)), c)
    for hx in HOLES[:1]: f.add(m2screw(hx, AY, ZTAB + 2.5 + up + 22), MET)
    f.fit((80, 50, 320, 40))
    for hx in HOLES[:1]:
        f.dash((hx, AY, ZTAB + 2.5 + up + 14), (hx, AY, ZTAB))
        f.arrow((hx + 5, AY, ZTAB + up + 34), (hx + 5, AY, ZTAB + up + 12), w=5, head=13)
    f.arrow((SCX + 26, AY, ZTOP + up - 4), (SCX + 26, AY, ZTOP - 2))
    # 軸と台形の出っぱりが一直線
    f.dash((0, AY, P.BASE_T + 0.1), (0, P.RAIL_BOT + 12, P.BASE_T + 0.1), col='#2e9e6a')
    f.dash((0, AY, P.HORN_TOP - 4.5 + up), (0, AY, P.BASE_T), col='#2e9e6a')
    f.label((-P.BASE_W / 2, AY - 10, P.BASE_T), 'B', -50, 30)
    f.label((XS0, AY - 6, ZTOP + up - 6), 'K', -60, -10)
    f.label((HOLES[0] - 2, AY, ZTAB + 2.5 + up + 23.3), 'K', -60, -20, txt='付属の小ネジ ×1')
    f.note((0, AY, P.HORN_TOP - 4.5 + up), ['ギザギザの軸（出力軸）'], 40, -50)
    f.note((0, P.RAIL_BOT + 8, P.BASE_T), ['台形の出っぱり'], 40, -40)
    f.note((XS0 + P.SV_L + 14, AY, P.BASE_T + 1.4), ['配線は柱の縦の溝に通して下ろし、', '柱の下の窓・床の切り欠きから出す'], 50, 50)
    x0 = 610
    f.badge(x0, 110, 'ok', ['ギザギザの軸と台形の出っぱりが', '一直線（緑の点線）になる向き'])
    f.badge(x0, 190, 'info', ['耳を柱に載せ、軸の側の耳だけ', '付属の小ネジ 1 本で留める'])
    f.badge(x0, 270, 'warn', ['ネジは軽く締める。', '締めすぎると柱が割れる'])
    return done(f)

def fig_s6_calib():
    f = Fig('s6_calib', 900, 560, az=35, el=34)
    f.add(P.lower_base(), OLD); f.add(servo_body(), SV_OLD)
    for m, c in wires(): f.add(m, c)
    up = 22
    f.add(horn(180).translate((0, 0, up)), WHITE)
    f.fit((40, 30, 360, 60), pts=bbox_pts([P.lower_base(), servo_body().translate((0, 0, 30))]))
    f.arrow((-9, AY, P.HORN_TOP + up), (-9, AY, P.HORN_TOP + 4), w=5, head=13)
    f.dash((0, AY, P.HORN_TOP + up - 5), (0, AY, P.HORN_TOP - 4))
    f.note((0, AY - 12, P.HORN_TOP + 1.5 + up), ['ホーンの腕を', '真下（台形と反対側）に'], -40, -30, anchor='end')
    f.arrow((-P.BASE_W / 2 - 6, AY - 10, P.BASE_T), (-P.BASE_W / 2 - 6, AY + 25, P.BASE_T), col='#888', w=4, head=12)
    _x, _y = f.P((-P.BASE_W / 2 - 6, AY + 25, P.BASE_T))
    f.text(_x - 6, _y - 10, '上ベースの方向（台形の出っぱり）', 13, 700, 'end', '#666')
    # 右のパネル：Arduino とシリアルモニタ
    x0, y0, w = 560, 40, 320
    f.panel(x0, y0, w, 210, '① Arduino から角度を送る')
    f.lines(x0 + 14, y0 + 52, ['サーボを Arduino につなぎ（茶 GND・赤 5V・', '黄 ~9）、シリアルモニタを開く。'], 13)
    f.raw(f'<rect x="{x0 + 14}" y="{y0 + 96}" width="{w - 28}" height="56" rx="6" fill="#1f2430"/>'
          f'<text x="{x0 + 26}" y="{y0 + 118}" font-size="13" fill="#9fb3c8" font-family="Consolas,monospace">115200 baud ・ 改行 (New Line)</text>'
          f'<text x="{x0 + 26}" y="{y0 + 142}" font-size="17" font-weight="700" fill="#fff" font-family="Consolas,monospace">C180  ⏎</text>')
    f.lines(x0 + 14, y0 + 176, ['サーボが「隠れる角度」で止まる。', '止まったまま次へ（電源は切らない）'], 13)
    f.panel(x0, y0 + 230, w, 140, '② その状態でホーンを挿す')
    f.lines(x0 + 14, y0 + 282, ['ホーンの腕を真下に向けて', '軸にまっすぐ押し込む。', '向きがずれたら抜いて挿し直す。'], 13)
    f.badge(x0, y0 + 410, 'warn', ['サーボの軸を手で回さない', '（中の歯車が傷む）'])
    return done(f)

def fig_s7_lever():
    f = Fig('s7_lever', 900, 560, az=35, el=34)
    f.add(P.lower_base(), OLD); f.add(servo_body(), SV_OLD); f.add(horn(180), '#f6f6f3')
    for m, c in wires(): f.add(m, c)
    up = 20
    f.add(lever_at(180, up), NEW)
    f.fit((40, 30, 360, 40), pts=bbox_pts([P.lower_base(), servo_body().translate((0, 0, 28))]))
    f.arrow((9, AY - 10, P.HORN_TOP + up), (9, AY - 10, P.HORN_TOP + 5), w=5, head=13)
    f.label((-6, AY - 18, P.HORN_TOP + up + 3), 'D', -60, -30)
    f.note((0, AY, P.HORN_TOP + up + 3), ['中央の穴（ホーンのネジ用）'], 60, -50)
    s = Fig('s7_zoom', 320, 320, az=20, el=-40)
    s.add(horn(180), WHITE); s.add(lever_at(180), NEW); s.add(ties_at(180), '#ffffff')
    s.fit((0, 0, 0, 0), pts=[(-10, AY - 26, P.HORN_TOP - 5), (10, AY + 6, P.HORN_TOP + 6)])
    done(s)
    f.bubble(s, 720, 220, 160, caption='裏から見たところ（結束バンド L ×2）')
    f.badge(570, 440, 'info', ['ホーンの腕をレバー裏のくぼみに入れ、', '結束バンドを 2 つの穴に通して締める'])
    f.badge(570, 500, 'warn', ['結束バンドは幅 2 mm 以下のもの', '（穴は直径 2.2 mm）。余りは切る'])
    return done(f)

def fig_s8_join():
    f = Fig('s8_join', 900, 600, az=35, el=32)
    th = 180
    d = assembly(th)
    up = 26
    upper = ['ub', 'plate', 'bolt40']; lower = ['lb', 'servo', 'horn', 'lever', 'ties']
    d['plate'] = P.plate(0); d['bolt40'] = bolt40(0, P.PIN_OUT_Y, Z_PL0 + 0.1)
    for k in lower: d[k] = d[k].translate((0, 0, up))
    add_asm(f, d, new={'lb'}, keys=upper + lower, wires_ex=(0, 0, up))
    f.fit((40, 30, 360, 30))
    f.arrow((-16, P.RAIL_BOT - 8, up + 2), (-16, P.RAIL_BOT - 8, 5))
    f.arrow((16, P.RAIL_BOT - 8, up + 2), (16, P.RAIL_BOT - 8, 5))
    f.label((P.BASE_W / 2, -40, P.BASE_T), 'A', 50, -30)
    f.label((P.BASE_W / 2, P.LB_BOT + 10, P.BASE_T + up), 'B', 50, 30)
    s = Fig('s8_zoom', 300, 300, az=30, el=55)
    s.add(P.upper_base(), OLD); s.add(P.lower_base().translate((0, 0, 9)), NEW)
    s.fit((0, 0, 0, 0), pts=[(-20, P.RAIL_BOT - 16, 0), (20, P.RAIL_BOT + 16, 10)])
    s.arrow((0, P.RAIL_BOT + 6, 16), (0, P.RAIL_BOT + 6, 4), w=5, head=12)
    done(s)
    f.bubble(s, 730, 210, 145, anchor3=(0, P.RAIL_BOT + 5, P.BASE_T), ar=18, caption='台形の出っぱりを溝に上から押し込む')
    f.badge(590, 430, 'ok', ['2 枚が同じ高さになり、', '机の上で平らに並ぶ'])
    f.badge(590, 490, 'info', ['ゆるいときは、裏から', 'マスキングテープで仮止めしてよい'])
    return done(f)

def fig_s9_link():
    f = Fig('s9_link', 900, 640, az=40, el=30)
    th = 180
    ex = {'spacer': (0, 0, 22), 'washer1': (0, 0, 30), 'link': (0, 0, 40), 'washer2': (0, 0, 50), 'nut1': (0, 0, 60)}
    d = assembly(th, ex)
    keys = ['ub', 'lb', 'plate', 'bolt40', 'servo', 'horn', 'lever', 'ties', 'spacer', 'washer1', 'link', 'washer2', 'nut1']
    add_asm(f, d, new={'spacer', 'washer1', 'link', 'washer2', 'nut1'}, keys=keys, wires_ex=(0, 0, 0))
    py = P.PIN_OUT_Y + link_dy(th)
    f.fit((40, 40, 330, 30), pts=bbox_pts([d['lb'], d['nut1'], P.plate(-P.STROKE), d['link']]))
    f.dash((0, py, Z_BOSS), (0, py, Z_LINK + 70))
    xr = P.PL_W / 2 + 26
    f.arrow((xr, 10, Z_PL0 + 2), (xr, 10 - P.STROKE, Z_PL0 + 2), col='#888', w=5, head=13)
    _x, _y = f.P((xr, 10 - P.STROKE / 2, Z_PL0 + 2))
    f.lines(_x + 14, _y + 20, ['① 顔プレートを', 'いちばん下まで下げる'], 14)
    f.label(tc(d['nut1']), 'J', 60, -6, txt='ナット')
    f.label(tc(d['washer2']), 'F', 70, 6, txt='座金')
    f.label(tc(d['washer1']), 'F', 70, 6, txt='座金')
    f.label((3.5, py, Z_BOSS + 22 + 13), 'F', 70, 10, txt=['スペーサー', '26 mm（目安）'])
    f.label((-2, py - 30, Z_LINK + 40 + 3), 'E', -70, -30, txt='リンク')
    _x, _y = f.P((0, py, Z_LINK + 70))
    f.text(_x - 14, _y - 6, '② 下から順に通す', 14, 800, 'end')
    x0 = 610
    f.panel(x0, 40, 270, 200, '通す順番（下から上へ）')
    for i, s_ in enumerate(['ナット J（ゆるみ止め）', '座金 F', 'リンク E（丸い穴）', '座金 F', 'スペーサー F（26 mm）', 'ボルト G（下から立っている）']):
        f.text(x0 + 16, 82 + i * 27, f'{6 - i}. {s_}', 13.5, 700)
    f.badge(x0, 290, 'warn', ['ナットは締めすぎない。', 'リンクが指で軽く回る所で止める'])
    f.badge(x0, 350, 'info', ['リンクの反対の端は、', 'まだつながなくてよい（次の手順）'])
    return done(f)

def fig_s9_side():
    """スペーサーの長さの確認：横から見る"""
    f = Fig('s9_side', 900, 330, az=90, el=0)
    d = assembly(180)
    for k in ('ub', 'lb', 'plate', 'bolt40', 'spacer', 'washer1', 'link', 'washer2', 'nut1', 'servo', 'horn', 'lever', 'screw12', 'nut2'):
        f.add(d[k], OLDC.get(COLOR[k], COLOR[k]) if k not in ('link', 'spacer', 'washer1') else COLOR[k])
    py = P.PIN_OUT_Y + link_dy(180); tx, ty = tip_xy(180)
    f.fit((60, 40, 60, 60), pts=[(0, ty - 12, 0), (0, py + 14, 46)])
    a, b = f.P((0, ty - 8, Z_LINK + 1.5)), f.P((0, py + 10, Z_LINK + 1.5))
    f.raw(f'<line x1="{a[0] - 30:.1f}" y1="{a[1]:.1f}" x2="{b[0] + 30:.1f}" y2="{b[1]:.1f}" stroke="#2e9e6a" stroke-width="2" stroke-dasharray="8 5"/>')
    f.text(b[0] + 34, b[1] + 5, '水平', 15, 800, 'start', '#2e9e6a')
    f.note((0, py, (Z_BOSS + Z_LINK) / 2), ['スペーサー F'], 40, 60)
    f.note((0, ty, P.HORN_TOP + 1.5), ['レバー D'], -40, 60, anchor='end')
    f.text(20, 26, '横から見たところ（左が下、右が上）', 14, 800)
    f.text(20, 318, 'リンクが斜めのとき：顔プレート側が高い → 短いスペーサーに。低い → 長いものか座金を 1 枚足す（22〜30 mm を用意してある）', 13, 700)
    return done(f)

def fig_s10_tip():
    f = Fig('s10_tip', 900, 520, az=40, el=24)
    th = 180
    tx, ty = tip_xy(th)
    d = assembly(th, {'screw12': (0, 0, -22), 'nut2': (0, 0, 18)})
    keys = ['ub', 'lb', 'plate', 'bolt40', 'spacer', 'washer1', 'link', 'washer2', 'nut1', 'servo', 'horn', 'lever', 'ties', 'screw12', 'nut2']
    add_asm(f, d, new={'screw12', 'nut2'}, keys=keys, wires_ex=(0, 0, 0))
    f.fit((140, 30, 340, 20), pts=[(-20, ty - 16, -10), (20, ty + 40, 60)])
    f.dash((tx, ty, P.HORN_TOP - 24), (tx, ty, Z_LINK + 3 + 22))
    f.arrow((tx - 9, ty, P.HORN_TOP - 16), (tx - 9, ty, P.HORN_TOP - 4), w=5, head=12)
    f.arrow((tx - 9, ty, Z_LINK + 3 + 24), (tx - 9, ty, Z_LINK + 5), w=5, head=12)
    f.label((2.7, ty, P.HORN_TOP - 24 + 1), 'H', -70, 20, txt='ネジ M3×12（下から）')
    f.label((2.7, ty, Z_LINK + 3 + 18 + 4), 'J', -70, -10, txt='ナット（上から）')
    x0 = 590
    f.raw(f'<rect x="{x0 - 14}" y="40" width="310" height="250" rx="10" fill="#fff" stroke="{INK}" stroke-width="2"/>')
    f.badge(x0, 80, 'info', ['リンク E の下の穴を、', 'レバー D の先の穴に重ねる'])
    f.badge(x0, 150, 'warn', ['締めすぎない。2 か所とも', 'リンクが軽く回るところで止める'])
    f.badge(x0, 220, 'ok', ['ナイロンナットなので、', '少しゆるめでも外れない'])
    return done(f)

def fig_s11_motion():
    figs = []
    pts = bbox_pts([P.upper_base(), P.lower_base(), P.plate(0), assembly(0)['nut1'], assembly(90)['link']])
    for th, name in ((180, 's11_hide'), (90, 's11_mid'), (0, 's11_up')):
        f = Fig(name, 330, 250, az=30, el=24)
        add_asm(f, assembly(th), new={'plate', 'link', 'lever'},
                keys=['ub', 'lb', 'plate', 'bolt40', 'spacer', 'washer1', 'link', 'washer2', 'nut1', 'servo', 'horn', 'lever', 'ties', 'screw12', 'nut2'],
                wires_ex=(0, 0, 0))
        f.fit((8, 8, 8, 8), pts=pts)
        if th == 0:
            a = f.P((P.PL_W / 2 + 6, P.PL_TOP_OUT, Z_PL0)); b = f.P((P.PL_W / 2 + 6, P.PL_TOP_OUT - P.STROKE, Z_PL0))
            f.raw(f'<line x1="{a[0]:.1f}" y1="{a[1]:.1f}" x2="{b[0]:.1f}" y2="{b[1]:.1f}" stroke="{ACC}" stroke-width="2"/>')
            f.text((a[0] + b[0]) / 2 + 8, (a[1] + b[1]) / 2 + 16, '44 mm', 14, 800, 'start', ACC)
        figs.append(done(f))
    return figs

def laptop_lid():
    lid = P.cube(-60, 245, -208, 0, -5, 0)
    lid = lid - P.cube(-50, 235, -196, -10, -5.6, -4.6)
    scr = P.cube(-50, 235, -196, -10, -4.95, -4.6)
    cam = P.cyl(92.5, -5, -5.3, -4.9, 1.3, 16)
    return lid, scr, cam

def fig_s12_face():
    f = Fig('s12_face', 900, 460, az=25, el=55)
    flip = lambda m: m.rotate((0, 180, 0)).translate((0, 0, Z_BOSS))
    f.add(flip(P.plate()), OLD); f.add(flip(bolt40(0, P.PIN_OUT_Y, Z_PL0 + 0.1)), MET_OLD)
    zf = Z_BOSS - Z_PL0
    f.fit((40, 20, 420, 20))
    M = f.plane_matrix((0, 0, zf + 0.01), (1, 0, 0), (0, -1, 0))
    f.raw(f'<g transform="{M}" opacity="0.97">{face_art(0)}</g>')
    f.note((-P.PL_W / 2, P.SHOULDER_TOP - 3, zf), ['黄色い帯の下の端を', '四角い部分の上の角に合わせる'], -30, 70, anchor='end')
    f.note((3, P.PIN_OUT_Y, zf), ['六角のくぼみがある面に貼る', '（参加者から見える面）'], 40, 70)
    # 型紙
    x0, y0 = 520, 40
    f.panel(x0, y0, 360, 230, '① 型紙を実寸で印刷して切る')
    f.raw(f'<g transform="translate({x0 + 80},{y0 + 140}) scale(2.2)">' + face_art(-P.FACE_CY) + '</g>')
    f.lines(x0 + 160, y0 + 70, ['顔の型紙.svg を', '「実際のサイズ（100%）」で', '印刷する。', '50 mm の線を定規で確かめ、', '灰色の線に沿って切る。'], 13)
    f.badge(x0, y0 + 280, 'info', ['② 普通紙（薄い紙）にスティックのりで', '　端までしっかり貼る'])
    f.badge(x0, y0 + 345, 'warn', ['厚紙やシールは使わない。', 'レールの中でこすれて動きが重くなる'])
    return done(f)

def fig_s13_tape():
    f = Fig('s13_tape', 420, 420, az=30, el=-50)
    f.add(P.upper_base(), OLD); f.add(P.lower_base(), OLD)
    for (y0, y1) in ((-78, -12), (P.LB_BOT + 6, P.RAIL_BOT - 6)):
        f.add(P.cube(-18, 18, y0, y1, -0.8, 0.0), '#cfe6ff')
    f.fit((20, 20, 20, 20), pts=bbox_pts([P.upper_base(), P.lower_base()]))
    f.text(210, 405, 'ベースの裏に、はがせる両面テープを 2 か所', 13.5, 800, 'middle')
    return done(f)

def fig_s13_mount():
    f = Fig('s13_mount', 640, 460, az=-22, el=16, mode='upright')
    lid, scr, cam = laptop_lid()
    f.add(lid, '#6b7079')
    d = assembly(180)
    add_asm(f, d, old_all=True, keys=['ub', 'lb', 'plate', 'bolt40', 'spacer', 'washer1', 'link', 'washer2', 'nut1', 'servo', 'horn', 'lever', 'ties', 'screw12', 'nut2'], wires_ex=(0, 0, 0))
    f.fit((20, 60, 20, 20), pts=bbox_pts([P.cube(-60, 245, -208, 10, -5, 40)]))
    # 寸法：上端から 5 mm
    xa = -P.BASE_W / 2 - 4
    a = f.P((xa, 0, 0)); b = f.P((xa, P.RAIL_TOP, 0))
    f.raw(f'<line x1="{a[0] - 40:.1f}" y1="{a[1]:.1f}" x2="{a[0] + 4:.1f}" y2="{a[1]:.1f}" stroke="{ACC}" stroke-width="1.5"/>'
          f'<line x1="{b[0] - 40:.1f}" y1="{b[1]:.1f}" x2="{b[0] + 4:.1f}" y2="{b[1]:.1f}" stroke="{ACC}" stroke-width="1.5"/>')
    f.text(a[0] - 46, a[1] - 4, '上端から 5 mm 下', 13.5, 800, 'end', ACC)
    c = f.P((92.5, 0, 0))
    f.raw(f'<line x1="{c[0]:.1f}" y1="{c[1] - 4:.1f}" x2="{c[0]:.1f}" y2="{c[1] - 28:.1f}" stroke="{INK}" stroke-width="1.2"/><circle cx="{c[0]:.1f}" cy="{c[1]:.1f}" r="3" fill="{INK}"/>')
    f.text(c[0], c[1] - 34, '中央（表にカメラ）は避ける', 13.5, 700, 'middle')
    f.text(20, 24, '背面から見たところ（参加者から見て右上 ＝ 背面から見て左上）', 13.5, 800)
    a = f.P((XS0 + P.SV_L + 20, AY, P.BASE_T + 1.4))
    f.raw(f'<path d="M{a[0]:.1f},{a[1]:.1f} C{a[0] + 60:.1f},{a[1] + 30:.1f} {a[0] + 10:.1f},{a[1] + 160:.1f} {a[0] + 90:.1f},{a[1] + 200:.1f}" fill="none" stroke="#7a4a2a" stroke-width="3"/>')
    f.text(a[0] + 96, a[1] + 205, 'Arduino へ（たるませる）', 13, 700)
    return done(f)

def fig_s14_front():
    figs = []
    for th, name in ((180, 's14_hide'), (0, 's14_up')):
        f = Fig(name, 420, 330, az=180, el=6, mode='upright')
        lid, scr, cam = laptop_lid()
        f.add(lid, '#6b7079'); f.add(scr, '#2a3442'); f.add(cam, '#111111')
        d = assembly(th)
        add_asm(f, d, old_all=True, keys=['ub', 'lb', 'plate', 'bolt40', 'servo', 'lever', 'link'])
        f.fit((10, 20, 10, 10), pts=bbox_pts([P.cube(-60, 245, -208, 45, -5, 0)]))
        dy = link_dy(th)
        M = f.plane_matrix((0, 0, Z_PL0 - 0.01), (-1, 0, 0), (0, -1, 0))
        cid = 'clip_' + name
        f.raw(f'<g transform="{M}"><clipPath id="{cid}"><rect x="-40" y="-200" width="80" height="200"/></clipPath>'
              f'<g clip-path="url(#{cid})">{face_art(dy)}</g></g>')
        figs.append(done(f))
    return figs

def fig_cover():
    f = Fig('cover', 900, 520, az=-28, el=14, mode='upright')
    lid, scr, cam = laptop_lid()
    f.add(lid, '#6b7079')
    d = assembly(0)
    add_asm(f, d, new=set(d.keys()), wires_ex=(0, 0, 0))
    f.fit((40, 30, 40, 20), pts=bbox_pts([P.cube(-60, 130, -150, 40, -5, 45)]))
    # 顔（参加者側の面に。背面からは裏が見えるので、板の縁の上から少しだけ）
    f.note((0, P.FACE_CY + P.FACE_R, Z_PL0 + 3), ['顔（直径 20 mm）'], 60, -40)
    f.note((0, AY, P.HORN_TOP), ['サーボ'], 60, 50)
    f.note((-P.BASE_W / 2, -40, 0), ['画面の裏（天板）'], -40, 80, anchor='end')
    return done(f)

# ================================================================== HTML
def chips(parts, tiles):
    o = '<div class="chips">'
    for k, n in parts:
        img = f'<img src="{REL}/tile_{k}.png" alt="">' if k in tiles else ''
        o += f'<span class="chip">{img}<b>{k}</b><i>×{n}</i></span>'
    return o + '</div>'

PARTS_INFO = [
    ('A', '上ベース（レール付き）', '01_upper_base_rail.stl', 1), ('B', '下ベース（サーボ台）', '02_lower_base_servo.stl', 1),
    ('C', '顔プレート（動く板）', '03_face_plate.stl', 1), ('D', f'レバー（{P.LEVER:.0f} mm）', '04_lever.stl', 1),
    ('E', f'リンク（{P.LINK:.0f} mm）', '05_link.stl', 1), ('F', 'スペーサー 5 本と座金 4 枚', '06_spacers_washers.stl', '1組'),
    ('G', '六角ボルト M3×40', '', 1), ('H', '鍋ネジ M3×12', '', 1), ('J', 'M3 ナイロンナット', '', 2),
    ('K', 'サーボ RB90（ホーン・小ネジ付属）', '', 1), ('L', '結束バンド（幅 2 mm 以下）', '', 2),
]

def build_html(tiles, figs):
    F = FIGS
    def step(no, title, parts, body, figs_html, wide=True):
        return (f'<section class="step" id="s{no}"><header><span class="no">{no}</span><h2>{title}</h2>{chips(parts, tiles) if parts else ""}</header>'
                f'{figs_html}<div class="txt">{body}</div></section>')
    parts_rows = ''.join(
        f'<div class="ptile"><img src="{REL}/tile_{k}.png" alt=""><div><b class="pl">{k}</b> {H.escape(n)} <span class="cnt">×{c}</span>'
        + (f'<br><a href="3Dプリント/stl/{s}">{s}</a>' if s else '') + '</div></div>'
        for k, n, s, c in PARTS_INFO)
    s11 = (f'<div class="row3">'
           f'<figure>{F["s11_hide"].svg()}<figcaption>隠れた位置<br><code>C180</code>（レバー真下）</figcaption></figure>'
           f'<div class="arr">→</div><figure>{F["s11_mid"].svg()}<figcaption>途中</figcaption></figure>'
           f'<div class="arr">→</div><figure>{F["s11_up"].svg()}<figcaption>出た位置<br><code>C0</code>（レバー真上）</figcaption></figure></div>')
    s14 = (f'<div class="row2"><figure>{F["s14_hide"].svg()}<figcaption>隠れているとき：何も見えない</figcaption></figure>'
           f'<figure>{F["s14_up"].svg()}<figcaption>出たとき：顔の全体が上端より上に出る</figcaption></figure></div>')
    s13 = (f'<div class="row2b"><figure>{F["s13_tape"].svg()}</figure><figure>{F["s13_mount"].svg()}</figure></div>')

    steps = [
        step(1, '部品を印刷する', [], '''
<ol><li>STL を 6 つとも印刷する。材料は PLA、積層 0.2 mm、壁 3 周、充填 20〜30%（C・D・E は 40% 以上）。</li>
<li>F（スペーサー）は細長いので<b>ブリム</b>を付ける。</li>
<li>印刷が終わったら、糸くずやバリを取る。<b>C の両端</b>と <b>A のレール</b>は特にきれいに。</li></ol>
<p class="tip">先に B だけ印刷して、サーボ K がはまるか試すと失敗が少ない（RB90 の寸法は SG90 と同じと仮定している）。</p>''',
             f'<figure>{F["s_print"].svg()}</figure>'),
        step(2, '顔プレートにボルトを入れる', [('C', 1), ('G', 1)], '''
<ol><li>顔プレート C を<b>裏返す</b>（六角のくぼみが上）。</li>
<li>ボルト G を上から差し込み、頭を六角のくぼみに沈める。</li>
<li>表に返すと、ボルトが真上に立つ。</li></ol>
<p class="tip">頭がくぼみから浮くときは、くぼみのバリを取る。抜けやすければマスキングテープで仮止め。</p>''',
             f'<figure>{F["s3_bolt"].svg()}</figure>'),
        step(3, '顔プレートをレールに入れる', [('A', 1), ('C', 1)], '''
<ol><li>上ベース A のレールに、<b>上の口から</b>顔プレート C を差し込む（ボルトは 2 本のつばのあいだを通る）。</li>
<li>指で上下させ、全体をなめらかに動くか確かめる。</li></ol>''',
             f'<figure>{F["s4_rail"].svg()}</figure>'),
        step(4, 'サーボを下ベースに付ける', [('B', 1), ('K', 1)], '''
<ol><li>サーボ K を 2 本の柱のあいだに入れ、耳を柱に載せる。<b>ギザギザの軸が台形の出っぱりと一直線</b>（ベースの左右の真ん中）に来る向き。</li>
<li>サーボを下ろす前に、配線を<b>配線側の柱（軸と反対側）の縦の溝</b>に通しておく。配線は 3 本が縦に重なる向きのまま溝に入れ、サーボを下ろすと一緒に溝を下りていく。</li>
<li><b>軸の側の耳だけ</b>を付属の小ネジ 1 本で留める（配線側の柱は溝で割れているのでネジは使わない。耳は溝の両側の壁に載る）。</li>
<li>配線は柱の下の窓を通し、床（ベースの板）の切り欠きへ下ろしてベースの端から外へ出す。配線の根元が床に当たらないので、サーボの底がベースにぴったり付く。</li></ol>''',
             f'<figure>{F["s5_servo"].svg()}</figure>'),
        step(5, '角度を合わせてホーンを付ける', [('K', 1)], '''
<ol><li>サーボを Arduino につなぎ（茶 → GND、赤 → 5V、黄 → ~9）、<code>hyokkori.ino</code> を書き込む。</li>
<li>シリアルモニタ（115200、改行あり）から <code>C180</code> を送る。サーボが「隠れる角度」で止まる。</li>
<li>そのまま、ホーンの腕を<b>真下（台形の出っぱりと反対）</b>に向けて軸に押し込む。</li></ol>
<p class="tip">詳しい配線と書き込みは <a href="作り方.html">作り方</a> を見る。</p>''',
             f'<figure>{F["s6_calib"].svg()}</figure>'),
        step(6, 'レバーを付ける', [('D', 1), ('L', 2)], '''
<ol><li>レバー D の裏のくぼみに、ホーンの腕をはめる（レバーも真下を向く）。</li>
<li>結束バンド L を 2 本、レバーの穴に通してホーンの腕ごと締める。余りは切る。</li>
<li>ぐらつくときは、瞬間接着剤を少し足す。</li></ol>''',
             f'<figure>{F["s7_lever"].svg()}</figure>'),
        step(7, '2 枚のベースをつなぐ', [('A', 1), ('B', 1)], '''
<ol><li>下ベース B の台形の出っぱりを、上ベース A の下の溝に<b>上から</b>押し込む。</li>
<li>机の上に置き、2 枚が平らに並ぶことを確かめる。</li></ol>''',
             f'<figure>{F["s8_join"].svg()}</figure>'),
        step(8, 'リンクを顔プレートにつなぐ', [('F', 1), ('E', 1), ('J', 1)], '''
<ol><li>顔プレート C を<b>いちばん下まで</b>下げる。</li>
<li>立っているボルトに、<b>スペーサー（26 mm）→ 座金 → リンク E → 座金 → ナット J</b> の順に通す。</li>
<li>ナットは、リンクが指で軽く回るところで止める。</li>
<li>横から見て、リンクがレバーの上に<b>水平</b>に乗るか確かめる。斜めならスペーサーの長さを変える。</li></ol>''',
             f'<figure>{F["s9_link"].svg()}</figure><figure>{F["s9_side"].svg()}</figure>'),
        step(9, 'リンクをレバーにつなぐ', [('H', 1), ('J', 1)], '''
<ol><li>リンク E の下の穴を、レバー D の先の穴に重ねる。</li>
<li>ネジ H を<b>下から</b>通し、上からナット J を付ける。</li>
<li>2 か所の関節を指で動かし、引っかかりがないか確かめる。</li></ol>''',
             f'<figure>{F["s10_tip"].svg()}</figure>'),
        step(10, '動かして確かめる', [], '''
<ol><li>机の上に置いたまま、シリアルモニタから <code>T</code> を送る。顔プレートが 44 mm 出て、2 秒後に戻る。</li>
<li><code>C0</code> を送って出た位置で止め、手を離しても落ちてこないか見る。落ちるときは <code>UP_DEG</code> を真上から数度越えた値にする。</li>
<li>最後に <code>C180</code> で隠れた位置に戻す。</li></ol>
<div class="checks"><span>✓ 途中で引っかからない</span><span>✓ 44 mm 動く</span><span>✓ 出た位置で落ちない</span><span>✓ 変な音がしない</span></div>''',
             s11),
        step(11, '紙の顔を貼る', [], '''
<ol><li><a href="3Dプリント/顔の型紙.svg">顔の型紙.svg</a> を<b>実際のサイズ（100%）</b>で印刷し、50 mm の線を定規で確かめる。</li>
<li>灰色の線に沿って切る。</li>
<li>顔プレートの<b>六角のくぼみがある面</b>（天板側・参加者から見える面）の上の部分に、スティックのりで貼る。</li></ol>''',
             f'<figure>{F["s12_face"].svg()}</figure>'),
        step(12, 'ノートPCの天板に貼る', [], '''
<ol><li>ベース A と B の裏に、はがせる両面テープ（3M コマンドタブなど）を貼る。</li>
<li>ノートPCを実験で使う角度に開き、天板の裏の<b>参加者から見て右上</b>（背面から見て左上）に貼る。<b>上ベースの上端を画面の上端から 5 mm 下</b>に合わせる。</li>
<li>中央の上（表にカメラ）は避ける。ケーブルは天板の開け閉めで引っ張られないよう、たるませて留める。</li></ol>
<p class="tip">開く角度は実験中に変えない。天板の横に印を付けておく。</p>''',
             s13),
        step(13, '参加者の席から確かめる', [], '''
<ol><li>参加者の席に座る。<code>C180</code> のとき、帽子の先が見えないこと。</li>
<li><code>T</code> を送り、顔の全体が画面の上端より上に出ること。</li>
<li>ゲームを開き、<a href="作り方.html">作り方</a> の手順でロボットを接続する。</li></ol>''',
             s14),
    ]
    trouble = '''
<table class="tb"><tr><th>こんなとき</th><th>原因</th><th>直し方</th></tr>
<tr><td>顔プレートが途中で止まる</td><td>レールがきつい／リンクが斜め</td><td>C の両端を紙やすりで削る。スペーサーの長さを変えて、リンクを水平にする（手順 8）</td></tr>
<tr><td>サーボがうなるが動かない</td><td>ナットの締めすぎ</td><td>ナット J を 2 か所とも少しゆるめる</td></tr>
<tr><td>隠れても帽子の先が見える</td><td>貼る位置が高い</td><td>上ベースの上端を画面の上端から 5 mm 以上下にする（手順 12）</td></tr>
<tr><td>出たときに顔が欠ける</td><td>貼る位置が低い／角度がずれた</td><td>位置を上げる、または <code>UP_DEG</code> を見直す（手順 10）</td></tr>
<tr><td>出たあと、すぐに落ちる</td><td>真上の手前で止まっている</td><td><code>UP_DEG</code> を真上から数度越えた値にする</td></tr>
<tr><td>サーボが動くと Arduino がリセットされる</td><td>電源が足りない</td><td>470 µF のコンデンサを 5V と GND の間に（長い足を 5V に）。だめなら 9V アダプターを DC ジャックへ</td></tr>
<tr><td>レバーがホーンから外れる</td><td>結束バンドがゆるい</td><td>締め直す。瞬間接着剤を少し足す</td></tr></table>'''
    css = '''
:root{--bg:#eeeae2;--ink:#1d1f24;--muted:#5b6078;--line:#d9d2c3;--acc:#e8542a}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);font-family:"Yu Gothic UI","Meiryo",sans-serif;line-height:1.75}
main{max-width:1040px;margin:0 auto;padding:20px 16px 80px}
.nav{font-size:14px;margin-bottom:12px} a{color:#2f6fb8}
.page{background:#fff;border-radius:14px;box-shadow:0 1px 3px rgba(0,0,0,.12);padding:26px 30px;margin:0 0 22px}
.cover h1{font-size:34px;margin:0;letter-spacing:.02em} .cover .sub{color:var(--muted);margin:2px 0 14px}
.facts{display:flex;flex-wrap:wrap;gap:10px;margin:12px 0 0}
.facts div{border:2px solid var(--ink);border-radius:10px;padding:6px 14px;font-size:14px} .facts b{display:block;font-size:18px}
h2{margin:0;font-size:22px}
.sec{font-size:24px;margin:0 0 14px;padding-bottom:6px;border-bottom:3px solid var(--ink)}
svg.fig{display:block;width:100%;height:auto}
figure{margin:0}
.step header{display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin-bottom:8px}
.step .no{flex:none;width:54px;height:54px;border-radius:50%;background:var(--ink);color:#fff;font-size:28px;font-weight:800;display:flex;align-items:center;justify-content:center}
.step h2{flex:1 1 200px}
.chips{display:flex;gap:8px;flex-wrap:wrap}
.chip{display:flex;align-items:center;gap:4px;border:2px solid var(--ink);border-radius:10px;padding:2px 10px 2px 4px;background:#fff}
.chip img{width:58px;height:40px;object-fit:contain} .chip b{font-size:18px} .chip i{font-style:normal;font-weight:700}
.txt ol{margin:8px 0 6px;padding-left:1.4em} .txt li{margin:3px 0}
.tip{background:#fff7e3;border-left:4px solid #d08a00;padding:6px 12px;border-radius:6px;font-size:14px;margin:8px 0 0}
.checks{display:flex;flex-wrap:wrap;gap:8px;margin-top:6px} .checks span{background:#e8f6ef;color:#1d6b47;border-radius:999px;padding:2px 12px;font-weight:700;font-size:14px}
.row3{display:flex;align-items:center;gap:4px} .row3 figure{flex:1} .row3 .arr{font-size:34px;font-weight:800;color:var(--acc)}
.row2{display:grid;grid-template-columns:1fr 1fr;gap:12px} .row2b{display:grid;grid-template-columns:2fr 3fr;gap:12px;align-items:center}
figcaption{text-align:center;font-weight:700;font-size:14px;line-height:1.4}
.ptiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(300px,1fr));gap:10px}
.ptile{display:flex;align-items:center;gap:10px;border:1px solid var(--line);border-radius:10px;padding:6px 10px;font-size:14px}
.ptile img{width:120px;height:84px;object-fit:contain;flex:none}
.pl{display:inline-block;width:28px;height:28px;border-radius:50%;border:2px solid var(--ink);text-align:center;line-height:24px;font-size:15px}
.cnt{font-weight:800} .ptile a{font-size:12px;color:var(--muted)}
.tools{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px} .tools span{border:1px dashed var(--ink);border-radius:8px;padding:2px 10px;font-size:14px}
.warnbox{border:2px solid #d23c3c;border-radius:10px;padding:8px 14px;margin-top:14px;font-size:14px} .warnbox b{color:#d23c3c}
table.tb{border-collapse:collapse;width:100%;font-size:14px} .tb th,.tb td{border-bottom:1px solid #e6dfd1;padding:7px 10px;text-align:left;vertical-align:top} .tb th{background:#f6f2ea}
code{font-family:Consolas,monospace;background:#f3f0ea;border-radius:4px;padding:0 5px}
.legend{display:flex;gap:16px;flex-wrap:wrap;font-size:13.5px;margin-top:10px} .legend i{display:inline-block;width:16px;height:12px;border:1.5px solid var(--ink);border-radius:3px;vertical-align:-1px;margin-right:4px}
@media (max-width:700px){.page{padding:18px 14px}.row3{flex-direction:column}.row3 .arr{transform:rotate(90deg)}.row2,.row2b{grid-template-columns:1fr}}
@media print{body{background:#fff}.page{box-shadow:none;page-break-after:always;padding:0}.nav{display:none}}
'''
    return f'''<!doctype html>
<html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>ひょっこりシェフ 組み立て説明書</title><style>{css}</style></head>
<body><main>
<div class="nav"><a href="index.html">← 図面集</a>　|　<a href="3Dプリント部品.html">3Dプリント部品</a>　|　<a href="作り方.html">作り方（配線・プログラム）</a></div>
<section class="page cover">
  <h1>ひょっこりシェフ 組み立て説明書</h1>
  <p class="sub">ThinkPad X の天板の裏に付ける小型版。顔（直径 20 mm）が画面の上端から 44 mm ひょっこり出る。</p>
  <figure>{F["cover"].svg()}</figure>
  <div class="facts"><div>組み立て時間<b>約 40 分</b></div><div>印刷時間<b>約 3〜4 時間</b></div><div>手順<b>13</b></div><div>重さ<b>約 40 g</b></div></div>
  <div class="legend"><span><i style="background:{NEW}"></i>その手順で付ける部品</span><span><i style="background:{OLD}"></i>付け終わった部品</span><span><i style="background:{SV}"></i>サーボ</span><span><i style="background:{MET}"></i>ネジ・ナット</span><span style="color:{ACC};font-weight:800">➜ 動かす向き</span></div>
  <div class="warnbox"><b>注意</b>　動いているレバーとリンクのあいだに指を入れない。サーボの軸を手で回さない。ノートPCの天板には、はがせる両面テープだけを使う。</div>
</section>
<section class="page"><h2 class="sec">部品と道具</h2>
  <div class="ptiles">{parts_rows}</div>
  <div class="tools"><b>ほかに使うもの：</b><span>小さいプラスドライバー</span><span>ラジオペンチ（ナット用）</span><span>はさみ・ニッパー</span><span>紙やすり（#400 くらい）</span><span>スティックのり</span><span>はがせる両面テープ</span><span>Arduino Uno と USB ケーブル</span></div>
</section>
<section class="page"><h2 class="sec">全体の分解図</h2><figure>{F["overview"].svg()}</figure></section>
{"".join(f'<div class="page">{s}</div>' for s in steps)}
<section class="page"><h2 class="sec">うまく動かないとき</h2>{trouble}
<p style="font-size:13px;color:#5b6078;margin-top:12px">図はすべて <code>3Dプリント/make_parts.py</code> と同じ寸法から <code>3Dプリント/make_manual.py</code> で描いている。寸法を変えたら、make_parts.py → make_manual.py の順に実行すると、STL と説明書の図がそろって新しくなる。</p></section>
</main></body></html>'''

if __name__ == '__main__':
    import sys
    only = sys.argv[1:]
    tiles = make_tiles()
    for fn in (fig_cover, fig_overview, fig_print_bed, fig_s3_bolt, fig_s4_rail, fig_s5_servo, fig_s6_calib, fig_s7_lever,
               fig_s8_join, fig_s9_link, fig_s9_side, fig_s10_tip, fig_s11_motion, fig_s12_face, fig_s13_tape, fig_s13_mount, fig_s14_front):
        if only and fn.__name__ not in only: continue
        fn()
    if not only:
        open(os.path.join(ROOT, '組み立て説明書.html'), 'w', encoding='utf-8').write(build_html(tiles, FIGS))
        print('wrote 組み立て説明書.html')
