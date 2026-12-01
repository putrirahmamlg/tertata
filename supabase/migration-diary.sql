-- v1.3 — Diary (jalankan sekali di SQL Editor)
alter table public.planner_pages add column if not exists date date;
alter table public.planner_pages add column if not exists meta jsonb default '{}'::jsonb;
create index if not exists planner_diary_idx on public.planner_pages(owner_id, date desc);
