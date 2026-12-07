// file:// で開いたとき → ローカルの Python サーバー（8765）に接続
// http(s) で開いたとき（localhost の任意ポート・Render 等）→ ページを配信したサーバーに接続
let API_BASE, WS_BASE;
if (window.location.protocol === 'file:') {
    API_BASE = 'http://localhost:8765';
    WS_BASE = 'ws://localhost:8765';
} else {
    API_BASE = window.location.origin;
    WS_BASE = (window.location.protocol === 'https:' ? 'wss://' : 'ws://') + window.location.host;
}

// オブザーバーAI（黄色キャラ・アドバイス表示）の有効/無効
let observerEnabled = true;

// デバッグ用: 条件表示の有効/無効
let conditionDisplayEnabled = false;
