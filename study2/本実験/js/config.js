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

// セッション ID: サーバーが参加者ごとに Task AI・ガイドAI・条件を分けて持つための ID。
// タブごとに 1 つ作り、アンケート画面との行き来（同じタブ）では同じ ID を使い続ける。
// /condition の body と WebSocket の URL（?session=）に付けて送る。
const SESSION_ID = (() => {
    const KEY = 'oc_session_id';
    let sid = null;
    try { sid = sessionStorage.getItem(KEY); } catch (e) { /* 使えない環境では毎回作る */ }
    if (!sid) {
        sid = (window.crypto && crypto.randomUUID)
            ? crypto.randomUUID()
            : Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 12);
        try { sessionStorage.setItem(KEY, sid); } catch (e) { /* 同上 */ }
    }
    return sid;
})();

// オブザーバーAI（黄色キャラ・アドバイス表示）の有効/無効
let observerEnabled = true;

// デバッグ用: 条件表示の有効/無効
let conditionDisplayEnabled = false;
