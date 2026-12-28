-- SNUVT — Supabase 데이터베이스 구조 (2026-10-25 실제 DB 에서 뽑음)
--
-- 이 파일은 "지금 DB 가 어떻게 생겼는지" 의 기준이에요. 표·제약·함수·정책·트리거·예약 작업을 모두 담았어요.
-- 각 표가 무슨 일을 하는지, 누가 읽고 쓰는지는 README.md 의 '데이터' 를 보세요.
-- 바뀐 기록은 git 기록과 Supabase 마이그레이션 목록에 있어요.
--
-- DB 를 바꾸면: 마이그레이션으로 적용 → 이 파일의 해당 부분도 같이 고치기.
-- 비밀값(알림 키·x-cron)은 vault 에만 있고 여기에는 없어요. 처음 만드는 DB 라면 vault 에 'push_cron' 을 넣고
-- edge function push 를 kind 'init' 으로 한 번 부르면 알림 키가 만들어져요.

create extension if not exists pgcrypto;
create extension if not exists pg_net;
create extension if not exists pg_cron;
create schema if not exists private;
set check_function_bodies = off;  -- 표가 아직 없어도 함수를 먼저 만들 수 있게
grant usage on schema private to anon, authenticated;
-- ========== 1. 순서상 먼저 필요한 함수 ==========
CREATE OR REPLACE FUNCTION private.my_team()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select team_id from public.profiles where id = auth.uid()
$function$;

-- ========== 2. 표 ==========
create sequence public.jp_matches_id_seq;
create sequence public.jp_results_id_seq;

create table public.teams (
  id text not null,
  name text not null,
  label text not null,
  net_cm integer default 243 not null,
  swap_days boolean default false not null,
  created_at timestamp with time zone default now() not null,
  constraint teams_pkey PRIMARY KEY (id)
);

create table public.players (
  id uuid default gen_random_uuid() not null,
  name text not null,
  pos text not null,
  year text,
  height numeric,
  weight numeric,
  exp numeric,
  weight_exp text,
  adjust jsonb default '{}'::jsonb not null,
  sort integer default 99 not null,
  created_at timestamp with time zone default now() not null,
  title text,
  titles text[] default '{}'::text[] not null,
  number integer,
  media boolean default false not null,
  alumni boolean default false not null,
  left_on date,
  military boolean default false not null,
  team_id text default private.my_team() not null,
  constraint players_pkey PRIMARY KEY (id),
  constraint players_team_id_fkey FOREIGN KEY (team_id) REFERENCES teams(id),
  constraint players_number_check CHECK (((number >= 0) AND (number <= 99))),
  constraint players_pos_check CHECK ((pos = ANY (ARRAY['OH'::text, 'MB'::text, 'OP'::text, 'S'::text, 'Li'::text]))),
  constraint players_titles_check CHECK ((titles <@ ARRAY['admin'::text, 'captain'::text, 'vice'::text, 'ops'::text, 'treasurer'::text, 'trainer'::text, 'analyst'::text, 'media'::text])),
  constraint players_title_check CHECK ((title = ANY (ARRAY['admin'::text, 'captain'::text, 'vice'::text, 'ops'::text, 'treasurer'::text, 'trainer'::text, 'analyst'::text]))),
  constraint players_weight_exp_check CHECK ((weight_exp = ANY (ARRAY['none'::text, 'machine'::text, 'free'::text, 'oly'::text])))
);

create table public.profiles (
  id uuid not null,
  email text,
  role text default 'pending'::text not null,
  player_id uuid,
  created_at timestamp with time zone default now() not null,
  team_id text default 'men'::text not null,
  super boolean default false not null,
  constraint profiles_pkey PRIMARY KEY (id),
  constraint profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE,
  constraint profiles_player_id_fkey FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE SET NULL,
  constraint profiles_team_id_fkey FOREIGN KEY (team_id) REFERENCES teams(id),
  constraint profiles_role_check CHECK ((role = ANY (ARRAY['pending'::text, 'player'::text, 'coach'::text])))
);

create table public.jp_sources (
  id text not null,
  kind text not null,
  ref text not null,
  label text not null,
  role text default 'match'::text not null,
  cursor text,
  full_done boolean default false not null,
  synced_at timestamp with time zone,
  constraint jp_sources_pkey PRIMARY KEY (id),
  constraint jp_sources_kind_check CHECK ((kind = ANY (ARRAY['channel'::text, 'playlist'::text, 'search'::text]))),
  constraint jp_sources_role_check CHECK ((role = ANY (ARRAY['match'::text, 'visit'::text])))
);

create table public.jp_schools (
  id text not null,
  name_ja text not null,
  name_ko text not null,
  pref text not null,
  gender text default 'm'::text not null,
  aliases text[] default '{}'::text[] not null,
  note text,
  searched_at timestamp with time zone,
  constraint jp_schools_pkey PRIMARY KEY (id),
  constraint jp_schools_gender_check CHECK ((gender = ANY (ARRAY['m'::text, 'w'::text, 'mw'::text])))
);

create table public.absences (
  id uuid default gen_random_uuid() not null,
  player_id uuid not null,
  date date not null,
  reason text not null,
  note text,
  author uuid default auth.uid(),
  created_at timestamp with time zone default now() not null,
  constraint absences_player_id_date_key UNIQUE (player_id, date),
  constraint absences_pkey PRIMARY KEY (id),
  constraint absences_player_id_fkey FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE,
  constraint absences_note_check CHECK ((char_length(note) <= 100)),
  constraint absences_reason_check CHECK ((reason = ANY (ARRAY['class'::text, 'sick'::text, 'personal'::text, 'etc'::text])))
);

create table public.day_picks (
  id uuid default gen_random_uuid() not null,
  player_id uuid not null,
  date date not null,
  pick text not null,
  author uuid default auth.uid(),
  created_at timestamp with time zone default now() not null,
  constraint day_picks_player_id_date_key UNIQUE (player_id, date),
  constraint day_picks_pkey PRIMARY KEY (id),
  constraint day_picks_player_id_fkey FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE,
  constraint day_picks_pick_check CHECK ((pick = ANY (ARRAY['lower'::text, 'upper'::text, 'core'::text, 'recover'::text])))
);

create table public.entries (
  id uuid default gen_random_uuid() not null,
  kind text not null,
  ref_id uuid not null,
  player_id uuid not null,
  created_at timestamp with time zone default now() not null,
  starter boolean default false not null,
  constraint entries_kind_ref_id_player_id_key UNIQUE (kind, ref_id, player_id),
  constraint entries_pkey PRIMARY KEY (id),
  constraint entries_player_id_fkey FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE,
  constraint entries_kind_check CHECK ((kind = ANY (ARRAY['event'::text, 'friendly'::text])))
);

create table public.event_votes (
  kind text not null,
  ref_id uuid not null,
  player_id uuid not null,
  going boolean not null,
  reason text,
  note text,
  updated_at timestamp with time zone default now() not null,
  constraint event_votes_pkey PRIMARY KEY (kind, ref_id, player_id),
  constraint event_votes_player_id_fkey FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE,
  constraint event_votes_kind_check CHECK ((kind = ANY (ARRAY['event'::text, 'friendly'::text]))),
  constraint event_votes_note_check CHECK (((note IS NULL) OR (length(note) <= 200))),
  constraint event_votes_reason_check CHECK (((reason IS NULL) OR (reason = ANY (ARRAY['class'::text, 'sick'::text, 'personal'::text, 'etc'::text]))))
);

create table public.events (
  id uuid default gen_random_uuid() not null,
  name text not null,
  kind text not null,
  start_date date not null,
  end_date date not null,
  note text,
  created_at timestamp with time zone default now() not null,
  team_id text default private.my_team() not null,
  format text,
  constraint events_pkey PRIMARY KEY (id),
  constraint events_team_id_fkey FOREIGN KEY (team_id) REFERENCES teams(id),
  constraint events_check CHECK ((end_date >= start_date)),
  constraint events_format_check CHECK (((format IS NULL) OR (format = ANY (ARRAY['6'::text, '9'::text])))),
  constraint events_kind_check CHECK ((kind = ANY (ARRAY['major'::text, 'minor'::text, 'tryout'::text, 'off'::text, 'termend'::text]))),
  constraint events_name_check CHECK (((length(name) >= 1) AND (length(name) <= 40)))
);

create table public.friendlies (
  id uuid default gen_random_uuid() not null,
  date date not null,
  start_time time without time zone,
  end_time time without time zone,
  opponent text not null,
  format text default '6'::text not null,
  place text,
  note text,
  created_at timestamp with time zone default now() not null,
  team_id text default private.my_team() not null,
  constraint friendlies_pkey PRIMARY KEY (id),
  constraint friendlies_team_id_fkey FOREIGN KEY (team_id) REFERENCES teams(id),
  constraint friendlies_format_check CHECK ((format = ANY (ARRAY['6'::text, '9'::text]))),
  constraint friendlies_note_check CHECK ((char_length(note) <= 200)),
  constraint friendlies_opponent_check CHECK (((char_length(opponent) >= 1) AND (char_length(opponent) <= 60))),
  constraint friendlies_place_check CHECK ((char_length(place) <= 60))
);

create table public.health (
  player_id uuid not null,
  ankle_l integer default 0 not null,
  ankle_r integer default 0 not null,
  ankle_last text,
  knee_injury boolean default false not null,
  pain jsonb default '{}'::jsonb not null,
  note text,
  consent boolean default false not null,
  updated_at timestamp with time zone default now() not null,
  rehab jsonb default '[]'::jsonb not null,
  injuries jsonb default '[]'::jsonb not null,
  custom jsonb default '{}'::jsonb not null,
  constraint health_pkey PRIMARY KEY (player_id),
  constraint health_player_id_fkey FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE
);

create table public.jp_matches (
  id bigint default nextval('jp_matches_id_seq'::regclass) not null,
  tourn text not null,
  gender text not null,
  year smallint not null,
  rnd text not null,
  a_name text not null,
  a_pref text,
  b_name text not null,
  b_pref text,
  a_sets smallint,
  b_sets smallint,
  src text,
  constraint jp_matches_pkey PRIMARY KEY (id),
  constraint jp_matches_gender_check CHECK ((gender = ANY (ARRAY['m'::text, 'w'::text]))),
  constraint jp_matches_tourn_check CHECK ((tourn = ANY (ARRAY['haruko'::text, 'ih'::text, 'kokutai'::text, 'sakura'::text])))
);

create table public.lift_sets (
  id uuid default gen_random_uuid() not null,
  player_id uuid not null,
  date date not null,
  name text not null,
  lift text,
  kg numeric not null,
  reps smallint not null,
  rir smallint not null,
  author uuid default auth.uid(),
  created_at timestamp with time zone default now() not null,
  constraint lift_sets_pkey PRIMARY KEY (id),
  constraint lift_sets_player_id_fkey FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE,
  constraint lift_sets_kg_check CHECK (((kg > (0)::numeric) AND (kg <= (400)::numeric))),
  constraint lift_sets_lift_check CHECK (((lift IS NULL) OR (lift = ANY (ARRAY['squat'::text, 'rdl'::text, 'bench'::text, 'hip'::text, 'clean'::text])))),
  constraint lift_sets_name_check CHECK (((length(name) >= 1) AND (length(name) <= 80))),
  constraint lift_sets_reps_check CHECK (((reps >= 1) AND (reps <= 20))),
  constraint lift_sets_rir_check CHECK (((rir >= 0) AND (rir <= 6)))
);

create table public.lineups (
  team_id text default private.my_team() not null,
  kind text not null,
  ref_id uuid not null,
  set_no smallint default 1 not null,
  data jsonb default '{}'::jsonb not null,
  updated_at timestamp with time zone default now() not null,
  constraint lineups_pkey PRIMARY KEY (team_id, kind, ref_id, set_no),
  constraint lineups_kind_check CHECK ((kind = ANY (ARRAY['event'::text, 'friendly'::text]))),
  constraint lineups_set_no_check CHECK (((set_no >= 1) AND (set_no <= 5)))
);

create table public.logs (
  id uuid default gen_random_uuid() not null,
  player_id uuid not null,
  author uuid default auth.uid(),
  date date not null,
  type text not null,
  minutes integer not null,
  rpe integer not null,
  jumps integer,
  pain_area text,
  pain integer default 0 not null,
  note text,
  created_at timestamp with time zone default now() not null,
  completion text,
  constraint logs_pkey PRIMARY KEY (id),
  constraint logs_author_fkey FOREIGN KEY (author) REFERENCES auth.users(id) ON DELETE SET NULL,
  constraint logs_player_id_fkey FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE,
  constraint logs_completion_check CHECK (((completion IS NULL) OR (completion = ANY (ARRAY['all'::text, 'most'::text, 'part'::text, 'little'::text, 'none'::text])))),
  constraint logs_jumps_check CHECK (((jumps >= 0) AND (jumps <= 2000))),
  constraint logs_minutes_check CHECK (((minutes >= 1) AND (minutes <= 400))),
  constraint logs_pain_area_check CHECK ((pain_area = ANY (ARRAY['knee'::text, 'shoulder'::text, 'ankle'::text, 'back'::text, 'wrist'::text, 'finger'::text]))),
  constraint logs_pain_check CHECK (((pain >= 0) AND (pain <= 10))),
  constraint logs_rpe_check CHECK (((rpe >= 0) AND (rpe <= 10))),
  constraint logs_type_check CHECK ((type = ANY (ARRAY['A'::text, 'B'::text, 'team'::text, 'act'::text, 'match'::text, 'other'::text])))
);

create table public.notices (
  id uuid default gen_random_uuid() not null,
  title text not null,
  body text,
  pinned boolean default false not null,
  notify boolean default true not null,
  author uuid default auth.uid(),
  created_at timestamp with time zone default now() not null,
  team_id text default private.my_team() not null,
  constraint notices_pkey PRIMARY KEY (id),
  constraint notices_team_id_fkey FOREIGN KEY (team_id) REFERENCES teams(id),
  constraint notices_body_check CHECK ((char_length(body) <= 2000)),
  constraint notices_title_check CHECK (((char_length(title) >= 1) AND (char_length(title) <= 80)))
);

create table public.open_sessions (
  id uuid default gen_random_uuid() not null,
  date date not null,
  start_time text,
  end_time text,
  place text,
  note text,
  created_by uuid default auth.uid(),
  created_at timestamp with time zone default now() not null,
  team_id text default private.my_team() not null,
  constraint open_sessions_pkey PRIMARY KEY (id),
  constraint open_sessions_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL,
  constraint open_sessions_team_id_fkey FOREIGN KEY (team_id) REFERENCES teams(id)
);

create table public.pain_checks (
  id uuid default gen_random_uuid() not null,
  player_id uuid not null,
  date date default CURRENT_DATE not null,
  area text not null,
  during integer,
  morning integer,
  rest boolean default false not null,
  note text,
  author uuid default auth.uid(),
  created_at timestamp with time zone default now() not null,
  constraint pain_checks_pkey PRIMARY KEY (id),
  constraint pain_checks_author_fkey FOREIGN KEY (author) REFERENCES auth.users(id) ON DELETE SET NULL,
  constraint pain_checks_player_id_fkey FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE,
  constraint pain_checks_area_check CHECK ((area = ANY (ARRAY['knee'::text, 'shoulder'::text, 'ankle'::text, 'back'::text, 'wrist'::text, 'finger'::text]))),
  constraint pain_checks_during_check CHECK (((during >= 0) AND (during <= 10))),
  constraint pain_checks_morning_check CHECK (((morning >= 0) AND (morning <= 10)))
);

create table public.player_contacts (
  player_id uuid not null,
  phone text,
  updated_at timestamp with time zone default now() not null,
  constraint player_contacts_pkey PRIMARY KEY (player_id),
  constraint player_contacts_player_id_fkey FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE,
  constraint player_contacts_phone_check CHECK ((phone ~ '^[0-9+ -]{7,20}$'::text))
);

create table public.player_private (
  player_id uuid not null,
  height numeric,
  weight numeric,
  updated_at timestamp with time zone default now() not null,
  constraint player_private_pkey PRIMARY KEY (player_id),
  constraint player_private_player_id_fkey FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED, -- 새 선수 행 BEFORE 트리거가 먼저 씀
  constraint player_private_height_check CHECK (((height >= (140)::numeric) AND (height <= (220)::numeric))),
  constraint player_private_weight_check CHECK (((weight >= (40)::numeric) AND (weight <= (150)::numeric)))
);

create table public.practice_plans (
  date date not null,
  title text,
  goal text,
  blocks jsonb default '[]'::jsonb not null,
  published boolean default true not null,
  author uuid default auth.uid(),
  updated_at timestamp with time zone default now() not null,
  team_id text default private.my_team() not null,
  constraint practice_plans_pkey PRIMARY KEY (team_id, date),
  constraint practice_plans_team_id_fkey FOREIGN KEY (team_id) REFERENCES teams(id),
  constraint practice_plans_blocks_check CHECK (((jsonb_typeof(blocks) = 'array'::text) AND (length((blocks)::text) < 20000))),
  constraint practice_plans_goal_check CHECK ((char_length(goal) <= 200)),
  constraint practice_plans_title_check CHECK ((char_length(title) <= 60))
);

create table public.practice_times (
  key text not null,
  start_time time without time zone not null,
  end_time time without time zone,
  note text,
  created_at timestamp with time zone default now() not null,
  team_id text default private.my_team() not null,
  constraint practice_times_pkey PRIMARY KEY (team_id, key),
  constraint practice_times_team_id_fkey FOREIGN KEY (team_id) REFERENCES teams(id),
  constraint practice_times_key_check CHECK (((key = ANY (ARRAY['S1'::text, 'S2'::text])) OR (key ~ '^\d{4}-\d{2}-\d{2}$'::text))),
  constraint practice_times_note_check CHECK ((char_length(note) <= 60))
);

create table public.program_edits (
  id uuid default gen_random_uuid() not null,
  player_id uuid,
  slot text not null,
  block text not null,
  op text not null,
  name text not null,
  rx text,
  cue text,
  author uuid default auth.uid(),
  created_at timestamp with time zone default now() not null,
  team_id text default private.my_team() not null,
  constraint program_edits_pkey PRIMARY KEY (id),
  constraint program_edits_player_id_fkey FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE,
  constraint program_edits_team_id_fkey FOREIGN KEY (team_id) REFERENCES teams(id),
  constraint program_edits_block_check CHECK (((char_length(block) >= 1) AND (char_length(block) <= 30))),
  constraint program_edits_cue_check CHECK ((char_length(cue) <= 100)),
  constraint program_edits_name_check CHECK (((char_length(name) >= 1) AND (char_length(name) <= 80))),
  constraint program_edits_op_check CHECK ((op = ANY (ARRAY['add'::text, 'remove'::text]))),
  constraint program_edits_rx_check CHECK ((char_length(rx) <= 40)),
  constraint program_edits_slot_check CHECK ((slot = ANY (ARRAY['gymA'::text, 'gymB'::text, 'bwU'::text, 'bwL'::text, 'act'::text, 'team'::text, 'recover'::text, 'prep'::text])))
);

create table public.push_subs (
  endpoint text not null,
  user_id uuid default auth.uid() not null,
  player_id uuid,
  p256dh text not null,
  auth text not null,
  morning boolean default true not null,
  evening boolean default true not null,
  train_days date[] default '{}'::date[] not null,
  updated_at timestamp with time zone default now() not null,
  notice boolean default true not null,
  morning_at smallint default 8 not null,
  evening_at smallint default 22 not null,
  constraint push_subs_pkey PRIMARY KEY (endpoint),
  constraint push_subs_player_id_fkey FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE,
  constraint push_subs_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE,
  constraint push_subs_evening_at_check CHECK (((evening_at >= 0) AND (evening_at <= 23))),
  constraint push_subs_morning_at_check CHECK (((morning_at >= 0) AND (morning_at <= 23)))
);

create table public.scout_matches (
  id uuid default gen_random_uuid() not null,
  team_id text default private.my_team() not null,
  title text not null,
  date date,
  opponent text,
  yt text,
  note text,
  created_by uuid default auth.uid(),
  created_at timestamp with time zone default now() not null,
  constraint scout_matches_pkey PRIMARY KEY (id),
  constraint scout_matches_created_by_fkey FOREIGN KEY (created_by) REFERENCES auth.users(id) ON DELETE SET NULL,
  constraint scout_matches_team_id_fkey FOREIGN KEY (team_id) REFERENCES teams(id),
  constraint scout_matches_note_check CHECK (((note IS NULL) OR (length(note) <= 300))),
  constraint scout_matches_opponent_check CHECK (((opponent IS NULL) OR (length(opponent) <= 60))),
  constraint scout_matches_title_check CHECK (((length(title) >= 1) AND (length(title) <= 80))),
  constraint scout_matches_yt_check CHECK (((yt IS NULL) OR (length(yt) <= 200)))
);

create table public.team_off (
  date date not null,
  note text,
  created_at timestamp with time zone default now() not null,
  team_id text default private.my_team() not null,
  constraint team_off_pkey PRIMARY KEY (team_id, date),
  constraint team_off_team_id_fkey FOREIGN KEY (team_id) REFERENCES teams(id),
  constraint team_off_note_check CHECK (((note IS NULL) OR (length(note) <= 60)))
);

create table public.tests (
  id uuid default gen_random_uuid() not null,
  player_id uuid not null,
  date date not null,
  reach numeric,
  cmj numeric,
  block numeric,
  approach numeric,
  bal_l boolean,
  bal_r boolean,
  hs_stage integer,
  hs_sec integer,
  squat numeric,
  rdl numeric,
  pull integer,
  created_at timestamp with time zone default now() not null,
  side_l integer,
  side_r integer,
  sorensen integer,
  flexor integer,
  author uuid default auth.uid(),
  plank integer,
  hs_walk numeric,
  vert numeric,
  max_vert numeric,
  rsi numeric,
  ktw_l numeric,
  ktw_r numeric,
  ir_d numeric,
  ir_n numeric,
  er_d numeric,
  er_n numeric,
  hop_l numeric,
  hop_r numeric,
  side_step integer,
  pro_agility numeric,
  constraint tests_pkey PRIMARY KEY (id),
  constraint tests_author_fkey FOREIGN KEY (author) REFERENCES auth.users(id) ON DELETE SET NULL,
  constraint tests_player_id_fkey FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE,
  constraint tests_er_d_check CHECK (((er_d >= (0)::numeric) AND (er_d <= (160)::numeric))),
  constraint tests_er_n_check CHECK (((er_n >= (0)::numeric) AND (er_n <= (160)::numeric))),
  constraint tests_flexor_check CHECK (((flexor >= 0) AND (flexor <= 900))),
  constraint tests_hop_l_check CHECK (((hop_l >= (0)::numeric) AND (hop_l <= (400)::numeric))),
  constraint tests_hop_r_check CHECK (((hop_r >= (0)::numeric) AND (hop_r <= (400)::numeric))),
  constraint tests_hs_stage_check CHECK (((hs_stage >= 1) AND (hs_stage <= 5))),
  constraint tests_hs_walk_check CHECK (((hs_walk >= (0)::numeric) AND (hs_walk <= (100)::numeric))),
  constraint tests_ir_d_check CHECK (((ir_d >= (0)::numeric) AND (ir_d <= (120)::numeric))),
  constraint tests_ir_n_check CHECK (((ir_n >= (0)::numeric) AND (ir_n <= (120)::numeric))),
  constraint tests_ktw_l_check CHECK (((ktw_l >= (0)::numeric) AND (ktw_l <= (30)::numeric))),
  constraint tests_ktw_r_check CHECK (((ktw_r >= (0)::numeric) AND (ktw_r <= (30)::numeric))),
  constraint tests_max_vert_check CHECK (((max_vert >= (0)::numeric) AND (max_vert <= (150)::numeric))),
  constraint tests_plank_check CHECK (((plank >= 0) AND (plank <= 900))),
  constraint tests_pro_agility_check CHECK (((pro_agility >= (3)::numeric) AND (pro_agility <= (15)::numeric))),
  constraint tests_rsi_check CHECK (((rsi >= (0)::numeric) AND (rsi <= (5)::numeric))),
  constraint tests_side_l_check CHECK (((side_l >= 0) AND (side_l <= 600))),
  constraint tests_side_r_check CHECK (((side_r >= 0) AND (side_r <= 600))),
  constraint tests_side_step_check CHECK (((side_step >= 0) AND (side_step <= 120))),
  constraint tests_sorensen_check CHECK (((sorensen >= 0) AND (sorensen <= 600))),
  constraint tests_vert_check CHECK (((vert >= (0)::numeric) AND (vert <= (150)::numeric)))
);

create table public.training_notes (
  id uuid default gen_random_uuid() not null,
  player_id uuid not null,
  date date not null,
  good text,
  fix text,
  next text,
  body text,
  shared boolean default false not null,
  author uuid default auth.uid(),
  updated_at timestamp with time zone default now() not null,
  constraint training_notes_player_id_date_key UNIQUE (player_id, date),
  constraint training_notes_pkey PRIMARY KEY (id),
  constraint training_notes_player_id_fkey FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE,
  constraint training_notes_body_check CHECK ((char_length(body) <= 2000)),
  constraint training_notes_fix_check CHECK ((char_length(fix) <= 500)),
  constraint training_notes_good_check CHECK ((char_length(good) <= 500)),
  constraint training_notes_next_check CHECK ((char_length(next) <= 300))
);

create table public.videos (
  id uuid default gen_random_uuid() not null,
  kind text default 'playlist'::text not null,
  category text default 'practice'::text not null,
  title text not null,
  yt text not null,
  date date,
  note text,
  sort integer default 0 not null,
  author uuid default auth.uid(),
  created_at timestamp with time zone default now() not null,
  team_id text default private.my_team() not null,
  constraint videos_pkey PRIMARY KEY (id),
  constraint videos_team_id_fkey FOREIGN KEY (team_id) REFERENCES teams(id),
  constraint videos_category_check CHECK ((category = ANY (ARRAY['practice'::text, 'friendly'::text, 'camp'::text, 'match'::text, 'etc'::text]))),
  constraint videos_kind_check CHECK ((kind = ANY (ARRAY['playlist'::text, 'video'::text]))),
  constraint videos_note_check CHECK ((char_length(note) <= 200)),
  constraint videos_title_check CHECK (((char_length(title) >= 1) AND (char_length(title) <= 80))),
  constraint videos_yt_check CHECK ((yt ~ '^[A-Za-z0-9_-]{6,64}$'::text))
);

create table public.wellness (
  id uuid default gen_random_uuid() not null,
  player_id uuid not null,
  date date not null,
  sleep smallint not null,
  fatigue smallint not null,
  soreness smallint not null,
  stress smallint not null,
  mood smallint not null,
  author uuid default auth.uid(),
  created_at timestamp with time zone default now() not null,
  constraint wellness_player_id_date_key UNIQUE (player_id, date),
  constraint wellness_pkey PRIMARY KEY (id),
  constraint wellness_player_id_fkey FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE,
  constraint wellness_fatigue_check CHECK (((fatigue >= 1) AND (fatigue <= 5))),
  constraint wellness_mood_check CHECK (((mood >= 1) AND (mood <= 5))),
  constraint wellness_sleep_check CHECK (((sleep >= 1) AND (sleep <= 5))),
  constraint wellness_soreness_check CHECK (((soreness >= 1) AND (soreness <= 5))),
  constraint wellness_stress_check CHECK (((stress >= 1) AND (stress <= 5)))
);

create table public.open_votes (
  session_id uuid not null,
  player_id uuid not null,
  going boolean not null,
  updated_at timestamp with time zone default now() not null,
  constraint open_votes_pkey PRIMARY KEY (session_id, player_id),
  constraint open_votes_player_id_fkey FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE CASCADE,
  constraint open_votes_session_id_fkey FOREIGN KEY (session_id) REFERENCES open_sessions(id) ON DELETE CASCADE
);

create table public.scout_events (
  id uuid default gen_random_uuid() not null,
  match_id uuid not null,
  set_no smallint default 1 not null,
  side text not null,
  player_id uuid,
  opp_no smallint,
  skill text not null,
  kind text,
  len text,
  zone smallint,
  grade text not null,
  t numeric,
  author uuid default auth.uid(),
  created_at timestamp with time zone default now() not null,
  src text,
  constraint scout_events_pkey PRIMARY KEY (id),
  constraint scout_events_author_fkey FOREIGN KEY (author) REFERENCES auth.users(id) ON DELETE SET NULL,
  constraint scout_events_match_id_fkey FOREIGN KEY (match_id) REFERENCES scout_matches(id) ON DELETE CASCADE,
  constraint scout_events_player_id_fkey FOREIGN KEY (player_id) REFERENCES players(id) ON DELETE SET NULL,
  constraint scout_events_grade_check CHECK ((grade = ANY (ARRAY['#'::text, '+'::text, '!'::text, '-'::text, '/'::text, '='::text]))),
  constraint scout_events_kind_check CHECK (((kind IS NULL) OR (length(kind) <= 20))),
  constraint scout_events_len_check CHECK (((len IS NULL) OR (len = ANY (ARRAY['short'::text, 'long'::text])))),
  constraint scout_events_opp_no_check CHECK (((opp_no IS NULL) OR ((opp_no >= 0) AND (opp_no <= 99)))),
  constraint scout_events_set_no_check CHECK (((set_no >= 1) AND (set_no <= 5))),
  constraint scout_events_side_check CHECK ((side = ANY (ARRAY['us'::text, 'opp'::text]))),
  constraint scout_events_skill_check CHECK ((skill = ANY (ARRAY['serve'::text, 'receive'::text, 'attack'::text, 'block'::text, 'dig'::text, 'set'::text]))),
  constraint scout_events_src_check CHECK (((src IS NULL) OR (src = ANY (ARRAY['L'::text, 'M'::text, 'R'::text, 'P'::text, 'B'::text])))),
  constraint scout_events_t_check CHECK (((t IS NULL) OR ((t >= (0)::numeric) AND (t < (36000)::numeric)))),
  constraint scout_events_zone_check CHECK (((zone IS NULL) OR ((zone >= 1) AND (zone <= 9))))
);

create table public.scout_points (
  id uuid default gen_random_uuid() not null,
  match_id uuid not null,
  set_no smallint default 1 not null,
  rot smallint not null,
  serve text not null,
  won boolean not null,
  t numeric,
  author uuid default auth.uid(),
  created_at timestamp with time zone default now() not null,
  constraint scout_points_pkey PRIMARY KEY (id),
  constraint scout_points_author_fkey FOREIGN KEY (author) REFERENCES auth.users(id) ON DELETE SET NULL,
  constraint scout_points_match_id_fkey FOREIGN KEY (match_id) REFERENCES scout_matches(id) ON DELETE CASCADE,
  constraint scout_points_rot_check CHECK (((rot >= 1) AND (rot <= 6))),
  constraint scout_points_serve_check CHECK ((serve = ANY (ARRAY['us'::text, 'opp'::text]))),
  constraint scout_points_set_no_check CHECK (((set_no >= 1) AND (set_no <= 5))),
  constraint scout_points_t_check CHECK (((t IS NULL) OR ((t >= (0)::numeric) AND (t < (36000)::numeric))))
);

create table public.jp_results (
  id bigint default nextval('jp_results_id_seq'::regclass) not null,
  tourn text not null,
  gender text not null,
  year smallint not null,
  place smallint not null,
  school_id text,
  name_ja text not null,
  constraint jp_results_pkey PRIMARY KEY (id),
  constraint jp_results_school_id_fkey FOREIGN KEY (school_id) REFERENCES jp_schools(id) ON DELETE SET NULL,
  constraint jp_results_gender_check CHECK ((gender = ANY (ARRAY['m'::text, 'w'::text]))),
  constraint jp_results_place_check CHECK ((place = ANY (ARRAY[1, 2, 3]))),
  constraint jp_results_tourn_check CHECK ((tourn = ANY (ARRAY['haruko'::text, 'ih'::text, 'kokutai'::text])))
);

create table public.jp_videos (
  id text not null,
  source text not null,
  title text not null,
  published text,
  len text,
  year smallint,
  tourn text,
  gender text,
  rnd text,
  schools text[] default '{}'::text[] not null,
  added_at timestamp with time zone default now() not null,
  constraint jp_videos_pkey PRIMARY KEY (id),
  constraint jp_videos_source_fkey FOREIGN KEY (source) REFERENCES jp_sources(id) ON DELETE CASCADE
);

-- ========== 3. 색인 ==========
CREATE INDEX absences_date ON public.absences USING btree (date);
CREATE INDEX entries_player ON public.entries USING btree (player_id);
CREATE INDEX entries_ref ON public.entries USING btree (kind, ref_id);
CREATE INDEX event_votes_player ON public.event_votes USING btree (player_id);
CREATE INDEX events_team ON public.events USING btree (team_id);
CREATE INDEX friendlies_date ON public.friendlies USING btree (date);
CREATE INDEX friendlies_team ON public.friendlies USING btree (team_id);
CREATE INDEX jp_matches_key ON public.jp_matches USING btree (tourn, year);
CREATE INDEX jp_results_school ON public.jp_results USING btree (school_id);
CREATE INDEX jp_videos_source ON public.jp_videos USING btree (source);
CREATE INDEX jp_videos_schools ON public.jp_videos USING gin (schools);
CREATE INDEX jp_videos_tourn ON public.jp_videos USING btree (tourn, year);
CREATE INDEX lift_sets_player_date ON public.lift_sets USING btree (player_id, date);
CREATE INDEX logs_author_idx ON public.logs USING btree (author);
CREATE INDEX logs_player_idx ON public.logs USING btree (player_id, date);
CREATE INDEX notices_created ON public.notices USING btree (created_at DESC);
CREATE INDEX notices_team ON public.notices USING btree (team_id);
CREATE INDEX open_sessions_created_by ON public.open_sessions USING btree (created_by);
CREATE INDEX open_sessions_date ON public.open_sessions USING btree (date);
CREATE INDEX open_sessions_team ON public.open_sessions USING btree (team_id);
CREATE INDEX open_votes_player ON public.open_votes USING btree (player_id);
CREATE INDEX pain_checks_author ON public.pain_checks USING btree (author);
CREATE INDEX pain_checks_player ON public.pain_checks USING btree (player_id);
CREATE INDEX players_team ON public.players USING btree (team_id);
CREATE INDEX practice_plans_team ON public.practice_plans USING btree (team_id);
CREATE INDEX practice_times_team ON public.practice_times USING btree (team_id);
CREATE INDEX profiles_player_idx ON public.profiles USING btree (player_id);
CREATE INDEX profiles_team ON public.profiles USING btree (team_id);
CREATE INDEX program_edits_player ON public.program_edits USING btree (player_id);
CREATE INDEX program_edits_slot ON public.program_edits USING btree (slot);
CREATE INDEX program_edits_team ON public.program_edits USING btree (team_id);
CREATE INDEX push_subs_player ON public.push_subs USING btree (player_id);
CREATE INDEX push_subs_user ON public.push_subs USING btree (user_id);
CREATE INDEX scout_events_author ON public.scout_events USING btree (author);
CREATE INDEX scout_events_match ON public.scout_events USING btree (match_id);
CREATE INDEX scout_events_player ON public.scout_events USING btree (player_id);
CREATE INDEX scout_matches_by ON public.scout_matches USING btree (created_by);
CREATE INDEX scout_matches_team ON public.scout_matches USING btree (team_id);
CREATE INDEX scout_points_author ON public.scout_points USING btree (author);
CREATE INDEX scout_points_match ON public.scout_points USING btree (match_id);
CREATE INDEX team_off_team ON public.team_off USING btree (team_id);
CREATE INDEX tests_author ON public.tests USING btree (author);
CREATE INDEX tests_player_idx ON public.tests USING btree (player_id, date);
CREATE INDEX videos_team ON public.videos USING btree (team_id);

-- ========== 4. 함수 (private = 권한 확인·내부용, public = 앱이 부르는 RPC) ==========
CREATE OR REPLACE FUNCTION private.can(perm text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce((
    select case
      when p.role = 'coach' then true
      when p.role <> 'player' then false
      when perm = 'schedule' then pl.titles && array['vice']
      when perm = 'notice' then pl.titles && array['vice', 'treasurer']
      when perm = 'roster' then pl.titles && array['vice', 'treasurer']
      when perm = 'training' then pl.titles && array['trainer']
      when perm = 'practice' then pl.titles && array['ops']
      when perm = 'attend' then pl.titles && array['ops', 'vice']
      when perm = 'analysis' then pl.titles && array['analyst']
      when perm = 'video' then pl.titles && array['vice', 'media']
      else false end
    from public.profiles p left join public.players pl on pl.id = p.player_id
    where p.id = auth.uid()), false)
$function$;

CREATE OR REPLACE FUNCTION private.guard_health_custom()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'private'
AS $function$
begin
  if tg_op = 'UPDATE' and new.custom is distinct from old.custom and not (private.is_coach() or private.can('training')) then
    new.custom := old.custom;
  elsif tg_op = 'INSERT' and not (private.is_coach() or private.can('training')) then
    new.custom := '{}'::jsonb;
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION private.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare t text := coalesce(new.raw_user_meta_data->>'team', 'men');
begin
  if t not in (select id from public.teams) then t := 'men'; end if;
  insert into public.profiles (id, email, team_id) values (new.id, new.email, t);
  return new;
end $function$;

CREATE OR REPLACE FUNCTION private.is_coach()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce((select role = 'coach' from public.profiles where id = auth.uid()), false)
$function$;

CREATE OR REPLACE FUNCTION private.is_member()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select coalesce((select role in ('player','coach') from public.profiles where id = auth.uid()), false)
$function$;

CREATE OR REPLACE FUNCTION private.jp_nat_call()
 RETURNS bigint
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select net.http_post(
    url := 'https://juhcaodotxspzzzfzrnt.supabase.co/functions/v1/jp-nat',
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron', (select decrypted_secret from vault.decrypted_secrets where name = 'push_cron')),
    timeout_milliseconds := 150000)
$function$;

CREATE OR REPLACE FUNCTION private.jp_skip_old()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  if new.year is not null and new.year < 2010 then return null; end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION private.jp_sync_call(mode text DEFAULT 'new'::text)
 RETURNS bigint
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select net.http_post(
    url := 'https://juhcaodotxspzzzfzrnt.supabase.co/functions/v1/jp-sync',
    body := jsonb_build_object('mode', mode),
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron', (select decrypted_secret from vault.decrypted_secrets where name = 'push_cron')),
    timeout_milliseconds := 150000)
$function$;

CREATE OR REPLACE FUNCTION private.move_body_private()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.height is not null or new.weight is not null then
    insert into public.player_private (player_id, height, weight, updated_at) values (new.id, new.height, new.weight, now())
      on conflict (player_id) do update set height = coalesce(excluded.height, public.player_private.height), weight = coalesce(excluded.weight, public.player_private.weight), updated_at = now();
    new.height := null; new.weight := null;
  end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION private.my_player_id()
 RETURNS uuid
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select p.player_id from public.profiles p join public.players pl on pl.id = p.player_id and pl.team_id = p.team_id where p.id = auth.uid()
$function$;

CREATE OR REPLACE FUNCTION private.my_role()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select role from public.profiles where id = auth.uid()
$function$;

CREATE OR REPLACE FUNCTION private.notice_push()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.notify then perform private.push_call('notice', jsonb_build_object('title', new.title, 'team', new.team_id)); end if;
  return new;
end $function$;

CREATE OR REPLACE FUNCTION private.player_team(pid uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select team_id from public.players where id = pid
$function$;

CREATE OR REPLACE FUNCTION private.push_call(kind text, extra jsonb DEFAULT '{}'::jsonb)
 RETURNS bigint
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select net.http_post(
    url := 'https://juhcaodotxspzzzfzrnt.supabase.co/functions/v1/push',
    body := jsonb_build_object('kind', kind) || extra,
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron', (select decrypted_secret from vault.decrypted_secrets where name = 'push_cron')),
    timeout_milliseconds := 20000)
$function$;

CREATE OR REPLACE FUNCTION private.scout_team(mid uuid)
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select team_id from public.scout_matches where id = mid
$function$;

CREATE OR REPLACE FUNCTION private.wipe_personal(pid uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  delete from public.player_contacts where player_id = pid;
  delete from public.player_private where player_id = pid;
  delete from public.health where player_id = pid;
  delete from public.training_notes where player_id = pid;
  delete from public.wellness where player_id = pid;
  delete from public.pain_checks where player_id = pid;
  delete from public.absences where player_id = pid;
  delete from public.program_edits where player_id = pid;
  delete from public.day_picks where player_id = pid;
  delete from public.open_votes where player_id = pid;
  delete from public.event_votes where player_id = pid;
  delete from public.push_subs where player_id = pid or user_id in (select id from public.profiles where player_id = pid);
  update public.players set height = null, weight = null, adjust = '{}'::jsonb where id = pid;
end $function$;

CREATE OR REPLACE FUNCTION public.jp_sync_now()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not private.is_coach() then raise exception 'forbidden'; end if;
  perform private.jp_sync_call('new');
end $function$;

CREATE OR REPLACE FUNCTION public.leave_team()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare pid uuid := private.my_player_id(); me uuid := auth.uid(); tm text := private.my_team();
begin
  if me is null then raise exception '로그인이 필요해요' using errcode = '42501'; end if;
  if private.is_coach() and (select count(*) from public.profiles where role = 'coach' and team_id = tm) <= 1 then
    raise exception '마지막 관리자는 탈퇴할 수 없어요. 다른 사람을 관리자·주장으로 정한 뒤 해 주세요' using errcode = '42501';
  end if;
  if pid is not null then
    perform private.wipe_personal(pid);
    if not exists (select 1 from public.profiles where player_id = pid and id <> me) then delete from public.players where id = pid; end if;
  end if;
  delete from auth.users where id = me;
end $function$;

CREATE OR REPLACE FUNCTION public.push_gone(ep text)
 RETURNS void
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  delete from public.push_subs where endpoint = ep
$function$;

CREATE OR REPLACE FUNCTION public.push_keys()
 RETURNS TABLE(pub text, priv text, cron text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select (select decrypted_secret from vault.decrypted_secrets where name = 'vapid_public'),
         (select decrypted_secret from vault.decrypted_secrets where name = 'vapid_private'),
         (select decrypted_secret from vault.decrypted_secrets where name = 'push_cron')
$function$;

CREATE OR REPLACE FUNCTION public.push_pubkey()
 RETURNS text
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select decrypted_secret from vault.decrypted_secrets where name = 'vapid_public'
$function$;

CREATE OR REPLACE FUNCTION public.push_set_vapid(pub text, priv text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if exists (select 1 from vault.secrets where name = 'vapid_private') then return; end if;
  perform vault.create_secret(pub, 'vapid_public');
  perform vault.create_secret(priv, 'vapid_private');
end $function$;

CREATE OR REPLACE FUNCTION public.push_targets(kind text)
 RETURNS TABLE(endpoint text, p256dh text, auth text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with t as (select (now() at time zone 'Asia/Seoul')::date as d, extract(hour from now() at time zone 'Asia/Seoul')::int as h)
  select s.endpoint, s.p256dh, s.auth from public.push_subs s, t
  where case kind
    when 'morning' then s.player_id is not null and s.morning and s.morning_at = t.h
      and not exists (select 1 from public.wellness w where w.player_id = s.player_id and w.date = t.d)
    when 'evening' then s.player_id is not null and s.evening and s.evening_at = t.h and t.d = any(s.train_days)
      and not exists (select 1 from public.logs l where l.player_id = s.player_id and l.date = t.d)
    when 'notice' then s.notice
    else false end
$function$;

CREATE OR REPLACE FUNCTION public.push_targets_team(kind text, team text)
 RETURNS TABLE(endpoint text, p256dh text, auth text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select t.endpoint, t.p256dh, t.auth from public.push_targets(kind) t
  join public.push_subs s on s.endpoint = t.endpoint
  join public.profiles p on p.id = s.user_id
  where team is null or p.team_id = team
$function$;

CREATE OR REPLACE FUNCTION public.remove_member(target uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare t public.profiles%rowtype;
begin
  if not private.is_coach() then raise exception '관리자만 할 수 있어요' using errcode = '42501'; end if;
  if target = auth.uid() then raise exception '내 계정은 여기서 없앨 수 없어요' using errcode = '42501'; end if;
  select * into t from public.profiles where id = target;
  if not found then return; end if;
  if t.team_id is distinct from private.my_team() then raise exception '다른 팀 계정이에요' using errcode = '42501'; end if;
  if t.role = 'pending' and t.player_id is not null
     and not exists (select 1 from public.profiles o where o.player_id = t.player_id and o.id <> target) then
    delete from public.players where id = t.player_id;
  end if;
  delete from auth.users where id = target;
end $function$;

CREATE OR REPLACE FUNCTION public.retire_member(target uuid, wipe_all boolean DEFAULT false)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uids uuid[];
begin
  if not private.is_coach() then raise exception '관리자·주장만 할 수 있어요' using errcode = '42501'; end if;
  if private.player_team(target) is distinct from private.my_team() then raise exception '다른 팀 선수예요' using errcode = '42501'; end if;
  if target = private.my_player_id() then raise exception '내 계정은 설정 → 탈퇴로 해 주세요' using errcode = '42501'; end if;
  select array_agg(id) into uids from public.profiles where player_id = target;
  perform private.wipe_personal(target);
  if wipe_all then delete from public.players where id = target;
  else update public.players set alumni = true, left_on = (now() at time zone 'Asia/Seoul')::date, title = null, media = false, number = null, military = false where id = target;
  end if;
  if uids is not null then delete from auth.users where id = any(uids); end if;
end $function$;

CREATE OR REPLACE FUNCTION public.submit_my_info(info jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  me        public.profiles%rowtype;
  pid       uuid;
  v_name    text := btrim(coalesce(info->>'name', ''));
  v_pos     text := info->>'pos';
  v_wexp    text := info->>'weight_exp';
  v_height  numeric := nullif(info->>'height', '')::numeric;
  v_weight  numeric := nullif(info->>'weight', '')::numeric;
  v_exp     numeric := nullif(info->>'exp', '')::numeric;
  v_number  int := nullif(info->>'number', '')::int;
  a_l int := coalesce(nullif(info->>'ankle_l', '')::int, 0);
  a_r int := coalesce(nullif(info->>'ankle_r', '')::int, 0);
  v_inj jsonb := coalesce(info->'injuries', '[]'::jsonb);
  v_pain jsonb := '{}'::jsonb;
  mx jsonb := '{}'::jsonb;
  a text; v jsonb; d int; m int; r boolean; any_flag boolean := false;
  v_adjust jsonb;
begin
  select * into me from public.profiles where id = auth.uid();
  if not found then raise exception '로그인이 필요해요' using errcode = '42501'; end if;
  if not (me.role = 'pending' or me.player_id is null) then
    raise exception '승인된 계정의 정보는 관리자가 수정해요' using errcode = '42501';
  end if;
  if coalesce((info->>'consent')::boolean, false) is not true then raise exception '정보 사용 동의가 필요해요' using errcode = '23514'; end if;
  if v_name = '' or length(v_name) > 20 then raise exception '이름을 1–20자로 입력해 주세요' using errcode = '23514'; end if;
  if v_pos is null or v_pos not in ('OH','MB','OP','S','Li') then raise exception '포지션을 골라 주세요' using errcode = '23514'; end if;
  if v_wexp is not null and v_wexp not in ('none','machine','free','oly') then raise exception '웨이트 경험을 골라 주세요' using errcode = '23514'; end if;
  if v_height is not null and (v_height < 140 or v_height > 220) then raise exception '키를 확인해 주세요' using errcode = '23514'; end if;
  if v_weight is not null and (v_weight < 40 or v_weight > 150) then raise exception '몸무게를 확인해 주세요' using errcode = '23514'; end if;
  if v_exp is not null and (v_exp < 0 or v_exp > 20) then raise exception '배구 경력을 확인해 주세요' using errcode = '23514'; end if;
  if v_number is not null and (v_number < 0 or v_number > 99) then raise exception '등번호는 0–99로 입력해 주세요' using errcode = '23514'; end if;
  if least(a_l, a_r) < 0 or greatest(a_l, a_r) > 30 then raise exception '발목 다친 횟수를 확인해 주세요' using errcode = '23514'; end if;
  if jsonb_typeof(v_inj) <> 'array' or jsonb_array_length(v_inj) > 20 or length(v_inj::text) > 6000 then
    raise exception '부상 이력을 확인해 주세요' using errcode = '23514';
  end if;

  foreach a in array array['knee','shoulder','ankle','back','wrist','finger'] loop
    v := info->'pain'->a;
    if v is null or jsonb_typeof(v) = 'null' then d := 0; m := 0; r := false;
    elsif jsonb_typeof(v) = 'object' then
      d := coalesce(nullif(v->>'d', '')::int, 0); m := coalesce(nullif(v->>'m', '')::int, 0); r := coalesce((v->>'r')::boolean, false);
    else d := coalesce(nullif(v#>>'{}', '')::int, 0); m := 0; r := false;
    end if;
    if least(d, m) < 0 or greatest(d, m) > 10 then raise exception '통증은 0–10으로 입력해 주세요' using errcode = '23514'; end if;
    v_pain := v_pain || jsonb_build_object(a, jsonb_build_object('d', d, 'm', m, 'r', r));
    mx := mx || jsonb_build_object(a, case when r then 10 else greatest(d, m) end);
    if r or greatest(d, m) >= 3 then any_flag := true; end if;
  end loop;

  v_adjust := jsonb_strip_nulls(jsonb_build_object(
    'plyo',     case when (mx->>'ankle')::int >= 3 then 'hold' when (mx->>'knee')::int >= 3 then 'iso' end,
    'overhead', case when (mx->>'shoulder')::int >= 3 then true end,
    'back',     case when (mx->>'back')::int >= 3 then true end,
    'ankleBal', case when a_l + a_r > 0 or exists (select 1 from jsonb_array_elements(v_inj) e where e->>'part' = 'ankle') then true end,
    'refer',    case when any_flag then true end
  ));

  if me.player_id is null then
    insert into public.players (name, pos, year, height, weight, exp, weight_exp, adjust, number, sort)
    values (v_name, v_pos, nullif(btrim(coalesce(info->>'year', '')), ''), v_height, v_weight, v_exp, v_wexp, v_adjust, v_number,
            (select coalesce(max(sort), 0) + 1 from public.players))
    returning id into pid;
    update public.profiles set player_id = pid where id = me.id;
  else
    pid := me.player_id;
    update public.players
       set name = v_name, pos = v_pos, year = nullif(btrim(coalesce(info->>'year', '')), ''),
           height = v_height, weight = v_weight, exp = v_exp, weight_exp = v_wexp, adjust = v_adjust, number = v_number
     where id = pid;
  end if;

  insert into public.health (player_id, ankle_l, ankle_r, ankle_last, knee_injury, pain, injuries, note, consent, updated_at)
  values (pid, a_l, a_r, nullif(btrim(coalesce(info->>'ankle_last', '')), ''),
          exists (select 1 from jsonb_array_elements(v_inj) e where e->>'part' = 'knee'),
          v_pain, v_inj, nullif(btrim(coalesce(info->>'note', '')), ''), true, now())
  on conflict (player_id) do update
    set ankle_l = excluded.ankle_l, ankle_r = excluded.ankle_r, ankle_last = excluded.ankle_last,
        knee_injury = excluded.knee_injury, pain = excluded.pain, injuries = excluded.injuries, note = excluded.note,
        consent = true, updated_at = now();
  return pid;
end;
$function$;

CREATE OR REPLACE FUNCTION public.switch_team(t text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if not coalesce((select super from public.profiles where id = auth.uid()), false) then raise exception '총관리자만 할 수 있어요' using errcode = '42501'; end if;
  if not exists (select 1 from public.teams where id = t) then raise exception '팀을 확인해 주세요' using errcode = '23514'; end if;
  update public.profiles set team_id = t where id = auth.uid();
end $function$;

CREATE OR REPLACE FUNCTION public.update_my_injuries(injuries jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare pid uuid := private.my_player_id();
begin
  if pid is null or private.my_role() not in ('player', 'coach') then raise exception '권한이 없어요' using errcode = '42501'; end if;
  if jsonb_typeof(injuries) <> 'array' or jsonb_array_length(injuries) > 20 or length(injuries::text) > 6000 then
    raise exception '부상 이력을 확인해 주세요' using errcode = '23514';
  end if;
  insert into public.health (player_id, injuries, knee_injury, updated_at)
    values (pid, injuries, exists (select 1 from jsonb_array_elements(injuries) e where e->>'part' = 'knee'), now())
  on conflict (player_id) do update set injuries = excluded.injuries, knee_injury = excluded.knee_injury, updated_at = now();
end $function$;

CREATE OR REPLACE FUNCTION public.update_my_profile(info jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  pid uuid := private.my_player_id();
  v_height numeric := nullif(info->>'height', '')::numeric;
  v_weight numeric := nullif(info->>'weight', '')::numeric;
  v_exp numeric := nullif(info->>'exp', '')::numeric;
  v_wexp text := nullif(info->>'weight_exp', '');
  v_year text := nullif(btrim(coalesce(info->>'year', '')), '');
begin
  if pid is null or private.my_role() not in ('player', 'coach') then raise exception '권한이 없어요' using errcode = '42501'; end if;
  if v_height is not null and (v_height < 140 or v_height > 220) then raise exception '키를 확인해 주세요' using errcode = '23514'; end if;
  if v_weight is not null and (v_weight < 40 or v_weight > 150) then raise exception '몸무게를 확인해 주세요' using errcode = '23514'; end if;
  if v_exp is not null and (v_exp < 0 or v_exp > 20) then raise exception '배구 경력을 확인해 주세요' using errcode = '23514'; end if;
  if v_wexp is not null and v_wexp not in ('none', 'machine', 'free', 'oly') then raise exception '웨이트 경험을 골라 주세요' using errcode = '23514'; end if;
  if v_year is not null and length(v_year) > 10 then raise exception '학년을 확인해 주세요' using errcode = '23514'; end if;
  update public.players set year = v_year, exp = v_exp, weight_exp = coalesce(v_wexp, weight_exp), height = null, weight = null where id = pid;
  insert into public.player_private (player_id, height, weight, updated_at) values (pid, v_height, v_weight, now())
    on conflict (player_id) do update set height = excluded.height, weight = excluded.weight, updated_at = now();
end $function$
;

-- 함수 실행 권한: 앱용 RPC 만 로그인 사용자에게, 알림 함수는 service_role 전용
revoke execute on all functions in schema public from public, anon;
grant execute on function public.jp_sync_now() to authenticated;
grant execute on function public.leave_team() to authenticated;
grant execute on function public.push_pubkey() to authenticated;
grant execute on function public.remove_member(uuid) to authenticated;
grant execute on function public.retire_member(uuid, boolean) to authenticated;
grant execute on function public.submit_my_info(jsonb) to authenticated;
grant execute on function public.switch_team(text) to authenticated;
grant execute on function public.update_my_injuries(jsonb) to authenticated;
grant execute on function public.update_my_profile(jsonb) to authenticated;
revoke execute on function public.push_gone(text) from authenticated;
revoke execute on function public.push_keys() from authenticated;
revoke execute on function public.push_set_vapid(text, text) from authenticated;
revoke execute on function public.push_targets(text) from authenticated;
revoke execute on function public.push_targets_team(text, text) from authenticated;

-- ========== 5. 트리거 ==========
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION private.handle_new_user();
CREATE TRIGGER health_custom_guard BEFORE INSERT OR UPDATE ON public.health FOR EACH ROW EXECUTE FUNCTION private.guard_health_custom();
CREATE TRIGGER notices_push AFTER INSERT ON public.notices FOR EACH ROW EXECUTE FUNCTION private.notice_push();
CREATE TRIGGER players_body_private BEFORE INSERT OR UPDATE OF height, weight ON public.players FOR EACH ROW EXECUTE FUNCTION private.move_body_private();
CREATE TRIGGER jp_skip_old BEFORE INSERT ON public.jp_videos FOR EACH ROW EXECUTE FUNCTION private.jp_skip_old();

-- ========== 6. 행 단위 보안 (RLS) ==========
-- 팀 표는 restrictive "team scope" 로 내 팀 행만. private.can(x) 은 관리자(coach)에게 항상 true, is_member() 는 관리자 포함
-- 개인 기록 읽기 = 본인 + 맡은 직책(can), 쓰기 = 본인 + 관리자. 2026-10-25 에 같은 뜻의 정책을 합쳐 133 → 118개 (직책별 읽기·쓰기 결과는 그대로)
alter table public.absences enable row level security;
alter table public.day_picks enable row level security;
alter table public.entries enable row level security;
alter table public.event_votes enable row level security;
alter table public.events enable row level security;
alter table public.friendlies enable row level security;
alter table public.health enable row level security;
alter table public.jp_matches enable row level security;
alter table public.jp_results enable row level security;
alter table public.jp_schools enable row level security;
alter table public.jp_sources enable row level security;
alter table public.jp_videos enable row level security;
alter table public.lift_sets enable row level security;
alter table public.lineups enable row level security;
alter table public.logs enable row level security;
alter table public.notices enable row level security;
alter table public.open_sessions enable row level security;
alter table public.open_votes enable row level security;
alter table public.pain_checks enable row level security;
alter table public.player_contacts enable row level security;
alter table public.player_private enable row level security;
alter table public.players enable row level security;
alter table public.practice_plans enable row level security;
alter table public.practice_times enable row level security;
alter table public.profiles enable row level security;
alter table public.program_edits enable row level security;
alter table public.push_subs enable row level security;
alter table public.scout_events enable row level security;
alter table public.scout_matches enable row level security;
alter table public.scout_points enable row level security;
alter table public.team_off enable row level security;
alter table public.teams enable row level security;
alter table public.tests enable row level security;
alter table public.training_notes enable row level security;
alter table public.videos enable row level security;
alter table public.wellness enable row level security;

create policy "team scope" on public.absences as restrictive
  using ((private.player_team(player_id) = ( SELECT private.my_team() AS my_team)))
  with check ((private.player_team(player_id) = ( SELECT private.my_team() AS my_team)));
create policy "coach or self deletes absences" on public.absences for delete to authenticated
  using ((private.is_coach() OR ((private.my_role() = 'player'::text) AND (player_id = private.my_player_id()))));
create policy "coach or self inserts absences" on public.absences for insert to authenticated
  with check ((private.is_coach() OR ((private.my_role() = 'player'::text) AND (player_id = private.my_player_id()) AND (author = ( SELECT auth.uid() AS uid)))));
create policy "self or attend reads absences" on public.absences for select to authenticated
  using (((private.is_member() AND (player_id = private.my_player_id())) OR private.can('attend'::text)));
create policy "coach or self updates absences" on public.absences for update to authenticated
  using ((private.is_coach() OR ((private.my_role() = 'player'::text) AND (player_id = private.my_player_id()))))
  with check ((private.is_coach() OR ((private.my_role() = 'player'::text) AND (player_id = private.my_player_id()))));
create policy "team scope" on public.day_picks as restrictive
  using ((private.player_team(player_id) = ( SELECT private.my_team() AS my_team)))
  with check ((private.player_team(player_id) = ( SELECT private.my_team() AS my_team)));
create policy "coach or self deletes day_picks" on public.day_picks for delete
  using ((private.is_coach() OR ((private.my_role() = 'player'::text) AND (player_id = private.my_player_id()))));
create policy "coach or self inserts day_picks" on public.day_picks for insert
  with check ((private.is_coach() OR ((private.my_role() = 'player'::text) AND (player_id = private.my_player_id()))));
create policy "coach or self reads day_picks" on public.day_picks for select
  using ((private.is_coach() OR (private.is_member() AND (player_id = private.my_player_id()))));
create policy "coach or self updates day_picks" on public.day_picks for update
  using ((private.is_coach() OR ((private.my_role() = 'player'::text) AND (player_id = private.my_player_id()))))
  with check ((private.is_coach() OR ((private.my_role() = 'player'::text) AND (player_id = private.my_player_id()))));
create policy "schedule writes entries" on public.entries to authenticated
  using (private.can('schedule'::text))
  with check (private.can('schedule'::text));
create policy "team scope" on public.entries as restrictive
  using ((private.player_team(player_id) = ( SELECT private.my_team() AS my_team)))
  with check ((private.player_team(player_id) = ( SELECT private.my_team() AS my_team)));
create policy "members read entries" on public.entries for select to authenticated
  using (private.is_member());
create policy "team scope" on public.event_votes as restrictive
  using ((private.player_team(player_id) = ( SELECT private.my_team() AS my_team)))
  with check ((private.player_team(player_id) = ( SELECT private.my_team() AS my_team)));
create policy "votes mine" on public.event_votes to authenticated
  using ((player_id = private.my_player_id()))
  with check ((player_id = private.my_player_id()));
create policy "votes read" on public.event_votes for select to authenticated
  using (private.is_member());
create policy "schedule writes events" on public.events to authenticated
  using (private.can('schedule'::text))
  with check (private.can('schedule'::text));
create policy "team scope" on public.events as restrictive
  using ((team_id = ( SELECT private.my_team() AS my_team)))
  with check ((team_id = ( SELECT private.my_team() AS my_team)));
create policy "members read events" on public.events for select
  using (private.is_member());
create policy "schedule writes friendlies" on public.friendlies to authenticated
  using (private.can('schedule'::text))
  with check (private.can('schedule'::text));
create policy "team scope" on public.friendlies as restrictive
  using ((team_id = ( SELECT private.my_team() AS my_team)))
  with check ((team_id = ( SELECT private.my_team() AS my_team)));
create policy "members read friendlies" on public.friendlies for select to authenticated
  using (private.is_member());
create policy "coach writes health" on public.health
  using (private.is_coach())
  with check (private.is_coach());
create policy "team scope" on public.health as restrictive
  using ((private.player_team(player_id) = ( SELECT private.my_team() AS my_team)))
  with check ((private.player_team(player_id) = ( SELECT private.my_team() AS my_team)));
create policy "self or training reads health" on public.health for select to authenticated
  using (((player_id = private.my_player_id()) OR private.can('training'::text)));
create policy "training writes health" on public.health for update to authenticated
  using (private.can('training'::text))
  with check (private.can('training'::text));
create policy "members read" on public.jp_matches for select to authenticated
  using (private.is_member());
create policy "members read" on public.jp_results for select to authenticated
  using (private.is_member());
create policy "members read" on public.jp_schools for select to authenticated
  using (private.is_member());
create policy "coach del" on public.jp_sources for delete to authenticated
  using (private.is_coach());
create policy "coach add" on public.jp_sources for insert to authenticated
  with check (private.is_coach());
create policy "members read" on public.jp_sources for select to authenticated
  using (private.is_member());
create policy "members read" on public.jp_videos for select to authenticated
  using (private.is_member());
create policy "team scope" on public.lift_sets as restrictive
  using ((private.player_team(player_id) = ( SELECT private.my_team() AS my_team)))
  with check ((private.player_team(player_id) = ( SELECT private.my_team() AS my_team)));
create policy "coach or self deletes lift_sets" on public.lift_sets for delete
  using ((private.is_coach() OR ((private.my_role() = 'player'::text) AND (player_id = private.my_player_id()) AND (author = ( SELECT auth.uid() AS uid)))));
create policy "coach or self inserts lift_sets" on public.lift_sets for insert
  with check ((private.is_coach() OR ((private.my_role() = 'player'::text) AND (player_id = private.my_player_id()) AND (author = ( SELECT auth.uid() AS uid)))));
create policy "self or training reads lift_sets" on public.lift_sets for select to authenticated
  using (((private.is_member() AND (player_id = private.my_player_id())) OR private.can('training'::text)));
create policy "schedule writes lineups" on public.lineups to authenticated
  using (private.can('schedule'::text))
  with check (private.can('schedule'::text));
create policy "team scope" on public.lineups as restrictive to authenticated
  using ((team_id = ( SELECT private.my_team() AS my_team)))
  with check ((team_id = ( SELECT private.my_team() AS my_team)));
create policy "members read lineups" on public.lineups for select to authenticated
  using (private.is_member());
create policy "team scope" on public.logs as restrictive
  using ((private.player_team(player_id) = ( SELECT private.my_team() AS my_team)))
  with check ((private.player_team(player_id) = ( SELECT private.my_team() AS my_team)));
create policy "coach deletes logs" on public.logs for delete
  using (private.is_coach());
create policy "coach or self inserts logs" on public.logs for insert
  with check ((private.is_coach() OR ((private.my_role() = 'player'::text) AND (player_id = private.my_player_id()) AND (author = ( SELECT auth.uid() AS uid)))));
create policy "self or training reads logs" on public.logs for select to authenticated
  using (((private.is_member() AND (player_id = private.my_player_id())) OR private.can('training'::text)));
create policy "notice writes notices" on public.notices to authenticated
  using (private.can('notice'::text))
  with check (private.can('notice'::text));
create policy "team scope" on public.notices as restrictive
  using ((team_id = ( SELECT private.my_team() AS my_team)))
  with check ((team_id = ( SELECT private.my_team() AS my_team)));
create policy "members read notices" on public.notices for select to authenticated
  using (private.is_member());
create policy "open write" on public.open_sessions to authenticated
  using (private.can('attend'::text))
  with check (private.can('attend'::text));
create policy "team scope" on public.open_sessions as restrictive
  using ((team_id = ( SELECT private.my_team() AS my_team)))
  with check ((team_id = ( SELECT private.my_team() AS my_team)));
create policy "open read" on public.open_sessions for select to authenticated
  using (private.is_member());
create policy "team scope" on public.open_votes as restrictive
  using ((private.player_team(player_id) = ( SELECT private.my_team() AS my_team)))
  with check ((private.player_team(player_id) = ( SELECT private.my_team() AS my_team)));
create policy "votes mine" on public.open_votes to authenticated
  using ((player_id = private.my_player_id()))
  with check ((player_id = private.my_player_id()));
create policy "votes read" on public.open_votes for select to authenticated
  using (private.is_member());
create policy "team scope" on public.pain_checks as restrictive
  using ((private.player_team(player_id) = ( SELECT private.my_team() AS my_team)))
  with check ((private.player_team(player_id) = ( SELECT private.my_team() AS my_team)));
create policy "coach or self removes pain checks" on public.pain_checks for delete
  using ((private.is_coach() OR ((private.my_role() = 'player'::text) AND (player_id = private.my_player_id()) AND (author = ( SELECT auth.uid() AS uid)))));
create policy "coach or self inserts pain checks" on public.pain_checks for insert
  with check ((private.is_coach() OR ((private.my_role() = 'player'::text) AND (player_id = private.my_player_id()) AND (author = ( SELECT auth.uid() AS uid)))));
create policy "self or training reads pain_checks" on public.pain_checks for select to authenticated
  using (((private.is_member() AND (player_id = private.my_player_id())) OR private.can('training'::text)));
create policy "team scope" on public.player_contacts as restrictive
  using ((private.player_team(player_id) = ( SELECT private.my_team() AS my_team)))
  with check ((private.player_team(player_id) = ( SELECT private.my_team() AS my_team)));
create policy "contacts insert" on public.player_contacts for insert to authenticated
  with check (((player_id = private.my_player_id()) OR private.is_coach()));
create policy "contacts read" on public.player_contacts for select to authenticated
  using (((player_id = private.my_player_id()) OR private.can('roster'::text)));
create policy "contacts update" on public.player_contacts for update to authenticated
  using (((player_id = private.my_player_id()) OR private.is_coach()))
  with check (((player_id = private.my_player_id()) OR private.is_coach()));
create policy "private write coach" on public.player_private to authenticated
  using (private.is_coach())
  with check (private.is_coach());
create policy "team scope" on public.player_private as restrictive
  using ((private.player_team(player_id) = ( SELECT private.my_team() AS my_team)))
  with check ((private.player_team(player_id) = ( SELECT private.my_team() AS my_team)));
create policy "private read" on public.player_private for select to authenticated
  using (((player_id = private.my_player_id()) OR private.is_coach() OR private.can('training'::text)));
create policy "coach writes players" on public.players
  using (private.is_coach())
  with check (private.is_coach());
create policy "team scope" on public.players as restrictive
  using ((team_id = ( SELECT private.my_team() AS my_team)))
  with check ((team_id = ( SELECT private.my_team() AS my_team)));
create policy "members or self read players" on public.players for select to authenticated
  using ((private.is_member() OR (id = private.my_player_id())));
create policy "practice write" on public.practice_plans to authenticated
  using (private.can('practice'::text))
  with check (private.can('practice'::text));
create policy "team scope" on public.practice_plans as restrictive
  using ((team_id = ( SELECT private.my_team() AS my_team)))
  with check ((team_id = ( SELECT private.my_team() AS my_team)));
create policy "practice read" on public.practice_plans for select to authenticated
  using (((published AND private.is_member()) OR private.can('practice'::text)));
create policy "schedule writes practice_times" on public.practice_times to authenticated
  using (private.can('attend'::text))
  with check (private.can('attend'::text));
create policy "team scope" on public.practice_times as restrictive
  using ((team_id = ( SELECT private.my_team() AS my_team)))
  with check ((team_id = ( SELECT private.my_team() AS my_team)));
create policy "members read practice_times" on public.practice_times for select to authenticated
  using (private.is_member());
create policy "team scope" on public.profiles as restrictive
  using ((team_id = ( SELECT private.my_team() AS my_team)))
  with check ((team_id = ( SELECT private.my_team() AS my_team)));
create policy "self or coach reads profile" on public.profiles for select
  using (((id = ( SELECT auth.uid() AS uid)) OR private.is_coach()));
create policy "coach updates profiles" on public.profiles for update
  using (private.is_coach())
  with check (private.is_coach());
create policy "program_edits write" on public.program_edits to authenticated
  using (private.can('training'::text))
  with check (private.can('training'::text));
create policy "team scope" on public.program_edits as restrictive
  using ((team_id = ( SELECT private.my_team() AS my_team)))
  with check ((team_id = ( SELECT private.my_team() AS my_team)));
create policy "program_edits read" on public.program_edits for select to authenticated
  using ((((player_id IS NULL) AND private.is_member()) OR (player_id = private.my_player_id()) OR private.can('training'::text)));
create policy "push_subs_del" on public.push_subs for delete to authenticated
  using ((user_id = ( SELECT auth.uid() AS uid)));
create policy "push_subs_ins" on public.push_subs for insert to authenticated
  with check (((user_id = ( SELECT auth.uid() AS uid)) AND ((player_id IS NULL) OR (player_id = ( SELECT private.my_player_id() AS my_player_id)))));
create policy "push_subs_sel" on public.push_subs for select to authenticated
  using ((user_id = ( SELECT auth.uid() AS uid)));
create policy "push_subs_upd" on public.push_subs for update to authenticated
  using ((user_id = ( SELECT auth.uid() AS uid)))
  with check (((user_id = ( SELECT auth.uid() AS uid)) AND ((player_id IS NULL) OR (player_id = ( SELECT private.my_player_id() AS my_player_id)))));
create policy "team scope" on public.scout_events as restrictive
  using ((private.scout_team(match_id) = ( SELECT private.my_team() AS my_team)))
  with check ((private.scout_team(match_id) = ( SELECT private.my_team() AS my_team)));
create policy "scout events del" on public.scout_events for delete to authenticated
  using (((author = ( SELECT auth.uid() AS uid)) OR private.can('analysis'::text)));
create policy "scout events add" on public.scout_events for insert to authenticated
  with check ((private.is_member() AND (author = ( SELECT auth.uid() AS uid))));
create policy "scout events read" on public.scout_events for select to authenticated
  using (private.is_member());
create policy "scout events fix" on public.scout_events for update to authenticated
  using (((author = ( SELECT auth.uid() AS uid)) OR private.can('analysis'::text)))
  with check (((author = ( SELECT auth.uid() AS uid)) OR private.can('analysis'::text)));
create policy "scout write" on public.scout_matches to authenticated
  using (private.can('analysis'::text))
  with check (private.can('analysis'::text));
create policy "team scope" on public.scout_matches as restrictive
  using ((team_id = ( SELECT private.my_team() AS my_team)))
  with check ((team_id = ( SELECT private.my_team() AS my_team)));
create policy "scout read" on public.scout_matches for select to authenticated
  using (private.is_member());
create policy "team scope" on public.scout_points as restrictive
  using ((private.scout_team(match_id) = ( SELECT private.my_team() AS my_team)))
  with check ((private.scout_team(match_id) = ( SELECT private.my_team() AS my_team)));
create policy "points del" on public.scout_points for delete to authenticated
  using (((author = ( SELECT auth.uid() AS uid)) OR private.can('analysis'::text)));
create policy "points add" on public.scout_points for insert to authenticated
  with check ((private.is_member() AND (author = ( SELECT auth.uid() AS uid))));
create policy "points read" on public.scout_points for select to authenticated
  using (private.is_member());
create policy "points fix" on public.scout_points for update to authenticated
  using (((author = ( SELECT auth.uid() AS uid)) OR private.can('analysis'::text)))
  with check (((author = ( SELECT auth.uid() AS uid)) OR private.can('analysis'::text)));
create policy "schedule writes team_off" on public.team_off to authenticated
  using (private.can('attend'::text))
  with check (private.can('attend'::text));
create policy "team scope" on public.team_off as restrictive
  using ((team_id = ( SELECT private.my_team() AS my_team)))
  with check ((team_id = ( SELECT private.my_team() AS my_team)));
create policy "members read team_off" on public.team_off for select
  using (private.is_member());
create policy "teams read" on public.teams for select to anon,authenticated
  using (true);
create policy "coach writes tests" on public.tests
  using (private.is_coach())
  with check (private.is_coach());
create policy "team scope" on public.tests as restrictive
  using ((private.player_team(player_id) = ( SELECT private.my_team() AS my_team)))
  with check ((private.player_team(player_id) = ( SELECT private.my_team() AS my_team)));
create policy "player deletes own core tests" on public.tests for delete
  using (((private.my_role() = 'player'::text) AND (player_id = private.my_player_id()) AND (author = ( SELECT auth.uid() AS uid))));
create policy "training deletes tests" on public.tests for delete to authenticated
  using (private.can('training'::text));
create policy "player inserts own tests" on public.tests for insert to authenticated
  with check (((private.my_role() = 'player'::text) AND (player_id = private.my_player_id()) AND (author = ( SELECT auth.uid() AS uid))));
create policy "members read tests" on public.tests for select
  using (private.is_member());
create policy "training edits tests" on public.tests for update to authenticated
  using (private.can('training'::text))
  with check (private.can('training'::text));
create policy "notes self" on public.training_notes to authenticated
  using ((player_id = private.my_player_id()))
  with check ((player_id = private.my_player_id()));
create policy "team scope" on public.training_notes as restrictive
  using ((private.player_team(player_id) = ( SELECT private.my_team() AS my_team)))
  with check ((private.player_team(player_id) = ( SELECT private.my_team() AS my_team)));
create policy "notes shared read" on public.training_notes for select to authenticated
  using ((shared AND private.can('practice'::text)));
create policy "team scope" on public.videos as restrictive
  using ((team_id = ( SELECT private.my_team() AS my_team)))
  with check ((team_id = ( SELECT private.my_team() AS my_team)));
create policy "videos write" on public.videos to authenticated
  using (private.can('video'::text))
  with check (private.can('video'::text));
create policy "videos read" on public.videos for select to authenticated
  using (private.is_member());
create policy "team scope" on public.wellness as restrictive
  using ((private.player_team(player_id) = ( SELECT private.my_team() AS my_team)))
  with check ((private.player_team(player_id) = ( SELECT private.my_team() AS my_team)));
create policy "coach or self deletes wellness" on public.wellness for delete to authenticated
  using ((private.is_coach() OR ((private.my_role() = 'player'::text) AND (player_id = private.my_player_id()))));
create policy "coach or self inserts wellness" on public.wellness for insert to authenticated
  with check ((private.is_coach() OR ((private.my_role() = 'player'::text) AND (player_id = private.my_player_id()) AND (author = ( SELECT auth.uid() AS uid)))));
create policy "self or training reads wellness" on public.wellness for select to authenticated
  using (((private.is_member() AND (player_id = private.my_player_id())) OR private.can('training'::text)));
create policy "coach or self updates wellness" on public.wellness for update to authenticated
  using ((private.is_coach() OR ((private.my_role() = 'player'::text) AND (player_id = private.my_player_id()))))
  with check ((private.is_coach() OR ((private.my_role() = 'player'::text) AND (player_id = private.my_player_id()))));

-- ========== 6b. 현 대회 결과 (jp-pref 가 채움) ==========
create table public.jp_pref_matches (
  id bigserial primary key,
  pref text not null, tourn text not null, year smallint not null,
  gender text not null check (gender in ('m','w')),
  rnd text, head text,
  a_name text not null, b_name text not null, a_sets smallint, b_sets smallint,
  src text not null
);
create index jp_pref_matches_pref on public.jp_pref_matches (pref, gender);
alter table public.jp_pref_matches enable row level security;
create policy "members read" on public.jp_pref_matches for select to authenticated using (private.is_member());

-- 4강 이상: 결승 승 1 · 패 2, 4강·대표결정전 승자·결승 리그 상위 4팀 3 (결승 없이 리그면 1위 = 1)
create view public.jp_pref_top with (security_invoker = true) as
with m as (
  select pref, gender, tourn, year, src, rnd,
    case when a_sets > b_sets then a_name else b_name end w,
    case when a_sets > b_sets then b_name else a_name end l
  from public.jp_pref_matches where a_sets is distinct from b_sets
), fl as (
  select pref, gender, tourn, year, src, name, sum(win) wins from (
    select pref, gender, tourn, year, src, w name, 1 win from m where rnd = 'FL'
    union all select pref, gender, tourn, year, src, l, 0 from m where rnd = 'FL') x
  group by 1,2,3,4,5,6
), flr as (select *, rank() over (partition by src, gender order by wins desc) rk from fl
), t as (
  select pref, gender, tourn, year, src, w name, 1 place from m where rnd = 'F'
  union all select pref, gender, tourn, year, src, l, 2 from m where rnd = 'F'
  union all select pref, gender, tourn, year, src, l, 3 from m where rnd = 'SF'
  union all select pref, gender, tourn, year, src, w, 3 from m where rnd = 'SF'
  union all select pref, gender, tourn, year, src, w, 3 from m where rnd = 'REP'
  union all select pref, gender, tourn, year, src, name,
    case when rk = 1 and not exists (select 1 from m where m.src = flr.src and m.gender = flr.gender and m.rnd = 'F') then 1 else 3 end
  from flr where rk <= 4
)
select pref, gender, tourn, year, src, btrim(regexp_replace(name, '(高等学校|高校|高)$', '')) name, min(place) place
from t group by 1,2,3,4,5,6;

create or replace function private.jp_pref_call(cats jsonb default null) returns bigint
language sql security definer set search_path = '' as $$
  select net.http_post(
    url := 'https://juhcaodotxspzzzfzrnt.supabase.co/functions/v1/jp-pref',
    body := case when cats is null then '{}'::jsonb else jsonb_build_object('cats', cats) end,
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron', (select decrypted_secret from vault.decrypted_secrets where name = 'push_cron')),
    timeout_milliseconds := 150000)
$$;

-- ========== 6c. 고교 랭킹 · 직책 여러 개 ==========
create or replace function private.jp_norm(t text) returns text language sql immutable set search_path = '' as $$
  select regexp_replace(regexp_replace(regexp_replace(regexp_replace(regexp_replace(
    regexp_replace(btrim(coalesce(t, '')), '(高等学校|高校|高)$', ''),
    '女$', '女子'), '実$', '実業'), '商$', '商業'), '工$', '工業'), '大附$', '大附属')
$$;
-- 대회 결과의 학교 이름 → jp_schools.id (같은 현 우선, 현을 모르면 이름이 하나뿐일 때만)
create or replace function private.jp_sid(n text, p text, g text) returns text language sql stable set search_path = '' as $$
  with c as (
    select s.id, s.pref from public.jp_schools s
    where s.gender in (g, 'mw') and (p is null or s.pref = p)
      and (private.jp_norm(s.name_ja) = private.jp_norm(n) or n = any(s.aliases)
        or exists (select 1 from unnest(s.aliases) a where a not like 're:%' and private.jp_norm(a) = private.jp_norm(n))
        or exists (select 1 from unnest(s.aliases) a where a like 're:%' and n ~ substr(a, 4))))
  select case when p is not null or (select count(*) from c) = 1 then (select id from c limit 1) end
$$;
-- 일본 고교 랭킹: 전국대회(하루코·인터하이·국민스포츠대회 단독 학교 대표)에서 간 곳 + 현 대회 4강 이상
-- 최근 가중 = 선수 겹침 기준 (2026-10-28): 학년도(4월~3월, 1월 하루코는 지난 학년도) 이번 ×1 · 1년 전 ×2/3 · 2년 전 ×1/3 · 그 전 0
-- 점수: 우승 100 · 준우승 70 · 4강 50 · 8강 32 · 16강 20 · 32강 10 · 출전 5 (국민스포츠대회는 한 학교가 현 대표로 나간 경우만 ×0.8) / 지역대회 15·10·6 · 현 대회 3·2·1
create materialized view public.jp_rank as
with mt as (
  select tourn, year, gender, rnd, a_name n, a_pref p, a_sets > b_sets won from public.jp_matches where a_sets is distinct from b_sets
  union all
  select tourn, year, gender, rnd, b_name, b_pref, b_sets > a_sets from public.jp_matches where a_sets is distinct from b_sets
), mt2 as (
  select tourn, year, gender, rnd, won,
    case when tourn = 'kokutai' then coalesce(substring(n from '\((.+?)\)'), '') else n end n, p,
    case rnd when 'group' then 0 when 'R1' then 1 when 'rep' then 1 when 'R2' then 2 when 'R3' then 3 when 'QF' then 4 when 'SF' then 5 when '3rd' then 5 when 'F' then 6 else 0 end
      + case when tourn = 'kokutai' and rnd in ('R1', 'R2') then 1 else 0 end d
  from mt
), st as (
  select tourn, year, gender, sid, max(d + case when won and rnd <> '3rd' then 1 else 0 end) lvl
  from (select *, private.jp_sid(n, p, gender) sid from mt2 where n <> '') x
  where sid is not null group by 1, 2, 3, 4
), nat as (
  select tourn, year, gender, sid, least(lvl, 7) lvl from st
  union all -- 대진이 없는 해는 역대 4강 표로
  select r.tourn, r.year, r.gender, r.school_id, case r.place when 1 then 7 when 2 then 6 else 5 end
  from public.jp_results r
  where r.school_id is not null and not exists (select 1 from public.jp_matches m where m.tourn = r.tourn and m.year = r.year and m.gender = r.gender)
), cur as (
  select case when extract(month from now()) >= 4 then extract(year from now())::int else extract(year from now())::int - 1 end sy
), pts as (
  select sid, gender, tourn, year, lvl,
    (case lvl when 7 then 100 when 6 then 70 when 5 then 50 when 4 then 32 when 3 then 20 when 2 then 10 else 5 end)
    * case tourn when 'kokutai' then 0.8 else 1 end
    * case cur.sy - case when tourn = 'haruko' then year - 1 else year end when 0 then 1.0 when 1 then 2.0 / 3 when 2 then 1.0 / 3 else 0 end p
  from nat, cur
), pref as (
  select private.jp_sid(name, pref, gender) sid, gender,
    -- 지역대회(여러 현): 우승 15 · 준우승 10 · 4강 6 / 현 대회: 우승 3 · 준우승 2 · 4강 1 (현 예선은 전국대회 출전 점수와 겹치고 현마다 수준 차가 커서 작게)
    (case when tourn = 'block' then case place when 1 then 15 when 2 then 10 else 6 end else case place when 1 then 3 when 2 then 2 else 1 end end)
    * case cur.sy - case when tourn = 'haruko' then year - 1 else year end when 0 then 1.0 when 1 then 2.0 / 3 when 2 then 1.0 / 3 else 0 end p
  from public.jp_pref_top, cur
), allp as (
  select sid, gender, p from pts union all select sid, gender, p from pref where sid is not null
), best as ( -- 대표 성적: 가중을 친 점수가 가장 큰 대회
  select distinct on (sid, gender) sid, gender, tourn, year, lvl from pts
  where lvl >= 3 and p > 0
  order by sid, gender, p desc, year desc
), hist as ( -- 전국대회 기록 전부
  select sid, gender, jsonb_agg(jsonb_build_object('t', tourn, 'y', year, 'l', lvl) order by year desc, lvl desc) h
  from (select distinct sid, gender, tourn, year, max(lvl) over (partition by sid, gender, tourn, year) lvl from nat) x group by 1, 2
), tot as (select sid, gender, sum(p) p from allp group by 1, 2)
select t.sid school_id, t.gender, round(t.p::numeric, 1) pts,
  rank() over (partition by t.gender order by t.p desc)::int rk,
  b.tourn best_tourn, b.year best_year, b.lvl best_lvl, coalesce(h.h, '[]') hist
from tot t left join best b on b.sid = t.sid and b.gender = t.gender left join hist h on h.sid = t.sid and h.gender = t.gender;
create unique index jp_rank_pk on public.jp_rank (school_id, gender);
revoke all on public.jp_rank from public, anon;
grant select on public.jp_rank to authenticated;

create or replace function private.jp_rank_refresh() returns void language sql security definer set search_path = '' as $$
  refresh materialized view concurrently public.jp_rank
$$;

-- 직책 여러 개: titles 가 기준, title(대표 직책)·media 는 따라 만듦
create or replace function private.players_titles_sync() returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.titles is not distinct from old.titles
     and (new.title is distinct from old.title or new.media is distinct from old.media) then
    new.titles := array_remove(array[new.title, case when new.media then 'media' end], null);
  end if;
  new.titles := array(select distinct t from unnest(new.titles) t order by t);
  new.title := (select t from unnest(array['admin','captain','vice','treasurer','ops','trainer','analyst']) with ordinality o(t, i) where t = any(new.titles) order by i limit 1);
  new.media := 'media' = any(new.titles);
  return new;
end $$;
create trigger players_titles_sync before insert or update on public.players for each row execute function private.players_titles_sync();
create or replace function public.set_member_titles(target uuid, new_titles text[]) returns void
language plpgsql security definer set search_path = '' as $$
declare v_role text; t text[] := coalesce(new_titles, '{}');
begin
  if not private.is_coach() then raise exception '관리자·주장만 할 수 있어요' using errcode = '42501'; end if;
  if private.player_team(target) is distinct from private.my_team() then raise exception '다른 팀 선수예요' using errcode = '42501'; end if;
  if not t <@ array['admin','captain','vice','ops','treasurer','trainer','analyst','media'] then raise exception '직책을 확인해 주세요' using errcode = '23514'; end if;
  v_role := case when t && array['admin', 'captain'] then 'coach' else 'player' end;
  if target = private.my_player_id() and v_role <> 'coach' then raise exception '내 관리자 권한은 여기서 내려놓을 수 없어요' using errcode = '42501'; end if;
  update public.players set titles = t where id = target;
  update public.profiles set role = v_role where player_id = target and role in ('player', 'coach');
end $$;
revoke all on function public.set_member_titles(uuid, text[]) from public, anon;
grant execute on function public.set_member_titles(uuid, text[]) to authenticated;

-- 선수: 하루코 출전 명단(jp-roster 가 채움) · 대표·수상 선수(손으로)
create table public.jp_roster (
  id bigserial primary key,
  school_id text references public.jp_schools(id) on delete set null,
  team text not null, gender text not null check (gender in ('m','w')),
  tourn text not null, year smallint not null,
  no smallint, name text not null, grade smallint check (grade between 1 and 3), height smallint, cap boolean not null default false,
  src text not null
);
create index jp_roster_school on public.jp_roster (school_id);
alter table public.jp_roster enable row level security;
create policy "members read" on public.jp_roster for select to authenticated using (private.is_member());
create table public.jp_stars (
  id bigserial primary key,
  school_id text not null references public.jp_schools(id) on delete cascade,
  gender text not null check (gender in ('m','w')),
  name text not null, kana text, pos text, height smallint,
  senior_year smallint, -- 3학년이 되는 학년도
  name_ko text, roman text, -- 한글 이름 · JVA 로마자 표기
  team_pos text, -- 팀 포지션이 대표와 다를 때 (예: 팀 S · 대표 L)
  tags text[] not null default '{}',
  src text,
  unique (school_id, name)
);
alter table public.jp_stars enable row level security;
create policy "members read" on public.jp_stars for select to authenticated using (private.is_member());
create or replace function public.jp_roster_link() returns int language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  update public.jp_roster r set school_id = private.jp_sid(r.team, null, r.gender) where r.school_id is null;
  get diagnostics n = row_count; return n;
end $$;
revoke all on function public.jp_roster_link() from public, anon, authenticated;
grant execute on function public.jp_roster_link() to service_role;
create or replace function private.jp_roster_call() returns bigint language sql security definer set search_path = '' as $$
  select net.http_post(
    url := 'https://juhcaodotxspzzzfzrnt.supabase.co/functions/v1/jp-roster',
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron', (select decrypted_secret from vault.decrypted_secrets where name = 'push_cron')),
    timeout_milliseconds := 120000)
$$;

-- 지역 대회 결과 (jp-block 이 채움)
create table public.jp_block_matches (
  id bigserial primary key,
  region text not null, kind text not null, year smallint not null,
  gender text not null check (gender in ('m','w')),
  rnd text, head text,
  a_name text not null, a_pref text, b_name text not null, b_pref text, a_sets smallint, b_sets smallint,
  src text not null
);
create index jp_block_matches_r on public.jp_block_matches (region, year);
alter table public.jp_block_matches enable row level security;
create policy "members read" on public.jp_block_matches for select to authenticated using (private.is_member());
create or replace function private.jp_block_clean() returns trigger language plpgsql set search_path = '' as $$
begin new.a_pref := nullif(regexp_replace(new.a_pref, '[0-9]+$', ''), ''); new.b_pref := nullif(regexp_replace(new.b_pref, '[0-9]+$', ''), ''); return new; end $$;
create trigger jp_block_clean before insert on public.jp_block_matches for each row execute function private.jp_block_clean();
create view public.jp_block_top with (security_invoker = true) as
with m as (
  select region, kind, year, gender, src, rnd,
    case when a_sets > b_sets then a_name else b_name end w, case when a_sets > b_sets then a_pref else b_pref end wp,
    case when a_sets > b_sets then b_name else a_name end l, case when a_sets > b_sets then b_pref else a_pref end lp
  from public.jp_block_matches where a_sets is distinct from b_sets
), fl as (
  select region, kind, year, gender, src, name, pref, sum(win) wins from (
    select region, kind, year, gender, src, w name, wp pref, 1 win from m where rnd = 'FL'
    union all select region, kind, year, gender, src, l, lp, 0 from m where rnd = 'FL') x
  group by 1,2,3,4,5,6,7
), flr as (select *, rank() over (partition by src, gender order by wins desc) rk from fl
), t as (
  select region, kind, year, gender, src, w name, wp pref, 1 place from m where rnd = 'F'
  union all select region, kind, year, gender, src, l, lp, 2 from m where rnd = 'F'
  union all select region, kind, year, gender, src, l, lp, 3 from m where rnd = 'SF'
  union all select region, kind, year, gender, src, w, wp, 3 from m where rnd = 'SF'
  union all select region, kind, year, gender, src, name, pref,
    case when rk = 1 and not exists (select 1 from m where m.src = flr.src and m.gender = flr.gender and m.rnd = 'F') then 1 else 3 end
  from flr where rk <= 4
)
select region, kind, year, gender, src, name, pref, min(place) place, private.jp_sid(name, pref, gender) school_id
from t group by region, kind, year, gender, src, name, pref;
grant select on public.jp_block_top to authenticated;
create or replace function private.jp_block_call() returns bigint language sql security definer set search_path = '' as $$
  select net.http_post(
    url := 'https://juhcaodotxspzzzfzrnt.supabase.co/functions/v1/jp-block',
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron', (select decrypted_secret from vault.decrypted_secrets where name = 'push_cron')),
    timeout_milliseconds := 150000)
$$;

-- ========== 7. 예약 작업 (UTC) ==========
-- push-hourly 매시 정각 (사람마다 고른 시각에 아침·저녁 알림)
-- jp-sync-new 05:00 KST · jp-sync-full 05:30 KST (매일), jp-nat-weekly · jp-retag-weekly · jp-fill-weekly (월 19:00~19:45 UTC → 화요일 새벽), jp-pref-weekly 화 04:15 KST, jp-schools-daily 06:00 KST (하루 60개교)
select cron.schedule('jp-fill-weekly', '45 19 * * 1', 'select private.jp_sync_call(''fill'')');
select cron.schedule('jp-rank-daily', '50 21 * * *', 'select private.jp_rank_refresh()');
select cron.schedule('jp-block-weekly', '10 19 * * 1', 'select private.jp_block_call()');
select cron.schedule('jp-roster-weekly', '20 19 * * 1', 'select private.jp_roster_call()');
select cron.schedule('jp-pref-weekly', '15 19 * * 1', 'select private.jp_pref_call()');
select cron.schedule('jp-schools-daily', '0 21 * * *', 'select private.jp_sync_call(''schools'')');
select cron.schedule('jp-nat-weekly', '0 19 * * 1', 'select private.jp_nat_call()');
select cron.schedule('jp-retag-weekly', '30 19 * * 1', 'select private.jp_sync_call(''retag'')');
select cron.schedule('jp-sync-full', '30 20 * * *', 'select private.jp_sync_call(''full'')');
select cron.schedule('jp-sync-new', '0 20 * * *', 'select private.jp_sync_call(''new'')');
select cron.schedule('push-hourly', '0 * * * *', 'select private.push_call(''morning''); select private.push_call(''evening'');');

-- ========== 8. 팀 기본 행 ==========
insert into public.teams (id, name, label, net_cm, swap_days) values
  ('men', 'SNUVT', '남자부', 243, false),
  ('women', 'SNUVT', '여자부', 224, true)
on conflict (id) do nothing;

-- ========== 교내 대회 (2026-10-26 추가): 1학기 총장배 · 2학기 종합체육대회, 남녀 함께 쓰는 표 ==========
create table public.cups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 60),
  kind text not null check (kind in ('pres', 'gen')),
  start_date date not null,
  end_date date not null,
  place text check (place is null or length(place) <= 60),
  cafe_url text check (cafe_url is null or (length(cafe_url) <= 300 and cafe_url ~ '^https://')),
  note text check (note is null or length(note) <= 500),
  created_at timestamptz not null default now(),
  check (end_date >= start_date)
);
create table public.cup_teams (
  id uuid primary key default gen_random_uuid(),
  cup_id uuid not null references public.cups(id) on delete cascade,
  name text not null check (length(name) between 1 and 40),
  grp text check (grp is null or length(grp) <= 4),
  sort int not null default 9,
  withdrawn boolean not null default false,
  ours boolean not null default false
);
create index cup_teams_cup on public.cup_teams (cup_id);
create table public.cup_matches (
  id uuid primary key default gen_random_uuid(),
  cup_id uuid not null references public.cups(id) on delete cascade,
  date date not null,
  start_time time,
  end_time time,
  stage text not null default 'group' check (stage in ('group', 'r6', 'qf', 'sf', '3rd', 'f', 'etc')),
  label text check (label is null or length(label) <= 40),
  team_a uuid references public.cup_teams(id) on delete set null,
  team_b uuid references public.cup_teams(id) on delete set null,
  a_label text check (a_label is null or length(a_label) <= 20),
  b_label text check (b_label is null or length(b_label) <= 20),
  score text check (score is null or length(score) <= 40),
  winner uuid references public.cup_teams(id) on delete set null,
  refs jsonb not null default '{}'::jsonb -- {ju 주심, bu 부심, s1·s2 선심, rec 기록심} = 이름
);
create index cup_matches_cup on public.cup_matches (cup_id, date);
create table public.cup_avail (
  cup_id uuid not null references public.cups(id) on delete cascade,
  date date not null,
  player_id uuid not null references public.players(id) on delete cascade,
  name text,
  team_id text,
  going boolean not null,
  note text check (note is null or length(note) <= 60),
  updated_at timestamptz not null default now(),
  primary key (cup_id, date, player_id)
);
-- 이름·팀은 선수 표에서 채움 (다른 팀 선수 표는 못 읽으므로)
create or replace function private.cup_avail_fill() returns trigger language plpgsql security definer set search_path to '' as $$
begin
  select p.name, p.team_id into new.name, new.team_id from public.players p where p.id = new.player_id;
  new.updated_at := now();
  return new;
end $$;
create trigger cup_avail_fill before insert or update on public.cup_avail for each row execute function private.cup_avail_fill();
alter table public.cups enable row level security;
alter table public.cup_teams enable row level security;
alter table public.cup_matches enable row level security;
alter table public.cup_avail enable row level security;
create policy "members read cups" on public.cups for select to authenticated using (private.is_member());
create policy "schedule writes cups" on public.cups for all to authenticated using (private.can('schedule')) with check (private.can('schedule'));
create policy "members read cup_teams" on public.cup_teams for select to authenticated using (private.is_member());
create policy "schedule writes cup_teams" on public.cup_teams for all to authenticated using (private.can('schedule')) with check (private.can('schedule'));
create policy "members read cup_matches" on public.cup_matches for select to authenticated using (private.is_member());
create policy "schedule writes cup_matches" on public.cup_matches for all to authenticated using (private.can('schedule')) with check (private.can('schedule'));
create policy "members read cup_avail" on public.cup_avail for select to authenticated using (private.is_member());
create policy "self or schedule writes cup_avail" on public.cup_avail for all to authenticated
  using ((private.is_member() and player_id = private.my_player_id()) or private.can('schedule'))
  with check ((private.is_member() and player_id = private.my_player_id()) or private.can('schedule'));
revoke all on public.cups, public.cup_teams, public.cup_matches, public.cup_avail from anon;
grant select, insert, update, delete on public.cups, public.cup_teams, public.cup_matches, public.cup_avail to authenticated;
-- 심판 배정용 남녀 명단 (이름·팀만, 부원만)
create or replace function public.cup_people()
 returns table (id uuid, name text, team_id text)
 language sql stable security definer set search_path to ''
as $$
  select p.id, p.name, p.team_id from public.players p
  where private.is_member() and not coalesce(p.alumni, false)
  order by p.team_id, p.name
$$;
revoke all on function public.cup_people() from public, anon;
grant execute on function public.cup_people() to authenticated;
alter table public.cups add column if not exists adv int not null default 2 check (adv between 1 and 4); -- 조 n위까지 본선
-- 2026-10-26: OB전(전원 참, 투표 없음) · 교내 대회 가능일 불참 사유
alter table public.events drop constraint events_kind_check;
alter table public.events add constraint events_kind_check check (kind = any (array['major','minor','tryout','off','termend','ob']));
alter table public.cup_avail add column if not exists reason text check (reason is null or reason = any (array['class','sick','personal','etc']));
-- 2026-10-27: 경기 기록 (세트 점수) — 일정 담당·관리자 또는 그 경기 주심·부심·기록심
alter table public.cup_matches add column if not exists sets jsonb;
create or replace function public.cup_score(mid uuid, new_sets jsonb, new_score text, new_winner uuid)
 returns void language plpgsql security definer set search_path to ''
as $$
declare m public.cup_matches; me text;
begin
  select * into m from public.cup_matches where id = mid;
  if m.id is null then raise exception '경기를 찾을 수 없어요'; end if;
  select name into me from public.players where id = private.my_player_id();
  if not (private.can('schedule') or (private.is_member() and me is not null and me in (m.refs->>'ju', m.refs->>'bu', m.refs->>'rec'))) then
    raise exception '권한이 없어요' using errcode = '42501';
  end if;
  if new_winner is not null and not exists (select 1 from public.cup_teams t where t.id = new_winner and t.cup_id = m.cup_id) then
    raise exception '잘못된 팀이에요' using errcode = '23514';
  end if;
  if new_score is not null and length(new_score) > 40 then raise exception '점수가 너무 길어요' using errcode = '23514'; end if;
  update public.cup_matches set sets = new_sets, score = new_score, winner = new_winner where id = mid;
end $$;
revoke all on function public.cup_score(uuid, jsonb, text, uuid) from public, anon;
grant execute on function public.cup_score(uuid, jsonb, text, uuid) to authenticated;
alter table public.cup_teams add column if not exists ko_out boolean not null default false; -- 본선만 기권 (예선 기록은 남기고 다음 순위가 진출)
alter table public.cups add column if not exists picks jsonb not null default '{}'::jsonb; -- 조 1위의 본선 자리 선택 {"B": "6강 1경기"}
-- 2026-10-29: 교내 대회 팀 사진(비공개 버킷 cup-photos) · 대회 공지 문구
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('cup-photos', 'cup-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']) on conflict (id) do nothing;
create policy "members read cup photos" on storage.objects for select to authenticated using (bucket_id = 'cup-photos' and private.is_member());
create policy "members upload cup photos" on storage.objects for insert to authenticated with check (bucket_id = 'cup-photos' and private.is_member());
create policy "owner or schedule delete cup photos" on storage.objects for delete to authenticated using (bucket_id = 'cup-photos' and (owner = auth.uid() or private.can('schedule')));
create table public.cup_photos (
  id uuid primary key default gen_random_uuid(),
  cup_id uuid not null references public.cups(id) on delete cascade,
  match_id uuid references public.cup_matches(id) on delete set null,
  team_id uuid not null references public.cup_teams(id) on delete cascade,
  path text not null check (path like 'cup/%' and length(path) <= 200),
  author uuid not null default auth.uid(),
  created_at timestamptz not null default now()
);
create index cup_photos_cup on public.cup_photos (cup_id);
alter table public.cup_photos enable row level security;
create policy "members read cup_photos" on public.cup_photos for select to authenticated using (private.is_member());
create policy "members add cup_photos" on public.cup_photos for insert to authenticated with check (private.is_member() and author = auth.uid());
create policy "owner or schedule delete cup_photos" on public.cup_photos for delete to authenticated using (author = auth.uid() or private.can('schedule'));
revoke all on public.cup_photos from anon;
grant select, insert, delete on public.cup_photos to authenticated;
alter table public.cups add column if not exists notice text check (notice is null or length(notice) <= 2000);
-- 2026-10-29: 전력분석 코트 입력 (예전 VolleyballLogger 방식) — 라인업 · 동작 · 우리/상대 로테 · 점수
alter table public.scout_matches add column if not exists lineup jsonb not null default '{}'::jsonb;
alter table public.scout_matches add column if not exists stage text check (stage is null or length(stage) <= 30);
alter table public.scout_matches add column if not exists recorder text check (recorder is null or length(recorder) <= 30);
alter table public.scout_events add column if not exists action text check (action is null or length(action) <= 30);
alter table public.scout_events add column if not exists detail text check (detail is null or length(detail) <= 30);
alter table public.scout_events add column if not exists rot smallint check (rot is null or rot between 1 and 6);
alter table public.scout_events add column if not exists opp_rot smallint check (opp_rot is null or opp_rot between 1 and 6);
alter table public.scout_events add column if not exists serve text check (serve is null or serve in ('us', 'opp'));
alter table public.scout_events add column if not exists point text check (point is null or point in ('us', 'opp'));
alter table public.scout_events add column if not exists score text check (score is null or length(score) <= 10);
alter table public.scout_events drop constraint if exists scout_events_skill_check;
alter table public.scout_events add constraint scout_events_skill_check check (skill = any (array['serve', 'receive', 'attack', 'block', 'dig', 'set', 'free', 'fault']));
alter table public.scout_points add column if not exists opp_rot smallint check (opp_rot is null or opp_rot between 1 and 6);
alter table public.scout_points add column if not exists event_id uuid references public.scout_events(id) on delete cascade;
-- 2026-10-29: 학사일정 (남녀 함께) · 일정 종류 '개강'
alter table public.events drop constraint events_kind_check;
alter table public.events add constraint events_kind_check check (kind = any (array['major','minor','tryout','off','termend','ob','semstart']));
create table public.terms (
  id text primary key check (id ~ '^\d{4}-[12]$'),
  start_date date,
  end_date date,
  updated_at timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date > start_date)
);
alter table public.terms enable row level security;
create policy "members read terms" on public.terms for select to authenticated using (private.is_member());
create policy "schedule writes terms" on public.terms for all to authenticated using (private.can('schedule')) with check (private.can('schedule'));
revoke all on public.terms from anon;
grant select, insert, update, delete on public.terms to authenticated;
-- 2026-10-29: 경기 기록은 부원 누구나 (cup_score 권한 넓힘)
create or replace function public.cup_score(mid uuid, new_sets jsonb, new_score text, new_winner uuid)
 returns void language plpgsql security definer set search_path to ''
as $$
declare m public.cup_matches;
begin
  select * into m from public.cup_matches where id = mid;
  if m.id is null then raise exception '경기를 찾을 수 없어요'; end if;
  if not (private.is_member() or private.can('schedule')) then raise exception '권한이 없어요' using errcode = '42501'; end if;
  if new_winner is not null and not exists (select 1 from public.cup_teams t where t.id = new_winner and t.cup_id = m.cup_id) then
    raise exception '잘못된 팀이에요' using errcode = '23514';
  end if;
  if new_score is not null and length(new_score) > 40 then raise exception '점수가 너무 길어요' using errcode = '23514'; end if;
  update public.cup_matches set sets = new_sets, score = new_score, winner = new_winner where id = mid;
end $$;
-- 2026-10-29: 경기 기록은 그 경기 기록심 + 관리자·주장·부주장만 (위 cup_score 대신)
create or replace function public.cup_score(mid uuid, new_sets jsonb, new_score text, new_winner uuid)
 returns void language plpgsql security definer set search_path to ''
as $$
declare m public.cup_matches; me text;
begin
  select * into m from public.cup_matches where id = mid;
  if m.id is null then raise exception '경기를 찾을 수 없어요'; end if;
  select name into me from public.players where id = private.my_player_id();
  if not (private.can('schedule') or (private.is_member() and me is not null and me = m.refs->>'rec')) then
    raise exception '권한이 없어요' using errcode = '42501';
  end if;
  if new_winner is not null and not exists (select 1 from public.cup_teams t where t.id = new_winner and t.cup_id = m.cup_id) then
    raise exception '잘못된 팀이에요' using errcode = '23514';
  end if;
  if new_score is not null and length(new_score) > 40 then raise exception '점수가 너무 길어요' using errcode = '23514'; end if;
  update public.cup_matches set sets = new_sets, score = new_score, winner = new_winner where id = mid;
end $$;
-- 2026-10-29: 전력분석 치지직 다시보기 · 경기 기록은 그 경기 주심·부심·기록심 + 관리자·주장·부주장
alter table public.scout_matches add column if not exists vod text check (vod is null or (length(vod) <= 200 and vod ~ '^https://(m\.)?chzzk\.naver\.com/video/[0-9]+'));
create or replace function public.cup_score(mid uuid, new_sets jsonb, new_score text, new_winner uuid)
 returns void language plpgsql security definer set search_path to ''
as $$
declare m public.cup_matches; me text;
begin
  select * into m from public.cup_matches where id = mid;
  if m.id is null then raise exception '경기를 찾을 수 없어요'; end if;
  select name into me from public.players where id = private.my_player_id();
  if not (private.can('schedule') or (private.is_member() and me is not null and me in (m.refs->>'ju', m.refs->>'bu', m.refs->>'rec'))) then
    raise exception '권한이 없어요' using errcode = '42501';
  end if;
  if new_winner is not null and not exists (select 1 from public.cup_teams t where t.id = new_winner and t.cup_id = m.cup_id) then
    raise exception '잘못된 팀이에요' using errcode = '23514';
  end if;
  if new_score is not null and length(new_score) > 40 then raise exception '점수가 너무 길어요' using errcode = '23514'; end if;
  update public.cup_matches set sets = new_sets, score = new_score, winner = new_winner where id = mid;
end $$;

-- 전력분석 코트 입력: 교체 기록 (skill 'sub', zone = 바뀐 자리 1~6, detail = 나간 선수)
alter table public.scout_events drop constraint scout_events_skill_check;
alter table public.scout_events add constraint scout_events_skill_check check (skill = any (array['serve','receive','attack','block','dig','set','free','fault','sub']));

-- 전력분석 = 예전 프로그램: 6/9인제, 랠리, Settings 기록
alter table public.scout_matches add column if not exists division text not null default '6' check (division in ('6','9'));
alter table public.scout_events add column if not exists rally smallint check (rally is null or (rally >= 1 and rally <= 200));
alter table public.scout_events drop constraint scout_events_skill_check;
alter table public.scout_events add constraint scout_events_skill_check check (skill = any (array['serve','receive','attack','block','dig','set','free','fault','sub','cfg']));

-- 대회 실시간 기록 (live.js): 경기마다 랠리 결과만
create table public.live_games (
  id uuid primary key default gen_random_uuid(),
  team_id text not null default private.my_team(),
  ref_kind text not null check (ref_kind in ('event','friendly')),
  ref_id text not null check (char_length(ref_id) <= 64),
  label text check (label is null or char_length(label) <= 40),
  opponent text not null check (char_length(opponent) between 1 and 60),
  sets jsonb not null default '{}'::jsonb,
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index live_games_ref on public.live_games (ref_kind, ref_id);
create table public.live_rallies (
  id uuid primary key default gen_random_uuid(),
  game_id uuid not null references public.live_games(id) on delete cascade,
  set_no smallint not null check (set_no between 1 and 5),
  rot smallint check (rot is null or rot between 1 and 6),
  serve text not null check (serve in ('us','opp')),
  won boolean not null,
  how text check (how is null or char_length(how) <= 12),
  player_id uuid references public.players(id) on delete set null,
  pass text check (pass is null or pass in ('A','B','C')),
  author uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index live_rallies_game on public.live_rallies (game_id, set_no, created_at);
create or replace function private.live_team(g uuid) returns text language sql stable security definer set search_path = '' as $$ select team_id from public.live_games where id = g $$;
alter table public.live_games enable row level security;
alter table public.live_rallies enable row level security;
create policy "team scope" on public.live_games as restrictive for all using (team_id = (select private.my_team())) with check (team_id = (select private.my_team()));
create policy "live read" on public.live_games for select using (private.is_member());
create policy "live write" on public.live_games for all using (private.can('analysis') or private.can('schedule')) with check (private.can('analysis') or private.can('schedule'));
create policy "team scope" on public.live_rallies as restrictive for all using (private.live_team(game_id) = (select private.my_team())) with check (private.live_team(game_id) = (select private.my_team()));
create policy "rally read" on public.live_rallies for select using (private.is_member());
create policy "rally add" on public.live_rallies for insert with check ((private.can('analysis') or private.can('schedule')) and author = (select auth.uid()));
create policy "rally del" on public.live_rallies for delete using (author = (select auth.uid()) or private.can('analysis') or private.can('schedule'));
grant select, insert, update, delete on public.live_games, public.live_rallies to authenticated;

-- 실시간 기록을 우리 선수 플레이 단위로
alter table public.live_rallies alter column won drop not null;
alter table public.live_rallies add column if not exists kind text check (kind is null or kind in ('rcv','atk','blk','srv','set','err','opt','oer'));
alter table public.live_rallies add column if not exists res text check (res is null or char_length(res) <= 8);
alter table public.live_rallies add column if not exists zone smallint check (zone is null or zone between 1 and 6);
alter table public.live_rallies add column if not exists opp_no smallint check (opp_no is null or opp_no between 0 and 99);
alter table public.live_rallies add column if not exists blockers smallint check (blockers is null or blockers between 1 and 3);
alter table public.live_rallies add column if not exists point text check (point is null or point in ('us','opp'));

-- 실시간 기록 버튼판: 우리·상대 둘 다
alter table public.live_rallies add column if not exists side text not null default 'us' check (side in ('us','opp'));
alter table public.live_rallies drop constraint if exists live_rallies_kind_check;
alter table public.live_rallies add constraint live_rallies_kind_check check (kind is null or kind in ('rcv','atk','blk','srv','dig','set','err','opt','oer'));

-- 실시간 기록: 공격 종류 · 떨어진 자리
alter table public.live_rallies add column if not exists atype text check (atype is null or atype in ('w4','o2','q3','pipe','etc'));
alter table public.live_rallies add column if not exists x smallint check (x is null or x between 0 and 100);
alter table public.live_rallies add column if not exists y smallint check (y is null or y between 0 and 100);
alter table public.live_rallies drop constraint if exists live_rallies_zone_check;
alter table public.live_rallies add constraint live_rallies_zone_check check (zone is null or zone between 1 and 9);

-- live_shot
alter table public.live_rallies add column if not exists shot text check (shot is null or shot in ('spike','tip'));

-- live_atype2_miss
alter table public.live_rallies drop constraint if exists live_rallies_atype_check;
alter table public.live_rallies add constraint live_rallies_atype_check check (atype is null or atype in ('lo','lq','ro','rq','a','b','mv','fc','bc','pipe','back','etc','w4','o2','q3'));
alter table public.live_rallies add column if not exists miss text check (miss is null or miss in ('atk','set'));

-- analysis_any_team (분석 팀이 SNU가 아니어도 됨 · 전력분석에서 실시간 경기 분석)
alter table public.live_games drop constraint if exists live_games_ref_kind_check;
alter table public.live_games add constraint live_games_ref_kind_check check (ref_kind in ('event','friendly','scout'));
alter table public.live_games add column if not exists team text check (team is null or char_length(team) between 1 and 60);
alter table public.live_games add column if not exists roster jsonb not null default '{}'::jsonb;
alter table public.scout_matches add column if not exists team text check (team is null or char_length(team) between 1 and 60);

-- live_realtime (실시간 경기 분석: 다른 사람 기록이 바로 보이게)
alter publication supabase_realtime add table public.live_rallies, public.live_games;

-- live_rally_tag (번호 대신 이름표: OH1 · Li …)
alter table public.live_rallies add column if not exists tag text check (tag is null or char_length(tag) between 1 and 8);

-- weight_private (여자부: 몸무게 비공개 → 저장 안 함)
alter table public.player_private add column if not exists weight_private boolean not null default false;
create or replace function public.set_weight_private(on_ boolean) returns void language plpgsql security definer set search_path = '' as $$
declare pid uuid := private.my_player_id();
begin
  if pid is null then raise exception '권한이 없어요' using errcode = '42501'; end if;
  insert into public.player_private (player_id, weight, weight_private, updated_at) values (pid, null, coalesce(on_, false), now())
    on conflict (player_id) do update set weight_private = coalesce(on_, false), weight = case when coalesce(on_, false) then null else public.player_private.weight end, updated_at = now();
  if coalesce(on_, false) then update public.players set weight = null where id = pid; end if;
end $$;
revoke all on function public.set_weight_private(boolean) from public, anon;
grant execute on function public.set_weight_private(boolean) to authenticated;

-- live_setter (세트: 누가 올렸는지 · 세트 점수)
alter table public.live_rallies add column if not exists setter text check (setter is null or char_length(setter) <= 40);
alter table public.live_rallies add column if not exists set_q smallint check (set_q is null or set_q between 1 and 3);

-- live_flow_kinds (캐치 · 넘김 · 세트 이단 · 타법 밀어넣기 · 연타)
alter table public.live_rallies drop constraint if exists live_rallies_kind_check;
alter table public.live_rallies add constraint live_rallies_kind_check check (kind is null or kind in ('rcv','atk','blk','srv','dig','set','err','opt','oer','cat','ovr'));
alter table public.live_rallies drop constraint if exists live_rallies_shot_check;
alter table public.live_rallies add constraint live_rallies_shot_check check (shot is null or shot in ('spike','tip','push','soft'));
alter table public.live_rallies add column if not exists two boolean;

-- live_cover_kind (막힌 공 커버한 사람)
alter table public.live_rallies drop constraint if exists live_rallies_kind_check;
alter table public.live_rallies add constraint live_rallies_kind_check check (kind is null or kind in ('rcv','atk','blk','srv','dig','set','err','opt','oer','cat','ovr','cov'));

-- live_mode (전체 기록 / 라이트)
alter table public.live_games add column if not exists mode text not null default 'full' check (mode in ('full','lite'));

-- live_video_mode (영상 분석 방식 · 서브 종류)
alter table public.live_games drop constraint if exists live_games_mode_check;
alter table public.live_games add constraint live_games_mode_check check (mode in ('full','lite','video'));
alter table public.live_rallies add column if not exists stype text check (stype is null or stype in ('fl','jf','js','un'));

-- live_video_links (영상 분석 방식: 유튜브 · 치지직)
alter table public.live_games add column if not exists yt text check (yt is null or char_length(yt) <= 200);
alter table public.live_games add column if not exists vod text check (vod is null or char_length(vod) <= 200);

-- 일본 고교 영상: 채널 이름 (2026-10-31)
alter table public.jp_videos add column if not exists ch text;
-- 일본 고교 영상: 다른 사이트 재생이 막힌 영상 (oEmbed 401/403/404)
alter table public.jp_videos add column if not exists noembed boolean;
-- 일본 고교: 경기마다 영상 찾아본 시각, 빠진 상대 학교 후보
alter table public.jp_matches add column if not exists searched_at timestamptz;
create table if not exists public.jp_school_cand (
  name text not null, pref text not null, n int not null default 0, g text, status text, wiki text, school_id text, tried_at timestamptz,
  primary key (name, pref)
);
alter table public.jp_school_cand enable row level security;

-- jp_videos.seen_at: published(「N か月前」)를 읽은 때. 제목에 해가 없는 영상은 이것으로 대회 해를 짐작 (그해 전국 대진에 두 학교가 맞붙었을 때만)
alter table public.jp_videos add column if not exists seen_at timestamptz;

-- jp-standings 에지 함수 호출 (하루코·인터하이 역대 결과표 갱신)
create or replace function private.jp_standings_call(body jsonb default '{}'::jsonb)
returns bigint language sql security definer set search_path to '' as $$
  select net.http_post(
    url := 'https://juhcaodotxspzzzfzrnt.supabase.co/functions/v1/jp-standings',
    body := body,
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron', (select decrypted_secret from vault.decrypted_secrets where name = 'push_cron')),
    timeout_milliseconds := 150000)
$$;
revoke all on function private.jp_standings_call(jsonb) from public, anon, authenticated;

-- 일본 고교 영상 전체를 한 번에(배열로 줄여서). RLS 그대로(부르는 사람 권한)
create or replace function public.jp_videos_pack()
returns json language sql stable security invoker set search_path to '' as $$
  select coalesce(json_agg(json_build_array(v.id, v.source, v.title, v.published, v.year, v.tourn, v.gender, v.rnd, v.schools, v.ch, v.len, v.noembed) order by v.added_at desc), '[]'::json)
  from public.jp_videos v
$$;
revoke all on function public.jp_videos_pack() from public, anon;
grant execute on function public.jp_videos_pack() to authenticated;

-- 정리·최적화 (2026-10-31): 외래 키 인덱스, RLS initplan, 검색 경로
create index if not exists cup_avail_player on public.cup_avail (player_id);
create index if not exists cup_matches_team_a on public.cup_matches (team_a);
create index if not exists cup_matches_team_b on public.cup_matches (team_b);
create index if not exists cup_matches_winner on public.cup_matches (winner);
create index if not exists cup_photos_match on public.cup_photos (match_id);
create index if not exists cup_photos_team on public.cup_photos (team_id);
create index if not exists live_games_created_by on public.live_games (created_by);
create index if not exists live_rallies_author on public.live_rallies (author);
create index if not exists live_rallies_player on public.live_rallies (player_id);
create index if not exists scout_points_event on public.scout_points (event_id);
alter policy "members add cup_photos" on public.cup_photos with check (private.is_member() and author = (select auth.uid()));
alter policy "owner or schedule delete cup_photos" on public.cup_photos using (author = (select auth.uid()) or private.can('schedule'));

-- 안 쓰는 것 지움 (2026-10-31): 임시 표·함수, 예전 RPC
drop table if exists private.wiki_req1;
drop function if exists private.urlenc(text);
drop function if exists private.jp_yomi_call(integer);
drop function if exists public.set_member_media(uuid, boolean);
drop function if exists public.set_member_title(uuid, text);

-- ========== 다른 팀 훈련 같이 하기 (2026-11-01) ==========
create table public.guest_votes (
  host_team text not null references public.teams(id),
  date date not null,
  player_id uuid not null references public.players(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint guest_votes_pkey primary key (host_team, date, player_id)
);
create index guest_votes_player on public.guest_votes (player_id);
alter table public.guest_votes enable row level security;
create policy "guest own read" on public.guest_votes for select to authenticated using (player_id = (select private.my_player_id()));
create policy "guest own add" on public.guest_votes for insert to authenticated
  with check (player_id = (select private.my_player_id()) and host_team <> (select private.my_team()) and (select private.is_member()));
create policy "guest own del" on public.guest_votes for delete to authenticated using (player_id = (select private.my_player_id()));
grant select, insert, delete on public.guest_votes to authenticated;
create or replace function public.guest_cal() returns jsonb language sql stable security definer set search_path = '' as $$
  select case when private.is_member() then jsonb_build_object(
    'team', (select jsonb_build_object('id', t.id, 'label', t.label, 'swap_days', t.swap_days) from public.teams t where t.id <> private.my_team() order by t.id limit 1),
    'events', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'name', e.name, 'kind', e.kind, 'start', e.start_date, 'end', e.end_date)), '[]') from public.events e where e.team_id <> private.my_team()),
    'off', (select coalesce(jsonb_agg(o.date), '[]') from public.team_off o where o.team_id <> private.my_team()),
    'times', (select coalesce(jsonb_agg(jsonb_build_object('key', p.key, 'start', to_char(p.start_time, 'HH24:MI'), 'end', to_char(p.end_time, 'HH24:MI'))), '[]') from public.practice_times p where p.team_id <> private.my_team()),
    'fr', (select coalesce(jsonb_agg(distinct f.date), '[]') from public.friendlies f where f.team_id <> private.my_team())
  ) end
$$;
create or replace function public.guest_list() returns table (date date, name text, pos text, team text) language sql stable security definer set search_path = '' as $$
  select g.date, pl.name, pl.pos, pl.team_id from public.guest_votes g join public.players pl on pl.id = g.player_id
  where g.host_team = private.my_team() and private.can('attend') and g.date >= current_date - 14
  order by g.date, pl.name
$$;
revoke all on function public.guest_cal() from public, anon;
revoke all on function public.guest_list() from public, anon;
grant execute on function public.guest_cal() to authenticated;
grant execute on function public.guest_list() to authenticated;

-- ========== 교류전 투표 대상 · 합류 시간 (2026-11-01) ==========
alter table public.friendlies add column vote_to uuid[];
alter table public.guest_votes add column start_time time, add column end_time time;
alter table public.guest_votes add constraint guest_votes_time_check check (end_time is null or start_time is null or end_time > start_time);
create policy "guest own edit" on public.guest_votes for update to authenticated
  using (player_id = (select private.my_player_id()))
  with check (player_id = (select private.my_player_id()) and host_team <> (select private.my_team()));
grant update on public.guest_votes to authenticated;
drop function public.guest_list();
create function public.guest_list() returns table (date date, name text, pos text, team text, start_time text, end_time text) language sql stable security definer set search_path = '' as $$
  select g.date, pl.name, pl.pos, pl.team_id, to_char(g.start_time, 'HH24:MI'), to_char(g.end_time, 'HH24:MI')
  from public.guest_votes g join public.players pl on pl.id = g.player_id
  where g.host_team = private.my_team() and private.can('attend') and g.date >= current_date - 14
  order by g.date, g.start_time nulls first, pl.name
$$;
revoke all on function public.guest_list() from public, anon;
grant execute on function public.guest_list() to authenticated;

-- ========== 교류전 지정 투표 서버 검사 (2026-11-01) ==========
create or replace function private.fr_vote_ok(fid uuid, pid uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select f.vote_to is null or pid = any (f.vote_to) from public.friendlies f where f.id = fid), true)
$$;
create policy "friendly target add" on public.event_votes as restrictive for insert to authenticated
  with check (kind <> 'friendly' or private.fr_vote_ok(ref_id, player_id));
create policy "friendly target edit" on public.event_votes as restrictive for update to authenticated
  using (true) with check (kind <> 'friendly' or private.fr_vote_ok(ref_id, player_id));

-- ========== 전력분석 명단 번호 바꾸기 → 기록도 같이 (2026-11-01) ==========
create or replace function public.live_rename(gid uuid, side_ text, m jsonb) returns integer language plpgsql security definer set search_path = '' as $$
declare n integer := 0; k integer;
begin
  if not exists (select 1 from public.live_games g where g.id = gid and g.team_id = private.my_team())
     or not (private.can('analysis') or private.can('schedule')) then raise exception 'forbidden'; end if;
  update public.live_rallies r set
    opp_no = case when x.v ~ '^\d{1,4}$' then x.v::smallint else null end,
    tag = case when x.v ~ '^\d{1,4}$' then null else x.v end
  from jsonb_each_text(m) as x(k, v)
  where r.game_id = gid and r.side = side_ and coalesce(r.opp_no::text, r.tag) = x.k and x.v <> '';
  get diagnostics k = row_count; n := n + k;
  update public.live_rallies r set setter = x.v
  from jsonb_each_text(m) as x(k, v)
  where r.game_id = gid and r.side = side_ and r.setter = x.k and x.v <> '';
  get diagnostics k = row_count; n := n + k;
  return n;
end $$;
revoke all on function public.live_rename(uuid, text, jsonb) from public, anon;
grant execute on function public.live_rename(uuid, text, jsonb) to authenticated;

-- ========== 전력분석: 공격이 떨어진 자리 (2026-11-01) ==========
alter table public.scout_events add column x smallint, add column y smallint;
alter table public.scout_events add constraint scout_events_xy_check check ((x is null or x between 0 and 100) and (y is null or y between 0 and 100));

-- ========== 앱 오류 기록 · 주간 스냅샷 (2026-11-01) ==========
create table public.client_errors (
  id bigserial primary key,
  at timestamptz not null default now(),
  user_id uuid default auth.uid(),
  team_id text default private.my_team(),
  view text check (view is null or length(view) <= 30),
  msg text not null check (length(msg) <= 300),
  src text check (src is null or length(src) <= 200),
  stack text check (stack is null or length(stack) <= 1500),
  ua text check (ua is null or length(ua) <= 200),
  ver text check (ver is null or length(ver) <= 20)
);
create index client_errors_at on public.client_errors (at desc);
alter table public.client_errors enable row level security;
create policy "errors add" on public.client_errors for insert to authenticated with check (user_id = (select auth.uid()));
create policy "errors read" on public.client_errors for select to authenticated using ((select private.is_coach()));
grant insert, select on public.client_errors to authenticated;
grant usage on sequence public.client_errors_id_seq to authenticated;
create table private.snapshots (id bigserial primary key, taken_at timestamptz not null default now(), tbl text not null, n integer not null, data jsonb not null);
create index snapshots_tbl_at on private.snapshots (tbl, taken_at desc);
create or replace function private.take_snapshot() returns integer language plpgsql security definer set search_path = '' as $$
declare t text; k integer := 0;
begin
  foreach t in array array['teams','profiles','players','player_private','player_contacts','health','tests','pain_checks','wellness','lift_sets','logs','day_picks','program_edits',
    'events','terms','team_off','practice_times','practice_plans','friendlies','event_votes','entries','lineups','absences','open_sessions','open_votes','guest_votes',
    'notices','videos','training_notes','cups','cup_teams','cup_matches','cup_avail','cup_photos','scout_matches','scout_events','scout_points','live_games','live_rallies'] loop
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('insert into private.snapshots (tbl, n, data) select %L, count(*), coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x', t, t);
    k := k + 1;
  end loop;
  delete from private.snapshots where taken_at < now() - interval '29 days';
  delete from public.client_errors where at < now() - interval '60 days';
  return k;
end $$;
revoke all on function private.take_snapshot() from public, anon, authenticated;
select cron.schedule('snapshot-weekly', '30 18 * * 0', $$select private.take_snapshot()$$);

-- 2026-11-01 아침 컨디션 뺌: 아침 알림 끄기 (wellness 표는 남겨 둠)
select cron.schedule('push-hourly','0 * * * *', $$select private.push_call('evening');$$);
alter table public.push_subs alter column morning set default false;

-- 2026-11-01 wellness 참조 빼기 · 표 삭제 (사용자 승인, 표 삭제는 대시보드에서 직접 실행)
CREATE OR REPLACE FUNCTION private.wipe_personal(pid uuid)
 RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
begin
  delete from public.player_contacts where player_id = pid;
  delete from public.player_private where player_id = pid;
  delete from public.health where player_id = pid;
  delete from public.training_notes where player_id = pid;
  delete from public.pain_checks where player_id = pid;
  delete from public.absences where player_id = pid;
  delete from public.program_edits where player_id = pid;
  delete from public.day_picks where player_id = pid;
  delete from public.open_votes where player_id = pid;
  delete from public.event_votes where player_id = pid;
  delete from public.push_subs where player_id = pid or user_id in (select id from public.profiles where player_id = pid);
  update public.players set height = null, weight = null, adjust = '{}'::jsonb where id = pid;
end $function$;
CREATE OR REPLACE FUNCTION public.push_targets(kind text)
 RETURNS TABLE(endpoint text, p256dh text, auth text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
  with t as (select (now() at time zone 'Asia/Seoul')::date as d, extract(hour from now() at time zone 'Asia/Seoul')::int as h)
  select s.endpoint, s.p256dh, s.auth from public.push_subs s, t
  where case kind
    when 'evening' then s.player_id is not null and s.evening and s.evening_at = t.h and t.d = any(s.train_days)
      and not exists (select 1 from public.logs l where l.player_id = s.player_id and l.date = t.d)
    when 'notice' then s.notice
    else false end
$function$;

create or replace function private.take_snapshot() returns integer language plpgsql security definer set search_path = '' as $$
declare t text; k integer := 0;
begin
  foreach t in array array['teams','profiles','players','player_private','player_contacts','health','tests','pain_checks','lift_sets','logs','day_picks','program_edits',
    'events','terms','team_off','practice_times','practice_plans','friendlies','event_votes','entries','lineups','absences','open_sessions','open_votes','guest_votes',
    'notices','videos','training_notes','cups','cup_teams','cup_matches','cup_avail','cup_photos','scout_matches','scout_events','scout_points','live_games','live_rallies'] loop
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('insert into private.snapshots (tbl, n, data) select %L, count(*), coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x', t, t);
    k := k + 1;
  end loop;
  delete from private.snapshots where taken_at < now() - interval '29 days';
  delete from public.client_errors where at < now() - interval '60 days';
  return k;
end $$;
drop table public.wellness;

-- 2026-11-02 서버 휴지통: 팀 데이터 표에서 지운 줄은 private.trash 에 60일 보관 (Undo · RESET · 삭제 모두), 매일 스냅샷 15일
create table if not exists private.trash (id bigserial primary key, tbl text not null, row jsonb not null, deleted_at timestamptz not null default now(), by_user uuid default auth.uid());
create index if not exists trash_tbl_at on private.trash (tbl, deleted_at desc);
create or replace function private.keep_deleted() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into private.trash (tbl, row) values (TG_TABLE_NAME, to_jsonb(OLD));
  return OLD;
end $$;
revoke all on function private.keep_deleted() from public, anon, authenticated;
do $$ declare t text; begin
  foreach t in array array['teams','profiles','players','player_private','player_contacts','health','tests','pain_checks','lift_sets','logs','day_picks','program_edits',
    'events','terms','team_off','practice_times','practice_plans','friendlies','event_votes','entries','lineups','absences','open_sessions','open_votes','guest_votes',
    'notices','videos','training_notes','cups','cup_teams','cup_matches','cup_avail','cup_photos','scout_matches','scout_events','scout_points','live_games','live_rallies'] loop
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('drop trigger if exists keep_deleted on public.%I', t);
    execute format('create trigger keep_deleted before delete on public.%I for each row execute function private.keep_deleted()', t);
  end loop;
end $$;
create or replace function private.take_snapshot() returns integer language plpgsql security definer set search_path = '' as $$
declare t text; k integer := 0;
begin
  foreach t in array array['teams','profiles','players','player_private','player_contacts','health','tests','pain_checks','lift_sets','logs','day_picks','program_edits',
    'events','terms','team_off','practice_times','practice_plans','friendlies','event_votes','entries','lineups','absences','open_sessions','open_votes','guest_votes',
    'notices','videos','training_notes','cups','cup_teams','cup_matches','cup_avail','cup_photos','scout_matches','scout_events','scout_points','live_games','live_rallies'] loop
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('insert into private.snapshots (tbl, n, data) select %L, count(*), coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x', t, t);
    k := k + 1;
  end loop;
  delete from private.snapshots where taken_at < now() - interval '15 days';
  delete from private.trash where deleted_at < now() - interval '60 days';
  delete from public.client_errors where at < now() - interval '60 days';
  return k;
end $$;
select cron.unschedule('snapshot-weekly');
select cron.schedule('snapshot-daily', '30 18 * * *', $$select private.take_snapshot()$$);
-- 전력분석 지운 기록 보기 · 되살리기 (전력분석 담당 이상, 같은 팀 경기만)
create or replace function public.scout_trash(mid uuid) returns table(id uuid, deleted_at timestamptz, by_name text, set_no int, score text, action text)
language sql stable security definer set search_path = '' as $$
  select (t.row->>'id')::uuid, t.deleted_at, coalesce(pl.name, '?'), (t.row->>'set_no')::int, t.row->>'score', t.row->>'action'
  from private.trash t
  left join public.profiles pr on pr.id = t.by_user left join public.players pl on pl.id = pr.player_id
  where t.tbl = 'scout_events' and t.row->>'match_id' = mid::text and private.can('analysis') and private.scout_team(mid) = (select private.my_team())
    and not exists (select 1 from public.scout_events e where e.id = (t.row->>'id')::uuid)
  order by t.deleted_at
$$;
create or replace function public.scout_restore(mid uuid, ids uuid[]) returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if not private.can('analysis') or private.scout_team(mid) is distinct from (select private.my_team()) then raise exception 'forbidden'; end if;
  insert into public.scout_events
    select (jsonb_populate_record(null::public.scout_events, t.row)).* from private.trash t
    where t.tbl = 'scout_events' and t.row->>'match_id' = mid::text and (t.row->>'id')::uuid = any(ids)
  on conflict do nothing;
  get diagnostics n = row_count;
  insert into public.scout_points
    select (jsonb_populate_record(null::public.scout_points, t.row)).* from private.trash t
    where t.tbl = 'scout_points' and t.row->>'match_id' = mid::text and (t.row->>'event_id')::uuid = any(ids)
      and not exists (select 1 from public.scout_points p where p.id = (t.row->>'id')::uuid)
  on conflict do nothing;
  return n;
end $$;
revoke all on function public.scout_trash(uuid) from public, anon;
revoke all on function public.scout_restore(uuid, uuid[]) from public, anon;
grant execute on function public.scout_trash(uuid) to authenticated;
grant execute on function public.scout_restore(uuid, uuid[]) to authenticated;
-- 2026-11-02 KUSF 경희대전 1세트 랠리 1~10 (15:15~15:20 Undo 로 서버에서 지워짐, 휴지통 전): 점수 · 로테만 '점수만(pt)' 기록 10개로 복구 (경희대 7 : 서울대 3, 다음 기록의 R4 · R4 · 서브 경희대에 맞춘 순서), 선수 기록은 없음

-- 2026-11-04 기기 시계 확인용 서버 시각 (로그인 전에도 부름)
create or replace function public.server_now() returns timestamptz language sql stable set search_path = '' as $$ select now() $$;
grant execute on function public.server_now() to anon, authenticated;

-- ===== 2026-11-06 일본 고교 영상 라운드 바로잡기 (jp_videos 트리거) =====
-- 1) 「決勝トーナメントN回戦」은 결승(F)이 아니라 N회전
-- 2) 전국 본선이 아직 안 열린 해(하루코 = 그해 1월 3일, 인터하이 = 7월 20일 전)의 영상은 '결승'이어도 현 예선 (예: 2026년 가을 「春の高校バレー2027 徳島 決勝」)
-- jp-sync 의 tag() 도 같은 규칙 + 현 이름만 붙은 라운드(「徳島 決勝」, 다른 현 둘 이상이면 전국)를 씀. 트리거는 어떤 함수가 넣어도 지켜지게
create or replace function private.jp_video_prenat() returns trigger language plpgsql set search_path = '' as $$
declare n text;
begin
  if new.rnd ~ '(^|:)F($|:)' and new.title ~ '決勝トーナメント' and new.title !~ '決勝(?!トーナメント)' then
    n := substring(translate(new.title, '１２３４５一二三四五', '1234512345') from '決勝トーナメント[\s_]*([1-5])回戦');
    new.rnd := nullif(array_to_string(array_remove(array_replace(string_to_array(new.rnd, ':'), 'F', case when n is null then '' else 'R' || n end), ''), ':'), '');
  end if;
  if new.tourn in ('haruko', 'ih') and new.year is not null
     and now() < make_date(new.year, case when new.tourn = 'haruko' then 1 else 7 end, case when new.tourn = 'haruko' then 3 else 20 end)
     and not ('yosen' = any (string_to_array(coalesce(new.rnd, ''), ':'))) then
    new.rnd := array_to_string(array_remove(array['yosen'] || string_to_array(coalesce(new.rnd, ''), ':'), ''), ':');
  end if;
  return new;
end $$;
drop trigger if exists jp_videos_prenat on public.jp_videos;
create trigger jp_videos_prenat before insert or update on public.jp_videos for each row execute function private.jp_video_prenat();

-- ===== 2026-11-06 실시간: 공격 득점 자리 코트 밖(터치아웃, 옆 · 뒤 20%) · 공격 종류 다이렉트 =====
-- (3단 처리 미스는 kind 'ovr' res 'err' 로 — 기존 check 그대로)
alter table public.live_rallies drop constraint live_rallies_x_check, add constraint live_rallies_x_check check (x is null or (x >= -20 and x <= 120));
alter table public.live_rallies drop constraint live_rallies_y_check, add constraint live_rallies_y_check check (y is null or (y >= 0 and y <= 120));
alter table public.live_rallies drop constraint live_rallies_atype_check, add constraint live_rallies_atype_check check (atype is null or atype = any (array['lo','lq','ro','rq','a','b','mv','fc','bc','pipe','back','dir','etc','w4','o2','q3']));

-- ===== 2026-11-06 (2) jp_videos 트리거 확장: 리액션 · 같이 보기(同時視聴 · 生観戦 · BeeQuick LIVE配信) · 취주악부는 안 넣음, 「代表決定」은 현 예선(제목의 라운드) =====
create or replace function private.jp_video_prenat() returns trigger language plpgsql set search_path = '' as $$
declare n text;
begin
  if tg_op = 'INSERT' and (new.title ~ '同時視聴|生観戦|リアクション|ウォッチパーティ|吹奏楽' or (coalesce(new.ch, '') ~* 'beequick|ビークイック' and new.title ~* 'live|ライブ')) then
    return null;
  end if;
  if new.rnd ~ '(^|:)F($|:)' and new.title ~ '決勝トーナメント' and new.title !~ '決勝(?!トーナメント)' then
    n := substring(translate(new.title, '１２３４５一二三四五', '1234512345') from '決勝トーナメント[\s_]*([1-5])回戦');
    new.rnd := nullif(array_to_string(array_remove(array_replace(string_to_array(new.rnd, ':'), 'F', case when n is null then '' else 'R' || n end), ''), ':'), '');
  end if;
  if new.tourn in ('haruko', 'ih') and not ('yosen' = any (string_to_array(coalesce(new.rnd, ''), ':')))
     and (new.title ~ '代表決定'
          or (new.year is not null and now() < make_date(new.year, case when new.tourn = 'haruko' then 1 else 7 end, case when new.tourn = 'haruko' then 3 else 20 end))) then
    if new.title ~ '代表決定' then
      new.rnd := case when new.title ~ '準々決勝' then 'QF' when new.title ~ '準決勝' then 'SF' when new.title ~ '[1-5一二三四五]回戦' then null else 'F' end;
    end if;
    new.rnd := array_to_string(array_remove(array['yosen'] || string_to_array(coalesce(new.rnd, ''), ':'), ''), ':');
  end if;
  return new;
end $$;

-- ===== 2026-11-07 남자부 · 여자부 오가기: 총관리자 + 관리자 · 주장(role coach)만 =====
create or replace function public.switch_team(t text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not coalesce((select super or role = 'coach' from public.profiles where id = auth.uid()), false) then raise exception '관리자 · 주장만 남녀부를 바꿀 수 있어요' using errcode = '42501'; end if;
  if not exists (select 1 from public.teams where id = t) then raise exception '팀을 확인해 주세요' using errcode = '23514'; end if;
  update public.profiles set team_id = t where id = auth.uid();
end $$;

-- ===== 2026-11-11 전력분석 경기 종류: 대회(match) · 교류전(friendly) — 시즌 · 팀별 · 개인 스탯을 나눠 봄 =====
alter table public.scout_matches add column if not exists kind text not null default 'match' check (kind in ('match', 'friendly'));
update public.scout_matches set kind = 'friendly' where stage ~ '교류전|친선|연습' or title ~ '교류전|친선';

-- ===== 2026-11-11 학교별 검색 2시간마다 (하루 720개교 ≥ 학교 수 → 현 예선 영상이 하루 안에) =====
select cron.schedule('jp-schools-2h', '5 */2 * * *', 'select private.jp_sync_call(''schools'')');
select cron.unschedule('jp-schools-daily');

-- ===== 2026-11-11 jp_videos 트리거: 같은 이름 학교는 제목의 현 쪽으로, 남녀 비면 학교로 =====
create or replace function private.jp_video_prenat() returns trigger language plpgsql set search_path = '' as $$
declare n text; g text;
begin
  if tg_op = 'INSERT' and (new.title ~ '同時視聴|生観戦|リアクション|ウォッチパーティ|吹奏楽' or (coalesce(new.ch, '') ~* 'beequick|ビークイック' and new.title ~* 'live|ライブ')) then
    return null;
  end if;
  if coalesce(array_length(new.schools, 1), 0) > 0 then
    select array_agg(coalesce((select s2.id from public.jp_schools s2 where s1.id is not null and s2.name_ja = s1.name_ja and s2.id <> s1.id
                                 and position(s2.pref in new.title) > 0 and position(s1.pref in new.title) = 0 limit 1), u.sid) order by u.ord)
      into new.schools
      from unnest(new.schools) with ordinality u(sid, ord) left join public.jp_schools s1 on s1.id = u.sid;
  end if;
  if new.gender is null and coalesce(array_length(new.schools, 1), 0) > 0 then
    select case when bool_or(s.gender = 'w') and not bool_or(s.gender = 'm') then 'w' when bool_or(s.gender = 'm') and not bool_or(s.gender = 'w') then 'm' end
      into g from public.jp_schools s where s.id = any (new.schools);
    new.gender := g;
  end if;
  if new.rnd ~ '(^|:)F($|:)' and new.title ~ '決勝トーナメント' and new.title !~ '決勝(?!トーナメント)' then
    n := substring(translate(new.title, '１２３４５一二三四五', '1234512345') from '決勝トーナメント[\s_]*([1-5])回戦');
    new.rnd := nullif(array_to_string(array_remove(array_replace(string_to_array(new.rnd, ':'), 'F', case when n is null then '' else 'R' || n end), ''), ':'), '');
  end if;
  if new.tourn in ('haruko', 'ih') and not ('yosen' = any (string_to_array(coalesce(new.rnd, ''), ':')))
     and (new.title ~ '代表決定'
          or (new.year is not null and now() < make_date(new.year, case when new.tourn = 'haruko' then 1 else 7 end, case when new.tourn = 'haruko' then 3 else 20 end))) then
    if new.title ~ '代表決定' then
      new.rnd := case when new.title ~ '準々決勝' then 'QF' when new.title ~ '準決勝' then 'SF' when new.title ~ '[1-5一二三四五]回戦' then null else 'F' end;
    end if;
    new.rnd := array_to_string(array_remove(array['yosen'] || string_to_array(coalesce(new.rnd, ''), ':'), ''), ':');
  end if;
  return new;
end $$;

-- ===== 2026-11-11 현 예선 영상 찾기(jp-yosen): 경기마다 마지막으로 찾은 때 · 2시간마다 =====
alter table public.jp_pref_matches add column if not exists searched_at timestamptz;
create or replace function private.jp_yosen_call() returns bigint language sql security definer set search_path = '' as $$
  select net.http_post(url := 'https://juhcaodotxspzzzfzrnt.supabase.co/functions/v1/jp-yosen', body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron', (select decrypted_secret from vault.decrypted_secrets where name = 'push_cron')), timeout_milliseconds := 150000)
$$;
select cron.schedule('jp-yosen-2h', '35 */2 * * *', 'select private.jp_yosen_call()');

-- 2026-11-17 전력분석 기록 로그에 누가 기록했는지: 이 경기 기록자(author) → 부원 이름 (같은 팀만, 이름만)
create or replace function public.scout_authors(mid uuid) returns table(author uuid, name text)
language sql stable security definer set search_path = '' as $$
  select a.author, coalesce(pl.name, '?')
  from (select distinct e.author from public.scout_events e where e.match_id = mid and e.author is not null) a
  left join public.profiles pr on pr.id = a.author left join public.players pl on pl.id = pr.player_id
  where private.scout_team(mid) = (select private.my_team())
$$;
revoke all on function public.scout_authors(uuid) from public, anon;
grant execute on function public.scout_authors(uuid) to authenticated;

-- 전력분석 경기 세트 규칙 (2026-11): {bo: 3판 2선승 여부, to: 기본 점수, pts: {세트: 점수}}. 비면 대회 21·21·15 3판 2선승, 교류전 세트 수 자유 21점
-- 세트별 라인업은 lineup.sets[n].us · .opp (그 세트부터 다음에 바뀐 세트 전까지)
alter table public.scout_matches add column if not exists rules jsonb;
-- 교류전은 세트를 많이 해서 전력분석 세트 번호를 30까지 (예전 1~5)
alter table public.scout_events drop constraint if exists scout_events_set_no_check, add constraint scout_events_set_no_check check (set_no between 1 and 30);
alter table public.scout_points drop constraint if exists scout_points_set_no_check, add constraint scout_points_set_no_check check (set_no between 1 and 30);
-- 실시간 기록도 교류전은 세트 수 자유라 세트 번호 30까지
alter table public.live_rallies drop constraint if exists live_rallies_set_no_check, add constraint live_rallies_set_no_check check (set_no between 1 and 30);
-- 실시간 기록 경기 날짜 (일정에서 고른 대회 · 교류전 날, 직접 입력이면 고른 날). 비면 만든 날
alter table public.live_games add column if not exists date date;

-- 2026-11-17 실시간 기록 줄에 누가 기록했는지: 이 경기 기록자(author) → 부원 이름 (같은 팀만, 이름만)
create or replace function public.live_authors(gid uuid) returns table(author uuid, name text)
language sql stable security definer set search_path = '' as $$
  select a.author, coalesce(pl.name, '?')
  from (select distinct r.author from public.live_rallies r where r.game_id = gid and r.author is not null) a
  left join public.profiles pr on pr.id = a.author left join public.players pl on pl.id = pr.player_id
  where private.live_team(gid) = (select private.my_team())
$$;
revoke all on function public.live_authors(uuid) from public, anon;
grant execute on function public.live_authors(uuid) to authenticated;

-- 2026-11-18 유튜브에서 지워진 영상(저작권 신고 · 비공개 · 삭제) 숨기기
-- gone_at = 지워진 걸 확인한 때(앱 목록 jp_videos_pack 에서 빠짐), alive_at = 마지막으로 oEmbed 확인한 때
alter table public.jp_videos add column if not exists gone_at timestamptz, add column if not exists alive_at timestamptz;
create index if not exists jp_videos_alive on public.jp_videos (alive_at nulls first);
create or replace function public.jp_videos_pack()
returns json language sql stable set search_path to '' as $$
  select coalesce(json_agg(json_build_array(v.id, v.source, v.title, v.published, v.year, v.tourn, v.gender, v.rnd, v.schools, v.ch, v.len, v.noembed) order by v.added_at desc), '[]'::json)
  from public.jp_videos v where v.gone_at is null
$$;
create table if not exists private.jp_alive_req (req bigint primary key, vid text not null, at timestamptz not null default now());
-- oEmbed 요청 n개 보내기 (pg_net): 올해 대회 영상은 6시간마다, 나머지 · 지워진 것은 7일마다, 처음 보는 것 먼저
create or replace function private.jp_alive_send(n int default 80) returns int language plpgsql security definer set search_path = '' as $$
declare k int := 0; r record; y int := extract(year from now())::int;
begin
  for r in
    select v.id from public.jp_videos v
    where not exists (select 1 from private.jp_alive_req q where q.vid = v.id)
      and (v.alive_at is null or v.alive_at < now() - case when v.gone_at is null and coalesce(v.year, 0) >= y then interval '6 hours' else interval '7 days' end)
    order by v.alive_at is not null, coalesce(v.year, 0) >= y desc, v.alive_at nulls first, v.added_at desc
    limit n
  loop
    insert into private.jp_alive_req(req, vid) values (net.http_get('https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=' || r.id || '&format=json', timeout_milliseconds := 15000), r.id);
    k := k + 1;
  end loop;
  return k;
end $$;
-- 답 받기: 200 = 있음, 401 · 403 = 있지만 다른 사이트 재생 막음(noembed), 400 · 404 = 지워짐(gone_at). 429 · 시간 초과는 다음에 다시. 다시 살아나면 gone_at 비움
create or replace function private.jp_alive_collect() returns int language plpgsql security definer set search_path = '' as $$
declare k int := 0;
begin
  with res as (
    select q.req, q.vid, s.status_code c from private.jp_alive_req q join net._http_response s on s.id = q.req
  ), upd as (
    update public.jp_videos v set alive_at = now(),
      noembed = case when res.c = 200 then false when res.c in (401, 403) then true else v.noembed end,
      gone_at = case when res.c in (400, 404) then coalesce(v.gone_at, now()) else null end
    from res where v.id = res.vid and res.c in (200, 400, 401, 403, 404)
    returning v.id
  ), del as (
    delete from private.jp_alive_req q using res where q.req = res.req returning q.req
  ) select count(*) into k from upd;
  delete from private.jp_alive_req where at < now() - interval '1 hour';
  return k;
end $$;
revoke all on function private.jp_alive_send(int) from public, anon, authenticated;
revoke all on function private.jp_alive_collect() from public, anon, authenticated;
-- 예약 작업 (2026-11-18 켬): 10분마다 받기 → 80개 보내기 (하루 약 11,500개 확인)
select cron.schedule('jp-alive-10m', '*/10 * * * *', 'select private.jp_alive_collect(); select private.jp_alive_send(80);');

-- 2026-11-18 전력분석 · 실시간 기록 경기 메모 (자유 메모장, 경기마다 하나). 보기 = 표 읽기 규칙(부원 모두), 쓰기 = match_note_save
alter table public.scout_matches add column if not exists note_ver int not null default 0, add column if not exists note_by uuid, add column if not exists note_at timestamptz;
alter table public.live_games add column if not exists note text, add column if not exists note_ver int not null default 0, add column if not exists note_by uuid, add column if not exists note_at timestamptz;
alter table public.live_games drop constraint if exists live_games_note_len, add constraint live_games_note_len check (note is null or char_length(note) <= 20000);
alter table public.scout_matches drop constraint if exists scout_matches_note_len, add constraint scout_matches_note_len check (note is null or char_length(note) <= 20000);
-- 저장: 내가 본 판(ver)이 지금 판과 같을 때만 바꿈(ok). 다르면 안 바꾸고 지금 내용을 돌려줌 → 화면에서 줄 단위로 합쳐 다시 저장
-- 쓰기 권한: 전력분석 = 부원(기록 넣는 사람 모두), 실시간 = 전력분석 · 일정 담당(기록 넣는 사람)
create or replace function public.match_note_save(k text, rid uuid, body text, ver int)
returns table(ok boolean, note text, note_ver int, note_at timestamptz, by_name text)
language plpgsql security definer set search_path = '' as $$
declare cur_ver int; t text; nm text;
begin
  if char_length(coalesce(body, '')) > 20000 then raise exception 'too long' using errcode = '22001'; end if;
  if k = 'scout' then
    select m.note_ver, m.team_id into cur_ver, t from public.scout_matches m where m.id = rid for update;
    if t is null or t <> (select private.my_team()) or not private.is_member() then raise exception 'forbidden' using errcode = '42501'; end if;
  elsif k = 'live' then
    select g.note_ver, g.team_id into cur_ver, t from public.live_games g where g.id = rid for update;
    if t is null or t <> (select private.my_team()) or not (private.can('analysis') or private.can('schedule')) then raise exception 'forbidden' using errcode = '42501'; end if;
  else raise exception 'bad kind' using errcode = '22023'; end if;
  select pl.name into nm from public.profiles pr left join public.players pl on pl.id = pr.player_id where pr.id = auth.uid();
  if cur_ver = ver then
    if k = 'scout' then update public.scout_matches set note = nullif(body, ''), note_ver = cur_ver + 1, note_by = auth.uid(), note_at = now() where id = rid;
    else update public.live_games set note = nullif(body, ''), note_ver = cur_ver + 1, note_by = auth.uid(), note_at = now() where id = rid; end if;
    return query select true, nullif(body, ''), cur_ver + 1, now(), nm;
  else
    if k = 'scout' then return query select false, m.note, m.note_ver, m.note_at, (select pl.name from public.profiles pr left join public.players pl on pl.id = pr.player_id where pr.id = m.note_by) from public.scout_matches m where m.id = rid;
    else return query select false, g.note, g.note_ver, g.note_at, (select pl.name from public.profiles pr left join public.players pl on pl.id = pr.player_id where pr.id = g.note_by) from public.live_games g where g.id = rid; end if;
  end if;
end $$;
revoke all on function public.match_note_save(text, uuid, text, int) from public, anon;
grant execute on function public.match_note_save(text, uuid, text, int) to authenticated;

-- 2026-11-20 상대 분석 리포트 (노션 "어택라인" 양식): 상대 팀 · 기간 · 종류로 경기를 골라 숫자는 앱이 채우고, 글 칸(body)만 사람이 씀
create table if not exists public.scout_reports (
  id uuid primary key default gen_random_uuid(),
  team_id text not null default private.my_team() references public.teams(id),
  opponent text not null check (char_length(opponent) between 1 and 60),
  title text check (title is null or char_length(title) <= 80),
  date_from date, date_to date,
  kinds text[] not null default array['match'],
  excl uuid[] not null default '{}',
  body jsonb not null default '{}'::jsonb,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists scout_reports_team on public.scout_reports (team_id, updated_at desc);
alter table public.scout_reports enable row level security;
create policy "team scope" on public.scout_reports as restrictive for all using (team_id = (select private.my_team())) with check (team_id = (select private.my_team()));
create policy "report read" on public.scout_reports for select using (private.is_member());
create policy "report write" on public.scout_reports for all using (private.can('analysis')) with check (private.can('analysis'));
create trigger keep_deleted before delete on public.scout_reports for each row execute function private.keep_deleted();
-- 글 칸 하나만 바꾸기 (여러 명이 다른 칸을 같이 써도 안 겹침). 빈 글이면 칸을 지움
create or replace function public.report_set(rid uuid, k text, v text) returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare t timestamptz := now();
begin
  if not private.can('analysis') then raise exception 'forbidden' using errcode = '42501'; end if;
  if char_length(coalesce(v, '')) > 5000 or char_length(k) > 40 then raise exception 'too long' using errcode = '22001'; end if;
  update public.scout_reports r set body = case when coalesce(v, '') = '' then r.body - k else jsonb_set(r.body, array[k], to_jsonb(v)) end, updated_at = t
  where r.id = rid and r.team_id = (select private.my_team());
  if not found then raise exception 'not found' using errcode = 'P0002'; end if;
  return t;
end $$;
revoke all on function public.report_set(uuid, text, text) from public, anon;
grant execute on function public.report_set(uuid, text, text) to authenticated;
-- 매일 스냅샷 목록에 scout_reports 더함 (private.take_snapshot)

-- 2026-11-20 팀 이름 통일 (앱에서도 입력할 때 teamNorm 으로 자동 변환)
update scout_matches set opponent = '국민대 VAT' where opponent = '국민대';
update scout_matches set title = '국민대 VAT 교류전' where title = '국민대 교류전';
update scout_matches set opponent = '서울대배구부' where opponent = '서울대';
update friendlies set opponent = '국민대 VAT' where opponent = '국민대';

-- 2026-11-27 정산 (총무): 대회 · 교류전 등 다녀온 건마다 공동 비용(숙소 · 식비 · 유류비 · 물품 · 기타)을 모아 사람별로 나눔
-- 보기 · 관리 = 총무 · 부주장 · 관리자(주장) [private.can('money')]. 부원은 내가 낸 비용(영수증) 올리기 + 내 정산만(settle_mine)
-- 계좌번호는 저장하지 않음 (송금은 앱 밖, 앱엔 '보냄/받음' 체크만)
CREATE OR REPLACE FUNCTION private.can(perm text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce((
    select case
      when p.role = 'coach' then true
      when p.role <> 'player' then false
      when perm = 'schedule' then pl.titles && array['vice']
      when perm = 'notice' then pl.titles && array['vice', 'treasurer']
      when perm = 'roster' then pl.titles && array['vice', 'treasurer']
      when perm = 'training' then pl.titles && array['trainer']
      when perm = 'practice' then pl.titles && array['ops']
      when perm = 'attend' then pl.titles && array['ops', 'vice']
      when perm = 'analysis' then pl.titles && array['analyst']
      when perm = 'video' then pl.titles && array['vice', 'media']
      when perm = 'money' then pl.titles && array['vice', 'treasurer']
      else false end
    from public.profiles p left join public.players pl on pl.id = p.player_id
    where p.id = auth.uid()), false)
$function$;

create table if not exists public.settle_trips (
  id uuid primary key default gen_random_uuid(),
  team_id text not null default private.my_team() references public.teams(id),
  title text not null check (char_length(title) between 1 and 60),
  ref_kind text check (ref_kind is null or ref_kind in ('event', 'friendly')),
  ref_id uuid,
  date_from date, date_to date,
  members uuid[] not null default '{}',
  adj jsonb not null default '{}'::jsonb,      -- {player_id: {drive, ex: [cat…], off: 원}}
  club integer not null default 0 check (club between 0 and 100000000),  -- 회비에서 지원
  calc jsonb not null default '{}'::jsonb,     -- 총무 화면이 계산해 둔 사람별 {owe, paid, net} (부원은 settle_mine 으로 자기 것만)
  calc_at timestamptz,
  done jsonb not null default '{}'::jsonb,     -- {player_id: 보냄/받음 확인 시각}
  closed boolean not null default false,
  note text check (note is null or char_length(note) <= 500),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists settle_trips_team on public.settle_trips (team_id, created_at desc);
alter table public.settle_trips enable row level security;
create policy "team scope" on public.settle_trips as restrictive for all using (team_id = (select private.my_team())) with check (team_id = (select private.my_team()));
create policy "money all" on public.settle_trips for all using (private.can('money')) with check (private.can('money'));
create trigger keep_deleted before delete on public.settle_trips for each row execute function private.keep_deleted();

-- 그 정산에 들어간 부원이고 아직 안 닫혔는지 (부원이 비용을 올릴 때)
create or replace function private.settle_open_member(tid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.settle_trips t where t.id = tid and not t.closed and t.team_id = private.my_team() and private.my_player_id() = any (t.members))
$$;

create table if not exists public.settle_items (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.settle_trips(id) on delete cascade,
  team_id text not null default private.my_team() references public.teams(id),
  cat text not null check (cat in ('lodging', 'food', 'car', 'gear', 'etc')),
  title text check (title is null or char_length(title) <= 60),
  amount integer not null check (amount between 0 and 100000000),
  paid_by uuid not null references public.players(id),
  approx boolean not null default false,
  receipts text[] not null default '{}' check (cardinality(receipts) <= 6),
  ok boolean not null default false,          -- 총무 확인
  author uuid not null default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists settle_items_trip on public.settle_items (trip_id);
alter table public.settle_items enable row level security;
create policy "team scope" on public.settle_items as restrictive for all using (team_id = (select private.my_team())) with check (team_id = (select private.my_team()));
create policy "money all" on public.settle_items for all using (private.can('money')) with check (private.can('money'));
create policy "mine read" on public.settle_items for select using (author = auth.uid() or paid_by = private.my_player_id());
create policy "mine add" on public.settle_items for insert with check (author = auth.uid() and paid_by = private.my_player_id() and private.settle_open_member(trip_id));
create policy "mine edit" on public.settle_items for update using (author = auth.uid() and not ok and private.settle_open_member(trip_id))
  with check (author = auth.uid() and paid_by = private.my_player_id() and private.settle_open_member(trip_id));
create policy "mine delete" on public.settle_items for delete using (author = auth.uid() and not ok and private.settle_open_member(trip_id));
create trigger keep_deleted before delete on public.settle_items for each row execute function private.keep_deleted();
-- 총무 확인(ok)은 총무 · 부주장 · 관리자만 바꿈
create or replace function private.settle_item_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not private.can('money') then
    if tg_op = 'INSERT' then new.ok := false; else new.ok := old.ok; new.trip_id := old.trip_id; end if;
  end if;
  return new;
end $$;
create trigger settle_item_guard before insert or update on public.settle_items for each row execute function private.settle_item_guard();

-- 부원: 내가 들어간 정산 (이름 · 기간 · 내 금액 · 보냄/받음 확인). 다른 사람 금액 · 감면은 안 줌
create or replace function public.settle_mine() returns table (id uuid, title text, date_from date, date_to date, closed boolean, mine jsonb, calc_at timestamptz, done_at text, n integer)
language sql stable security definer set search_path = '' as $$
  select t.id, t.title, t.date_from, t.date_to, t.closed, t.calc -> (private.my_player_id())::text, t.calc_at, t.done ->> (private.my_player_id())::text, cardinality(t.members)
  from public.settle_trips t
  where t.team_id = private.my_team() and private.is_member() and private.my_player_id() = any (t.members)
  order by coalesce(t.date_from, t.created_at::date) desc
$$;
revoke all on function public.settle_mine() from public, anon;
grant execute on function public.settle_mine() to authenticated;

-- 영수증 사진 (비공개 버킷 receipts, 경로 {team}/{trip}/{올린 사람}/…): 올린 사람 · 총무 쪽만 봄
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']) on conflict (id) do nothing;
create policy "receipts read" on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = private.my_team() and (owner = auth.uid() or private.can('money')));
create policy "receipts upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'receipts' and (storage.foldername(name))[1] = private.my_team() and (storage.foldername(name))[3] = auth.uid()::text and private.is_member());
create policy "receipts delete" on storage.objects for delete to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = private.my_team() and (owner = auth.uid() or private.can('money')));

-- 매일 스냅샷에 정산 표 더함
CREATE OR REPLACE FUNCTION private.take_snapshot()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare t text; k integer := 0;
begin
  foreach t in array array['teams','profiles','players','player_private','player_contacts','health','tests','pain_checks','lift_sets','logs','day_picks','program_edits',
    'events','terms','team_off','practice_times','practice_plans','friendlies','event_votes','entries','lineups','absences','open_sessions','open_votes','guest_votes',
    'notices','videos','training_notes','cups','cup_teams','cup_matches','cup_avail','cup_photos','scout_matches','scout_events','scout_points','live_games','live_rallies','scout_reports',
    'settle_trips','settle_items'] loop
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('insert into private.snapshots (tbl, n, data) select %L, count(*), coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x', t, t);
    k := k + 1;
  end loop;
  delete from private.snapshots where taken_at < now() - interval '15 days';
  delete from private.trash where deleted_at < now() - interval '60 days';
  delete from public.client_errors where at < now() - interval '60 days';
  return k;
end $function$;

-- 2026-11-27 정산 내역은 부원 모두 봄(투명하게) · 낼 돈 올림 단위(기본 1,000원). 관리는 그대로 money, 부원은 내 비용만 올리기 · 고치기
alter table public.settle_trips add column if not exists round_to integer not null default 1000 check (round_to in (10, 100, 1000, 10000));
create policy "member read" on public.settle_trips for select using (private.is_member());
create policy "member read" on public.settle_items for select using (private.is_member());
drop policy if exists "receipts read" on storage.objects;
create policy "receipts read" on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and (storage.foldername(name))[1] = private.my_team() and private.is_member());
-- (settle_mine 은 이제 앱에서 안 씀)

-- 2026-11-28 공금(동아리 돈)으로 먼저 낸 비용: 낸 사람 없음(돌려줄 사람 없음), 나누는 데는 들어감. 공금 표시는 총무 쪽만
alter table public.settle_items add column if not exists from_club boolean not null default false;
alter table public.settle_items alter column paid_by drop not null;
alter table public.settle_items add constraint settle_items_payer check (from_club or paid_by is not null);
create or replace function private.settle_item_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not private.can('money') then
    if tg_op = 'INSERT' then new.ok := false; new.from_club := false; else new.ok := old.ok; new.trip_id := old.trip_id; new.from_club := old.from_club; end if;
  end if;
  if new.from_club then new.paid_by := null; end if;
  return new;
end $$;

-- 2026-11-29 띄엄띄엄 대회(예: 삼육대배 2주간 일요일만): events.dates = 경기 있는 날만(없으면 시작~끝 매일). 상대 팀 달력(guest_cal)도 같이 넘김
alter table public.events add column if not exists dates date[];
alter table public.events add constraint events_dates_check check (dates is null or (cardinality(dates) between 1 and 63 and start_date <= all(dates) and end_date >= all(dates)));
create or replace function public.guest_cal() returns jsonb language sql stable security definer set search_path = '' as $$
  select case when private.is_member() then jsonb_build_object(
    'team', (select jsonb_build_object('id', t.id, 'label', t.label, 'swap_days', t.swap_days) from public.teams t where t.id <> private.my_team() order by t.id limit 1),
    'events', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'name', e.name, 'kind', e.kind, 'start', e.start_date, 'end', e.end_date, 'dates', e.dates)), '[]') from public.events e where e.team_id <> private.my_team()),
    'off', (select coalesce(jsonb_agg(o.date), '[]') from public.team_off o where o.team_id <> private.my_team()),
    'times', (select coalesce(jsonb_agg(jsonb_build_object('key', p.key, 'start', to_char(p.start_time, 'HH24:MI'), 'end', to_char(p.end_time, 'HH24:MI'))), '[]') from public.practice_times p where p.team_id <> private.my_team()),
    'fr', (select coalesce(jsonb_agg(distinct f.date), '[]') from public.friendlies f where f.team_id <> private.my_team())
  ) end
$$;
revoke all on function public.guest_cal() from public, anon;
grant execute on function public.guest_cal() to authenticated;
-- 삼육대배(남자부): 12/13 · 12/20만
-- update public.events set dates = '{2026-12-13,2026-12-20}' where id = '92dd8c4c-207f-41f8-a87c-fce2ebe260d3';

-- 2026-11-29 대회 · 일정 시간(시작 · 끝 시각, 비워도 됨). 띄엄띄엄 대회는 모든 경기 날 같은 시간
alter table public.events add column if not exists start_time time, add column if not exists end_time time;
alter table public.events add constraint events_time_check check (end_time is null or (start_time is not null and end_time > start_time));

-- 2026-11-29 부원 학년 → 년차(배구부 몇 년차): players.club_year 1–10 추가, 자기 정보 RPC 가 info.club_year 를 받음. 학년(players.year)은 지움(사용자 승인, 년차는 비워 두고 각자 입력)
alter table public.players add column if not exists club_year smallint check (club_year between 1 and 10);
comment on column public.players.club_year is '배구부 년차';

CREATE OR REPLACE FUNCTION public.submit_my_info(info jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  me        public.profiles%rowtype;
  pid       uuid;
  v_name    text := btrim(coalesce(info->>'name', ''));
  v_pos     text := info->>'pos';
  v_wexp    text := info->>'weight_exp';
  v_height  numeric := nullif(info->>'height', '')::numeric;
  v_weight  numeric := nullif(info->>'weight', '')::numeric;
  v_exp     numeric := nullif(info->>'exp', '')::numeric;
  v_number  int := nullif(info->>'number', '')::int;
  v_ny      smallint := nullif(info->>'club_year', '')::smallint;
  a_l int := coalesce(nullif(info->>'ankle_l', '')::int, 0);
  a_r int := coalesce(nullif(info->>'ankle_r', '')::int, 0);
  v_inj jsonb := coalesce(info->'injuries', '[]'::jsonb);
  v_pain jsonb := '{}'::jsonb;
  mx jsonb := '{}'::jsonb;
  a text; v jsonb; d int; m int; r boolean; any_flag boolean := false;
  v_adjust jsonb;
begin
  select * into me from public.profiles where id = auth.uid();
  if not found then raise exception '로그인이 필요해요' using errcode = '42501'; end if;
  if not (me.role = 'pending' or me.player_id is null) then
    raise exception '승인된 계정의 정보는 관리자가 수정해요' using errcode = '42501';
  end if;
  if coalesce((info->>'consent')::boolean, false) is not true then raise exception '정보 사용 동의가 필요해요' using errcode = '23514'; end if;
  if v_name = '' or length(v_name) > 20 then raise exception '이름을 1–20자로 입력해 주세요' using errcode = '23514'; end if;
  if v_pos is null or v_pos not in ('OH','MB','OP','S','Li') then raise exception '포지션을 골라 주세요' using errcode = '23514'; end if;
  if v_wexp is not null and v_wexp not in ('none','machine','free','oly') then raise exception '웨이트 경험을 골라 주세요' using errcode = '23514'; end if;
  if v_height is not null and (v_height < 140 or v_height > 220) then raise exception '키를 확인해 주세요' using errcode = '23514'; end if;
  if v_weight is not null and (v_weight < 40 or v_weight > 150) then raise exception '몸무게를 확인해 주세요' using errcode = '23514'; end if;
  if v_exp is not null and (v_exp < 0 or v_exp > 20) then raise exception '배구 경력을 확인해 주세요' using errcode = '23514'; end if;
  if v_ny is not null and (v_ny < 1 or v_ny > 10) then raise exception '년차는 1–10으로 입력해 주세요' using errcode = '23514'; end if;
  if v_number is not null and (v_number < 0 or v_number > 99) then raise exception '등번호는 0–99로 입력해 주세요' using errcode = '23514'; end if;
  if least(a_l, a_r) < 0 or greatest(a_l, a_r) > 30 then raise exception '발목 다친 횟수를 확인해 주세요' using errcode = '23514'; end if;
  if jsonb_typeof(v_inj) <> 'array' or jsonb_array_length(v_inj) > 20 or length(v_inj::text) > 6000 then
    raise exception '부상 이력을 확인해 주세요' using errcode = '23514';
  end if;

  foreach a in array array['knee','shoulder','ankle','back','wrist','finger'] loop
    v := info->'pain'->a;
    if v is null or jsonb_typeof(v) = 'null' then d := 0; m := 0; r := false;
    elsif jsonb_typeof(v) = 'object' then
      d := coalesce(nullif(v->>'d', '')::int, 0); m := coalesce(nullif(v->>'m', '')::int, 0); r := coalesce((v->>'r')::boolean, false);
    else d := coalesce(nullif(v#>>'{}', '')::int, 0); m := 0; r := false;
    end if;
    if least(d, m) < 0 or greatest(d, m) > 10 then raise exception '통증은 0–10으로 입력해 주세요' using errcode = '23514'; end if;
    v_pain := v_pain || jsonb_build_object(a, jsonb_build_object('d', d, 'm', m, 'r', r));
    mx := mx || jsonb_build_object(a, case when r then 10 else greatest(d, m) end);
    if r or greatest(d, m) >= 3 then any_flag := true; end if;
  end loop;

  v_adjust := jsonb_strip_nulls(jsonb_build_object(
    'plyo',     case when (mx->>'ankle')::int >= 3 then 'hold' when (mx->>'knee')::int >= 3 then 'iso' end,
    'overhead', case when (mx->>'shoulder')::int >= 3 then true end,
    'back',     case when (mx->>'back')::int >= 3 then true end,
    'ankleBal', case when a_l + a_r > 0 or exists (select 1 from jsonb_array_elements(v_inj) e where e->>'part' = 'ankle') then true end,
    'refer',    case when any_flag then true end
  ));

  if me.player_id is null then
    insert into public.players (name, pos, club_year, height, weight, exp, weight_exp, adjust, number, sort)
    values (v_name, v_pos, v_ny, v_height, v_weight, v_exp, v_wexp, v_adjust, v_number,
            (select coalesce(max(sort), 0) + 1 from public.players))
    returning id into pid;
    update public.profiles set player_id = pid where id = me.id;
  else
    pid := me.player_id;
    update public.players
       set name = v_name, pos = v_pos, club_year = v_ny,
           height = v_height, weight = v_weight, exp = v_exp, weight_exp = v_wexp, adjust = v_adjust, number = v_number
     where id = pid;
  end if;

  insert into public.health (player_id, ankle_l, ankle_r, ankle_last, knee_injury, pain, injuries, note, consent, updated_at)
  values (pid, a_l, a_r, nullif(btrim(coalesce(info->>'ankle_last', '')), ''),
          exists (select 1 from jsonb_array_elements(v_inj) e where e->>'part' = 'knee'),
          v_pain, v_inj, nullif(btrim(coalesce(info->>'note', '')), ''), true, now())
  on conflict (player_id) do update
    set ankle_l = excluded.ankle_l, ankle_r = excluded.ankle_r, ankle_last = excluded.ankle_last,
        knee_injury = excluded.knee_injury, pain = excluded.pain, injuries = excluded.injuries, note = excluded.note,
        consent = true, updated_at = now();
  return pid;
end;
$function$;

CREATE OR REPLACE FUNCTION public.update_my_profile(info jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  pid uuid := private.my_player_id();
  v_height numeric := nullif(info->>'height', '')::numeric;
  v_weight numeric := nullif(info->>'weight', '')::numeric;
  v_exp numeric := nullif(info->>'exp', '')::numeric;
  v_wexp text := nullif(info->>'weight_exp', '');
  v_ny smallint := nullif(info->>'club_year', '')::smallint;
begin
  if pid is null or private.my_role() not in ('player', 'coach') then raise exception '권한이 없어요' using errcode = '42501'; end if;
  if v_height is not null and (v_height < 140 or v_height > 220) then raise exception '키를 확인해 주세요' using errcode = '23514'; end if;
  if v_weight is not null and (v_weight < 40 or v_weight > 150) then raise exception '몸무게를 확인해 주세요' using errcode = '23514'; end if;
  if v_exp is not null and (v_exp < 0 or v_exp > 20) then raise exception '배구 경력을 확인해 주세요' using errcode = '23514'; end if;
  if v_wexp is not null and v_wexp not in ('none', 'machine', 'free', 'oly') then raise exception '웨이트 경험을 골라 주세요' using errcode = '23514'; end if;
  if v_ny is not null and (v_ny < 1 or v_ny > 10) then raise exception '년차는 1–10으로 입력해 주세요' using errcode = '23514'; end if;
  update public.players set club_year = v_ny, exp = v_exp, weight_exp = coalesce(v_wexp, weight_exp), height = null, weight = null where id = pid;
  insert into public.player_private (player_id, height, weight, updated_at) values (pid, v_height, v_weight, now())
    on conflict (player_id) do update set height = excluded.height, weight = excluded.weight, updated_at = now();
end $function$;

alter table public.players drop column if exists year;

-- ============ 2026-12-01 보안 점검: 남녀부 바꾸기는 총관리자만 · super 칸 보호 ============
create or replace function public.switch_team(t text)
 returns void language plpgsql security definer set search_path to ''
as $function$
begin
  if not coalesce((select super from public.profiles where id = auth.uid()), false) then raise exception '총관리자만 남녀부를 바꿀 수 있어요' using errcode = '42501'; end if;
  if not exists (select 1 from public.teams where id = t) then raise exception '팀을 확인해 주세요' using errcode = '23514'; end if;
  update public.profiles set team_id = t where id = auth.uid();
end $function$;

-- super 칸은 총관리자만 바꿈 (관리자가 profiles 를 고칠 수 있어도 스스로 총관리자가 되지 못하게). 서버(auth.uid() 없음)는 통과.
create or replace function private.guard_super()
 returns trigger language plpgsql security definer set search_path to ''
as $function$
begin
  if new.super is distinct from old.super and auth.uid() is not null
     and not coalesce((select p.super from public.profiles p where p.id = auth.uid()), false) then
    raise exception '총관리자 표시는 바꿀 수 없어요' using errcode = '42501';
  end if;
  return new;
end $function$;
revoke all on function private.guard_super() from public, anon, authenticated;
drop trigger if exists profiles_guard_super on public.profiles;
create trigger profiles_guard_super before update of super on public.profiles
  for each row execute function private.guard_super();

-- ============ 2026-12-04 처음 로그인 소개 카드: 본 사람 표시 ============
-- 이미 있는 계정은 본 걸로(true), 새 계정부터 false → 처음 들어오면 한 번 뜸
alter table public.profiles add column if not exists intro_seen boolean not null default true;
alter table public.profiles alter column intro_seen set default false;
create or replace function public.intro_done()
 returns void language sql security definer set search_path to ''
as $function$ update public.profiles set intro_seen = true where id = auth.uid(); $function$;
revoke all on function public.intro_done() from public, anon;
grant execute on function public.intro_done() to authenticated;
-- 2026-12-04 사용자 요청: 기존 부원도 소개 카드를 한 번 보게
update public.profiles set intro_seen = false where intro_seen = true;
-- 2026-12-04 사용자 요청: 소개 카드는 '다시 보지 않기'를 눌러야 안 뜸 → 그 전 규칙(닫기 = 본 것)으로 닫은 사람도 다시 보게
update public.profiles set intro_seen = false where intro_seen = true;

-- 2026-12-08 훈련 출석 투표 주간 마감: 그 주(월–일) 정규 훈련 불참 · 자율 훈련 참/불참은 전주 일요일 23:59(KST)에 마감.
-- 마감 뒤에도 바꿀 수 있지만 사유를 남겨야 함(vote_late) → 훈련 담당 · 부주장 · 관리자(attend)가 홈 '할 일'에서 확인.
-- 자율 훈련이 마감 뒤에 열렸으면 그 자율 훈련 마감 = 연 뒤 24시간과 시작 시각 중 빠른 것.
create or replace function private.vote_due(d date, sid uuid default null) returns timestamptz
language sql stable security definer set search_path = '' as $$
  with w as (select ((d - (extract(isodow from d)::int - 1))::timestamp at time zone 'Asia/Seoul') as due)
  select case when sid is null then w.due else coalesce((
    select case when o.created_at < w.due then w.due
      else least(o.created_at + interval '24 hours',
        (o.date + case when o.start_time ~ '^\d{1,2}:\d{2}' then substring(o.start_time from '^\d{1,2}:\d{2}')::time else time '23:59' end)::timestamp at time zone 'Asia/Seoul') end
    from public.open_sessions o where o.id = sid), w.due) end
  from w
$$;

create table if not exists public.vote_late (
  id uuid primary key default gen_random_uuid(),
  team_id text not null default private.my_team() references public.teams(id),
  player_id uuid not null references public.players(id) on delete cascade,
  kind text not null check (kind in ('abs', 'open')),
  date date not null,
  ref_id uuid,
  what text not null check (what in ('out', 'in', 'edit')),
  reason text not null check (char_length(btrim(reason)) between 1 and 200),
  created_at timestamptz not null default now(),
  seen_by uuid references auth.users(id) on delete set null,
  seen_at timestamptz
);
create index if not exists vote_late_team on public.vote_late (team_id, created_at desc);
create index if not exists vote_late_player on public.vote_late (player_id, date);
alter table public.vote_late enable row level security;
create policy "team scope" on public.vote_late as restrictive for all using (team_id = (select private.my_team())) with check (team_id = (select private.my_team()));
create policy "late read" on public.vote_late for select to authenticated using (player_id = (select private.my_player_id()) or private.can('attend'));
create policy "late add" on public.vote_late for insert to authenticated with check (player_id = (select private.my_player_id()) and seen_at is null and seen_by is null);
create trigger keep_deleted before delete on public.vote_late for each row execute function private.keep_deleted();

-- 확인 표시는 attend 만 (다른 칸은 못 바꿈)
create or replace function public.vote_late_seen(ids uuid[]) returns integer
language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if not private.can('attend') then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.vote_late set seen_by = auth.uid(), seen_at = now()
  where id = any (ids) and team_id = private.my_team() and seen_at is null;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.vote_late_seen(uuid[]) from public, anon;
grant execute on function public.vote_late_seen(uuid[]) to authenticated;

-- 마감 뒤 본인 변경은 방금(10분 안) 남긴 사유가 있어야 됨
create or replace function private.vote_late_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record; d date; sid uuid;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  if r.player_id is distinct from private.my_player_id() then return r; end if;
  if tg_table_name = 'absences' then d := r.date;
  else sid := r.session_id; select o.date into d from public.open_sessions o where o.id = sid; end if;
  if d is null or d < (now() at time zone 'Asia/Seoul')::date or now() < private.vote_due(d, sid) then return r; end if;
  if tg_op = 'UPDATE' and tg_table_name = 'open_votes' and new.going = old.going then return r; end if;
  if not exists (select 1 from public.vote_late l where l.player_id = r.player_id and l.date = d and l.ref_id is not distinct from sid
    and l.kind = case when tg_table_name = 'absences' then 'abs' else 'open' end and l.created_at > now() - interval '10 minutes') then
    raise exception 'vote_late' using errcode = 'P0001';
  end if;
  return r;
end $$;
create trigger vote_late_guard before insert or update or delete on public.absences for each row execute function private.vote_late_guard();
create trigger vote_late_guard before insert or update or delete on public.open_votes for each row execute function private.vote_late_guard();

-- 매일 스냅샷 목록에 vote_late 더함
CREATE OR REPLACE FUNCTION private.take_snapshot()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare t text; k integer := 0;
begin
  foreach t in array array['teams','profiles','players','player_private','player_contacts','health','tests','pain_checks','lift_sets','logs','day_picks','program_edits',
    'events','terms','team_off','practice_times','practice_plans','friendlies','event_votes','entries','lineups','absences','open_sessions','open_votes','guest_votes',
    'notices','videos','training_notes','cups','cup_teams','cup_matches','cup_avail','cup_photos','scout_matches','scout_events','scout_points','live_games','live_rallies','scout_reports',
    'settle_trips','settle_items','vote_late'] loop
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('insert into private.snapshots (tbl, n, data) select %L, count(*), coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x', t, t);
    k := k + 1;
  end loop;
  delete from private.snapshots where taken_at < now() - interval '15 days';
  delete from private.trash where deleted_at < now() - interval '60 days';
  delete from public.client_errors where at < now() - interval '60 days';
  return k;
end $function$;

-- 졸업 · 탈퇴 때 마감 후 변경 사유도 지움
CREATE OR REPLACE FUNCTION private.wipe_personal(pid uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  delete from public.player_contacts where player_id = pid;
  delete from public.player_private where player_id = pid;
  delete from public.health where player_id = pid;
  delete from public.training_notes where player_id = pid;
  delete from public.pain_checks where player_id = pid;
  delete from public.absences where player_id = pid;
  delete from public.program_edits where player_id = pid;
  delete from public.day_picks where player_id = pid;
  delete from public.open_votes where player_id = pid;
  delete from public.event_votes where player_id = pid;
  delete from public.vote_late where player_id = pid;
  delete from public.push_subs where player_id = pid or user_id in (select id from public.profiles where player_id = pid);
  update public.players set height = null, weight = null, adjust = '{}'::jsonb where id = pid;
end $function$;

-- 2026-12-08 마감 후 변경 → 그 팀 attend(훈련 담당 · 부주장 · 관리자 · 주장) 휴대폰 알림 (push 서버 함수 kind 'late')
CREATE OR REPLACE FUNCTION public.push_targets(kind text)
 RETURNS TABLE(endpoint text, p256dh text, auth text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with t as (select (now() at time zone 'Asia/Seoul')::date as d, extract(hour from now() at time zone 'Asia/Seoul')::int as h)
  select s.endpoint, s.p256dh, s.auth from public.push_subs s, t
  where case kind
    when 'evening' then s.player_id is not null and s.evening and s.evening_at = t.h and t.d = any(s.train_days)
      and not exists (select 1 from public.logs l where l.player_id = s.player_id and l.date = t.d)
    when 'notice' then s.notice
    when 'late' then exists (select 1 from public.profiles p left join public.players pl on pl.id = p.player_id
      where p.id = s.user_id and (p.role = 'coach' or (p.role = 'player' and pl.titles && array['ops', 'vice'])))
    else false end
$function$;

create or replace function private.vote_late_push() returns trigger
language plpgsql security definer set search_path = '' as $$
declare nm text;
begin
  select name into nm from public.players where id = new.player_id;
  perform private.push_call('late', jsonb_build_object('team', new.team_id, 'title',
    coalesce(nm, '') || ' · ' || to_char(new.date, 'FMMM/FMDD') || ' ' || case new.kind when 'abs' then '정규 훈련' else '자율 훈련' end
    || ' ' || case new.what when 'out' then '불참' when 'in' then '참석' else '수정' end || ' · ' || new.reason));
  return new;
end $$;
create trigger vote_late_push after insert on public.vote_late for each row execute function private.vote_late_push();

-- 2026-12-09 새해 넘김: 1월 1일 0시(KST)에 지난해 팀 데이터 보관본(private.year_archive) → 년차 · 배구 경력 +1 (해마다 한 번)
create table if not exists private.year_archive (
  year int not null, tbl text not null, n int not null, data jsonb not null,
  taken_at timestamptz default now() not null, primary key (year, tbl));
create table if not exists private.year_rollover (year int primary key, n int, at timestamptz default now() not null);
create or replace function private.year_archive_save(y int default null) returns integer language plpgsql security definer set search_path = '' as $$
declare t text; k int := 0;
begin
  y := coalesce(y, extract(year from now() at time zone 'Asia/Seoul')::int - 1);
  for t in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind = 'r' and c.relname not like 'jp\_%' and c.relname not in ('push_subs', 'client_errors') order by 1 loop
    execute format('insert into private.year_archive (year, tbl, n, data) select %s, %L, count(*), coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x on conflict (year, tbl) do nothing', y, t, t);
    k := k + 1;
  end loop;
  return k;
end $$;
create or replace function private.new_year_rollover() returns integer language plpgsql security definer set search_path = '' as $$
declare y int := extract(year from now() at time zone 'Asia/Seoul')::int; k int;
begin
  if extract(month from now() at time zone 'Asia/Seoul') <> 1 or exists (select 1 from private.year_rollover where year = y) then return 0; end if;
  perform private.year_archive_save(y - 1);
  update public.players set
    club_year = case when club_year is null then null else least(club_year + 1, 10) end,
    exp = case when exp is null or military then exp else least(exp + 1, 20) end
  where not coalesce(alumni, false) and (club_year is not null or exp is not null);
  get diagnostics k = row_count;
  insert into private.year_rollover (year, n) values (y, k);
  return k;
end $$;
revoke all on function private.year_archive_save(int) from public, anon, authenticated;
revoke all on function private.new_year_rollover() from public, anon, authenticated;
select cron.schedule('new-year-rollover', '0 15 31 12 *', $$select private.new_year_rollover()$$);
select cron.schedule('new-year-rollover-retry', '0 0 1 1 *', $$select private.new_year_rollover()$$);

-- 2026-12-09 팀 영상: 연도(year) — 그해 뒤에 들어온 부원은 못 봄(들어온 해 = 올해 − 년차 + 1, 년차 비면 올해). 관리자 · 영상 권한은 다 봄
--             남녀 함께(both_teams) — 섞인 재생목록은 두 팀 다 봄(쓰기는 올린 팀만)
alter table public.videos add column if not exists year smallint check (year between 2000 and 2100);
alter table public.videos add column if not exists both_teams boolean not null default false;
comment on column public.videos.year is '영상 연도: 그해 뒤에 들어온 부원은 안 보임';
comment on column public.videos.both_teams is '남녀부 둘 다 봄';
create or replace function private.my_join_year() returns int language sql stable security definer set search_path = '' as $$
  select extract(year from now() at time zone 'Asia/Seoul')::int - coalesce((
    select pl.club_year from public.profiles p join public.players pl on pl.id = p.player_id where p.id = auth.uid()), 1) + 1
$$;
revoke all on function private.my_join_year() from public, anon;
grant execute on function private.my_join_year() to authenticated;
alter policy "team scope" on public.videos
  using (team_id = (select private.my_team()) or both_teams)
  with check (team_id = (select private.my_team()));
alter policy "videos read" on public.videos
  using (private.is_member() and (year is null or private.can('video') or year >= (select private.my_join_year())));
create policy "videos team write" on public.videos as restrictive for update to authenticated
  using (team_id = (select private.my_team())) with check (team_id = (select private.my_team()));
create policy "videos team delete" on public.videos as restrictive for delete to authenticated
  using (team_id = (select private.my_team()));

-- 2026-12-09: 한 달에 한 번 통증 체크 — '없음'(area = 'none', 모든 부위 0) 허용
alter table public.pain_checks drop constraint pain_checks_area_check;
alter table public.pain_checks add constraint pain_checks_area_check check (area = any (array['knee','shoulder','ankle','back','wrist','finger','none']));

-- 2026-12-09: 월 1회 통증 체크 — 부원이 '지금 아픈 곳'(health.pain)을 직접 갱신
CREATE OR REPLACE FUNCTION public.update_my_pain(pain jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare pid uuid := private.my_player_id();
begin
  if pid is null or private.my_role() not in ('player', 'coach') then raise exception '권한이 없어요' using errcode = '42501'; end if;
  if jsonb_typeof(pain) <> 'object' or length(pain::text) > 2000 then
    raise exception '통증 정보를 확인해 주세요' using errcode = '23514';
  end if;
  insert into public.health (player_id, pain, updated_at) values (pid, pain, now())
  on conflict (player_id) do update set pain = excluded.pain, updated_at = now();
end $function$;
revoke all on function public.update_my_pain(jsonb) from public, anon;
grant execute on function public.update_my_pain(jsonb) to authenticated;

-- 2026-12-09 불참 명단은 팀 모두, 사유(reason · note)는 본인 · attend(관리자 · 주장 · 부주장 · 훈련 담당)만
create or replace function public.team_absent(since date)
returns table (player_id uuid, date date)
language sql stable security definer set search_path = '' as $$
  select a.player_id, a.date from public.absences a
  where private.is_member() and a.date >= since
    and private.player_team(a.player_id) = private.my_team()
$$;
revoke all on function public.team_absent(date) from public, anon;
grant execute on function public.team_absent(date) to authenticated;

create or replace function public.team_votes()
returns table (kind text, ref_id uuid, player_id uuid, going boolean, updated_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select v.kind, v.ref_id, v.player_id, v.going, v.updated_at from public.event_votes v
  where private.is_member()
    and private.player_team(v.player_id) = private.my_team()
$$;
revoke all on function public.team_votes() from public, anon;
grant execute on function public.team_votes() to authenticated;

-- event_votes 표 자체(사유 포함)는 본인('votes mine') · attend만 읽음
alter policy "votes read" on public.event_votes using (private.can('attend'));

-- 2026-12-09 전력분석 분석 대상 팀 (null = 양 팀, us = 분석 팀만, opp = 상대 팀만)
alter table public.scout_matches add column if not exists focus text;
alter table public.scout_matches drop constraint if exists scout_matches_focus_check;
alter table public.scout_matches add constraint scout_matches_focus_check check (focus is null or focus in ('us','opp'));

-- 2026-12-09 완성도 점검: settle_items 정책에서 auth.uid()를 한 번만 계산 + 빠진 외래키 색인
alter policy "mine add" on public.settle_items with check ((author = (select auth.uid())) and (paid_by = (select private.my_player_id())) and private.settle_open_member(trip_id));
alter policy "mine delete" on public.settle_items using ((author = (select auth.uid())) and (not ok) and private.settle_open_member(trip_id));
alter policy "mine edit" on public.settle_items using ((author = (select auth.uid())) and (not ok) and private.settle_open_member(trip_id)) with check ((author = (select auth.uid())) and (paid_by = (select private.my_player_id())) and private.settle_open_member(trip_id));
alter policy "mine read" on public.settle_items using ((author = (select auth.uid())) or (paid_by = (select private.my_player_id())));
create index if not exists settle_items_paid_by on public.settle_items (paid_by);
create index if not exists settle_items_team on public.settle_items (team_id);
create index if not exists vote_late_seen_by on public.vote_late (seen_by);

-- 2026-12-09 고침: 마감 뒤 불참이 저장 안 되던 문제. absences 에서 new.going 을 읽어 42703 (plpgsql 의 and 는 끝까지 계산) → open_votes 일 때만 비교
create or replace function private.vote_late_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record; d date; sid uuid;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  if r.player_id is distinct from private.my_player_id() then return r; end if;
  if tg_table_name = 'absences' then d := r.date;
  else
    sid := r.session_id;
    if tg_op = 'UPDATE' then
      if new.going = old.going then return r; end if;
    end if;
    select o.date into d from public.open_sessions o where o.id = sid;
  end if;
  if d is null or d < (now() at time zone 'Asia/Seoul')::date or now() < private.vote_due(d, sid) then return r; end if;
  if not exists (select 1 from public.vote_late l where l.player_id = r.player_id and l.date = d and l.ref_id is not distinct from sid
    and l.kind = case when tg_table_name = 'absences' then 'abs' else 'open' end and l.created_at > now() - interval '10 minutes') then
    raise exception 'vote_late' using errcode = 'P0001';
  end if;
  return r;
end $$;

-- 2026-12-11 늦참 · 조퇴: 정규 훈련(absences) · 자율 훈련(open_votes) · 대회 · 교류전(event_votes)
alter table public.absences add column if not exists mode text not null default 'out';
alter table public.absences add column if not exists at_time time;
alter table public.absences add constraint absences_mode_check check (mode in ('out', 'late', 'early') and (mode = 'out' or at_time is not null));
alter table public.open_votes add column if not exists mode text;
alter table public.open_votes add column if not exists at_time time;
alter table public.open_votes add constraint open_votes_mode_check check ((mode is null or (going and mode in ('late', 'early') and at_time is not null)));
alter table public.event_votes add column if not exists mode text;
alter table public.event_votes add column if not exists at_time time;
alter table public.event_votes add constraint event_votes_mode_check check ((mode is null or (going and mode in ('late', 'early') and at_time is not null)));
alter table public.vote_late add column if not exists mode text;
alter table public.vote_late add constraint vote_late_mode_check check (mode is null or mode in ('late', 'early'));

-- 불참 명단(사유 없이)은 진짜 불참만
create or replace function public.team_absent(since date)
returns table (player_id uuid, date date)
language sql stable security definer set search_path = '' as $$
  select a.player_id, a.date from public.absences a
  where private.is_member() and a.date >= since and a.mode = 'out'
    and private.player_team(a.player_id) = private.my_team()
$$;

-- 늦참 · 조퇴 명단(시각만, 사유 없이)은 팀 모두
create or replace function public.team_part(since date)
returns table (kind text, ref_id uuid, player_id uuid, date date, mode text, at_time time)
language sql stable security definer set search_path = '' as $$
  select 'abs', null::uuid, a.player_id, a.date, a.mode, a.at_time from public.absences a
  where private.is_member() and a.date >= since and a.mode <> 'out'
    and private.player_team(a.player_id) = private.my_team()
  union all
  select v.kind, v.ref_id, v.player_id, null::date, v.mode, v.at_time from public.event_votes v
  where private.is_member() and v.mode is not null
    and private.player_team(v.player_id) = private.my_team()
$$;
revoke all on function public.team_part(date) from public, anon;
grant execute on function public.team_part(date) to authenticated;

-- 자율 훈련: 참 · 불참이 같아도 늦참 · 조퇴 · 시각이 바뀌면 마감 규칙
create or replace function private.vote_late_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record; d date; sid uuid;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  if r.player_id is distinct from private.my_player_id() then return r; end if;
  if tg_table_name = 'absences' then d := r.date;
  else
    sid := r.session_id;
    if tg_op = 'UPDATE' then
      if new.going = old.going then
        if new.mode is not distinct from old.mode then
          if new.at_time is not distinct from old.at_time then return r; end if;
        end if;
      end if;
    end if;
    select o.date into d from public.open_sessions o where o.id = sid;
  end if;
  if d is null or d < (now() at time zone 'Asia/Seoul')::date or now() < private.vote_due(d, sid) then return r; end if;
  if not exists (select 1 from public.vote_late l where l.player_id = r.player_id and l.date = d and l.ref_id is not distinct from sid
    and l.kind = case when tg_table_name = 'absences' then 'abs' else 'open' end and l.created_at > now() - interval '10 minutes') then
    raise exception 'vote_late' using errcode = 'P0001';
  end if;
  return r;
end $$;

create or replace function private.vote_late_push() returns trigger
language plpgsql security definer set search_path = '' as $$
declare nm text;
begin
  select name into nm from public.players where id = new.player_id;
  perform private.push_call('late', jsonb_build_object('team', new.team_id, 'title',
    coalesce(nm, '') || ' · ' || to_char(new.date, 'FMMM/FMDD') || ' ' || case new.kind when 'abs' then '정규 훈련' else '자율 훈련' end
    || ' ' || case when new.mode = 'late' then '늦참' when new.mode = 'early' then '조퇴' when new.what = 'out' then '불참' when new.what = 'in' then '참석' else '수정' end || ' · ' || new.reason));
  return new;
end $$;

-- 2026-12-11 대회 이동: stay = 지방 · 숙박(대회 전체 한 번 투표), day = 서울 · 당일(여러 날이면 날짜별 참 · 불참). null = 예전(전체 한 번)
alter table public.events add column if not exists trip text;
alter table public.events add constraint events_trip_check check (trip is null or trip in ('stay', 'day'));
-- 날짜별 투표: 참인 날만 (going = 참인 날이 하나라도 있음)
alter table public.event_votes add column if not exists days date[];

-- 늦참 · 조퇴 + 날짜별 대회 참인 날(mode 'day')은 팀 모두 (사유 없이)
create or replace function public.team_part(since date)
returns table (kind text, ref_id uuid, player_id uuid, date date, mode text, at_time time)
language sql stable security definer set search_path = '' as $$
  select 'abs', null::uuid, a.player_id, a.date, a.mode, a.at_time from public.absences a
  where private.is_member() and a.date >= since and a.mode <> 'out'
    and private.player_team(a.player_id) = private.my_team()
  union all
  select v.kind, v.ref_id, v.player_id, null::date, v.mode, v.at_time from public.event_votes v
  where private.is_member() and v.mode is not null
    and private.player_team(v.player_id) = private.my_team()
  union all
  select v.kind, v.ref_id, v.player_id, d, 'day', null::time from public.event_votes v, unnest(v.days) d
  where private.is_member() and v.days is not null
    and private.player_team(v.player_id) = private.my_team()
$$;
-- 삼육대배(띄엄띄엄 12/13 · 12/20)는 서울 · 당일로
update public.events set trip = 'day' where name = '삼육대배' and start_date = '2026-12-13';

-- 2026-12-11 대회 지역(시·도). 서울 · 경기 = 당일(trip day), 그 외 = 숙박(trip stay) — 앱이 저장할 때 trip도 같이 씀
alter table public.events add column if not exists region text;
alter table public.events add constraint events_region_check check (region is null or char_length(region) <= 20);
update public.events set region = '서울' where name = '삼육대배' and start_date = '2026-12-13';

-- 2026-12-11: 대회 대진표(사진 · PDF) — events.files + 비공개 버킷 event-files (읽기 부원, 올리기 일정 담당)
alter table public.events add column if not exists files jsonb not null default '[]'::jsonb;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('event-files', 'event-files', false, 10485760, array['image/jpeg','image/png','image/webp','application/pdf']) on conflict (id) do nothing;
create policy "members read event files" on storage.objects for select to authenticated using (bucket_id = 'event-files' and private.is_member());
create policy "schedule upload event files" on storage.objects for insert to authenticated with check (bucket_id = 'event-files' and private.can('schedule'));

-- ============ 2026-12-11 여자부 키도 비공개 · 비공개 칸은 DB가 비움(관리자도 못 봄) ============
alter table public.player_private add column if not exists height_private boolean not null default false;
create or replace function public.set_height_private(on_ boolean) returns void language plpgsql security definer set search_path = '' as $$
declare pid uuid := private.my_player_id();
begin
  if pid is null then raise exception '권한이 없어요' using errcode = '42501'; end if;
  insert into public.player_private (player_id, height, height_private, updated_at) values (pid, null, coalesce(on_, false), now())
    on conflict (player_id) do update set height_private = coalesce(on_, false), height = case when coalesce(on_, false) then null else public.player_private.height end, updated_at = now();
  if coalesce(on_, false) then update public.players set height = null where id = pid; end if;
end $$;
revoke all on function public.set_height_private(boolean) from public, anon;
grant execute on function public.set_height_private(boolean) to authenticated;

create or replace function private.drop_private_body() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.height_private then new.height := null; end if;
  if new.weight_private then new.weight := null; end if;
  return new;
end $$;
drop trigger if exists drop_private_body on public.player_private;
create trigger drop_private_body before insert or update on public.player_private for each row execute function private.drop_private_body();
update public.player_private set height = case when height_private then null else height end, weight = case when weight_private then null else weight end where (height_private and height is not null) or (weight_private and weight is not null);

-- 2026-12-11: 대회도 투표 대상 지정(교류전처럼) — 대상 아닌 사람은 투표 못 함 · 출석률에서 빠짐
alter table public.events add column if not exists vote_to uuid[];
create or replace function private.ev_vote_ok(eid uuid, pid uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select e.vote_to is null or pid = any (e.vote_to) from public.events e where e.id = eid), true)
$$;
create policy "event target add" on public.event_votes as restrictive for insert to authenticated
  with check (kind <> 'event' or private.ev_vote_ok(ref_id, player_id));
create policy "event target edit" on public.event_votes as restrictive for update to authenticated
  using (true) with check (kind <> 'event' or private.ev_vote_ok(ref_id, player_id));
-- 2026-12-11 방학 합동 자율 훈련(남녀부 함께, 월 · 수 · 목 · 금) + 대회 전 필참 주(events.must_weeks, 기본 2)
alter table public.events add column if not exists must_weeks smallint;
alter table public.events add constraint events_must_weeks_check check (must_weeks is null or must_weeks between 0 and 4);
alter table public.open_sessions add column if not exists joint boolean not null default false;
alter table public.open_sessions add column if not exists canceled boolean not null default false;
create unique index if not exists open_sessions_joint on public.open_sessions (team_id, date) where joint;

create or replace function public.joint_ensure(ds date[])
returns setof public.open_sessions
language plpgsql security definer set search_path = '' as $$
declare t text := private.my_team();
begin
  if t is null or not private.is_member() or coalesce(array_length(ds, 1), 0) > 60 then return; end if;
  return query
  insert into public.open_sessions (team_id, date, start_time, end_time, joint, canceled, created_by)
  select t, d, coalesce(o.start_time, '18:00'), coalesce(o.end_time, '22:00'), true, coalesce(o.canceled, false), auth.uid()
  from unnest(ds) as d
  left join lateral (select x.start_time, x.end_time, x.canceled from public.open_sessions x where x.joint and x.date = d and x.team_id <> t limit 1) o on true
  where extract(isodow from d) in (1, 3, 4, 5) and d between (now() at time zone 'Asia/Seoul')::date - 1 and (now() at time zone 'Asia/Seoul')::date + 70
  on conflict (team_id, date) where joint do nothing
  returning *;
end $$;
revoke all on function public.joint_ensure(date[]) from public, anon;
grant execute on function public.joint_ensure(date[]) to authenticated;

create or replace function public.joint_set(d date, st text, en text, cancel boolean)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.can('attend') then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.open_sessions set start_time = coalesce(st, start_time), end_time = coalesce(en, end_time), canceled = coalesce(cancel, canceled)
  where joint and date = d;
end $$;
revoke all on function public.joint_set(date, text, text, boolean) from public, anon;
grant execute on function public.joint_set(date, text, text, boolean) to authenticated;

create or replace function public.joint_votes(d1 date, d2 date)
returns table (date date, team_id text, name text, going boolean, mode text, at_time time)
language sql stable security definer set search_path = '' as $$
  select o.date, o.team_id, p.name, v.going, v.mode, v.at_time
  from public.open_sessions o join public.open_votes v on v.session_id = o.id join public.players p on p.id = v.player_id
  where private.is_member() and o.joint and not o.canceled and o.date between d1 and d2 and o.team_id <> private.my_team()
    and not coalesce(p.military, false) and not coalesce(p.alumni, false)
$$;
revoke all on function public.joint_votes(date, date) from public, anon;
grant execute on function public.joint_votes(date, date) to authenticated;

create or replace function private.vote_due(d date, sid uuid default null) returns timestamptz
language sql stable security definer set search_path = '' as $$
  with w as (select ((d - (extract(isodow from d)::int - 1))::timestamp at time zone 'Asia/Seoul') as due)
  select case when sid is null then w.due else coalesce((
    select case when o.joint or o.created_at < w.due then w.due
      else least(o.created_at + interval '24 hours',
        (o.date + case when o.start_time ~ '^\d{1,2}:\d{2}' then substring(o.start_time from '^\d{1,2}:\d{2}')::time else time '23:59' end)::timestamp at time zone 'Asia/Seoul') end
    from public.open_sessions o where o.id = sid), w.due) end
  from w
$$;

-- 2026-12-11 대회 전 필참 요일(0 = 월 … 6 = 일). null = 그 학기 정규 훈련 요일
alter table public.events add column if not exists must_days smallint[];
alter table public.events add constraint events_must_days_check check (must_days is null or must_days <@ array[0,1,2,3,4,5,6]::smallint[]);

-- 2026-12-12 방학 합동 자율 훈련 날 다른 팀 훈련 계획(공개한 것만) 보기
create or replace function public.joint_plans(d1 date, d2 date)
returns table (team_id text, date date, title text, goal text, blocks jsonb)
language sql stable security definer set search_path = '' as $$
  select p.team_id, p.date, p.title, p.goal, p.blocks
  from public.practice_plans p
  where private.is_member() and p.published and p.date between d1 and d2 and p.team_id <> private.my_team()
    and exists (select 1 from public.open_sessions o where o.joint and not o.canceled and o.date = p.date and o.team_id = p.team_id)
$$;
revoke all on function public.joint_plans(date, date) from public, anon;
grant execute on function public.joint_plans(date, date) to authenticated;

-- 2026-12-13 전력분석 공격 강타 · 연타: Hit In Play 의 연타만 shot = 'soft' (득점 · 범실은 동작 이름으로 구분: Tip · Dump = 연타)
alter table public.scout_events add column if not exists shot text;
alter table public.scout_events drop constraint if exists scout_events_shot_check;
alter table public.scout_events add constraint scout_events_shot_check check (shot is null or shot = 'soft');

-- 2026-12-14 예선 탈락: events.cut = 마지막으로 뛴 날. 당일(trip day) 대회는 그 뒤 경기 날(본선)을 앱에서 없앰, 지방(숙박) 대회는 그대로. 상대 팀 달력(guest_cal)에도 trip · cut
alter table public.events add column if not exists cut date;
comment on column public.events.cut is '예선 탈락: 이 날 뒤 경기 날은 없앰(당일 대회만)';
CREATE OR REPLACE FUNCTION public.guest_cal()
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select case when private.is_member() then jsonb_build_object(
    'team', (select jsonb_build_object('id', t.id, 'label', t.label, 'swap_days', t.swap_days) from public.teams t where t.id <> private.my_team() order by t.id limit 1),
    'events', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'name', e.name, 'kind', e.kind, 'start', e.start_date, 'end', e.end_date, 'dates', e.dates, 'trip', e.trip, 'cut', e.cut)), '[]') from public.events e where e.team_id <> private.my_team()),
    'off', (select coalesce(jsonb_agg(o.date), '[]') from public.team_off o where o.team_id <> private.my_team()),
    'times', (select coalesce(jsonb_agg(jsonb_build_object('key', p.key, 'start', to_char(p.start_time, 'HH24:MI'), 'end', to_char(p.end_time, 'HH24:MI'))), '[]') from public.practice_times p where p.team_id <> private.my_team()),
    'fr', (select coalesce(jsonb_agg(distinct f.date), '[]') from public.friendlies f where f.team_id <> private.my_team())
  ) end
$function$;

-- 2026-12-16 투표 공지 글(여러 줄) · 댓글
alter table public.events add column if not exists info text;
alter table public.events add constraint events_info_check check (info is null or char_length(info) <= 1500);
alter table public.friendlies add column if not exists info text;
alter table public.friendlies add constraint friendlies_info_check check (info is null or char_length(info) <= 1500);

create table if not exists public.vote_comments (
  id uuid primary key default gen_random_uuid(),
  team_id text not null default private.my_team() references public.teams(id),
  kind text not null check (kind in ('event', 'friendly')),
  ref_id uuid not null,
  player_id uuid not null references public.players(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 300),
  created_at timestamptz not null default now()
);
create index if not exists vote_comments_ref on public.vote_comments (kind, ref_id, created_at);
alter table public.vote_comments enable row level security;
create policy "team scope" on public.vote_comments as restrictive for all using (team_id = (select private.my_team())) with check (team_id = (select private.my_team()));
create policy "cmt read" on public.vote_comments for select to authenticated using (private.is_member());
create policy "cmt add" on public.vote_comments for insert to authenticated with check (player_id = (select private.my_player_id()));
create policy "cmt mine" on public.vote_comments for delete to authenticated using (player_id = (select private.my_player_id()));
create trigger keep_deleted before delete on public.vote_comments for each row execute function private.keep_deleted();
grant select, insert, delete on public.vote_comments to authenticated;

-- 2026-12-16 팀 행사(party) 일정 종류 · 매일 스냅샷에 vote_comments
alter table public.events drop constraint events_kind_check;
alter table public.events add constraint events_kind_check check (kind = any (array['major','minor','tryout','off','termend','ob','semstart','party']));

CREATE OR REPLACE FUNCTION private.take_snapshot()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare t text; k integer := 0;
begin
  foreach t in array array['teams','profiles','players','player_private','player_contacts','health','tests','pain_checks','lift_sets','logs','day_picks','program_edits',
    'events','terms','team_off','practice_times','practice_plans','friendlies','event_votes','entries','lineups','absences','open_sessions','open_votes','guest_votes',
    'notices','videos','training_notes','cups','cup_teams','cup_matches','cup_avail','cup_photos','scout_matches','scout_events','scout_points','live_games','live_rallies','scout_reports',
    'settle_trips','settle_items','vote_late','vote_comments'] loop
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('insert into private.snapshots (tbl, n, data) select %L, count(*), coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x', t, t);
    k := k + 1;
  end loop;
  delete from private.snapshots where taken_at < now() - interval '15 days';
  delete from private.trash where deleted_at < now() - interval '60 days';
  delete from public.client_errors where at < now() - interval '60 days';
  return k;
end $function$;

-- 2026-12-16 투표 공지: 대회 · 교류전 · 팀 행사 공지 글을 홈 공지에도(처음 올릴 때 알림). 일정 담당(schedule)도 이 줄은 씀
alter table public.notices add column if not exists vote_kind text;
alter table public.notices add column if not exists vote_ref uuid;
alter table public.notices add constraint notices_vote_check check ((vote_kind is null and vote_ref is null) or (vote_kind in ('event', 'friendly') and vote_ref is not null));
create unique index if not exists notices_vote_ref on public.notices (vote_ref) where vote_ref is not null;
create policy "schedule vote notices" on public.notices for all to authenticated using (vote_ref is not null and private.can('schedule')) with check (vote_ref is not null and private.can('schedule'));

-- 2026-12-17 노션 훈련(2027 주장) → 훈련 계획 자동 채우기. 팀마다 노션 페이지 링크 하나, 서버 함수 notion-training 이 날짜별 훈련을 practice_plans 에 씀
alter table public.teams add column if not exists notion_url text;
alter table public.practice_plans add column if not exists start_time text;   -- 노션 '훈련 시간' 시작 (HH:MM), 없으면 그날 정규 훈련 시각
alter table public.practice_plans add column if not exists notion_id text;    -- 노션에서 온 계획(페이지 id 또는 '첫페이지#날짜'). 앱에서 만든 계획은 null → 동기화가 안 건드림
alter table public.practice_plans add column if not exists notion_at text;    -- 노션 마지막 수정 시각(바뀐 것만 다시 씀)
create or replace function public.set_notion_url(u text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.can('practice') then raise exception '권한 없음' using errcode = '42501'; end if;
  if coalesce(u, '') <> '' and u !~* '[0-9a-f]{32}' then raise exception '노션 링크를 확인해 주세요' using errcode = '23514'; end if;
  update public.teams set notion_url = nullif(btrim(u), '') where id = private.my_team();
end $$;
revoke all on function public.set_notion_url(text) from public, anon;
grant execute on function public.set_notion_url(text) to authenticated;
create or replace function private.notion_call() returns bigint language sql security definer set search_path = '' as $$
  select net.http_post(
    url := 'https://juhcaodotxspzzzfzrnt.supabase.co/functions/v1/notion-training',
    body := '{}'::jsonb,
    headers := jsonb_build_object('Content-Type', 'application/json',
      'x-cron', (select decrypted_secret from vault.decrypted_secrets where name = 'push_cron')),
    timeout_milliseconds := 60000)
$$;
select cron.schedule('notion-sync-5m', '*/5 * * * *', 'select private.notion_call() where exists (select 1 from public.teams where notion_url is not null)');
update public.teams set notion_url = 'https://app.notion.com/p/2027-42869527e1a280fea1faec3a360882a5' where id in ('men', 'women'); -- 2027 주장 노션(남녀부 같은 '일정' 표, 주체로 나눔)

-- ============ 2026-12-17 포지션 여러 개: players.pos_more(다른 포지션) · 부원이 설정에서 직접 고침 ============
alter table public.players add column if not exists pos_more text[] not null default '{}'
  check (pos_more <@ array['OH', 'MB', 'OP', 'S', 'Li']);
comment on column public.players.pos_more is '다른 포지션(여러 개, 대회 때 바꿔 뛰는 자리). pos = 주 포지션';

CREATE OR REPLACE FUNCTION public.submit_my_info(info jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  me        public.profiles%rowtype;
  pid       uuid;
  v_name    text := btrim(coalesce(info->>'name', ''));
  v_pos     text := info->>'pos';
  v_wexp    text := info->>'weight_exp';
  v_height  numeric := nullif(info->>'height', '')::numeric;
  v_weight  numeric := nullif(info->>'weight', '')::numeric;
  v_exp     numeric := nullif(info->>'exp', '')::numeric;
  v_number  int := nullif(info->>'number', '')::int;
  v_ny      smallint := nullif(info->>'club_year', '')::smallint;
  a_l int := coalesce(nullif(info->>'ankle_l', '')::int, 0);
  a_r int := coalesce(nullif(info->>'ankle_r', '')::int, 0);
  v_inj jsonb := coalesce(info->'injuries', '[]'::jsonb);
  v_pain jsonb := '{}'::jsonb;
  mx jsonb := '{}'::jsonb;
  a text; v jsonb; d int; m int; r boolean; any_flag boolean := false;
  v_adjust jsonb;
  v_more    text[] := array(select distinct x from jsonb_array_elements_text(case when jsonb_typeof(info->'pos_more') = 'array' then info->'pos_more' else '[]'::jsonb end) x);
begin
  select * into me from public.profiles where id = auth.uid();
  if not found then raise exception '로그인이 필요해요' using errcode = '42501'; end if;
  if not (me.role = 'pending' or me.player_id is null) then
    raise exception '승인된 계정의 정보는 관리자가 수정해요' using errcode = '42501';
  end if;
  if coalesce((info->>'consent')::boolean, false) is not true then raise exception '정보 사용 동의가 필요해요' using errcode = '23514'; end if;
  if v_name = '' or length(v_name) > 20 then raise exception '이름을 1–20자로 입력해 주세요' using errcode = '23514'; end if;
  if v_pos is null or v_pos not in ('OH','MB','OP','S','Li') then raise exception '포지션을 골라 주세요' using errcode = '23514'; end if;
  if not (v_more <@ array['OH','MB','OP','S','Li']) then raise exception '포지션을 확인해 주세요' using errcode = '23514'; end if;
  v_more := array_remove(v_more, v_pos);
  if v_wexp is not null and v_wexp not in ('none','machine','free','oly') then raise exception '웨이트 경험을 골라 주세요' using errcode = '23514'; end if;
  if v_height is not null and (v_height < 140 or v_height > 220) then raise exception '키를 확인해 주세요' using errcode = '23514'; end if;
  if v_weight is not null and (v_weight < 40 or v_weight > 150) then raise exception '몸무게를 확인해 주세요' using errcode = '23514'; end if;
  if v_exp is not null and (v_exp < 0 or v_exp > 20) then raise exception '배구 경력을 확인해 주세요' using errcode = '23514'; end if;
  if v_ny is not null and (v_ny < 1 or v_ny > 10) then raise exception '년차는 1–10으로 입력해 주세요' using errcode = '23514'; end if;
  if v_number is not null and (v_number < 0 or v_number > 99) then raise exception '등번호는 0–99로 입력해 주세요' using errcode = '23514'; end if;
  if least(a_l, a_r) < 0 or greatest(a_l, a_r) > 30 then raise exception '발목 다친 횟수를 확인해 주세요' using errcode = '23514'; end if;
  if jsonb_typeof(v_inj) <> 'array' or jsonb_array_length(v_inj) > 20 or length(v_inj::text) > 6000 then
    raise exception '부상 이력을 확인해 주세요' using errcode = '23514';
  end if;

  foreach a in array array['knee','shoulder','ankle','back','wrist','finger'] loop
    v := info->'pain'->a;
    if v is null or jsonb_typeof(v) = 'null' then d := 0; m := 0; r := false;
    elsif jsonb_typeof(v) = 'object' then
      d := coalesce(nullif(v->>'d', '')::int, 0); m := coalesce(nullif(v->>'m', '')::int, 0); r := coalesce((v->>'r')::boolean, false);
    else d := coalesce(nullif(v#>>'{}', '')::int, 0); m := 0; r := false;
    end if;
    if least(d, m) < 0 or greatest(d, m) > 10 then raise exception '통증은 0–10으로 입력해 주세요' using errcode = '23514'; end if;
    v_pain := v_pain || jsonb_build_object(a, jsonb_build_object('d', d, 'm', m, 'r', r));
    mx := mx || jsonb_build_object(a, case when r then 10 else greatest(d, m) end);
    if r or greatest(d, m) >= 3 then any_flag := true; end if;
  end loop;

  v_adjust := jsonb_strip_nulls(jsonb_build_object(
    'plyo',     case when (mx->>'ankle')::int >= 3 then 'hold' when (mx->>'knee')::int >= 3 then 'iso' end,
    'overhead', case when (mx->>'shoulder')::int >= 3 then true end,
    'back',     case when (mx->>'back')::int >= 3 then true end,
    'ankleBal', case when a_l + a_r > 0 or exists (select 1 from jsonb_array_elements(v_inj) e where e->>'part' = 'ankle') then true end,
    'refer',    case when any_flag then true end
  ));

  if me.player_id is null then
    insert into public.players (name, pos, pos_more, club_year, height, weight, exp, weight_exp, adjust, number, sort)
    values (v_name, v_pos, v_more, v_ny, v_height, v_weight, v_exp, v_wexp, v_adjust, v_number,
            (select coalesce(max(sort), 0) + 1 from public.players))
    returning id into pid;
    update public.profiles set player_id = pid where id = me.id;
  else
    pid := me.player_id;
    update public.players
       set name = v_name, pos = v_pos, pos_more = v_more, club_year = v_ny,
           height = v_height, weight = v_weight, exp = v_exp, weight_exp = v_wexp, adjust = v_adjust, number = v_number
     where id = pid;
  end if;

  insert into public.health (player_id, ankle_l, ankle_r, ankle_last, knee_injury, pain, injuries, note, consent, updated_at)
  values (pid, a_l, a_r, nullif(btrim(coalesce(info->>'ankle_last', '')), ''),
          exists (select 1 from jsonb_array_elements(v_inj) e where e->>'part' = 'knee'),
          v_pain, v_inj, nullif(btrim(coalesce(info->>'note', '')), ''), true, now())
  on conflict (player_id) do update
    set ankle_l = excluded.ankle_l, ankle_r = excluded.ankle_r, ankle_last = excluded.ankle_last,
        knee_injury = excluded.knee_injury, pain = excluded.pain, injuries = excluded.injuries, note = excluded.note,
        consent = true, updated_at = now();
  return pid;
end;
$function$;

CREATE OR REPLACE FUNCTION public.update_my_profile(info jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  pid uuid := private.my_player_id();
  v_height numeric := nullif(info->>'height', '')::numeric;
  v_weight numeric := nullif(info->>'weight', '')::numeric;
  v_exp numeric := nullif(info->>'exp', '')::numeric;
  v_wexp text := nullif(info->>'weight_exp', '');
  v_ny smallint := nullif(info->>'club_year', '')::smallint;
  v_pos text := nullif(info->>'pos', '');
  v_more text[] := array(select distinct x from jsonb_array_elements_text(case when jsonb_typeof(info->'pos_more') = 'array' then info->'pos_more' else '[]'::jsonb end) x);
begin
  if pid is null or private.my_role() not in ('player', 'coach') then raise exception '권한이 없어요' using errcode = '42501'; end if;
  if v_height is not null and (v_height < 140 or v_height > 220) then raise exception '키를 확인해 주세요' using errcode = '23514'; end if;
  if v_weight is not null and (v_weight < 40 or v_weight > 150) then raise exception '몸무게를 확인해 주세요' using errcode = '23514'; end if;
  if v_exp is not null and (v_exp < 0 or v_exp > 20) then raise exception '배구 경력을 확인해 주세요' using errcode = '23514'; end if;
  if v_wexp is not null and v_wexp not in ('none', 'machine', 'free', 'oly') then raise exception '웨이트 경험을 골라 주세요' using errcode = '23514'; end if;
  if v_ny is not null and (v_ny < 1 or v_ny > 10) then raise exception '년차는 1–10으로 입력해 주세요' using errcode = '23514'; end if;
  if v_pos is not null and v_pos not in ('OH', 'MB', 'OP', 'S', 'Li') then raise exception '포지션을 골라 주세요' using errcode = '23514'; end if;
  if not (v_more <@ array['OH', 'MB', 'OP', 'S', 'Li']) then raise exception '포지션을 확인해 주세요' using errcode = '23514'; end if;
  update public.players set club_year = v_ny, exp = v_exp, weight_exp = coalesce(v_wexp, weight_exp), height = null, weight = null where id = pid;
  -- 포지션은 보냈을 때만 (주 포지션 + 다른 포지션 여러 개)
  if v_pos is not null then
    update public.players set pos = v_pos, pos_more = array_remove(v_more, v_pos) where id = pid;
  end if;
  insert into public.player_private (player_id, height, weight, updated_at) values (pid, v_height, v_weight, now())
    on conflict (player_id) do update set height = excluded.height, weight = excluded.weight, updated_at = now();
end $function$;

-- 2026-12-17 교류전 · 대회 · 팀 행사 투표 마감: 만든 사람이 정함(없으면 마감 없음). 마감 뒤 변경은 사유(vote_late) 필수
alter table public.friendlies add column if not exists vote_due timestamptz;
alter table public.events add column if not exists vote_due timestamptz;
alter table public.vote_late drop constraint if exists vote_late_kind_check;
alter table public.vote_late add constraint vote_late_kind_check check (kind in ('abs', 'open', 'friendly', 'event'));

create or replace function private.ev_vote_late_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record; due timestamptz; d date;
begin
  if tg_op = 'DELETE' then r := old; else r := new; end if;
  if r.player_id is distinct from private.my_player_id() then return r; end if;
  if r.kind = 'friendly' then select f.vote_due, f.date into due, d from public.friendlies f where f.id = r.ref_id;
  elsif r.kind = 'event' then select e.vote_due, coalesce(e.end_date, e.start_date) into due, d from public.events e where e.id = r.ref_id;
  else return r; end if;
  if due is null or now() < due or d is null or d < (now() at time zone 'Asia/Seoul')::date then return r; end if;
  if tg_op = 'UPDATE' and new.going is not distinct from old.going and new.mode is not distinct from old.mode
    and new.at_time is not distinct from old.at_time and new.days is not distinct from old.days then return r; end if;
  if not exists (select 1 from public.vote_late l where l.player_id = r.player_id and l.kind = r.kind and l.ref_id = r.ref_id
    and l.created_at > now() - interval '10 minutes') then
    raise exception 'vote_late' using errcode = 'P0001';
  end if;
  return r;
end $$;
create trigger vote_late_guard before insert or update or delete on public.event_votes for each row execute function private.ev_vote_late_guard();

create or replace function private.vote_late_push() returns trigger
language plpgsql security definer set search_path = '' as $$
declare nm text; what text;
begin
  select name into nm from public.players where id = new.player_id;
  what := case new.kind when 'abs' then '정규 훈련' when 'open' then '자율 훈련'
    when 'friendly' then coalesce((select f.opponent from public.friendlies f where f.id = new.ref_id), '') || ' 교류전'
    else coalesce((select e.name from public.events e where e.id = new.ref_id), '일정') end;
  perform private.push_call('late', jsonb_build_object('team', new.team_id, 'title',
    coalesce(nm, '') || ' · ' || to_char(new.date, 'FMMM/FMDD') || ' ' || what
    || ' ' || case when new.mode = 'late' then '늦참' when new.mode = 'early' then '조퇴' when new.what = 'out' then '불참' when new.what = 'in' then '참석' else '수정' end || ' · ' || new.reason));
  return new;
end $$;

-- 앱은 health 의 부상 · 통증 칸, logs, pain_checks 를 더 읽지도 쓰지도 않음(예전 데이터는 그대로 둠).
-- 저녁 운동 기록(RPE · 통증) 알림 예약 해제
select cron.unschedule('push-hourly');
-- 2026-12-17 투표 마감 하루 전 재촉: 교류전 · 대회 · 팀 행사 마감 24시간 전에 미응답자에게 휴대폰 알림 한 번(공지 알림 켠 기기)
alter table public.friendlies add column if not exists vote_reminded timestamptz;
alter table public.events add column if not exists vote_reminded timestamptz;

create or replace function public.push_targets_players(pids uuid[]) returns table (endpoint text, p256dh text, auth text)
language sql stable security definer set search_path = '' as $$
  select s.endpoint, s.p256dh, s.auth from public.push_subs s where s.player_id = any(pids) and s.notice
$$;
revoke all on function public.push_targets_players(uuid[]) from public, anon, authenticated;
grant execute on function public.push_targets_players(uuid[]) to service_role;

create or replace function private.vote_remind() returns integer
language plpgsql security definer set search_path = '' as $$
declare x record; pids uuid[]; n int := 0;
begin
  for x in
    select 'friendly'::text as k, f.id, f.team_id, f.vote_due as due, f.vote_to, '교류전 · ' || f.opponent as nm from public.friendlies f
      where f.vote_due is not null and f.vote_reminded is null and f.vote_due > now() and f.vote_due <= now() + interval '24 hours'
        and f.vote_due - f.created_at > interval '30 hours'
    union all
    select 'event', e.id, e.team_id, e.vote_due, e.vote_to, e.name from public.events e
      where e.kind in ('major', 'minor', 'party') and e.vote_due is not null and e.vote_reminded is null and e.vote_due > now() and e.vote_due <= now() + interval '24 hours'
        and e.vote_due - e.created_at > interval '30 hours'
  loop
    if x.k = 'friendly' then update public.friendlies set vote_reminded = now() where id = x.id;
    else update public.events set vote_reminded = now() where id = x.id; end if;
    select array_agg(p.id) into pids from public.players p
      where p.team_id = x.team_id and not coalesce(p.military, false) and not coalesce(p.alumni, false)
        and (x.vote_to is null or cardinality(x.vote_to) = 0 or p.id = any(x.vote_to))
        and not exists (select 1 from public.event_votes v where v.kind = x.k and v.ref_id = x.id and v.player_id = p.id);
    if pids is not null then
      perform private.push_call('remind', jsonb_build_object('team', x.team_id, 'players', to_jsonb(pids),
        'title', x.nm || ' · ' || to_char(x.due at time zone 'Asia/Seoul', 'FMMM/FMDD HH24:MI') || ' 마감'));
      n := n + 1;
    end if;
  end loop;
  return n;
end $$;
revoke all on function private.vote_remind() from public, anon, authenticated;
-- push 함수 v7(kind remind) 배포 뒤 켬(2026-12-17, 사용자 승인):
select cron.schedule('vote-remind-10m', '*/10 * * * *', $$select private.vote_remind();$$);

-- 2026-12-17 알림 종류: 공지(notice) · 훈련 · 투표(vote = 투표 마감 임박). 처음엔 다 켬, 설정에서 끌 수 있음
alter table public.push_subs add column if not exists vote boolean not null default true;
create or replace function public.push_targets_players(pids uuid[]) returns table (endpoint text, p256dh text, auth text)
language sql stable security definer set search_path = '' as $$
  select s.endpoint, s.p256dh, s.auth from public.push_subs s where s.player_id = any(pids) and s.vote
$$;

-- ============ 2026-12-17 부상 · 통증 · 운동 강도(RPE) 기능 없앰 =====

-- 2026-12-17 학번 (player_sids): 본인 · 관리자(주장) · 부주장만 봄 [private.can('sid')], 쓰기 = 본인 · 관리자. 스냅샷 · 졸업 지우기 목록에도 넣음
-- 2026-12-17 학번: 본인 · 관리자(주장) · 부주장만 봄 [private.can('sid')]. 쓰기 = 본인 · 관리자
create table if not exists public.player_sids (
  player_id uuid primary key references public.players(id) on delete cascade,
  sid text check (sid is null or sid ~ '^[0-9]{4}-[0-9]{5}$'),
  updated_at timestamptz not null default now()
);
alter table public.player_sids enable row level security;
create policy "team scope" on public.player_sids as restrictive
  using ((private.player_team(player_id) = (select private.my_team())))
  with check ((private.player_team(player_id) = (select private.my_team())));
create policy "sid read" on public.player_sids for select to authenticated
  using ((player_id = (select private.my_player_id())) or private.can('sid'));
create policy "sid insert" on public.player_sids for insert to authenticated
  with check ((player_id = (select private.my_player_id())) or private.is_coach());
create policy "sid update" on public.player_sids for update to authenticated
  using ((player_id = (select private.my_player_id())) or private.is_coach())
  with check ((player_id = (select private.my_player_id())) or private.is_coach());
grant select, insert, update on public.player_sids to authenticated;
create trigger keep_deleted before delete on public.player_sids for each row execute function private.keep_deleted();

-- 2026-12-17 1년차(club_year = 1)는 전력분석 권한 기본. 직책(titles)에 저장하지 않고 년차에서 바로 셈 → 2년차가 되면 저절로 빠짐(직접 맡긴 직책은 그대로)
CREATE OR REPLACE FUNCTION private.can(perm text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce((
    select case
      when p.role = 'coach' then true
      when p.role <> 'player' then false
      when perm = 'schedule' then pl.titles && array['vice']
      when perm = 'notice' then pl.titles && array['vice', 'treasurer']
      when perm = 'roster' then pl.titles && array['vice', 'treasurer']
      when perm = 'sid' then pl.titles && array['vice']
      when perm = 'training' then pl.titles && array['trainer']
      when perm = 'practice' then pl.titles && array['ops']
      when perm = 'attend' then pl.titles && array['ops', 'vice']
      when perm = 'analysis' then pl.titles && array['analyst'] or (pl.club_year = 1 and not coalesce(pl.alumni, false))
      when perm = 'video' then pl.titles && array['vice', 'media']
      when perm = 'money' then pl.titles && array['vice', 'treasurer']
      else false end
    from public.profiles p left join public.players pl on pl.id = p.player_id
    where p.id = auth.uid()), false)
$function$;

CREATE OR REPLACE FUNCTION private.take_snapshot()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare t text; k integer := 0;
begin
  foreach t in array array['teams','profiles','players','player_private','player_contacts','player_sids','health','tests','pain_checks','lift_sets','logs','day_picks','program_edits',
    'events','terms','team_off','practice_times','practice_plans','friendlies','event_votes','entries','lineups','absences','open_sessions','open_votes','guest_votes',
    'notices','videos','training_notes','cups','cup_teams','cup_matches','cup_avail','cup_photos','scout_matches','scout_events','scout_points','live_games','live_rallies','scout_reports',
    'settle_trips','settle_items','vote_late','vote_comments'] loop
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('insert into private.snapshots (tbl, n, data) select %L, count(*), coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x', t, t);
    k := k + 1;
  end loop;
  delete from private.snapshots where taken_at < now() - interval '15 days';
  delete from private.trash where deleted_at < now() - interval '60 days';
  delete from public.client_errors where at < now() - interval '60 days';
  return k;
end $function$;

-- 졸업 · 탈퇴 때 학번도 지움
CREATE OR REPLACE FUNCTION private.wipe_personal(pid uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  delete from public.player_contacts where player_id = pid;
  delete from public.player_sids where player_id = pid;
  delete from public.player_private where player_id = pid;
  delete from public.health where player_id = pid;
  delete from public.training_notes where player_id = pid;
  delete from public.pain_checks where player_id = pid;
  delete from public.absences where player_id = pid;
  delete from public.program_edits where player_id = pid;
  delete from public.day_picks where player_id = pid;
  delete from public.open_votes where player_id = pid;
  delete from public.event_votes where player_id = pid;
  delete from public.vote_late where player_id = pid;
  delete from public.push_subs where player_id = pid or user_id in (select id from public.profiles where player_id = pid);
  update public.players set height = null, weight = null, adjust = '{}'::jsonb where id = pid;
end $function$;
-- 2026-12-17 정규 · 자율 훈련 댓글: vote_comments kind open(자율 훈련 세션 id) · train(정규 훈련 날짜) → ref_id text
alter table public.vote_comments alter column ref_id type text using ref_id::text;
alter table public.vote_comments drop constraint vote_comments_kind_check;
alter table public.vote_comments add constraint vote_comments_kind_check check (kind in ('event', 'friendly', 'open', 'train'));

-- 2026-12-18 정규 훈련 직접 투표: 2026-12-21 주부터 기본 참 없음 → 참도 absences 한 줄(mode 'in', reason 'etc').
-- team_absent 는 mode 'out' 만이라 그대로, team_part(mode <> 'out')는 'in' 줄도 돌려줌 → 앱이 참 명단으로 씀.
alter table public.absences drop constraint absences_mode_check;
alter table public.absences add constraint absences_mode_check check (mode in ('in', 'out', 'late', 'early') and (mode in ('in', 'out') or at_time is not null));
-- 2026-12-17 1년차 전력분석 기본을 관리자 · 주장이 뺄 수 있게: players.analyst_off = true 면 1년차라도 기본 전력분석 없음
alter table public.players add column if not exists analyst_off boolean not null default false;
comment on column public.players.analyst_off is '1년차 기본 전력분석 끔(관리자 · 주장이 부원 고치기에서 뺌)';
CREATE OR REPLACE FUNCTION private.can(perm text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce((
    select case
      when p.role = 'coach' then true
      when p.role <> 'player' then false
      when perm = 'schedule' then pl.titles && array['vice']
      when perm = 'notice' then pl.titles && array['vice', 'treasurer']
      when perm = 'roster' then pl.titles && array['vice', 'treasurer']
      when perm = 'sid' then pl.titles && array['vice']
      when perm = 'training' then pl.titles && array['trainer']
      when perm = 'practice' then pl.titles && array['ops']
      when perm = 'attend' then pl.titles && array['ops', 'vice']
      when perm = 'analysis' then pl.titles && array['analyst'] or (pl.club_year = 1 and not pl.analyst_off and not coalesce(pl.alumni, false))
      when perm = 'video' then pl.titles && array['vice', 'media']
      when perm = 'money' then pl.titles && array['vice', 'treasurer']
      else false end
    from public.profiles p left join public.players pl on pl.id = p.player_id
    where p.id = auth.uid()), false)
$function$;
-- 지금 1년차가 직접 맡은 전력분석은 기본 규칙으로 돌림
update public.players set titles = array_remove(titles, 'analyst') where club_year = 1 and 'analyst' = any(titles) and not coalesce(alumni, false);

-- 2026-12-18 정규 훈련 투표 알림: 훈련 날은 앱(infoOn)이 계산 → 앱이 다가오는 주마다 훈련 날 · 열림 시각을 적어 둠(tv_weeks_sync).
-- 예약 작업 tv-push-10m: 열리면 그 주 투표 안 끝낸 부원에게 한 번, 마감(전주 일요일 23:59) 24시간 전에 미응답자에게 한 번.
-- 앱 계산을 옮겨 적은 표라 저장본(take_snapshot) · 휴지통 대상 아님.
create table if not exists public.team_vote_weeks (
  team_id text not null default private.my_team(),
  wk date not null,
  dates date[] not null default '{}',
  open_at timestamptz not null,
  due_at timestamptz not null,
  opened_at timestamptz,
  reminded_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (team_id, wk)
);
alter table public.team_vote_weeks enable row level security;
create policy "team scope" on public.team_vote_weeks as restrictive for all to authenticated using (team_id = (select private.my_team())) with check (team_id = (select private.my_team()));
create policy "members read" on public.team_vote_weeks for select to authenticated using (private.is_member());

create or replace function public.tv_weeks_sync(rows jsonb) returns integer
language plpgsql security definer set search_path = '' as $$
declare r jsonb; w date; ds date[]; op timestamptz; mon date; n int := 0; t text := private.my_team();
begin
  if not private.is_member() or t is null then return 0; end if;
  mon := (now() at time zone 'Asia/Seoul')::date; mon := mon - ((extract(isodow from mon)::int) - 1);
  for r in select * from jsonb_array_elements(coalesce(rows, '[]'::jsonb)) loop
    w := (r->>'wk')::date;
    if w is null or extract(isodow from w) <> 1 or w <= mon or w > mon + 21 then continue; end if;
    select coalesce(array_agg(d order by d), '{}') into ds from (select distinct (x)::date d from jsonb_array_elements_text(coalesce(r->'dates', '[]'::jsonb)) x) q where d >= w and d < w + 7;
    op := greatest(least((r->>'open')::timestamptz, (w::timestamp at time zone 'Asia/Seoul')), ((w - 7)::timestamp at time zone 'Asia/Seoul'));
    insert into public.team_vote_weeks as v (team_id, wk, dates, open_at, due_at) values (t, w, ds, op, w::timestamp at time zone 'Asia/Seoul')
      on conflict (team_id, wk) do update set dates = excluded.dates, open_at = excluded.open_at, updated_at = now()
      where v.dates is distinct from excluded.dates or v.open_at is distinct from excluded.open_at;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.tv_weeks_sync(jsonb) from public, anon;
grant execute on function public.tv_weeks_sync(jsonb) to authenticated;

create or replace function private.tv_push() returns integer
language plpgsql security definer set search_path = '' as $$
declare x record; pids uuid[]; n int := 0; dl text;
begin
  for x in select * from public.team_vote_weeks v where cardinality(v.dates) > 0 and v.due_at > now()
    and ((v.opened_at is null and v.open_at <= now()) or (v.reminded_at is null and v.opened_at < now() - interval '6 hours' and v.due_at <= now() + interval '24 hours' and v.due_at - v.open_at > interval '30 hours'))
  loop
    select string_agg(to_char(d, 'FMMM/FMDD') || ' (' || (array['월','화','수','목','금','토','일'])[extract(isodow from d)::int] || ')', ' · ' order by d) into dl from unnest(x.dates) d;
    select array_agg(p.id) into pids from public.players p
      where p.team_id = x.team_id and not coalesce(p.military, false) and not coalesce(p.alumni, false)
        and exists (select 1 from unnest(x.dates) d where not exists (select 1 from public.absences a where a.player_id = p.id and a.date = d));
    if x.opened_at is null and x.open_at <= now() then
      update public.team_vote_weeks set opened_at = now() where team_id = x.team_id and wk = x.wk;
      if pids is not null then perform private.push_call('remind', jsonb_build_object('players', to_jsonb(pids), 'head', '정규 훈련 투표', 'tag', 'tvote',
        'title', dl || ' · ' || to_char((x.due_at - interval '1 minute') at time zone 'Asia/Seoul', 'FMMM/FMDD HH24:MI') || ' 마감')); n := n + 1; end if;
    elsif x.reminded_at is null and x.opened_at < now() - interval '6 hours' then
      update public.team_vote_weeks set reminded_at = now() where team_id = x.team_id and wk = x.wk;
      if pids is not null then perform private.push_call('remind', jsonb_build_object('players', to_jsonb(pids),
        'title', '정규 훈련 ' || dl || ' · ' || to_char((x.due_at - interval '1 minute') at time zone 'Asia/Seoul', 'FMMM/FMDD HH24:MI') || ' 마감')); n := n + 1; end if;
    end if;
  end loop;
  return n;
end $$;
revoke all on function private.tv_push() from public, anon, authenticated;
-- push 함수 배포 전이라 열림 알림은 잠시 끔(제목이 '투표 마감 임박'으로 고정돼 있음) — 마감 전 알림만:
create or replace function private.tv_push() returns integer
language plpgsql security definer set search_path = '' as $$
declare x record; pids uuid[]; n int := 0; dl text;
begin
  for x in select * from public.team_vote_weeks v where cardinality(v.dates) > 0 and v.due_at > now()
    and ((v.opened_at is null and v.open_at <= now()) or (v.reminded_at is null and v.opened_at < now() - interval '6 hours' and v.due_at <= now() + interval '24 hours' and v.due_at - v.open_at > interval '30 hours'))
  loop
    select string_agg(to_char(d, 'FMMM/FMDD') || ' (' || (array['월','화','수','목','금','토','일'])[extract(isodow from d)::int] || ')', ' · ' order by d) into dl from unnest(x.dates) d;
    select array_agg(p.id) into pids from public.players p
      where p.team_id = x.team_id and not coalesce(p.military, false) and not coalesce(p.alumni, false)
        and exists (select 1 from unnest(x.dates) d where not exists (select 1 from public.absences a where a.player_id = p.id and a.date = d));
    if x.opened_at is null and x.open_at <= now() then
      update public.team_vote_weeks set opened_at = now() where team_id = x.team_id and wk = x.wk;
      -- 열림 알림은 push 함수가 제목(head)을 받게 바뀐 뒤 켬
    elsif x.reminded_at is null and x.opened_at < now() - interval '6 hours' then
      update public.team_vote_weeks set reminded_at = now() where team_id = x.team_id and wk = x.wk;
      if pids is not null then perform private.push_call('remind', jsonb_build_object('players', to_jsonb(pids),
        'title', '정규 훈련 ' || dl || ' · ' || to_char((x.due_at - interval '1 minute') at time zone 'Asia/Seoul', 'FMMM/FMDD HH24:MI') || ' 마감')); n := n + 1; end if;
    end if;
  end loop;
  return n;
end $$;
revoke all on function private.tv_push() from public, anon, authenticated;
select cron.schedule('tv-push-10m', '*/10 * * * *', $c$select private.tv_push();$c$);

-- 2026-12-18 push 함수 v10 배포(사용자 승인, remind 에 head · tag) → tv_push 열림 알림 켬('정규 훈련 투표 · 12/23 (수) · 12/20 23:59 마감', 그 주 투표 다 안 한 부원)
-- (함수 본문 = 위 첫 tv_push 와 같음) 그리고: update public.team_vote_weeks set opened_at = null where opened_at is not null and due_at > now();

-- 2026-12-17 불참 사유 수업 · 시험 · 부상 · 기타(개인 사정 → 기타, 예전 personal 값은 남김)
alter table public.absences drop constraint absences_reason_check;
alter table public.absences add constraint absences_reason_check check (reason = any (array['class','exam','sick','personal','etc']));
alter table public.event_votes drop constraint event_votes_reason_check;
alter table public.event_votes add constraint event_votes_reason_check check (reason is null or reason = any (array['class','exam','sick','personal','etc']));
alter table public.cup_avail drop constraint cup_avail_reason_check;
alter table public.cup_avail add constraint cup_avail_reason_check check (reason is null or reason = any (array['class','exam','sick','personal','etc']));

-- 2026-12-18 일본 고교 영상: 비공개 영상 빼기 · 경기 영상 0개 채널 끄기
-- oEmbed 403 = 비공개(섬네일도 없음) → 지워진 것과 같이 gone_at. 401 = 다른 사이트 재생만 막음(noembed, 그대로 보임)
-- off_at = 꺼진 채널(살아 있는 영상 0개 · 없어진 채널): jp-sync 가 안 읽고, 앱 '모으는 채널'에서 빠짐. 영상이 다시 살아나면 자동으로 켜짐
alter table public.jp_sources add column if not exists off_at timestamptz;
create or replace function private.jp_alive_collect() returns int language plpgsql security definer set search_path = '' as $$
declare k int := 0;
begin
  with res as (
    select q.req, q.vid, s.status_code c from private.jp_alive_req q join net._http_response s on s.id = q.req
  ), upd as (
    update public.jp_videos v set alive_at = now(),
      noembed = case when res.c = 200 then false when res.c = 401 then true else v.noembed end,
      gone_at = case when res.c in (400, 403, 404) then coalesce(v.gone_at, now()) else null end
    from res where v.id = res.vid and res.c in (200, 400, 401, 403, 404)
    returning v.id
  ), del as (
    delete from private.jp_alive_req q using res where q.req = res.req returning q.req
  ) select count(*) into k from upd;
  delete from private.jp_alive_req where at < now() - interval '1 hour';
  return k;
end $$;
-- 다 읽은 채널(full_done) 중 살아 있는 영상이 0개면 끄고, 꺼진 채널에 살아난 영상이 있으면 다시 켬
create or replace function private.jp_sources_prune() returns int language plpgsql security definer set search_path = '' as $$
declare k int := 0;
begin
  update public.jp_sources s set off_at = now()
  where s.off_at is null and s.kind <> 'search' and s.full_done
    and not exists (select 1 from public.jp_videos v where v.source = s.id and v.gone_at is null);
  get diagnostics k = row_count;
  update public.jp_sources s set off_at = null
  where s.off_at is not null and exists (select 1 from public.jp_videos v where v.source = s.id and v.gone_at is null);
  return k;
end $$;
revoke all on function private.jp_sources_prune() from public, anon, authenticated;
select cron.schedule('jp-alive-10m', '*/10 * * * *', 'select private.jp_alive_collect(); select private.jp_sources_prune(); select private.jp_alive_send(80);');
-- 지금 noembed 인 영상은 비공개(403)일 수 있어 바로 다시 확인 (80개씩 10분마다)
update public.jp_videos set alive_at = null where noembed and gone_at is null;
-- 핸들이 바뀐 채널 주소 고침(@kudeosab → @kudeoGames)
update public.jp_sources set ref = '@kudeoGames' where id = 'a-kudeosab' and ref = '@kudeosab';
select private.jp_sources_prune();

-- 2026-12-18 현 예선 우승 학교 빠진 곳: (1) jp-pref 주간 작업을 12개 현씩 4번 나눠 부름(한 번에 47개면 시간 한도로 긴키 6개 현이 빠짐)
select cron.alter_job((select jobid from cron.job where jobname = 'jp-pref-weekly'),
  command := $$select private.jp_pref_call('[0,1,2,3,4,5,6,7,8,9,10,11]'::jsonb); select private.jp_pref_call('[12,13,14,15,16,17,18,19,20,21,22,23]'::jsonb); select private.jp_pref_call('[24,25,26,27,28,29,30,31,32,33,34,35]'::jsonb); select private.jp_pref_call('[36,37,38,39,40,41,42,43,44,45,46]'::jsonb)$$);
-- (2) jp_pref_top: 결승 없이 대표 결정전만 있는 현(대표 2팀)은 이긴 팀 = 1 · 진 팀 = 3, 두 글자 이름(日高)은 끝 「高」를 안 뗌
create or replace view public.jp_pref_top with (security_invoker = on) as
 WITH m AS (
         SELECT pref, gender, tourn, year, src, rnd,
                CASE WHEN a_sets > b_sets THEN a_name ELSE b_name END AS w,
                CASE WHEN a_sets > b_sets THEN b_name ELSE a_name END AS l
           FROM jp_pref_matches
          WHERE a_sets IS DISTINCT FROM b_sets
        ), fl AS (
         SELECT x.pref, x.gender, x.tourn, x.year, x.src, x.name, sum(x.win) AS wins
           FROM ( SELECT pref, gender, tourn, year, src, w AS name, 1 AS win FROM m WHERE rnd = 'FL'
                UNION ALL
                 SELECT pref, gender, tourn, year, src, l, 0 FROM m WHERE rnd = 'FL') x
          GROUP BY x.pref, x.gender, x.tourn, x.year, x.src, x.name
        ), flr AS (
         SELECT fl.*, rank() OVER (PARTITION BY fl.src, fl.gender ORDER BY fl.wins DESC) AS rk FROM fl
        ), nof AS (
         SELECT DISTINCT src, gender FROM m WHERE rnd = 'REP'
         EXCEPT SELECT DISTINCT src, gender FROM m WHERE rnd IN ('F', 'FL')
        ), t AS (
         SELECT pref, gender, tourn, year, src, w AS name, 1 AS place FROM m WHERE rnd = 'F'
        UNION ALL
         SELECT pref, gender, tourn, year, src, l, 2 FROM m WHERE rnd = 'F'
        UNION ALL
         SELECT pref, gender, tourn, year, src, l, 3 FROM m WHERE rnd = 'SF'
        UNION ALL
         SELECT pref, gender, tourn, year, src, w, 3 FROM m WHERE rnd = 'SF'
        UNION ALL
         SELECT m.pref, m.gender, m.tourn, m.year, m.src, m.w, CASE WHEN EXISTS (SELECT 1 FROM nof WHERE nof.src = m.src AND nof.gender = m.gender) THEN 1 ELSE 3 END FROM m WHERE rnd = 'REP'
        UNION ALL
         SELECT m.pref, m.gender, m.tourn, m.year, m.src, m.l, 3 FROM m JOIN nof ON nof.src = m.src AND nof.gender = m.gender WHERE rnd = 'REP'
        UNION ALL
         SELECT pref, gender, tourn, year, src, name,
                CASE WHEN rk = 1 AND NOT EXISTS (SELECT 1 FROM m WHERE m.src = flr.src AND m.gender = flr.gender AND m.rnd = 'F') THEN 1 ELSE 3 END
           FROM flr WHERE rk <= 4
        )
 SELECT pref, gender, tourn, year, src,
    btrim(regexp_replace(regexp_replace(name, '(高等学校|高校)$', ''), '(?<=..)高$', '')) AS name,
    min(place) AS place
   FROM t
  GROUP BY pref, gender, tourn, year, src, (btrim(regexp_replace(regexp_replace(name, '(高等学校|高校)$', ''), '(?<=..)高$', '')));
-- (3) 현 대회 4강 이상인데 학교 사전에 없던 학교 · 별칭 (짧은 이름은 「○○高校」 + re:^…$ 별칭이라 영상 제목 태그엔 안 걸림)
insert into jp_schools (id, name_ja, name_ko, kana, pref, gender, aliases, note) values
 ('yashiro', '社高校', '야시로', 'やしろ', '兵庫', 'mw', array['re:^社$'], 'manual'),
 ('karatsu-shogyo', '唐津商業', '카라츠쇼교', 'からつしょうぎょう', '佐賀', 'mw', array['唐津商'], 'manual'),
 ('honjo-daiichi', '本庄第一', '혼조다이이치', 'ほんじょうだいいち', '埼玉', 'mw', array[]::text[], 'manual'),
 ('daisandai-fuzoku', '大阪産業大学附属', '다이산다이후조쿠', 'だいさんだいふぞく', '大阪', 'm', array['大産大附属', '大産大附'], 'manual'),
 ('nara-hs', '奈良高校', '나라', 'なら', '奈良', 'mw', array['re:^奈良$'], 'manual'),
 ('koriyama-nara', '郡山高校', '코리야마', 'こおりやま', '奈良', 'mw', array['re:^郡山$'], 'manual'),
 ('tokushima-shogyo', '徳島商業', '토쿠시마쇼교', 'とくしましょうぎょう', '徳島', 'mw', array['徳島商'], 'manual'),
 ('iyo', '伊予高校', '이요', 'いよ', '愛媛', 'mw', array['re:^伊予$'], 'manual'),
 ('maki', '巻高校', '마키', 'まき', '新潟', 'mw', array['re:^巻$'], 'manual'),
 ('seta-kogyo', '瀬田工業', '세타코교', 'せたこうぎょう', '滋賀', 'm', array['瀬田工'], 'manual'),
 ('shoshi', '尚志高校', '쇼시', 'しょうし', '福島', 'mw', array['re:^尚志$'], 'manual'),
 ('taira-kogyo', '平工業', '타이라코교', 'たいらこうぎょう', '福島', 'm', array['re:^平工$'], 'manual'),
 ('hamamatsu-ichiritsu', '浜松市立', '하마마츠이치리츠', 'はままついちりつ', '静岡', 'mw', array[]::text[], 'manual'),
 ('fujieda-junshin', '藤枝順心', '후지에다준신', 'ふじえだじゅんしん', '静岡', 'w', array[]::text[], 'manual'),
 ('sakaide', '坂出高校', '사카이데', 'さかいで', '香川', 'mw', array['re:^坂出$'], 'manual'),
 ('oko', '岡豊高校', '오코', 'おこう', '高知', 'mw', array['re:^岡豊$'], 'manual'),
 ('hayato-kogyo', '隼人工業', '하야토코교', 'はやとこうぎょう', '鹿児島', 'm', array['隼人工'], 'manual'),
 ('hidaka-wakayama', '日高高校', '히다카', 'ひだか', '和歌山', 'mw', array['re:^日高$'], 'manual')
on conflict (id) do nothing;
update jp_schools set aliases = aliases || array['京都先端附'] where id = 'kyoto-sentan' and not ('京都先端附' = any(aliases));
update jp_schools set aliases = aliases || array['純心女子'] where id = 'junshin' and not ('純心女子' = any(aliases));
update jp_schools set aliases = aliases || array['re:^信愛$'] where id = 'kumamoto-shinai' and not ('re:^信愛$' = any(aliases));
update jp_schools set aliases = aliases || array['re:^常盤女子$'] where id = 'tokiwa' and not ('re:^常盤女子$' = any(aliases));
update jp_schools set gender = 'mw' where id in ('mie', 'johoku') and gender <> 'mw';

-- 2026-12-18 일본 고교 전국 대진표(jp_draw) · 현 대표(jp_nat_reps) · 대회 전 일정 글 이름 앞 시각 떼기
create table if not exists public.jp_draw (
  tourn text not null check (tourn in ('haruko','ih')),
  gender text not null check (gender in ('m','w')),
  year smallint not null,
  slot smallint not null,          -- 2회전 자리 1~32 (왼쪽 위부터)
  seq smallint not null default 1, -- 같은 slot 두 학교 = 1회전
  name text not null,
  pref text not null,
  src text,
  primary key (tourn, gender, year, slot, seq)
);
alter table public.jp_draw enable row level security;
create policy "members read" on public.jp_draw for select to authenticated using (private.is_member());
grant select on public.jp_draw to authenticated;
create or replace view public.jp_nat_reps with (security_invoker = true) as
with s as (
  select tourn, year, gender, regexp_replace(a_name, '^\d{1,2}:\d{2}\s*', '') n, a_pref p from public.jp_matches where tourn in ('haruko','ih')
  union select tourn, year, gender, regexp_replace(b_name, '^\d{1,2}:\d{2}\s*', ''), b_pref from public.jp_matches where tourn in ('haruko','ih')
  union select tourn, year, gender, name, pref from public.jp_draw
), x as (select distinct tourn, year, gender, n, p, private.jp_sid(n, p, gender) sid from s where n !~ '/' and n <> '')
select x.tourn, x.year, x.gender, coalesce(x.p, sc.pref) pref, x.n name, x.sid school_id
from x left join public.jp_schools sc on sc.id = x.sid
where coalesce(x.p, sc.pref) is not null;
grant select on public.jp_nat_reps to authenticated;
update public.jp_matches set a_name = regexp_replace(a_name, '^\d{1,2}:\d{2}\s*', '') where a_name ~ '^\d{1,2}:\d{2}\s';
update public.jp_matches set b_name = regexp_replace(b_name, '^\d{1,2}:\d{2}\s*', '') where b_name ~ '^\d{1,2}:\d{2}\s';
-- 하루코 2027 남자 대진표(인스타 2022sundai_vb · koko-volley blog-entry-828 · JVA 조합표로 확인)
insert into public.jp_draw (tourn, gender, year, slot, seq, name, pref, src) select 'haruko', 'm', 2027, slot, seq, name, pref, 'manual:koko-volley.com/blog-entry-828 + JVA kumiawase' from (values
(1,1,'清風','大阪'),(2,1,'佐賀学園','佐賀'),(2,2,'山形城北','山形'),(3,1,'東洋','東京'),(3,2,'高松工芸','香川'),(4,1,'松本国際','長野'),(4,2,'松阪工','三重'),
(5,1,'川崎橘','神奈川'),(6,1,'東北','宮城'),(6,2,'鳥取中央育英','鳥取'),(7,1,'大分工','大分'),(7,2,'添上','奈良'),(8,1,'工大福井','福井'),
(9,1,'市尼崎','兵庫'),(10,1,'前橋商','群馬'),(10,2,'新田','愛媛'),(11,1,'弘前工','青森'),(11,2,'足利大附','栃木'),(12,1,'日南振徳','宮崎'),
(13,1,'札幌大谷','北海道'),(13,2,'崇徳','広島'),(14,1,'川内商工','鹿児島'),(14,2,'小松大谷','石川'),(15,1,'愛工大名電','愛知'),(15,2,'開智','和歌山'),(16,1,'駿台学園','東京'),
(17,1,'鎮西','熊本'),(18,1,'城東','徳島'),(18,2,'県岐阜商','岐阜'),(19,1,'昇陽','大阪'),(19,2,'武相','神奈川'),(20,1,'雄物川','秋田'),(20,2,'金光学園','岡山'),
(21,1,'土浦日大','茨城'),(22,1,'富山第一','富山'),(22,2,'近江','滋賀'),(23,1,'東海大札幌','北海道'),(23,2,'東福岡','福岡'),(24,1,'東亜学園','東京'),
(25,1,'聖隷クリストファー','静岡'),(26,1,'高川学園','山口'),(26,2,'日本航空','山梨'),(27,1,'上越総合技術','新潟'),(27,2,'一関修紅','岩手'),(28,1,'大村工','長崎'),
(29,1,'埼玉栄','埼玉'),(29,2,'高知','高知'),(30,1,'相馬','福島'),(30,2,'松江工','島根'),(31,1,'習志野','千葉'),(31,2,'美里工','沖縄'),(32,1,'東山','京都')
) v(slot, seq, name, pref) on conflict do nothing;

-- 2026-12-18 옛날 연도 전국 대회 현 대표(위키백과 출장교 목록: 하루코 2011~2020 · 인터하이 2014~2017) → jp_nat_reps 에 합침
-- 데이터: supabase/data/jp_reps.txt (tools/jp-reps-gen.py), DB 가 net.http_get 으로 raw.githubusercontent(커밋 고정)에서 읽어 넣음
create table if not exists public.jp_reps (
  tourn text not null check (tourn in ('haruko','ih')),
  gender text not null check (gender in ('m','w')),
  year smallint not null,
  pref text not null,
  name text not null,
  wiki text,
  src text,
  primary key (tourn, gender, year, pref, name)
);
alter table public.jp_reps enable row level security;
create policy "members read" on public.jp_reps for select using (private.is_member());
grant select on public.jp_reps to authenticated;
-- 넣기: select net.http_get('https://raw.githubusercontent.com/suhyeok3691/SNUVT/fa15790aa38a1c5a89456ccd87102ff189dd459d/supabase/data/jp_reps.txt');
--   응답(net._http_response.content)을 줄로 나눠 '#tourn,gender,year' 머리 아래 'pref|name|wiki' 줄을 insert

-- 인터하이 정식 이름(○○県立…高等学校) → 줄인 이름(…工 · 市立船橋 · 日大山形)
create or replace function private.jp_short(n text) returns text language sql immutable set search_path to '' as $$
  select replace(replace(replace(replace(replace(replace(replace(replace(
    regexp_replace(regexp_replace(regexp_replace(n, '^(.{1,4})市立\1', '市立\1'), '^(北海道|.{1,3}?[都府県])?(立|.{1,4}?市立|.{1,4}?町立|私立)(?=.)', ''), '(中学校・)?高等学校$|中学高等学校$|高校$', ''),
    '日本大学', '日大'), '工業大学', '工大'), '大学附属', '大附'), '大学付属', '大付'), '工業', '工'), '商業', '商'), '大学', '大'), '中学校・', '')
$$;

-- jp_nat_reps: 뷰가 7초 걸려(jp_sid 줄마다) → 뷰는 private.jp_nat_reps_v 로 옮기고 public.jp_nat_reps 는 materialized view(매일 jp_rank_refresh 때 새로 고침)
create or replace view public.jp_nat_reps with (security_invoker = true) as
 WITH s AS (
         SELECT tourn, year, gender, regexp_replace(a_name, '^\d{1,2}:\d{2}\s*', '') AS n, a_pref AS p FROM public.jp_matches WHERE tourn = ANY (ARRAY['haruko','ih'])
        UNION
         SELECT tourn, year, gender, regexp_replace(b_name, '^\d{1,2}:\d{2}\s*', ''), b_pref FROM public.jp_matches WHERE tourn = ANY (ARRAY['haruko','ih'])
        UNION
         SELECT tourn, year, gender, name, pref FROM public.jp_draw
        ), x AS (
         SELECT DISTINCT s.tourn, s.year, s.gender, s.n, s.p, private.jp_sid(s.n, s.p, s.gender) AS sid
           FROM s WHERE s.n !~ '/' AND s.n <> ''
        UNION ALL
         SELECT r.tourn, r.year, r.gender, case when r.tourn = 'ih' then private.jp_short(r.name) else r.name end, r.pref,
           coalesce(private.jp_sid(r.name, r.pref, r.gender), private.jp_sid(private.jp_short(r.name), r.pref, r.gender),
             (select sc.id from public.jp_schools sc where sc.wiki in (r.wiki, r.name) and sc.gender in (r.gender, 'mw') limit 1),
             (select private.jp_sid(h.name, h.pref, h.gender) from public.jp_reps h where h.tourn = 'haruko' and coalesce(h.wiki, h.name) = coalesce(r.wiki, r.name) and h.gender = r.gender limit 1))
           FROM public.jp_reps r
          WHERE NOT EXISTS (SELECT 1 FROM public.jp_matches m WHERE m.tourn = r.tourn AND m.year = r.year AND m.gender = r.gender AND m.rnd = 'R1')
        )
 SELECT x.tourn, x.year, x.gender, COALESCE(x.p, sc.pref) AS pref, x.n AS name, x.sid AS school_id
   FROM x LEFT JOIN public.jp_schools sc ON sc.id = x.sid
  WHERE COALESCE(x.p, sc.pref) IS NOT NULL;
alter view public.jp_nat_reps rename to jp_nat_reps_v;
alter view public.jp_nat_reps_v set schema private;
create materialized view public.jp_nat_reps as select * from private.jp_nat_reps_v;
create index on public.jp_nat_reps (tourn, year, gender, pref);
revoke all on public.jp_nat_reps from anon, public;
grant select on public.jp_nat_reps to authenticated;
create or replace function private.jp_rank_refresh() returns void language sql security definer set search_path to '' as $$
  refresh materialized view concurrently public.jp_rank;
  refresh materialized view public.jp_nat_reps;
$$;

-- 2026-12-18 지난 전국 대회 대진표용 경기 결과 채움(jp_matches, src 'manual:…' — jp-nat 이 안 지움): 하루코 2019 · 2020 전부, 2021 · 2022 · 2023 빠진 경기 · 부전승(이긴 쪽 1-0, 출처 끝 #不戦勝), 인터하이 2019 · 2021 · 2022 · 2023 1~3회전
-- 같은 라운드에 같은 학교 경기가 이미 있으면 안 넣음. 출처: rainbowsky2020.com · koko-volley.com 옛 글 · xn--8wv97xz6xo7h.online
with s(i,u) as (values (0,'manual:https://koko-volley.com/blog-entry-251.html'),(1,'manual:https://koko-volley.com/blog-entry-252.html'),(2,'manual:https://koko-volley.com/blog-entry-255.html'),(3,'manual:https://koko-volley.com/blog-entry-256.html'),(4,'manual:https://koko-volley.com/blog-entry-261.html#不戦勝'),(5,'manual:https://koko-volley.com/blog-entry-262.html#不戦勝'),(6,'manual:https://koko-volley.com/blog-entry-281.html'),(7,'manual:https://koko-volley.com/blog-entry-282.html'),(8,'manual:https://rainbowsky2020.com/volley/harua2019'),(9,'manual:https://rainbowsky2020.com/volley/harub2019'),(10,'manual:https://rainbowsky2020.com/volley/harukoa2020'),(11,'manual:https://rainbowsky2020.com/volley/harukob2020'),(12,'manual:https://rainbowsky2020.com/volley/inhidan19'),(13,'manual:https://rainbowsky2020.com/volley/inhigha21'),(14,'manual:https://rainbowsky2020.com/volley/inhighb21'),(15,'manual:https://rainbowsky2020.com/volley/inhijyo19'),(16,'manual:https://www.xn--8wv97xz6xo7h.online/haruko-volleyball-2021/#不戦勝')),
w(t,y,g,r,an,ap,bn,bp,x,z,si) as (values ('h',19,'m',1,'富山第一','富山','東海大相模','神奈川',0,2,8),('h',19,'m',1,'高知','高知','崇徳','広島',0,2,8),('h',19,'m',1,'一関修紅','岩手','開智','和歌山',0,2,8),('h',19,'m',1,'佐賀学園','佐賀','鳥取中央育英','鳥取',2,0,8),('h',19,'m',1,'東海大札幌','北海道','早稲田実','東京',2,1,8),('h',19,'m',1,'清風','大阪','五所川原工','青森',2,0,8),('h',19,'m',1,'大村工','長崎','習志野','千葉',2,0,8),('h',19,'m',1,'新田','愛媛','都城工','宮崎',0,2,8),('h',19,'m',1,'福井工大福井','福井','天理','奈良',2,0,8),('h',19,'m',1,'福島商','福島','土浦日大','茨城',0,2,8),('h',19,'m',1,'東京学館新潟','新潟','東亜学園','東京',1,2,8),('h',19,'m',1,'松阪工','三重','徳島科学技術','徳島',2,0,8),('h',19,'m',1,'山形中央','山形','鹿児島商','鹿児島',1,2,8),('h',19,'m',1,'川崎橘','神奈川','西原','沖縄',0,2,8),('h',19,'m',1,'安来','島根','日本航空','山梨',1,2,8),('h',19,'m',1,'大塚','大阪','東福岡','福岡',1,2,8),('h',19,'m',1,'松本国際','長野','東北','宮城',2,0,8),('h',19,'m',1,'前橋商','群馬','多度津','香川',1,2,8),('h',19,'m',1,'県岐阜商','岐阜','別府鶴見丘','大分',2,0,8),('h',19,'m',1,'札幌藻岩','北海道','岡山東商','岡山',0,2,8),('h',19,'m',2,'鎮西','熊本','東海大相模','神奈川',2,0,8),('h',19,'m',2,'崇徳','広島','開智','和歌山',2,1,8),('h',19,'m',2,'愛工大名電','愛知','佐賀学園','佐賀',2,0,8),('h',19,'m',2,'東海大札幌','北海道','近江','滋賀',0,2,8),('h',19,'m',2,'駿台学園','東京','清風','大阪',0,2,8),('h',19,'m',2,'大村工','長崎','静清','静岡',2,0,8),('h',19,'m',2,'都城工','宮崎','福井工大福井','福井',1,2,8),('h',19,'m',2,'土浦日大','茨城','高川学園','山口',0,2,8),('h',19,'m',2,'市立尼崎','兵庫','東亜学園','東京',2,0,8),('h',19,'m',2,'松阪工','三重','鹿児島商','鹿児島',2,1,8),('h',19,'m',2,'石川県工','石川','西原','沖縄',0,2,8),('h',19,'m',2,'日本航空','山梨','雄物川','秋田',1,2,8),('h',19,'m',2,'作新学院','栃木','東福岡','福岡',1,2,8),('h',19,'m',2,'松本国際','長野','埼玉栄','埼玉',2,1,8),('h',19,'m',2,'多度津','香川','県岐阜商','岐阜',2,0,8),('h',19,'m',2,'岡山東商','岡山','洛南','京都',0,2,8),('h',19,'m',3,'鎮西','熊本','崇徳','広島',2,0,8),('h',19,'m',3,'愛工大名電','愛知','近江','滋賀',1,2,8),('h',19,'m',3,'清風','大阪','大村工','長崎',2,1,8),('h',19,'m',3,'福井工大福井','福井','高川学園','山口',1,2,8),('h',19,'m',3,'市立尼崎','兵庫','松阪工','三重',2,0,8),('h',19,'m',3,'西原','沖縄','雄物川','秋田',0,2,8),('h',19,'m',3,'東福岡','福岡','松本国際','長野',0,2,8),('h',19,'m',3,'多度津','香川','洛南','京都',0,2,8),('h',19,'m',5,'鎮西','熊本','清風','大阪',0,3,8),('h',19,'m',5,'市立尼崎','兵庫','洛南','京都',0,3,8),('h',19,'m',6,'清風','大阪','洛南','京都',0,3,8),('h',19,'w',1,'細田学園','埼玉','富岡東','徳島',2,0,9),('h',19,'w',1,'富士見','静岡','西原','沖縄',2,0,9),('h',19,'w',1,'秋田北','秋田','市立沼田','広島',0,2,9),('h',19,'w',1,'市立船橋','千葉','古川学園','宮城',1,2,9),('h',19,'w',1,'富山第一','富山','就実','岡山',0,2,9),('h',19,'w',1,'岐阜済美','岐阜','札幌大谷','北海道',2,1,9),('h',19,'w',1,'福井工大福井','福井','和歌山信愛','和歌山',2,0,9),('h',19,'w',1,'奈良文化','奈良','米沢中央','山形',2,1,9),('h',19,'w',1,'松山東雲','愛媛','八王子実践','東京',1,2,9),('h',19,'w',1,'三浦学苑','神奈川','誠英','山口',1,2,9),('h',19,'w',1,'國學院栃木','栃木','青森西','青森',1,2,9),('h',19,'w',1,'大社','島根','文京学院大女','東京',0,2,9),('h',19,'w',1,'金沢商','石川','誠信','愛知',2,1,9),('h',19,'w',1,'川崎橘','神奈川','札幌山の手','北海道',2,1,9),('h',19,'w',1,'九州文化学園','長崎','高知中央','高知',2,0,9),('h',19,'w',1,'盛岡誠桜','岩手','岩美','鳥取',2,1,9),('h',19,'w',1,'都市大塩尻','長野','日ノ本','兵庫',2,1,9),('h',19,'w',1,'三重','三重','高松南','香川',1,2,9),('h',19,'w',1,'佐賀清和','佐賀','西邑楽','群馬',2,1,9),('h',19,'w',1,'郡山女大附','福島','四天王寺','大阪',2,0,9),('h',19,'w',2,'金蘭会','大阪','細田学園','埼玉',2,0,9),('h',19,'w',2,'富士見','静岡','市立沼田','広島',2,1,9),('h',19,'w',2,'近江兄弟社','滋賀','古川学園','宮城',0,2,9),('h',19,'w',2,'就実','岡山','福工大附城東','福岡',2,0,9),('h',19,'w',2,'日本航空','山梨','岐阜済美','岐阜',2,1,9),('h',19,'w',2,'福井工大福井','福井','延岡学園','宮崎',2,0,9),('h',19,'w',2,'奈良文化','奈良','八王子実践','東京',0,2,9),('h',19,'w',2,'誠英','山口','鹿児島南','鹿児島',0,2,9),('h',19,'w',2,'東九州龍谷','大分','青森西','青森',2,0,9),('h',19,'w',2,'文京学院大女','東京','金沢商','石川',1,2,9),('h',19,'w',2,'長岡商','新潟','川崎橘','神奈川',1,2,9),('h',19,'w',2,'九州文化学園','長崎','京都橘','京都',0,2,9),('h',19,'w',2,'大成女','茨城','盛岡誠桜','岩手',0,2,9),('h',19,'w',2,'都市大塩尻','長野','鎮西','熊本',1,2,9),('h',19,'w',2,'高松南','香川','佐賀清和','佐賀',1,2,9),('h',19,'w',2,'郡山女大附','福島','下北沢成徳','東京',0,2,9),('h',19,'w',3,'金蘭会','大阪','富士見','静岡',2,0,9),('h',19,'w',3,'古川学園','宮城','就実','岡山',0,2,9),('h',19,'w',3,'日本航空','山梨','福井工大福井','福井',1,2,9),('h',19,'w',3,'八王子実践','東京','鹿児島南','鹿児島',2,0,9),('h',19,'w',3,'東九州龍谷','大分','金沢商','石川',2,0,9),('h',19,'w',3,'川崎橘','神奈川','京都橘','京都',0,2,9),('h',19,'w',3,'盛岡誠桜','岩手','鎮西','熊本',1,2,9),('h',19,'w',3,'佐賀清和','佐賀','下北沢成徳','東京',0,2,9),('h',19,'w',5,'金蘭会','大阪','八王子実践','東京',3,0,9),('h',19,'w',5,'東九州龍谷','大分','下北沢成徳','東京',3,2,9),('h',19,'w',6,'金蘭会','大阪','東九州龍谷','大分',3,2,9),('h',20,'m',1,'大分南','大分','早稲田実','東京',2,1,10),('h',20,'m',1,'高川学園','山口','近江','滋賀',2,1,10),('h',20,'m',1,'科学大高','北海道','多度津','香川',0,2,10),('h',20,'m',1,'松阪工','三重','雄物川','秋田',2,0,10),('h',20,'m',1,'大村工','長崎','市立尼崎','兵庫',2,0,10),('h',20,'m',1,'佐渡','新潟','鹿児島工','鹿児島',0,2,10),('h',20,'m',1,'東山','京都','前橋商','群馬',2,0,10),('h',20,'m',1,'不来方','岩手','足利大附','栃木',2,0,10),('h',20,'m',1,'大塚','大阪','高知','高知',0,2,10),('h',20,'m',1,'鳥取中央育英','鳥取','愛工大名電','愛知',0,2,10),('h',20,'m',1,'習志野','千葉','清水桜が丘','静岡',0,2,10),('h',20,'m',1,'崇徳','広島','埼玉栄','埼玉',1,2,10),('h',20,'m',1,'天理','奈良','鎮西','熊本',0,2,10),('h',20,'m',1,'佐賀学園','佐賀','駿台学園','東京',0,2,10),('h',20,'m',1,'新田','愛媛','小松大谷','石川',2,1,10),('h',20,'m',1,'西原','沖縄','岡山東商','岡山',2,0,10),('h',20,'m',1,'慶應義塾','神奈川','恵庭南','北海道',2,1,10),('h',20,'m',1,'都城工','宮崎','土浦日大','茨城',1,2,10),('h',20,'m',1,'五所川原工','青森','福井工大福井','福井',0,2,10),('h',20,'m',1,'県岐阜商','岐阜','安来','島根',1,2,10),('h',20,'m',2,'松本国際','長野','大分南','大分',2,0,10),('h',20,'m',2,'高川学園','山口','多度津','香川',2,1,10),('h',20,'m',2,'川崎橘','神奈川','松阪工','三重',2,0,10),('h',20,'m',2,'大村工','長崎','日本航空','山梨',2,0,10),('h',20,'m',2,'東亜学園','東京','鹿児島工','鹿児島',2,0,10),('h',20,'m',2,'東山','京都','山形南','山形',2,0,10),('h',20,'m',2,'不来方','岩手','高知','高知',2,0,10),('h',20,'m',2,'愛工大名電','愛知','東福岡','福岡',1,2,10),('h',20,'m',2,'東北','宮城','清水桜が丘','静岡',2,0,10),('h',20,'m',2,'埼玉栄','埼玉','鎮西','熊本',0,2,10),('h',20,'m',2,'相馬','福島','駿台学園','東京',0,2,10),('h',20,'m',2,'新田','愛媛','開智','和歌山',1,2,10),('h',20,'m',2,'高岡第一','富山','西原','沖縄',0,2,10),('h',20,'m',2,'慶應義塾','神奈川','徳島科学技術','徳島',2,1,10),('h',20,'m',2,'土浦日大','茨城','福井工大福井','福井',1,2,10),('h',20,'m',2,'安来','島根','清風','大阪',0,2,10),('h',20,'m',3,'松本国際','長野','高川学園','山口',2,0,10),('h',20,'m',3,'川崎橘','神奈川','大村工','長崎',0,2,10),('h',20,'m',3,'東亜学園','東京','東山','京都',0,2,10),('h',20,'m',3,'不来方','岩手','東福岡','福岡',0,2,10),('h',20,'m',3,'東北','宮城','鎮西','熊本',1,2,10),('h',20,'m',3,'駿台学園','東京','開智','和歌山',2,0,10),('h',20,'m',3,'西原','沖縄','慶應義塾','神奈川',2,0,10),('h',20,'m',3,'福井工大福井','福井','清風','大阪',0,2,10),('h',20,'m',5,'松本国際','長野','東山','京都',0,3,10),('h',20,'m',5,'駿台学園','東京','清風','大阪',3,1,10),('h',20,'m',6,'東山','京都','駿台学園','東京',3,0,10),('h',20,'w',1,'八王子実践','東京','旭川実','北海道',2,1,11),('h',20,'w',1,'氷上','兵庫','福井工大福井','福井',0,2,11),('h',20,'w',1,'土浦日大','茨城','九州文化学園','長崎',0,2,11),('h',20,'w',1,'誠修','福岡','高松商','香川',2,1,11),('h',20,'w',1,'古川学園','宮城','横浜隼人','神奈川',2,0,11),('h',20,'w',1,'敬愛学園','千葉','大阪国際滝井','大阪',1,2,11),('h',20,'w',1,'増穂商','山梨','富山第一','富山',1,2,11),('h',20,'w',1,'郡山女大附','福島','鳥栖商','佐賀',1,2,11),('h',20,'w',1,'高知','高知','京都橘','京都',0,2,11),('h',20,'w',1,'米子西','鳥取','岡崎学園','愛知',0,2,11),('h',20,'w',1,'川崎橘','神奈川','富士見','静岡',2,0,11),('h',20,'w',1,'和歌山信愛','和歌山','盛岡誠桜','岩手',0,2,11),('h',20,'w',1,'金沢商','石川','松山東雲','愛媛',0,2,11),('h',20,'w',1,'延岡学園','宮崎','奈良文化','奈良',2,1,11),('h',20,'w',1,'誠英','山口','青森西','青森',2,0,11),('h',20,'w',1,'城南','徳島','西邑楽','群馬',2,1,11),('h',20,'w',1,'秋田北','秋田','長岡商','新潟',2,0,11),('h',20,'w',1,'札幌山の手','北海道','岐阜済美','岐阜',2,0,11),('h',20,'w',1,'都市大塩尻','長野','細田学園','埼玉',2,0,11),('h',20,'w',1,'安来','島根','首里','沖縄',2,0,11),('h',20,'w',2,'就実','岡山','八王子実践','東京',0,2,11),('h',20,'w',2,'福井工大福井','福井','九州文化学園','長崎',2,0,11),('h',20,'w',2,'三重','三重','誠修','福岡',2,0,11),('h',20,'w',2,'古川学園','宮城','近江兄弟社','滋賀',2,0,11),('h',20,'w',2,'山形市商','山形','大阪国際滝井','大阪',0,2,11),('h',20,'w',2,'富山第一','富山','鹿児島女','鹿児島',2,1,11),('h',20,'w',2,'鳥栖商','佐賀','京都橘','京都',0,2,11),('h',20,'w',2,'岡崎学園','愛知','共栄学園','東京',0,2,11),('h',20,'w',2,'東九州龍谷','大分','川崎橘','神奈川',2,0,11),('h',20,'w',2,'盛岡誠桜','岩手','松山東雲','愛媛',0,2,11),('h',20,'w',2,'國學院栃木','栃木','延岡学園','宮崎',1,2,11),('h',20,'w',2,'誠英','山口','文京学院大女','東京',2,1,11),('h',20,'w',2,'熊本信愛女','熊本','城南','徳島',2,0,11),('h',20,'w',2,'秋田北','秋田','広島桜が丘','広島',0,2,11),('h',20,'w',2,'札幌山の手','北海道','都市大塩尻','長野',0,2,11),('h',20,'w',2,'安来','島根','金蘭会','大阪',0,2,11),('h',20,'w',3,'八王子実践','東京','福井工大福井','福井',2,1,11),('h',20,'w',3,'三重','三重','古川学園','宮城',0,2,11),('h',20,'w',3,'大阪国際滝井','大阪','富山第一','富山',2,0,11),('h',20,'w',3,'京都橘','京都','共栄学園','東京',1,2,11),('h',20,'w',3,'東九州龍谷','大分','松山東雲','愛媛',2,0,11),('h',20,'w',3,'延岡学園','宮崎','誠英','山口',0,2,11),('h',20,'w',3,'熊本信愛女','熊本','広島桜が丘','広島',2,0,11),('h',20,'w',3,'都市大塩尻','長野','金蘭会','大阪',0,2,11),('h',20,'w',5,'古川学園','宮城','共栄学園','東京',3,2,11),('h',20,'w',5,'東九州龍谷','大分','金蘭会','大阪',3,2,11),('h',20,'w',6,'東九州龍谷','大分','古川学園','宮城',3,0,11),('h',22,'m',6,'日本航空','山梨','鎮西','熊本',3,2,0),('h',22,'m',2,'霞ヶ浦','茨城','雄物川','秋田',0,2,0),('h',22,'m',2,'日本航空','山梨','岡谷工','長野',2,1,0),('h',22,'m',2,'市立尼崎','兵庫','山形中央','山形',1,2,0),('h',22,'m',2,'佐賀学園','佐賀','崇徳','広島',1,2,0),('h',22,'m',2,'県岐阜商','岐阜','清風','大阪',2,0,0),('h',22,'m',2,'松阪工','三重','川内商工','鹿児島',0,2,0),('h',22,'m',2,'足利大附','栃木','石川県工','石川',2,0,0),('h',22,'m',2,'鎮西','熊本','埼玉栄','埼玉',2,0,0),('h',22,'m',2,'玉野光南','岡山','習志野','千葉',0,2,0),('h',22,'m',2,'星城','愛知','日南振徳','宮崎',0,2,0),('h',22,'m',2,'郡山北工','福島','東京学館新潟','新潟',2,0,0),('h',22,'m',2,'開智','和歌山','高松工芸','香川',1,2,0),('h',22,'m',2,'東海大相模','神奈川','東海大札幌','北海道',1,2,0),('h',22,'m',2,'東福岡','福岡','東亜学園','東京',2,0,0),('h',22,'m',2,'仙台商','宮城','駿台学園','東京',1,2,0),('h',22,'m',2,'高川学園','山口','東海大菅生','東京',2,0,0),('h',22,'w',6,'就実','岡山','古川学園','宮城',3,1,1),('h',22,'w',2,'日立第二','茨城','岡崎学園','愛知',0,2,1),('h',22,'w',2,'米沢中央','山形','金沢商','石川',2,0,1),('h',22,'w',2,'就実','岡山','細田学園','埼玉',2,0,1),('h',22,'w',2,'八王子実践','東京','開智','和歌山',2,0,1),('h',22,'w',2,'大阪国際滝井','大阪','福井工大福井','福井',2,0,1),('h',22,'w',2,'熊本信愛女','熊本','都市大塩尻','長野',2,0,1),('h',22,'w',2,'川崎橘','神奈川','都城商','宮崎',0,2,1),('h',22,'w',2,'松山東雲','愛媛','金蘭会','大阪',0,2,1),('h',22,'w',2,'東九州龍谷','大分','共栄学園','東京',1,2,1),('h',22,'w',2,'三重','三重','米子北斗','鳥取',2,0,1),('h',22,'w',2,'帝京第三','山梨','古川学園','宮城',0,2,1),('h',22,'w',2,'近江兄弟社','滋賀','進徳女','広島',0,2,1),('h',22,'w',2,'城南','徳島','下北沢成徳','東京',0,2,1),('h',22,'w',2,'誠英','山口','聖和女学院','長崎',2,0,1),('h',22,'w',2,'岐阜総合','岐阜','奈良文化','奈良',1,2,1),('h',22,'w',2,'八女学院','福岡','秋田北','秋田',2,1,1),('i',19,'m',1,'足利大附','栃木','千葉商科大付','千葉',0,2,12),('i',19,'m',1,'開智','和歌山','愛工大名電','愛知',0,2,12),('i',19,'m',1,'東北','宮城','高岡第一','富山',2,0,12),('i',19,'m',1,'西原','沖縄','東山','京都',0,2,12),('i',19,'m',1,'松阪工','三重','土浦日大','茨城',1,2,12),('i',19,'m',2,'市立尼崎','兵庫','千葉商科大付','千葉',2,0,12),('i',19,'m',2,'天理','奈良','大村工','長崎',1,2,12),('i',19,'m',2,'五所川原工','青森','東福岡','福岡',1,2,12),('i',19,'m',2,'福島商','福島','日本航空','山梨',0,2,12),('i',19,'m',2,'都城工','宮崎','愛工大名電','愛知',0,2,12),('i',19,'m',2,'科学大高','北海道','不来方','岩手',2,0,12),('i',19,'m',2,'多度津','香川','安来','島根',1,2,12),('i',19,'m',2,'東北','宮城','駿台学園','東京',2,1,12),('i',19,'m',2,'鎮西','熊本','東山','京都',0,2,12),('i',19,'m',2,'川崎橘','神奈川','埼玉栄','埼玉',0,2,12),('i',19,'m',2,'鹿児島商','鹿児島','福井工大福井','福井',2,0,12),('i',19,'m',2,'金光学園','岡山','別府鶴見丘','大分',2,1,12),('i',19,'m',2,'聖隷','静岡','高川学園','山口',2,1,12),('i',19,'m',2,'都城東','宮崎','松本国際','長野',0,2,12),('i',19,'m',2,'県岐阜商','岐阜','崇徳','広島',0,2,12),('i',19,'m',2,'土浦日大','茨城','清風','大阪',0,2,12),('i',19,'m',3,'市立尼崎','兵庫','大村工','長崎',0,2,12)),
v as (select case w.t when 'h' then 'haruko' else 'ih' end tourn, w.g gender, (2000+w.y)::smallint "year", (array['R1','R2','R3','QF','SF','F'])[w.r] rnd, an a_name, ap a_pref, bn b_name, bp b_pref, x::smallint a_sets, z::smallint b_sets, s.u src from w join s on s.i=w.si),
ins as (insert into public.jp_matches (tourn,gender,year,rnd,a_name,a_pref,b_name,b_pref,a_sets,b_sets,src)
select v.* from v where not exists (select 1 from public.jp_matches m where m.tourn=v.tourn and m.year=v.year and m.gender=v.gender and m.rnd=v.rnd and (
  regexp_replace(regexp_replace(regexp_replace(normalize(m.a_name,NFKC),'\s','','g'),'(高等学校|高校|高)$',''),'(工|商)業$','\1') in (regexp_replace(regexp_replace(regexp_replace(normalize(v.a_name,NFKC),'\s','','g'),'(高等学校|高校|高)$',''),'(工|商)業$','\1'),regexp_replace(regexp_replace(regexp_replace(normalize(v.b_name,NFKC),'\s','','g'),'(高等学校|高校|高)$',''),'(工|商)業$','\1')) or regexp_replace(regexp_replace(regexp_replace(normalize(m.b_name,NFKC),'\s','','g'),'(高等学校|高校|高)$',''),'(工|商)業$','\1') in (regexp_replace(regexp_replace(regexp_replace(normalize(v.a_name,NFKC),'\s','','g'),'(高等学校|高校|高)$',''),'(工|商)業$','\1'),regexp_replace(regexp_replace(regexp_replace(normalize(v.b_name,NFKC),'\s','','g'),'(高等学校|高校|高)$',''),'(工|商)業$','\1'))
  or coalesce(private.jp_sid(m.a_name,m.a_pref,m.gender),'-') in (private.jp_sid(v.a_name,v.a_pref,v.gender),private.jp_sid(v.b_name,v.b_pref,v.gender))
  or coalesce(private.jp_sid(m.b_name,m.b_pref,m.gender),'-') in (private.jp_sid(v.a_name,v.a_pref,v.gender),private.jp_sid(v.b_name,v.b_pref,v.gender))))
returning tourn,year,gender,rnd)
select tourn,year,gender,string_agg(rnd,' ') from ins group by 1,2,3;
with s(i,u) as (values (0,'manual:https://koko-volley.com/blog-entry-251.html'),(1,'manual:https://koko-volley.com/blog-entry-252.html'),(2,'manual:https://koko-volley.com/blog-entry-255.html'),(3,'manual:https://koko-volley.com/blog-entry-256.html'),(4,'manual:https://koko-volley.com/blog-entry-261.html#不戦勝'),(5,'manual:https://koko-volley.com/blog-entry-262.html#不戦勝'),(6,'manual:https://koko-volley.com/blog-entry-281.html'),(7,'manual:https://koko-volley.com/blog-entry-282.html'),(8,'manual:https://rainbowsky2020.com/volley/harua2019'),(9,'manual:https://rainbowsky2020.com/volley/harub2019'),(10,'manual:https://rainbowsky2020.com/volley/harukoa2020'),(11,'manual:https://rainbowsky2020.com/volley/harukob2020'),(12,'manual:https://rainbowsky2020.com/volley/inhidan19'),(13,'manual:https://rainbowsky2020.com/volley/inhigha21'),(14,'manual:https://rainbowsky2020.com/volley/inhighb21'),(15,'manual:https://rainbowsky2020.com/volley/inhijyo19'),(16,'manual:https://www.xn--8wv97xz6xo7h.online/haruko-volleyball-2021/#不戦勝')),
w(t,y,g,r,an,ap,bn,bp,x,z,si) as (values ('i',19,'m',3,'東福岡','福岡','日本航空','山梨',2,0,12),('i',19,'m',3,'愛工大名電','愛知','科学大高','北海道',2,1,12),('i',19,'m',3,'安来','島根','東北','宮城',1,2,12),('i',19,'m',3,'東山','京都','埼玉栄','埼玉',2,0,12),('i',19,'m',3,'鹿児島商','鹿児島','金光学園','岡山',2,0,12),('i',19,'m',3,'聖隷','静岡','松本国際','長野',0,2,12),('i',19,'m',3,'崇徳','広島','清風','大阪',0,2,12),('i',19,'m',5,'東福岡','福岡','東北','宮城',1,2,12),('i',19,'m',5,'東山','京都','松本国際','長野',0,2,12),('i',19,'m',6,'東北','宮城','松本国際','長野',1,3,12),('i',19,'w',1,'札幌山の手','北海道','城南','徳島',2,1,15),('i',19,'w',1,'三浦学苑','神奈川','高崎女','群馬',0,2,15),('i',19,'w',1,'山形市商','山形','日立二','茨城',2,0,15),('i',19,'w',1,'徳山商工','山口','安来','島根',1,2,15),('i',19,'w',1,'奈良文化','奈良','就実','岡山',0,2,15),('i',19,'w',1,'松山東雲','愛媛','延岡学園','宮崎',1,2,15),('i',19,'w',1,'富山第一','富山','大阪国際滝井','大阪',0,2,15),('i',19,'w',2,'金蘭会','大阪','札幌山の手','北海道',2,0,15),('i',19,'w',2,'京都橘','京都','秋田北','秋田',2,0,15),('i',19,'w',2,'福工大附城東','福岡','長岡商','新潟',2,1,15),('i',19,'w',2,'首里','沖縄','九州文化','長崎',0,2,15),('i',19,'w',2,'都城商','宮崎','高崎女','群馬',2,0,15),('i',19,'w',2,'熊本信愛','熊本','共栄学園','東京',0,2,15),('i',19,'w',2,'増穂商','山梨','鳥栖商','佐賀',2,0,15),('i',19,'w',2,'山形市商','山形','鹿児島南','鹿児島',2,0,15),('i',19,'w',2,'東九州龍谷','大分','安来','島根',2,0,15),('i',19,'w',2,'星槎国際','神奈川','福井工大福井','福井',0,2,15),('i',19,'w',2,'高松商','香川','岡崎学園','愛知',0,2,15),('i',19,'w',2,'就実','岡山','富士見','静岡',2,1,15),('i',19,'w',2,'敬愛学園','千葉','延岡学園','宮崎',2,0,15),('i',19,'w',2,'古川学園','宮城','広島桜が丘','広島',2,0,15),('i',19,'w',2,'津商','三重','國學院栃木','栃木',0,2,15),('i',19,'w',2,'大阪国際滝井','大阪','下北沢成徳','東京',0,2,15),('i',19,'w',3,'金蘭会','大阪','京都橘','京都',1,2,15),('i',19,'w',3,'福工大附城東','福岡','九州文化','長崎',2,1,15),('i',19,'w',3,'都城商','宮崎','共栄学園','東京',0,2,15),('i',19,'w',3,'増穂商','山梨','山形市商','山形',1,2,15),('i',19,'w',3,'東九州龍谷','大分','福井工大福井','福井',2,0,15),('i',19,'w',3,'岡崎学園','愛知','就実','岡山',0,2,15),('i',19,'w',3,'敬愛学園','千葉','古川学園','宮城',1,2,15),('i',19,'w',3,'國學院栃木','栃木','下北沢成徳','東京',0,2,15),('i',19,'w',5,'京都橘','京都','共栄学園','東京',1,2,15),('i',19,'w',5,'就実','岡山','下北沢成徳','東京',2,0,15),('i',19,'w',6,'共栄学園','東京','就実','岡山',2,3,15),('i',21,'m',1,'城東','徳島','鳥取中央育英','鳥取',0,2,13),('i',21,'m',1,'鎮西学院','長崎','坂出工業','香川',2,0,13),('i',21,'m',1,'近江','滋賀','星城','愛知',1,2,13),('i',21,'m',1,'岡谷工業','長野','佐賀学園','佐賀',2,0,13),('i',21,'m',1,'郡山北工','福島','洛南','京都',1,2,13),('i',21,'m',2,'東福岡','福岡','鳥取中央育英','鳥取',2,0,13),('i',21,'m',2,'東亜学園','東京','玉野光南','岡山',1,2,13),('i',21,'m',2,'仙台商業','宮城','埼玉栄','埼玉',2,1,13),('i',21,'m',2,'川内商工','鹿児島','土浦日大','茨城',2,1,13),('i',21,'m',2,'石川県工','石川','鎮西学院','長崎',0,2,13),('i',21,'m',2,'日南振徳','宮崎','明和県央','群馬',2,0,13),('i',21,'m',2,'弘前工業','青森','鎮西','熊本',0,2,13),('i',21,'m',2,'星城','愛知','市尼崎','兵庫',2,0,13),('i',21,'m',2,'清風','大阪','岡谷工業','長野',2,0,13),('i',21,'m',2,'崇徳','広島','大分工業','大分',2,1,13),('i',21,'m',2,'習志野','千葉','東京学館新潟','新潟',2,0,13),('i',21,'m',2,'松阪工業','三重','大垣日大','岐阜',2,0,13),('i',21,'m',2,'開智','和歌山','恵庭南','北海道',2,0,13),('i',21,'m',2,'松山工業','愛媛','福井工大福井','福井',0,2,13),('i',21,'m',2,'足利大付','栃木','一関修紅','岩手',2,1,13),('i',21,'m',2,'洛南','京都','駿台学園','東京',0,2,13),('i',21,'m',3,'東福岡','福岡','玉野光南','岡山',2,0,13),('i',21,'m',3,'仙台商業','宮城','川内商工','鹿児島',2,1,13),('i',21,'m',3,'鎮西学院','長崎','日南振徳','宮崎',0,2,13),('i',21,'m',3,'鎮西','熊本','星城','愛知',2,0,13),('i',21,'m',3,'清風','大阪','崇徳','広島',2,0,13),('i',21,'m',3,'習志野','千葉','松阪工業','三重',2,0,13),('i',21,'m',3,'開智','和歌山','福井工大福井','福井',0,2,13),('i',21,'m',3,'足利大付','栃木','駿台学園','東京',0,2,13),('i',21,'m',5,'東福岡','福岡','鎮西','熊本',1,2,13),('i',21,'m',5,'清風','大阪','駿台学園','東京',1,2,13),('i',21,'w',1,'青森西','青森','氷上','兵庫',0,2,14),('i',21,'w',1,'近江','滋賀','九州文化学園','長崎',0,2,14),('i',21,'w',1,'金蘭会','大阪','長岡商業','新潟',2,0,14),('i',21,'w',1,'佐賀清和','佐賀','郡山女大付','福島',2,1,14),('i',21,'w',1,'奈良文化','奈良','下北沢成徳','東京',0,2,14),('i',21,'w',1,'熊本信愛女学院','熊本','岡崎学園','愛知',0,2,14),('i',21,'w',1,'米沢中央','山形','東京都市大塩尻','長野',2,0,14),('i',21,'w',2,'就実','岡山','氷上','兵庫',2,0,14),('i',21,'w',2,'福岡女学院','福岡','高松南','香川',2,0,14),('i',21,'w',2,'共栄学園','東京','鹿児島南','鹿児島',0,2,14),('i',21,'w',2,'安田女子','広島','富山第一','富山',2,0,14),('i',21,'w',2,'金沢商業','石川','九州文化学園','長崎',0,2,14),('i',21,'w',2,'誠英','山口','京都橘','京都',2,0,14),('i',21,'w',2,'由利','秋田','静岡富士見','静岡',1,2,14),('i',21,'w',2,'金蘭会','大阪','東九州龍谷','大分',2,0,14),('i',21,'w',2,'古川学園','宮城','佐賀清和','佐賀',2,0,14),('i',21,'w',2,'高知','高知','帝京第三','山梨',0,2,14),('i',21,'w',2,'城南','徳島','岩美','鳥取',2,1,14),('i',21,'w',2,'下北沢成徳','東京','安来','島根',2,0,14),('i',21,'w',2,'三重','三重','岡崎学園','愛知',0,2,14),('i',21,'w',2,'福井工大福井','福井','敬愛学園','千葉',1,2,14),('i',21,'w',2,'川崎橘','神奈川','都城商業','宮崎',1,2,14),('i',21,'w',2,'米沢中央','山形','大阪国際滝井','大阪',0,2,14),('i',21,'w',3,'就実','岡山','福岡女学院','福岡',2,1,14),('i',21,'w',3,'鹿児島南','鹿児島','安田女子','広島',2,1,14),('i',21,'w',3,'九州文化学園','長崎','誠英','山口',2,0,14),('i',21,'w',3,'静岡富士見','静岡','金蘭会','大阪',0,2,14),('i',21,'w',3,'古川学園','宮城','帝京第三','山梨',2,0,14),('i',21,'w',3,'城南','徳島','下北沢成徳','東京',0,2,14),('i',21,'w',3,'岡崎学園','愛知','敬愛学園','千葉',2,0,14),('i',21,'w',3,'都城商業','宮崎','大阪国際滝井','大阪',2,0,14),('i',21,'w',5,'就実','岡山','金蘭会','大阪',2,1,14),('i',21,'w',5,'下北沢成徳','東京','都城商業','宮崎',2,0,14),('i',22,'w',6,'金蘭会','大阪','古川学園','宮城',3,0,2),('i',22,'w',5,'八王子実践','東京','金蘭会','大阪',0,2,2),('i',22,'w',5,'古川学園','宮城','下北沢成徳','東京',2,0,2),('i',22,'w',3,'工大福井','福井','下北沢成徳','東京',0,2,2),('i',22,'w',3,'郡山女大附','福島','金蘭会','大阪',0,2,2),('i',22,'w',3,'古川学園','宮城','京都橘','京都',2,0,2),('i',22,'w',3,'就実','岡山','八王子実践','東京',1,2,2),('i',22,'w',3,'細田学園','埼玉','都市大塩尻','長野',0,2,2),('i',22,'w',3,'城南','徳島','東九州龍谷','大分',0,2,2),('i',22,'w',3,'進徳女','広島','誠信','愛知',2,1,2),('i',22,'w',3,'誠英','山口','九州文化','長崎',2,1,2),('i',22,'w',2,'佐賀学園','佐賀','八王子実践','東京',0,2,2),('i',22,'w',2,'松山東雲','愛媛','京都橘','京都',0,2,2),('i',22,'w',2,'郡山女大附','福島','熊本信愛','熊本',2,0,2),('i',22,'w',2,'就実','岡山','福工大附城東','福岡',2,0,2),('i',22,'w',2,'古川学園','宮城','三重','三重',2,0,2),('i',22,'w',2,'高知','高知','進徳女','広島',0,2,2),('i',22,'w',2,'都城商','宮崎','下北沢成徳','東京',0,2,2),('i',22,'w',2,'開智','和歌山','金蘭会','大阪',0,2,2),('i',22,'w',2,'横浜隼人','神奈川','都市大塩尻','長野',0,2,2),('i',22,'w',2,'奈良女','奈良','細田学園','埼玉',0,2,2),('i',22,'w',2,'市立船橋','千葉','誠英','山口',0,2,2),('i',22,'w',2,'富山第一','富山','誠信','愛知',0,2,2),('i',22,'w',2,'城南','徳島','健大高崎','群馬',2,1,2),('i',22,'w',2,'米沢中央','山形','工大福井','福井',0,2,2),('i',22,'w',2,'東九州龍谷','大分','旭川実','北海道',2,0,2),('i',22,'w',2,'四天王寺','大阪','九州文化','長崎',0,2,2),('i',22,'w',1,'三浦学苑','神奈川','進徳女','広島',0,2,2),('i',22,'w',1,'福工大附城東','福岡','金沢商','石川',2,0,2),('i',22,'w',1,'札幌山の手','北海道','三重','三重',0,2,2),('i',22,'w',1,'日本航空','山梨','都城商','宮崎',0,2,2),('i',22,'w',1,'開智','和歌山','青森西','青森',2,1,2),('i',22,'w',1,'横浜隼人','神奈川','鹿児島女','鹿児島',2,1,2),('i',22,'w',1,'氷上','兵庫','誠英','山口',0,2,2),('i',22,'m',6,'東福岡','福岡','東山','京都',0,3,3),('i',22,'m',5,'松本国際','長野','東山','京都',0,2,3),('i',22,'m',5,'鎮西','熊本','東福岡','福岡',1,2,3),('i',22,'m',3,'近江','滋賀','川内商工','鹿児島',2,0,3),('i',22,'m',3,'山形中央','山形','東福岡','福岡',0,2,3),('i',22,'m',3,'駿台学園','東京','習志野','千葉',2,0,3),('i',22,'m',3,'鎮西','熊本','昇陽','大阪',2,0,3),('i',22,'m',3,'東山','京都','崇徳','広島',2,0,3),('i',22,'m',3,'松本国際','長野','東北','宮城',2,0,3),('i',22,'m',3,'開智','和歌山','一関修紅','岩手',2,0,3),('i',22,'m',3,'聖隷クリストファー','静岡','安来','島根',2,1,3),('i',22,'m',2,'城東','徳島','開智','和歌山',0,2,3),('i',22,'m',2,'大分南','大分','習志野','千葉',0,2,3),('i',22,'m',2,'市立尼崎','兵庫','一関修紅','岩手',0,2,3),('i',22,'m',2,'佐賀学園','佐賀','山形中央','山形',0,2,3),('i',22,'m',2,'近江','滋賀','東海大札幌','北海道',2,1,3),('i',22,'m',2,'駿台学園','東京','慶應義塾','神奈川',2,0,3),('i',22,'m',2,'東北','宮城','県岐阜商','岐阜',2,0,3),('i',22,'m',2,'鎮西','熊本','西原','沖縄',2,0,3),('i',22,'m',2,'愛工大名電','愛知','東福岡','福岡',1,2,3),('i',22,'m',2,'弘前工','青森','松本国際','長野',0,2,3),('i',22,'m',2,'土浦日大','茨城','東山','京都',0,2,3),('i',22,'m',2,'東洋','東京','昇陽','大阪',0,2,3),('i',22,'m',2,'川内商工','鹿児島','日本航空','山梨',2,1,3),('i',22,'m',2,'安来','島根','作新学院','栃木',2,1,3),('i',22,'m',2,'坂出工','香川','聖隷クリストファー','静岡',0,2,3),('i',22,'m',2,'工大福井','福井','崇徳','広島',0,2,3),('i',22,'m',1,'大村工','長崎','愛工大名電','愛知',0,2,3),('i',22,'m',1,'相馬','福島','慶應義塾','神奈川',0,2,3),('i',22,'m',1,'西原','沖縄','松阪工','三重',2,1,3),('i',22,'m',1,'川内商工','鹿児島','高川学園','山口',2,1,3),('i',22,'m',1,'聖隷クリストファー','静岡','岡山東商','岡山',2,0,3),('i',23,'m',6,'東山','京都','駿台学園','東京',0,3,6),('i',23,'m',5,'東山','京都','福井工大福井','福井',2,1,6),('i',23,'m',5,'昇陽','大阪','駿台学園','東京',0,2,6),('i',23,'m',3,'東山','京都','金光学園','岡山',2,0,6),('i',23,'m',3,'佐賀商','佐賀','習志野','千葉',0,2,6),('i',23,'m',3,'鎮西','熊本','福大大濠','福岡',0,2,6),('i',23,'m',3,'松本国際','長野','駿台学園','東京',0,2,6),('i',23,'m',3,'福井工大福井','福井','正智深谷','埼玉',2,0,6),('i',23,'m',3,'聖隷クリストファー','静岡','東北','宮城',0,2,6),('i',23,'m',3,'高川学園','山口','川内商工','鹿児島',0,2,6),('i',23,'m',3,'土浦日大','茨城','昇陽','大阪',1,2,6),('i',23,'m',2,'雄物川','秋田','正智深谷','埼玉',0,2,6),('i',23,'m',2,'西原','沖縄','松本国際','長野',0,2,6),('i',23,'m',2,'佐賀商','佐賀','高岡第一','富山',2,1,6),('i',23,'m',2,'大村工','長崎','川内商工','鹿児島',1,2,6),('i',23,'m',2,'福大大濠','福岡','郡山北工','福島',2,1,6),('i',23,'m',2,'福井工大福井','福井','日本学園','東京',2,0,6),('i',23,'m',2,'開智','和歌山','駿台学園','東京',0,2,6),('i',23,'m',2,'東山','京都','新田','愛媛',2,0,6),('i',23,'m',2,'鎮西','熊本','高知','高知',2,1,6),('i',23,'m',2,'星城','愛知','習志野','千葉',1,2,6),('i',23,'m',2,'近江','滋賀','東北','宮城',0,2,6),('i',23,'m',2,'聖隷クリストファー','静岡','日南振徳','宮崎',2,0,6),('i',23,'m',2,'高松工芸','香川','高川学園','山口',0,2,6),('i',23,'m',2,'東京学館新潟','新潟','昇陽','大阪',0,2,6),('i',23,'m',2,'崇徳','広島','土浦日大','茨城',1,2,6),('i',23,'m',2,'弘前工','青森','金光学園','岡山',1,2,6),('i',23,'m',1,'松阪工','三重','星城','愛知',0,2,6),('i',23,'m',1,'日本学園','東京','鳥取中央育英','鳥取',2,0,6),('i',23,'m',1,'川崎橘','神奈川','開智','和歌山',1,2,6),('i',23,'m',1,'大垣日大','岐阜','新田','愛媛',1,2,6),('i',23,'m',1,'高知','高知','市立尼崎','兵庫',2,1,6),('i',23,'w',6,'下北沢成徳','東京','都市大塩尻','長野',3,0,7),('i',23,'w',5,'進徳女子','広島','下北沢成徳','東京',0,2,7),('i',23,'w',5,'都市大塩尻','長野','敬愛学園','千葉',2,0,7),('i',23,'w',3,'古川学園','宮城','敬愛学園','千葉',0,2,7),('i',23,'w',3,'文京学院大女','東京','都市大塩尻','長野',0,2,7),('i',23,'w',3,'就実','岡山','誠英','山口',2,0,7),('i',23,'w',3,'長岡商','新潟','進徳女子','広島',0,2,7),('i',23,'w',3,'鹿児島女子','鹿児島','国際滝井・国際','大阪',2,0,7),('i',23,'w',3,'京都橘','京都','三重','三重',0,2,7),('i',23,'w',3,'奈良文化','奈良','下北沢成徳','東京',1,2,7),('i',23,'w',3,'宮崎日大','宮崎','富士見','静岡',0,2,7),('i',23,'w',2,'帝京第三','山梨','就実','岡山',0,2,7),('i',23,'w',2,'奈良文化','奈良','郡山女大附','福島',2,0,7),('i',23,'w',2,'文京学院大女','東京','誠信','愛知',2,0,7),('i',23,'w',2,'宮崎日大','宮崎','春日部共栄','埼玉',2,0,7),('i',23,'w',2,'長岡商','新潟','西原','沖縄',2,0,7),('i',23,'w',2,'古川学園','宮城','福岡女学院','福岡',2,0,7),('i',23,'w',2,'下北沢成徳','東京','純心女','長崎',2,0,7),('i',23,'w',2,'誠英','山口','東九州龍谷','大分',2,0,7),('i',23,'w',2,'近江兄弟社','滋賀','都市大塩尻','長野',0,2,7),('i',23,'w',2,'横浜隼人','神奈川','富士見','静岡',1,2,7),('i',23,'w',2,'旭川実','北海道','京都橘','京都',0,2,7),('i',23,'w',2,'佐賀学園','佐賀','敬愛学園','千葉',0,2,7),('i',23,'w',2,'金蘭会','大阪','進徳女子','広島',1,2,7),('i',23,'w',2,'国際滝井・国際','大阪','城南','徳島',2,1,7),('i',23,'w',2,'國學院栃木','栃木','三重','三重',0,2,7),('i',23,'w',2,'川崎橘','神奈川','鹿児島女子','鹿児島',1,2,7),('i',23,'w',1,'岩美','鳥取','下北沢成徳','東京',0,2,7),('i',23,'w',1,'福岡女学院','福岡','青森西','青森',2,0,7),('i',23,'w',1,'東九州龍谷','大分','札幌山の手','北海道',2,0,7),('i',23,'w',1,'福井工大福井','福井','都市大塩尻','長野',1,2,7),('i',23,'w',1,'氷上','兵庫','富士見','静岡',1,2,7),('i',23,'w',1,'高松南','香川','進徳女子','広島',1,2,7),('i',23,'w',1,'富山第一','富山','京都橘','京都',0,2,7),('h',21,'m',3,'東山','京都','高松工芸','香川',0,1,16),('h',23,'w',2,'就実','岡山','新潟中央','新潟',0,1,4),('h',23,'w',1,'松山東雲','愛媛','富士見','静岡',1,0,4),('h',23,'w',1,'信愛女学院','熊本','近江兄弟社','滋賀',1,0,4),('h',23,'m',1,'都城工','宮崎','早稲田実','東京',0,1,5)),
v as (select case w.t when 'h' then 'haruko' else 'ih' end tourn, w.g gender, (2000+w.y)::smallint "year", (array['R1','R2','R3','QF','SF','F'])[w.r] rnd, an a_name, ap a_pref, bn b_name, bp b_pref, x::smallint a_sets, z::smallint b_sets, s.u src from w join s on s.i=w.si),
ins as (insert into public.jp_matches (tourn,gender,year,rnd,a_name,a_pref,b_name,b_pref,a_sets,b_sets,src)
select v.* from v where not exists (select 1 from public.jp_matches m where m.tourn=v.tourn and m.year=v.year and m.gender=v.gender and m.rnd=v.rnd and (
  regexp_replace(regexp_replace(regexp_replace(normalize(m.a_name,NFKC),'\s','','g'),'(高等学校|高校|高)$',''),'(工|商)業$','\1') in (regexp_replace(regexp_replace(regexp_replace(normalize(v.a_name,NFKC),'\s','','g'),'(高等学校|高校|高)$',''),'(工|商)業$','\1'),regexp_replace(regexp_replace(regexp_replace(normalize(v.b_name,NFKC),'\s','','g'),'(高等学校|高校|高)$',''),'(工|商)業$','\1')) or regexp_replace(regexp_replace(regexp_replace(normalize(m.b_name,NFKC),'\s','','g'),'(高等学校|高校|高)$',''),'(工|商)業$','\1') in (regexp_replace(regexp_replace(regexp_replace(normalize(v.a_name,NFKC),'\s','','g'),'(高等学校|高校|高)$',''),'(工|商)業$','\1'),regexp_replace(regexp_replace(regexp_replace(normalize(v.b_name,NFKC),'\s','','g'),'(高等学校|高校|高)$',''),'(工|商)業$','\1'))
  or coalesce(private.jp_sid(m.a_name,m.a_pref,m.gender),'-') in (private.jp_sid(v.a_name,v.a_pref,v.gender),private.jp_sid(v.b_name,v.b_pref,v.gender))
  or coalesce(private.jp_sid(m.b_name,m.b_pref,m.gender),'-') in (private.jp_sid(v.a_name,v.a_pref,v.gender),private.jp_sid(v.b_name,v.b_pref,v.gender))))
returning tourn,year,gender,rnd)
select tourn,year,gender,string_agg(rnd,' ') from ins group by 1,2,3;
-- 학교 사전 별칭(대진표에서 같은 학교로)
update jp_schools set aliases = aliases || array['福岡大附大濠'] where id = 'ohori' and not ('福岡大附大濠' = any(aliases));
update jp_schools set aliases = aliases || array['福井工大附福井'] where id = 'fukui-kodai' and not ('福井工大附福井' = any(aliases));
update jp_schools set aliases = aliases || array['進徳女'] where id = 'shintoku-joshi' and not ('進徳女' = any(aliases));
update jp_schools set aliases = aliases || array['鹿児島女'] where id = 'kagoshima-joshi' and not ('鹿児島女' = any(aliases));
refresh materialized view public.jp_nat_reps;

-- 2026-12-18 지난 전국 대회 결과 더 넣음: 국민스포츠대회 2016 · 2018 · 2019(1 · 2회전), 하루코 · 인터하이 2018 남녀 (rainbowsky2020.com), 하루코 2027 여자 대진표(JVA 조합표)
with s(i,u) as (values (0,'manual:https://rainbowsky2020.com/volley/harukodan2018'),(1,'manual:https://rainbowsky2020.com/volley/harukodan2018#score-fixed'),(2,'manual:https://rainbowsky2020.com/volley/harukojyo2018'),(3,'manual:https://rainbowsky2020.com/volley/honkokusyoa18'),(4,'manual:https://rainbowsky2020.com/volley/honkokusyob18'),(5,'manual:https://rainbowsky2020.com/volley/inhighdan18'),(6,'manual:https://rainbowsky2020.com/volley/inhighjyo18'),(7,'manual:https://rainbowsky2020.com/volley/kokusyoa19'),(8,'manual:https://rainbowsky2020.com/volley/kokusyob19')),
w(k,an,ap,bn,bp,n) as (values ('km19R1','静岡','静岡','奈良','奈良',207),('km19R1','神奈川','神奈川','北海道','北海道',027),('km19R1','東京','東京','愛媛','愛媛',207),('km19R1','岩手','岩手','広島','広島',027),('km19R1','埼玉','埼玉','岡山','岡山',027),('km19R1','青森','青森','山梨','山梨',027),('km19R1','福井','福井','茨城','茨城',127),('km19R1','香川','香川','宮崎','宮崎',027),('km19R2','長野','長野','静岡','静岡',207),('km19R2','北海道','北海道','長崎','長崎',027),('km19R2','大阪(清風高)','大阪','東京','東京',027),('km19R2','広島','広島','福岡','福岡',127),('km19R2','京都','京都','岡山','岡山',207),('km19R2','山梨','山梨','熊本(鎮西高)','熊本',127),('km19R2','愛知','愛知','茨城','茨城',027),('km19R2','宮崎','宮崎','宮城(東北高)','宮城',217),('kw19R1','長崎(九州文化学園高)','長崎','北海道','北海道',208),('kw19R1','奈良(奈良文化高)','奈良','岩手','岩手',218),('kw19R1','長野','長野','三重','三重',028),('kw19R1','山梨','山梨','愛媛','愛媛',218),('kw19R1','愛知(岡崎学園高)','愛知','栃木','栃木',128),('kw19R1','鹿児島','鹿児島','徳島','徳島',208),('kw19R1','茨城','茨城','富山(富山第一高)','富山',218),('kw19R1','広島','広島','秋田','秋田',208),('kw19R2','岡山','岡山','長崎(九州文化学園高)','長崎',218),('kw19R2','奈良(奈良文化高)','奈良','千葉(敬愛学園高)','千葉',218),('kw19R2','大阪(金蘭会高)','大阪','三重','三重',208),('kw19R2','山梨','山梨','大分(東九州龍谷高)','大分',128),('kw19R2','京都(京都橘高)','京都','栃木','栃木',208),('kw19R2','鹿児島','鹿児島','宮城(古川学園高)','宮城',208),('kw19R2','福岡','福岡','茨城','茨城',028),('kw19R2','広島','広島','東京(下北沢成徳高)','東京',028),('km18R1','高知','高知','長野(松本国際高)','長野',023),('km18R1','茨城','茨城','岐阜','岐阜',023),('km18R1','北海道','北海道','福井(福井工大福井高)','福井',023),('km18R1','長崎','長崎','広島','広島',123),('km18R1','山形','山形','新潟','新潟',213),('km18R1','山口(高川学園高)','山口','埼玉','埼玉',203),('km18R1','宮城','宮城','神奈川(市立橘高)','神奈川',203),('km18R1','愛媛','愛媛','福岡','福岡',023),('km18R2','兵庫','兵庫','長野(松本国際高)','長野',023),('km18R2','岐阜','岐阜','佐賀','佐賀',203),('km18R2','秋田(雄物川高)','秋田','福井(福井工大福井高)','福井',203),('km18R2','広島','広島','東京','東京',213),('km18R2','熊本','熊本','山形','山形',203),('km18R2','山口(高川学園高)','山口','大阪(大塚高)','大阪',213),('km18R2','静岡','静岡','宮城','宮城',203),('km18R2','福岡','福岡','京都','京都',123),('km18QF','長野(松本国際高)','長野','岐阜','岐阜',213),('km18QF','秋田(雄物川高)','秋田','広島','広島',123),('km18QF','熊本','熊本','山口(高川学園高)','山口',213),('km18QF','静岡','静岡','京都','京都',023),('km18SF','長野(松本国際高)','長野','広島','広島',233),('km18SF','熊本','熊本','京都','京都',033),('km183rd','長野(松本国際高)','長野','熊本','熊本',303),('km18F','広島','広島','京都','京都',033),('kw18R1','岡山','岡山','宮崎','宮崎',204),('kw18R1','秋田','秋田','愛媛','愛媛',214),('kw18R1','千葉(市立船橋高)','千葉','宮城(古川学園高)','宮城',214),('kw18R1','石川','石川','愛知(岡崎学園高)','愛知',024),('kw18R1','栃木(國學院栃木高)','栃木','奈良(奈良女子高)','奈良',124),('kw18R1','高知(高知中央高)','高知','福井(福井工大福井高)','福井',124),('kw18R1','山梨','山梨','長崎(九州文化学園高)','長崎',124),('kw18R1','広島','広島','新潟(長岡商業高)','新潟',204),('kw18R2','東京(下北沢成徳高)','東京','岡山','岡山',204),('kw18R2','秋田','秋田','北海道','北海道',024),('kw18R2','京都(京都橘高)','京都','千葉(市立船橋高)','千葉',024),('kw18R2','愛知(岡崎学園高)','愛知','鹿児島','鹿児島',024),('kw18R2','大分(東九州龍谷高)','大分','奈良(奈良女子高)','奈良',204),('kw18R2','福井(福井工大福井高)','福井','岩手','岩手',204),('kw18R2','静岡','静岡','長崎(九州文化学園高)','長崎',124),('kw18R2','広島','広島','大阪(金蘭会高)','大阪',024),('kw18QF','東京(下北沢成徳高)','東京','北海道','北海道',204),('kw18QF','千葉(市立船橋高)','千葉','鹿児島','鹿児島',204),('kw18QF','大分(東九州龍谷高)','大分','福井(福井工大福井高)','福井',204),('kw18QF','長崎(九州文化学園高)','長崎','大阪(金蘭会高)','大阪',024),('kw18SF','東京(下北沢成徳高)','東京','千葉(市立船橋高)','千葉',314),('kw18SF','大分(東九州龍谷高)','大分','大阪(金蘭会高)','大阪',134),('kw183rd','千葉(市立船橋高)','千葉','大分(東九州龍谷高)','大分',134),('kw18F','東京(下北沢成徳高)','東京','大阪(金蘭会高)','大阪',314),('hm18R1','愛工大名電','愛知','川内商工','鹿児島',200),('hm18R1','日本航空','山梨','山形中央','山形',200),('hm18R1','崇徳','広島','富山第一','富山',210),('hm18R1','洛南','京都','城東','徳島',200),('hm18R1','相馬','福島','別府鶴見丘','大分',120),('hm18R1','鳥取中央育英','鳥取','石川県工','石川',020),('hm18R1','大塚','大阪','科学大高','北海道',200),('hm18R1','大村工','長崎','弘前工','青森',200),('hm18R1','添上','奈良','静清','静岡',020),('hm18R1','新田','愛媛','北陸','福井',121),('hm18R1','創造学園','長野','前橋商','群馬',210),('hm18R1','東海大札幌','北海道','高川学園','山口',020),('hm18R1','弥栄','神奈川','都城工','宮崎',020),('hm18R1','水戸啓明','茨城','東福岡','福岡',200),('hm18R1','松阪工','三重','高知','高知',200),('hm18R1','高松工芸','香川','東洋','東京',020),('hm18R1','西原','沖縄','仙台商','宮城',120),('hm18R1','清風','大阪','不来方','岩手',200),('hm18R1','巻','新潟','足利工大附','栃木',020),('hm18R1','埼玉栄','埼玉','安来','島根',200),('hm18R2','駿台学園','東京','愛工大名電','愛知',120),('hm18R2','日本航空','山梨','崇徳','広島',120),('hm18R2','岡山東商','岡山','洛南','京都',020),('hm18R2','別府鶴見丘','大分','荏田','神奈川',020),('hm18R2','東亜学園','東京','石川県工','石川',200),('hm18R2','大塚','大阪','佐賀商','佐賀',200),('hm18R2','大村工','長崎','静清','静岡',200),('hm18R2','北陸','福井','習志野','千葉',200),('hm18R2','開智','和歌山','創造学園','長野',210),('hm18R2','高川学園','山口','都城工','宮崎',210),('hm18R2','市立尼崎','兵庫','水戸啓明','茨城',200),('hm18R2','松阪工','三重','雄物川','秋田',210),('hm18R2','近江','滋賀','東洋','東京',200),('hm18R2','仙台商','宮城','県岐阜商','岐阜',200),('hm18R2','清風','大阪','足利工大附','栃木',020),('hm18R2','埼玉栄','埼玉','鎮西','熊本',120),('hm18R3','愛工大名電','愛知','崇徳','広島',120),('hm18R3','洛南','京都','荏田','神奈川',200),('hm18R3','東亜学園','東京','大塚','大阪',210),('hm18R3','大村工','長崎','北陸','福井',020),('hm18R3','開智','和歌山','高川学園','山口',120),('hm18R3','市立尼崎','兵庫','松阪工','三重',200),('hm18R3','近江','滋賀','仙台商','宮城',200),('hm18R3','足利工大附','栃木','鎮西','熊本',020),('hm18QF','崇徳','広島','洛南','京都',020),('hm18QF','東亜学園','東京','北陸','福井',200),('hm18QF','高川学園','山口','市立尼崎','兵庫',200),('hm18QF','近江','滋賀','鎮西','熊本',020),('hm18SF','洛南','京都','東亜学園','東京',310),('hm18SF','高川学園','山口','鎮西','熊本',030),('hm18F','洛南','京都','鎮西','熊本',030),('hw18R1','京都橘','京都','札幌大谷','北海道',212),('hw18R1','益田清風','岐阜','聖和女学院','長崎',022),('hw18R1','松商学園','長野','大和南','神奈川',022),('hw18R1','誠修','福岡','青森西','青森',202),('hw18R1','奈良女','奈良','國學院栃木','栃木',202),('hw18R1','金蘭会','大阪','文京学院大女','東京',202),('hw18R1','米沢中央','山形','福井工大福井','福井',022),('hw18R1','都城商','宮崎','和歌山信愛','和歌山',202),('hw18R1','細田学園','埼玉','由利','秋田',122),('hw18R1','富士見','静岡','城南','徳島',212),('hw18R1','豊橋中央','愛知','近江','滋賀',202),('hw18R1','鹿児島南','鹿児島','古川学園','宮城',212),('hw18R1','伊勢原','神奈川','中越','新潟',122),('hw18R1','松山東雲','愛媛','進徳女','広島',022),('hw18R1','佐賀清和','佐賀','盛岡誠桜','岩手',122),('hw18R1','四天王寺','大阪','鎮西','熊本',212),('hw18R1','金沢商','石川','安来','島根',122),('hw18R1','郡山女大附','福島','高知南','高知',202),('hw18R1','三重','三重','柏井','千葉',022),('hw18R1','増穂商','山梨','氷上','兵庫',022),('hw18R2','下北沢成徳','東京','京都橘','京都',202),('hw18R2','聖和女学院','長崎','大和南','神奈川',212),('hw18R2','高松南','香川','誠修','福岡',022),('hw18R2','奈良女','奈良','岩美','鳥取',202),('hw18R2','西原','東京','金蘭会','大阪',022),('hw18R2','福井工大福井','福井','高崎商科大附','群馬',202),('hw18R2','都城商','宮崎','由利','秋田',022),('hw18R2','富士見','静岡','就実','岡山',022),('hw18R2','誠英','山口','豊橋中央','愛知',202),('hw18R2','鹿児島南','鹿児島','中越','新潟',202),('hw18R2','土浦日大','茨城','進徳女','広島',212),('hw18R2','盛岡誠桜','岩手','富山第一','富山',022),('hw18R2','八王子実践','東京','四天王寺','大阪',212),('hw18R2','安来','島根','大谷室蘭','北海道',122),('hw18R2','郡山女大附','福島','柏井','千葉',022),('hw18R2','氷上','兵庫','東九州龍谷','大分',022),('hw18R3','下北沢成徳','東京','聖和女学院','長崎',202),('hw18R3','誠修','福岡','奈良女','奈良',122),('hw18R3','金蘭会','大阪','福井工大福井','福井',202),('hw18R3','由利','秋田','就実','岡山',202),('hw18R3','誠英','山口','鹿児島南','鹿児島',212),('hw18R3','土浦日大','茨城','富山第一','富山',022),('hw18R3','八王子実践','東京','大谷室蘭','北海道',202),('hw18R3','柏井','千葉','東九州龍谷','大分',122),('hw18QF','下北沢成徳','東京','奈良女','奈良',202),('hw18QF','金蘭会','大阪','由利','秋田',202),('hw18QF','誠英','山口','富山第一','富山',202),('hw18QF','八王子実践','東京','東九州龍谷','大分',122),('hw18SF','下北沢成徳','東京','金蘭会','大阪',132),('hw18SF','誠英','山口','東九州龍谷','大分',232),('hw18F','金蘭会','大阪','東九州龍谷','大分',302),('im18R1','星城','愛知','大村工','長崎',205),('im18R1','習志野','千葉','福井工大福井','福井',205),('im18R1','東福岡','福岡','巻','新潟',205),('im18R1','岡山東商','岡山','都城工','宮崎',125),('im18R1','雄物川','秋田','鹿児島工','鹿児島',205),('im18R1','市船橋','千葉','埼玉栄','埼玉',025),('im18R1','駿台学園','東京','社','兵庫',205),('im18R1','佐賀学園','佐賀','東海大札幌','北海道',025),('im18R1','土浦日大','茨城','川崎橘','神奈川',025),('im18R1','前橋商','群馬','松本国際','長野',025),('im18R2','鎮西','熊本','星城','愛知',215),('im18R2','鳥取中央育英','鳥取','日本航空','山梨',025),('im18R2','大塚','大阪','習志野','千葉',025),('im18R2','東福岡','福岡','とわの森三愛','北海道',205),('im18R2','近江','滋賀','都城工','宮崎',125),('im18R2','福島商','福島','市尼崎','兵庫',025),('im18R2','東亜学園','東京','山形南','山形',205),('im18R2','雄物川','秋田','高川学園','山口',125),('im18R2','開智','和歌山','埼玉栄','埼玉',025),('im18R2','高岡第一','富山','清風','大阪',025),('im18R2','西原','沖縄','聖隷クリストファー','静岡',215),('im18R2','駿台学園','東京','仙台商','宮城',205),('im18R2','新田','愛媛','東海大札幌','北海道',205),('im18R2','川崎橘','神奈川','愛工大名電','愛知',025),('im18R2','高知','高知','崇徳','広島',025),('im18R2','松本国際','長野','洛南','京都',125),('im18R3','鎮西','熊本','日本航空','山梨',205),('im18R3','習志野','千葉','東福岡','福岡',125),('im18R3','都城工','宮崎','市尼崎','兵庫',025),('im18R3','東亜学園','東京','高川学園','山口',025),('im18R3','埼玉栄','埼玉','清風','大阪',025),('im18R3','西原','沖縄','駿台学園','東京',025),('im18R3','新田','愛媛','愛工大名電','愛知',025),('im18R3','崇徳','広島','洛南','京都',025),('im18QF','鎮西','熊本','東福岡','福岡',215),('im18QF','市尼崎','兵庫','高川学園','山口',215),('im18QF','清風','大阪','駿台学園','東京',025),('im18QF','愛工大名電','愛知','洛南','京都',025),('im18SF','鎮西','熊本','市尼崎','兵庫',125),('im18SF','駿台学園','東京','洛南','京都',125),('im18F','市尼崎','兵庫','洛南','京都',325),('iw18R1','氷上','兵庫','市立船橋','千葉',026),('iw18R1','松山東雲','愛媛','細田学園','埼玉',216),('iw18R1','福井工大福井','福井','佐賀清和','佐賀',126),('iw18R1','國學院栃木','栃木','九州文化','長崎',026),('iw18R1','高田','岩手','古川学園','宮城',026),('iw18R1','日本航空','山梨','鎮西','熊本',126),('iw18R1','宮崎日大','宮崎','鹿児島南','鹿児島',026),('iw18R1','京都橘','京都','誠信','愛知',206),('iw18R1','春日部共栄','埼玉','富山第一','富山',216),('iw18R1','市立沼田','広島','八王子実践','東京',026),('iw18R2','東九州龍谷','大分','市立船橋','千葉',216),('iw18R2','大阪国際滝井','大阪','長岡商','新潟',206),('iw18R2','山形市商','山形','松山東雲','愛媛',026),('iw18R2','佐賀清和','佐賀','青森西','青森',206),('iw18R2','津商','三重','九州文化','長崎',026),('iw18R2','近江兄弟社','滋賀','金沢商','石川',206),('iw18R2','誠修','福岡','岡崎学園','愛知',126),('iw18R2','古川学園','宮城','下北沢成徳','東京',026),('iw18R2','誠英','山口','鎮西','熊本',026),('iw18R2','高知中央','高知','三重','三重',026),('iw18R2','川崎橘','神奈川','西邑楽','群馬',126),('iw18R2','鹿児島南','鹿児島','敬愛学園','千葉',206),('iw18R2','高松南','香川','京都橘','京都',026),('iw18R2','春日部共栄','埼玉','日ノ本学園','兵庫',026),('iw18R2','就実','岡山','札幌大谷','北海道',206),('iw18R2','八王子実践','東京','金蘭会','大阪',026),('iw18R3','東九州龍谷','大分','大阪国際滝井','大阪',206),('iw18R3','松山東雲','愛媛','佐賀清和','佐賀',026),('iw18R3','九州文化','長崎','近江兄弟社','滋賀',206),('iw18R3','岡崎学園','愛知','下北沢成徳','東京',026),('iw18R3','鎮西','熊本','三重','三重',206),('iw18R3','西邑楽','群馬','鹿児島南','鹿児島',026),('iw18R3','京都橘','京都','日ノ本学園','兵庫',206),('iw18R3','就実','岡山','金蘭会','大阪',026),('iw18QF','東九州龍谷','大分','佐賀清和','佐賀',206),('iw18QF','九州文化','長崎','下北沢成徳','東京',026),('iw18QF','鎮西','熊本','鹿児島南','鹿児島',126),('iw18QF','京都橘','京都','金蘭会','大阪',026),('iw18SF','東九州龍谷','大分','下北沢成徳','東京',026),('iw18SF','鹿児島南','鹿児島','金蘭会','大阪',026),('iw18F','下北沢成徳','東京','金蘭会','大阪',306))
insert into public.jp_matches (tourn,gender,year,rnd,a_name,a_pref,b_name,b_pref,a_sets,b_sets,src)
select case left(k,1) when 'k' then 'kokutai' when 'h' then 'haruko' else 'ih' end, substr(k,2,1), (2000+substr(k,3,2)::int)::smallint, substr(k,5), an,ap,bn,bp, (n/100)::smallint, (n/10%10)::smallint, s.u from w join s on s.i=w.n%10
returning tourn,year,gender,rnd;
insert into public.jp_matches (tourn,gender,year,rnd,a_name,a_pref,b_name,b_pref,a_sets,b_sets,src) values
('kokutai','m',2016,'R1','岡山','岡山','北海道','北海道',2,0,'manual:https://rainbowsky2020.com/volley/kokutaisyou1'),
('kokutai','m',2016,'R1','秋田','秋田','三重','三重',0,2,'manual:https://rainbowsky2020.com/volley/kokutaisyou1'),
('kokutai','m',2016,'R1','岩手','岩手','沖縄','沖縄',1,2,'manual:https://rainbowsky2020.com/volley/kokutaisyou1'),
('kokutai','m',2016,'R1','茨城','茨城','香川','香川',1,2,'manual:https://rainbowsky2020.com/volley/kokutaisyou1'),
('kokutai','m',2016,'R1','大阪(大塚高)','大阪','神奈川','神奈川',2,0,'manual:https://rainbowsky2020.com/volley/kokutaisyou1'),
('kokutai','m',2016,'R1','新潟','新潟','宮城','宮城',1,2,'manual:https://rainbowsky2020.com/volley/kokutaisyou1'),
('kokutai','m',2016,'R1','兵庫(市立尼崎高)','兵庫','高知','高知',2,0,'manual:https://rainbowsky2020.com/volley/kokutaisyou1'),
('kokutai','m',2016,'R1','山梨','山梨','青森','青森',0,2,'manual:https://rainbowsky2020.com/volley/kokutaisyou1'),
('kokutai','w',2016,'R1','北海道','北海道','高知(高知中央高)','高知',2,0,'manual:https://rainbowsky2020.com/volley/kokutaisyou1'),
('kokutai','w',2016,'R1','福井(福井工大福井高)','福井','福岡','福岡',2,0,'manual:https://rainbowsky2020.com/volley/kokutaisyou1'),
('kokutai','w',2016,'R1','神奈川','神奈川','岩手(盛岡誠桜高)','岩手',0,2,'manual:https://rainbowsky2020.com/volley/kokutaisyou1'),
('kokutai','w',2016,'R1','静岡','静岡','山口(誠英高)','山口',0,2,'manual:https://rainbowsky2020.com/volley/kokutaisyou1'),
('kokutai','w',2016,'R1','富山','富山','山形','山形',2,1,'manual:https://rainbowsky2020.com/volley/kokutaisyou1'),
('kokutai','w',2016,'R1','山梨','山梨','鹿児島(鹿児島女子高)','鹿児島',1,2,'manual:https://rainbowsky2020.com/volley/kokutaisyou1'),
('kokutai','w',2016,'R1','兵庫(氷上高)','兵庫','愛知','愛知',2,0,'manual:https://rainbowsky2020.com/volley/kokutaisyou1'),
('kokutai','w',2016,'R1','秋田','秋田','千葉(敬愛学園高)','千葉',0,2,'manual:https://rainbowsky2020.com/volley/kokutaisyou1'),
('kokutai','m',2016,'R2','東京','東京','岡山','岡山',2,0,'manual:https://rainbowsky2020.com/volley/kokutaisyonen2'),
('kokutai','m',2016,'R2','三重','三重','長崎','長崎',1,2,'manual:https://rainbowsky2020.com/volley/kokutaisyonen2'),
('kokutai','m',2016,'R2','長野(創造学園高)','長野','沖縄','沖縄',2,0,'manual:https://rainbowsky2020.com/volley/kokutaisyonen2'),
('kokutai','m',2016,'R2','香川','香川','京都','京都',0,2,'manual:https://rainbowsky2020.com/volley/kokutaisyonen2'),
('kokutai','m',2016,'R2','大阪(大塚高)','大阪','福岡','福岡',2,1,'manual:https://rainbowsky2020.com/volley/kokutaisyonen2'),
('kokutai','m',2016,'R2','山口(高川学園高)','山口','宮城','宮城',2,0,'manual:https://rainbowsky2020.com/volley/kokutaisyonen2'),
('kokutai','m',2016,'R2','兵庫(市立尼崎高)','兵庫','熊本(鎮西高)','熊本',0,2,'manual:https://rainbowsky2020.com/volley/kokutaisyonen2'),
('kokutai','m',2016,'R2','愛知','愛知','青森','青森',2,0,'manual:https://rainbowsky2020.com/volley/kokutaisyonen2'),
('kokutai','w',2016,'R2','東京(下北沢成徳高)','東京','北海道','北海道',2,1,'manual:https://rainbowsky2020.com/volley/kokutaisyonen2'),
('kokutai','w',2016,'R2','福井(福井工大福井高)','福井','宮城(古川学園高)','宮城',2,1,'manual:https://rainbowsky2020.com/volley/kokutaisyonen2'),
('kokutai','w',2016,'R2','京都(京都橘高)','京都','岩手(盛岡誠桜高)','岩手',0,2,'manual:https://rainbowsky2020.com/volley/kokutaisyonen2'),
('kokutai','w',2016,'R2','山口(誠英高)','山口','大分(東九州龍谷高)','大分',2,0,'manual:https://rainbowsky2020.com/volley/kokutaisyonen2'),
('kokutai','w',2016,'R2','富山','富山','大阪(金蘭会高)','大阪',0,2,'manual:https://rainbowsky2020.com/volley/kokutaisyonen2'),
('kokutai','w',2016,'R2','徳島','徳島','鹿児島(鹿児島女子高)','鹿児島',0,2,'manual:https://rainbowsky2020.com/volley/kokutaisyonen2'),
('kokutai','w',2016,'R2','兵庫(氷上高)','兵庫','長崎(九州文化学園高)','長崎',1,2,'manual:https://rainbowsky2020.com/volley/kokutaisyonen2'),
('kokutai','w',2016,'R2','岡山','岡山','千葉(敬愛学園高)','千葉',2,1,'manual:https://rainbowsky2020.com/volley/kokutaisyonen2'),
('kokutai','m',2016,'QF','東京','東京','長崎','長崎',2,0,'manual:https://rainbowsky2020.com/volley/kokutaisyounen3'),
('kokutai','m',2016,'QF','長野(創造学園高)','長野','京都','京都',2,0,'manual:https://rainbowsky2020.com/volley/kokutaisyounen3'),
('kokutai','m',2016,'QF','山口(高川学園高)','山口','大阪(大塚高)','大阪',0,2,'manual:https://rainbowsky2020.com/volley/kokutaisyounen3'),
('kokutai','m',2016,'QF','愛知','愛知','熊本(鎮西高)','熊本',2,0,'manual:https://rainbowsky2020.com/volley/kokutaisyounen3'),
('kokutai','m',2016,'SF','東京','東京','長野(創造学園高)','長野',3,0,'manual:https://rainbowsky2020.com/volley/kokutaisyounen3'),
('kokutai','m',2016,'SF','大阪(大塚高)','大阪','愛知(星城高)','愛知',0,3,'manual:https://rainbowsky2020.com/volley/kokutaisyounen3'),
('kokutai','w',2016,'QF','東京(下北沢成徳高)','東京','福井(福井工大福井高)','福井',2,0,'manual:https://rainbowsky2020.com/volley/kokutaisyounen3'),
('kokutai','w',2016,'QF','岩手(盛岡誠桜高)','岩手','山口(誠英高)','山口',0,2,'manual:https://rainbowsky2020.com/volley/kokutaisyounen3'),
('kokutai','w',2016,'QF','鹿児島(鹿児島女子高)','鹿児島','大阪(金蘭会高)','大阪',0,2,'manual:https://rainbowsky2020.com/volley/kokutaisyounen3'),
('kokutai','w',2016,'QF','岡山','岡山','長崎(九州文化学園高)','長崎',2,0,'manual:https://rainbowsky2020.com/volley/kokutaisyounen3'),
('kokutai','w',2016,'SF','東京(下北沢成徳高)','東京','山口(誠英高)','山口',3,1,'manual:https://rainbowsky2020.com/volley/kokutaisyounen3'),
('kokutai','w',2016,'SF','大阪(金蘭会高)','大阪','岡山','岡山',3,0,'manual:https://rainbowsky2020.com/volley/kokutaisyounen3'),
('kokutai','m',2016,'F','東京','東京','愛知','愛知',3,0,'manual:https://rainbowsky2020.com/volley/kokutaisyounen4'),
('kokutai','m',2016,'3rd','長野(創造学園高)','長野','大阪(大塚高)','大阪',3,0,'manual:https://rainbowsky2020.com/volley/kokutaisyounen4'),
('kokutai','w',2016,'F','東京(下北沢成徳高)','東京','大阪(金蘭会高)','大阪',0,3,'manual:https://rainbowsky2020.com/volley/kokutaisyounen4'),
('kokutai','w',2016,'3rd','山口(誠英高)','山口','岡山','岡山',3,1,'manual:https://rainbowsky2020.com/volley/kokutaisyounen4')
returning gender,rnd;
update jp_schools set aliases = aliases || '{市船橋}' where id='ichifuna' and not '市船橋'=any(aliases);
update jp_schools set aliases = aliases || '{九州文化}' where id='kyushu-bunka' and not '九州文化'=any(aliases);
update jp_schools set aliases = aliases || '{科学大高}' where id='hokkaido-kagakudai' and not '科学大高'=any(aliases);
update jp_schools set aliases = aliases || '{岡崎学園}' where id='jinkan-okazaki' and not '岡崎学園'=any(aliases);
update jp_schools set aliases = aliases || '{石川県工}' where id='ishikawa-kogyo' and not '石川県工'=any(aliases);
update jp_schools set gender='mw' where id='seishu-fukuoka';
insert into public.jp_draw (tourn,gender,year,slot,seq,name,pref,src)
select 'haruko','w',2027,slot,seq,name,pref,'manual:koko-volley.com/blog-entry-827 + JVA kumiawase (79tournament3.pdf)' from (values
(1,1,'金蘭会','大阪'),(2,1,'城南','徳島'),(2,2,'共栄学園','東京'),(3,1,'西彼杵','長崎'),(3,2,'米沢中央','山形'),(4,1,'安来','島根'),(4,2,'岐阜第一','岐阜'),(5,1,'東海大甲府','山梨'),(6,1,'金沢商','石川'),(6,2,'札幌山の手','北海道'),(7,1,'熊本信愛女','熊本'),(7,2,'八幡商','滋賀'),(8,1,'健大高崎','群馬'),(9,1,'下北沢成徳','東京'),(10,1,'岩美','鳥取'),(10,2,'鹿島','佐賀'),(11,1,'福井工大福井','福井'),(11,2,'古川学園','宮城'),(12,1,'東海大相模','神奈川'),(13,1,'秋田令和','秋田'),(13,2,'京都橘','京都'),(14,1,'高松南','香川'),(14,2,'福工大城東','福岡'),(15,1,'細田学園','埼玉'),(15,2,'三重','三重'),(16,1,'就実','岡山'),
(17,1,'東九州龍谷','大分'),(18,1,'旭川実','北海道'),(18,2,'八王子実践','東京'),(19,1,'奈良女','奈良'),(19,2,'豊橋中央','愛知'),(20,1,'進徳女','広島'),(20,2,'都市大塩尻','長野'),(21,1,'真岡女','栃木'),(22,1,'日南学園','宮崎'),(22,2,'郡山女大附','福島'),(23,1,'長岡商','新潟'),(23,2,'松山東雲','愛媛'),(24,1,'神戸常盤女','兵庫'),(25,1,'西原','沖縄'),(26,1,'敬愛学園','千葉'),(26,2,'富山第一','富山'),(27,1,'下山学園','青森'),(27,2,'大阪国際','大阪'),(28,1,'土浦日大','茨城'),(29,1,'鹿児島城西','鹿児島'),(29,2,'誠英','山口'),(30,1,'盛岡誠桜','岩手'),(30,2,'富士見','静岡'),(31,1,'開智','和歌山'),(31,2,'高知中央','高知'),(32,1,'横浜隼人','神奈川')) v(slot,seq,name,pref);
refresh materialized view public.jp_rank;
refresh materialized view public.jp_nat_reps;

-- 2026-12-18 일본 고교 영상: 「2014年IH …予選」 = 인터하이, 지역 대회(東北高等学校選手権 등)는 하루코 아님(block),
-- 현 예선(yosen)인데 학교 현이 둘 이상(제목에 현 대회 말이 없거나 제목 현도 여럿) = 전국 대회 조별 리그(group). 학교 현이 하나면 그대로(東京学館 처럼 이름에 다른 현)
CREATE OR REPLACE FUNCTION private.jp_video_prenat()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare n text; g text; sp int; tp int; lw boolean;
begin
  if tg_op = 'INSERT' and (new.title ~ '同時視聴|生観戦|リアクション|ウォッチパーティ|吹奏楽' or (coalesce(new.ch, '') ~* 'beequick|ビークイック' and new.title ~* 'live|ライブ')) then
    return null;
  end if;
  if coalesce(array_length(new.schools, 1), 0) > 0 then
    select array_agg(coalesce((select s2.id from public.jp_schools s2 where s1.id is not null and s2.name_ja = s1.name_ja and s2.id <> s1.id
                                 and position(s2.pref in new.title) > 0 and position(s1.pref in new.title) = 0 limit 1), u.sid) order by u.ord)
      into new.schools
      from unnest(new.schools) with ordinality u(sid, ord) left join public.jp_schools s1 on s1.id = u.sid;
  end if;
  if new.gender is null and coalesce(array_length(new.schools, 1), 0) > 0 then
    select case when bool_or(s.gender = 'w') and not bool_or(s.gender = 'm') then 'w' when bool_or(s.gender = 'm') and not bool_or(s.gender = 'w') then 'm' end
      into g from public.jp_schools s where s.id = any (new.schools);
    new.gender := g;
  end if;
  if new.rnd ~ '(^|:)F($|:)' and new.title ~ '決勝トーナメント' and new.title !~ '決勝(?!トーナメント)' then
    n := substring(translate(new.title, '１２３４５一二三四五', '1234512345') from '決勝トーナメント[\s_]*([1-5])回戦');
    new.rnd := nullif(array_to_string(array_remove(array_replace(string_to_array(new.rnd, ':'), 'F', case when n is null then '' else 'R' || n end), ''), ':'), '');
  end if;
  if new.tourn is null and new.title ~ '20[0-3][0-9]年\s*IH' and new.title ~ 'バレー' then
    new.tourn := 'ih';
  end if;
  if new.tourn = 'haruko' and new.title ~ '(東北|関東|近畿|九州|北信越|東海|中国|四国)(高等学校|高校)(選手権|総体|大会)' and new.title !~ '春高|春の高校' then
    new.tourn := 'block';
  end if;
  if new.tourn in ('haruko', 'ih') and not ('yosen' = any (string_to_array(coalesce(new.rnd, ''), ':')))
     and (new.title ~ '代表決定'
          or (new.year is not null and now() < make_date(new.year, case when new.tourn = 'haruko' then 1 else 7 end, case when new.tourn = 'haruko' then 3 else 20 end))) then
    if new.title ~ '代表決定' then
      new.rnd := case when new.title ~ '準々決勝' then 'QF' when new.title ~ '準決勝' then 'SF' when new.title ~ '[1-5一二三四五]回戦' then null else 'F' end;
    end if;
    new.rnd := array_to_string(array_remove(array['yosen'] || string_to_array(coalesce(new.rnd, ''), ':'), ''), ':');
  end if;
  if new.tourn in ('haruko', 'ih') and 'yosen' = any (string_to_array(coalesce(new.rnd, ''), ':')) then
    sp := (select count(distinct s.pref) from public.jp_schools s where s.id = any (new.schools));
    tp := (select count(distinct s.pref) from public.jp_schools s where position(s.pref in replace(new.title, '東京都', '東京')) > 0);
    lw := new.title ~ '(県|都|府|道)(大会|予選|代表|男子|女子|決勝|準決勝|準々決勝)|代表決定|北海道大会';
  end if;
  if new.tourn in ('haruko', 'ih') and 'yosen' = any (string_to_array(coalesce(new.rnd, ''), ':'))
     and ((sp > 1 and (not lw or tp > 1)) or (sp = 0 and tp > 1 and not lw)) then
    new.rnd := nullif(array_to_string(array_remove(string_to_array(new.rnd, ':'), 'yosen'), ':'), '');
    if new.rnd is null and new.title ~ '予選|グループ|リーグ' then new.rnd := 'group'; end if;
  end if;
  return new;
end $function$;

-- 2026-12-18 포지션은 주장(관리자)만 정함: 설정(update_my_profile)에서 pos · pos_more 안 바꿈. 부원 고치기(players 쓰기 = is_coach)만
CREATE OR REPLACE FUNCTION public.update_my_profile(info jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  pid uuid := private.my_player_id();
  v_height numeric := nullif(info->>'height', '')::numeric;
  v_weight numeric := nullif(info->>'weight', '')::numeric;
  v_exp numeric := nullif(info->>'exp', '')::numeric;
  v_wexp text := nullif(info->>'weight_exp', '');
  v_ny smallint := nullif(info->>'club_year', '')::smallint;
begin
  if pid is null or private.my_role() not in ('player', 'coach') then raise exception '권한이 없어요' using errcode = '42501'; end if;
  if v_height is not null and (v_height < 140 or v_height > 220) then raise exception '키를 확인해 주세요' using errcode = '23514'; end if;
  if v_weight is not null and (v_weight < 40 or v_weight > 150) then raise exception '몸무게를 확인해 주세요' using errcode = '23514'; end if;
  if v_exp is not null and (v_exp < 0 or v_exp > 20) then raise exception '배구 경력을 확인해 주세요' using errcode = '23514'; end if;
  if v_wexp is not null and v_wexp not in ('none', 'machine', 'free', 'oly') then raise exception '웨이트 경험을 골라 주세요' using errcode = '23514'; end if;
  if v_ny is not null and (v_ny < 1 or v_ny > 10) then raise exception '년차는 1–10으로 입력해 주세요' using errcode = '23514'; end if;
  -- 포지션(pos · pos_more)은 주장(관리자)만 부원 고치기에서 정함 → 여기선 안 바꿈
  update public.players set club_year = v_ny, exp = v_exp, weight_exp = coalesce(v_wexp, weight_exp), height = null, weight = null where id = pid;
  insert into public.player_private (player_id, height, weight, updated_at) values (pid, v_height, v_weight, now())
    on conflict (player_id) do update set height = excluded.height, weight = excluded.weight, updated_at = now();
end $function$;

-- 2026-12-19: 불참 사유 '휴식'(rest) — 필참 아닌 교류전 · 팀 행사 · 교내 대회 투표만(정규 훈련 absences엔 없음)
alter table public.event_votes drop constraint event_votes_reason_check;
alter table public.event_votes add constraint event_votes_reason_check check (reason is null or reason = any (array['class','exam','sick','personal','etc','rest']));
alter table public.cup_avail drop constraint cup_avail_reason_check;
alter table public.cup_avail add constraint cup_avail_reason_check check (reason is null or reason = any (array['class','exam','sick','personal','etc','rest']));
-- 2026-12-20 마감 지난 미응답 [확인]을 운영진(attend) 모두 같이: 일정 키 + 그때 미응답 수
create table if not exists public.vote_nr_seen (
  team_id text not null default private.my_team() references public.teams(id),
  key text not null check (char_length(key) between 1 and 80),
  n integer not null default 0,
  seen_by uuid default auth.uid(),
  seen_at timestamptz not null default now(),
  primary key (team_id, key)
);
alter table public.vote_nr_seen enable row level security;
create policy "team scope" on public.vote_nr_seen as restrictive for all to authenticated using (team_id = (select private.my_team())) with check (team_id = (select private.my_team()));
create policy "nr read" on public.vote_nr_seen for select to authenticated using (private.can('attend'));
create policy "nr add" on public.vote_nr_seen for insert to authenticated with check (private.can('attend'));
create policy "nr edit" on public.vote_nr_seen for update to authenticated using (private.can('attend')) with check (private.can('attend'));
create trigger keep_deleted before delete on public.vote_nr_seen for each row execute function private.keep_deleted();
grant select, insert, update on public.vote_nr_seen to authenticated;
CREATE OR REPLACE FUNCTION private.take_snapshot()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare t text; k integer := 0;
begin
  foreach t in array array['teams','profiles','players','player_private','player_contacts','player_sids','health','tests','pain_checks','lift_sets','logs','day_picks','program_edits',
    'events','terms','team_off','practice_times','practice_plans','friendlies','event_votes','entries','lineups','absences','open_sessions','open_votes','guest_votes',
    'notices','videos','training_notes','cups','cup_teams','cup_matches','cup_avail','cup_photos','scout_matches','scout_events','scout_points','live_games','live_rallies','scout_reports',
    'settle_trips','settle_items','vote_late','vote_comments','vote_nr_seen'] loop
    if to_regclass('public.' || t) is null then continue; end if;
    execute format('insert into private.snapshots (tbl, n, data) select %L, count(*), coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from public.%I x', t, t);
    k := k + 1;
  end loop;
  delete from private.snapshots where taken_at < now() - interval '15 days';
  delete from private.trash where deleted_at < now() - interval '60 days';
  delete from public.client_errors where at < now() - interval '60 days';
  return k;
end $function$;
-- 1년차 전력분석 기본: 1 · 2월은 2년차까지(1/1 년차 +1, 새 1년차는 3월)
CREATE OR REPLACE FUNCTION private.can(perm text)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select coalesce((
    select case
      when p.role = 'coach' then true
      when p.role <> 'player' then false
      when perm = 'schedule' then pl.titles && array['vice']
      when perm = 'notice' then pl.titles && array['vice', 'treasurer']
      when perm = 'roster' then pl.titles && array['vice', 'treasurer']
      when perm = 'sid' then pl.titles && array['vice']
      when perm = 'training' then pl.titles && array['trainer']
      when perm = 'practice' then pl.titles && array['ops']
      when perm = 'attend' then pl.titles && array['ops', 'vice']
      when perm = 'analysis' then pl.titles && array['analyst'] or ((pl.club_year = 1 or (pl.club_year = 2 and extract(month from now() at time zone 'Asia/Seoul') <= 2)) and not pl.analyst_off and not coalesce(pl.alumni, false))
      when perm = 'video' then pl.titles && array['vice', 'media']
      when perm = 'money' then pl.titles && array['vice', 'treasurer']
      else false end
    from public.profiles p left join public.players pl on pl.id = p.player_id
    where p.id = auth.uid()), false)
$function$;
-- 정규 훈련 마감: 그 날이 마감 뒤에 생기면(빨간 날 그날 시간 · 대회 전 필참 대회를 늦게 올림) 만든 뒤 24시간과 시작 중 빠른 때
CREATE OR REPLACE FUNCTION private.vote_due(d date, sid uuid DEFAULT NULL::uuid)
 RETURNS timestamp with time zone
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  with w as (select ((d - (extract(isodow from d)::int - 1))::timestamp at time zone 'Asia/Seoul') as due),
  pt as (select x.created_at, x.start_time from public.practice_times x where x.key = d::text and x.team_id = private.my_team()),
  mk as (select greatest((select created_at from pt),
    (select max(e.created_at) from public.events e where e.team_id = private.my_team() and e.kind in ('major', 'minor')
      and d between e.start_date - 7 * coalesce(e.must_weeks, 2) and e.end_date)) as t)
  select case when sid is null then
    case when mk.t is null or mk.t < w.due then w.due
      else least(mk.t + interval '24 hours',
        (d + coalesce((select case when start_time::text ~ '^\d{1,2}:\d{2}' then substring(start_time::text from '^\d{1,2}:\d{2}')::time end from pt), time '18:00'))::timestamp at time zone 'Asia/Seoul') end
  else coalesce((
    select case when o.joint or o.created_at < w.due then w.due
      else least(o.created_at + interval '24 hours',
        (o.date + case when o.start_time ~ '^\d{1,2}:\d{2}' then substring(o.start_time from '^\d{1,2}:\d{2}')::time else time '23:59' end)::timestamp at time zone 'Asia/Seoul') end
    from public.open_sessions o where o.id = sid), w.due) end
  from w, mk
$function$;

-- 2026-12-20 사용자: 없앤 부상 · 통증 기능의 옛 데이터 지움(동의 · 개인 조정 custom은 남김). logs · pain_checks는 이미 비어 있음
update public.health set pain = '{}'::jsonb, injuries = '[]'::jsonb, rehab = '[]'::jsonb, ankle_l = 0, ankle_r = 0, ankle_last = null, knee_injury = false, note = null
where pain <> '{}'::jsonb or injuries <> '[]'::jsonb or rehab <> '[]'::jsonb or ankle_l <> 0 or ankle_r <> 0 or ankle_last is not null or knee_injury or note is not null;

-- 2026-12-20 방학 남녀 합동 자율 훈련 시작일(학기마다, 그 학기 뒤 방학). null = 종강 다음 날부터
alter table public.terms add column if not exists joint_from date;
create or replace function public.joint_ensure(ds date[])
returns setof public.open_sessions
language plpgsql security definer set search_path = '' as $$
declare t text := private.my_team();
begin
  if t is null or not private.is_member() or coalesce(array_length(ds, 1), 0) > 60 then return; end if;
  return query
  insert into public.open_sessions (team_id, date, start_time, end_time, joint, canceled, created_by)
  select t, d, coalesce(o.start_time, '18:00'), coalesce(o.end_time, '21:00'), true, coalesce(o.canceled, false), auth.uid()
  from unnest(ds) as d
  left join lateral (select x.start_time, x.end_time, x.canceled from public.open_sessions x where x.joint and x.date = d and x.team_id <> t limit 1) o on true
  where extract(isodow from d) in (1, 3, 4, 5) and d between (now() at time zone 'Asia/Seoul')::date - 1 and (now() at time zone 'Asia/Seoul')::date + 70
    and not exists (select 1 from public.terms tm where tm.joint_from is not null and d < tm.joint_from and tm.joint_from - d <= 100)
  on conflict (team_id, date) where joint do nothing
  returning *;
end $$;
-- 2026 겨울: 주장 연락으로 1월 둘째 주(2027-01-11)부터. 그 전에 생긴 합동 줄은 취소(삭제 X)
update public.terms set joint_from = '2027-01-11', updated_at = now() where id = '2026-2';
update public.open_sessions set canceled = true where joint and not canceled and date > '2026-12-21' and date < '2027-01-11';

-- 2026-12-20 자율 훈련 장소 기본값(정규 · 자율 훈련 기본 장소 71동(구체육관) B코트)
alter table public.open_sessions alter column place set default '71동(구체육관) B코트';

-- 2026-12-20 자율 훈련 기본 시간 18:00–21:00: 합동 자율 훈련 자동 생성 끝 21:00(joint_ensure의 '22:00' → '21:00'), 이미 만든 줄(취소된 것 포함)도 18:00–22:00이면 21:00으로
-- (joint_ensure는 위 2026-12-20 joint_from 블록에서 바로 고침)
update public.open_sessions set end_time = '21:00' where joint and date >= '2026-12-21' and start_time = '18:00' and end_time = '22:00';

-- 2026-12-20 노션 '훈련 시간' 끝 시각(앱이 정규 · 자율 훈련 시간을 노션 시간으로 맞춤)
alter table public.practice_plans add column if not exists end_time text;

-- 2026-12-23 자율 훈련 투표 마감 설정(open_sessions.vote_due, 비우면 예전 규칙 그대로) · 합동은 두 팀 같이(joint_due)
alter table public.open_sessions add column if not exists vote_due timestamptz;
create or replace function private.vote_due(d date, sid uuid default null) returns timestamptz
language sql stable security definer set search_path = '' as $$
  with w as (select ((d - (extract(isodow from d)::int - 1))::timestamp at time zone 'Asia/Seoul') as due),
  pt as (select x.created_at, x.start_time from public.practice_times x where x.key = d::text and x.team_id = private.my_team()),
  mk as (select greatest((select created_at from pt),
    (select max(e.created_at) from public.events e where e.team_id = private.my_team() and e.kind in ('major', 'minor')
      and d between e.start_date - 7 * coalesce(e.must_weeks, 2) and e.end_date)) as t)
  select case when sid is null then
    case when mk.t is null or mk.t < w.due then w.due
      else least(mk.t + interval '24 hours',
        (d + coalesce((select case when start_time::text ~ '^\d{1,2}:\d{2}' then substring(start_time::text from '^\d{1,2}:\d{2}')::time end from pt), time '18:00'))::timestamp at time zone 'Asia/Seoul') end
  else coalesce((
    select case when o.vote_due is not null then o.vote_due when o.joint or o.created_at < w.due then w.due
      else least(o.created_at + interval '24 hours',
        (o.date + case when o.start_time ~ '^\d{1,2}:\d{2}' then substring(o.start_time from '^\d{1,2}:\d{2}')::time else time '23:59' end)::timestamp at time zone 'Asia/Seoul') end
    from public.open_sessions o where o.id = sid), w.due) end
  from w, mk
$$;
create or replace function public.joint_due(d date, due timestamptz)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.can('attend') then raise exception 'forbidden' using errcode = '42501'; end if;
  update public.open_sessions set vote_due = due where joint and date = d;
end $$;
revoke all on function public.joint_due(date, timestamptz) from public, anon;
grant execute on function public.joint_due(date, timestamptz) to authenticated;
create or replace function public.joint_ensure(ds date[])
returns setof public.open_sessions
language plpgsql security definer set search_path = '' as $$
declare t text := private.my_team();
begin
  if t is null or not private.is_member() or coalesce(array_length(ds, 1), 0) > 60 then return; end if;
  return query
  insert into public.open_sessions (team_id, date, start_time, end_time, joint, canceled, created_by, vote_due)
  select t, d, coalesce(o.start_time, '18:00'), coalesce(o.end_time, '21:00'), true, coalesce(o.canceled, false), auth.uid(), o.vote_due
  from unnest(ds) as d
  left join lateral (select x.start_time, x.end_time, x.canceled, x.vote_due from public.open_sessions x where x.joint and x.date = d and x.team_id <> t limit 1) o on true
  where extract(isodow from d) in (1, 3, 4, 5) and d between (now() at time zone 'Asia/Seoul')::date - 1 and (now() at time zone 'Asia/Seoul')::date + 70
    and not exists (select 1 from public.terms tm where tm.joint_from is not null and d < tm.joint_from and tm.joint_from - d <= 100)
  on conflict (team_id, date) where joint do nothing
  returning *;
end $$;

-- 2026-12-23 노션 계획도 앱에서 고치고 지움: 지우거나 훈련이 없어진 날(자율 훈련 삭제 · 정규 훈련 없음) → hidden. 앱에서 고치면 notion_at 끝 '|app' → 동기화가 안 덮음(노션을 다시 고치면 노션 내용으로)
alter table public.practice_plans add column if not exists hidden boolean not null default false;
create or replace function public.joint_plans(d1 date, d2 date)
returns table (team_id text, date date, title text, goal text, blocks jsonb)
language sql stable security definer set search_path = '' as $$
  select p.team_id, p.date, p.title, p.goal, p.blocks
  from public.practice_plans p
  where private.is_member() and p.published and not p.hidden and p.date between d1 and d2 and p.team_id <> private.my_team()
    and exists (select 1 from public.open_sessions o where o.joint and not o.canceled and o.date = p.date and o.team_id = p.team_id)
$$;

-- 2026-12-24 노션 일정에 훈련 줄(남녀부 → 두 팀, 남자부 · 여자부 → 그 팀)이 있으면 그날 자율 훈련(투표) 자동으로 만듦
-- 앱이 정규 훈련 · 이미 자율 훈련 있는 날을 빼고 날짜를 넘김. 서버는 그날 숨기지 않은 노션 계획이 있는지 확인
-- 그날 줄이 없으면 새로(18:00–21:00, B코트), 합동 시작일 전에 일괄 취소된 합동 줄이면 일반 자율로 다시 엶. 앱에서 지운 날은 계획이 숨김이라 안 만듦
create or replace function public.notion_open_ensure(ds date[])
returns setof public.open_sessions
language plpgsql security definer set search_path = '' as $$
declare t text := private.my_team(); d date; today date := (now() at time zone 'Asia/Seoul')::date;
begin
  if t is null or not private.is_member() or coalesce(array_length(ds, 1), 0) > 60 then return; end if;
  foreach d in array ds loop
    continue when d < today or d > today + 90;
    continue when not exists (select 1 from public.practice_plans p where p.team_id = t and p.date = d and p.notion_id is not null and not p.hidden);
    perform pg_advisory_xact_lock(hashtext('notion_open:' || t || d::text));
    if not exists (select 1 from public.open_sessions o where o.team_id = t and o.date = d) then
      return query insert into public.open_sessions (team_id, date, start_time, end_time, place, joint, canceled, created_by)
        values (t, d, '18:00', '21:00', '71동(구체육관) B코트', false, false, auth.uid()) returning *;
    elsif not exists (select 1 from public.open_sessions o where o.team_id = t and o.date = d and not o.canceled) then
      return query update public.open_sessions o set joint = false, canceled = false, place = coalesce(o.place, '71동(구체육관) B코트')
        where o.team_id = t and o.date = d and o.joint and o.canceled
          and exists (select 1 from public.terms tm where tm.joint_from is not null and d < tm.joint_from and tm.joint_from - d <= 100)
        returning o.*;
    end if;
  end loop;
end $$;
revoke all on function public.notion_open_ensure(date[]) from public, anon;
grant execute on function public.notion_open_ensure(date[]) to authenticated;

-- 2026-12-24 사용자: 노션 확인 5분마다 → 1시간마다(훈련 계획 화면을 열면 팀마다 1분에 한 번 따로 부름)
select cron.unschedule('notion-sync-5m');
select cron.schedule('notion-sync-1h', '7 * * * *', $$select private.notion_call() where exists (select 1 from public.teams where notion_url is not null)$$);

-- 2026-12-27 일본 고교 영상 = 풀영상만: 10분 이하 · 배구 경기가 아닌 영상 숨김 (지우지 않음, 규칙을 고치면 다시 보임)
-- hid = 숨긴 까닭(null = 보임): short 10분 이하 · sport 다른 종목 · school 학교 소개 · 행사 · fake 경기 화면 없는 뉴스 · 요약 · warm 경기 전 연습
-- gone_at 은 유튜브에서 없어진 것(다시 살아나면 비움)이라 따로 둠. 학교 탐방(practice · bq-visit)은 길이를 안 봄. 길이를 모르면 안 숨김
alter table public.jp_videos add column if not exists hid text;
create or replace function private.jp_len_s(l text) returns int language sql immutable set search_path = '' as $$
  select case when l ~ '^\d{1,3}(:\d\d){1,2}$' then (select sum(x::int * (60 ^ (n - o))::int)::int from (select x, o, count(*) over () n from unnest(string_to_array(l, ':')) with ordinality u(x, o)) q) end
$$;
create or replace function private.jp_video_hide(title text, ch text, len text, tourn text, source text) returns text language sql immutable set search_path = '' as $$
  with t as (select coalesce(tourn, '') = 'practice' or coalesce(source, '') = 'bq-visit' as visit, title ~* 'バレー|volley|春高|春の高校|第\s*[1-5１-５一二三四五]\s*セット' as vb, title ~* 'セット|ノーカット|フル|full' as full_m)
  select case
    when not visit and private.jp_len_s(len) <= 600 then 'short'
    when not vb and title ~* '野球|甲子園|シートノック|バスケ|basketball|ウ[ィイ]ンターカップ|サッカー|soccer|テニス|tennis|卓球|ラグビー|駅伝|ハンドボール|handball|陸上|ソフトボール|ソフト部|剣道|柔道|弓道|相撲|ボクシング|レスリング|フェンシング|体操|水泳|競泳|バドミントン|badminton|ドッジ|ウエイトリフティング|(^|[^0-9A-Za-z])[1-4]Q([^0-9A-Za-z]|$)' then 'sport'
    when not vb and title ~ '学校紹介|高校紹介|学科紹介|学校説明|説明会|説明動画|学校案内|オープンスクール|文化祭|学園祭|体育祭|運動会|高校受験|公立高校入試|偏差値|進路指導|ラジオ|ダンス|チアリ|チアダンス|マーチング|吹奏|和太鼓|バトン部|定期演奏会|演劇' then 'school'
    when not visit and source = 'search' and (coalesce(ch, '') ~* 'デイリーニュースジャパン|Dazn News JPA|Japan Sports Arena|Tokyo Stories|日本音楽スター倶楽部|Ap ki Dua|^latest news|Japan Express News|Japan News 24'
      or (not full_m and title ~ '何が起き|衝撃|まさかの(展開|結末|大波乱|大逆転|試練)')) then 'fake'
    when not visit and not full_m and title ~ '^練習 |(アタック|直前|試合前|前日|対人|スパイク|サーブ|合同)練習' then 'warm'
  end from t
$$;
-- 어느 함수가 넣든 · 고치든 지킴. 이름이 jp_videos_prenat 뒤라 대회(tourn)를 바로잡은 다음에 돎. 서버 함수(service_role)는 private 스키마를 못 써서 security definer
create or replace function private.jp_video_zhide() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.hid := private.jp_video_hide(new.title, new.ch, new.len, new.tourn, new.source);
  return new;
end $$;
revoke all on function private.jp_len_s(text), private.jp_video_hide(text, text, text, text, text), private.jp_video_zhide() from public, anon, authenticated;
create or replace trigger jp_videos_zhide before insert or update on public.jp_videos for each row execute function private.jp_video_zhide();
create or replace function public.jp_videos_pack()
returns json language sql stable set search_path to '' as $$
  select coalesce(json_agg(json_build_array(v.id, v.source, v.title, v.published, v.year, v.tourn, v.gender, v.rnd, v.schools, v.ch, v.len, v.noembed) order by v.added_at desc), '[]'::json)
  from public.jp_videos v where v.gone_at is null and v.hid is null
$$;
-- 숨긴 영상은 oEmbed 확인도 안 함 (채널 끄기 jp_sources_prune 은 그대로 gone_at 만 봄: 짧은 영상만 있는 채널도 풀영상이 새로 올라올 수 있음)
create or replace function private.jp_alive_send(n int default 80) returns int language plpgsql security definer set search_path = '' as $$
declare k int := 0; r record; y int := extract(year from now())::int;
begin
  for r in
    select v.id from public.jp_videos v
    where v.hid is null and not exists (select 1 from private.jp_alive_req q where q.vid = v.id)
      and (v.alive_at is null or v.alive_at < now() - case when v.gone_at is null and coalesce(v.year, 0) >= y then interval '6 hours' else interval '7 days' end)
    order by v.alive_at is not null, coalesce(v.year, 0) >= y desc, v.alive_at nulls first, v.added_at desc
    limit n
  loop
    insert into private.jp_alive_req(req, vid) values (net.http_get('https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=' || r.id || '&format=json', timeout_milliseconds := 15000), r.id);
    k := k + 1;
  end loop;
  return k;
end $$;
-- 있던 영상에 적용
update public.jp_videos v set hid = private.jp_video_hide(v.title, v.ch, v.len, v.tourn, v.source)
where v.hid is distinct from private.jp_video_hide(v.title, v.ch, v.len, v.tourn, v.source);
-- 길이를 모르는 영상 채우기(jp-sync mode 'len', 유튜브 공식 API): 함수 비밀값 YT_KEY 가 있을 때만 일함. 05:30 · 18:30
select cron.schedule('jp-len-2d', '30 20,9 * * *', 'select private.jp_sync_call(''len'')');

-- 2026-12-29 사용자: 세트별 영상은 10분 이하라도 다시 보이게. 한 세트가 다 든 것만 = 제목에 몇 세트인지 있고 5분 이상(5세트 · 마지막 세트는 3분 이상).
-- 「2セット-2」처럼 한 세트를 번호로 나눠 올린 조각은 길이를 안 봄. 득점 모음 · 후반만 · 도중부터 · 줄인 영상은 그대로 숨김
create or replace function private.jp_is_set(title text, len text) returns boolean language sql immutable set search_path = '' as $$
  with t as (select normalize(title, NFKC) n, private.jp_len_s(len) s)
  select coalesce(n ~* '第\s*[1-5一二三四五]\s*セット|[1-5一二三四五]\s*セット(目|[^0-9ァ-ヶ]|$)|\mset\s*[1-5]\M|[1-5]\s*(st|nd|rd|th)?\s*set\M|\m(first|second|third|fourth|fifth|final)\s*set\M|(ファイナル|最終|ラスト)セット'
    and n !~ '得点集|プレー集|セット(目)?\s*(終盤|中盤)|後半|前半|途中|短縮|のみ|一部だけ|ハイライト|ダイジェスト|ラリー|[0-9]から'
    and (n ~ 'セット\s*(-\s*[1-9]|[1-9](\s|$))' or s >= 300
      or (s >= 180 and n ~* '第?\s*[5五]\s*セット|\mset\s*5\M|\m(fifth|final)\s*set\M|(ファイナル|最終|ラスト)セット')), false) from t
$$;
revoke all on function private.jp_is_set(text, text) from public, anon, authenticated;
create or replace function private.jp_video_hide(title text, ch text, len text, tourn text, source text) returns text language sql immutable set search_path = '' as $$
  with t as (select coalesce(tourn, '') = 'practice' or coalesce(source, '') = 'bq-visit' as visit, title ~* 'バレー|volley|春高|春の高校|第\s*[1-5１-５一二三四五]\s*セット' as vb, title ~* 'セット|ノーカット|フル|full' as full_m)
  select case
    when not visit and private.jp_len_s(len) <= 600 and not private.jp_is_set(title, len) then 'short'
    when not vb and title ~* '野球|甲子園|シートノック|バスケ|basketball|ウ[ィイ]ンターカップ|サッカー|soccer|テニス|tennis|卓球|ラグビー|駅伝|ハンドボール|handball|陸上|ソフトボール|ソフト部|剣道|柔道|弓道|相撲|ボクシング|レスリング|フェンシング|体操|水泳|競泳|バドミントン|badminton|ドッジ|ウエイトリフティング|(^|[^0-9A-Za-z])[1-4]Q([^0-9A-Za-z]|$)' then 'sport'
    when not vb and title ~ '学校紹介|高校紹介|学科紹介|学校説明|説明会|説明動画|学校案内|オープンスクール|文化祭|学園祭|体育祭|運動会|高校受験|公立高校入試|偏差値|進路指導|ラジオ|ダンス|チアリ|チアダンス|マーチング|吹奏|和太鼓|バトン部|定期演奏会|演劇' then 'school'
    when not visit and source = 'search' and (coalesce(ch, '') ~* 'デイリーニュースジャパン|Dazn News JPA|Japan Sports Arena|Tokyo Stories|日本音楽スター倶楽部|Ap ki Dua|^latest news|Japan Express News|Japan News 24'
      or (not full_m and title ~ '何が起き|衝撃|まさかの(展開|結末|大波乱|大逆転|試練)')) then 'fake'
    when not visit and not full_m and title ~ '^練習 |(アタック|直前|試合前|前日|対人|スパイク|サーブ|合同)練習' then 'warm'
  end from t
$$;
update public.jp_videos v set hid = private.jp_video_hide(v.title, v.ch, v.len, v.tourn, v.source)
where v.hid is distinct from private.jp_video_hide(v.title, v.ch, v.len, v.tourn, v.source);
