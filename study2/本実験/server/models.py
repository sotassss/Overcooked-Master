"""
Overcooked Agent - 共通データモデルとユーティリティ
"""

import json
import math
import os
import random
from typing import Optional, Tuple, List, Dict, Any, Set
from dataclasses import dataclass


# ====== タイル・アイテム定数 ======

class Tile:
    FLOOR = 0
    WALL = 1
    TOMATO_CRATE = 2
    LETTUCE_CRATE = 3
    CUTTING_BOARD = 4
    PLATE_STACK = 5
    SERVING = 6
    TRASH = 7


class Item:
    NONE = None
    TOMATO = 'tomato'
    LETTUCE = 'lettuce'
    TOMATO_CUT = 'tomato_cut'
    LETTUCE_CUT = 'lettuce_cut'
    PLATE = 'plate'
    SALAD = 'salad'


# ====== ゲーム状態 ======

@dataclass
class GameState:
    map: List[List[int]]
    human_pos: Tuple[int, int]
    human_holding: Optional[str]
    human_salad_contents: Optional[List[str]]
    agent_pos: Tuple[int, int]
    agent_holding: Optional[str]
    agent_salad_contents: Optional[List[str]]
    station_items: Dict[str, Optional[str]]
    station_salad_contents: Dict[str, Optional[List[str]]]
    cutting_progress: Dict[str, int]
    orders: List[Dict[str, Any]]

    @property
    def width(self) -> int:
        return len(self.map[0])

    @property
    def height(self) -> int:
        return len(self.map)


# ====== 性格パラメータ ======

@dataclass
class Personality:
    think_time_base: float = 0.3
    think_time_variance: float = 0.4
    accuracy: float = 0.85
    optimal_rate: float = 0.7
    hesitation_rate: float = 0.15
    detour_rate: float = 0.1
    side_preference: float = 0.5
    urgency_threshold: int = 12
    panic_error_bonus: float = 0.15
    # ボルツマン合理性パラメータ
    hl_boltzmann_rational: bool = False   # 高レベル（タスク選択）にボルツマン適用
    ll_boltzmann_rational: bool = False   # 低レベル（移動・タイル選択）にボルツマン適用
    hl_temp: float = 1.0                  # 高レベル温度（低い=合理的, 高い=ランダム）
    ll_temp: float = 1.0                  # 低レベル温度（高い=効率的, 低い=非効率）
    # 人間らしい迷い・無駄（既定値は従来の挙動）
    hesitation_min: float = 0.2           # タスク切替時の迷いの長さ（秒）の下限
    hesitation_max: float = 0.8           # 同 上限
    false_start_rate: float = 0.0         # タスク切替時に、別の場所へ 1〜2 歩向かってから引き返す確率
    waste_rate: float = 0.0               # もう足りている食材を、余分に取ってきて切る確率（判断ごと）


# ====== 設定読み込み ======

def load_config() -> Dict[str, Any]:
    config_path = os.path.join(os.path.dirname(__file__), 'config.json')
    try:
        with open(config_path, 'r', encoding='utf-8') as f:
            return json.load(f)
    except FileNotFoundError:
        return {"personality": {}, "randomize": True}


def build_personality(config: Dict[str, Any]) -> Personality:
    p_cfg = config.get("personality", {})
    randomize = config.get("randomize", True)

    def pick(key: str, default: float) -> float:
        entry = p_cfg.get(key, {})
        if randomize and "range" in entry:
            lo, hi = entry["range"]
            if isinstance(default, int):
                return random.randint(int(lo), int(hi))
            return random.uniform(lo, hi)
        return entry.get("value", default)

    def pick_bool(key: str, default: bool) -> bool:
        entry = p_cfg.get(key, {})
        return entry.get("value", default)

    return Personality(
        think_time_base=pick("think_time_base", 0.3),
        think_time_variance=pick("think_time_variance", 0.4),
        accuracy=pick("accuracy", 0.85),
        optimal_rate=pick("optimal_rate", 0.7),
        hesitation_rate=pick("hesitation_rate", 0.15),
        detour_rate=pick("detour_rate", 0.1),
        side_preference=pick("side_preference", 0.5),
        urgency_threshold=int(pick("urgency_threshold", 12)),
        panic_error_bonus=pick("panic_error_bonus", 0.15),
        hl_boltzmann_rational=pick_bool("hl_boltzmann_rational", False),
        ll_boltzmann_rational=pick_bool("ll_boltzmann_rational", False),
        hl_temp=pick("hl_temp", 1.0),
        ll_temp=pick("ll_temp", 1.0),
        hesitation_min=pick("hesitation_min", 0.2),
        hesitation_max=pick("hesitation_max", 0.8),
        false_start_rate=pick("false_start_rate", 0.0),
        waste_rate=pick("waste_rate", 0.0),
    )


# ====== ボルツマン選択ユーティリティ ======

def boltzmann_select(scores: List[float], temp: float) -> int:
    """ボルツマン（softmax）分布に基づいてインデックスを選択する。

    Args:
        scores: 各候補のスコア（高い=良い）
        temp: 温度パラメータ
              高い → 最高スコアを選びやすい（合理的）
              低い → 均一に近い（ランダム）

    Returns:
        選択されたインデックス
    """
    if not scores:
        return 0
    if len(scores) == 1:
        return 0
    if temp <= 0:
        return random.randrange(len(scores))

    logits = [s / temp for s in scores]
    max_logit = max(logits)
    exps = [math.exp(l - max_logit) for l in logits]
    total = sum(exps)
    probs = [e / total for e in exps]
    return random.choices(range(len(scores)), weights=probs, k=1)[0]


# ====== マップユーティリティ ======

def get_reachable_floors(state: GameState,
                         exclude_pos: Optional[Tuple[int, int]] = None
                         ) -> Set[Tuple[int, int]]:
    """エージェントから到達可能な床タイルの集合（BFS）"""
    start = state.agent_pos
    visited = {start}
    queue = [start]
    while queue:
        x, y = queue.pop(0)
        for dx, dy in [(0, -1), (0, 1), (-1, 0), (1, 0)]:
            nx, ny = x + dx, y + dy
            if ((nx, ny) not in visited
                    and 0 <= nx < state.width and 0 <= ny < state.height
                    and state.map[ny][nx] == Tile.FLOOR
                    and (nx, ny) != exclude_pos):
                visited.add((nx, ny))
                queue.append((nx, ny))
    return visited


def is_adjacent(x1: int, y1: int, x2: int, y2: int) -> bool:
    return abs(x1 - x2) + abs(y1 - y2) == 1


def is_station_reachable(state: GameState, pos: Tuple[int, int],
                          reachable: Set) -> bool:
    """ステーション位置に隣接する到達可能な床タイルがあるか"""
    x, y = pos
    for dx, dy in [(0, -1), (0, 1), (-1, 0), (1, 0)]:
        nx, ny = x + dx, y + dy
        if (nx, ny) in reachable:
            return True
    return False


def can_reach_tile_type(state: GameState, tile_type: int,
                         reachable: Set) -> bool:
    """指定タイプのタイルに隣接する到達可能な床タイルがあるか"""
    for y, row in enumerate(state.map):
        for x, tile in enumerate(row):
            if tile == tile_type:
                for dx, dy in [(0, -1), (0, 1), (-1, 0), (1, 0)]:
                    nx, ny = x + dx, y + dy
                    if (nx, ny) in reachable:
                        return True
    return False


def has_adjacent_floor(state: GameState, x: int, y: int) -> bool:
    """指定位置に隣接する床タイルが存在するか"""
    for dx, dy in [(0, -1), (0, 1), (-1, 0), (1, 0)]:
        nx, ny = x + dx, y + dy
        if (0 <= nx < state.width and 0 <= ny < state.height
                and state.map[ny][nx] == Tile.FLOOR):
            return True
    return False


# ====== ゲーム状態の変換 ======

def build_game_state(game_state_dict: Dict[str, Any]) -> GameState:
    """クライアントから届いたゲーム状態（dict）を GameState にする"""
    return GameState(
        map=game_state_dict['map'],
        human_pos=tuple(game_state_dict['humanPos']),
        human_holding=game_state_dict.get('humanHolding'),
        human_salad_contents=game_state_dict.get('humanSaladContents'),
        agent_pos=tuple(game_state_dict['agentPos']),
        agent_holding=game_state_dict.get('agentHolding'),
        agent_salad_contents=game_state_dict.get('agentSaladContents'),
        station_items=game_state_dict.get('stationItems', {}),
        station_salad_contents=game_state_dict.get(
            'stationSaladContents', {}),
        cutting_progress=game_state_dict.get('cuttingProgress', {}),
        orders=game_state_dict.get('orders', [])
    )
