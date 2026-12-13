// 実験の途中でうっかり再読み込み・タブを閉じるのを防ぐ。
// - F5 / Ctrl+R / Cmd+R（Shift 付きも）を効かなくする
// - ブラウザーの再読み込みボタン・タブを閉じる・戻るでは、ブラウザーの確認ダイアログを出す
// 実験の流れで次のページへ進むときは、その直前に allowPageLeave() を呼ぶ。
(function () {
    let leaveAllowed = false;

    window.allowPageLeave = function () {
        leaveAllowed = true;
    };

    document.addEventListener('keydown', function (e) {
        const key = (e.key || '').toLowerCase();
        const isReload = key === 'f5' || ((e.ctrlKey || e.metaKey) && key === 'r');
        if (isReload) {
            e.preventDefault();
            e.stopPropagation();
        }
    }, true);

    window.addEventListener('beforeunload', function (e) {
        if (leaveAllowed) return;
        e.preventDefault();
        e.returnValue = '';  // 古いブラウザー向け。文言はブラウザーが決める
        return '';
    });
})();
