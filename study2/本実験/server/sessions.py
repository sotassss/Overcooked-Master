"""
参加者ごとのセッション管理

オンライン実験で複数の参加者が同時にプレイしても条件や AI の状態が混ざらないよう、
ブラウザーのタブごとに Task AI・ガイドAI（Observer AI）・条件を 1 組ずつ持つ。
セッション ID はクライアント（js/config.js の SESSION_ID）が作って送ってくる。

同じ参加者の試行のあいだは同じ AgentAI を使い続け、条件の切替では personality だけを
差し替える（Study 1 でサーバー全体の AgentAI を使い続けていたのと同じ扱い）。
"""

import copy
import time
from typing import Any, Dict, Optional

from agent_ai import AgentAI
from models import load_config
from observer_ai import ObserverAI

# 最後のアクセスからこの秒数が過ぎたセッションは破棄する
SESSION_TTL_SEC = 3 * 60 * 60
# セッション ID として受け付ける最大長（不正な入力でメモリを使わせないため）
MAX_SESSION_ID_LEN = 64
# ID が届かなかったとき（古いクライアント・ローカルの確認用）に使うセッション
DEFAULT_SESSION_ID = "default"


class Session:
    def __init__(self, session_id: str):
        config = load_config()
        self.session_id = session_id
        self.config: Dict[str, Any] = config
        self.condition_id: Optional[int] = None
        self.agent = AgentAI(config)
        self.observer = ObserverAI(
            self.agent,
            accuracy=config.get("observer_accuracy", "high"),
            error_rate=config.get("observer_error_rate", 0.4),
            language=config.get("language", "japanese"),
        )
        self.last_seen = time.time()

    def touch(self) -> None:
        self.last_seen = time.time()

    def apply_condition(self, condition: Dict[str, Any]) -> Dict[str, Any]:
        """condition.json の 1 条件を、このセッションの AI に反映する。

        config.json は書き換えない（全参加者で共有しているため）。
        """
        config = copy.deepcopy(load_config())
        for key, val in condition["personality"].items():
            if key in config["personality"]:
                config["personality"][key]["value"] = val
            else:
                config["personality"][key] = {"value": val}

        obs_acc = condition.get("observer_accuracy", "high")
        config["observer_accuracy"] = obs_acc

        self.config = config
        self.condition_id = condition["id"]

        # AgentAI の personality を差し替え、前の試行の状態（開始時刻など）を消す
        self.agent.reload_personality(config)
        self.agent.reset_trial_state()

        # Observer AI の正確性モード（ベースライン条件 "none" では変えない）
        if obs_acc != "none":
            self.observer.accuracy = obs_acc
        self.observer.error_rate = config.get("observer_error_rate", 0.4)
        self.observer.language = config.get("language", "japanese")
        # 条件切替時にアドバイスのキャッシュをリセット
        self.observer.reset_condition()

        self.touch()
        return config


_sessions: Dict[str, Session] = {}


def normalize_session_id(raw: Any) -> str:
    """クライアントから届いた ID を検査する。使えない値ならデフォルトにする"""
    if not isinstance(raw, str):
        return DEFAULT_SESSION_ID
    sid = raw.strip()
    if not sid or len(sid) > MAX_SESSION_ID_LEN:
        return DEFAULT_SESSION_ID
    if not all(c.isalnum() or c in "-_" for c in sid):
        return DEFAULT_SESSION_ID
    return sid


def get_session(raw_session_id: Any) -> Session:
    """セッションを返す。なければ作る"""
    sid = normalize_session_id(raw_session_id)
    session = _sessions.get(sid)
    if session is None:
        _cleanup()
        session = Session(sid)
        _sessions[sid] = session
        print(f"[Session] 作成: {sid}（現在 {len(_sessions)} 件）")
    session.touch()
    return session


def session_count() -> int:
    return len(_sessions)


def _cleanup() -> None:
    now = time.time()
    expired = [sid for sid, s in _sessions.items()
               if now - s.last_seen > SESSION_TTL_SEC]
    for sid in expired:
        del _sessions[sid]
    if expired:
        print(f"[Session] 期限切れを {len(expired)} 件破棄")
