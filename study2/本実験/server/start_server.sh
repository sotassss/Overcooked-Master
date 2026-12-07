#!/bin/bash
cd "$(dirname "$0")"

# .env があれば読み込み
if [ -f ".env" ]; then
    set -a
    source .env
    set +a
fi

# 仮想環境があれば使用
if [ -d "venv" ]; then
    source venv/bin/activate
fi

# 依存関係をインストール（初回のみ）
pip install -q -r requirements.txt

# サーバー起動
echo "Starting Overcooked Agent Server..."
echo "URL: ws://localhost:8765/ws"
echo "Press Ctrl+C to stop"
python3 main.py
