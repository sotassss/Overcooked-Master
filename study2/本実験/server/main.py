"""
Overcooked Agent Server
WebSocketでゲームと通信し、エージェントのアクションを返す
"""

import json
import os
import traceback
from datetime import datetime, timezone, timedelta

# 日本時間 (UTC+9)
JST = timezone(timedelta(hours=9))
from pathlib import Path
from fastapi import FastAPI, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse, PlainTextResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.base import BaseHTTPMiddleware
import uvicorn

import db
from agent_ai import get_agent_action
from observer_ai import get_observer_advice
from sessions import get_session, session_count

app = FastAPI(title="Overcooked Agent Server")

SERVER_DIR = Path(__file__).parent
PROJECT_ROOT = SERVER_DIR.parent
MAP_DIR = PROJECT_ROOT / "js" / "map"
CONFIG_PATH = SERVER_DIR / "config.json"
CONDITION_PATH = SERVER_DIR / "condition.json"
LATIN_PATH = SERVER_DIR / "laten.json"
ANSWER_DIR = PROJECT_ROOT / "questionnaire" / "answer"
# Salience Check（study2/SalienceCheck）。このサーバーが /salience-check/ で配信する
SALIENCE_CHECK_DIR = PROJECT_ROOT.parent / "SalienceCheck"
SALIENCE_CHECK_ANSWER_DIR = SALIENCE_CHECK_DIR / "answer"

# 静的ファイルのキャッシュ無効化
class NoCacheMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        if request.url.path.endswith(('.js', '.css', '.html')):
            response.headers["Cache-Control"] = "no-cache, no-store, must-revalidate"
        return response

app.add_middleware(NoCacheMiddleware)

# CORS設定（ブラウザからのアクセスを許可）
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def _safe_name_part(val) -> str:
    """ファイル名に使う値から、英数字・-・_ 以外を取り除く（パスの書き換えを防ぐ）"""
    text = "".join(c for c in str(val) if c.isascii() and (c.isalnum() or c in "-_"))
    return text[:32] or "x"


def load_config():
    with open(CONFIG_PATH, encoding="utf-8") as f:
        return json.load(f)


@app.get("/healthz")
async def healthz():
    """死活確認（Render のヘルスチェック用）"""
    return {"status": "ok", "sessions": session_count(), "db": db.is_enabled()}


@app.get("/config")
async def get_config():
    return load_config()


@app.get("/conditions")
async def get_conditions():
    """condition.json の全条件リストを返す"""
    with open(CONDITION_PATH, encoding="utf-8") as f:
        return json.load(f)


@app.post("/condition")
async def set_condition(data: dict):
    """条件番号を受け取り、そのセッション（参加者）の Task AI・ガイドAI に反映する。

    body: {"condition": 条件ID, "session": セッションID, "candidates": 省略可（true で助言の候補も返す）}
    config.json は全参加者で共有しているので書き換えない。
    """
    cond_id = data.get("condition")
    if cond_id is None:
        return {"status": "error", "message": "condition is required"}

    with open(CONDITION_PATH, encoding="utf-8") as f:
        conditions = json.load(f)

    target = None
    for c in conditions["conditions"]:
        if c["id"] == cond_id:
            target = c
            break

    if target is None:
        return {"status": "error", "message": f"condition {cond_id} not found"}

    session = get_session(data.get("session"))
    config = session.apply_condition(target)
    # 過剰更新（ガイドAI 能力 低）のために、助言の候補も返す。
    # 本実験はつねに返す（js/guide_ability.js が使う）。予備実験（SalienceCheck）は candidates: true で頼む
    session.observer.include_candidates = bool(data.get("candidates")) or "guide_ability" in target

    print(f"[Server] session={session.session_id} 条件 {cond_id} ({target['label']}) に切替 "
          f"(guide_ability={target.get('guide_ability')}, salience={target.get('salience')})")
    return {"status": "ok", "condition": cond_id, "label": target["label"]}


@app.get("/latin/{participant_id}")
async def get_latin_order(participant_id: int):
    """参加者IDから Williams Design（8×8）に基づく条件順序を返す。

    Study 2 本実験は 2×2×2（Task AI 能力 × ガイドAI 能力 × ガイドAI サリエンス）の 8 試行。
    ウォームアップ・ベースライン（アドバイスなし）は行わない。
    """
    with open(LATIN_PATH, encoding="utf-8") as f:
        latin = json.load(f)

    # ID → 行番号（1〜行数に循環）
    n_rows = len(latin["square"])
    row_key = str((participant_id - 1) % n_rows + 1)
    latin_order = latin["square"][row_key]

    with open(CONDITION_PATH, encoding="utf-8") as f:
        conditions = json.load(f)
    cond_map = {c["id"]: c for c in conditions["conditions"]}

    trials = []
    for i, cid in enumerate(latin_order):
        c = cond_map.get(cid, {})
        trials.append({
            "trial": i,
            "condition": cid,
            "code": c.get("code", ""),
            "label": c.get("label", ""),
            "has_observer": c.get("has_observer", True),
            "task_ability": c.get("task_ability"),
            "guide_ability": c.get("guide_ability"),
            "salience": c.get("salience"),
        })

    return {"participant_id": participant_id, "row": int(row_key), "trials": trials}


@app.get("/map")
async def get_map():
    """config.jsonで指定されたマップファイルの内容を返す"""
    config = load_config()
    map_name = config.get("map", "default")
    map_path = MAP_DIR / f"{map_name}.txt"
    if not map_path.exists():
        map_path = MAP_DIR / "default.txt"
    return PlainTextResponse(map_path.read_text())


@app.get("/map/{map_name}")
async def get_map_by_name(map_name: str):
    """指定された名前のマップファイルの内容を返す"""
    map_path = MAP_DIR / f"{map_name}.txt"
    if not map_path.exists():
        map_path = MAP_DIR / "default.txt"
    return PlainTextResponse(map_path.read_text())


@app.post("/questionnaire")
async def save_questionnaire(data: dict):
    """アンケート回答をJSONファイルとして保存し、Supabase にも送信"""
    # ローカル JSON 保存
    ANSWER_DIR.mkdir(parents=True, exist_ok=True)
    timestamp = datetime.now(JST).strftime("%Y%m%d_%H%M%S")

    # ファイル名に参加者ID・条件番号・試行番号を含める
    pid = data.get("id")
    cond = data.get("condition")
    trial = data.get("trial")  # クライアント側で既に1始まり
    if pid is not None and cond is not None and trial is not None:
        file_name = (f"ans_p{_safe_name_part(pid)}_c{_safe_name_part(cond)}"
                     f"_t{_safe_name_part(trial)}_{timestamp}.json")
    elif pid is not None:
        file_name = f"ans_p{_safe_name_part(pid)}_{timestamp}.json"
    else:
        file_name = f"ans_{timestamp}.json"

    # Study 2: どの研究のデータかを残す。条件（Task AI 能力・ガイドAI 能力・サリエンス）は
    # クライアントが送らなくても condition.json から埋める
    _cfg = load_config()
    data.setdefault("study", _cfg.get("study", "study2"))
    with open(CONDITION_PATH, encoding="utf-8") as f:
        _cond = {c["id"]: c for c in json.load(f)["conditions"]}.get(db._to_int(cond), {})
    data.setdefault("task_ability", _cond.get("task_ability"))
    data.setdefault("teammate_ability", data.get("task_ability"))
    data.setdefault("guide_ability", _cond.get("guide_ability"))
    data.setdefault("guide_salience", _cond.get("salience") or _cfg.get("guide_salience", "high"))

    file_path = ANSWER_DIR / file_name
    with open(file_path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    print(f"アンケート回答を保存: {file_path}")

    # Supabase へ送信（URL・キー設定時のみ）
    if not db.is_enabled():
        return {"status": "ok", "file": file_name, "db": "skipped"}

    error = await db.insert(db.ANSWERS_TABLE, db.answer_row(data))
    if error:
        # オンラインではサーバーのディスクが消えるので、DB に入らなければ失敗として返し、
        # 参加者にもう一度送ってもらう
        print(f"[Supabase] 送信エラー ({db.ANSWERS_TABLE}): {error}")
        return JSONResponse(status_code=502, content={"status": "error", "db": "error"})
    print(f"[Supabase] 保存しました ({db.ANSWERS_TABLE}): participant={pid} trial={trial}")
    return {"status": "ok", "file": file_name, "db": "ok"}


@app.post("/interview")
async def save_interview(data: dict):
    """最後の自由記述のインタビュー（questionnaire/interview.js）を保存する。

    questionnaire/answer/ に JSON で保存し、Supabase の設定があれば s2_interview にも入れる。
    """
    ANSWER_DIR.mkdir(parents=True, exist_ok=True)
    timestamp = datetime.now(JST).strftime("%Y%m%d_%H%M%S")
    pid = _safe_name_part(data.get("id", "x"))
    data.setdefault("study", load_config().get("study", "study2"))
    file_path = ANSWER_DIR / f"interview_p{pid}_{timestamp}.json"
    with open(file_path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    print(f"インタビューの回答を保存: {file_path}")

    if not db.is_enabled():
        return {"status": "ok", "file": file_path.name, "db": "skipped"}
    error = await db.insert(db.INTERVIEW_TABLE, db.interview_row(data))
    if error:
        print(f"[Supabase] 送信エラー ({db.INTERVIEW_TABLE}): {error}")
        return JSONResponse(status_code=502, content={"status": "error", "db": "error"})
    return {"status": "ok", "file": file_path.name, "db": "ok"}


@app.post("/salience-check/answer")
async def save_salience_check_answer(data: dict):
    """Salience Check の 1 試行分（スコア・アドバイスの記録・回答）を JSON で保存する。

    SalienceCheck/answer/ に JSON で保存し、Supabase の設定があれば
    本実験とは別のテーブル（s2_salience_check）にも入れる。
    """
    SALIENCE_CHECK_ANSWER_DIR.mkdir(parents=True, exist_ok=True)
    timestamp = datetime.now(JST).strftime("%Y%m%d_%H%M%S")
    pid = _safe_name_part(data.get("participant_id", "x"))
    trial = _safe_name_part(data.get("trial", "x"))
    salience = _safe_name_part(data.get("salience", "x"))
    data["saved_at"] = datetime.now(JST).isoformat()
    file_path = SALIENCE_CHECK_ANSWER_DIR / f"sc_p{pid}_t{trial}_{salience}_{timestamp}.json"
    with open(file_path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    print(f"Salience Check の回答を保存: {file_path}")

    if not db.is_enabled():
        return {"status": "ok", "file": file_path.name, "db": "skipped"}
    error = await db.insert(db.SALIENCE_CHECK_TABLE, db.salience_check_row(data))
    if error:
        print(f"[Supabase] 送信エラー ({db.SALIENCE_CHECK_TABLE}): {error}")
        return JSONResponse(status_code=502, content={"status": "error", "db": "error"})
    return {"status": "ok", "file": file_path.name, "db": "ok"}


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    session = get_session(websocket.query_params.get("session"))
    print(f"Client connected (session={session.session_id})")

    try:
        while True:
            # ゲーム状態を受信
            data = await websocket.receive_text()
            game_state = json.loads(data)

            # エージェントのアクションを計算
            try:
                session.touch()
                action = get_agent_action(session.agent, game_state)
            except Exception as e:
                print(f"[AgentAI] Error: {e}")
                traceback.print_exc()
                action = {"action": "wait"}

            # アクションを送信
            await websocket.send_text(json.dumps(action))

    except WebSocketDisconnect:
        print("Client disconnected")
    except Exception as e:
        print(f"Error: {e}")
        traceback.print_exc()


@app.websocket("/ws/observer")
async def observer_websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    session = get_session(websocket.query_params.get("session"))
    print(f"Observer client connected (session={session.session_id})")

    try:
        while True:
            data = await websocket.receive_text()
            game_state = json.loads(data)

            try:
                session.touch()
                advice = get_observer_advice(session.observer, game_state)
            except Exception as e:
                print(f"[ObserverAI] Error: {e}")
                traceback.print_exc()
                advice = {"advice": "", "type": "info"}

            await websocket.send_text(json.dumps(advice))

    except WebSocketDisconnect:
        print("Observer client disconnected")
    except Exception as e:
        print(f"Observer error: {e}")
        traceback.print_exc()


if SALIENCE_CHECK_DIR.is_dir():
    @app.get("/salience-check", include_in_schema=False)
    async def salience_check_redirect():
        return RedirectResponse("/salience-check/")

    app.mount("/salience-check", StaticFiles(directory=str(SALIENCE_CHECK_DIR), html=True), name="salience_check")
app.mount("/", StaticFiles(directory=str(PROJECT_ROOT), html=True), name="static")

if __name__ == "__main__":
    port = int(os.environ.get("PORT", 8765))
    print(f"Starting Overcooked Agent Server on http://0.0.0.0:{port}")
    # Render（本番）では自動リロードを切る。ローカルでは保存したら再起動する
    reload = not os.environ.get("RENDER")
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=reload)
