// ====== Observer AI（WebSocket通信） ======
// ゲーム状態をサーバーに送信し、人間プレイヤーへのアドバイスを受信・表示する

let observerWebSocket = null;
let observerConnected = false;
let currentAdvice = '';
let currentAdviceType = '';
let adviceStale = false;  // アクションによりアドバイスが古くなったフラグ

let pendingAdvice = null;  // アクション後に届いた次のアドバイス待ち
let observerUpdateCounter = 0;
let observerActive = true;

// 不完全サラダ専用チェック
let incompleteSaladInterval = null;
let lastIncompleteSaladState = false;

// 弱AIフォローアップ（遅延切替）
let followUpTimer = null;
let followUpActive = false;  // followup表示中フラグ（巻き戻し防止）

// ====== WebSocket接続 ======

function connectObserverServer() {
    try {
        observerWebSocket = new WebSocket(WS_BASE + '/ws/observer?session=' + encodeURIComponent(SESSION_ID));

        observerWebSocket.onopen = () => {
            console.log('Observer server connected');
            observerConnected = true;
        };

        observerWebSocket.onclose = () => {
            console.log('Observer server disconnected');
            observerConnected = false;
            setTimeout(connectObserverServer, 3000);
        };

        observerWebSocket.onerror = (error) => {
            console.error('Observer WebSocket error:', error);
            observerConnected = false;
        };

        observerWebSocket.onmessage = (event) => {
            try {
                const data = JSON.parse(event.data);
                updateAdviceDisplay(data);
            } catch (e) {
                console.error('Failed to parse observer response:', e);
            }
        };
    } catch (e) {
        console.error('Failed to connect observer:', e);
        observerConnected = false;
    }
}

function setObserverActive(active) {
    observerActive = active;
    if (typeof guideSetAbsent === 'function') guideSetAbsent(!active);
    const adviceBox = document.getElementById('adviceBox');
    const adviceContent = document.getElementById('adviceContent');
    if (!active) {
        resetObserver();
        // ベースライン: グレーアウトして不在メッセージ表示
        if (adviceBox) adviceBox.classList.add('inactive');
        if (adviceContent) {
            adviceContent.textContent = t('observer.absent');
            adviceContent.classList.add('advice-inactive');
        }
    } else {
        if (adviceBox) adviceBox.classList.remove('inactive');
        if (adviceContent) adviceContent.classList.remove('advice-inactive');
        startIncompleteSaladCheck();
    }
}

function sendStateToObserver() {
    if (!observerActive || !observerConnected || !observerWebSocket) return;

    const gameState = {
        map: map,
        humanPos: [human.x, human.y],
        humanHolding: human.holding,
        humanSaladContents: human.saladContents,
        agentPos: [agent.x, agent.y],
        agentHolding: agent.holding,
        agentSaladContents: agent.saladContents,
        stationItems: stationItems,
        stationSaladContents: stationSaladContents,
        cuttingProgress: cuttingProgress,
        orders: orders.map(o => ({
            id: o.id,
            type: o.type,
            timeLeft: o.timeLeft,
            ingredients: o.ingredients
        }))
    };

    try {
        observerWebSocket.send(JSON.stringify(gameState));
    } catch (e) {
        console.error('Failed to send state to observer:', e);
    }
}

function applyAdvice(adviceText, adviceType) {
    // アドバイス変更時は保留中のフォローアップをキャンセル
    cancelFollowUp();
    followUpActive = false;

    currentAdvice = adviceText;
    currentAdviceType = adviceType;
    adviceStale = false;

    const el = document.getElementById('adviceContent');
    if (!el) return;

    el.textContent = adviceText;

    // Study 2: サリエンス高のときはキャラクターの動きと効果音（guide_salience.js）
    if (typeof guideOnAdvice === 'function') guideOnAdvice(adviceText, adviceType);

    // タイプ別にクラスを切り替え
    el.className = 'advice-content';
    if (adviceType === 'urgent') {
        el.classList.add('advice-urgent');
    } else if (adviceType === 'action') {
        el.classList.add('advice-action');
    }
}

// ====== 弱AIフォローアップ（遅延切替） ======

function scheduleFollowUp(followUpText, adviceType) {
    cancelFollowUp();
    followUpTimer = setTimeout(() => {
        followUpTimer = null;
        applyAdvice(followUpText, adviceType);
        followUpActive = true;  // applyAdviceがクリアした後に再セット
    }, 3000);
}

function cancelFollowUp() {
    if (followUpTimer) {
        clearTimeout(followUpTimer);
        followUpTimer = null;
    }
}

// ====== アドバイス表示更新 ======

function updateAdviceDisplay(data) {
    const adviceText = data.advice || '';
    const adviceType = data.type || 'info';
    const isIncompleteSalad = data.incompleteSalad === true;
    const followUp = data.followUpAdvice || null;

    // フォローアップ表示中: 「AIから受け取り」を二度と出さない
    if (followUpActive) {
        if (followUp) {
            // followUp付き → 初期表示をスキップし、followUpを直接適用
            if (followUp !== currentAdvice) {
                applyAdvice(followUp, adviceType);
                followUpActive = true;  // applyAdviceがクリアした後に再セット
            }
            return;
        }
        // followUp無し → テキスト一致なら維持、異なれば状況変化で解除
        if (adviceText === currentAdvice) {
            return;
        }
        followUpActive = false;
    }

    // 不完全サラダ検出状態の変化をログ
    if (isIncompleteSalad && !lastIncompleteSaladState) {
        console.log(`[Observer] 不完全サラダ検出: 不足=${data.missingSaladIngredient}`);
    }
    lastIncompleteSaladState = isIncompleteSalad;

    // アドバイスが変わっていない → フォローアップのスケジュールのみ確認
    if (adviceText === currentAdvice) {
        if (followUp && !followUpTimer && followUp !== currentAdvice) {
            scheduleFollowUp(followUp, adviceType);
        }
        return;
    }

    // 初回表示 / アクション後（stale）/ urgent / 不完全サラダ検出 → 即時更新
    if (!currentAdvice || adviceStale || adviceType === 'urgent' || currentAdviceType === 'urgent' || isIncompleteSalad) {
        applyAdvice(adviceText, adviceType);
        // フォローアップがあれば2秒後に切替をスケジュール
        if (followUp) {
            scheduleFollowUp(followUp, adviceType);
        }
    } else {
        // ゲーム状態の微変動によるチラつき防止: 次のアクションまで保留
        pendingAdvice = { advice: adviceText, type: adviceType };
    }
}

/**
 * プレイヤーがアクションを実行した時に呼ぶ。
 * アドバイスを「古い」とマークし、次のサーバー応答で即座に更新させる。
 * 保留中のアドバイス・フォローアップは古い状態に基づくため破棄する。
 */
function onPlayerAction() {
    adviceStale = true;
    pendingAdvice = null;
    cancelFollowUp();
    // followUpActive はクリアしない（状況変化はサーバー応答で判定）
    // 即座に状態送信してアドバイスを取得
    sendStateToObserver();
}

// ====== 不完全サラダ専用チェックループ（1秒間隔） ======

function startIncompleteSaladCheck() {
    if (incompleteSaladInterval) return;
    incompleteSaladInterval = setInterval(() => {
        if (!observerActive || !observerConnected || !observerWebSocket) return;
        if (!gameRunning) return;
        // 1秒ごとに強制更新: 古いアドバイスが残り続けるのを防ぐ
        adviceStale = true;
        sendStateToObserver();
    }, 1000);
}

function stopIncompleteSaladCheck() {
    if (incompleteSaladInterval) {
        clearInterval(incompleteSaladInterval);
        incompleteSaladInterval = null;
    }
    lastIncompleteSaladState = false;
}

// ====== 外部API（game.jsから呼ばれる） ======

function initObserverConnection() {
    connectObserverServer();
    startIncompleteSaladCheck();
}

function resetObserver() {
    currentAdvice = '';
    currentAdviceType = '';
    adviceStale = false;
    pendingAdvice = null;
    cancelFollowUp();
    followUpActive = false;
    stopIncompleteSaladCheck();
    const el = document.getElementById('adviceContent');
    if (el) {
        el.textContent = '';
        el.className = 'advice-content';
    }
}

function updateObserver() {
    observerUpdateCounter++;

    if (observerConnected) {
        // 2フレームごとに状態送信（agent と同じ頻度）
        if (observerUpdateCounter % 2 === 0) {
            sendStateToObserver();
        }
    }
}
