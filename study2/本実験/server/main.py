"""
Overcooked Agent Server
WebSocketでゲームと通信し、エージェントのアクションを返す
"""

import asyncio
import json
import os
import traceback
from datetime import datetime, timezone, timedelta

# 日本時間 (UTC+9)
JST = timezone(timedelta(hours=9))
from pathlib import Path
from fastapi import FastAPI, Request, WebSocket, WebSocketDisconnect
from fastapi.responses import PlainTextResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from fastapi.middleware.cors import CORSMiddleware
from starlette.middleware.base import BaseHTTPMiddleware
import httpx
import uvicorn

from agent_ai import get_agent_action, agent_ai
from observer_ai import init_observer, get_observer_advice, set_observer_accuracy, set_observer_error_rate, set_observer_language, reset_observer_condition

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
SUPABASE_URL = os.environ.get("SUPABASE_URL", "")
SUPABASE_KEY = os.environ.get("SUPABASE_KEY", "")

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


def load_config():
    with open(CONFIG_PATH, encoding="utf-8") as f:
        return json.load(f)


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
    """条件番号を受け取り、config.json を更新して personality を再読み込み"""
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

    # config.json の personality セクションを上書き
    config = load_config()
    for key, val in target["personality"].items():
        if key in config["personality"]:
            config["personality"][key]["value"] = val
        else:
            config["personality"][key] = {"value": val}

    # observer_accuracy を更新
    obs_acc = target.get("observer_accuracy", "high")
    config["observer_accuracy"] = obs_acc

    with open(CONFIG_PATH, "w", encoding="utf-8") as f:
        json.dump(config, f, ensure_ascii=False, indent=4)

    # AgentAI の personality を再読み込み
    agent_ai.reload_personality()

    # Observer AI の正確性モードを切替（ベースライン条件ではスキップ）
    if obs_acc != "none":
        set_observer_accuracy(obs_acc)

    # Observer AI の間違い率を反映
    error_rate = config.get("observer_error_rate", 0.4)
    set_observer_error_rate(error_rate)

    # Observer AI の条件タイマーリセット（弱AI遷移遅延用）
    reset_observer_condition()

    # Observer AI の言語設定を反映
    language = config.get("language", "japanese")
    set_observer_language(language)

    print(f"[Server] 条件 {cond_id} ({target['label']}) に切替 (observer_accuracy={obs_acc}, error_rate={error_rate})")
    return {"status": "ok", "condition": cond_id, "label": target["label"]}


@app.get("/latin/{participant_id}")
async def get_latin_order(participant_id: int):
    """参加者IDからラテン方格に基づく条件順序を返す。

    Study 2 は 2×2（Task AI 能力 × ガイドAI 正確性）の 4 試行だけ。
    Study 1 にあったウォームアップ（試行0）とベースライン（アドバイスなし 2 試行）は行わない。
    """
    with open(LATIN_PATH, encoding="utf-8") as f:
        latin = json.load(f)

    # ID → 行番号 (1-4 に循環)
    row_key = str((participant_id - 1) % 4 + 1)
    latin_order = latin["square"][row_key]

    # condition.json からラベル・has_observer を取得
    with open(CONDITION_PATH, encoding="utf-8") as f:
        conditions = json.load(f)
    cond_map = {c["id"]: c for c in conditions["conditions"]}

    trials = []
    for i, cid in enumerate(latin_order):
        c = cond_map.get(cid, {})
        trials.append({
            "trial": i,
            "condition": cid,
            "db_condition": c.get("db_condition", cid),
            "label": c.get("label", ""),
            "has_observer": c.get("has_observer", True),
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
        file_name = f"ans_p{pid}_c{cond}_t{trial}_{timestamp}.json"
    elif pid is not None:
        file_name = f"ans_p{pid}_{timestamp}.json"
    else:
        file_name = f"ans_{timestamp}.json"

    # Study 2: どの研究・どのサリエンスで取ったデータかを残す
    _cfg = load_config()
    data.setdefault("study", _cfg.get("study", "study2"))
    data.setdefault("guide_salience", _cfg.get("guide_salience", "high"))

    file_path = ANSWER_DIR / file_name
    with open(file_path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    print(f"アンケート回答を保存: {file_path}")

    # Supabase へ送信（URL・KEY 設定時のみ）
    db_status = "skipped"
    if SUPABASE_URL and SUPABASE_KEY:
        try:
            # 回答は全てint型に変換
            def to_int(val):
                try:
                    return int(val) if val is not None else None
                except (ValueError, TypeError):
                    return val

            ordered_data = {}
            if "id" in data:
                ordered_data["participant_id"] = to_int(data["id"])
            if "score" in data:
                ordered_data["score"] = to_int(data["score"])
            if "trial" in data:
                ordered_data["trial"] = to_int(data["trial"])
            if "condition" in data:
                ordered_data["condition"] = to_int(data["condition"])
            # cpu_q1〜q12 を順番に追加（int変換）
            for i in range(1, 13):
                key = f"cpu_q{i}"
                if key in data:
                    ordered_data[key] = to_int(data[key])
            # obs_q1〜q12 を順番に追加（int変換）
            for i in range(1, 13):
                key = f"obs_q{i}"
                if key in data:
                    ordered_data[key] = to_int(data[key])
            # pens_* を追加（int変換）
            for key, value in data.items():
                if key not in ordered_data and key.startswith("pens_"):
                    ordered_data[key] = to_int(value)
            # その他のメタデータ
            if "has_observer" in data:
                ordered_data["has_observer"] = bool(data["has_observer"])
            if "total_trials" in data:
                ordered_data["total_trials"] = to_int(data["total_trials"])
            if "timestamp" in data:
                ordered_data["created_at"] = data["timestamp"]

            # クライアントから指定されたテーブル名があればそれを使用（2回目以降）
            # なければ新規作成（1回目）
            existing_table = data.get("table_name")
            if existing_table:
                # 既存テーブルに追加
                table_name = existing_table
                print(f"既存テーブルに追加: {table_name}")
                async with httpx.AsyncClient() as client:
                    resp = await client.post(
                        f"{SUPABASE_URL}/rest/v1/{table_name}",
                        headers={
                            "apikey": SUPABASE_KEY,
                            "Authorization": f"Bearer {SUPABASE_KEY}",
                            "Content-Type": "application/json",
                            "Prefer": "return=minimal",
                        },
                        json=ordered_data,
                        timeout=15.0,
                    )
                    print(f"挿入結果: {resp.status_code} - {resp.text}")
            else:
                # 新規テーブル作成（1回目）
                datetime_str = datetime.now(JST).strftime("%Y%m%d_%H%M%S")
                # Study 1 のテーブルと混ざらないよう s2_ を付ける
                table_name = (
                    f"s2_{datetime_str}_id_{pid}" if pid is not None else f"s2_{datetime_str}_anonymous"
                )

                async with httpx.AsyncClient() as client:
                    # 1. RPC を呼び出してテーブルを作成
                    print(f"テーブル作成試行: {table_name}")
                    rpc_resp = await client.post(
                        f"{SUPABASE_URL}/rest/v1/rpc/create_experiment_table",
                        headers={
                            "apikey": SUPABASE_KEY,
                            "Authorization": f"Bearer {SUPABASE_KEY}",
                            "Content-Type": "application/json",
                        },
                        json={"table_name": table_name},
                        timeout=15.0,
                    )
                    print(f"RPC結果: {rpc_resp.status_code} - {rpc_resp.text}")

                    # スキーマキャッシュのリロードを待機 + リトライ
                    insert_headers = {
                        "apikey": SUPABASE_KEY,
                        "Authorization": f"Bearer {SUPABASE_KEY}",
                        "Content-Type": "application/json",
                        "Prefer": "return=minimal",
                    }
                    resp = None
                    for attempt in range(5):
                        await asyncio.sleep(2.0)
                        print(f"データ挿入 (試行{attempt + 1}/5): {table_name}")
                        resp = await client.post(
                            f"{SUPABASE_URL}/rest/v1/{table_name}",
                            headers=insert_headers,
                            json=ordered_data,
                            timeout=15.0,
                        )
                        if resp.status_code != 404:
                            break
                        print(f"スキーマキャッシュ未反映、リトライ...")
                    print(f"挿入結果: {resp.status_code} - {resp.text}")

            print(f"Supabase 送信 ({table_name}): {resp.status_code}")
            db_status = (
                "ok" if resp.status_code in (200, 201) else f"error({resp.status_code})"
            )
        except Exception as e:
            print(f"Supabase 送信エラー: {e}")
            db_status = "error"
            table_name = None

        return {"status": "ok", "file": str(file_path), "db": db_status, "table_name": table_name}

    return {"status": "ok", "file": str(file_path), "db": db_status}


@app.post("/salience-check/answer")
async def save_salience_check_answer(data: dict):
    """Salience Check の 1 試行分（スコア・アドバイスの記録・回答）を JSON で保存する。

    本実験のデータと混ざらないよう、Supabase には送らず SalienceCheck/answer/ にだけ保存する。
    """
    SALIENCE_CHECK_ANSWER_DIR.mkdir(parents=True, exist_ok=True)
    timestamp = datetime.now(JST).strftime("%Y%m%d_%H%M%S")
    pid = data.get("participant_id", "x")
    trial = data.get("trial", "x")
    salience = data.get("salience", "x")
    data["saved_at"] = datetime.now(JST).isoformat()
    file_path = SALIENCE_CHECK_ANSWER_DIR / f"sc_p{pid}_t{trial}_{salience}_{timestamp}.json"
    with open(file_path, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
    print(f"Salience Check の回答を保存: {file_path}")
    return {"status": "ok", "file": file_path.name}


@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    print("Client connected")

    try:
        while True:
            # ゲーム状態を受信
            data = await websocket.receive_text()
            game_state = json.loads(data)

            # エージェントのアクションを計算
            try:
                action = get_agent_action(game_state)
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


# Observer AI 初期化（agent_ai インスタンスを参照）
init_observer(agent_ai)
_startup_config = load_config()
set_observer_error_rate(_startup_config.get("observer_error_rate", 0.4))
set_observer_language(_startup_config.get("language", "japanese"))


@app.websocket("/ws/observer")
async def observer_websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    print("Observer client connected")

    try:
        while True:
            data = await websocket.receive_text()
            game_state = json.loads(data)

            try:
                advice = get_observer_advice(game_state)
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
    uvicorn.run("main:app", host="0.0.0.0", port=port, reload=True)
