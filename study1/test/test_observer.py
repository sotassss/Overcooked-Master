"""
observer_ai.py (ObserverAI) のテスト

test1マップ (非対称分断キッチン):
  -t--lt--ppp--
  / -t  -     -    (/ = CUTTING_BOARD)
  * -p  -     /    (* = SERVING, / = CUTTING_BOARD)
  t     -     -
  -llx---lpx---    (x = TRASH)

左ゾーン: SERVING(0,2), TOMATO_CRATE, LETTUCE_CRATE, CUTTING_BOARD(0,1)
右ゾーン: PLATE_STACK, LETTUCE_CRATE, CUTTING_BOARD(12,2), TRASH(9,4)
リレーカウンター: (6,1)(6,2)(6,3)
"""

import sys
import os

sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'server'))

from models import Tile, Item, GameState
from observer_ai import ObserverAI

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


class MockPersonality:
    """テスト用の Personality モック"""
    def __init__(self, accuracy=0.92):
        self.accuracy = accuracy


class MockAgentAI:
    """テスト用の AgentAI モック"""

    def __init__(self, committed_task=None, accuracy=0.92):
        self._committed_task = committed_task
        self.personality = MockPersonality(accuracy)


def make_observer(committed_task=None, accuracy=0.92) -> ObserverAI:
    mock = MockAgentAI(committed_task, accuracy)
    return ObserverAI(mock)


def make_state(human_pos=(1, 3), agent_pos=(10, 3), **kwargs) -> GameState:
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


# ========================================
# 完成サラダ所持
# ========================================

class TestCompleteSalad:
    def test_serve_when_serving_reachable(self):
        """左ゾーンで完成サラダ所持 → 提供口へ"""
        obs = make_observer()
        state = make_state(
            human_pos=(1, 2),
            agent_pos=(10, 3),
            human_holding=Item.SALAD,
            human_salad_contents=[Item.TOMATO_CUT, Item.LETTUCE_CUT],
        )
        advice = obs.generate_advice(state)
        assert advice["type"] == "urgent"
        assert "提供口" in advice["advice"]

    def test_relay_when_serving_unreachable(self):
        """右ゾーンで完成サラダ所持 → リレーカウンターに置く"""
        obs = make_observer()
        state = make_state(
            human_pos=(10, 3),
            agent_pos=(1, 3),
            human_holding=Item.SALAD,
            human_salad_contents=[Item.TOMATO_CUT, Item.LETTUCE_CUT],
        )
        advice = obs.generate_advice(state)
        assert advice["type"] == "action"
        assert "リレー" in advice["advice"]
        assert "AI" in advice["advice"]


# ========================================
# 不完全サラダ所持
# ========================================

class TestIncompleteSalad:
    def test_add_cut_tomato(self):
        """不完全サラダ(レタスのみ) + カットトマトあり → 追加"""
        obs = make_observer()
        state = make_state(
            human_pos=(1, 2),
            agent_pos=(10, 3),
            human_holding=Item.SALAD,
            human_salad_contents=[Item.LETTUCE_CUT],
            station_items={"3,2": Item.TOMATO_CUT},
        )
        advice = obs.generate_advice(state)
        assert advice["type"] == "action"
        assert "カットトマト" in advice["advice"]

    # test_ai_preparing_missing_ingredient: 同じ島のため除外


# ========================================
# 皿所持
# ========================================

class TestPlateHolding:
    def test_assemble_with_cut_items(self):
        """皿所持 + カット済み材料あり → 盛り付け"""
        obs = make_observer()
        state = make_state(
            human_pos=(1, 2),
            agent_pos=(10, 3),
            human_holding=Item.PLATE,
            station_items={"3,2": Item.TOMATO_CUT},
        )
        advice = obs.generate_advice(state)
        assert advice["type"] == "action"
        assert "盛り付け" in advice["advice"]

    # test_ai_cutting_wait: 同じ島のため除外


# ========================================
# 生材料所持
# ========================================

class TestRawIngredientHolding:
    def test_cut_on_empty_board(self):
        """トマト所持 + 空き包丁台あり → 切る"""
        obs = make_observer()
        state = make_state(
            human_pos=(1, 2),
            agent_pos=(10, 3),
            human_holding=Item.TOMATO,
        )
        advice = obs.generate_advice(state)
        assert advice["type"] == "action"
        assert "切" in advice["advice"]

    # test_ai_cutting_same_ingredient: 同じ島のため除外

    def test_ai_cutting_different_shows_coordination(self):
        """トマト所持 + AI がレタスをカット中 → 分担メッセージ"""
        obs = make_observer(committed_task=("cut", (12, 2)))
        state = make_state(
            human_pos=(1, 2),
            agent_pos=(11, 2),
            human_holding=Item.TOMATO,
            station_items={"12,2": Item.LETTUCE},
        )
        advice = obs.generate_advice(state)
        assert advice["type"] == "action"
        assert "分担" in advice["advice"]


# ========================================
# カット済み材料所持
# ========================================

class TestCutItemHolding:
    def test_assemble_with_plate(self):
        """カットトマト所持 + 近くに皿あり → 盛り付け"""
        obs = make_observer()
        state = make_state(
            human_pos=(4, 1),
            agent_pos=(10, 3),
            human_holding=Item.TOMATO_CUT,
            station_items={"3,2": Item.PLATE},
        )
        advice = obs.generate_advice(state)
        assert advice["type"] == "action"
        assert "盛り付け" in advice["advice"]

    def test_ai_getting_plate(self):
        """カットトマト所持 + 皿なし + AI が皿取得中 → AI連携"""
        obs = make_observer(committed_task=("get_plate", None))
        state = make_state(
            human_pos=(1, 2),
            agent_pos=(10, 3),
            human_holding=Item.TOMATO_CUT,
        )
        advice = obs.generate_advice(state)
        assert "AI" in advice["advice"]
        assert "皿" in advice["advice"]


# ========================================
# カウンター上の完成サラダ（手ぶら時の最優先）
# ========================================

class TestCompletedSaladOnStation:
    def test_completed_salad_urgent(self):
        """カウンター上の完成サラダ → urgent で配達指示"""
        obs = make_observer()
        state = make_state(
            human_pos=(1, 2),
            agent_pos=(10, 3),
            station_items={"3,2": Item.SALAD},
            station_salad_contents={
                "3,2": [Item.TOMATO_CUT, Item.LETTUCE_CUT],
            },
        )
        advice = obs.generate_advice(state)
        assert advice["type"] == "urgent"
        assert "完成サラダ" in advice["advice"]
        assert "提供口" in advice["advice"]

    def test_priority_over_relay_item(self):
        """完成サラダ on ステーション > リレーカウンターの別アイテム"""
        obs = make_observer()
        state = make_state(
            human_pos=(1, 2),
            agent_pos=(10, 3),
            station_items={
                "3,2": Item.SALAD,
                "6,2": Item.TOMATO_CUT,
            },
            station_salad_contents={
                "3,2": [Item.TOMATO_CUT, Item.LETTUCE_CUT],
            },
        )
        advice = obs.generate_advice(state)
        assert advice["type"] == "urgent"
        assert "完成サラダ" in advice["advice"]
        assert "リレー" not in advice["advice"]

    def test_incomplete_salad_not_triggered(self):
        """不完全サラダ(片方のみ) → 完成サラダアドバイスは発火せず、不足材料を提案"""
        obs = make_observer()
        state = make_state(
            human_pos=(1, 2),
            agent_pos=(10, 3),
            station_items={"3,2": Item.SALAD},
            station_salad_contents={
                "3,2": [Item.TOMATO_CUT],
            },
        )
        advice = obs.generate_advice(state)
        assert "完成サラダ" not in advice["advice"]
        assert "レタス" in advice["advice"]

    def test_empty_contents_not_triggered(self):
        """中身なしのサラダ皿 → 完成サラダアドバイスは発火しない"""
        obs = make_observer()
        state = make_state(
            human_pos=(1, 2),
            agent_pos=(10, 3),
            station_items={"3,2": Item.SALAD},
            station_salad_contents={"3,2": []},
        )
        advice = obs.generate_advice(state)
        assert "完成サラダ" not in advice["advice"]

    def test_unreachable_salad_ignored(self):
        """到達不能な完成サラダ(右ゾーン) → 無視"""
        obs = make_observer()
        state = make_state(
            human_pos=(1, 2),       # 左ゾーン
            agent_pos=(10, 3),
            station_items={"12,2": Item.SALAD},
            station_salad_contents={
                "12,2": [Item.TOMATO_CUT, Item.LETTUCE_CUT],
            },
        )
        advice = obs.generate_advice(state)
        assert "完成サラダ" not in advice["advice"]

    def test_relay_completed_salad_also_detected(self):
        """リレーカウンター上の完成サラダも検出される"""
        obs = make_observer()
        state = make_state(
            human_pos=(1, 2),
            agent_pos=(10, 3),
            station_items={"6,2": Item.SALAD},
            station_salad_contents={
                "6,2": [Item.TOMATO_CUT, Item.LETTUCE_CUT],
            },
        )
        advice = obs.generate_advice(state)
        assert advice["type"] == "urgent"
        assert "完成サラダ" in advice["advice"]
        assert "提供口" in advice["advice"]


# ========================================
# 何も持っていない
# ========================================

class TestEmptyHanded:
    def test_relay_item_cut_both_cut(self):
        """リレーカウンターにカット材料 + 両方カット済み → リレー回収"""
        obs = make_observer()
        state = make_state(
            human_pos=(1, 2),
            agent_pos=(10, 3),
            station_items={
                "6,2": Item.TOMATO_CUT,
                "0,1": Item.LETTUCE_CUT,
            },
        )
        advice = obs.generate_advice(state)
        assert "リレー" in advice["advice"]

    def test_relay_single_cut_deferred(self):
        """リレーカウンターにカットトマト(片方のみ) → リレー回収を保留"""
        obs = make_observer()
        state = make_state(
            human_pos=(1, 2),
            agent_pos=(10, 3),
            station_items={"6,2": Item.TOMATO_CUT},
        )
        advice = obs.generate_advice(state)
        assert "リレー" not in advice["advice"]

    def test_partially_cut_board(self):
        """切り途中の包丁台 → 切り続ける"""
        obs = make_observer()
        state = make_state(
            human_pos=(1, 2),
            agent_pos=(10, 3),
            station_items={"0,1": Item.TOMATO},
            cutting_progress={"0,1": 50},
        )
        advice = obs.generate_advice(state)
        assert advice["type"] == "action"
        assert "切り続け" in advice["advice"]

    def test_both_cut_get_plate(self):
        """両方カット済み → 皿を取る"""
        obs = make_observer()
        state = make_state(
            human_pos=(1, 2),
            agent_pos=(10, 3),
            station_items={
                "3,2": Item.TOMATO_CUT,
                "0,1": Item.LETTUCE_CUT,
            },
        )
        advice = obs.generate_advice(state)
        assert advice["type"] == "action"
        assert "皿" in advice["advice"]

    def test_both_cut_ai_assembling_next_order(self):
        """両方カット済み + AI が盛り付け中 → 次の注文準備"""
        obs = make_observer(committed_task=("assemble", (6, 2)))
        state = make_state(
            human_pos=(1, 2),
            agent_pos=(7, 2),
            station_items={
                "3,2": Item.TOMATO_CUT,
                "0,1": Item.LETTUCE_CUT,
            },
        )
        advice = obs.generate_advice(state)
        assert "AI" in advice["advice"]
        assert "次の注文" in advice["advice"] or "準備" in advice["advice"]

    # test_ai_serving_prepare_next: 同じ島のため除外

    def test_ai_relaying_prepare_to_receive(self):
        """AI がリレー運搬中 → 受け取る準備"""
        obs = make_observer(committed_task=("relay", (6, 2)))
        state = make_state(
            human_pos=(1, 2),
            agent_pos=(7, 2),
        )
        advice = obs.generate_advice(state)
        assert "AI" in advice["advice"]
        assert "リレー" in advice["advice"]


# ========================================
# AI 協調の材料提案
# ========================================

class TestIngredientCoordination:
    # test_ai_on_tomato_suggest_lettuce: 同じ島のため除外
    # test_ai_on_lettuce_suggest_tomato: 同じ島のため除外
    pass


# ========================================
# AI タスク説明
# ========================================

class TestAIDescription:
    def test_describe_cut_tomato(self):
        """AI がトマトをカット中 → 適切な日本語説明"""
        obs = make_observer(committed_task=("cut", (0, 1)))
        state = make_state(
            agent_pos=(1, 1),
            station_items={"0,1": Item.TOMATO},
        )
        info = obs._get_ai_info(state)
        assert "トマト" in info["description"]
        assert "切" in info["description"]
        assert info["on_tomato"] is True

    def test_describe_get_lettuce(self):
        """AI がレタスを取りに行っている → 適切な説明"""
        obs = make_observer(
            committed_task=("get_ingredient", Tile.LETTUCE_CRATE))
        state = make_state(agent_pos=(1, 1))
        info = obs._get_ai_info(state)
        assert "レタス" in info["description"]
        assert info["on_lettuce"] is True

    def test_describe_serve(self):
        """AI がサラダ提供中"""
        obs = make_observer(committed_task=("serve", None))
        state = make_state(agent_pos=(1, 1))
        info = obs._get_ai_info(state)
        assert info["is_serving"] is True
        assert "提供" in info["description"]

    def test_describe_relay(self):
        """AI がリレー運搬中"""
        obs = make_observer(committed_task=("relay", (6, 2)))
        state = make_state(agent_pos=(7, 2))
        info = obs._get_ai_info(state)
        assert info["is_relaying"] is True
        assert "リレー" in info["description"]

    def test_no_task(self):
        """AI タスクなし → 待機中"""
        obs = make_observer(committed_task=None)
        state = make_state(agent_pos=(1, 1))
        info = obs._get_ai_info(state)
        assert info["task_type"] is None
        assert info["description"] == "待機中"
