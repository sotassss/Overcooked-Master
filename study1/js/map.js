// ====== マップ定義 ======
let map = [];
let humanStartX = 5, humanStartY = 5;
let agentStartX = 10, agentStartY = 5;

const CHAR_TO_TILE = {
    ' ': TILE.FLOOR,
    '-': TILE.WALL,
    't': TILE.TOMATO_CRATE,
    'l': TILE.LETTUCE_CRATE,
    'x': TILE.TRASH,
    'p': TILE.PLATE_STACK,
    '/': TILE.CUTTING_BOARD,
    '*': TILE.SERVING,
};

const TILE_TO_CHAR = {};
for (const [ch, tile] of Object.entries(CHAR_TO_TILE)) {
    TILE_TO_CHAR[tile] = ch;
}

function parseMapText(text) {
    const sections = text.trim().split('\n\n');

    // マップ部分をパース
    const mapLines = sections[0].split('\n');
    let maxWidth = 0;
    for (const line of mapLines) {
        if (line.length > maxWidth) maxWidth = line.length;
    }

    map = [];
    for (const line of mapLines) {
        const row = [];
        for (let i = 0; i < maxWidth; i++) {
            const ch = i < line.length ? line[i] : ' ';
            row.push(CHAR_TO_TILE[ch] !== undefined ? CHAR_TO_TILE[ch] : TILE.FLOOR);
        }
        map.push(row);
    }

    GRID_WIDTH = maxWidth;
    GRID_HEIGHT = map.length;

    // プレイヤー初期位置をパース
    if (sections.length > 1) {
        const posLines = sections[1].trim().split('\n');
        if (posLines.length >= 1) {
            const parts = posLines[0].trim().split(/\s+/).map(Number);
            humanStartX = parts[0];
            humanStartY = parts[1];
        }
        if (posLines.length >= 2) {
            const parts = posLines[1].trim().split(/\s+/).map(Number);
            agentStartX = parts[0];
            agentStartY = parts[1];
        }
    }
}

const DEFAULT_MAP_TEXT = 
`----------------
-t-          -l-
- -          - -
-              -
-x            x-
-              -
-              -
-p-          -p-
- -          - -
----////**///----

5 5
10 5`;

async function loadMap() {
    try {
        // サーバーからconfig.jsonで指定されたマップを取得
        const response = await fetch(API_BASE + '/map');
        if (!response.ok) throw new Error(response.status);
        const text = await response.text();
        parseMapText(text);
    } catch (e) {
        console.warn('サーバーからマップ取得失敗、デフォルトマップを使用:', e);
        parseMapText(DEFAULT_MAP_TEXT);
    }
}

async function loadMapByName(mapName) {
    try {
        // 指定した名前のマップを取得
        const response = await fetch(API_BASE + '/map/' + mapName);
        if (!response.ok) throw new Error(response.status);
        const text = await response.text();
        parseMapText(text);
    } catch (e) {
        console.warn('マップ取得失敗、デフォルトマップを使用:', e);
        parseMapText(DEFAULT_MAP_TEXT);
    }
}
