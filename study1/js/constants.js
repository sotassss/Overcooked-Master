// ====== ゲーム設定 ======
let TILE_SIZE = 70;
let GRID_WIDTH = 16;
let GRID_HEIGHT = 10;
let GAME_TIME = 90; // 秒（config.jsonのtime_limitで上書き）
const CUT_TIME = 2000; // ミリ秒

// ====== タイルタイプ ======
const TILE = {
    FLOOR: 0,
    WALL: 1,
    TOMATO_CRATE: 2,
    LETTUCE_CRATE: 3,
    CUTTING_BOARD: 4,
    PLATE_STACK: 5,
    SERVING: 6,
    TRASH: 7
};

// ====== アイテムタイプ ======
const ITEM = {
    NONE: null,
    TOMATO: 'tomato',
    LETTUCE: 'lettuce',
    TOMATO_CUT: 'tomato_cut',
    LETTUCE_CUT: 'lettuce_cut',
    PLATE: 'plate',
    SALAD: 'salad'
};

// ====== FSM状態（エージェント用） ======
const FSM_STATE = {
    IDLE: 'IDLE',
    FETCH_INGREDIENT: 'FETCH_INGREDIENT',
    GO_TO_CUTTING: 'GO_TO_CUTTING',
    CUTTING: 'CUTTING',
    FETCH_PLATE: 'FETCH_PLATE',
    GO_TO_PLATE_STATION: 'GO_TO_PLATE_STATION',
    ASSEMBLE: 'ASSEMBLE',
    SERVE: 'SERVE',
    WAIT: 'WAIT'
};
