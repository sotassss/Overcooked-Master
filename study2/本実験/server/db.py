"""
Supabase への回答の保存（Study 2）

テーブルの作り方は ../supabase/schema.sql。
サーバーだけが secret キー（または service_role キー）で書き込み、ブラウザーからは直接触らせない。

環境変数
- SUPABASE_URL: プロジェクトの URL（例: https://xxxxx.supabase.co）
- SUPABASE_SECRET_KEY: secret キー（sb_secret_...）または service_role キー
  （互換のため SUPABASE_KEY でも読む）
どちらかが未設定なら Supabase には送らない（ローカルの JSON 保存だけになる）。

ローカルで動かすとき（対面の予備実験など）は、このフォルダーの .env に
  SUPABASE_URL=...
  SUPABASE_SECRET_KEY=...
と書いておけば読み込む（.env は .gitignore 済み。環境変数が既にあればそちらを優先）。
"""

import os
from pathlib import Path
from typing import Any, Dict, Optional

import httpx


def _load_dotenv() -> None:
    """server/.env の KEY=VALUE を環境変数に読み込む（既にある値は上書きしない）"""
    path = Path(__file__).with_name(".env")
    if not path.exists():
        return
    for line in path.read_text(encoding="utf-8-sig").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, val = line.split("=", 1)
        key = key.strip()
        if key.startswith("export "):
            key = key[len("export "):].strip()
        os.environ.setdefault(key, val.strip().strip('"').strip("'"))


_load_dotenv()

SUPABASE_URL = os.environ.get("SUPABASE_URL", "").rstrip("/")
SUPABASE_SECRET_KEY = (os.environ.get("SUPABASE_SECRET_KEY")
                       or os.environ.get("SUPABASE_KEY", ""))

ANSWERS_TABLE = "s2_answers"
SALIENCE_CHECK_TABLE = "s2_salience_check"
INTERVIEW_TABLE = "s2_interview"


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
        if key.startswith(("cpu_q", "obs_q", "pens_", "mc_")):
            iv = _to_int(val)
            answers[key] = iv if iv is not None else val
    return {
        "participant_id": _to_int(data.get("id")),
        "trial": _to_int(data.get("trial")),
        "total_trials": _to_int(data.get("total_trials")),
        "condition": _to_int(data.get("condition")),
        "score": _to_int(data.get("score")),
        "study": data.get("study"),
        "run_mode": data.get("run_mode"),
        # チームメイトAI（CPU）の能力。ブラウザーと condition.json では task_ability という名前
        "teammate_ability": data.get("teammate_ability") or data.get("task_ability"),
        "guide_ability": data.get("guide_ability"),
        "guide_salience": data.get("guide_salience"),
        "session_id": data.get("session_id"),
        "client_timestamp": data.get("timestamp"),
        "answers": answers,
        "raw": data,
    }


def interview_row(data: Dict[str, Any]) -> Dict[str, Any]:
    """最後の自由記述のインタビュー（interview.js が送る形）を s2_interview の 1 行にする"""
    answers = data.get("answers") or {}
    return {
        "participant_id": _to_int(data.get("id")),
        "run_mode": data.get("run_mode"),
        "study": data.get("study"),
        "session_id": data.get("session_id"),
        "client_timestamp": data.get("timestamp"),
        "q1_impression": answers.get("q1_impression"),
        "q2_guide_to_cpu_low": answers.get("q2_guide_to_cpu_low"),
        "q3_guide_to_cpu_high": answers.get("q3_guide_to_cpu_high"),
        "q4_salience": answers.get("q4_salience"),
        "q5_cpu_to_guide": answers.get("q5_cpu_to_guide"),
        "raw": data,
    }


def _level_letter(val: Any) -> Optional[str]:
    """"high" / "medium" / "low" → "H" / "M" / "L"（それ以外は None）"""
    return {"high": "H", "medium": "M", "low": "L"}.get(str(val).lower()) if val else None


def salience_check_row(data: Dict[str, Any]) -> Dict[str, Any]:
    """SalienceCheck の 1 試行（salience_check.js が送る形）を s2_salience_check の 1 行にする"""
    return {
        "participant_id": _to_int(data.get("participant_id")),
        "trial": _to_int(data.get("trial")),
        "salience": data.get("salience"),
        "trial_order": data.get("order"),
        "condition": _to_int(data.get("condition")),
        # ガイドAI の能力の 2 軸（正確性・挙動）を、条件番号とは別に H / M / L で持つ
        "accuracy": _level_letter(data.get("accuracy_level")),
        "behavior": _level_letter(data.get("behavior_level")),
        "score": _to_int(data.get("score")),
        "advice_count": _to_int(data.get("advice_count")),
        "session_id": data.get("session_id"),
        "answers": data.get("answers") or {},
        "raw": data,
    }
