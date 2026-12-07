"""
planner.py (TaskPlanner) のテスト

test1マップ (非対称分断キッチン):
  -t--lt--ppp--
  / -t  -     -    (/ = CUTTING_BOARD)
  * -p  -     /    (* = SERVING, / = CUTTING_BOARD)
  t     -     -
  -llx---lpx---    (x = TRASH)

左ゾーン: SERVING(0,2), TOMATO_CRATE, LETTUCE_CRATE, CUTTING_BOARD(0,1), PLATE_STACK(3,2)
右ゾーン: PLATE_STACK(8,0)(9,0)(10,0)(8,4), LETTUCE_CRATE(7,4),
          CUTTING_BOARD(12,2), TRASH(9,4)
          ※ SERVING・TOMATO_CRATE なし
リレーカウンター: (6,1)(6,2)(6,3)
"""

import sys
import os

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'server'))

from models import (
    Tile, Item, GameState, Personality,
    get_reachable_floors,
)
from planner import TaskPlanner

# ====== test1マップ定義 ======

TEST1_MAP = [
    [1, 2, 1, 1, 3, 2, 1, 1, 5, 5, 5, 1, 1],
    [4, 0, 1, 2, 0, 0, 1, 0, 0, 0, 0, 0, 1],
    [6, 0, 1, 5, 0, 0, 1, 0, 0, 0, 0, 0, 4],
    [2, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1],
    [1, 3, 3, 7, 1, 1, 1, 3, 5, 7, 1, 1, 1],
]

DEFAULT_ORDERS = [
    {"id": 1, "type": "salad", "timeLeft": 60,
     "ingredients": [Item.TOMATO_CUT, Item.LETTUCE_CUT]}
]


def make_planner() -> TaskPlanner:
    """ランダム要素を排除したテスト用プランナー"""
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
    return TaskPlanner(p)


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
        orders=kwargs.get('orders', DEFAULT_ORDERS),
    )


def decide(planner, state):
    """決定論的にタスクを決定"""
    reachable = get_reachable_floors(state, exclude_pos=state.human_pos)
    return planner.decide_task(state, reachable, is_urgent=False, deterministic=True)


# ========================================
# リレーカウンター検出
# ========================================

class TestRelayDetection:
    def test_relay_positions(self):
        """リレーカウンター(6,1)(6,2)(6,3)が正しく検出される"""
        planner = make_planner()
        state = make_state(agent_pos=(10, 3))
        reachable = get_reachable_floors(state, exclude_pos=state.human_pos)
        for pos in [(6, 1), (6, 2), (6, 3)]:
            assert planner._is_relay_position(state, pos, reachable), \
                f"{pos} はリレーカウンターのはず"

    def test_non_relay_wall(self):
        """分断壁でないただの壁はリレーではない"""
        planner = make_planner()
        state = make_state(agent_pos=(10, 3))
        reachable = get_reachable_floors(state, exclude_pos=state.human_pos)
        # (12,1) = WALL, 右側のみに床 → リレーではない
        assert not planner._is_relay_position(state, (12, 1), reachable)


# ========================================
# リレーアイテム受取
# ========================================

class TestRelayPickup:
    def test_pickup_relay_cut_tomato(self):
        """手ぶら + リレーにカットトマト → pickup_relay"""
        planner = make_planner()
        state = make_state(
            agent_pos=(10, 3),
            station_items={"6,2": Item.TOMATO_CUT},
        )
        task = decide(planner, state)
        assert task is not None
        task_type, target = task
        assert task_type == "pickup_relay"
        assert target == (6, 2)

    def test_skip_self_produced_lettuce(self):
        """手ぶら + リレーにカットレタス → 右ゾーンはレタス生産可能なので拾わない"""
        planner = make_planner()
        state = make_state(
            agent_pos=(10, 3),
            station_items={"6,2": Item.LETTUCE_CUT},
        )
        task = decide(planner, state)
        assert task is not None
        task_type, _ = task
        assert task_type != "pickup_relay"

    def test_skip_salad_without_serving(self):
        """手ぶら + リレーに完成サラダ + 提供口なし → 拾わない"""
        planner = make_planner()
        state = make_state(
            agent_pos=(10, 3),
            station_items={"6,2": Item.SALAD},
            station_salad_contents={"6,2": [Item.TOMATO_CUT, Item.LETTUCE_CUT]},
        )
        task = decide(planner, state)
        assert task is not None
        task_type, _ = task
        assert task_type != "pickup_relay", \
            "提供口のないゾーンでは完成サラダを拾うべきでない"

    def test_no_relay_items(self):
        """手ぶら + リレーに何もない → 材料取得 or 待機"""
        planner = make_planner()
        state = make_state(agent_pos=(10, 3))
        task = decide(planner, state)
        assert task is not None
        task_type, _ = task
        assert task_type in ("get_ingredient", "relay_wait")


# ========================================
# カット済み材料所持
# ========================================

class TestCutItemHolding:
    def test_cut_tomato_to_plate_stack(self):
        """カットトマト所持 + 皿置き場到達可能 → merge_plate_stack"""
        planner = make_planner()
        state = make_state(
            agent_pos=(10, 3),
            agent_holding=Item.TOMATO_CUT,
        )
        task = decide(planner, state)
        assert task is not None
        task_type, _ = task
        assert task_type == "merge_plate_stack"

    def test_cut_lettuce_relay_self_produced(self):
        """カットレタス所持(右ゾーン自産) → リレーに送る"""
        planner = make_planner()
        state = make_state(
            agent_pos=(10, 3),
            agent_holding=Item.LETTUCE_CUT,
        )
        task = decide(planner, state)
        assert task is not None
        task_type, _ = task
        assert task_type == "relay"


# ========================================
# 皿所持
# ========================================

class TestPlateHolding:
    def test_plate_assemble_with_cut_on_relay(self):
        """皿所持 + リレーにカットトマト → assemble"""
        planner = make_planner()
        state = make_state(
            agent_pos=(10, 3),
            agent_holding=Item.PLATE,
            station_items={"6,2": Item.TOMATO_CUT},
        )
        task = decide(planner, state)
        assert task is not None
        task_type, target = task
        assert task_type == "assemble"
        assert target == (6, 2)

    def test_plate_no_cut_items_wait(self):
        """皿所持 + カット済みなし → リレー付近で待機"""
        planner = make_planner()
        state = make_state(
            agent_pos=(10, 3),
            agent_holding=Item.PLATE,
        )
        task = decide(planner, state)
        assert task is not None
        task_type, _ = task
        assert task_type == "relay_wait"


# ========================================
# 完成サラダ
# ========================================

class TestCompleteSalad:
    def test_right_zone_relay(self):
        """右ゾーンで完成サラダ → リレーに置く(提供口到達不能)"""
        planner = make_planner()
        state = make_state(
            agent_pos=(10, 3),
            agent_holding=Item.SALAD,
            agent_salad_contents=[Item.TOMATO_CUT, Item.LETTUCE_CUT],
        )
        task = decide(planner, state)
        assert task is not None
        task_type, _ = task
        assert task_type == "relay"

    def test_left_zone_serve(self):
        """左ゾーンで完成サラダ → 提供"""
        planner = make_planner()
        state = make_state(
            agent_pos=(1, 2),
            human_pos=(10, 3),
            agent_holding=Item.SALAD,
            agent_salad_contents=[Item.TOMATO_CUT, Item.LETTUCE_CUT],
        )
        task = decide(planner, state)
        assert task is not None
        task_type, _ = task
        assert task_type == "serve"


# ========================================
# 統合フロー
# ========================================

class TestIntegrationFlow:
    def test_relay_pickup_then_plate_merge(self):
        """リレーのカットトマト受取 → 皿マージ → サラダ作成のフロー"""
        planner = make_planner()

        # Step 1: 手ぶら → リレーのカットトマトを拾う
        state1 = make_state(
            agent_pos=(10, 3),
            station_items={"6,2": Item.TOMATO_CUT},
        )
        task1 = decide(planner, state1)
        assert task1 is not None
        assert task1[0] == "pickup_relay"

        # Step 2: カットトマト所持 → 皿置き場へ
        state2 = make_state(
            agent_pos=(7, 2),
            agent_holding=Item.TOMATO_CUT,
        )
        task2 = decide(planner, state2)
        assert task2 is not None
        assert task2[0] == "merge_plate_stack"

        # Step 3: 未完成サラダ所持(カットレタスなし) → カウンターに置く
        state3 = make_state(
            agent_pos=(8, 1),
            agent_holding=Item.SALAD,
            agent_salad_contents=[Item.TOMATO_CUT],
        )
        task3 = decide(planner, state3)
        assert task3 is not None
        assert task3[0] == "place_item"

    def test_both_cut_items_get_plate(self):
        """リレーに2種のカット済み → 皿を取りに行く"""
        planner = make_planner()
        state = make_state(
            agent_pos=(10, 3),
            station_items={
                "6,1": Item.TOMATO_CUT,
                "6,2": Item.LETTUCE_CUT,
            },
        )
        task = decide(planner, state)
        assert task is not None
        assert task[0] == "get_plate"

    def test_no_orders_returns_none(self):
        """注文なし → タスクなし"""
        planner = make_planner()
        state = make_state(agent_pos=(10, 3), orders=[])
        task = decide(planner, state)
        assert task is None


# ========================================
# 協調ロジック
# ========================================

class TestHumanCooperation:
    def test_human_holding_tomato_agent_gets_lettuce(self):
        """人間がトマト所持 → エージェントはレタスを取る"""
        planner = make_planner()
        state = make_state(
            agent_pos=(1, 2),
            human_pos=(10, 3),
            human_holding=Item.TOMATO,
        )
        task = decide(planner, state)
        assert task is not None
        task_type, target = task
        if task_type == "get_ingredient":
            assert target == Tile.LETTUCE_CRATE
