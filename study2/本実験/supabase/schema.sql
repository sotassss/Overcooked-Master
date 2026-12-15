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
    condition        integer,        -- 条件 1〜8（server/condition.json）
    teammate_ability text,           -- チームメイトAI（CPU）の能力: "high" / "low"
    guide_ability    text,           -- ガイドAI（アドバイスAI）の能力: "high"（予備実験の C1）/ "low"（C9）
    guide_salience   text,           -- ガイドAI（アドバイスAI）のサリエンス: "high" / "low"
    score            integer,
    run_mode         text,           -- "main"（本番用 index.html）/ "check"（チェック用 check.html）。分析では main だけを使う
    study            text,           -- "study2"
    session_id       text,           -- ブラウザーのタブごとの ID（js/config.js の SESSION_ID）
    client_timestamp text,           -- ブラウザー側で送信した時刻（ISO 8601）
    answers          jsonb not null default '{}'::jsonb,   -- cpu_q1〜12, obs_q1〜12, mc_*, pens_*
    raw              jsonb not null                        -- 届いた内容そのまま（ガイドAI の助言の記録 guide_log を含む）
);

-- 既にテーブルがあるプロジェクト向けの手直し（何度実行してもよい。入っているデータは消えない）
-- ビューが列を使っているので、先に外して最後に作り直す
drop view if exists public.s2_answers_flat;

alter table public.s2_answers
    add column if not exists run_mode text,
    add column if not exists guide_ability text,
    add column if not exists guide_salience text;

-- task_ability → teammate_ability に名前を変える（古い名前の列があるときだけ）
do $$
begin
    if exists (select 1 from information_schema.columns
               where table_schema = 'public' and table_name = 's2_answers' and column_name = 'task_ability') then
        if exists (select 1 from information_schema.columns
                   where table_schema = 'public' and table_name = 's2_answers' and column_name = 'teammate_ability') then
            update public.s2_answers set teammate_ability = coalesce(teammate_ability, task_ability);
            alter table public.s2_answers drop column task_ability;
        else
            alter table public.s2_answers rename column task_ability to teammate_ability;
        end if;
    end if;
end $$;
alter table public.s2_answers add column if not exists teammate_ability text;

-- アドバイスAI は全試行にいるので has_observer は要らない
alter table public.s2_answers drop column if exists has_observer;

-- 条件の列が空の行は、届いた内容（raw）から埋める
update public.s2_answers
set teammate_ability = coalesce(teammate_ability, raw ->> 'teammate_ability', raw ->> 'task_ability'),
    guide_ability    = coalesce(guide_ability, raw ->> 'guide_ability'),
    guide_salience   = coalesce(guide_salience, raw ->> 'guide_salience')
where teammate_ability is null or guide_ability is null or guide_salience is null;

-- Table Editor で条件の 3 列（teammate_ability・guide_ability・guide_salience）が condition のすぐ右に
-- 並ぶように、並びが違うときだけテーブルを作り直す（Postgres は列の並びを後から変えられないため）。
-- 中身・id はそのまま写す。何度実行してもよい
do $$
declare
    cols text;
    extra text;
begin
    select string_agg(column_name, ',' order by ordinal_position) into cols
    from information_schema.columns
    where table_schema = 'public' and table_name = 's2_answers';
    -- 知らない列があるときは、その中身を落とさないよう作り直さずに止める
    select string_agg(column_name, ',') into extra
    from information_schema.columns
    where table_schema = 'public' and table_name = 's2_answers'
      and column_name not in ('id','received_at','participant_id','trial','total_trials','condition',
                              'teammate_ability','guide_ability','guide_salience','score','run_mode',
                              'study','session_id','client_timestamp','answers','raw');
    if extra is not null then
        raise exception 's2_answers に想定外の列があります（%）。列の並べ替えをやめました', extra;
    end if;
    if cols is distinct from
       'id,received_at,participant_id,trial,total_trials,condition,teammate_ability,guide_ability,guide_salience,score,run_mode,study,session_id,client_timestamp,answers,raw' then
        create table public.s2_answers_new (
            id               bigint generated always as identity primary key,
            received_at      timestamptz not null default now(),
            participant_id   integer,
            trial            integer,
            total_trials     integer,
            condition        integer,
            teammate_ability text,
            guide_ability    text,
            guide_salience   text,
            score            integer,
            run_mode         text,
            study            text,
            session_id       text,
            client_timestamp text,
            answers          jsonb not null default '{}'::jsonb,
            raw              jsonb not null
        );
        insert into public.s2_answers_new
            (id, received_at, participant_id, trial, total_trials, condition,
             teammate_ability, guide_ability, guide_salience, score, run_mode, study,
             session_id, client_timestamp, answers, raw)
        overriding system value
        select id, received_at, participant_id, trial, total_trials, condition,
               teammate_ability, guide_ability, guide_salience, score, run_mode, study,
               session_id, client_timestamp, answers, raw
        from public.s2_answers;
        drop table public.s2_answers;
        alter table public.s2_answers_new rename to s2_answers;
        alter table public.s2_answers rename constraint s2_answers_new_pkey to s2_answers_pkey;
        -- 次の id が写した行の続きになるようにする
        perform setval(pg_get_serial_sequence('public.s2_answers', 'id'),
                       coalesce((select max(id) from public.s2_answers), 0) + 1, false);
    end if;
end $$;

create index if not exists s2_answers_participant_idx
    on public.s2_answers (participant_id, trial);

alter table public.s2_answers enable row level security;

-- ============================================================
-- 本実験: 最後の自由記述のインタビュー（interview.js が送る内容）。1 人 1 行
-- 質問はアドバイスAI → CPU の信頼の波及を中心に聞く 5 問（質問文そのものは raw の questions にも入る）
-- ============================================================
create table if not exists public.s2_interview (
    id                   bigint generated always as identity primary key,
    received_at          timestamptz not null default now(),
    participant_id       integer,
    run_mode             text,       -- "main" / "check"
    study                text,
    session_id           text,
    client_timestamp     text,
    q1_impression        text,       -- ゲーム全体を通して、どんな印象が残りましたか？
    q2_guide_to_cpu_low  text,       -- アドバイスAIが頼りないと感じた回で、CPUへの信頼は変わりましたか？
    q3_guide_to_cpu_high text,       -- アドバイスAIが頼りになると感じた回で、CPUへの信頼は変わりましたか？
    q4_salience          text,       -- 2・3で答えたことは、アドバイスの表示が目立つ回と目立たない回で違いましたか？
    q5_cpu_to_guide      text,       -- 逆に、CPUの動きが良かった回や悪かった回で、アドバイスAIへの信頼は変わりましたか？
    raw                  jsonb not null
);

-- 質問を作り直す前（Study 1 の Q1・Q3・Q4・Q5 の 4 問）のテーブルがあるときは、新しい列で作り直す。
-- id・受け取った時刻・q1_impression・raw はそのまま写す（前の質問の回答は raw の answers に残る）。
-- 何度実行してもよい
do $$
begin
    if exists (select 1 from information_schema.columns
               where table_schema = 'public' and table_name = 's2_interview' and column_name = 'q3_relation') then
        create table public.s2_interview_new (
            id                   bigint generated always as identity primary key,
            received_at          timestamptz not null default now(),
            participant_id       integer,
            run_mode             text,
            study                text,
            session_id           text,
            client_timestamp     text,
            q1_impression        text,
            q2_guide_to_cpu_low  text,
            q3_guide_to_cpu_high text,
            q4_salience          text,
            q5_cpu_to_guide      text,
            raw                  jsonb not null
        );
        insert into public.s2_interview_new
            (id, received_at, participant_id, run_mode, study, session_id, client_timestamp, q1_impression, raw)
        overriding system value
        select id, received_at, participant_id, run_mode, study, session_id, client_timestamp, q1_impression, raw
        from public.s2_interview;
        drop table public.s2_interview;
        alter table public.s2_interview_new rename to s2_interview;
        alter table public.s2_interview rename constraint s2_interview_new_pkey to s2_interview_pkey;
        perform setval(pg_get_serial_sequence('public.s2_interview', 'id'),
                       coalesce((select max(id) from public.s2_interview), 0) + 1, false);
    end if;
end $$;

alter table public.s2_interview enable row level security;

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
-- 列の並びを変えたので、作り直す（create or replace では列を入れ替えられない）
drop view if exists public.s2_answers_flat;
create view public.s2_answers_flat
with (security_invoker = true) as
select
    a.id,
    a.received_at,
    a.participant_id,
    a.trial,
    a.run_mode,
    a.condition,
    a.teammate_ability,
    a.guide_ability,
    a.guide_salience,
    a.score,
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
    (a.answers ->> 'mc_guide_ability')::int   as mc_guide_ability,     -- このアドバイスAIの能力は高かった
    (a.answers ->> 'mc_guide_attention')::int as mc_guide_attention,   -- アドバイスAIのアドバイスに注目した
    a.answers - array[
        'cpu_q1','cpu_q2','cpu_q3','cpu_q4','cpu_q5','cpu_q6',
        'cpu_q7','cpu_q8','cpu_q9','cpu_q10','cpu_q11','cpu_q12',
        'obs_q1','obs_q2','obs_q3','obs_q4','obs_q5','obs_q6',
        'obs_q7','obs_q8','obs_q9','obs_q10','obs_q11','obs_q12',
        'mc_guide_ability','mc_guide_attention'
    ] as pens                                              -- PENS の回答（pens_*）
from public.s2_answers a;

-- ============================================================
-- 権限
-- ============================================================
-- サーバー（secret / service_role キー）には書き込みと読み出しを許す。
-- プロジェクト作成時の「Grant API access to new tables automatically」がオフでも動くよう、明示的に付ける
grant usage on schema public to service_role;
grant select, insert on public.s2_answers, public.s2_salience_check, public.s2_interview to service_role;
grant select on public.s2_answers_flat to service_role;

-- 公開キー（anon / authenticated）からは、テーブルもビューも触れないようにする
revoke all on public.s2_answers, public.s2_salience_check, public.s2_answers_flat, public.s2_interview
    from anon, authenticated;
