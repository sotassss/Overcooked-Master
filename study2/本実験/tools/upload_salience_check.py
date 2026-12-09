"""予備実験（SalienceCheck）のローカルの記録を Supabase の s2_salience_check に送る。

サーバーを Supabase なしで動かしていたときに SalienceCheck/answer/ にだけ残った記録を、
あとから DB に入れるためのもの。サーバーが保存するときと同じ形（server/db.py の
salience_check_row）で 1 ファイル 1 行にする。

使い方（study2/本実験 で実行）:
    python tools/upload_salience_check.py                 # 一覧を見るだけ（送らない）
    python tools/upload_salience_check.py --upload        # まだ DB にないものを送る
    python tools/upload_salience_check.py --upload sc_p3_*.json   # ファイルを絞る

接続先とキーは server/.env（または環境変数）の SUPABASE_URL・SUPABASE_SECRET_KEY。
同じ記録を二重に入れないよう、DB にある raw の saved_at と同じものは送らない。
"""

import argparse
import fnmatch
import json
import sys
from pathlib import Path

import httpx

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent / "server"))
import db  # noqa: E402  （.env の読み込みもここで行われる）

ANSWER_DIR = HERE.parent.parent / "SalienceCheck" / "answer"


def existing_saved_at() -> set:
    """DB に既にある記録の saved_at（ローカル保存時刻）の集合"""
    resp = httpx.get(
        f"{db.SUPABASE_URL}/rest/v1/{db.SALIENCE_CHECK_TABLE}",
        headers=db._headers(),
        params={"select": "saved_at:raw->>saved_at"},
        timeout=30.0,
    )
    resp.raise_for_status()
    return {r["saved_at"] for r in resp.json() if r.get("saved_at")}


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("patterns", nargs="*", default=["sc_*.json"],
                    help="送るファイル名のパターン（既定: sc_*.json）")
    ap.add_argument("--upload", action="store_true", help="実際に送る（付けなければ一覧だけ）")
    args = ap.parse_args()

    files = sorted(p for p in ANSWER_DIR.glob("*.json")
                   if any(fnmatch.fnmatch(p.name, pat) for pat in args.patterns))
    if not files:
        print(f"対象のファイルがありません: {ANSWER_DIR}")
        return 1

    if not db.is_enabled():
        print("SUPABASE_URL / SUPABASE_SECRET_KEY が未設定です（server/.env か環境変数に設定）。")
        if args.upload:
            return 1
        known = set()
    else:
        known = existing_saved_at()

    to_send = []
    print(f"{'ファイル':45s} {'ID':>3s} {'試行':>4s} {'Sal':5s} {'能力':>4s} {'回答':22s} 状態")
    for p in files:
        data = json.loads(p.read_text(encoding="utf-8"))
        row = db.salience_check_row(data)
        state = "DB にあり" if data.get("saved_at") in known else "未送信"
        if "condition" not in data or not data.get("answers"):
            state += "（旧形式・回答なし）"
        print(f"{p.name:45s} {str(row['participant_id']):>3s} {str(row['trial']):>4s} "
              f"{str(row['salience']):5s} {str(row['condition']):>4s} "
              f"{json.dumps(row['answers'], ensure_ascii=False)[:22]:22s} {state}")
        if data.get("saved_at") not in known:
            to_send.append((p, row))

    if not args.upload:
        print(f"\n未送信 {len(to_send)} 件。送るときは --upload を付けて実行してください。")
        return 0

    ok = 0
    for p, row in to_send:
        err = httpx.post(f"{db.SUPABASE_URL}/rest/v1/{db.SALIENCE_CHECK_TABLE}",
                         headers=db._headers(), json=row, timeout=30.0)
        if err.status_code in (200, 201, 204):
            ok += 1
        else:
            print(f"失敗: {p.name}: HTTP {err.status_code} {err.text[:200]}")
    print(f"\n{ok} / {len(to_send)} 件を {db.SALIENCE_CHECK_TABLE} に送りました。")
    return 0 if ok == len(to_send) else 1


if __name__ == "__main__":
    sys.exit(main())
