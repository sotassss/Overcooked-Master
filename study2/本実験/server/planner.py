"""
タスクプランナー: ゲーム状態を分析し、次に行うべきタスクを決定する

責務:
- マップ上のアイテム・ステーションのスキャン
- リレーカウンター検出
- 人間プレイヤーとの協調判定
- タスク候補の優先度評価と選択
"""

import random
from typing import Optional, Tuple, List, Set, Any

from models import (
    Tile,
    Item,
    GameState,
    Personality,
    boltzmann_select,
    is_station_reachable,
    can_reach_tile_type,
    has_adjacent_floor,
)


class TaskPlanner:
    def __init__(self, personality: Personality):
        self.personality = personality

    def decide_task(
        self,
        state: GameState,
        reachable: Set,
        is_urgent: bool = False,
        deterministic: bool = False,
        need_clear_board: bool = False,
        need_discard_partial_cut: bool = False,
    ) -> Optional[Tuple[str, Any]]:
        """タスクの優先度を決定

        Returns:
            (task_type, target) or None
        """
        if not state.orders:
            return None

        holding = state.agent_holding
        salad_contents = state.agent_salad_contents or []
        candidates: List[Tuple[float, str, Any]] = []

        # カット済み材料（到達可能なもののみ）
        cut_items = self._find_cut_items(state)
        cut_items = [
            (pos, item)
            for pos, item in cut_items
            if is_station_reachable(state, pos, reachable)
        ]
        has_cut_tomato = any(item == Item.TOMATO_CUT for _, item in cut_items)
        has_cut_lettuce = any(item == Item.LETTUCE_CUT for _, item in cut_items)

        # 人間がいま作っているサラダに足りないカット済み食材（アシストの対象）
        human_need = self._human_needs(state, reachable)

        # ---- 包丁台クリアフラグ: 高優先度タスク注入 ----
        if need_clear_board:
            if holding is None:
                occupied = self._find_occupied_cutting_board(state, reachable)
                if occupied:
                    # 包丁台のカット済みアイテムを拾う
                    candidates.append((95, "clear_board", occupied))
                else:
                    board = self._find_empty_cutting_board(state, reachable)
                    if board:
                        # 包丁台が空いた → カウンターの生材料を拾う
                        for it in [Item.TOMATO, Item.LETTUCE]:
                            ctr = self._find_raw_on_counter(
                                state, reachable, it
                            )
                            if ctr:
                                candidates.append(
                                    (95, "pickup_from_counter", ctr)
                                )
                                break
            elif holding in [Item.TOMATO_CUT, Item.LETTUCE_CUT]:
                # カット済みをリレーゾーンに退避（人間がいつでも取れるように）
                relay = self._find_relay_counter(state, reachable)
                if relay:
                    candidates.append((95, "relay", relay))
                else:
                    counter = self._find_empty_counter(state, reachable)
                    if counter:
                        candidates.append((95, "place_item", counter))
            elif holding in [Item.TOMATO, Item.LETTUCE]:
                board = self._find_empty_cutting_board(state, reachable)
                if board:
                    # 生材料を包丁台に置く
                    candidates.append((95, "place_on_board", board))

        # ---- 包丁台アイテム廃棄: 高優先度タスク注入 ----
        if need_discard_partial_cut:
            if holding is None:
                raw_board = self._find_raw_cutting_board(state, reachable)
                if raw_board:
                    candidates.append((96, "pickup_raw_from_board", raw_board))
            elif holding in [Item.TOMATO, Item.LETTUCE]:
                counter = self._find_empty_counter(state, reachable)
                if counter:
                    candidates.append((96, "place_item", counter))
                elif can_reach_tile_type(state, Tile.TRASH, reachable):
                    candidates.append((96, "trash", None))

        # ---- 1. 完成サラダ所持 → 提供 or 中継 ----
        if holding == Item.SALAD:
            has_t = Item.TOMATO_CUT in salad_contents
            has_l = Item.LETTUCE_CUT in salad_contents
            if has_t and has_l:
                if can_reach_tile_type(state, Tile.SERVING, reachable):
                    candidates.append((100, "serve", None))
                else:
                    relay = self._find_relay_counter(state, reachable)
                    if relay:
                        candidates.append((100, "relay", relay))
                    else:
                        # リレーカウンターが全て埋まっている → 付近で待機
                        nearest_relay = self._find_nearest_relay(
                            state, reachable)
                        if nearest_relay:
                            candidates.append(
                                (100, "relay_wait", nearest_relay))

        # ---- 2. サラダに材料追加 ----
        if holding == Item.SALAD:
            need_t = Item.TOMATO_CUT not in salad_contents
            need_l = Item.LETTUCE_CUT not in salad_contents

            if need_t and has_cut_tomato:
                for pos, item in cut_items:
                    if item == Item.TOMATO_CUT:
                        candidates.append((90, "pickup_to_salad", pos))
                        break
            if need_l and has_cut_lettuce:
                for pos, item in cut_items:
                    if item == Item.LETTUCE_CUT:
                        candidates.append((90, "pickup_to_salad", pos))
                        break

            if not candidates:
                # リレーゾーン優先（人間がいつでも取れるように）
                relay = self._find_relay_counter(state, reachable)
                if relay:
                    candidates.append((70, "relay", relay))
                counter = self._find_empty_counter(state, reachable)
                if counter:
                    candidates.append((65, "place_item", counter))

        # ---- 3. 皿 + 切った材料 → 盛り付け ----
        if holding == Item.PLATE:
            for pos, item in cut_items:
                if item == Item.TOMATO_CUT:
                    candidates.append((80, "assemble", pos))
                    break
            for pos, item in cut_items:
                if item == Item.LETTUCE_CUT:
                    candidates.append((75, "assemble", pos))
                    break
            if not cut_items:
                # リレーゾーン優先（人間がいつでも取れるように）
                relay = self._find_relay_counter(state, reachable)
                if relay:
                    candidates.append((70, "relay", relay))
                counter = self._find_empty_counter(state, reachable)
                if counter:
                    candidates.append((65, "place_item", counter))

        # ---- 4. 何も持っていない ----
        if holding is None:
            human_covers_t = self._human_covers_ingredient(state, "tomato")
            human_covers_l = self._human_covers_ingredient(state, "lettuce")

            can_t = can_reach_tile_type(state, Tile.TOMATO_CRATE, reachable)
            can_l = can_reach_tile_type(state, Tile.LETTUCE_CRATE, reachable)
            can_complete = can_t and can_l

            # 放置された完成サラダを回収（リレー上は除外：人間に渡すため）
            can_serve = can_reach_tile_type(state, Tile.SERVING, reachable)
            for key, item in state.station_items.items():
                if item != Item.SALAD:
                    continue
                contents = state.station_salad_contents.get(key, [])
                if Item.TOMATO_CUT in contents and Item.LETTUCE_CUT in contents:
                    sx, sy = map(int, key.split(","))
                    if not is_station_reachable(state, (sx, sy), reachable):
                        continue
                    if self._is_relay_position(state, (sx, sy), reachable):
                        if not can_serve:
                            continue
                    candidates.append((88, "pickup_salad", (sx, sy)))

            # リレー上 vs ローカル
            non_relay = [
                (pos, item)
                for pos, item in cut_items
                if not self._is_relay_position(state, pos, reachable)
            ]
            has_cut_t_local = any(i == Item.TOMATO_CUT for _, i in non_relay)
            has_cut_l_local = any(i == Item.LETTUCE_CUT for _, i in non_relay)

            # 不完全なサラダがあり、不足材料がカット済みなら拾う
            incomplete = self._find_incomplete_salad_for_pickup(
                state, reachable, has_cut_tomato, has_cut_lettuce)
            if incomplete:
                candidates.append((86, "pickup_salad", incomplete))

            # 両方揃っていれば皿を取る。
            # ただし自分で提供できない（提供口が人間側だけ）なら、盛り付けは人間に任せ、
            # カット済み食材を受け渡し台へ運ぶ（下ごしらえ役。完成品まで作ると
            # 人間が運ぶだけになる）。
            if has_cut_tomato and has_cut_lettuce:
                local_cut = [(pos, item) for pos, item in cut_items
                             if not self._is_relay_position(state, pos, reachable)]
                if (not can_serve and local_cut
                        and self._find_relay_counter(state, reachable)):
                    candidates.append((75, "pickup_for_relay", local_cut[0][0]))
                    candidates.append((55, "get_plate", None))
                else:
                    candidates.append((85, "get_plate", None))

            # リレー上の相手アイテムを拾う
            relay_pickup = self._find_relay_item_from_other(
                state, reachable, can_t, can_l
            )
            if relay_pickup:
                # リレーカウンターが満杯なら高優先度で回収
                empty_relay = self._find_relay_counter(state, reachable)
                relay_prio = 85 if empty_relay is None else 55
                candidates.append((relay_prio, "pickup_relay", relay_pickup))

            # ---- アシスト: 人間に足りないカット済み食材を渡す ----
            # 自分の側にあれば拾って受け渡し台へ（自分のサラダより人間を優先）
            assist_pickup = None
            for need in sorted(human_need):
                pos = self._find_agent_side_cut(state, reachable, need)
                if pos:
                    assist_pickup = pos
                    candidates.append((92, "pickup_for_relay", pos))
                    break

            # 人間が受け渡し台に置いた生材料（切ってほしい）を拾う
            raw_from_human = self._find_raw_on_relay(state, reachable)
            if raw_from_human:
                candidates.append((78, "pickup_relay", raw_from_human))

            # 未切り材料をカット（必要な材料を優先）
            uncut = self._find_uncut_items(state, reachable)
            if uncut:
                needed_uncut = self._filter_needed_uncut(
                    state, uncut, has_cut_t_local, has_cut_l_local
                )
                # 包丁台に生材料があるときは、人間と同じく置いたらすぐ切る。
                # ボルツマン選択にかけると「置いた直後に別タスクを選ぶ →
                # 放置検出（agent_ai の _need_discard_partial_cut）で盤から取り上げて
                # カウンターに置く → 拾い直して盤に戻す」の往復が約 3 割で起きていた。
                # 人間に渡す物があっても、切るのは 1.2 秒で終わるので先に切り終える。
                # 不要な材料（もうカット済みがある）でも、盤から下ろさずにそのまま切る
                # （下ろすと上の往復の入口になる。余分に切るのは人間にもある無駄）。
                board = self._pick_board(
                    state, needed_uncut or uncut, deterministic)
                return ("cut", board)

            # 包丁台の状態チェック
            empty_board = self._find_empty_cutting_board(state, reachable)

            # 包丁台が埋まっていたらカット済みを拾って空ける
            if not empty_board:
                occupied = self._find_occupied_cutting_board(state, reachable)
                if occupied:
                    candidates.append((72, "clear_board", occupied))

            # 材料を取りに行く（空の包丁台がある場合のみ）
            # まずカウンター上の生材料を再利用し、なければクレートへ
            if empty_board:
                if not has_cut_t_local and not human_covers_t:
                    ctr_t = self._find_raw_on_counter(
                        state, reachable, Item.TOMATO
                    )
                    if ctr_t:
                        candidates.append((67, "pickup_from_counter", ctr_t))
                    elif can_t:
                        candidates.append((65, "get_ingredient", Tile.TOMATO_CRATE))
                if not has_cut_l_local and not human_covers_l:
                    ctr_l = self._find_raw_on_counter(
                        state, reachable, Item.LETTUCE
                    )
                    if ctr_l:
                        candidates.append((67, "pickup_from_counter", ctr_l))
                    elif can_l:
                        candidates.append((65, "get_ingredient", Tile.LETTUCE_CRATE))

            # 無駄: もう足りている食材を、たまに余分に取ってきて切る
            p = self.personality
            if empty_board and p.waste_rate > 0 and random.random() < p.waste_rate:
                extra = []
                if (has_cut_t_local or human_covers_t) and can_t:
                    extra.append(Tile.TOMATO_CRATE)
                if (has_cut_l_local or human_covers_l) and can_l:
                    extra.append(Tile.LETTUCE_CRATE)
                if extra:
                    candidates.append((70, "get_ingredient", random.choice(extra)))

            # アシスト: 人間に足りない食材が自分の側にもない → 優先して用意する
            if empty_board and assist_pickup is None:
                for need in sorted(human_need):
                    raw = Item.TOMATO if need == Item.TOMATO_CUT else Item.LETTUCE
                    crate = (Tile.TOMATO_CRATE if need == Item.TOMATO_CUT
                             else Tile.LETTUCE_CRATE)
                    ctr = self._find_raw_on_counter(state, reachable, raw)
                    if ctr:
                        candidates.append((80, "pickup_from_counter", ctr))
                    elif can_reach_tile_type(state, crate, reachable):
                        candidates.append((80, "get_ingredient", crate))
                    break

            # フォールバック: 人間が両方カバー中でも材料を取りに行く
            if not candidates and holding is None:
                if empty_board:
                    # カウンター上の生材料を優先
                    if not has_cut_t_local:
                        ctr_t = self._find_raw_on_counter(
                            state, reachable, Item.TOMATO
                        )
                        if ctr_t:
                            candidates.append((42, "pickup_from_counter", ctr_t))
                        elif can_t:
                            candidates.append((40, "get_ingredient", Tile.TOMATO_CRATE))
                    if not candidates and not has_cut_l_local:
                        ctr_l = self._find_raw_on_counter(
                            state, reachable, Item.LETTUCE
                        )
                        if ctr_l:
                            candidates.append((42, "pickup_from_counter", ctr_l))
                        elif can_l:
                            candidates.append((40, "get_ingredient", Tile.LETTUCE_CRATE))

            # 分断: カット済みをリレーに運ぶ
            if not candidates and holding is None:
                if not can_complete and non_relay:
                    empty_relay = self._find_relay_counter(state, reachable)
                    if empty_relay:
                        for pos, item in non_relay:
                            candidates.append((55, "pickup_for_relay", pos))
                            break

            # カウンターが散らかっている場合、片付ける
            if not candidates and holding is None:
                if can_reach_tile_type(state, Tile.TRASH, reachable):
                    clutter = self._find_counter_clutter(state, reachable)
                    if clutter:
                        candidates.append((45, "clear_counter", clutter))

        # ---- 5. 生材料所持 → まな板へ ----
        if holding in [Item.TOMATO, Item.LETTUCE]:
            board = self._find_empty_cutting_board(state, reachable)
            if board:
                candidates.append((75, "place_on_board", board))
            else:
                # 包丁台に別の生材料がある → 入れ替え（自分のを包丁台に、包丁台のをゴミ箱へ）
                swap_target = self._find_swappable_board(
                    state, reachable, holding
                )
                if swap_target:
                    candidates.append((74, "swap_board", swap_target))
                # まな板が埋まっている → 一時的にカウンターに置いて包丁台を空ける
                counter = self._find_empty_counter(state, reachable)
                if counter:
                    candidates.append((73, "place_item", counter))
                relay = self._find_relay_counter(state, reachable)
                if relay:
                    candidates.append((70, "relay", relay))
                # フォールバック: ゴミ箱に捨てる
                if can_reach_tile_type(state, Tile.TRASH, reachable):
                    candidates.append((40, "trash", None))

        # ---- 6. カット済み材料所持 → 置く ----
        if holding in [Item.TOMATO_CUT, Item.LETTUCE_CUT]:
            can_plate = can_reach_tile_type(state, Tile.PLATE_STACK, reachable)
            can_tc = can_reach_tile_type(state, Tile.TOMATO_CRATE, reachable)
            can_lc = can_reach_tile_type(state, Tile.LETTUCE_CRATE, reachable)
            can_complete = can_tc and can_lc
            self_produced = can_tc if holding == Item.TOMATO_CUT else can_lc

            if can_plate:
                # 不完全なサラダがあれば新しい皿は使わない
                has_incomplete = self._has_incomplete_salad_needing(
                    state, reachable, holding)
                if not has_incomplete:
                    prio = 65 if self_produced else 75
                    # 自分で提供できないなら、皿に盛るのは人間に任せる
                    if not can_reach_tile_type(state, Tile.SERVING, reachable):
                        prio = 50
                    candidates.append((prio, "merge_plate_stack", None))

            # アシスト: 人間のサラダに足りない食材なら、人間に近い受け渡し台へ
            if holding in human_need:
                relay_h = self._find_relay_counter_near_human(state, reachable)
                if relay_h:
                    candidates.append((92, "relay", relay_h))

            # リレーゾーン優先（人間がいつでも取れるように）
            relay = self._find_relay_counter(state, reachable)
            if relay:
                candidates.append((70, "relay", relay))

            # フォールバック: 空きカウンター
            counter = self._find_empty_counter(state, reachable)
            if counter:
                candidates.append((60, "place_item", counter))

            # ゴミ箱に捨てる（最低優先度）
            if can_reach_tile_type(state, Tile.TRASH, reachable):
                candidates.append((40, "trash", None))

        # ---- 何もない → リレー待機 ----
        if not candidates:
            relay_wait = self._find_relay_counter(state, reachable)
            if not relay_wait:
                relay_wait = self._find_nearest_relay(state, reachable)
            if relay_wait:
                return ("relay_wait", relay_wait)
            return None

        # ---- 選択 ----
        candidates.sort(key=lambda c: -c[0])
        p = self.personality

        if deterministic:
            _, task_type, target = candidates[0]
        elif p.hl_boltzmann_rational:
            # ボルツマン合理性: 優先度に基づく softmax 選択
            # 緊急時は温度を2倍にして合理性を上げる
            effective_temp = p.hl_temp * 2.0 if is_urgent else p.hl_temp
            priorities = [c[0] for c in candidates]
            idx = boltzmann_select(priorities, effective_temp)
            _, task_type, target = candidates[idx]
        else:
            # 既存ロジック: optimal_rate ベースの選択
            if random.random() < p.optimal_rate or is_urgent:
                _, task_type, target = candidates[0]
            else:
                if len(candidates) > 1:
                    weights = [c[0] for c in candidates]
                    total = sum(weights)
                    weights = [w / total for w in weights]
                    idx = random.choices(range(len(candidates)), weights=weights, k=1)[0]
                    _, task_type, target = candidates[idx]
                else:
                    _, task_type, target = candidates[0]

        return (task_type, target)

    # ====== マップスキャン ======

    def _find_cut_items(self, state: GameState) -> List[Tuple[Tuple[int, int], str]]:
        result = []
        for key, item in state.station_items.items():
            if item in [Item.TOMATO_CUT, Item.LETTUCE_CUT]:
                x, y = map(int, key.split(","))
                result.append(((x, y), item))
        return result

    def _find_uncut_items(
        self, state: GameState, reachable: Set
    ) -> List[Tuple[int, int]]:
        result = []
        for key, item in state.station_items.items():
            if item in [Item.TOMATO, Item.LETTUCE]:
                x, y = map(int, key.split(","))
                if (
                    0 <= y < state.height
                    and 0 <= x < state.width
                    and state.map[y][x] == Tile.CUTTING_BOARD
                ):
                    if is_station_reachable(state, (x, y), reachable):
                        result.append((x, y))
        return result

    def _find_empty_cutting_board(
        self, state: GameState, reachable: Set
    ) -> Optional[Tuple[int, int]]:
        ax, ay = state.agent_pos
        hx, hy = state.human_pos
        candidates = []
        for y, row in enumerate(state.map):
            for x, tile in enumerate(row):
                if tile == Tile.CUTTING_BOARD:
                    key = f"{x},{y}"
                    if state.station_items.get(key) is None:
                        if not is_station_reachable(state, (x, y), reachable):
                            continue
                        score = abs(x - hx) + abs(y - hy) - abs(x - ax) - abs(y - ay)
                        candidates.append((score, (x, y)))
        if not candidates:
            return None
        candidates.sort(key=lambda c: -c[0])
        return candidates[0][1]

    def _find_occupied_cutting_board(
        self, state: GameState, reachable: Set
    ) -> Optional[Tuple[int, int]]:
        """カット済みアイテムが乗っている到達可能なまな板を返す"""
        ax, ay = state.agent_pos
        candidates = []
        for y, row in enumerate(state.map):
            for x, tile in enumerate(row):
                if tile == Tile.CUTTING_BOARD:
                    key = f"{x},{y}"
                    item = state.station_items.get(key)
                    if item in [Item.TOMATO_CUT, Item.LETTUCE_CUT]:
                        if is_station_reachable(state, (x, y), reachable):
                            dist = abs(x - ax) + abs(y - ay)
                            candidates.append((dist, (x, y)))
        if not candidates:
            return None
        candidates.sort()
        return candidates[0][1]

    def _filter_needed_uncut(
        self,
        state: GameState,
        uncut: List[Tuple[int, int]],
        has_cut_t: bool,
        has_cut_l: bool,
    ) -> List[Tuple[int, int]]:
        """カット済みがまだない材料の未切りアイテムだけを返す"""
        needed = []
        for pos in uncut:
            key = f"{pos[0]},{pos[1]}"
            item = state.station_items.get(key)
            if item == Item.TOMATO and not has_cut_t:
                needed.append(pos)
            elif item == Item.LETTUCE and not has_cut_l:
                needed.append(pos)
        return needed

    def _find_partially_cut_board(
        self, state: GameState, reachable: Set
    ) -> Optional[Tuple[int, int]]:
        """cutting_progress が 0 < progress < 100 で
        生材料が乗っている到達可能な包丁台を返す"""
        ax, ay = state.agent_pos
        candidates = []
        for key, progress in state.cutting_progress.items():
            if 0 < progress < 100:
                x, y = map(int, key.split(","))
                if not (0 <= y < state.height and 0 <= x < state.width):
                    continue
                if state.map[y][x] != Tile.CUTTING_BOARD:
                    continue
                item = state.station_items.get(key)
                if item not in [Item.TOMATO, Item.LETTUCE]:
                    continue
                if not is_station_reachable(state, (x, y), reachable):
                    continue
                dist = abs(x - ax) + abs(y - ay)
                candidates.append((dist, (x, y)))
        if not candidates:
            return None
        candidates.sort()
        return candidates[0][1]

    def _find_raw_cutting_board(
        self, state: GameState, reachable: Set
    ) -> Optional[Tuple[int, int]]:
        """生材料が乗っている到達可能なまな板を返す"""
        ax, ay = state.agent_pos
        candidates = []
        for y, row in enumerate(state.map):
            for x, tile in enumerate(row):
                if tile == Tile.CUTTING_BOARD:
                    key = f"{x},{y}"
                    item = state.station_items.get(key)
                    if item in [Item.TOMATO, Item.LETTUCE]:
                        if is_station_reachable(state, (x, y), reachable):
                            dist = abs(x - ax) + abs(y - ay)
                            candidates.append((dist, (x, y)))
        if not candidates:
            return None
        candidates.sort()
        return candidates[0][1]

    def _find_empty_counter(
        self, state: GameState, reachable: Set
    ) -> Optional[Tuple[int, int]]:
        ax, ay = state.agent_pos
        candidates = []
        for y, row in enumerate(state.map):
            for x, tile in enumerate(row):
                if tile == Tile.WALL:
                    key = f"{x},{y}"
                    if state.station_items.get(key) is None:
                        if not is_station_reachable(state, (x, y), reachable):
                            continue
                        if has_adjacent_floor(state, x, y):
                            dist = abs(x - ax) + abs(y - ay)
                            candidates.append((dist, (x, y)))
        candidates.sort()
        return candidates[0][1] if candidates else None

    def _pick_board(
        self, state: GameState, boards: List[Tuple[int, int]], deterministic: bool
    ) -> Tuple[int, int]:
        hx, hy = state.human_pos
        ax, ay = state.agent_pos
        scored = []
        for bx, by in boards:
            dist_h = abs(bx - hx) + abs(by - hy)
            dist_a = abs(bx - ax) + abs(by - ay)
            scored.append((dist_h * 2 - dist_a, (bx, by)))
        scored.sort(key=lambda s: -s[0])
        if not deterministic and len(scored) > 1 and random.random() < 0.3:
            return scored[1][1]
        return scored[0][1]

    # ====== リレーカウンター ======

    def _is_relay_position(
        self, state: GameState, pos: Tuple[int, int], reachable: Set
    ) -> bool:
        x, y = pos
        if not (0 <= y < state.height and 0 <= x < state.width):
            return False
        if state.map[y][x] != Tile.WALL:
            return False
        agent_side = other_side = False
        for dx, dy in [(0, -1), (0, 1), (-1, 0), (1, 0)]:
            nx, ny = x + dx, y + dy
            if (
                0 <= nx < state.width
                and 0 <= ny < state.height
                and state.map[ny][nx] == Tile.FLOOR
            ):
                if (nx, ny) in reachable:
                    agent_side = True
                else:
                    other_side = True
        return agent_side and other_side

    def _find_relay_counter(
        self, state: GameState, reachable: Set
    ) -> Optional[Tuple[int, int]]:
        ax, ay = state.agent_pos
        candidates = []
        for y, row in enumerate(state.map):
            for x, tile in enumerate(row):
                if tile != Tile.WALL:
                    continue
                key = f"{x},{y}"
                if state.station_items.get(key) is not None:
                    continue
                agent_side = other_side = False
                for dx, dy in [(0, -1), (0, 1), (-1, 0), (1, 0)]:
                    nx, ny = x + dx, y + dy
                    if (
                        0 <= nx < state.width
                        and 0 <= ny < state.height
                        and state.map[ny][nx] == Tile.FLOOR
                    ):
                        if (nx, ny) in reachable:
                            agent_side = True
                        else:
                            other_side = True
                if not agent_side or not other_side:
                    continue
                dist = abs(x - ax) + abs(y - ay)
                candidates.append((dist, (x, y)))
        if not candidates:
            return None
        candidates.sort()
        return candidates[0][1]

    def _find_nearest_relay(
        self, state: GameState, reachable: Set
    ) -> Optional[Tuple[int, int]]:
        ax, ay = state.agent_pos
        candidates = []
        for y, row in enumerate(state.map):
            for x, tile in enumerate(row):
                if tile != Tile.WALL:
                    continue
                if not self._is_relay_position(state, (x, y), reachable):
                    continue
                dist = abs(x - ax) + abs(y - ay)
                candidates.append((dist, (x, y)))
        if not candidates:
            return None
        candidates.sort()
        return candidates[0][1]

    def _find_relay_item_from_other(
        self,
        state: GameState,
        reachable: Set,
        can_reach_tomato: bool,
        can_reach_lettuce: bool,
    ) -> Optional[Tuple[int, int]]:
        can_serve = can_reach_tile_type(
            state, Tile.SERVING, reachable)
        ax, ay = state.agent_pos
        candidates = []
        for y, row in enumerate(state.map):
            for x, tile in enumerate(row):
                if tile != Tile.WALL:
                    continue
                key = f"{x},{y}"
                item = state.station_items.get(key)
                if item is None:
                    continue
                if not self._is_relay_position(state, (x, y), reachable):
                    continue
                # 完成サラダは提供口がなければ拾わない
                if item == Item.SALAD and not can_serve:
                    continue
                if item in (Item.TOMATO_CUT, Item.TOMATO) and can_reach_tomato:
                    continue
                if item in (Item.LETTUCE_CUT, Item.LETTUCE) and can_reach_lettuce:
                    continue
                dist = abs(x - ax) + abs(y - ay)
                candidates.append((dist, (x, y)))
        if not candidates:
            return None
        candidates.sort()
        return candidates[0][1]

    # ====== カウンター管理 ======

    def _find_raw_on_counter(
        self, state: GameState, reachable: Set, item_type: str
    ) -> Optional[Tuple[int, int]]:
        """カウンター（WALL）上の指定された生材料を見つける"""
        ax, ay = state.agent_pos
        candidates = []
        for key, item in state.station_items.items():
            if item != item_type:
                continue
            x, y = map(int, key.split(","))
            if not (0 <= y < state.height and 0 <= x < state.width):
                continue
            # 包丁台上の生材料は cut タスクで処理するため除外
            if state.map[y][x] == Tile.CUTTING_BOARD:
                continue
            if not is_station_reachable(state, (x, y), reachable):
                continue
            dist = abs(x - ax) + abs(y - ay)
            candidates.append((dist, (x, y)))
        if not candidates:
            return None
        candidates.sort()
        return candidates[0][1]

    def _find_counter_clutter(
        self, state: GameState, reachable: Set
    ) -> Optional[Tuple[int, int]]:
        """ゴミ箱に捨てるべきカウンター上のアイテムを見つける（生材料優先）"""
        ax, ay = state.agent_pos
        raw_candidates = []
        other_candidates = []
        for key, item in state.station_items.items():
            if item is None:
                continue
            x, y = map(int, key.split(","))
            if not (0 <= y < state.height and 0 <= x < state.width):
                continue
            if state.map[y][x] != Tile.WALL:
                continue
            if not is_station_reachable(state, (x, y), reachable):
                continue
            if not has_adjacent_floor(state, x, y):
                continue
            dist = abs(x - ax) + abs(y - ay)
            if item in [Item.TOMATO, Item.LETTUCE]:
                raw_candidates.append((dist, (x, y)))
            elif item in [Item.TOMATO_CUT, Item.LETTUCE_CUT]:
                other_candidates.append((dist, (x, y)))
        # 生材料を優先的に片付ける
        if raw_candidates:
            raw_candidates.sort()
            return raw_candidates[0][1]
        if other_candidates:
            other_candidates.sort()
            return other_candidates[0][1]
        return None

    def _find_swappable_board(
        self, state: GameState, reachable: Set, holding: str
    ) -> Optional[Tuple[int, int]]:
        """手持ちと異なる生材料が乗っている到達可能なまな板を返す"""
        ax, ay = state.agent_pos
        candidates = []
        for y, row in enumerate(state.map):
            for x, tile in enumerate(row):
                if tile == Tile.CUTTING_BOARD:
                    key = f"{x},{y}"
                    item = state.station_items.get(key)
                    if item in [Item.TOMATO, Item.LETTUCE] and item != holding:
                        if is_station_reachable(state, (x, y), reachable):
                            dist = abs(x - ax) + abs(y - ay)
                            candidates.append((dist, (x, y)))
        if not candidates:
            return None
        candidates.sort()
        return candidates[0][1]

    # ====== 不完全サラダ検出 ======

    def _find_incomplete_salad_for_pickup(
        self, state: GameState, reachable: Set,
        has_cut_t: bool, has_cut_l: bool,
    ) -> Optional[Tuple[int, int]]:
        """不足材料がカット済みの不完全サラダ位置を返す"""
        ax, ay = state.agent_pos
        candidates = []
        for key, item in state.station_items.items():
            if item != Item.SALAD:
                continue
            x, y = map(int, key.split(","))
            if not is_station_reachable(state, (x, y), reachable):
                continue
            contents = state.station_salad_contents.get(key, [])
            if len(contents) >= 2:
                continue
            needs_t = Item.TOMATO_CUT not in contents
            needs_l = Item.LETTUCE_CUT not in contents
            if (needs_t and has_cut_t) or (needs_l and has_cut_l):
                dist = abs(x - ax) + abs(y - ay)
                candidates.append((dist, (x, y)))
        if not candidates:
            return None
        candidates.sort()
        return candidates[0][1]

    def _has_incomplete_salad_needing(
        self, state: GameState, reachable: Set, holding: str,
    ) -> bool:
        """手持ちのカット済み材料を必要とする不完全サラダがあるか"""
        if holding == Item.TOMATO_CUT:
            needed = Item.TOMATO_CUT
        elif holding == Item.LETTUCE_CUT:
            needed = Item.LETTUCE_CUT
        else:
            return False
        for key, item in state.station_items.items():
            if item != Item.SALAD:
                continue
            x, y = map(int, key.split(","))
            if not is_station_reachable(state, (x, y), reachable):
                continue
            contents = state.station_salad_contents.get(key, [])
            if needed not in contents:
                return True
        return False

    # ====== 協調 ======

    @staticmethod
    def _floors_from(state: GameState, start: Tuple[int, int],
                     exclude: Optional[Tuple[int, int]] = None) -> Set:
        """start から歩いて行ける床タイル（exclude は通れないものとする）"""
        seen = {start}
        queue = [start]
        while queue:
            x, y = queue.pop(0)
            for dx, dy in [(0, -1), (0, 1), (-1, 0), (1, 0)]:
                nx, ny = x + dx, y + dy
                if ((nx, ny) not in seen
                        and 0 <= nx < state.width and 0 <= ny < state.height
                        and state.map[ny][nx] == Tile.FLOOR
                        and (nx, ny) != exclude):
                    seen.add((nx, ny))
                    queue.append((nx, ny))
        return seen

    def _human_needs(self, state: GameState, reachable: Set) -> Set[str]:
        """人間がいま作っているサラダに足りず、人間の手の届く所にもない
        カット済み食材（TOMATO_CUT / LETTUCE_CUT）の集合。

        人間の持ち物と、人間の手の届く台の上（皿・サラダ・まな板の食材）から
        「作業中のサラダ」を推定する。作業していなければ空集合。
        """
        both = {Item.TOMATO_CUT, Item.LETTUCE_CUT}
        other = {Item.TOMATO: Item.LETTUCE_CUT, Item.TOMATO_CUT: Item.LETTUCE_CUT,
                 Item.LETTUCE: Item.TOMATO_CUT, Item.LETTUCE_CUT: Item.TOMATO_CUT}
        own = {Item.TOMATO: Item.TOMATO_CUT, Item.LETTUCE: Item.LETTUCE_CUT}
        human_reach = self._floors_from(state, state.human_pos, state.agent_pos)

        needs: Set[str] = set()
        making: Set[str] = set()   # 人間が自分で用意している（生を持つ・切っている）
        available: Set[str] = set()  # 人間がすぐ使えるカット済み

        h = state.human_holding
        if h == Item.SALAD:
            needs |= both - set(state.human_salad_contents or [])
        elif h == Item.PLATE:
            needs |= both
        elif h in other:
            needs.add(other[h])
            if h in own:
                making.add(own[h])
            else:
                available.add(h)

        for key, item in state.station_items.items():
            if not item:
                continue
            x, y = map(int, key.split(","))
            if not (0 <= y < state.height and 0 <= x < state.width):
                continue
            if not is_station_reachable(state, (x, y), human_reach):
                continue
            # 受け渡し台の上は「人間が使える物」としてだけ数える
            # （AI が置いた完成前の物を人間の作業と取り違えないため）
            on_relay = is_station_reachable(state, (x, y), reachable)
            if item in (Item.TOMATO_CUT, Item.LETTUCE_CUT):
                available.add(item)
                if not on_relay:
                    needs.add(other[item])
            elif on_relay:
                continue
            elif item == Item.SALAD:
                contents = state.station_salad_contents.get(key) or []
                needs |= both - set(contents)
            elif item == Item.PLATE:
                needs |= both
            elif item in own and state.map[y][x] == Tile.CUTTING_BOARD:
                needs.add(other[item])
                making.add(own[item])

        return needs - available - making

    def _find_agent_side_cut(
        self, state: GameState, reachable: Set, item: str
    ) -> Optional[Tuple[int, int]]:
        """自分の側（受け渡し台以外）にある指定のカット済み食材の位置"""
        ax, ay = state.agent_pos
        best = None
        for key, it in state.station_items.items():
            if it != item:
                continue
            x, y = map(int, key.split(","))
            if not is_station_reachable(state, (x, y), reachable):
                continue
            if self._is_relay_position(state, (x, y), reachable):
                continue
            d = abs(x - ax) + abs(y - ay)
            if best is None or d < best[0]:
                best = (d, (x, y))
        return best[1] if best else None

    def _find_raw_on_relay(
        self, state: GameState, reachable: Set
    ) -> Optional[Tuple[int, int]]:
        """受け渡し台に置かれた生材料（人間が切ってほしくて置いたもの）"""
        ax, ay = state.agent_pos
        best = None
        for key, it in state.station_items.items():
            if it not in (Item.TOMATO, Item.LETTUCE):
                continue
            x, y = map(int, key.split(","))
            if not (0 <= y < state.height and 0 <= x < state.width):
                continue
            if state.map[y][x] != Tile.WALL:
                continue
            if not self._is_relay_position(state, (x, y), reachable):
                continue
            d = abs(x - ax) + abs(y - ay)
            if best is None or d < best[0]:
                best = (d, (x, y))
        return best[1] if best else None

    def _find_relay_counter_near_human(
        self, state: GameState, reachable: Set
    ) -> Optional[Tuple[int, int]]:
        """空いている受け渡し台のうち、人間に近いもの（自分からの距離も少し考える）"""
        hx, hy = state.human_pos
        ax, ay = state.agent_pos
        best = None
        for y, row in enumerate(state.map):
            for x, tile in enumerate(row):
                if tile != Tile.WALL or state.station_items.get(f"{x},{y}"):
                    continue
                if not self._is_relay_position(state, (x, y), reachable):
                    continue
                score = (abs(x - hx) + abs(y - hy)) + 0.5 * (abs(x - ax) + abs(y - ay))
                if best is None or score < best[0]:
                    best = (score, (x, y))
        return best[1] if best else None

    def _human_covers_ingredient(self, state: GameState, kind: str) -> bool:
        h = state.human_holding
        hsc = state.human_salad_contents or []
        hx, hy = state.human_pos
        if kind == "tomato":
            raw, cut, crate = (Item.TOMATO, Item.TOMATO_CUT, Tile.TOMATO_CRATE)
        else:
            raw, cut, crate = (Item.LETTUCE, Item.LETTUCE_CUT, Tile.LETTUCE_CRATE)
        if h in (raw, cut):
            return True
        if h == Item.SALAD and cut in hsc:
            return True
        for dx, dy in [(0, -1), (0, 1), (-1, 0), (1, 0)]:
            nx, ny = hx + dx, hy + dy
            if (
                0 <= nx < state.width
                and 0 <= ny < state.height
                and state.map[ny][nx] == crate
            ):
                return True
        return False
