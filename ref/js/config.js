// ローカル (file:// or localhost) → Python サーバーに直接接続
// デプロイ環境 (Render 等) → 同一オリジンに接続
let API_BASE, WS_BASE;
if (window.location.protocol === 'file:'
    || window.location.hostname === 'localhost'
    || window.location.hostname === '127.0.0.1') {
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
