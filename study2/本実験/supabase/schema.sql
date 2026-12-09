-- Study 2 の回答を保存するテーブル
-- Supabase ダッシュボードの SQL Editor に貼り付けて、1 回だけ実行する。
--
-- 書き込むのはサーバー（server/db.py）だけで、secret キー（または service_role キー）を使う。
-- RLS を有効にしてポリシーを作らないので、ブラウザー用の公開キー（publishable / anon）からは
-- 読むことも書くこともできない。

-- ============================================================
-- 本実験: 1 試行ごとのアンケート回答（questionnaire.js が送る内容）
-- ============================================================
create table if not exists public.s2_answers (
    id               bigint generated always as identity primary key,
    received_at      timestamptz not null default now(),   -- サーバーが受け取った時刻
    participant_id   integer,
    trial            integer,        -- 1 始まり
    total_trials     integer,
    condition        integer,        -- db_condition（Study 1 の条件番号に合わせた値）
    score            integer,
    has_observer     boolean,
    study            text,           -- "study2"
    guide_salience   text,           -- "high"
    session_id       text,           -- ブラウザーのタブごとの ID（js/config.js の SESSION_ID）
    client_timestamp text,           -- ブラウザー側で送信した時刻（ISO 8601）
    answers          jsonb not null default '{}'::jsonb,   -- cpu_q1〜12, obs_q1〜12, pens_*
    raw              jsonb not null                        -- 届いた内容そのまま
);

create index if not exists s2_answers_participant_idx
    on public.s2_answers (participant_id, trial);

alter table public.s2_answers enable row level security;

-- ============================================================
-- 予備実験（SalienceCheck）: 1 試行ごとの回答と記録（salience_check.js が送る内容）
-- ============================================================
create table if not exists public.s2_salience_check (
    id               bigint generated always as identity primary key,
    received_at      timestamptz not null default now(),
    participant_id   integer,
    trial            integer,        -- 1 始まり
    salience         text,           -- "high" / "low"
    trial_order      text,           -- 能力条件の順番 / その順の Salience（例: "R2/LHHLHHLLH"）
    condition        integer,        -- 能力条件 1〜9（pilot_design.js の ABILITY）
    accuracy         text,           -- ガイドAI の正確性: "H"（100%）/ "M"（80%）/ "L"（60%）
    behavior         text,           -- ガイドAI の挙動（欠落・過剰更新）: "H"（0%）/ "M"（10%）/ "L"（20%）
    score            integer,
    advice_count     integer,
    session_id       text,
    answers          jsonb not null default '{}'::jsonb,   -- 試行ごとの質問の回答（guide_ability・guide_attention: 1〜7）
    raw              jsonb not null                        -- 助言の提示記録・視線計測との同期用の記録などを含む全体
);

create index if not exists s2_salience_check_participant_idx
    on public.s2_salience_check (participant_id, trial);

alter table public.s2_salience_check enable row level security;

-- 既にテーブルがあるプロジェクト向け: 正確性・挙動の列を足し、入っている行は raw から埋める
-- （何度実行してもよい）
alter table public.s2_salience_check
    add column if not exists accuracy text,
    add column if not exists behavior text;

update public.s2_salience_check
set accuracy = upper(left(raw ->> 'accuracy_level', 1)),
    behavior = upper(left(raw ->> 'behavior_level', 1))
where accuracy is null
  and raw ? 'accuracy_level';

notify pgrst, 'reload schema';

-- ============================================================
-- 分析用ビュー: 本実験の回答を 1 項目 1 列に展開する
-- （Table Editor や CSV 出力で見やすくするため。サーバーからは使わない）
-- ============================================================
create or replace view public.s2_answers_flat
with (security_invoker = true) as
select
    a.id,
    a.received_at,
    a.participant_id,
    a.trial,
    a.condition,
    a.score,
    a.has_observer,
    a.session_id,
    (a.answers ->> 'cpu_q1')::int  as cpu_q1,
    (a.answers ->> 'cpu_q2')::int  as cpu_q2,
    (a.answers ->> 'cpu_q3')::int  as cpu_q3,
    (a.answers ->> 'cpu_q4')::int  as cpu_q4,
    (a.answers ->> 'cpu_q5')::int  as cpu_q5,
    (a.answers ->> 'cpu_q6')::int  as cpu_q6,
    (a.answers ->> 'cpu_q7')::int  as cpu_q7,
    (a.answers ->> 'cpu_q8')::int  as cpu_q8,
    (a.answers ->> 'cpu_q9')::int  as cpu_q9,
    (a.answers ->> 'cpu_q10')::int as cpu_q10,
    (a.answers ->> 'cpu_q11')::int as cpu_q11,
    (a.answers ->> 'cpu_q12')::int as cpu_q12,
    (a.answers ->> 'obs_q1')::int  as obs_q1,
    (a.answers ->> 'obs_q2')::int  as obs_q2,
    (a.answers ->> 'obs_q3')::int  as obs_q3,
    (a.answers ->> 'obs_q4')::int  as obs_q4,
    (a.answers ->> 'obs_q5')::int  as obs_q5,
    (a.answers ->> 'obs_q6')::int  as obs_q6,
    (a.answers ->> 'obs_q7')::int  as obs_q7,
    (a.answers ->> 'obs_q8')::int  as obs_q8,
    (a.answers ->> 'obs_q9')::int  as obs_q9,
    (a.answers ->> 'obs_q10')::int as obs_q10,
    (a.answers ->> 'obs_q11')::int as obs_q11,
    (a.answers ->> 'obs_q12')::int as obs_q12,
    a.answers - array[
        'cpu_q1','cpu_q2','cpu_q3','cpu_q4','cpu_q5','cpu_q6',
        'cpu_q7','cpu_q8','cpu_q9','cpu_q10','cpu_q11','cpu_q12',
        'obs_q1','obs_q2','obs_q3','obs_q4','obs_q5','obs_q6',
        'obs_q7','obs_q8','obs_q9','obs_q10','obs_q11','obs_q12'
    ] as pens                                              -- PENS の回答（pens_*）
from public.s2_answers a;

-- ============================================================
-- 権限
-- ============================================================
-- サーバー（secret / service_role キー）には書き込みと読み出しを許す。
-- プロジェクト作成時の「Grant API access to new tables automatically」がオフでも動くよう、明示的に付ける
grant usage on schema public to service_role;
grant select, insert on public.s2_answers, public.s2_salience_check to service_role;
grant select on public.s2_answers_flat to service_role;

-- 公開キー（anon / authenticated）からは、テーブルもビューも触れないようにする
revoke all on public.s2_answers, public.s2_salience_check, public.s2_answers_flat
    from anon, authenticated;
