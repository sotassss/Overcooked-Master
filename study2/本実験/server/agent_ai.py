"""
Overcooked Agent AI - ファサード

TaskPlanner と ActionExecutor を組み合わせ、
性格パラメータに基づく人間らしい遅延・揺らぎを加えるレイヤー。
"""

import random
import time
from typing import Optional, Tuple, List, Dict, Any

from models import (
    Tile, Item, GameState, Personality,
    load_config, build_personality, build_game_state,
    get_reachable_floors, is_adjacent,
    is_station_reachable,
)
from planner import TaskPlanner
from executor import ActionExecutor


class AgentAI:

    def __init__(self, config: Optional[Dict[str, Any]] = None):
        if config is None:
            config = load_config()
        self.personality = build_personality(config)
        print(f"[AgentAI] personality loaded "
              f"(randomize={config.get('randomize', True)}):")
        print(f"  {self.personality}")

        self.planner = TaskPlanner(self.personality)
        self.executor = ActionExecutor(self.personality)

        # 内部状態
        self._last_action_time = 0.0
        self._hesitating = False
        self._hesitate_until = 0.0
        self._prev_task_type: Optional[str] = None
        self._consecutive_same_task = 0
        self._stuck_counter = 0
        self._prev_pos: Optional[Tuple[int, int]] = None

        # タスクコミットメント
        self._committed_task: Optional[Tuple[str, Any]] = None
        self._commitment_remaining: int = 0

        # holding / salad_contents 状態変化検出（コミットメント破棄用）
        self._prev_holding: Optional[str] = None
        self._prev_salad_contents: Tuple = ()

        # ゲーム開始時間（思考時間の文脈依存用）
        self._game_start_time: Optional[float] = None

        # 包丁台クリアフラグ
        self._need_clear_board = False
        self._prev_holding_raw = False
        self._clear_board_counter = 0

        # 部分カットアイテム廃棄フラグ
        self._need_discard_partial_cut = False
        self._discard_partial_counter = 0

        # 行きかけて引き返す: [間違った目的地, 残り歩数]
        self._false_start: Optional[List[Any]] = None
        self._false_start_pending = False

    def reload_personality(self, config: Optional[Dict[str, Any]] = None):
        """personality を更新する（サーバー再起動不要）。

        config を渡せばその内容で、渡さなければ config.json を読み直して更新する。
        """
        if config is None:
            config = load_config()
        self.personality = build_personality(config)
        self.planner.personality = self.personality
        self.executor.personality = self.personality
        print(f"[AgentAI] personality reloaded:")
        print(f"  {self.personality}")

    def reset_trial_state(self):
        """試行の始めに呼ぶ。前の試行の状態を持ち越さないようにする。

        条件の設定（/condition）は試行ごとに行うので、そこから呼ぶ。
        これがないと「開始から 10 秒は考える時間が 1.5 倍」がセッションの
        最初の試行にしか効かず、試行 2 以降の Teammate がわずかに速くなっていた。
        """
        self._game_start_time = None
        self._last_action_time = 0.0
        self._hesitating = False
        self._hesitate_until = 0.0
        self._false_start = None
        self._false_start_pending = False
        self._committed_task = None
        self._commitment_remaining = 0
        self._prev_task_type = None
        self._consecutive_same_task = 0
        self._stuck_counter = 0
        self._prev_pos = None
        self._prev_holding = None
        self._prev_salad_contents = ()
        self._need_clear_board = False
        self._prev_holding_raw = False
        self._clear_board_counter = 0
        self._need_discard_partial_cut = False
        self._discard_partial_counter = 0

    # ====== 緊急度判定 ======

    def _check_urgency(self, state: GameState) -> bool:
        for order in state.orders:
            if (order.get('timeLeft', 99)
                    <= self.personality.urgency_threshold):
                return True
        return False

    # ====== メインロジック ======

    def decide_action(self, state: GameState) -> Dict[str, Any]:
        now = time.time()
        p = self.personality

        # ---- 迷い ----
        if self._hesitating and now < self._hesitate_until:
            return {"action": "wait"}
        self._hesitating = False

        # ---- ゲーム開始時間の初期化 ----
        if self._game_start_time is None:
            self._game_start_time = now

        # ---- 反応速度（文脈依存） ----
        think_time = (p.think_time_base
                      + random.uniform(0, p.think_time_variance))

        is_urgent = self._check_urgency(state)
        if is_urgent:
            think_time *= 0.6

        # 慣れボーナス: 同じタスクを続けるほど速くなる（最大-30%）
        if self._consecutive_same_task > 0:
            familiarity = min(self._consecutive_same_task / 10.0, 0.3)
            think_time *= (1.0 - familiarity)

        # タスク切替直後ペナルティ: +20%
        if self._consecutive_same_task == 0 and self._prev_task_type is not None:
            think_time *= 1.2

        # ゲーム序盤ペナルティ: 最初の10秒間は+50%
        if now - self._game_start_time < 10.0:
            think_time *= 1.5

        if now - self._last_action_time < think_time:
            return {"action": "wait"}

        self._last_action_time = now

        # ---- スタック検出 ----
        if self._prev_pos == state.agent_pos:
            self._stuck_counter += 1
        else:
            self._stuck_counter = 0
        self._prev_pos = state.agent_pos

        if self._stuck_counter > 15:
            self._stuck_counter = 0

        # ---- 行きかけて引き返している途中 ----
        if self._false_start is not None:
            return self._false_start_step(state, now)

        # ---- デッドロック: 人間に道を譲る ----
        ax, ay = state.agent_pos
        hx, hy = state.human_pos
        if (self._stuck_counter >= 3
                and is_adjacent(ax, ay, hx, hy)):
            yield_act = self.executor.yield_to_human(state)
            if yield_act:
                self._stuck_counter = 0
                return yield_act

        # ---- 到達可能な床タイル ----
        reachable = get_reachable_floors(state, exclude_pos=state.human_pos)

        # ---- 包丁台クリアフラグ管理 ----
        is_holding_raw = state.agent_holding in [Item.TOMATO, Item.LETTUCE]
        if self._prev_holding_raw and not is_holding_raw:
            # 生材料を手放した（place_on_board/cut 以外で）→ フラグON
            if self._prev_task_type not in ("place_on_board", "cut"):
                self._need_clear_board = True
                self._clear_board_counter = 0
        self._prev_holding_raw = is_holding_raw

        if self._need_clear_board:
            self._clear_board_counter += 1
            if self._clear_board_counter > 30:
                self._need_clear_board = False
                self._clear_board_counter = 0

        if self._need_discard_partial_cut:
            self._discard_partial_counter += 1
            if self._discard_partial_counter > 20:
                self._need_discard_partial_cut = False
                self._discard_partial_counter = 0
            elif state.agent_holding not in [Item.TOMATO, Item.LETTUCE]:
                # 生材料を持っていない → 包丁台に生材料が残っているか確認
                has_raw_on_board = False
                for key, item in state.station_items.items():
                    if item in [Item.TOMATO, Item.LETTUCE]:
                        x, y = map(int, key.split(","))
                        if (0 <= y < state.height
                                and 0 <= x < state.width
                                and state.map[y][x] == Tile.CUTTING_BOARD):
                            if is_station_reachable(
                                    state, (x, y), reachable):
                                has_raw_on_board = True
                                break
                if not has_raw_on_board:
                    self._need_discard_partial_cut = False
                    self._discard_partial_counter = 0

        # ---- holding / salad_contents 状態変化 → コミットメント破棄 ----
        current_holding = state.agent_holding
        current_salad = tuple(sorted(state.agent_salad_contents or []))
        if (current_holding != self._prev_holding
                or current_salad != self._prev_salad_contents):
            self._committed_task = None
            self._commitment_remaining = 0
        self._prev_holding = current_holding
        self._prev_salad_contents = current_salad

        # ---- タスク決定（コミットメント付き） ----
        task = None

        # コミット中のタスクがあり、残りtickがある場合はスキップ
        if (self._committed_task is not None
                and self._commitment_remaining > 0):
            committed_type, committed_target = self._committed_task

            # 新しいタスク候補を取得して、優先度が大幅に上回るか確認
            new_task = self.planner.decide_task(
                state, reachable, is_urgent,
                need_clear_board=self._need_clear_board,
                need_discard_partial_cut=self._need_discard_partial_cut)

            if new_task is not None:
                new_type, new_target = new_task
                # serve タスク（優先度100）など、大幅に上回るタスクのみコミットを破棄
                # planner の候補から優先度を取得するため、
                # serve/完成サラダ提供は常に割り込み可能
                if new_type == "serve":
                    task = new_task
                    self._committed_task = None
                    self._commitment_remaining = 0
                elif (self._need_discard_partial_cut
                      and new_type in ("pickup_raw_from_board", "trash")):
                    task = new_task
                    self._committed_task = None
                    self._commitment_remaining = 0
                else:
                    # コミット中のタスクを継続
                    task = self._committed_task
                    self._commitment_remaining -= 1
            else:
                # 新しいタスクがない → コミット継続
                task = self._committed_task
                self._commitment_remaining -= 1
        else:
            # コミットなし → 通常のタスク決定
            task = self.planner.decide_task(
                state, reachable, is_urgent,
                need_clear_board=self._need_clear_board,
                need_discard_partial_cut=self._need_discard_partial_cut)

        if task is None:
            self._committed_task = None
            self._commitment_remaining = 0
            if random.random() < 0.3:
                return self.executor.wander(state)
            return {"action": "wait"}

        task_type, target = task

        # 新しいタスクにコミット開始
        if (self._committed_task is None
                or self._committed_task[0] != task_type):
            self._committed_task = (task_type, target)
            self._commitment_remaining = random.randint(3, 8)
        else:
            # 同じタスクを継続中 → ターゲットを更新
            self._committed_task = (task_type, target)

        # ---- 包丁台クリアフラグリセット ----
        if task_type in ("place_on_board", "cut"):
            self._need_clear_board = False
            self._clear_board_counter = 0
            self._need_discard_partial_cut = False
            self._discard_partial_counter = 0

        # ---- 包丁台放置検出: 前回 cut/place_on_board → 今回別タスク ----
        if (self._prev_task_type in ("cut", "place_on_board")
                and task_type not in ("cut", "place_on_board")
                and not self._need_discard_partial_cut):
            for key, item in state.station_items.items():
                if item in [Item.TOMATO, Item.LETTUCE]:
                    x, y = map(int, key.split(","))
                    if (0 <= y < state.height
                            and 0 <= x < state.width
                            and state.map[y][x] == Tile.CUTTING_BOARD
                            and is_station_reachable(
                                state, (x, y), reachable)):
                        self._need_discard_partial_cut = True
                        self._discard_partial_counter = 0
                        # 即座にタスク再決定（1tick遅れを防ぐ）
                        discard_task = self.planner.decide_task(
                            state, reachable, is_urgent,
                            need_clear_board=self._need_clear_board,
                            need_discard_partial_cut=True)
                        if discard_task is not None:
                            task = discard_task
                            task_type, target = task
                            self._committed_task = (task_type, target)
                            self._commitment_remaining = random.randint(3, 8)
                        break

        # ---- タスク切替時の迷い（クリアフラグ中はスキップ）----
        if (not self._need_clear_board
                and not self._need_discard_partial_cut
                and task_type != self._prev_task_type):
            self._consecutive_same_task = 0
            if random.random() < p.hesitation_rate:
                self._hesitating = True
                self._hesitate_until = now + random.uniform(
                    p.hesitation_min, p.hesitation_max)
                self._prev_task_type = task_type
                return {"action": "wait"}
            # 行きかけて引き返す: 別の場所へ 1〜2 歩向かってから気づく
            if random.random() < p.false_start_rate:
                self._false_start_pending = True
        else:
            self._consecutive_same_task += 1

        self._prev_task_type = task_type

        # ---- accuracy ミス判定 ----
        effective_accuracy = p.accuracy
        if is_urgent:
            effective_accuracy -= p.panic_error_bonus

        if random.random() > effective_accuracy:
            # ミス発動: 多様なミスパターン
            miss_roll = random.random()
            if miss_roll < 0.3:
                # 一時停止（混乱）: 0.3〜0.6秒 wait
                self._hesitating = True
                self._hesitate_until = now + random.uniform(0.3, 0.6)
                return {"action": "wait"}
            elif miss_roll < 0.6:
                # タスク忘れ: コミットを破棄して再評価（今回は wait）
                self._committed_task = None
                self._commitment_remaining = 0
                return {"action": "wait"}
            # else: 方向ミス（下の interact 時に適用）

        # ---- ターゲット位置を解決 ----
        target_pos = self.executor.resolve_target(
            state, task_type, target, reachable)

        if target_pos is None:
            return {"action": "wait"}

        # ---- アクション実行 ----
        ax, ay = state.agent_pos
        tx, ty = target_pos

        # 隣接ならインタラクト（relay_wait は待機のみ）
        if is_adjacent(ax, ay, tx, ty):
            self._false_start_pending = False  # すぐ目の前なら引き返しようがない
            if task_type == "relay_wait":
                return {"action": "wait"}

            dx = tx - ax
            dy = ty - ay

            # 包丁台から生材料を回収する専用アクション
            if task_type == "pickup_raw_from_board":
                return {"action": "pickup_raw",
                        "direction": {"x": dx, "y": dy}}

            # 包丁台のアイテムと手持ちを入れ替える専用アクション
            if task_type == "swap_board":
                return {"action": "swap_board",
                        "direction": {"x": dx, "y": dy}}

            # 方向ミス（accuracy ミスの方向ミスパターン、またはパニックエラー）
            direction_miss = False
            if random.random() > effective_accuracy:
                direction_miss = True
            elif (is_urgent
                    and random.random() < p.panic_error_bonus):
                direction_miss = True

            if direction_miss:
                wrong = [d for d in [(0, -1), (0, 1), (-1, 0), (1, 0)]
                         if d != (dx, dy)]
                dx, dy = random.choice(wrong)

            return {"action": "interact",
                    "direction": {"x": dx, "y": dy}}

        # 行きかけて引き返す（タスク切替時に決めたもの）
        if self._false_start_pending:
            self._false_start_pending = False
            wrong = self.executor.pick_wrong_target(
                state, target_pos, reachable)
            if wrong is not None:
                self._false_start = [wrong, random.randint(1, 2)]
                return self._false_start_step(state, now)

        # 隣接していなければ移動
        return self.executor.move_toward(
            state, target_pos, is_urgent)

    def _false_start_step(self, state: GameState, now: float) -> Dict[str, Any]:
        """間違った場所へ 1 歩進む。歩数を使い切ったら、気づいて少し止まる"""
        wrong, steps = self._false_start
        ax, ay = state.agent_pos
        if steps > 0 and not is_adjacent(ax, ay, wrong[0], wrong[1]):
            self._false_start[1] -= 1
            act = self.executor.move_toward(state, wrong, False)
            if act.get("action") == "move":
                return act
        # 気づく
        self._false_start = None
        self._hesitating = True
        self._hesitate_until = now + random.uniform(0.3, 0.7)
        return {"action": "wait"}


def get_agent_action(agent: AgentAI,
                     game_state_dict: Dict[str, Any]) -> Dict[str, Any]:
    """ゲーム状態から、指定した AgentAI のアクションを取得"""
    return agent.decide_action(build_game_state(game_state_dict))
