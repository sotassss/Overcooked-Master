// ====== エージェントAI（WebSocket通信のみ） ======
// ロジックは Python サーバー (server/agent_ai.py) に一本化

let agentWebSocket = null;
let agentConnected = false;
let pendingAction = null;

let agentUpdateCounter = 0;
const AGENT_UPDATE_INTERVAL = 1;

// AIの切る処理用（人間と同じく「トントン」と 10 回に分けて切る。間隔は毎回ばらつく）
// 人間はキーを 10 回押して切る。AI も 10 回に分け、1 回ごとの間隔・切るたびの速さ・途中の手止まりをばらつかせる
const AGENT_CHOPS = 10;                 // 何回で切り終わるか（人間と同じ）
const AGENT_CHOP_MS = 210;              // 1 回の基本間隔（ミリ秒）→ 平均でおよそ 2.3 秒で切り終わる
const AGENT_CUT_SPEED_RANGE = [0.8, 1.35]; // 切るたびの速さのばらつき（この範囲の倍率を間隔に掛ける）
const AGENT_CHOP_JITTER = 0.35;         // 1 回ごとの間隔のばらつき（±35%）
const AGENT_CUT_PAUSE_RATE = 0.3;       // 途中で手が止まる確率（1 回切るごと）
const AGENT_CUT_PAUSE_MS = [250, 700];  // 手が止まる長さ（ミリ秒）
let agentCuttingTarget = null; // 切っているまな板の座標 "x,y" or null
let agentChopTimes = [];       // 残りの各回を切るまでの時間（ミリ秒）
let agentChopsDone = 0;        // 何回切ったか
let agentChopElapsed = 0;      // 次の 1 回に向けて経過した時間（ミリ秒）
let agentCutLastTick = 0;      // 前回の更新時刻

function agentRand(lo, hi) { return lo + Math.random() * (hi - lo); }

// 1 つの食材を切り終わるまでの、1 回ごとの間隔を決める
function agentMakeChopTimes(alreadyDone) {
    const speed = agentRand(AGENT_CUT_SPEED_RANGE[0], AGENT_CUT_SPEED_RANGE[1]);
    const times = [];
    for (let i = alreadyDone; i < AGENT_CHOPS; i++) {
        times.push(AGENT_CHOP_MS * speed * agentRand(1 - AGENT_CHOP_JITTER, 1 + AGENT_CHOP_JITTER));
    }
    if (times.length > 1 && Math.random() < AGENT_CUT_PAUSE_RATE) {
        const k = 1 + Math.floor(Math.random() * (times.length - 1));
        times[k] += agentRand(AGENT_CUT_PAUSE_MS[0], AGENT_CUT_PAUSE_MS[1]);
    }
    return times;
}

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
                // 切り始め（または途中で離れたまな板に戻ってきた）。進み具合は updateAgentCutting で進める
                if (agentCuttingTarget !== key) {
                    agentCuttingTarget = key;
                    // 途中まで切られていれば、その続きから切る
                    agentChopsDone = Math.round((cuttingProgress[key] || 0) / (100 / AGENT_CHOPS));
                    agentChopsDone = Math.max(0, Math.min(AGENT_CHOPS - 1, agentChopsDone));
                    agentChopTimes = agentMakeChopTimes(agentChopsDone);
                    agentChopElapsed = 0;
                    agentCutLastTick = Date.now();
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
    agentChopTimes = [];
    agentChopsDone = 0;
    agentChopElapsed = 0;
}

// AIの切る進み具合を更新する（1 回ずつ、ばらついた間隔でゲージが 10% 進む）
function updateAgentCutting() {
    if (!agentCuttingTarget) return;

    const key = agentCuttingTarget;
    const now = Date.now();
    const dt = now - agentCutLastTick;
    agentCutLastTick = now;

    // まだ切る対象があるか確認
    const stationItem = stationItems[key];
    if (!stationItem || (stationItem !== ITEM.TOMATO && stationItem !== ITEM.LETTUCE)) {
        agentCuttingTarget = null;
        return;
    }

    // まな板の前を離れているあいだは手が止まる（戻ってきて続きを切る）
    const [bx, by] = key.split(',').map(Number);
    if (Math.abs(agent.x - bx) + Math.abs(agent.y - by) !== 1) {
        agentCuttingTarget = null;
        return;
    }

    agentChopElapsed += dt;
    while (agentChopTimes.length > 0 && agentChopElapsed >= agentChopTimes[0]) {
        agentChopElapsed -= agentChopTimes.shift();
        agentChopsDone++;
    }
    cuttingProgress[key] = Math.min(agentChopsDone * (100 / AGENT_CHOPS), 100);

    // 10 回切ったら切り終わり
    if (agentChopsDone >= AGENT_CHOPS) {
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
