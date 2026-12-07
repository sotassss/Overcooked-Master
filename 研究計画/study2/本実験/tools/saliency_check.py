# -*- coding: utf-8 -*-
"""Study 2 事前検証: ガイドAIの見た目で視覚的サリエンスが上がっているかを確かめる。

やること
  1. ゲーム画面のスクリーンショットを撮る（サリエンス low = Study 1 / high = Study 2）
     - idle : アドバイスが出ている普段の画面
     - pop  : アドバイスが変わった直後（跳ねる・光るアニメーションの途中）
  2. 既存のサリエンス推定モデルで、画面全体のサリエンスのうちガイドAI（キャラクター＋吹き出し）
     の領域に集まる割合を計算する
       - Spectral Residual（Hou & Zhang, CVPR 2007）
       - Itti-Koch 型のコントラストモデル（明るさ・赤緑・青黄の center-surround、Itti et al., 1998 を簡略化）
       - UMSI（Fosco et al., UIST 2020）: グラフィックデザイン・UI の重要度と自然画像のサリエンスを
         予測する深層学習モデル。tools/umsi/ の別環境（Python 3.11 + TensorFlow）で動かす
  3. 結果を tools/saliency_out/ に保存（report.md、ヒートマップ画像、results.json）

使い方
  pip install numpy pillow playwright        # ブラウザは Windows の Edge を使う（追加ダウンロード不要）
  cd server && python main.py                # 別のターミナルでサーバーを起動（既定 8765）
  python tools/saliency_check.py             # 撮影 → 計算
  python tools/saliency_check.py --url http://localhost:8777
  python tools/saliency_check.py --images low.png high.png --roi-low x,y,w,h --roi-high x,y,w,h   # 画像を手で渡す
  python tools/saliency_check.py --no-umsi   # UMSI を使わない（TensorFlow 環境がないとき）

UMSI の準備（初回だけ。tools/umsi/README.md も参照）
  pip install uv
  cd tools/umsi
  curl -L -o umsi_full.h5 http://predimportance.mit.edu/data/xception_cl_fus_aspp_imp1k_10kl-3cc0.1mse-5nss5bc_bs4_ep30_valloss-2.5774_full.h5
  python -m uv venv --python 3.11 .venv
  python -m uv pip install --python .venv/Scripts/python.exe "tensorflow==2.15.*" "tf_keras==2.15.*" h5py pillow numpy scikit-image

注意
  静止画モデルは「動き」と「音」を評価できない。pop のフレームで動きの途中の見た目を一部捉えるだけ。
  動きの効果まで見たい場合は、動画サリエンスモデル（例: TASED-Net, ViNet）か、視線計測で確かめる。
"""
import argparse, json, os, subprocess, sys, time
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'saliency_out')
WORK_W = 512           # モデルにかける画像の幅（Spectral Residual は小さめが定石）
UMSI_DIR = os.path.join(HERE, 'umsi')
UMSI_PY = os.path.join(UMSI_DIR, '.venv', 'Scripts' if os.name == 'nt' else 'bin', 'python.exe' if os.name == 'nt' else 'python')
# UMSI は入力を 6 種に分類する（論文の 5 種のデザイン＋自然画像）。出力の並び順は論文にもコードにも書かれていない。
# 公式の見本で確かめた範囲: 写真（COCO）→ 5 番、広告ポスター（50.jpg）→ 0 番。ほかの番号の意味は不明なので番号で出す


# ---------------------------------------------------------------- モデル
def _blur(a, sigma):
    """float 配列のガウスぼかし（縦横に分けて畳み込む。端は反射）"""
    r = max(1, int(3 * sigma))
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2); k /= k.sum()
    a = np.asarray(a, dtype=np.float64)
    p = np.pad(a, ((r, r), (0, 0)), mode='reflect')
    a = sum(k[i] * p[i:i + a.shape[0]] for i in range(2 * r + 1))
    p = np.pad(a, ((0, 0), (r, r)), mode='reflect')
    return sum(k[i] * p[:, i:i + a.shape[1]] for i in range(2 * r + 1))


def spectral_residual(rgb):
    """Hou & Zhang (2007)。幅 64 px 前後のグレー画像で計算し、元の大きさへ戻す"""
    h, w = rgb.shape[:2]
    small_w = 64
    small_h = max(8, round(h * small_w / w))
    g = np.asarray(Image.fromarray(rgb).convert('L').resize((small_w, small_h), Image.BILINEAR), dtype=np.float64)
    f = np.fft.fft2(g)
    log_amp = np.log(np.abs(f) + 1e-9)
    phase = np.angle(f)
    # 3x3 の平均フィルタ（周期境界）
    avg = sum(np.roll(np.roll(log_amp, dy, 0), dx, 1) for dy in (-1, 0, 1) for dx in (-1, 0, 1)) / 9.0
    sal = np.abs(np.fft.ifft2(np.exp(log_amp - avg + 1j * phase))) ** 2
    sal = _blur(sal, 2.5)
    sal = np.asarray(Image.fromarray(sal.astype(np.float32), mode='F').resize((w, h), Image.BILINEAR), dtype=np.float64)
    return _norm(sal)


def itti_contrast(rgb):
    """Itti-Koch 型（簡略版）: 明るさ・赤緑・青黄の各チャネルで center-surround 差を複数スケールで足す"""
    a = rgb.astype(np.float64) / 255.0
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    I = (r + g + b) / 3
    RG = r - g
    BY = b - (r + g) / 2
    total = np.zeros_like(I)
    for ch in (I, RG, BY):
        fm = np.zeros_like(I)
        for c, s in ((2, 8), (2, 16), (4, 16), (4, 32)):
            fm += np.abs(_blur(ch, c) - _blur(ch, s))
        total += _norm(fm)
    return _norm(_blur(total, 3))


def _norm(m):
    m = m - m.min()
    return m / m.max() if m.max() > 0 else m


MODELS = {'spectral_residual': spectral_residual, 'itti_contrast': itti_contrast}


def run_umsi(paths):
    """UMSI を別環境で動かし、{画像パス: (重要度マップ, 分類の確率)} を返す。使えなければ None"""
    if not (os.path.exists(UMSI_PY) and os.path.exists(os.path.join(UMSI_DIR, 'umsi_full.h5'))):
        print('[UMSI] tools/umsi の環境かモデルがないので飛ばす（準備はファイル先頭の説明を参照）')
        return None
    out_dir = os.path.join(OUT, 'umsi_maps')
    r = subprocess.run([UMSI_PY, os.path.join(UMSI_DIR, 'umsi_predict.py'), out_dir, *paths],
                       capture_output=True, text=True, encoding='utf-8')
    if r.returncode != 0:
        print('[UMSI] 失敗:', r.stderr[-2000:])
        return None
    res = {}
    for line in r.stdout.splitlines():
        if line.startswith('{'):
            d = json.loads(line)
            res[os.path.normcase(os.path.abspath(d['image']))] = (np.load(d['map']), d['class_probs'])
    return res


# ---------------------------------------------------------------- 指標
def roi_metrics(sal, roi):
    """roi = (x, y, w, h)（sal の画素座標）"""
    x, y, w, h = [int(round(v)) for v in roi]
    H, W = sal.shape
    x0, y0, x1, y1 = max(0, x), max(0, y), min(W, x + w), min(H, y + h)
    inside = sal[y0:y1, x0:x1]
    area_share = inside.size / sal.size
    mass_share = float(inside.sum() / sal.sum())
    z = (sal - sal.mean()) / (sal.std() + 1e-12)
    return {
        'area_share': round(area_share, 4),               # 画面に占める面積の割合
        'mass_share': round(mass_share, 4),               # サリエンスの総量のうち ROI に入る割合
        'lift': round(mass_share / area_share, 3),        # 面積あたりの集中度（1 より大きいほど目立つ）
        'nss_roi': round(float(z[y0:y1, x0:x1].mean()), 3),   # ROI 内の平均 z 値（NSS 風）
        'peak_in_roi': bool(np.unravel_index(np.argmax(sal), sal.shape)[0] in range(y0, y1)
                            and np.unravel_index(np.argmax(sal), sal.shape)[1] in range(x0, x1)),
    }


def analyze(path, roi_px, tag, umsi=None):
    im = Image.open(path).convert('RGB')
    scale = WORK_W / im.width
    small = im.resize((WORK_W, round(im.height * scale)), Image.BILINEAR)
    rgb = np.asarray(small)
    roi = [v * scale for v in roi_px]
    res = {}
    for name, fn in MODELS.items():
        sal = fn(rgb)
        res[name] = roi_metrics(sal, roi)
        save_heatmap(small, sal, roi, os.path.join(OUT, f'{tag}_{name}.png'))
    hit = umsi and umsi.get(os.path.normcase(os.path.abspath(path)))
    if hit:
        m, probs = hit
        sal = np.asarray(Image.fromarray(m.astype(np.float32), mode='F').resize(small.size, Image.BILINEAR), dtype=np.float64)
        sal = _norm(sal)
        res['umsi'] = roi_metrics(sal, roi)
        k = int(np.argmax(probs))
        res['umsi']['class'] = f'#{k}（{probs[k]:.2f}）'
        save_heatmap(small, sal, roi, os.path.join(OUT, f'{tag}_umsi.png'))
    return res


def save_heatmap(img, sal, roi, path):
    s = (sal * 255).astype(np.uint8)
    heat = np.stack([s, (s * 0.35).astype(np.uint8), 255 - s], -1)
    over = Image.blend(img, Image.fromarray(heat), 0.55)
    from PIL import ImageDraw
    d = ImageDraw.Draw(over)
    x, y, w, h = roi
    d.rectangle([x, y, x + w, y + h], outline=(0, 255, 0), width=2)
    over.save(path)


# ---------------------------------------------------------------- 撮影（Playwright + Edge）
def capture(url, out_dir, condition=1, wait_s=6.0):
    from playwright.sync_api import sync_playwright
    shots = {}
    shots_meta = []
    with sync_playwright() as p:
        try:
            browser = p.chromium.launch(channel='msedge')
        except Exception:
            browser = p.chromium.launch()
        for level in ('low', 'high'):
            page = browser.new_page(viewport={'width': 1440, 'height': 1000})
            page.goto(f'{url}/debug.html?salience={level}')
            page.wait_for_function("document.querySelectorAll('#debugConditionSelect option[value]').length > 1")
            page.select_option('#debugConditionSelect', str(condition))
            page.click('#toNextBtn')
            page.wait_for_selector('#startBtn', state='visible')
            page.click('#startBtn')
            time.sleep(wait_s)                                    # アドバイスが出るまで待つ
            page.evaluate("""() => { const el = document.getElementById('adviceContent');
                                     if (!el.textContent) el.textContent = 'トマトを取ってまな板で切りましょう'; }""")
            roi = page.evaluate("""() => {
                // getBoundingClientRect は CSS zoom 適用後の座標を返す（Chromium 128 以降）
                const rs = ['#adviceBox', '#guideAvatar'].map(s => document.querySelector(s).getBoundingClientRect());
                const x0 = Math.min(...rs.map(r => r.left)), y0 = Math.min(...rs.map(r => r.top));
                const x1 = Math.max(...rs.map(r => r.right)), y1 = Math.max(...rs.map(r => r.bottom));
                return [x0, y0, x1 - x0, y1 - y0]; }""")
            idle = os.path.join(out_dir, f'{level}_idle.png')
            page.screenshot(path=idle)
            # 検証に使ったページそのものを保存する（MHTML。Edge / Chrome で開ける）
            try:
                cdp = page.context.new_cdp_session(page)
                snap = cdp.send('Page.captureSnapshot', {'format': 'mhtml'})['data']
                with open(os.path.join(out_dir, f'page_{level}.mhtml'), 'w', encoding='utf-8', newline='') as f:
                    f.write(snap)
            except Exception as e:
                print('[capture] MHTML を保存できなかった:', e)
            shots_meta.append({'level': level, 'url': page.url, 'roi_px': roi,
                               'advice': page.evaluate("() => document.getElementById('adviceContent').textContent")})
            shots[f'{level}_idle'] = (idle, roi)
            # アドバイスが変わった直後（アニメーションの途中）
            page.evaluate("() => { gameRunning = true; guideOnAdvice(document.getElementById('adviceContent').textContent || 'x', 'action'); }")
            time.sleep(0.25)
            pop = os.path.join(out_dir, f'{level}_pop.png')
            page.screenshot(path=pop)
            shots[f'{level}_pop'] = (pop, roi)
            page.close()
        browser.close()
    json.dump({'captured_at': time.strftime('%Y-%m-%d %H:%M:%S'), 'condition': condition, 'viewport': [1440, 1000],
               'pages': shots_meta}, open(os.path.join(out_dir, 'capture_info.json'), 'w', encoding='utf-8'),
              ensure_ascii=False, indent=2)
    return shots


# ---------------------------------------------------------------- まとめ
def write_report(results, path):
    lines = ['# ガイドAIのサリエンス 事前検証', '',
             'ROI = ガイドAI（キャラクター＋吹き出し）。mass_share はサリエンスの総量のうち ROI に入る割合、',
             'lift は面積あたりの集中度（1 で画面平均と同じ）、nss_roi は ROI 内の平均 z 値。', '']
    models = [m for m in ('spectral_residual', 'itti_contrast', 'umsi') if m in next(iter(results.values()))]
    for model in models:
        lines += [f'## {model}', '', '| 画面 | area_share | mass_share | lift | nss_roi | 最大点がROI内 |', '|---|---|---|---|---|---|']
        for tag, r in results.items():
            m = r[model]
            lines.append(f"| {tag} | {m['area_share']} | {m['mass_share']} | {m['lift']} | {m['nss_roi']} | {'はい' if m['peak_in_roi'] else 'いいえ'} |")
        for frame in ('idle', 'pop'):
            lo, hi = results.get(f'low_{frame}'), results.get(f'high_{frame}')
            if lo and hi:
                lines.append('')
                lines.append(f"- {frame}: mass_share {lo[model]['mass_share']} → {hi[model]['mass_share']}"
                             f"（{hi[model]['mass_share'] / max(lo[model]['mass_share'], 1e-9):.2f} 倍）、"
                             f"nss_roi {lo[model]['nss_roi']} → {hi[model]['nss_roi']}")
        if model == 'umsi':
            lines += ['', '- UMSI の画像分類: ' + '、'.join(f"{t}={r['umsi'].get('class')}" for t, r in results.items())]
        lines.append('')
    lines += ['## 限界', '', '静止画モデルなので、動き（待機中の揺れ・跳ねる動作）と効果音の効果は入っていない。',
              'pop のフレームはアニメーションの途中の 1 枚だけを見ている。']
    open(path, 'w', encoding='utf-8').write('\n'.join(lines) + '\n')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--url', default='http://localhost:8765')
    ap.add_argument('--condition', type=int, default=1, help='debug.html で選ぶ条件 ID（既定 1 = TH-OH）')
    ap.add_argument('--images', nargs=2, metavar=('LOW', 'HIGH'))
    ap.add_argument('--roi-low'); ap.add_argument('--roi-high')
    ap.add_argument('--no-umsi', action='store_true', help='UMSI を使わない')
    ap.add_argument('--out', help='出力フォルダー（既定 tools/saliency_out）')
    a = ap.parse_args()
    global OUT
    if a.out:
        OUT = os.path.abspath(a.out)
    os.makedirs(OUT, exist_ok=True)

    if a.images:
        parse = lambda s: [float(v) for v in s.split(',')]
        shots = {'low_idle': (a.images[0], parse(a.roi_low)), 'high_idle': (a.images[1], parse(a.roi_high))}
    else:
        shots = capture(a.url, OUT, a.condition)

    umsi = None if a.no_umsi else run_umsi([p for p, _ in shots.values()])
    results = {tag: analyze(p, roi, tag, umsi) for tag, (p, roi) in shots.items()}
    json.dump(results, open(os.path.join(OUT, 'results.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
    write_report(results, os.path.join(OUT, 'report.md'))
    print(open(os.path.join(OUT, 'report.md'), encoding='utf-8').read())


if __name__ == '__main__':
    main()
