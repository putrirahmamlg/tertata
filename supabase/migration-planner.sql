-- v1.2 — Planner (jalankan sekali di SQL Editor)
alter table public.profiles add column if not exists planner jsonb default '{}'::jsonb;
grant update (planner) on public.profiles to authenticated;

create table if not exists public.planner_pages (
  id text primary key,                         -- '<user_id>_<key>'
  owner_id uuid not null references auth.users on delete cascade default auth.uid(),
  key text not null,                           -- day:YYYY-MM-DD | week:YYYY-MM-DD | month:YYYY-MM | note:<uuid>
  title text, cover text, template text default 'polos',
  tasks jsonb default '[]'::jsonb, schedule jsonb default '[]'::jsonb, notes text,
  habits jsonb default '{}'::jsonb, mood int,
  ink jsonb default '[]'::jsonb, stickers jsonb default '[]'::jsonb, texts jsonb default '[]'::jsonb,
  created_at timestamptz default now(),
  unique (owner_id, key)
);
alter table public.planner_pages enable row level security;
drop policy if exists "planner: pemilik" on public.planner_pages;
create policy "planner: pemilik" on public.planner_pages for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());
do $$ begin
  alter publication supabase_realtime add table public.planner_pages;
exception when duplicate_object then null; end $$;
