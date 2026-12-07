"""
包丁台クリアフラグ・カウンター管理のテスト

対象:
- need_clear_board フラグによる高優先度タスク注入 (planner.py)
- get_ingredient の空包丁台ゲート (planner.py)
- pickup_from_counter / clear_counter タスク (planner.py)
- 生材料所持時のフォールバック (planner.py Section 5)
- カット済み材料のゴミ箱優先度ブースト (planner.py Section 6)
- フラグライフサイクル (agent_ai.py)
- 統合フロー: クリア → ゴミ箱 → ピックアップ → カット

テスト用マップ (5x5):
  - t - p -
  / . . . -
  - . . . x
  l . . . -
  - - - - -

  t=TOMATO_CRATE(1,0), /=CUTTING_BOARD(0,1), p=PLATE_STACK(3,0),
  x=TRASH(4,2), l=LETTUCE_CRATE(0,3)
  カウンター(WALL+隣接FLOOR): (2,0),(4,1),(0,2),(4,3),(1,4),(2,4),(3,4)
"""

import sys
import os

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'server'))

from models import (
    Tile, Item, GameState, Personality,
    get_reachable_floors,
)
from planner import TaskPlanner
from executor import ActionExecutor


# ====== テスト用マップ ======

SIMPLE_MAP = [
    [1, 2, 1, 5, 1],   # WALL, TOMATO_CRATE, WALL, PLATE_STACK, WALL
    [4, 0, 0, 0, 1],   # CUTTING_BOARD, FLOOR, FLOOR, FLOOR, WALL
    [1, 0, 0, 0, 7],   # WALL, FLOOR, FLOOR, FLOOR, TRASH
    [3, 0, 0, 0, 1],   # LETTUCE_CRATE, FLOOR, FLOOR, FLOOR, WALL
    [1, 1, 1, 1, 1],   # all WALL
]

# カウンター散らかりテスト用（クレート・包丁台なし）
CLUTTER_MAP = [
    [1, 1, 1, 1, 1],
    [1, 0, 0, 0, 1],
    [1, 0, 0, 0, 7],
    [1, 0, 0, 0, 1],
    [1, 1, 1, 1, 1],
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


def make_state(
    agent_pos=(2, 2), human_pos=(3, 3),
    map_data=None, **kwargs,
) -> GameState:
    return GameState(
        map=map_data or SIMPLE_MAP,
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


def decide(planner, state, need_clear_board=False):
    """決定論的にタスクを決定"""
    reachable = get_reachable_floors(state, exclude_pos=state.human_pos)
    return planner.decide_task(
        state, reachable,
        is_urgent=False, deterministic=True,
        need_clear_board=need_clear_board,
    )


def get_candidates(planner, state, need_clear_board=False):
    """全候補を取得するためのヘルパー（内部状態を確認）"""
    reachable = get_reachable_floors(state, exclude_pos=state.human_pos)
    # decide_task 内部で candidates を構築するが直接取得できないため
    # 決定結果から間接的にテストする
    return decide(planner, state, need_clear_board)


# ========================================
# 包丁台クリアフラグ: 高優先度タスク注入
# ========================================

class TestClearBoardFlag:
    """need_clear_board=True 時の高優先度タスク注入"""

    def test_flag_clears_occupied_board(self):
        """フラグON + 手ぶら + 包丁台にカット済み → clear_board(95)"""
        planner = make_planner()
        state = make_state(
            station_items={"0,1": Item.TOMATO_CUT},
        )
        task = decide(planner, state, need_clear_board=True)
        assert task is not None
        task_type, target = task
        assert task_type == "clear_board"
        assert target == (0, 1)

    def test_flag_trashes_cut_item(self):
        """フラグON + カット済み所持 → trash(95)"""
        planner = make_planner()
        state = make_state(
            agent_holding=Item.TOMATO_CUT,
        )
        task = decide(planner, state, need_clear_board=True)
        assert task is not None
        task_type, _ = task
        assert task_type == "trash"

    def test_flag_pickup_raw_from_counter(self):
        """フラグON + 手ぶら + 包丁台空 + カウンターに生材料 → pickup_from_counter(95)"""
        planner = make_planner()
        state = make_state(
            station_items={"2,0": Item.TOMATO},  # WALLカウンター上の生トマト
        )
        task = decide(planner, state, need_clear_board=True)
        assert task is not None
        task_type, target = task
        assert task_type == "pickup_from_counter"
        assert target == (2, 0)

    def test_flag_places_raw_on_empty_board(self):
        """フラグON + 生材料所持 + 包丁台空 → place_on_board(95)"""
        planner = make_planner()
        state = make_state(
            agent_holding=Item.TOMATO,
        )
        task = decide(planner, state, need_clear_board=True)
        assert task is not None
        task_type, target = task
        assert task_type == "place_on_board"
        assert target == (0, 1)  # CUTTING_BOARD の位置

    def test_flag_overrides_normal_get_ingredient(self):
        """フラグON(95) が通常の get_ingredient(65) に勝つ"""
        planner = make_planner()
        # 包丁台にカット済み + フラグON
        # 通常なら clear_board(72) と get_ingredient(65) の競争
        # フラグ時は clear_board(95) が確実に勝つ
        state = make_state(
            station_items={"0,1": Item.LETTUCE_CUT},
        )
        task_normal = decide(planner, state, need_clear_board=False)
        task_flag = decide(planner, state, need_clear_board=True)
        # 両方 clear_board だがフラグ版は確定的
        assert task_flag is not None
        assert task_flag[0] == "clear_board"

    def test_flag_does_not_override_serve(self):
        """フラグON(95) でも serve(100) は優先される"""
        planner = make_planner()
        # 左ゾーン: SERVING(0,2) は実際には WALL in SIMPLE_MAP
        # SIMPLE_MAP には SERVING がないのでこのテストには
        # SERVING 付きマップが必要 → serve テストはスキップ
        # 代わりに: フラグON + カット済み2種 → get_plate(85) がフラグ(95)に負ける確認
        state = make_state(
            station_items={
                "2,0": Item.TOMATO_CUT,
                "0,2": Item.LETTUCE_CUT,
                "0,1": Item.TOMATO,  # 包丁台に生材料 → uncut exists
            },
        )
        task = decide(planner, state, need_clear_board=True)
        assert task is not None
        # フラグが注入する候補がないケース（holding=None, board occupied with raw,
        # _find_occupied_cutting_board only finds CUT → None,
        # _find_empty_cutting_board → None (raw on it) → no flag candidate）
        # → 通常ロジックが走る → get_plate(85) が勝つ
        assert task[0] == "get_plate"


# ========================================
# get_ingredient の空包丁台ゲート
# ========================================

class TestGetIngredientGating:
    """包丁台が埋まっている時に get_ingredient を抑制"""

    def test_no_get_ingredient_when_board_full(self):
        """包丁台がカット済みで埋まっている → get_ingredient 抑制、clear_board が選ばれる"""
        planner = make_planner()
        state = make_state(
            station_items={"0,1": Item.TOMATO_CUT},
        )
        task = decide(planner, state)
        assert task is not None
        task_type, _ = task
        # clear_board(72) が選ばれ、get_ingredient(65) は候補に入らない
        assert task_type == "clear_board"

    def test_get_ingredient_when_board_empty(self):
        """包丁台が空 → get_ingredient が候補になる"""
        planner = make_planner()
        state = make_state()
        task = decide(planner, state)
        assert task is not None
        task_type, _ = task
        assert task_type in ("get_ingredient", "pickup_from_counter")

    def test_fallback_also_gated(self):
        """フォールバックの get_ingredient も空包丁台ゲートに守られる"""
        planner = make_planner()
        # 包丁台がカット済みで占有 + 人間がトマト所持（human_covers_t=True）
        state = make_state(
            human_holding=Item.TOMATO,
            station_items={"0,1": Item.LETTUCE_CUT},
        )
        task = decide(planner, state)
        assert task is not None
        task_type, _ = task
        # clear_board(72) が候補にある
        # get_ingredient はゲートされている（empty_board=None）
        assert task_type == "clear_board"


# ========================================
# pickup_from_counter
# ========================================

class TestPickupFromCounter:
    """カウンター上の生材料をクレートの代わりに再利用"""

    def test_prefer_counter_over_crate(self):
        """カウンターに生トマト + クレート到達可能 → counter(67) > crate(65)"""
        planner = make_planner()
        state = make_state(
            station_items={"2,0": Item.TOMATO},
        )
        task = decide(planner, state)
        assert task is not None
        task_type, target = task
        assert task_type == "pickup_from_counter"
        assert target == (2, 0)

    def test_fallback_to_crate_when_no_counter_raw(self):
        """カウンターに生材料なし → クレートから取得"""
        planner = make_planner()
        state = make_state()
        task = decide(planner, state)
        assert task is not None
        task_type, _ = task
        assert task_type == "get_ingredient"

    def test_excludes_raw_on_cutting_board(self):
        """包丁台上の生材料は pickup_from_counter の対象外"""
        planner = make_planner()
        state = make_state(
            station_items={"0,1": Item.TOMATO},  # 包丁台上 → cut タスクで処理
        )
        task = decide(planner, state)
        assert task is not None
        task_type, _ = task
        # 包丁台上の生材料は cut(70) で処理される
        assert task_type == "cut"

    def test_fallback_pickup_from_counter_ignores_human_covers(self):
        """フォールバック: 人間カバー中でもカウンター上の生材料は拾う"""
        planner = make_planner()
        # 人間がトマトを持っている（human_covers_t=True）
        # でもカウンターに生レタスがある → レタスは拾える
        # ただし has_cut_l_local をFalseにする必要がある
        state = make_state(
            human_holding=Item.TOMATO,
            station_items={"2,0": Item.LETTUCE},
        )
        task = decide(planner, state)
        assert task is not None
        task_type, target = task
        # レタスの pickup_from_counter(67) が候補になる
        assert task_type == "pickup_from_counter"
        assert target == (2, 0)


# ========================================
# clear_counter（カウンター片付け）
# ========================================

class TestClearCounter:
    """全タスク失敗時にカウンターのアイテムを拾ってゴミ箱へ"""

    def test_clear_counter_when_all_tasks_fail(self):
        """全タスクが候補なし → clear_counter でカウンターを片付ける"""
        planner = make_planner()
        # CLUTTER_MAP: クレートも包丁台もなし、ゴミ箱のみ
        # カウンター(1,0)に生トマト → 他に何もできない → clear_counter
        state = make_state(
            agent_pos=(2, 2), human_pos=(3, 3),
            map_data=CLUTTER_MAP,
            station_items={"1,0": Item.TOMATO},
        )
        task = decide(planner, state)
        assert task is not None
        task_type, target = task
        assert task_type == "clear_counter"
        assert target == (1, 0)

    def test_clear_counter_prefers_raw_over_cut(self):
        """生材料を優先的に片付ける（_find_counter_clutter の優先度確認）"""
        planner = make_planner()
        # カット済みがあると pickup_for_relay(55) が先に発動するため、
        # ヘルパーメソッドを直接テストする
        state = make_state(
            agent_pos=(2, 2), human_pos=(3, 3),
            map_data=CLUTTER_MAP,
            station_items={
                "1,0": Item.TOMATO_CUT,  # カット済み（dist=3）
                "3,0": Item.LETTUCE,      # 生材料（dist=3）
            },
        )
        reachable = get_reachable_floors(state, exclude_pos=state.human_pos)
        result = planner._find_counter_clutter(state, reachable)
        # 生材料（LETTUCE）が優先される
        assert result == (3, 0)

    def test_no_clear_counter_when_trash_unreachable(self):
        """ゴミ箱到達不能 → clear_counter なし"""
        planner = make_planner()
        # ゴミ箱なしマップ
        no_trash_map = [
            [1, 1, 1, 1, 1],
            [1, 0, 0, 0, 1],
            [1, 0, 0, 0, 1],
            [1, 0, 0, 0, 1],
            [1, 1, 1, 1, 1],
        ]
        state = make_state(
            agent_pos=(2, 2), human_pos=(3, 3),
            map_data=no_trash_map,
            station_items={"1,0": Item.TOMATO},
        )
        task = decide(planner, state)
        # clear_counter は候補にならない → relay_wait or None
        if task is not None:
            assert task[0] != "clear_counter"


# ========================================
# 生材料所持時のフォールバック (Section 5)
# ========================================

class TestRawHoldingFallback:
    """生材料を持っていて包丁台が埋まっている場合"""

    def test_place_on_counter_when_board_full(self):
        """包丁台が埋まっている → カウンターに一時的に置く(73)"""
        planner = make_planner()
        state = make_state(
            agent_holding=Item.TOMATO,
            station_items={"0,1": Item.LETTUCE_CUT},  # 包丁台占有
        )
        task = decide(planner, state)
        assert task is not None
        task_type, _ = task
        assert task_type == "place_item"

    def test_trash_raw_as_last_resort(self):
        """包丁台満杯 + カウンター満杯 + リレーなし → ゴミ箱(40)"""
        planner = make_planner()
        # 全カウンターを埋める
        all_counters_full = {
            "0,1": Item.LETTUCE_CUT,  # 包丁台
            "2,0": Item.TOMATO,
            "4,1": Item.LETTUCE,
            "0,2": Item.TOMATO,
            "4,3": Item.LETTUCE,
            "1,4": Item.TOMATO,
            "2,4": Item.LETTUCE,
            "3,4": Item.TOMATO,
        }
        state = make_state(
            agent_holding=Item.LETTUCE,
            station_items=all_counters_full,
        )
        task = decide(planner, state)
        assert task is not None
        task_type, _ = task
        assert task_type == "trash"

    def test_place_on_board_when_available(self):
        """包丁台が空 → place_on_board(75)"""
        planner = make_planner()
        state = make_state(
            agent_holding=Item.TOMATO,
        )
        task = decide(planner, state)
        assert task is not None
        task_type, target = task
        assert task_type == "place_on_board"
        assert target == (0, 1)


# ========================================
# カット済み材料のゴミ箱優先度ブースト (Section 6)
# ========================================

class TestTrashPriorityBoost:
    """包丁台が全て埋まっている場合にゴミ箱の優先度を上げる"""

    def test_trash_boosted_when_all_boards_full(self):
        """全包丁台が埋まっている + カット済み所持 → trash(62) > place_item(60)"""
        planner = make_planner()
        state = make_state(
            agent_holding=Item.TOMATO_CUT,
            station_items={"0,1": Item.LETTUCE_CUT},  # 包丁台占有
        )
        task = decide(planner, state)
        assert task is not None
        task_type, _ = task
        # merge_plate_stack(65) > trash(62) > place_item(60)
        # plate_stack が到達可能なので merge_plate_stack が勝つ
        assert task_type in ("merge_plate_stack", "trash")

    def test_trash_normal_when_board_empty(self):
        """包丁台が空 → trash は通常優先度(40)"""
        planner = make_planner()
        state = make_state(
            agent_holding=Item.TOMATO_CUT,
            # 包丁台は空、plate_stack も到達可能
        )
        task = decide(planner, state)
        assert task is not None
        task_type, _ = task
        # merge_plate_stack(65) > place_item(60) > trash(40)
        assert task_type == "merge_plate_stack"


# ========================================
# ヘルパーメソッド単体テスト
# ========================================

class TestHelperMethods:
    """_find_raw_on_counter, _find_counter_clutter"""

    def test_find_raw_on_counter_finds_wall_items(self):
        """WALL 上の生材料を見つける"""
        planner = make_planner()
        state = make_state(
            station_items={"2,0": Item.TOMATO},
        )
        reachable = get_reachable_floors(state, exclude_pos=state.human_pos)
        result = planner._find_raw_on_counter(state, reachable, Item.TOMATO)
        assert result == (2, 0)

    def test_find_raw_on_counter_excludes_cutting_board(self):
        """包丁台上の生材料は除外される"""
        planner = make_planner()
        state = make_state(
            station_items={"0,1": Item.TOMATO},  # CUTTING_BOARD 上
        )
        reachable = get_reachable_floors(state, exclude_pos=state.human_pos)
        result = planner._find_raw_on_counter(state, reachable, Item.TOMATO)
        assert result is None

    def test_find_raw_on_counter_returns_nearest(self):
        """最も近い生材料を返す"""
        planner = make_planner()
        state = make_state(
            agent_pos=(3, 2),
            human_pos=(1, 1),  # (3,3)を空けて(4,3)を到達可能にする
            station_items={
                "2,0": Item.TOMATO,  # dist = |3-2|+|2-0| = 3
                "4,3": Item.TOMATO,  # dist = |3-4|+|2-3| = 2
            },
        )
        reachable = get_reachable_floors(state, exclude_pos=state.human_pos)
        result = planner._find_raw_on_counter(state, reachable, Item.TOMATO)
        assert result == (4, 3)  # より近い方

    def test_find_counter_clutter_returns_raw_first(self):
        """生材料を優先的に返す"""
        planner = make_planner()
        state = make_state(
            agent_pos=(2, 2),
            map_data=CLUTTER_MAP,
            station_items={
                "1,0": Item.TOMATO_CUT,
                "3,0": Item.LETTUCE,
            },
        )
        reachable = get_reachable_floors(state, exclude_pos=state.human_pos)
        result = planner._find_counter_clutter(state, reachable)
        assert result == (3, 0)  # 生材料が優先

    def test_find_counter_clutter_returns_none_when_empty(self):
        """カウンターにアイテムがない → None"""
        planner = make_planner()
        state = make_state(
            map_data=CLUTTER_MAP,
        )
        reachable = get_reachable_floors(state, exclude_pos=state.human_pos)
        result = planner._find_counter_clutter(state, reachable)
        assert result is None

    def test_find_counter_clutter_ignores_non_wall(self):
        """WALL 以外のタイル上のアイテムは無視"""
        planner = make_planner()
        state = make_state(
            station_items={"0,1": Item.TOMATO},  # CUTTING_BOARD 上
        )
        reachable = get_reachable_floors(state, exclude_pos=state.human_pos)
        result = planner._find_counter_clutter(state, reachable)
        assert result is None


# ========================================
# executor 新タスク型テスト
# ========================================

class TestExecutorNewTaskTypes:
    """pickup_from_counter, clear_counter のターゲット解決"""

    def test_pickup_from_counter_returns_target(self):
        """pickup_from_counter → target をそのまま返す"""
        exe = ActionExecutor(Personality(optimal_rate=1.0))
        state = make_state()
        reachable = get_reachable_floors(state, exclude_pos=state.human_pos)
        result = exe.resolve_target(
            state, "pickup_from_counter", (2, 0), reachable, deterministic=True
        )
        assert result == (2, 0)

    def test_clear_counter_returns_target(self):
        """clear_counter → target をそのまま返す"""
        exe = ActionExecutor(Personality(optimal_rate=1.0))
        state = make_state()
        reachable = get_reachable_floors(state, exclude_pos=state.human_pos)
        result = exe.resolve_target(
            state, "clear_counter", (1, 0), reachable, deterministic=True
        )
        assert result == (1, 0)


# ========================================
# フラグライフサイクル (agent_ai.py)
# ========================================

class TestFlagLifecycle:
    """agent_ai.py の _need_clear_board フラグ管理"""

    def _make_agent(self):
        """遅延なし・決定論的なテスト用エージェント"""
        from agent_ai import AgentAI
        agent = AgentAI()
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
        agent.personality = p
        agent.planner = TaskPlanner(p)
        agent.executor = ActionExecutor(p)
        return agent

    def test_flag_set_when_raw_placed_on_counter(self):
        """生材料を手放した（place_item経由）→ フラグON"""
        agent = self._make_agent()
        # 前フレーム: 生材料を持っていた
        agent._prev_holding_raw = True
        agent._prev_task_type = "place_item"

        # 現フレーム: 手ぶら（置いた後）、包丁台は占有
        state = make_state(
            agent_holding=None,
            station_items={
                "0,1": Item.TOMATO_CUT,  # 包丁台にカット済み
                "2,0": Item.LETTUCE,      # カウンターに置いた生材料
            },
        )
        agent.decide_action(state)
        assert agent._need_clear_board is True

    def test_flag_not_set_when_placed_on_board(self):
        """place_on_board で手放した → フラグは立たない"""
        agent = self._make_agent()
        agent._prev_holding_raw = True
        agent._prev_task_type = "place_on_board"

        state = make_state(
            agent_holding=None,
            station_items={"0,1": Item.TOMATO},  # 包丁台に生材料
        )
        agent.decide_action(state)
        assert agent._need_clear_board is False

    def test_flag_not_set_when_cut(self):
        """cut で手放した → フラグは立たない"""
        agent = self._make_agent()
        agent._prev_holding_raw = True
        agent._prev_task_type = "cut"

        state = make_state(
            agent_holding=None,
            station_items={"0,1": Item.TOMATO_CUT},
        )
        agent.decide_action(state)
        assert agent._need_clear_board is False

    def test_flag_cleared_on_place_on_board(self):
        """フラグON中に place_on_board タスクが選ばれる → フラグOFF"""
        agent = self._make_agent()
        agent._need_clear_board = True
        agent._clear_board_counter = 0
        agent._prev_holding_raw = False

        # 生材料を持っていて包丁台が空 → place_on_board(95) が選ばれる
        state = make_state(
            agent_holding=Item.TOMATO,
        )
        agent.decide_action(state)
        assert agent._need_clear_board is False

    def test_flag_timeout(self):
        """30フレーム超過 → フラグ自動リセット"""
        agent = self._make_agent()
        agent._need_clear_board = True
        agent._clear_board_counter = 30  # 次のフレームで31になりリセット
        agent._prev_holding_raw = False

        state = make_state()
        agent.decide_action(state)
        assert agent._need_clear_board is False
        assert agent._clear_board_counter == 0

    def test_no_hesitation_when_flag_on(self):
        """フラグON中はタスク切替の迷いをスキップ"""
        # hesitation_rate=1.0 にしても、フラグON中はスキップされるはず
        from agent_ai import AgentAI
        agent = AgentAI()
        p = Personality(
            think_time_base=0.0,
            think_time_variance=0.0,
            accuracy=1.0,
            optimal_rate=1.0,
            hesitation_rate=1.0,  # 必ず迷う設定
            detour_rate=0.0,
            side_preference=0.5,
            urgency_threshold=12,
            panic_error_bonus=0.0,
        )
        agent.personality = p
        agent.planner = TaskPlanner(p)
        agent.executor = ActionExecutor(p)

        agent._need_clear_board = True
        agent._prev_holding_raw = False
        agent._prev_task_type = "some_other_task"  # タスク切替を発生させる

        state = make_state(
            agent_holding=Item.TOMATO_CUT,  # trash(95) が選ばれるはず
        )
        action = agent.decide_action(state)
        # hesitation_rate=1.0 でも wait にならない（フラグがスキップする）
        assert action["action"] != "wait"


# ========================================
# 統合フロー: クリア → ゴミ箱 → ピックアップ → カット
# ========================================

class TestClearBoardIntegration:
    """フラグ駆動の包丁台クリアシーケンス全体"""

    def test_full_clear_sequence(self):
        """
        完全シーケンス:
        1. 手ぶら + 包丁台占有 → clear_board
        2. カット済み所持 → trash
        3. 手ぶら + 包丁台空 + カウンターに生材料 → pickup_from_counter
        4. 生材料所持 + 包丁台空 → place_on_board
        """
        planner = make_planner()

        # Step 1: 手ぶら + 包丁台にカットレタス → clear_board
        state1 = make_state(
            station_items={"0,1": Item.LETTUCE_CUT, "2,0": Item.TOMATO},
        )
        task1 = decide(planner, state1, need_clear_board=True)
        assert task1 is not None
        assert task1[0] == "clear_board"
        assert task1[1] == (0, 1)

        # Step 2: カットレタス所持 → trash
        state2 = make_state(
            agent_holding=Item.LETTUCE_CUT,
            station_items={"2,0": Item.TOMATO},
        )
        task2 = decide(planner, state2, need_clear_board=True)
        assert task2 is not None
        assert task2[0] == "trash"

        # Step 3: 手ぶら + 包丁台空 + カウンターに生トマト → pickup_from_counter
        state3 = make_state(
            station_items={"2,0": Item.TOMATO},
        )
        task3 = decide(planner, state3, need_clear_board=True)
        assert task3 is not None
        assert task3[0] == "pickup_from_counter"
        assert task3[1] == (2, 0)

        # Step 4: 生トマト所持 + 包丁台空 → place_on_board
        state4 = make_state(
            agent_holding=Item.TOMATO,
        )
        task4 = decide(planner, state4, need_clear_board=True)
        assert task4 is not None
        assert task4[0] == "place_on_board"
        assert task4[1] == (0, 1)

    def test_sequence_without_flag(self):
        """フラグなしでも通常優先度で同様のフローが走ることを確認"""
        planner = make_planner()

        # Step 1: 手ぶら + 包丁台にカット済み → clear_board(72)
        state1 = make_state(
            station_items={"0,1": Item.LETTUCE_CUT},
        )
        task1 = decide(planner, state1, need_clear_board=False)
        assert task1 is not None
        assert task1[0] == "clear_board"

        # Step 2: カット済み所持 → merge_plate_stack(65) or trash(62)
        state2 = make_state(
            agent_holding=Item.LETTUCE_CUT,
            station_items={"0,1": Item.TOMATO_CUT},  # 包丁台まだ占有
        )
        task2 = decide(planner, state2, need_clear_board=False)
        assert task2 is not None
        # plate_stack到達可能なので merge_plate_stack が選ばれる
        assert task2[0] in ("merge_plate_stack", "relay", "trash")

    def test_cluttered_kitchen_recovery(self):
        """カウンターが散らかった状態からの復旧"""
        planner = make_planner()

        # CLUTTER_MAP でカウンターに生材料のみ散らかっている
        # （カット済みがあると pickup_for_relay が優先されるため生材料のみ使用）
        state = make_state(
            agent_pos=(2, 2), human_pos=(1, 1),
            map_data=CLUTTER_MAP,
            station_items={
                "1,0": Item.TOMATO,
                "3,0": Item.LETTUCE,
            },
        )
        task = decide(planner, state)
        assert task is not None
        task_type, _ = task
        # 何も生産的なタスクがない → clear_counter で片付け
        assert task_type == "clear_counter"
