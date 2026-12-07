# -*- coding: utf-8 -*-
"""saliency_check.py の結果フォルダーから、1 枚のレポート（HTML・PNG・PDF）を作る。

  python tools/make_saliency_report.py ../USMIモデル

出力（同じフォルダー）: report_assets/、saliency_report.html、saliency_report.png、saliency_report.pdf
"""
import json, os, sys
import numpy as np
from PIL import Image, ImageDraw
from matplotlib import colormaps

CROP_PAD = 24          # スクリーンショットの切り抜きで、ゲーム部分の外に残す余白（px）


def overlay(shot, sal, alpha=0.6):
    """重要度マップを inferno で色付けし、スクリーンショットに重ねる（重要度が低い所は元の画面が見える）"""
    rgb = np.asarray(shot.convert('RGB'), dtype=np.float32) / 255
    s = (sal - sal.min()) / (sal.max() - sal.min() + 1e-12)
    col = colormaps['inferno'](s)[..., :3]
    a = (alpha * np.clip(s * 1.4, 0, 1))[..., None]
    gray = rgb.mean(-1, keepdims=True) * 0.55 + 0.45 * rgb      # 元の画面は少しくすませる
    out = gray * (1 - a) + col * a
    return Image.fromarray((out * 255).astype(np.uint8))


def content_box(shot):
    """背景（左上の色）と違う画素を囲む長方形＝ゲーム画面の範囲"""
    a = np.asarray(shot.convert('RGB')).astype(int)
    diff = np.abs(a - a[5, 5]).sum(-1) > 30
    ys, xs = np.where(diff)
    return (max(0, xs.min() - CROP_PAD), max(0, ys.min() - CROP_PAD),
            min(a.shape[1], xs.max() + CROP_PAD), min(a.shape[0], ys.max() + CROP_PAD))


def box(im, roi, color=(46, 204, 113), width=4):
    im = im.copy(); d = ImageDraw.Draw(im)
    x, y, w, h = roi
    d.rectangle([x, y, x + w, y + h], outline=color, width=width)
    return im


def main(folder):
    folder = os.path.abspath(folder)
    A = os.path.join(folder, 'report_assets'); os.makedirs(A, exist_ok=True)
    res = json.load(open(os.path.join(folder, 'results.json'), encoding='utf-8'))
    info = json.load(open(os.path.join(folder, 'capture_info.json'), encoding='utf-8'))
    roi = {p['level']: p['roi_px'] for p in info['pages']}
    advice = info['pages'][0]['advice']

    # 2 枚の切り抜き範囲をそろえる
    boxes = [content_box(Image.open(os.path.join(folder, f'{lv}_idle.png'))) for lv in ('low', 'high')]
    cb = (min(b[0] for b in boxes), min(b[1] for b in boxes), max(b[2] for b in boxes), max(b[3] for b in boxes))

    for lv in ('low', 'high'):
        for fr in ('idle', 'pop'):
            shot = Image.open(os.path.join(folder, f'{lv}_{fr}.png')).convert('RGB')
            sal = np.load(os.path.join(folder, 'umsi_maps', f'{lv}_{fr}.umsi.npy'))
            ov = box(overlay(shot, sal), roi[lv])
            ov.crop(cb).save(os.path.join(A, f'{lv}_{fr}_overlay.png'))
            box(shot, roi[lv]).crop(cb).save(os.path.join(A, f'{lv}_{fr}_shot.png'))
            # ガイドAI 部分の拡大（ROI の周りを少し広めに）
            x, y, w, h = roi[lv]
            z = (int(x - 20), int(y - 16), int(x + w + 20), int(y + h + 16))
            ov.crop(z).save(os.path.join(A, f'{lv}_{fr}_zoom.png'))
    # 色の凡例
    bar = (colormaps['inferno'](np.linspace(0, 1, 256))[None, :, :3].repeat(14, 0) * 255).astype(np.uint8)
    Image.fromarray(bar).save(os.path.join(A, 'colorbar.png'))

    U = {k: v['umsi'] for k, v in res.items()}
    def pct(t, m='umsi'): return res[t][m]['mass_share'] * 100
    ratio = lambda fr, m='umsi': res[f'high_{fr}'][m]['mass_share'] / res[f'low_{fr}'][m]['mass_share']
    area_r = U['high_idle']['area_share'] / U['low_idle']['area_share']

    # 棒グラフ（3 モデル × idle/pop、low と high）
    models = [('umsi', 'UMSI'), ('spectral_residual', 'Spectral Residual'), ('itti_contrast', 'Itti 型')]
    vmax = max(pct(f'{lv}_{fr}', m) for m, _ in models for lv in ('low', 'high') for fr in ('idle', 'pop'))
    vmax = (int(vmax / 5) + 1) * 5
    bars = ''
    for m, name in models:
        rows = ''
        for fr, frn in (('idle', '普段'), ('pop', '変化直後')):
            lo, hi = pct(f'low_{fr}', m), pct(f'high_{fr}', m)
            rows += f'''<div class="brow"><span class="bfr">{frn}</span>
              <div class="btrack"><div class="b lo" style="width:{lo / vmax * 72:.1f}%"></div><span class="bv">{lo:.1f}%</span></div>
              <div class="btrack"><div class="b hi" style="width:{hi / vmax * 72:.1f}%"></div><span class="bv">{hi:.1f}%</span></div>
              <span class="bx">{ratio(fr, m):.1f} 倍</span></div>'''
        bars += f'<div class="bmodel"><div class="bname">{name}</div>{rows}</div>'

    html = f'''<!doctype html><html lang="ja"><head><meta charset="utf-8"><title>ガイドAI サリエンス比較</title>
<style>
@page {{ size: A4 landscape; margin: 0; }}
:root {{ --ink:#1d232a; --muted:#5f6b76; --line:#d5dbe0; --lo:#8a96a3; --hi:#e8a400; --hi-ink:#8a5a00; --good:#2ecc71; }}
* {{ box-sizing:border-box; }}
body {{ margin:0; font-family:"Yu Gothic UI","Meiryo",sans-serif; color:var(--ink); background:#fff; }}
.page {{ width:297mm; height:210mm; overflow:hidden; padding:8mm 11mm 6mm; display:grid; grid-template-rows:auto 1fr auto; gap:5mm; }}
header {{ display:flex; justify-content:space-between; align-items:flex-end; border-bottom:2px solid var(--ink); padding-bottom:2.5mm; }}
h1 {{ font-size:19pt; margin:0; letter-spacing:.02em; }}
.sub {{ color:var(--muted); font-size:8.5pt; text-align:right; line-height:1.5; }}
main {{ display:grid; grid-template-columns: 1fr 1fr 78mm; gap:5mm; min-height:0; }}
.col {{ display:grid; grid-template-rows:auto auto auto auto; gap:2mm; min-height:0; align-content:start; }}
.tag {{ font-size:10.5pt; font-weight:700; display:flex; align-items:baseline; gap:2mm; white-space:nowrap; }}
.tag small {{ font-weight:400; color:var(--muted); font-size:8.5pt; }}
.hero {{ display:flex; align-items:baseline; gap:2.5mm; }}
.hero .num {{ font-size:30pt; font-weight:800; line-height:1; font-variant-numeric:tabular-nums; }}
.lo .num {{ color:#4f5b67; }} .hi .num {{ color:var(--hi-ink); }}
.hero .lab {{ font-size:9pt; color:var(--muted); line-height:1.35; }}
.hero .lab b {{ color:var(--ink); }}
img {{ display:block; width:100%; }}
.shot {{ border:1px solid var(--line); border-radius:2mm; overflow:hidden; background:#f4f1ea; }}
.shot img {{ height:92mm; object-fit:contain; }}
.zoom {{ border:1px solid var(--line); border-radius:2mm; overflow:hidden; }}
.zoom img {{ height:21mm; object-fit:contain; background:#f4f1ea; }}
.cap {{ font-size:7.5pt; color:var(--muted); margin-top:.8mm; }}
.side {{ display:grid; grid-template-rows:auto auto 1fr; gap:4mm; min-height:0; }}
.verdict {{ background:#fff7e0; border:1.5px solid var(--hi); border-radius:2.5mm; padding:3.5mm 4mm; }}
.verdict .big {{ font-size:24pt; font-weight:800; color:var(--hi-ink); line-height:1.05; }}
.verdict p {{ margin:1.5mm 0 0; font-size:8.8pt; line-height:1.55; }}
.split {{ display:grid; grid-template-columns:auto 1fr; gap:1mm 3mm; font-size:8.6pt; margin-top:2mm; align-items:baseline; }}
.split b {{ font-variant-numeric:tabular-nums; }}
h2 {{ font-size:9.5pt; margin:0 0 1.5mm; }}
.legend {{ display:flex; gap:3mm; font-size:7.5pt; color:var(--muted); align-items:center; margin-bottom:1.5mm; }}
.sw {{ width:3mm; height:3mm; border-radius:.6mm; display:inline-block; vertical-align:-.4mm; margin-right:1mm; }}
.bmodel {{ margin-bottom:2mm; }}
.bname {{ font-size:8.2pt; font-weight:700; margin-bottom:.6mm; }}
.brow {{ display:grid; grid-template-columns:11mm 1fr 1fr 11mm; gap:1.2mm; align-items:center; font-size:7.4pt; margin-bottom:.6mm; }}
.bfr {{ color:var(--muted); }}
.btrack {{ position:relative; height:3.6mm; background:#f1f3f5; border-radius:.6mm; }}
.b {{ height:100%; border-radius:.6mm; }} .b.lo {{ background:var(--lo); }} .b.hi {{ background:var(--hi); }}
.bv {{ position:absolute; right:1mm; top:50%; transform:translateY(-50%); font-variant-numeric:tabular-nums; }}
.bx {{ font-weight:700; text-align:right; font-variant-numeric:tabular-nums; }}
.cbar {{ display:flex; align-items:center; gap:1.5mm; font-size:7.5pt; color:var(--muted); }}
.cbar img {{ width:30mm; height:2.6mm; border-radius:.5mm; }}
footer {{ font-size:7.3pt; color:var(--muted); line-height:1.5; border-top:1px solid var(--line); padding-top:2mm; display:grid; grid-template-columns:1fr 1fr; gap:6mm; }}
</style></head><body><div class="page">
<header>
  <div><h1>ガイドAI のサリエンス比較（Study 1 vs Study 2）</h1></div>
  <div class="sub">推定モデル UMSI（Fosco et al., UIST 2020）・条件 C1（TH-OH）・1440×1000<br>
  撮影 {info["captured_at"]}・表示中のアドバイス「{advice}」</div>
</header>
<main>
  <section class="col lo">
    <div class="tag">Study 1 の見た目 <small>小さい静止画＋文字の箱</small></div>
    <div class="hero"><span class="num">{pct("low_idle"):.1f}%</span>
      <span class="lab">画面全体の重要度のうち<br><b>ガイドAI に集まる割合</b>（普段の画面）</span></div>
    <div><div class="shot"><img src="report_assets/low_idle_overlay.png"></div>
      <div class="cap">UMSI の予測を重ねた画面。緑の枠＝ガイドAI（面積 {U["low_idle"]["area_share"] * 100:.1f}%）</div></div>
    <div><div class="zoom"><img src="report_assets/low_pop_zoom.png"></div>
      <div class="cap">アドバイスが変わった直後のガイドAI 部分（拡大）：{pct("low_pop"):.1f}%</div></div>
  </section>
  <section class="col hi">
    <div class="tag">Study 2 の見た目 <small>大きいキャラ＋吹き出し・動き・光・音</small></div>
    <div class="hero"><span class="num">{pct("high_idle"):.1f}%</span>
      <span class="lab">画面全体の重要度のうち<br><b>ガイドAI に集まる割合</b>（普段の画面）</span></div>
    <div><div class="shot"><img src="report_assets/high_idle_overlay.png"></div>
      <div class="cap">UMSI の予測を重ねた画面。緑の枠＝ガイドAI（面積 {U["high_idle"]["area_share"] * 100:.1f}%）</div></div>
    <div><div class="zoom"><img src="report_assets/high_pop_zoom.png"></div>
      <div class="cap">アドバイスが変わった直後のガイドAI 部分（拡大）：{pct("high_pop"):.1f}%</div></div>
  </section>
  <aside class="side">
    <div class="verdict">
      <div class="big">{ratio("idle"):.1f} 倍<span style="font-size:12pt"> 〜 {ratio("pop"):.1f} 倍</span></div>
      <p>Study 2 の見た目では、ガイドAI に集まる重要度が Study 1 の {ratio("idle"):.1f} 倍（普段の画面）、{ratio("pop"):.1f} 倍（アドバイスが変わった直後）になった。</p>
      <div class="split">
        <span>大きさの分</span><b>{area_r:.2f} 倍</b><span style="grid-column:2;color:var(--muted);font-size:7.6pt;margin-top:-1mm">面積 {U["low_idle"]["area_share"] * 100:.1f}% → {U["high_idle"]["area_share"] * 100:.1f}%</span>
        <span>見た目の分</span><b>{U["high_idle"]["lift"] / U["low_idle"]["lift"]:.2f} 倍</b><span style="grid-column:2;color:var(--muted);font-size:7.6pt;margin-top:-1mm">面積あたりの集中度 {U["low_idle"]["lift"]:.2f} → {U["high_idle"]["lift"]:.2f}（普段の画面）</span>
      </div>
    </div>
    <div>
      <h2>ガイドAI に集まる割合（3 モデル）</h2>
      <div class="legend"><span><i class="sw" style="background:var(--lo)"></i>Study 1 の見た目</span><span><i class="sw" style="background:var(--hi)"></i>Study 2 の見た目</span></div>
      {bars}
    </div>
    <div class="cbar"><span>重要度 低</span><img src="report_assets/colorbar.png"><span>高</span></div>
  </aside>
</main>
<footer>
  <div><b>読み方</b>：UMSI は画像から「人が重要だと感じる場所」を予測する深層学習モデル（UI・デザイン画像と写真で学習）。
  画面全体の予測値の合計に対する、緑の枠内の合計の割合を「ガイドAI に集まる割合」とした。Spectral Residual と Itti 型は古典的な画像サリエンスモデルで、参考として載せた。</div>
  <div><b>限界</b>：静止画の予測なので、キャラクターの動きと効果音の効果は入っていない。予測であって実際の視線ではない。1 条件・各 2 枚の比較で、
  ゲームは動いたまま撮ったため盤面は少し違う。UMSI はゲーム画面を学習していない（分類の確信度 {max(float(U[t]["class"].split("（")[1].rstrip("）")) for t in U):.2f} 以下）。</div>
</footer>
</div></body></html>'''
    path = os.path.join(folder, 'saliency_report.html')
    open(path, 'w', encoding='utf-8').write(html)

    from playwright.sync_api import sync_playwright
    with sync_playwright() as p:
        try:
            b = p.chromium.launch(channel='msedge')
        except Exception:
            b = p.chromium.launch()
        pg = b.new_page(viewport={'width': 1123, 'height': 794}, device_scale_factor=2)
        pg.goto('file:///' + path.replace('\\', '/'))
        pg.wait_for_load_state('networkidle')
        pg.screenshot(path=os.path.join(folder, 'saliency_report.png'), full_page=False)
        pg.pdf(path=os.path.join(folder, 'saliency_report.pdf'), format='A4', landscape=True, print_background=True)
        b.close()
    print('wrote', path)


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else '../USMIモデル')
