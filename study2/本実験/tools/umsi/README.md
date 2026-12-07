# UMSI（重要度・サリエンス予測モデル）

Fosco, C., Casser, V., Kumar Bedi, A., O'Donovan, P., Hertzmann, A., Bylinskii, Z.
Predicting Visual Importance Across Graphic Design Types. In ACM UIST, 2020.
公式: http://predimportance.mit.edu / https://github.com/diviz-mit/predimportance-public

`../saliency_check.py` が自動で呼ぶ。TensorFlow は Python 3.14 に対応していないので、このフォルダーに Python 3.11 の環境を別に作る。

## 準備（初回だけ）

```
pip install uv
cd tools/umsi
curl -L -o umsi_full.h5 http://predimportance.mit.edu/data/xception_cl_fus_aspp_imp1k_10kl-3cc0.1mse-5nss5bc_bs4_ep30_valloss-2.5774_full.h5
python -m uv venv --python 3.11 .venv
python -m uv pip install --python .venv/Scripts/python.exe "tensorflow==2.15.*" "tf_keras==2.15.*" h5py pillow numpy scikit-image
```

モデル（120 MB）と `.venv` は git に入れない（`.gitignore` 済み）。

## 元のモデルとの違い

公式の `.h5` は Keras 2.2.4・Python 3.6 で保存されていて、Lambda 層が 1 つ Python 3.6 のバイトコードで入っている。
今の Python では読めないため、`umsi_predict.py` で同じ計算をする層（融合ベクトルを 30×40 に並べる）に置き換えてから重みを読む。
前処理（240×320 に余白付きで縮小、平均値を引く）と後処理は公式ノートブックと同じ。

公式リポジトリの見本画像 2 枚（広告ポスター `50.jpg`、写真 `COCO_val2014_000000001700.jpg`）で、
ノートブックに保存されている予測と同じ形のマップが出ることを確かめた（2026-12-03）。

分類の出力は 6 種（5 種のデザイン＋自然画像）だが、並び順は公開されていない。
見本で確かめたのは「写真 → 5 番」「広告ポスター → 0 番」だけなので、レポートでは番号で出す。

## ライセンス

モデルとコードは著者・MIT・Adobe の著作物で、**非商用の研究目的に限り**使える（公式リポジトリの LICENSE）。
論文で使うときは上の文献を引用する。
