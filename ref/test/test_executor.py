"""
executor.py (ActionExecutor) のテスト

対象: ターゲット解決、A*パス探索、移動アクション生成、人間回避
"""

import sys
import os

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'server'))

from models import Tile, Item, GameState, Personality, get_reachable_floors
from executor import ActionExecutor

# ====== test1マップ定義 ======

TEST1_MAP = [
    [1, 2, 1, 1, 3, 2, 1, 1, 5, 5, 5, 1, 1],
    [4, 0, 1, 2, 0, 0, 1, 0, 0, 0, 0, 0, 1],
    [6, 0, 1, 5, 0, 0, 1, 0, 0, 0, 0, 0, 4],
    [2, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1],
    [1, 3, 3, 7, 1, 1, 1, 3, 5, 7, 1, 1, 1],
]


def make_executor() -> ActionExecutor:
    """決定論的テスト用エグゼキュータ"""
    p = Personality(
        think_time_base=0.0,
        think_time_variance=0.0,
        accuracy=1.0,
        optimal_rate=1.0,
        hesitation_rate=0.0,
        detour_rate=0.0,
        side_preference=0.5,
        urgency_threshold=12,
        panic_error_bonus=0.0,
    )
    return ActionExecutor(p)


def make_state(agent_pos=(10, 3), human_pos=(1, 3), **kwargs) -> GameState:
    return GameState(
        map=TEST1_MAP,
        human_pos=human_pos,
        human_holding=kwargs.get('human_holding'),
        human_salad_contents=kwargs.get('human_salad_contents'),
        agent_pos=agent_pos,
        agent_holding=kwargs.get('agent_holding'),
        agent_salad_contents=kwargs.get('agent_salad_contents'),
        station_items=kwargs.get('station_items', {}),
        station_salad_contents=kwargs.get('station_salad_contents', {}),
        cutting_progress=kwargs.get('cutting_progress', {}),
        orders=[],
    )


# ========================================
# ターゲット解決
# ========================================

class TestResolveTarget:
    def test_serve_finds_serving(self):
        """serve → SERVING タイル位置を返す"""
        exe = make_executor()
        state = make_state(agent_pos=(1, 2), human_pos=(10, 3))
        reachable = get_reachable_floors(state, exclude_pos=state.human_pos)
        target = exe.resolve_target(state, "serve", None, reachable, deterministic=True)
        assert target == (0, 2)

    def test_get_plate_finds_plate_stack(self):
        """get_plate → PLATE_STACK を返す"""
        exe = make_executor()
        state = make_state(agent_pos=(10, 3))
        reachable = get_reachable_floors(state, exclude_pos=state.human_pos)
        target = exe.resolve_target(state, "get_plate", None, reachable, deterministic=True)
        assert target is not None
        x, y = target
        assert TEST1_MAP[y][x] == Tile.PLATE_STACK

    def test_direct_target_passthrough(self):
        """relay, pickup_relay 等 → target をそのまま返す"""
        exe = make_executor()
        state = make_state()
        reachable = get_reachable_floors(state, exclude_pos=state.human_pos)
        for task_type in ["relay", "pickup_relay", "assemble", "cut", "place_item"]:
            result = exe.resolve_target(state, task_type, (6, 2), reachable, deterministic=True)
            assert result == (6, 2)


# ========================================
# A* パス探索
# ========================================

class TestPathfinding:
    def test_same_position_returns_single(self):
        """同じ位置への探索 → 自分だけのパス"""
        exe = make_executor()
        state = make_state(agent_pos=(10, 3))
        path = exe._a_star_deterministic(state, (10, 3), (10, 3))
        assert path == [(10, 3)]

    def test_adjacent_path(self):
        """隣接タイルへの最短パス"""
        exe = make_executor()
        state = make_state(agent_pos=(10, 3))
        path = exe._a_star_deterministic(state, (10, 3), (11, 3))
        assert path == [(10, 3), (11, 3)]

    def test_avoids_walls(self):
        """壁を避けて経路探索"""
        exe = make_executor()
        state = make_state(agent_pos=(7, 1))
        path = exe._a_star_deterministic(state, (7, 1), (11, 3))
        assert path is not None and len(path) > 0
        for x, y in path:
            assert TEST1_MAP[y][x] == Tile.FLOOR

    def test_avoids_human(self):
        """人間位置を避けて経路探索"""
        exe = make_executor()
        state = make_state(agent_pos=(8, 3), human_pos=(9, 3))
        path = exe._a_star_deterministic(state, (8, 3), (10, 3))
        assert path is not None and len(path) > 0
        for pos in path[1:-1]:
            assert pos != (9, 3)

    def test_unreachable_returns_empty(self):
        """到達不能な位置 → 空リスト"""
        exe = make_executor()
        state = make_state(agent_pos=(10, 3))
        path = exe._a_star_deterministic(state, (10, 3), (1, 1))
        assert path == []


# ========================================
# 移動アクション
# ========================================

class TestMovement:
    def test_move_toward_target(self):
        """ターゲットに向かって移動"""
        exe = make_executor()
        state = make_state(agent_pos=(8, 3))
        # CUTTING_BOARD(12,2) に向かう
        result = exe.move_toward(state, (12, 2), is_urgent=False, deterministic=True)
        assert result["action"] == "move"
        dx = result["direction"]["x"]
        dy = result["direction"]["y"]
        assert abs(dx) + abs(dy) == 1

    def test_yield_to_human(self):
        """人間に道を譲る"""
        exe = make_executor()
        state = make_state(agent_pos=(8, 3), human_pos=(9, 3))
        result = exe.yield_to_human(state)
        assert result is not None
        assert result["action"] == "move"
        # 人間から離れる方向に移動
        new_x = state.agent_pos[0] + result["direction"]["x"]
        new_y = state.agent_pos[1] + result["direction"]["y"]
        assert (new_x, new_y) != state.human_pos

    def test_get_valid_moves(self):
        """有効な移動先を返す"""
        exe = make_executor()
        state = make_state(agent_pos=(10, 3))
        moves = exe._get_valid_moves(state, 10, 3)
        for x, y in moves:
            assert TEST1_MAP[y][x] == Tile.FLOOR
