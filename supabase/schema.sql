-- geoquiz: Tabelle für den geräteübergreifenden Lernfortschritt.
-- Einmal im Supabase-Dashboard unter „SQL Editor“ einfügen und auf „Run“ klicken. Mehrfaches Ausführen schadet nicht.
--
-- Eine Zeile je Nutzer und Speicher-Schlüssel der App (gq.srs.<Ebene>, gq.best.…, Einstellungen wie gq.sound).
-- value: der Inhalt als JSON, ts: Zeitpunkt der letzten Änderung in Millisekunden (vom Gerät gesetzt).

create table if not exists public.progress (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  key text not null check (key like 'gq.%' and length(key) <= 200),
  value jsonb not null check (pg_column_size(value) <= 500000),
  ts bigint not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);

-- Row Level Security: jeder angemeldete Nutzer sieht und ändert nur seine eigenen Zeilen.
alter table public.progress enable row level security;

drop policy if exists "progress_select_own" on public.progress;
drop policy if exists "progress_insert_own" on public.progress;
drop policy if exists "progress_update_own" on public.progress;
drop policy if exists "progress_delete_own" on public.progress;

create policy "progress_select_own" on public.progress
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "progress_insert_own" on public.progress
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "progress_update_own" on public.progress
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "progress_delete_own" on public.progress
  for delete to authenticated using ((select auth.uid()) = user_id);

-- Zugriff über die Data API nur für angemeldete Nutzer (nicht anonym)
revoke all on public.progress from anon;
grant select, insert, update, delete on public.progress to authenticated;

-- updated_at bei jeder Änderung setzen (nur zur Übersicht im Dashboard)
create or replace function public.progress_touch() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists progress_touch on public.progress;
create trigger progress_touch before update on public.progress
  for each row execute function public.progress_touch();
