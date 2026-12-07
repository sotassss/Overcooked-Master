"""
models.py のユーティリティ関数テスト

対象: get_reachable_floors, can_reach_tile_type, is_station_reachable, has_adjacent_floor
"""

import sys
import os

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'server'))

from models import (
    Tile, Item, GameState,
    get_reachable_floors, can_reach_tile_type,
    is_station_reachable, has_adjacent_floor, is_adjacent,
)

# ====== test1マップ定義 ======

TEST1_MAP = [
    # y=0: -t--lt--ppp--
    [1, 2, 1, 1, 3, 2, 1, 1, 5, 5, 5, 1, 1],
    # y=1: / -t  -     -   (/ = CUTTING_BOARD)
    [4, 0, 1, 2, 0, 0, 1, 0, 0, 0, 0, 0, 1],
    # y=2: * -p  -     /   (* = SERVING, / = CUTTING_BOARD)
    [6, 0, 1, 5, 0, 0, 1, 0, 0, 0, 0, 0, 4],
    # y=3: t     -     -
    [2, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1],
    # y=4: -llx---lpx---   (x = TRASH)
    [1, 3, 3, 7, 1, 1, 1, 3, 5, 7, 1, 1, 1],
]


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
        orders=kwargs.get('orders', []),
    )


# ========================================
# get_reachable_floors
# ========================================

class TestGetReachableFloors:
    def test_right_zone_floors(self):
        """右ゾーンのエージェントは右側の床のみ到達可能"""
        state = make_state(agent_pos=(10, 3))
        reachable = get_reachable_floors(state)
        assert (7, 1) in reachable
        assert (10, 3) in reachable
        assert (11, 2) in reachable

    def test_right_zone_excludes_left(self):
        """右ゾーンから左ゾーンは到達不可"""
        state = make_state(agent_pos=(10, 3))
        reachable = get_reachable_floors(state)
        assert (1, 1) not in reachable
        assert (1, 3) not in reachable
        assert (5, 3) not in reachable

    def test_left_zone_floors(self):
        """左ゾーンのエージェントは左側の床のみ到達可能"""
        state = make_state(agent_pos=(1, 3), human_pos=(10, 3))
        reachable = get_reachable_floors(state)
        assert (1, 1) in reachable
        assert (4, 1) in reachable
        assert (1, 3) in reachable

    def test_exclude_human_pos(self):
        """exclude_pos で人間位置を除外"""
        state = make_state(agent_pos=(10, 3))
        reachable = get_reachable_floors(state, exclude_pos=(9, 3))
        assert (9, 3) not in reachable
        assert (10, 3) in reachable


# ========================================
# can_reach_tile_type
# ========================================

class TestCanReachTileType:
    def test_right_zone_cannot_reach_serving(self):
        """右ゾーンから SERVING(0,2) に到達不能"""
        state = make_state(agent_pos=(10, 3))
        reachable = get_reachable_floors(state)
        assert not can_reach_tile_type(state, Tile.SERVING, reachable)

    def test_right_zone_cannot_reach_tomato_crate(self):
        """右ゾーンから TOMATO_CRATE に到達不能"""
        state = make_state(agent_pos=(10, 3))
        reachable = get_reachable_floors(state)
        assert not can_reach_tile_type(state, Tile.TOMATO_CRATE, reachable)

    def test_right_zone_can_reach_plate_stack(self):
        """右ゾーンから PLATE_STACK に到達可能"""
        state = make_state(agent_pos=(10, 3))
        reachable = get_reachable_floors(state)
        assert can_reach_tile_type(state, Tile.PLATE_STACK, reachable)

    def test_right_zone_can_reach_lettuce_crate(self):
        """右ゾーンから LETTUCE_CRATE に到達可能"""
        state = make_state(agent_pos=(10, 3))
        reachable = get_reachable_floors(state)
        assert can_reach_tile_type(state, Tile.LETTUCE_CRATE, reachable)

    def test_right_zone_can_reach_cutting_board(self):
        """右ゾーンから CUTTING_BOARD(12,2) に到達可能"""
        state = make_state(agent_pos=(10, 3))
        reachable = get_reachable_floors(state)
        assert can_reach_tile_type(state, Tile.CUTTING_BOARD, reachable)

    def test_left_zone_can_reach_serving(self):
        """左ゾーンから SERVING(0,2) に到達可能"""
        state = make_state(agent_pos=(1, 3), human_pos=(10, 3))
        reachable = get_reachable_floors(state)
        assert can_reach_tile_type(state, Tile.SERVING, reachable)


# ========================================
# is_station_reachable
# ========================================

class TestIsStationReachable:
    def test_reachable_station(self):
        """到達可能ゾーン内のステーション"""
        state = make_state(agent_pos=(10, 3))
        reachable = get_reachable_floors(state)
        # CUTTING_BOARD(12,2) の隣接床 (11,2) は右ゾーン内
        assert is_station_reachable(state, (12, 2), reachable)

    def test_unreachable_station(self):
        """到達不能ゾーンのステーション"""
        state = make_state(agent_pos=(10, 3))
        reachable = get_reachable_floors(state)
        # CUTTING_BOARD(0,1) の隣接床 (1,1) は左ゾーン内
        assert not is_station_reachable(state, (0, 1), reachable)


# ========================================
# has_adjacent_floor
# ========================================

class TestHasAdjacentFloor:
    def test_wall_with_floor(self):
        """壁タイルの隣に床がある"""
        state = make_state()
        # (6,1) = WALL, 隣接: (5,1)=FLOOR, (7,1)=FLOOR
        assert has_adjacent_floor(state, 6, 1)

    def test_corner_wall(self):
        """角の壁タイル (0,0) は床が隣接しない"""
        state = make_state()
        assert not has_adjacent_floor(state, 0, 0)


# ========================================
# is_adjacent
# ========================================

class TestIsAdjacent:
    def test_adjacent(self):
        assert is_adjacent(1, 1, 1, 2)
        assert is_adjacent(1, 1, 2, 1)

    def test_not_adjacent(self):
        assert not is_adjacent(1, 1, 3, 1)
        assert not is_adjacent(1, 1, 2, 2)
        assert not is_adjacent(1, 1, 1, 1)
