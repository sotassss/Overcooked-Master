// ====== エージェントAI（WebSocket通信のみ） ======
// ロジックは Python サーバー (server/agent_ai.py) に一本化

let agentWebSocket = null;
let agentConnected = false;
let pendingAction = null;

let agentUpdateCounter = 0;
const AGENT_UPDATE_INTERVAL = 1;

// AIの切る処理用（時間ベース）
const AGENT_CUT_DURATION = 1200; // 切り終わるまでの時間（ミリ秒）
const AGENT_CUT_STEP_INTERVAL = 100; // ゲージ更新間隔（ミリ秒）
let agentCuttingTarget = null; // 切っているまな板の座標 "x,y" or null
let agentCuttingStartTime = 0; // 切り始めた時刻
let agentLastCutStep = -1; // 最後にゲージを更新したステップ

// ====== WebSocket接続 ======

function connectAgentServer() {
    try {
        agentWebSocket = new WebSocket(WS_BASE + '/ws?session=' + encodeURIComponent(SESSION_ID));

        agentWebSocket.onopen = () => {
            console.log('Agent server connected');
            agentConnected = true;
        };

        agentWebSocket.onclose = () => {
            console.log('Agent server disconnected');
            agentConnected = false;
            setTimeout(connectAgentServer, 3000);
        };

        agentWebSocket.onerror = (error) => {
            console.error('WebSocket error:', error);
            agentConnected = false;
        };

        agentWebSocket.onmessage = (event) => {
            try {
                const action = JSON.parse(event.data);
                pendingAction = action;
            } catch (e) {
                console.error('Failed to parse action:', e);
            }
        };
    } catch (e) {
        console.error('Failed to connect:', e);
        agentConnected = false;
    }
}

function sendGameState() {
    if (!agentConnected || !agentWebSocket) return;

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
        agentWebSocket.send(JSON.stringify(gameState));
    } catch (e) {
        console.error('Failed to send game state:', e);
    }
}

function executeAgentAction(action) {
    if (!action || action.action === 'wait') return;

    const dir = action.direction;
    if (!dir) return;

    if (action.action === 'move') {
        const newX = agent.x + dir.x;
        const newY = agent.y + dir.y;
        if (canMove(newX, newY) && !(newX === human.x && newY === human.y)) {
            agent.x = newX;
            agent.y = newY;
        }
    } else if (action.action === 'interact') {
        const tx = agent.x + dir.x;
        const ty = agent.y + dir.y;
        if (tx >= 0 && tx < GRID_WIDTH && ty >= 0 && ty < GRID_HEIGHT) {
            const key = `${tx},${ty}`;
            const isCutting = map[ty][tx] === TILE.CUTTING_BOARD
                && !agent.holding
                && (stationItems[key] === ITEM.TOMATO || stationItems[key] === ITEM.LETTUCE);

            if (isCutting) {
                // 切り始めのトリガー（時間ベースで進捗を管理）
                if (agentCuttingTarget !== key) {
                    agentCuttingTarget = key;
                    agentCuttingStartTime = Date.now();
                    agentLastCutStep = -1;
                    // 最初のステップ分のゲージを即座に表示
                    const totalSteps = AGENT_CUT_DURATION / AGENT_CUT_STEP_INTERVAL;
                    cuttingProgress[key] = 100 / totalSteps;
                }
                // 実際の進捗更新はupdateAgentCuttingで行う
            } else {
                doActionOnTile(agent, tx, ty);
            }
        }
    } else if (action.action === 'pickup_raw') {
        // 包丁台から生材料を直接回収（通常のinteractでは切る動作になるため専用アクション）
        const tx = agent.x + dir.x;
        const ty = agent.y + dir.y;
        if (tx >= 0 && tx < GRID_WIDTH && ty >= 0 && ty < GRID_HEIGHT) {
            const key = `${tx},${ty}`;
            if (map[ty][tx] === TILE.CUTTING_BOARD && !agent.holding) {
                const item = stationItems[key];
                if (item === ITEM.TOMATO || item === ITEM.LETTUCE) {
                    agent.holding = item;
                    stationItems[key] = ITEM.NONE;
                    cuttingProgress[key] = 0;
                }
            }
        }
    } else if (action.action === 'swap_board') {
        // 包丁台のアイテムと手持ちを入れ替え
        const tx = agent.x + dir.x;
        const ty = agent.y + dir.y;
        if (tx >= 0 && tx < GRID_WIDTH && ty >= 0 && ty < GRID_HEIGHT) {
            const key = `${tx},${ty}`;
            if (map[ty][tx] === TILE.CUTTING_BOARD && agent.holding) {
                const boardItem = stationItems[key];
                if (boardItem && boardItem !== agent.holding) {
                    stationItems[key] = agent.holding;
                    agent.holding = boardItem;
                    cuttingProgress[key] = 0;
                }
            }
        }
    }
}

// ====== 外部API（game.jsから呼ばれる） ======
function initAgentConnection() {
    connectAgentServer();
}

function resetAgentAI() {
    pendingAction = null;
    agentCuttingTarget = null;
    agentCuttingStartTime = 0;
    agentLastCutStep = -1;
}

// AIの切る進捗を時間ベースで更新
function updateAgentCutting() {
    if (!agentCuttingTarget) return;

    const key = agentCuttingTarget;

    // まだ切る対象があるか確認
    const stationItem = stationItems[key];
    if (!stationItem || (stationItem !== ITEM.TOMATO && stationItem !== ITEM.LETTUCE)) {
        agentCuttingTarget = null;
        return;
    }

    const elapsed = Date.now() - agentCuttingStartTime;

    // 経過時間に基づいて進捗を計算（0.1秒ごとにステップ）
    const totalSteps = AGENT_CUT_DURATION / AGENT_CUT_STEP_INTERVAL;
    const currentStep = Math.floor(elapsed / AGENT_CUT_STEP_INTERVAL);
    const progress = Math.min((currentStep + 1) * (100 / totalSteps), 100);

    cuttingProgress[key] = progress;

    // 100%に達したら切り終わり
    if (elapsed >= AGENT_CUT_DURATION) {
        stationItems[key] = stationItem === ITEM.TOMATO ? ITEM.TOMATO_CUT : ITEM.LETTUCE_CUT;
        cuttingProgress[key] = 100;
        agentCuttingTarget = null;
    }
}

function updateAgent() {
    agentUpdateCounter++;

    if (agentConnected) {
        // サーバーへ状態送信（2フレームごと）
        if (agentUpdateCounter % 2 === 0) {
            sendGameState();
        }
        // サーバーからのアクション実行
        if (agentUpdateCounter % AGENT_UPDATE_INTERVAL === 0 && pendingAction) {
            executeAgentAction(pendingAction);
            pendingAction = null;
        }
    }

    // AIの切る進捗を更新（時間ベース）- アクション実行後に更新
    updateAgentCutting();
    // 未接続時: エージェントは待機（Python サーバー起動が前提）
}
