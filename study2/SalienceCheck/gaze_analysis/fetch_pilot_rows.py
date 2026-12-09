"""予備実験の試行記録（s2_salience_check の raw を含む全列）を Supabase から取り出して JSON に保存する

使い方（study2/本実験/server で実行。server/.env の設定を使う）:
    python ../../SalienceCheck/gaze_analysis/fetch_pilot_rows.py . <出力フォルダー>/pilot_rows.json

id 1〜9 は動作確認のテスト行なので除く。出力には参加者の記録が入るので、リポジトリーには置かない。
"""
import sys, json
import httpx

sys.path.insert(0, sys.argv[1])
import db  # noqa: E402

r = httpx.get(f"{db.SUPABASE_URL}/rest/v1/s2_salience_check", headers=db._headers(),
              params={"select": "id,participant_id,trial,salience,condition,raw", "id": "gte.10", "order": "id"},
              timeout=60)
r.raise_for_status()
rows = r.json()
json.dump(rows, open(sys.argv[2], "w", encoding="utf-8"), ensure_ascii=False)
print(len(rows), "rows")
