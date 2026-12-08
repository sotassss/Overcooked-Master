"""
アクション実行: パス探索・移動・ターゲット解決

責務:
- A*パス探索（ノイズ付き / 確定的）
- ターゲット位置の解決（ランダム / 最近接）
- 移動アクション生成
- 人間との衝突回避
"""

import heapq
import random
from typing import Optional, Tuple, List, Dict, Any, Set

from models import (
    Tile,
    Item,
    GameState,
    Personality,
    boltzmann_select,
    is_station_reachable,
)


class ActionExecutor:
    def __init__(self, personality: Personality):
        self.personality = personality
        self._recent_cells: List[Tuple[int, int]] = []
        self._recent_cells_max = 20

    # ====== ターゲット解決 ======

    def resolve_target(
        self,
        state: GameState,
        task_type: str,
        target: Any,
        reachable: Set,
        deterministic: bool = False,
    ) -> Optional[Tuple[int, int]]:
        """タスクからターゲット位置を解決"""
        if deterministic:
            return self._resolve_deterministic(state, task_type, target, reachable)
        return self._resolve_varied(state, task_type, target, reachable)

    def _resolve_deterministic(self, state, task_type, target, reachable):
        if task_type == "serve":
            return self._pick_nearest_tile(state, Tile.SERVING, reachable)
        elif task_type in ("get_plate", "merge_plate_stack"):
            return self._pick_nearest_tile(state, Tile.PLATE_STACK, reachable)
        elif task_type == "get_ingredient":
            return self._pick_nearest_tile(state, target, reachable)
        elif task_type == "trash":
            return self._pick_nearest_tile(state, Tile.TRASH, reachable)
        elif task_type in [
            "assemble",
            "pickup_to_salad",
            "cut",
            "place_on_board",
            "place_item",
            "relay",
            "pickup_relay",
            "pickup_for_relay",
            "relay_wait",
            "clear_board",
            "pickup_from_counter",
            "clear_counter",
            "pickup_raw_from_board",
            "swap_board",
            "pickup_salad",
        ]:
            return target
        return None

    def _resolve_varied(self, state, task_type, target, reachable):
        hx, hy = state.human_pos
        p = self.personality

        if p.ll_boltzmann_rational:
            # ボルツマン合理性: 距離に基づく softmax でタイル選択
            pick_fn = self._pick_tile_boltzmann
        else:
            # 既存ロジック: accuracy ベース
            use_random = random.random() > p.accuracy
            pick_fn = self._pick_random_tile if use_random else self._pick_nearest_tile_varied

        if task_type == "serve":
            return pick_fn(state, Tile.SERVING, reachable)
        elif task_type in ("get_plate", "merge_plate_stack"):
            return pick_fn(state, Tile.PLATE_STACK, reachable)
        elif task_type == "get_ingredient":
            if p.ll_boltzmann_rational:
                return pick_fn(state, target, reachable)
            elif use_random:
                return self._pick_random_tile(state, target, reachable)
            else:
                return self._pick_nearest_tile_varied(
                    state, target, reachable, avoid_pos=(hx, hy)
                )
        elif task_type == "trash":
            return pick_fn(state, Tile.TRASH, reachable)
        elif task_type in [
            "assemble",
            "pickup_to_salad",
            "cut",
            "place_on_board",
            "place_item",
            "relay",
            "pickup_relay",
            "pickup_for_relay",
            "relay_wait",
            "clear_board",
            "pickup_from_counter",
            "clear_counter",
            "pickup_raw_from_board",
            "swap_board",
            "pickup_salad",
        ]:
            return target
        return None

    def _pick_random_tile(self, state, tile_type, reachable):
        """到達可能な同種タイルからランダムに1つを返す"""
        candidates = []
        for y, row in enumerate(state.map):
            for x, tile in enumerate(row):
                if tile == tile_type:
                    if not is_station_reachable(state, (x, y), reachable):
                        continue
                    candidates.append((x, y))
        if not candidates:
            return None
        return random.choice(candidates)

    def _pick_nearest_tile(self, state, tile_type, reachable):
        """最近接の到達可能タイルを返す"""
        ax, ay = state.agent_pos
        best = None
        best_dist = float("inf")
        for y, row in enumerate(state.map):
            for x, tile in enumerate(row):
                if tile == tile_type:
                    if not is_station_reachable(state, (x, y), reachable):
                        continue
                    dist = abs(x - ax) + abs(y - ay)
                    if dist < best_dist:
                        best_dist = dist
                        best = (x, y)
        return best

    def _pick_nearest_tile_varied(self, state, tile_type, reachable, avoid_pos=None):
        """距離に基づく重み付きランダムでタイルを選ぶ"""
        ax, ay = state.agent_pos
        p = self.personality
        candidates = []
        for y, row in enumerate(state.map):
            for x, tile in enumerate(row):
                if tile == tile_type:
                    if not is_station_reachable(state, (x, y), reachable):
                        continue
                    dist_a = abs(x - ax) + abs(y - ay)
                    mid = state.width / 2
                    side_bonus = 0.0
                    if p.side_preference > 0.5 and x > mid:
                        side_bonus = -1.0
                    elif p.side_preference < 0.5 and x < mid:
                        side_bonus = -1.0
                    avoid_bonus = 0.0
                    if avoid_pos:
                        dist_avoid = abs(x - avoid_pos[0]) + abs(y - avoid_pos[1])
                        avoid_bonus = -dist_avoid * 0.5
                    score = dist_a + side_bonus + avoid_bonus
                    candidates.append((score, (x, y)))
        if not candidates:
            return None
        candidates.sort(key=lambda c: c[0])
        if len(candidates) == 1:
            return candidates[0][1]
        top_n = min(3, len(candidates))
        weights = [1.0 / (candidates[i][0] + 1.0) for i in range(top_n)]
        total = sum(weights)
        weights = [w / total for w in weights]
        idx = random.choices(range(top_n), weights=weights, k=1)[0]
        return candidates[idx][1]

    def _pick_tile_boltzmann(self, state, tile_type, reachable):
        """ボルツマン分布でタイルを選択（距離が近いほど高スコア）"""
        ax, ay = state.agent_pos
        candidates = []
        for y, row in enumerate(state.map):
            for x, tile in enumerate(row):
                if tile == tile_type:
                    if not is_station_reachable(state, (x, y), reachable):
                        continue
                    dist = abs(x - ax) + abs(y - ay)
                    candidates.append((x, y, dist))
        if not candidates:
            return None
        if len(candidates) == 1:
            return (candidates[0][0], candidates[0][1])
        # 距離の逆数をスコアとして使用（近い=高スコア）
        max_dist = max(c[2] for c in candidates) + 1
        scores = [max_dist - c[2] for c in candidates]
        idx = boltzmann_select(scores, self.personality.ll_temp)
        return (candidates[idx][0], candidates[idx][1])

    # ====== 移動 ======

    def move_toward(
        self,
        state: GameState,
        target_pos: Tuple[int, int],
        is_urgent: bool,
        deterministic: bool = False,
    ) -> Dict[str, Any]:
        """ターゲットに向かって移動"""
        ax, ay = state.agent_pos
        hx, hy = state.human_pos
        p = self.personality

        all_adj = self._find_all_adjacent_floors(state, target_pos[0], target_pos[1])
        if not all_adj:
            return {"action": "wait"}

        a_star_fn = self._a_star_deterministic if deterministic else self._a_star
        path = None
        for adj in all_adj:
            path = a_star_fn(state, state.agent_pos, adj)
            if path and len(path) >= 2:
                break
            path = a_star_fn(state, state.agent_pos, adj, ignore_human=True)
            if path and len(path) >= 2:
                break
            path = None

        if not path or len(path) < 2:
            yield_act = self.yield_to_human(state)
            return yield_act if yield_act else {"action": "wait"}

        next_pos = path[1]

        # 寄り道（確定モード・急いでいる時はスキップ）
        # ll_boltzmann_rational の場合、detour_rate を ll_temp で調整
        effective_detour = p.detour_rate
        if p.ll_boltzmann_rational:
            effective_detour = min(p.detour_rate / max(p.ll_temp, 0.01), 0.5)

        # 目的地方向と90度の方向（横にずれる自然な寄り道）
        if (
            not deterministic
            and not is_urgent
            and random.random() < effective_detour
            and len(path) > 3
        ):
            tx, ty = target_pos
            dx_goal = tx - ax
            dy_goal = ty - ay
            # 目的地方向に対して垂直方向を計算
            if abs(dx_goal) >= abs(dy_goal):
                # 主に横移動 → 縦にずれる
                perp_dirs = [(0, -1), (0, 1)]
            else:
                # 主に縦移動 → 横にずれる
                perp_dirs = [(-1, 0), (1, 0)]
            perp_moves = []
            for pdx, pdy in perp_dirs:
                pm = (ax + pdx, ay + pdy)
                if pm in self._get_valid_moves(state, ax, ay) and pm != (hx, hy):
                    perp_moves.append(pm)
            if perp_moves:
                next_pos = random.choice(perp_moves)

        # 人間との衝突回避
        if next_pos == (hx, hy):
            alts = [m for m in self._get_valid_moves(state, ax, ay) if m != (hx, hy)]
            if alts:
                tx, ty = target_pos
                alts.sort(key=lambda m: abs(m[0] - tx) + abs(m[1] - ty))
                next_pos = alts[0]
            else:
                yield_act = self.yield_to_human(state)
                return yield_act if yield_act else {"action": "wait"}

        dx = next_pos[0] - ax
        dy = next_pos[1] - ay
        return {"action": "move", "direction": {"x": dx, "y": dy}}

    def pick_wrong_target(
        self,
        state: GameState,
        target_pos: Tuple[int, int],
        reachable: Set,
    ) -> Optional[Tuple[int, int]]:
        """行きかけて引き返すときの「間違った行き先」を選ぶ。

        食材箱・皿置き場・包丁台・ゴミ箱のうち本来の目的地とは別のもので、
        最初の 1 歩が本来の目的地への 1 歩と違う方向になるもの（向かい始めて
        すぐ違うと分かる動き）。なければ None。
        """
        kinds = (Tile.TOMATO_CRATE, Tile.LETTUCE_CRATE, Tile.PLATE_STACK,
                 Tile.CUTTING_BOARD, Tile.TRASH)

        def first_step(goal):
            for adj in self._find_all_adjacent_floors(state, goal[0], goal[1]):
                path = self._a_star_deterministic(state, state.agent_pos, adj)
                if path and len(path) >= 2:
                    return path[1]
            return None

        right = first_step(target_pos)
        options = []
        for y, row in enumerate(state.map):
            for x, tile in enumerate(row):
                if tile not in kinds or (x, y) == tuple(target_pos):
                    continue
                if not is_station_reachable(state, (x, y), reachable):
                    continue
                step = first_step((x, y))
                if step is not None and step != right:
                    options.append((x, y))
        return random.choice(options) if options else None

    def yield_to_human(self, state: GameState) -> Optional[Dict[str, Any]]:
        """人間に道を譲る"""
        ax, ay = state.agent_pos
        hx, hy = state.human_pos
        moves = [m for m in self._get_valid_moves(state, ax, ay) if m != (hx, hy)]
        if not moves:
            return None
        best = max(moves, key=lambda m: abs(m[0] - hx) + abs(m[1] - hy))
        return {"action": "move", "direction": {"x": best[0] - ax, "y": best[1] - ay}}

    def wander(self, state: GameState) -> Dict[str, Any]:
        """うろうろする"""
        ax, ay = state.agent_pos
        moves = [
            m for m in self._get_valid_moves(state, ax, ay) if m != state.human_pos
        ]
        if moves:
            pos = random.choice(moves)
            return {"action": "move", "direction": {"x": pos[0] - ax, "y": pos[1] - ay}}
        return {"action": "wait"}

    # ====== パス探索 ======

    def _get_valid_moves(self, state, x, y):
        moves = []
        for dx, dy in [(0, -1), (0, 1), (-1, 0), (1, 0)]:
            nx, ny = x + dx, y + dy
            if (
                0 <= nx < state.width
                and 0 <= ny < state.height
                and state.map[ny][nx] == Tile.FLOOR
            ):
                moves.append((nx, ny))
        return moves

    def _find_all_adjacent_floors(self, state, x, y):
        ax, ay = state.agent_pos
        candidates = []
        for dx, dy in [(0, -1), (0, 1), (-1, 0), (1, 0)]:
            nx, ny = x + dx, y + dy
            if (
                0 <= nx < state.width
                and 0 <= ny < state.height
                and state.map[ny][nx] == Tile.FLOOR
            ):
                dist = abs(nx - ax) + abs(ny - ay)
                candidates.append((dist, (nx, ny)))
        candidates.sort()
        return [pos for _, pos in candidates]

    def _a_star(self, state, start, goal, ignore_human=False):
        """A*パス探索（ランダムノイズ付き）

        ll_boltzmann_rational=True の場合、ノイズ量は ll_temp で制御される。
        高温 → ノイズ小（合理的な経路）, 低温 → ノイズ大（非効率な経路）
        """

        def h(a, b):
            return abs(a[0] - b[0]) + abs(a[1] - b[1])

        p = self.personality
        if p.ll_boltzmann_rational:
            # 温度でノイズ量を制御: base_noise / ll_temp
            # ll_temp=5.0 → noise_max=0.08, ll_temp=0.5 → noise_max=0.8
            noise_max = min(0.4 / max(p.ll_temp, 0.01), 2.0)
        else:
            noise_max = 0.4

        counter = 0
        open_set = []
        heapq.heappush(open_set, (0.0, counter, start))
        came_from = {}
        g_score = {start: 0.0}

        while open_set:
            _, _, current = heapq.heappop(open_set)

            if current == goal:
                path = [current]
                while current in came_from:
                    current = came_from[current]
                    path.append(current)
                result = list(reversed(path))
                for cell in result:
                    self._recent_cells.append(cell)
                if len(self._recent_cells) > self._recent_cells_max:
                    self._recent_cells = self._recent_cells[-self._recent_cells_max :]
                return result

            for dx, dy in [(0, -1), (0, 1), (-1, 0), (1, 0)]:
                nb = (current[0] + dx, current[1] + dy)
                nx, ny = nb
                if not (0 <= nx < state.width and 0 <= ny < state.height):
                    continue
                if state.map[ny][nx] != Tile.FLOOR:
                    continue
                if not ignore_human and nb == state.human_pos and nb != goal:
                    continue

                noise = random.uniform(0, noise_max)
                repeat_pen = 0.5 if nb in self._recent_cells else 0.0
                human_pen = 5.0 if (ignore_human and nb == state.human_pos) else 0.0
                tg = g_score[current] + 1.0 + noise + repeat_pen + human_pen

                if nb not in g_score or tg < g_score[nb]:
                    came_from[nb] = current
                    g_score[nb] = tg
                    counter += 1
                    heapq.heappush(open_set, (tg + h(nb, goal), counter, nb))

        return []

    def _a_star_deterministic(self, state, start, goal, ignore_human=False):
        """確定的A*パス探索（ノイズなし）"""

        def h(a, b):
            return abs(a[0] - b[0]) + abs(a[1] - b[1])

        counter = 0
        open_set = []
        heapq.heappush(open_set, (0.0, counter, start))
        came_from = {}
        g_score = {start: 0.0}

        while open_set:
            _, _, current = heapq.heappop(open_set)

            if current == goal:
                path = [current]
                while current in came_from:
                    current = came_from[current]
                    path.append(current)
                return list(reversed(path))

            for dx, dy in [(0, -1), (0, 1), (-1, 0), (1, 0)]:
                nb = (current[0] + dx, current[1] + dy)
                nx, ny = nb
                if not (0 <= nx < state.width and 0 <= ny < state.height):
                    continue
                if state.map[ny][nx] != Tile.FLOOR:
                    continue
                if not ignore_human and nb == state.human_pos and nb != goal:
                    continue

                human_pen = 5.0 if (ignore_human and nb == state.human_pos) else 0.0
                tg = g_score[current] + 1.0 + human_pen

                if nb not in g_score or tg < g_score[nb]:
                    came_from[nb] = current
                    g_score[nb] = tg
                    counter += 1
                    heapq.heappush(open_set, (tg + h(nb, goal), counter, nb))

        return []
