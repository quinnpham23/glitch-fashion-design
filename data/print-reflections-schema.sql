-- GLITCH "Order for Print" — final reflection + experience version 2 (glitch-print-v2).
-- PROPOSAL: run only after the researcher approves. ADDITIVE ONLY: creates one new table and widens the
-- allowed study versions of the two print-selection tables. No existing row is changed, moved or deleted.
-- Safe to run more than once.

-- ── 1. New table: one row per visitor who presses FINISH EXPERIENCE ─────────────
create table if not exists public.print_reflections (
  id bigint generated always as identity primary key,
  participant_id uuid not null,       -- same anonymous ID as the visitor's rows in print_selections / print_selection_ratings
  influence_text text,                -- "What influenced the designs you chose for print?" (optional)
  ai_assistance_text text,            -- "Where would you welcome AI assistance ... make yourself?" (optional)
  selections jsonb,                   -- each artwork's decision + revision at the moment of finishing
  study_version text not null,        -- glitch-print-v2 (live) / glitch-print-test (testing)
  client_time timestamptz,
  created_at timestamptz not null default now(),
  constraint print_reflections_one_per_participant unique (participant_id)   -- Finish can never be stored twice
);

alter table public.print_reflections drop constraint if exists print_reflections_valid;
alter table public.print_reflections add constraint print_reflections_valid check (
  study_version in ('glitch-print-v2', 'glitch-print-test')
  and (influence_text is null or char_length(influence_text) between 1 and 2000)
  and (ai_assistance_text is null or char_length(ai_assistance_text) between 1 and 2000)
  and (selections is null or pg_column_size(selections) <= 2000)
);
comment on table public.print_reflections is 'GLITCH Order for Print (Fashion Design): optional final reflections, one row per finished visit. Insert-only for visitors.';

alter table public.print_reflections enable row level security;
revoke all on table public.print_reflections from public, anon, authenticated;
revoke all on sequence public.print_reflections_id_seq from public, anon, authenticated;
grant insert (participant_id, influence_text, ai_assistance_text, selections, study_version, client_time)
  on public.print_reflections to anon;
drop policy if exists "anon can add print reflections" on public.print_reflections;
create policy "anon can add print reflections" on public.print_reflections for insert to anon with check (true);

-- ── 2. Allow the new version label on the existing print-selection tables ────────
-- (Only the list of accepted labels changes; every existing glitch-print-v1 row stays exactly as it is.)
alter table public.print_selections drop constraint if exists print_selections_valid;
alter table public.print_selections add constraint print_selections_valid check (
  artwork_id in ('fashion-artwork-1', 'fashion-artwork-2', 'fashion-artwork-3')
  and decision in ('saved_to_print', 'kept_original', 'skipped')
  and revision between 1 and 50
  and study_version in ('glitch-print-v1', 'glitch-print-v2', 'glitch-print-test')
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

alter table public.print_selection_ratings drop constraint if exists print_selection_ratings_valid;
alter table public.print_selection_ratings add constraint print_selection_ratings_valid check (
  decision in ('saved_to_print', 'kept_original')            -- skipped artworks are never rated
  and (creativity is null or creativity between 1 and 5)
  and (authenticity is null or authenticity between 1 and 5)
  and (visual_appeal is null or visual_appeal between 1 and 5)
  and (creativity is not null or authenticity is not null or visual_appeal is not null)
  and study_version in ('glitch-print-v1', 'glitch-print-v2', 'glitch-print-test')
);

-- ── Check (read-only): new table is insert-only, and every existing table keeps its rows ──
select
  has_any_column_privilege('anon', 'public.print_reflections', 'INSERT') as anon_insert,
  has_any_column_privilege('anon', 'public.print_reflections', 'SELECT') as anon_select,
  (select relrowsecurity from pg_class where oid = 'public.print_reflections'::regclass) as rls_on,
  (select count(*) from public.print_selections) as print_selections_rows,
  (select count(*) from public.print_selection_ratings) as print_ratings_rows,
  (select count(*) from public.exhibition_responses) as exhibition_rows,
  (select count(*) from public.artwork2_final_responses) as artwork2_rows,
  (select count(*) from public.artwork3_final_responses) as artwork3_rows,
  (select count(*) from public.ratings) as survey_rating_rows;
