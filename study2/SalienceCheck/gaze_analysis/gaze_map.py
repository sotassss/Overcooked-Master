"""Pupil Invisible の録画に、視線とゲーム画面の注視領域 (AOI) を重ねた動画を作る（12/9 版）

画面上のゲームの位置は、ブラウザーで撮ったきれいなスクリーンショット（盤面＋下のパネル）と
各フレームを SIFT 特徴点で対応させ、射影変換で求める。
ガイド（シェフ＋吹き出し）の位置は Salience で変わる（High: 左にシェフ・盤面が下にずれる / Low: 右にシェフ）ので、
フレームごとにどちらの配置かを判定してから AOI を決める。

使い方: python gaze_map.py <録画フォルダ> <出力 mp4> <参照スクリーンショット> [開始秒 終了秒]
"""
import sys, os, csv
import cv2, numpy as np
import imageio_ffmpeg

rec, outp, clean_path = sys.argv[1], sys.argv[2], sys.argv[3]
t_from = float(sys.argv[4]) if len(sys.argv) > 4 else 0.0
t_to = float(sys.argv[5]) if len(sys.argv) > 5 else 1e9

g = np.fromfile(os.path.join(rec, "gaze ps1.raw"), dtype="<f4").reshape(-1, 2)
gt = np.fromfile(os.path.join(rec, "gaze ps1.time"), dtype="<u8").astype(np.int64)
wt = np.fromfile(os.path.join(rec, "PI world v1 ps1.time"), dtype="<u8").astype(np.int64)
t_start = wt[0]

# ---- 参照画像: Salience Low のスクリーンショット（1920x1080）から盤面＋下のパネルを切り出す ----
# 座標は「盤面の外枠の左上」を原点にした画面 px（盤面 784x510）
BOARD_X, BOARD_Y = 568, 252          # Low の画面での盤面の外枠の左上
RX0, RY0, RX1, RY1 = 530, 245, 1390, 925
RS = 0.5
clean = cv2.imread(clean_path)
ref = cv2.resize(clean[RY0:RY1, RX0:RX1], None, fx=RS, fy=RS, interpolation=cv2.INTER_AREA)
ref = cv2.GaussianBlur(ref, (3, 3), 0)
sift = cv2.SIFT_create(4000)
kr, dr = sift.detectAndCompute(cv2.cvtColor(ref, cv2.COLOR_BGR2GRAY), None)
bf = cv2.BFMatcher()

def rel_to_ref(pts):
    """盤面基準の座標 → 参照画像（縮小後）の座標"""
    p = np.float32(pts)
    return np.stack([(p[:, 0] + BOARD_X - RX0) * RS, (p[:, 1] + BOARD_Y - RY0) * RS], 1)

# ---- AOI（盤面基準の座標。x0, y0, x1, y1） ----
COMMON = {
    "Board":  (0, 0, 784, 510),
    "Panels": (-31, 525, 815, 670),
}
LAYOUT = {
    # Low: 吹き出しが左、シェフが右。盤面の上 114px にガイドの行、さらに上にタイマー
    "L": {"Guide_bubble": (-1, -104, 673, -26), "Guide_chef": (687, -114, 785, -16),
          "Timer_score": (169, -175, 614, -128)},
    # High: シェフが左（大きい）、吹き出しが右。ガイドの行が高くなり盤面が 68px 下がる
    "H": {"Guide_chef": (-1, -182, 165, -16), "Guide_bubble": (186, -165, 785, -33),
          "Timer_score": (169, -243, 614, -196)},
}
COL = {"Guide_chef": (0, 140, 255), "Guide_bubble": (0, 215, 255), "Board": (80, 200, 80),
       "Panels": (255, 160, 0), "Timer_score": (200, 100, 255), "Screen_other": (200, 200, 200),
       "Off_screen": (130, 130, 130)}
SCREEN = (-568, -252, 1352, 828)   # ブラウザー画面全体（1920x1080）を盤面基準で

def label(x, y, lay):
    for k, b in list(LAYOUT[lay].items()) + list(COMMON.items()):
        if b[0] <= x < b[2] and b[1] <= y < b[3]:
            return k
    if SCREEN[0] <= x < SCREEN[2] and SCREEN[1] <= y < SCREEN[3]:
        return "Screen_other"
    return "Off_screen"

# 配置の判定に使う点（シェフがいれば色が濃い）: High のシェフの位置と Low のシェフの位置
def grid(x0, y0, x1, y1, n=7):
    xs, ys = np.linspace(x0, x1, n), np.linspace(y0, y1, n)
    return np.array([(x, y) for x in xs for y in ys], np.float32)
PROBE_H = grid(20, -160, 145, -40)
PROBE_L = grid(700, -105, 772, -25)

def sat_at(hsv, pts):
    h, w = hsv.shape[:2]
    v = [hsv[int(y), int(x), 1] for x, y in pts if 0 <= x < w and 0 <= y < h]
    return float(np.mean(v)) if v else 0.0

# ---- 動画 ----
cap = cv2.VideoCapture(os.path.join(rec, "PI world v1 ps1.mp4"))
W, Hh = int(cap.get(3)), int(cap.get(4))
writer = imageio_ffmpeg.write_frames(outp, (W, Hh), fps=30, codec="libx264", quality=7,
                                     macro_block_size=1, pix_fmt_in="bgr24", ffmpeg_log_level="error")
writer.send(None)
csv_f = open(os.path.splitext(outp)[0] + "_aoi.csv", "w", newline="", encoding="utf-8")
cw = csv.writer(csv_f)
cw.writerow(["frame", "t_sec", "gaze_x", "gaze_y", "tracked", "salience_layout", "aoi", "inliers"])

QUAD = rel_to_ref([(-31, -250), (815, -250), (815, 670), (-31, 670)])   # 平滑化に使う 4 隅
sm_quad, last_ok, lay_hist = None, -999, []
inl = 0
FS = 0.6      # SIFT に使う縮小率
STALE = 6     # 位置が求まらないとき、直前の値を使い続けるフレーム数
counts = {}
i = -1
while True:
    ok, f = cap.read()
    if not ok:
        break
    i += 1
    t = (wt[i] - t_start) / 1e9
    if t < t_from:
        continue
    if t > t_to:
        break

    # 射影変換（速さのため 2 フレームに 1 回、0.6 倍に縮めた画像で求める。間のフレームは直前の値を使う）
    if i % 2 == 0:
        gray = cv2.resize(cv2.cvtColor(f, cv2.COLOR_BGR2GRAY), None, fx=FS, fy=FS, interpolation=cv2.INTER_AREA)
        kf, df = sift.detectAndCompute(gray, None)
        inl, H = 0, None
        if df is not None and len(kf) > 10:
            m = [p[0] for p in bf.knnMatch(dr, df, k=2) if len(p) == 2 and p[0].distance < 0.75 * p[1].distance]
            if len(m) >= 10:
                src = np.float32([kr[a.queryIdx].pt for a in m])
                dst = np.float32([kf[a.trainIdx].pt for a in m]) / FS
                H, mask = cv2.findHomography(src, dst, cv2.RANSAC, 6.0)
                inl = int(mask.sum()) if mask is not None else 0
        if H is not None and inl >= 15:
            q = cv2.perspectiveTransform(QUAD.reshape(-1, 1, 2), H).reshape(-1, 2)
            stale = sm_quad is None or i - last_ok > STALE
            jump = 1e9 if sm_quad is None else np.abs(q - sm_quad).max()
            if stale or (inl >= 25 and jump >= 40):
                sm_quad, last_ok = q, i          # 頭を速く動かしたとき: 遅れずに新しい位置へ
            elif jump < 40:
                sm_quad, last_ok = 0.5 * sm_quad + 0.5 * q, i   # 小さな揺れはならす
            # 対応点が少ないのに大きく跳んだときは誤りとみなして捨てる
    tracked = sm_quad is not None and i - last_ok <= STALE
    Hs = cv2.getPerspectiveTransform(QUAD, np.float32(sm_quad)) if tracked else None

    # 視線（このフレームの時刻にいちばん近いサンプル）
    k = int(np.clip(np.searchsorted(gt, wt[i]), 0, len(gt) - 1))
    gx, gy = g[k]

    aoi, lay = "", ""
    if tracked:
        to_img = lambda pts: cv2.perspectiveTransform(rel_to_ref(pts).reshape(-1, 1, 2), Hs).reshape(-1, 2)
        hsv = cv2.cvtColor(f, cv2.COLOR_BGR2HSV)
        lay_hist.append("H" if sat_at(hsv, to_img(PROBE_H)) > sat_at(hsv, to_img(PROBE_L)) else "L")
        lay_hist = lay_hist[-30:]
        lay = max(set(lay_hist), key=lay_hist.count)   # 直近 1 秒の多数決
        # High では盤面から下が 68px 下がるので、参照（Low）に対して盤面基準の座標はそのまま使える
        inv = np.linalg.inv(Hs)
        r = cv2.perspectiveTransform(np.float32([[[gx, gy]]]), inv).reshape(2)
        rx, ry = r[0] / RS - (BOARD_X - RX0), r[1] / RS - (BOARD_Y - RY0)
        aoi = label(rx, ry, lay)
        for name, b in list(LAYOUT[lay].items()) + list(COMMON.items()):
            c = to_img([(b[0], b[1]), (b[2], b[1]), (b[2], b[3]), (b[0], b[3])]).astype(np.int32)
            cv2.polylines(f, [c], True, COL[name], 2)
        counts[aoi] = counts.get(aoi, 0) + 1
    else:
        counts["(not tracked)"] = counts.get("(not tracked)", 0) + 1

    # 視線の軌跡（直近 0.3 秒）と現在の位置
    tr = (gt >= wt[i] - 300_000_000) & (gt <= wt[i])
    pts = g[tr].astype(int)
    for p, q2 in zip(pts[:-1:4], pts[4::4]):
        cv2.line(f, tuple(map(int, p)), tuple(map(int, q2)), (0, 255, 255), 2)
    cv2.circle(f, (int(gx), int(gy)), 22, (0, 0, 255), 3)
    cv2.circle(f, (int(gx), int(gy)), 3, (0, 0, 255), -1)
    cv2.rectangle(f, (0, 0), (W, 60), (0, 0, 0), -1)
    cv2.putText(f, f"t={t:6.1f}s", (15, 42), 0, 1.1, (255, 255, 255), 2)
    if tracked:
        cv2.putText(f, f"Sal:{lay}", (230, 42), 0, 1.0, (255, 255, 255), 2)
        cv2.putText(f, f"AOI: {aoi}", (380, 42), 0, 1.1, COL[aoi], 3)
    else:
        cv2.putText(f, "AOI: (game not tracked)", (380, 42), 0, 1.0, (150, 150, 150), 2)
    writer.send(np.ascontiguousarray(f))
    cw.writerow([i, round(t, 3), round(float(gx), 1), round(float(gy), 1), int(tracked), lay, aoi or "", inl])
    if i % 900 == 0:
        print(f"{os.path.basename(rec)}: {t:.0f}s", flush=True)

writer.close(); csv_f.close()
tot = sum(counts.values())
print(os.path.basename(rec), "frames", tot)
for k2, v in sorted(counts.items(), key=lambda x: -x[1]):
    print(f"  {k2:15s} {v:6d}  {100 * v / tot:5.1f}%")
