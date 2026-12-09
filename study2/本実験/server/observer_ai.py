"""
Observer AI - ゲーム盤面を分析し、人間プレイヤーへアドバイスを生成する

シンプルな優先度ベースのアドバイス:
1. 完成サラダ → 提供
2. 盛り付け可能 → 盛り付け
3. 食材が必要 → AI分担を考慮して担当提案
"""

import random
from typing import Optional, Tuple, List, Dict, Any, Set

from models import (
    Tile, Item, GameState, build_game_state,
    is_station_reachable,
    can_reach_tile_type,
)

# 日本語→英語 アドバイス翻訳辞書
_ADVICE_EN: Dict[str, str] = {
    # 完成サラダ提供
    "完成サラダを提供口へ届けましょう": "Deliver the completed salad to the serving counter",
    "完成サラダがあります！提供口へ届けましょう": "There's a completed salad! Deliver it to the serving counter",
    # カット食材 → 皿に乗せる
    "カットトマトを皿に乗せてサラダを完成させましょう": "Place chopped tomato on the plate to complete the salad",
    "カットレタスを皿に乗せてサラダを完成させましょう": "Place chopped lettuce on the plate to complete the salad",
    "カットトマトを皿に乗せましょう": "Place chopped tomato on the plate",
    "カットレタスを皿に乗せましょう": "Place chopped lettuce on the plate",
    # AIから受け取り
    "カットトマトをAIから受け取ってサラダを完成させましょう": "Get chopped tomato from AI to complete the salad",
    "カットレタスをAIから受け取ってサラダを完成させましょう": "Get chopped lettuce from AI to complete the salad",
    "カットトマトをAIから受け取りましょう": "Get chopped tomato from AI",
    "カットレタスをAIから受け取りましょう": "Get chopped lettuce from AI",
    "皿を用意してカットトマトをAIから受け取りましょう": "Get a plate ready and get chopped tomato from AI",
    "皿を用意してカットレタスをAIから受け取りましょう": "Get a plate ready and get chopped lettuce from AI",
    # 自分で切る (弱AI向け)
    "自分でトマトを切ってサラダを完成させましょう": "Cut the tomato yourself to complete the salad",
    "自分でレタスを切ってサラダを完成させましょう": "Cut the lettuce yourself to complete the salad",
    "自分でトマトを切りましょう": "Cut the tomato yourself",
    "自分でレタスを切りましょう": "Cut the lettuce yourself",
    # 切る
    "トマトを切ってサラダを完成させましょう": "Cut the tomato to complete the salad",
    "レタスを切ってサラダを完成させましょう": "Cut the lettuce to complete the salad",
    "トマトを切りましょう": "Cut the tomato",
    "レタスを切りましょう": "Cut the lettuce",
    # AI分担
    "AIにトマトを任せて、レタスを切りましょう": "Let AI handle tomato; cut the lettuce",
    "AIにレタスを任せて、トマトを切りましょう": "Let AI handle lettuce; cut the tomato",
}


def _get_reachable_floors_from(
    state: GameState,
    start: Tuple[int, int],
    exclude_pos: Optional[Tuple[int, int]] = None,
) -> Set[Tuple[int, int]]:
    """任意の開始位置から到達可能な床タイルの集合 (BFS)"""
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


class ObserverAI:

    # Task AI の accuracy がこの閾値未満なら「弱いAI」と判定
    _WEAK_AI_THRESHOLD = 0.6

    def __init__(self, agent_ai_ref, accuracy: str = "high",
                 error_rate: float = 0.5, language: str = "japanese"):
        self.agent_ai = agent_ai_ref
        # 正確性モード ("high" or "low")
        self.accuracy = accuracy
        # 低正確モード時の間違い率 (0.0〜1.0)
        self.error_rate = error_rate
        # 言語設定 ("japanese" or "english")
        self.language = language
        self._last_correct_text = ""
        self._cached_advice = None
        # 予備実験（SalienceCheck）用: 応答に「いま実行できる助言の候補」を付けるか
        self.include_candidates = False

    @property
    def _is_task_ai_weak(self) -> bool:
        """Task AIが低能力モードかどうか"""
        return self.agent_ai.personality.accuracy < self._WEAK_AI_THRESHOLD

    def _with_weak_followup(self, advice: Dict[str, Any],
                            followup_text: str) -> Dict[str, Any]:
        """弱AI条件なら followUpAdvice を付加する（2秒後にクライアント側で切替）"""
        if self._is_task_ai_weak:
            advice["followUpAdvice"] = followup_text.rstrip("。！!") + "！"
        return advice

    def reset_condition(self) -> None:
        """条件切替時にキャッシュをリセット"""
        self._cached_advice = None
        self._last_correct_text = ""

    # ------------------------------------------------------------------
    # 低正確モード用: トマト↔レタス入れ替え
    # ------------------------------------------------------------------

    @staticmethod
    def _swap_ingredients(text: str) -> str:
        """アドバイス文中のトマト↔レタスを入れ替える"""
        # プレースホルダーで一括置換（二重置換を防止）
        text = text.replace("トマト", "__PLACEHOLDER_T__")
        text = text.replace("レタス", "__PLACEHOLDER_L__")
        text = text.replace("__PLACEHOLDER_T__", "レタス")
        text = text.replace("__PLACEHOLDER_L__", "トマト")
        return text

    # ------------------------------------------------------------------
    # メイン
    # ------------------------------------------------------------------

    def _translate_advice(self, text: str) -> str:
        """日本語アドバイスを英語に翻訳する（末尾の！を除去して辞書検索）"""
        if not text or self.language != "english":
            return text
        # 末尾の！を除去して辞書検索
        base = text.rstrip("！!")
        en = _ADVICE_EN.get(base)
        if en:
            return en + "!"
        return text

    def generate_advice(self, state: GameState) -> Dict[str, Any]:
        """ゲーム状態を分析してアドバイスを返す"""
        correct = self._generate_correct_advice(state)

        # 不完全サラダの独立スキャン（メインフロー外で常に実行）
        missing = self._find_incomplete_salad(state, set())

        if self.accuracy == "low":
            correct_text = correct.get("advice", "")
            if correct_text != self._last_correct_text:
                self._last_correct_text = correct_text
                if random.random() < self.error_rate:
                    # トマト↔レタスを入れ替えた不正確アドバイス
                    swapped = self._swap_ingredients(correct_text)
                    # 入れ替えで変化があればそれを使う、なければ正確なまま
                    if swapped != correct_text:
                        swapped_advice = self._advice(
                            swapped, correct.get("type", "action"))
                        # followUpAdvice も入れ替え
                        followup = correct.get("followUpAdvice")
                        if followup:
                            swapped_advice["followUpAdvice"] = \
                                self._swap_ingredients(followup)
                        self._cached_advice = swapped_advice
                    else:
                        self._cached_advice = correct
                else:
                    self._cached_advice = correct
            result = dict(self._cached_advice if self._cached_advice else correct)
        else:
            result = dict(correct)

        # 不完全サラダメタデータ（正確性モードに関係なく常に正確な情報）
        result["incompleteSalad"] = missing is not None
        if missing:
            result["missingSaladIngredient"] = missing

        # 予備実験の過剰更新用: いま実行できる助言の候補（すべて正確な文）
        if self.include_candidates:
            result["candidates"] = self.candidate_advice_texts(state)

        # 言語翻訳（英語モード時）
        if self.language == "english":
            result["advice"] = self._translate_advice(result.get("advice", ""))
            if "followUpAdvice" in result:
                result["followUpAdvice"] = self._translate_advice(
                    result["followUpAdvice"])

        return result

    def _generate_correct_advice(self, state: GameState) -> Dict[str, Any]:
        """正確なアドバイスを生成する（優先度がいちばん高い 1 つ）"""
        return next(self._iter_correct_advice(state), self._advice("", "info"))

    # 候補が 1 つしかないときに足す、いつでも実行できる助言（食材箱は何度でも取れる）
    _GENERIC_CANDIDATES = ("トマトを切りましょう！", "レタスを切りましょう！")
    MAX_CANDIDATES = 6

    def candidate_advice_texts(self, state: GameState) -> List[str]:
        """いま当てはまる助言の文を、優先度の高い順に重複なしで返す（先頭が本来の助言）"""
        texts: List[str] = []
        for adv in self._iter_correct_advice(state):
            text = adv.get("advice", "")
            if text and text not in texts:
                texts.append(text)
            if len(texts) >= self.MAX_CANDIDATES:
                break
        if len(texts) < 2:
            for text in self._GENERIC_CANDIDATES:
                if text not in texts:
                    texts.append(text)
        return [self._translate_advice(t) for t in texts]

    def _iter_correct_advice(self, state: GameState):
        """当てはまるアドバイスを優先度の高い順に返す。

        最初の 1 つが本来のアドバイス。2 つ目以降は「いま実行できる他の助言」で、
        予備実験の過剰更新（候補を短い間隔で切り替える）に使う。
        """

        human_reachable = _get_reachable_floors_from(
            state, state.human_pos, exclude_pos=state.agent_pos)

        holding = state.human_holding
        salad_contents = state.human_salad_contents or []

        # 盤面全体: その食材はどこかに存在するか
        covered_t, covered_l = self._is_ingredient_covered(state)
        # 人間の到達可能範囲: 手の届くカット済み食材
        has_cut_t, has_cut_l = self._scan_reachable_cut_items(state, human_reachable)

        # AI の担当食材を特定
        ai_on_t, ai_on_l = self._detect_ai_ingredient(state)

        # ---- 優先度順 ----

        # 1. 完成サラダ → 提供
        if holding == Item.SALAD:
            has_t = Item.TOMATO_CUT in salad_contents
            has_l = Item.LETTUCE_CUT in salad_contents
            if has_t and has_l:
                yield self._advice(
                    "完成サラダを提供口へ届けましょう", "urgent")

        # カウンター/リレー上の完成サラダ（何を持っていても最優先）
        if self._has_completed_salad(state, human_reachable):
            yield self._advice(
                "完成サラダがあります！提供口へ届けましょう", "urgent")

        # AI側のカット済み食材（AIの持ち物 + 人間が届かない島のカット済み）
        ai_has_cut_t, ai_has_cut_l = self._scan_ai_side_cut_items(
            state, human_reachable)

        # まな板上の生食材（切り途中を含む）
        board_item = self._get_human_board_item(state, human_reachable)

        # 2. 盤面に不完全サラダ（あと1つで完成）→ 最後の食材確保を最優先
        missing = self._find_incomplete_salad(state, human_reachable)
        if missing:
            need_name = "カットトマト" if missing == Item.TOMATO_CUT else "カットレタス"
            raw_name = "トマト" if missing == Item.TOMATO_CUT else "レタス"
            raw_item = Item.TOMATO if missing == Item.TOMATO_CUT else Item.LETTUCE
            need_cut = has_cut_t if missing == Item.TOMATO_CUT else has_cut_l
            ai_need_cut = ai_has_cut_t if missing == Item.TOMATO_CUT else ai_has_cut_l


            # (a) カット済みを持っている → 乗せて完成
            if holding == missing:
                yield self._advice(f"{need_name}を皿に乗せてサラダを完成させましょう", "action")
            # (b) 人間の島にカット済みがある → 乗せて完成
            if need_cut:
                yield self._advice(f"{need_name}を皿に乗せてサラダを完成させましょう", "action")
            # (c) 生の食材を持っている → 切って完成
            if holding == raw_item:
                msg = f"自分で{raw_name}を切ってサラダを完成させましょう" if self._is_task_ai_weak else f"{raw_name}を切ってサラダを完成させましょう"
                yield self._advice(msg, "action")
            # (d) まな板上に該当の生食材がある（切り途中含む）→ 切って完成
            if board_item == raw_item:
                msg = f"自分で{raw_name}を切ってサラダを完成させましょう" if self._is_task_ai_weak else f"{raw_name}を切ってサラダを完成させましょう"
                yield self._advice(msg, "action")
            # (e) AI側にカット済みがある
            if ai_need_cut:
                yield self._with_weak_followup(
                    self._advice(f"{need_name}をAIから受け取ってサラダを完成させましょう", "action"),
                    f"自分で{raw_name}を切ってサラダを完成させましょう")
            # (e2) AIが該当食材を担当中（生持ち or カット中）
            ai_on_missing = ai_on_t if missing == Item.TOMATO_CUT else ai_on_l
            if ai_on_missing:
                yield self._with_weak_followup(
                    self._advice(f"{need_name}をAIから受け取ってサラダを完成させましょう", "action"),
                    f"自分で{raw_name}を切ってサラダを完成させましょう")
            # (f) どこにもない → 切って完成
            msg = f"自分で{raw_name}を切ってサラダを完成させましょう" if self._is_task_ai_weak else f"{raw_name}を切ってサラダを完成させましょう"
            yield self._advice(msg, "action")

        # 3. 皿/サラダ所持 → 足りないカット食材を乗せる
        if holding == Item.PLATE:
            if has_cut_t:
                yield self._advice("カットトマトを皿に乗せましょう", "action")
            if has_cut_l:
                yield self._advice("カットレタスを皿に乗せましょう", "action")
            if ai_has_cut_t:
                yield self._with_weak_followup(
                    self._advice("カットトマトをAIから受け取りましょう", "action"),
                    "自分でトマトを切りましょう")
            if ai_has_cut_l:
                yield self._with_weak_followup(
                    self._advice("カットレタスをAIから受け取りましょう", "action"),
                    "自分でレタスを切りましょう")

        if holding == Item.SALAD:
            need_t = Item.TOMATO_CUT not in salad_contents
            need_l = Item.LETTUCE_CUT not in salad_contents
            if need_t and has_cut_t:
                yield self._advice("カットトマトを皿に乗せてサラダを完成させましょう", "action")
            if need_l and has_cut_l:
                yield self._advice("カットレタスを皿に乗せてサラダを完成させましょう", "action")
            if need_t and ai_has_cut_t:
                yield self._with_weak_followup(
                    self._advice("カットトマトをAIから受け取りましょう", "action"),
                    "自分でトマトを切りましょう")
            if need_l and ai_has_cut_l:
                yield self._with_weak_followup(
                    self._advice("カットレタスをAIから受け取りましょう", "action"),
                    "自分でレタスを切りましょう")

        # カット済み食材を持っている → 皿に乗せる
        if holding in (Item.TOMATO_CUT, Item.LETTUCE_CUT):
            name = "カットトマト" if holding == Item.TOMATO_CUT else "カットレタス"
            yield self._advice(f"{name}を皿に乗せましょう", "action")

        # AI から受け取る助言: 皿もサラダも持っていなければ、先に皿を用意するよう促す
        # （皿・サラダを持っているときは上の 3. で「受け取りましょう」だけを出す）
        if holding in (Item.PLATE, Item.SALAD):
            receive_t = "カットトマトをAIから受け取りましょう"
            receive_l = "カットレタスをAIから受け取りましょう"
        else:
            receive_t = "皿を用意してカットトマトをAIから受け取りましょう"
            receive_l = "皿を用意してカットレタスをAIから受け取りましょう"

        # 3. カット済みが存在 → 盛り付け優先（生食材を持っていても）
        if has_cut_t:
            yield self._advice("カットトマトを皿に乗せましょう", "action")
        if has_cut_l:
            yield self._advice("カットレタスを皿に乗せましょう", "action")
        if ai_has_cut_t:
            yield self._with_weak_followup(
                self._advice(receive_t, "action"),
                "自分でトマトを切りましょう")
        if ai_has_cut_l:
            yield self._with_weak_followup(
                self._advice(receive_l, "action"),
                "自分でレタスを切りましょう")

        # 4. 生の食材を持っている → 切る
        if holding == Item.TOMATO:
            yield self._advice("トマトを切りましょう", "action")
        if holding == Item.LETTUCE:
            yield self._advice("レタスを切りましょう", "action")

        # 5. まな板上に生食材がある → 切り続ける
        if board_item == Item.TOMATO:
            yield self._advice("トマトを切りましょう", "action")
        if board_item == Item.LETTUCE:
            yield self._advice("レタスを切りましょう", "action")

        # 6. 両方確保済みだが未カット → どちらを切るか提案
        if covered_t and covered_l:
            if ai_on_t:
                yield self._with_weak_followup(
                    self._advice("AIにトマトを任せて、レタスを切りましょう", "action"),
                    "自分でレタスを切りましょう")
            if ai_on_l:
                yield self._with_weak_followup(
                    self._advice("AIにレタスを任せて、トマトを切りましょう", "action"),
                    "自分でトマトを切りましょう")
            yield self._advice("トマトを切りましょう", "action")

        # 7. 食材担当の提案（AI分担考慮）
        need_t = not covered_t
        need_l = not covered_l

        # AIが片方を担当中、もう片方は確保済み
        if ai_on_t and not need_l:
            yield self._with_weak_followup(
                self._advice(receive_t, "action"),
                "自分でトマトを切りましょう")
        if ai_on_l and not need_t:
            yield self._with_weak_followup(
                self._advice(receive_l, "action"),
                "自分でレタスを切りましょう")

        # AIが片方を担当中、もう片方がまだ → 人間が切る
        if ai_on_t and need_l:
            yield self._with_weak_followup(
                self._advice("AIにトマトを任せて、レタスを切りましょう", "action"),
                "自分でレタスを切りましょう")
        if ai_on_l and need_t:
            yield self._with_weak_followup(
                self._advice("AIにレタスを任せて、トマトを切りましょう", "action"),
                "自分でトマトを切りましょう")

        if need_t:
            yield self._advice("トマトを切りましょう", "action")
        if need_l:
            yield self._advice("レタスを切りましょう", "action")

        # フォールバック
        yield self._advice("", "info")

    # ------------------------------------------------------------------
    # ヘルパー
    # ------------------------------------------------------------------

    @staticmethod
    def _advice(text: str, advice_type: str) -> Dict[str, Any]:
        if text:
            text = text.rstrip("。！!") + "！"
        return {"advice": text, "type": advice_type}

    @staticmethod
    def _is_ingredient_covered(state: GameState) -> Tuple[bool, bool]:
        """トマト・レタスが既に確保済みか（全盤面 + 所持品 + 切り途中）"""
        has_t = False
        has_l = False

        # 盤面上のカット済み・生材料・サラダ内を全スキャン
        for key, item in state.station_items.items():
            if item in (Item.TOMATO_CUT, Item.TOMATO):
                has_t = True
            elif item in (Item.LETTUCE_CUT, Item.LETTUCE):
                has_l = True
            elif item == Item.SALAD:
                contents = state.station_salad_contents.get(key, [])
                if Item.TOMATO_CUT in (contents or []):
                    has_t = True
                if Item.LETTUCE_CUT in (contents or []):
                    has_l = True

        # プレイヤー所持品
        for h in (state.human_holding, state.agent_holding):
            if h in (Item.TOMATO, Item.TOMATO_CUT):
                has_t = True
            elif h in (Item.LETTUCE, Item.LETTUCE_CUT):
                has_l = True
            elif h == Item.SALAD:
                pass  # サラダ内容は別途チェック

        # プレイヤーが持つサラダの中身
        for contents in (state.human_salad_contents,
                         state.agent_salad_contents):
            if contents:
                if Item.TOMATO_CUT in contents:
                    has_t = True
                if Item.LETTUCE_CUT in contents:
                    has_l = True

        return has_t, has_l

    @staticmethod
    def _get_human_board_item(
        state: GameState, reachable: Set,
    ) -> Optional[str]:
        """人間の到達可能なまな板上の生食材を返す（切り途中を含む）"""
        for key, item in state.station_items.items():
            if item not in (Item.TOMATO, Item.LETTUCE):
                continue
            x, y = map(int, key.split(","))
            if state.map[y][x] != Tile.CUTTING_BOARD:
                continue
            if is_station_reachable(state, (x, y), reachable):
                return item
        return None

    @staticmethod
    def _scan_reachable_cut_items(
        state: GameState, reachable: Set,
    ) -> Tuple[bool, bool]:
        """人間が到達可能なカット済みトマト・レタスの有無"""
        has_t = False
        has_l = False
        for key, item in state.station_items.items():
            if item == Item.TOMATO_CUT:
                x, y = map(int, key.split(","))
                if is_station_reachable(state, (x, y), reachable):
                    has_t = True
            elif item == Item.LETTUCE_CUT:
                x, y = map(int, key.split(","))
                if is_station_reachable(state, (x, y), reachable):
                    has_l = True
        return has_t, has_l

    @staticmethod
    def _scan_ai_side_cut_items(
        state: GameState, human_reachable: Set,
    ) -> Tuple[bool, bool]:
        """AI側にあるカット済み食材（AIの持ち物 + 人間が届かないステーション）"""
        has_t = state.agent_holding == Item.TOMATO_CUT
        has_l = state.agent_holding == Item.LETTUCE_CUT
        for key, item in state.station_items.items():
            if item == Item.TOMATO_CUT:
                x, y = map(int, key.split(","))
                if not is_station_reachable(state, (x, y), human_reachable):
                    has_t = True
            elif item == Item.LETTUCE_CUT:
                x, y = map(int, key.split(","))
                if not is_station_reachable(state, (x, y), human_reachable):
                    has_l = True
        return has_t, has_l

    def _detect_ai_ingredient(self, state: GameState) -> Tuple[bool, bool]:
        """AIが担当中の食材を特定する (on_tomato, on_lettuce)"""
        ai_task = self.agent_ai._committed_task
        ai_holding = state.agent_holding
        on_t = False
        on_l = False

        # 持ち物から
        if ai_holding in (Item.TOMATO, Item.TOMATO_CUT):
            on_t = True
        elif ai_holding in (Item.LETTUCE, Item.LETTUCE_CUT):
            on_l = True

        # タスクターゲットから
        if ai_task:
            t_type, t_target = ai_task
            if t_type in ("get_ingredient", "place_on_board", "cut",
                           "pickup_from_counter"):
                if t_target == Tile.TOMATO_CRATE:
                    on_t = True
                elif t_target == Tile.LETTUCE_CRATE:
                    on_l = True
                elif isinstance(t_target, tuple):
                    key = f"{t_target[0]},{t_target[1]}"
                    item_on = state.station_items.get(key)
                    if item_on == Item.TOMATO:
                        on_t = True
                    elif item_on == Item.LETTUCE:
                        on_l = True

        return on_t, on_l

    @staticmethod
    def _find_incomplete_salad(
        state: GameState, reachable: Set,
    ) -> Optional[str]:
        """盤面全体・プレイヤー持ち物から不完全サラダ（あと1食材で完成）を探し、
        足りない食材名を返す ('tomato_cut' or 'lettuce_cut')。なければ None。"""

        def _check_contents(contents):
            if not contents:
                return None
            has_t = Item.TOMATO_CUT in contents
            has_l = Item.LETTUCE_CUT in contents
            if has_t and not has_l:
                return Item.LETTUCE_CUT
            if has_l and not has_t:
                return Item.TOMATO_CUT
            return None

        # 盤面全体のステーション（AI側含む）
        for key, item in state.station_items.items():
            if item != Item.SALAD:
                continue
            contents = state.station_salad_contents.get(key, [])
            result = _check_contents(contents)
            if result:
                return result

        # プレイヤーの持ち物
        for holding, salad_contents in [
            (state.human_holding, state.human_salad_contents),
            (state.agent_holding, state.agent_salad_contents),
        ]:
            if holding == Item.SALAD:
                result = _check_contents(salad_contents)
                if result:
                    return result

        return None

    @staticmethod
    def _has_completed_salad(
        state: GameState, reachable: Set,
    ) -> bool:
        """到達可能範囲に完成サラダがあるか"""
        for key, item in state.station_items.items():
            if item != Item.SALAD:
                continue
            x, y = map(int, key.split(","))
            if not is_station_reachable(state, (x, y), reachable):
                continue
            contents = state.station_salad_contents.get(key, [])
            if (contents
                    and Item.TOMATO_CUT in contents
                    and Item.LETTUCE_CUT in contents):
                return True
        return False


# ====== ゲーム状態からアドバイスを生成 ======

def get_observer_advice(observer: ObserverAI,
                        game_state_dict: Dict[str, Any]) -> Dict[str, Any]:
    """ゲーム状態辞書から、指定した ObserverAI のアドバイスを生成"""
    return observer.generate_advice(build_game_state(game_state_dict))
