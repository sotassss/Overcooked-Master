# -*- coding: utf-8 -*-
"""UMSI（Fosco et al., UIST 2020）で重要度マップを予測する。

tools/umsi/.venv（Python 3.11 + TensorFlow 2.15）で動かす。saliency_check.py から呼ばれる。
  .venv/Scripts/python umsi_predict.py 出力フォルダ 画像1 [画像2 ...]
画像ごとに <出力フォルダ>/<画像名>.umsi.npy（元画像と同じ大きさ、0〜1）を書く。

元のモデル（Keras 2.2.4 で保存した .h5）は Python 3.6 のバイトコードの Lambda 層を 1 つ含み、
今の Python では読めない。その Lambda は「融合ベクトルを 30×40 のマップに並べる」だけなので
（K.repeat_elements と K.expand_dims を2回ずつ）、同じ計算をする層に置き換えてから重みを読む。
前処理と後処理は公式ノートブック umsi_simple_inference_from_full_model.ipynb と同じ。

モデル: http://predimportance.mit.edu/data/xception_cl_fus_aspp_imp1k_10kl-3cc0.1mse-5nss5bc_bs4_ep30_valloss-2.5774_full.h5
ライセンス: 著者・MIT・Adobe の著作物。非商用の研究目的のみ（公式リポジトリの LICENSE を参照）。
"""
import json, os, sys
os.environ.setdefault('TF_CPP_MIN_LOG_LEVEL', '2')
import numpy as np
import h5py
from PIL import Image
import tensorflow as tf
from skimage.transform import resize

HERE = os.path.dirname(os.path.abspath(__file__))
MODEL_PATH = os.path.join(HERE, 'umsi_full.h5')
SHAPE_R, SHAPE_C = 240, 320
MEAN = (103.939, 116.779, 123.68)


class TileFusion(tf.keras.layers.Layer):
    """元の Lambda 層と同じ: (b, n) → (b, 30, 40, n)"""
    def call(self, x):
        x = tf.keras.backend.expand_dims(x, axis=1)
        x = tf.keras.backend.repeat_elements(x, 40, axis=1)
        x = tf.keras.backend.expand_dims(x, axis=1)
        return tf.keras.backend.repeat_elements(x, 30, axis=1)

    def compute_output_shape(self, s):
        return (s[0], 30, 40, s[1])


def load_model():
    with h5py.File(MODEL_PATH, 'r') as f:
        cfg = json.loads(f.attrs['model_config'])
    for layer in cfg['config']['layers']:
        if layer['class_name'] == 'Lambda':
            layer['class_name'] = 'TileFusion'
            layer['config'] = {'name': layer['config']['name'], 'trainable': False}
    model = tf.keras.models.model_from_json(json.dumps(cfg), custom_objects={'TileFusion': TileFusion})
    model.load_weights(MODEL_PATH)
    return model


def padding(img):
    """公式ノートブックと同じ: 縦横比を保って 240×320 に収め、余白を黒で埋める"""
    out = np.zeros((SHAPE_R, SHAPE_C, 3), dtype=np.uint8)
    w, h = img.size
    if h / SHAPE_R > w / SHAPE_C:
        nc = (w * SHAPE_R) // h
        img = img.resize((nc, SHAPE_R))
        nc = min(nc, SHAPE_C)
        x0 = (SHAPE_C - nc) // 2
        out[:, x0:x0 + nc] = np.asarray(img)[:, :nc]
    else:
        nr = (h * SHAPE_C) // w
        img = img.resize((SHAPE_C, nr))
        nr = min(nr, SHAPE_R)
        y0 = (SHAPE_R - nr) // 2
        out[y0:y0 + nr, :] = np.asarray(img)[:nr]
    return out


def postprocess(pred, h, w):
    """公式ノートブックと同じ: 予測を元画像の大きさに戻し、余白の分を切り取る"""
    pr, pc = pred.shape
    if h / pr > w / pc:
        nc = (pc * h) // pr
        p = resize(pred, (h, nc))
        x0 = (p.shape[1] - w) // 2
        return p[:, x0:x0 + w]
    nr = (pr * w) // pc
    p = resize(pred, (nr, w))
    y0 = (p.shape[0] - h) // 2
    return p[y0:y0 + h, :]


def main():
    out_dir, paths = sys.argv[1], sys.argv[2:]
    os.makedirs(out_dir, exist_ok=True)
    model = load_model()
    ims = [Image.open(p).convert('RGB') for p in paths]
    batch = np.stack([padding(im) for im in ims]).astype(np.float32)
    for c in range(3):
        batch[..., c] -= MEAN[c]
    pred = model.predict(batch, verbose=0)
    maps, classes = pred[0], pred[-1]
    for p, im, m, cl in zip(paths, ims, maps, classes):
        w, h = im.size
        sal = postprocess(m[:, :, 0], h, w)
        sal = (sal - sal.min()) / (sal.max() - sal.min() + 1e-12)
        dst = os.path.join(out_dir, os.path.splitext(os.path.basename(p))[0] + '.umsi.npy')
        np.save(dst, sal.astype(np.float32))
        print(json.dumps({'image': p, 'map': dst, 'class_probs': [round(float(v), 4) for v in cl]}))


if __name__ == '__main__':
    main()
