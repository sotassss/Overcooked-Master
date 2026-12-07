"""
Supabase への回答の保存（Study 2）

テーブルの作り方は ../supabase/schema.sql。
サーバーだけが secret キー（または service_role キー）で書き込み、ブラウザーからは直接触らせない。

環境変数
- SUPABASE_URL: プロジェクトの URL（例: https://xxxxx.supabase.co）
- SUPABASE_SECRET_KEY: secret キー（sb_secret_...）または service_role キー
  （互換のため SUPABASE_KEY でも読む）
どちらかが未設定なら Supabase には送らない（ローカルの JSON 保存だけになる）。
"""

import os
from typing import Any, Dict, Optional

import httpx

SUPABASE_URL = os.environ.get("SUPABASE_URL", "").rstrip("/")
SUPABASE_SECRET_KEY = (os.environ.get("SUPABASE_SECRET_KEY")
                       or os.environ.get("SUPABASE_KEY", ""))

ANSWERS_TABLE = "s2_answers"
SALIENCE_CHECK_TABLE = "s2_salience_check"


def is_enabled() -> bool:
    return bool(SUPABASE_URL and SUPABASE_SECRET_KEY)


def _headers() -> Dict[str, str]:
    headers = {
        "apikey": SUPABASE_SECRET_KEY,
        "Content-Type": "application/json",
        "Prefer": "return=minimal",
    }
    # 旧形式のキー（JWT）は Authorization ヘッダーも要る。新形式（sb_...）は apikey だけでよい
    if SUPABASE_SECRET_KEY.startswith("eyJ"):
        headers["Authorization"] = f"Bearer {SUPABASE_SECRET_KEY}"
    return headers


async def insert(table: str, row: Dict[str, Any]) -> Optional[str]:
    """1 行追加する。成功なら None、失敗ならエラーの説明を返す"""
    try:
        async with httpx.AsyncClient() as client:
            resp = await client.post(
                f"{SUPABASE_URL}/rest/v1/{table}",
                headers=_headers(),
                json=row,
                timeout=15.0,
            )
    except Exception as e:  # 通信エラー
        return f"{type(e).__name__}: {e}"
    if resp.status_code in (200, 201, 204):
        return None
    return f"HTTP {resp.status_code}: {resp.text[:300]}"


def _to_int(val: Any) -> Optional[int]:
    try:
        return int(val) if val is not None and val != "" else None
    except (ValueError, TypeError):
        return None


def answer_row(data: Dict[str, Any]) -> Dict[str, Any]:
    """本実験のアンケート回答（questionnaire.js が送る形）を s2_answers の 1 行にする"""
    answers = {}
    for key, val in data.items():
        if key.startswith(("cpu_q", "obs_q", "pens_")):
            iv = _to_int(val)
            answers[key] = iv if iv is not None else val
    return {
        "participant_id": _to_int(data.get("id")),
        "trial": _to_int(data.get("trial")),
        "total_trials": _to_int(data.get("total_trials")),
        "condition": _to_int(data.get("condition")),
        "score": _to_int(data.get("score")),
        "has_observer": (bool(data["has_observer"])
                         if "has_observer" in data else None),
        "study": data.get("study"),
        "guide_salience": data.get("guide_salience"),
        "session_id": data.get("session_id"),
        "client_timestamp": data.get("timestamp"),
        "answers": answers,
        "raw": data,
    }


def salience_check_row(data: Dict[str, Any]) -> Dict[str, Any]:
    """SalienceCheck の 1 試行（salience_check.js が送る形）を s2_salience_check の 1 行にする"""
    return {
        "participant_id": _to_int(data.get("participant_id")),
        "trial": _to_int(data.get("trial")),
        "salience": data.get("salience"),
        "trial_order": data.get("order"),
        "condition": _to_int(data.get("condition")),
        "score": _to_int(data.get("score")),
        "advice_count": _to_int(data.get("advice_count")),
        "session_id": data.get("session_id"),
        "answers": data.get("answers") or {},
        "raw": data,
    }
