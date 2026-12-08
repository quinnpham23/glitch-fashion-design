-- GLITCH "Order for Print" — Fashion Design print selections (study version glitch-print-v1).
-- Approved by the researcher on 8 December 2026. ADDITIVE ONLY: creates two new tables and touches
-- no existing table or row (ratings, reflections, exhibition_responses, artwork2_*, artwork3_*).
-- Safe to run more than once.
--
-- Visitors use the public (publishable) key and may only ADD rows: they cannot read, change or delete.

-- ── 1. One row per print decision ────────────────────────────────────────────
create table if not exists public.print_selections (
  id bigint generated always as identity primary key,
  participant_id uuid not null,                 -- random anonymous ID for one visit to the page
  artwork_id text not null,                     -- fashion-artwork-1 / -2 / -3
  revision smallint not null default 1,         -- 1 = first decision; 2, 3… after "Change"
  decision text not null,                       -- saved_to_print / kept_original / skipped
  control_1_level smallint,                     -- A1 Environment, A2 Print, A3 Top
  control_2_level smallint,                     -- A1 Garment, A2 Hairstyle, A3 Skirt
  control_3_level smallint,                     -- A1 Hairstyle, A2 Accessories, A3 Shoes
  control_1_angle smallint,                     -- Artwork 1 only: turntable view 1–8
  control_2_angle smallint,
  control_3_angle smallint,
  image_files text[],                           -- exact image file(s) of the selection
  explored_levels jsonb,                        -- what was on screen when the visitor decided
  study_version text not null,                  -- glitch-print-v1 (live) / glitch-print-test (testing)
  client_time timestamptz,
  created_at timestamptz not null default now(),
  constraint print_selections_one_per_revision unique (participant_id, artwork_id, revision),
  constraint print_selections_decision_key unique (participant_id, artwork_id, revision, decision)
);

alter table public.print_selections drop constraint if exists print_selections_valid;
alter table public.print_selections add constraint print_selections_valid check (
  artwork_id in ('fashion-artwork-1', 'fashion-artwork-2', 'fashion-artwork-3')
  and decision in ('saved_to_print', 'kept_original', 'skipped')
  and revision between 1 and 50
  and study_version in ('glitch-print-v1', 'glitch-print-test')
  -- skipped: nothing selected
  and (decision <> 'skipped' or (
        control_1_level is null and control_2_level is null and control_3_level is null
        and control_1_angle is null and control_2_angle is null and control_3_angle is null
        and image_files is null))
  -- kept original: every control at level 0
  and (decision <> 'kept_original' or (control_1_level = 0 and control_2_level = 0 and control_3_level = 0))
  -- saved / original: all three levels present and within the artwork's range
  and (decision = 'skipped' or (
        control_1_level is not null and control_2_level is not null and control_3_level is not null
        and image_files is not null and cardinality(image_files) between 1 and 3
        and control_1_level >= 0 and control_2_level >= 0 and control_3_level >= 0
        and (case when artwork_id = 'fashion-artwork-1'
                  then control_1_level <= 4 and control_2_level <= 4 and control_3_level <= 4
                  else control_1_level <= 2 and control_2_level <= 2 and control_3_level <= 2 end)))
  -- turntable views only for Artwork 1, 1–8
  and (artwork_id = 'fashion-artwork-1' or (control_1_angle is null and control_2_angle is null and control_3_angle is null))
  and (control_1_angle is null or control_1_angle between 1 and 8)
  and (control_2_angle is null or control_2_angle between 1 and 8)
  and (control_3_angle is null or control_3_angle between 1 and 8)
  and (explored_levels is null or pg_column_size(explored_levels) <= 2000)
  and (image_files is null or char_length(array_to_string(image_files, '|')) <= 900)
);
create index if not exists print_selections_participant_idx on public.print_selections (participant_id);

comment on table public.print_selections is 'GLITCH Order for Print (Fashion Design): one row per print decision. Insert-only for visitors.';

-- ── 2. Optional ratings, one row per rated decision ──────────────────────────
create table if not exists public.print_selection_ratings (
  id bigint generated always as identity primary key,
  participant_id uuid not null,
  artwork_id text not null,
  revision smallint not null,
  decision text not null,
  creativity smallint,
  authenticity smallint,
  visual_appeal smallint,
  study_version text not null,
  client_time timestamptz,
  created_at timestamptz not null default now(),
  constraint print_selection_ratings_one_per_decision unique (participant_id, artwork_id, revision),
  -- a rating can only belong to a decision that exists (and carries the same decision type)
  constraint print_selection_ratings_decision_fk foreign key (participant_id, artwork_id, revision, decision)
    references public.print_selections (participant_id, artwork_id, revision, decision)
);

alter table public.print_selection_ratings drop constraint if exists print_selection_ratings_valid;
alter table public.print_selection_ratings add constraint print_selection_ratings_valid check (
  decision in ('saved_to_print', 'kept_original')            -- skipped artworks are never rated
  and (creativity is null or creativity between 1 and 5)
  and (authenticity is null or authenticity between 1 and 5)
  and (visual_appeal is null or visual_appeal between 1 and 5)
  and (creativity is not null or authenticity is not null or visual_appeal is not null)
  and study_version in ('glitch-print-v1', 'glitch-print-test')
);

comment on table public.print_selection_ratings is 'GLITCH Order for Print (Fashion Design): optional 1–5 ratings of a saved or original design. Insert-only for visitors.';

-- ── 3. Security: insert-only for visitors ────────────────────────────────────
alter table public.print_selections enable row level security;
alter table public.print_selection_ratings enable row level security;
revoke all on table public.print_selections from public, anon, authenticated;
revoke all on table public.print_selection_ratings from public, anon, authenticated;
revoke all on sequence public.print_selections_id_seq from public, anon, authenticated;
revoke all on sequence public.print_selection_ratings_id_seq from public, anon, authenticated;

grant insert (participant_id, artwork_id, revision, decision,
              control_1_level, control_2_level, control_3_level,
              control_1_angle, control_2_angle, control_3_angle,
              image_files, explored_levels, study_version, client_time)
  on public.print_selections to anon;
grant insert (participant_id, artwork_id, revision, decision,
              creativity, authenticity, visual_appeal, study_version, client_time)
  on public.print_selection_ratings to anon;

drop policy if exists "anon can add print selections" on public.print_selections;
create policy "anon can add print selections" on public.print_selections for insert to anon with check (true);
drop policy if exists "anon can add print selection ratings" on public.print_selection_ratings;
create policy "anon can add print selection ratings" on public.print_selection_ratings for insert to anon with check (true);

-- ── Check (read-only) ────────────────────────────────────────────────────────
select t.relname as table_name, t.relrowsecurity as rls_on,
       has_any_column_privilege('anon', t.oid, 'INSERT') as anon_insert,
       has_any_column_privilege('anon', t.oid, 'SELECT') as anon_select,
       has_any_column_privilege('anon', t.oid, 'UPDATE') as anon_update,
       has_table_privilege('anon', t.oid, 'DELETE') as anon_delete
from pg_class t join pg_namespace n on n.oid = t.relnamespace
where n.nspname = 'public' and t.relname in ('print_selections', 'print_selection_ratings')
order by 1;
