-- =========================================================
-- TERTATA — skema database Supabase
-- Jalankan sekali di Supabase → SQL Editor → New query → Run
-- =========================================================

-- ---------- Tabel ----------
create table if not exists public.households (
  id uuid primary key default gen_random_uuid(),
  invite_code text unique not null,
  created_by uuid references auth.users on delete set null,
  created_at timestamptz default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  name text,
  theme jsonb default '{}'::jsonb,
  home_widgets jsonb,
  onboarded boolean default false,
  -- lisensi: 'free' | 'lifetime' (sekali bayar) | 'pro' (langganan, pakai plan_expires_at)
  plan text not null default 'free',
  plan_expires_at timestamptz,
  household_id uuid references public.households on delete set null,
  scan_month text,
  scan_count int default 0,
  created_at timestamptz default now()
);

create table if not exists public.wallets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users on delete cascade default auth.uid(),
  household_id uuid references public.households on delete cascade,
  name text not null, icon text, type text not null default 'personal', -- personal | shared
  created_at timestamptz default now()
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users on delete cascade default auth.uid(),
  name text not null, icon text, color text, type text not null default 'expense',
  budget numeric default 0, sort int default 0,
  created_at timestamptz default now()
);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users on delete cascade default auth.uid(),
  household_id uuid references public.households on delete set null,
  wallet_id uuid references public.wallets on delete set null,
  category_id uuid references public.categories on delete set null,
  type text not null default 'expense',
  amount numeric not null,
  merchant text, note text,
  date date not null default current_date,
  items jsonb,
  receipt_path text,
  created_at timestamptz default now()
);

create table if not exists public.goals (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users on delete cascade default auth.uid(),
  household_id uuid references public.households on delete set null,
  name text not null, icon text, target numeric not null, saved numeric default 0,
  deadline date, shared boolean default false,
  wallet_id uuid,
  created_at timestamptz default now()
);

create table if not exists public.licenses (
  code text primary key,
  plan text not null default 'lifetime',      -- lifetime | pro
  duration_days int,                           -- null = selamanya; isi (mis. 30) untuk langganan
  note text,                                   -- mis. nama/nomor pembeli
  redeemed_by uuid references auth.users on delete set null,
  redeemed_at timestamptz,
  created_at timestamptz default now()
);

create index if not exists tx_owner_idx on public.transactions(owner_id, date desc);
create index if not exists tx_house_idx on public.transactions(household_id, date desc);

-- ---------- Helper ----------
create or replace function public.my_household() returns uuid
language sql stable security definer set search_path = public as
$$ select household_id from public.profiles where id = auth.uid() $$;

-- Profil otomatis saat daftar
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, name) values (new.id, coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ---------- Row Level Security ----------
alter table public.profiles enable row level security;
alter table public.households enable row level security;
alter table public.wallets enable row level security;
alter table public.categories enable row level security;
alter table public.transactions enable row level security;
alter table public.goals enable row level security;
alter table public.licenses enable row level security; -- tanpa policy = tidak bisa dibaca klien

drop policy if exists "profil: lihat diri & pasangan" on public.profiles;
create policy "profil: lihat diri & pasangan" on public.profiles for select
  using (id = auth.uid() or (household_id is not null and household_id = public.my_household()));
drop policy if exists "profil: ubah diri" on public.profiles;
create policy "profil: ubah diri" on public.profiles for update using (id = auth.uid());
-- Klien hanya boleh mengubah kolom tampilan (bukan plan / kuota / household)
revoke update on public.profiles from authenticated, anon;
grant update (name, theme, home_widgets, onboarded) on public.profiles to authenticated;

drop policy if exists "rumah: anggota" on public.households;
create policy "rumah: anggota" on public.households for select using (id = public.my_household());

-- wallets / categories / transactions / goals: pemilik penuh, pasangan baca/tulis data bersama
do $$ declare t text; begin
  foreach t in array array['wallets','transactions','goals'] loop
    execute format('drop policy if exists "baca" on public.%I', t);
    execute format('create policy "baca" on public.%I for select using (owner_id = auth.uid() or (household_id is not null and household_id = public.my_household()))', t);
    execute format('drop policy if exists "tambah" on public.%I', t);
    execute format('create policy "tambah" on public.%I for insert with check (owner_id = auth.uid() and (household_id is null or household_id = public.my_household()))', t);
    execute format('drop policy if exists "ubah" on public.%I', t);
    execute format('create policy "ubah" on public.%I for update using (owner_id = auth.uid() or (household_id is not null and household_id = public.my_household()))', t);
    execute format('drop policy if exists "hapus" on public.%I', t);
    execute format('create policy "hapus" on public.%I for delete using (owner_id = auth.uid())', t);
  end loop;
end $$;

drop policy if exists "kategori: baca" on public.categories;
create policy "kategori: baca" on public.categories for select
  using (owner_id = auth.uid() or owner_id in (select id from public.profiles where household_id is not null and household_id = public.my_household()));
drop policy if exists "kategori: kelola" on public.categories;
create policy "kategori: kelola" on public.categories for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- ---------- RPC: pasangan ----------
create or replace function public.create_household() returns text
language plpgsql security definer set search_path = public as $$
declare v_code text; v_id uuid;
begin
  if public.my_household() is not null then raise exception 'Kamu sudah terhubung dengan pasangan'; end if;
  loop
    v_code := upper(substr(translate(md5(random()::text || clock_timestamp()::text), '01', ''), 1, 6));
    exit when length(v_code) = 6 and not exists (select 1 from households where invite_code = v_code);
  end loop;
  insert into households (invite_code, created_by) values (v_code, auth.uid()) returning id into v_id;
  update profiles set household_id = v_id where id = auth.uid();
  insert into wallets (owner_id, household_id, name, icon, type) values (auth.uid(), v_id, 'Dompet Bersama', '💑', 'shared');
  return v_code;
end $$;

create or replace function public.join_household(p_code text) returns void
language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_n int;
begin
  if public.my_household() is not null then raise exception 'Kamu sudah terhubung dengan pasangan'; end if;
  select id into v_id from households where invite_code = upper(trim(p_code));
  if v_id is null then raise exception 'Kode pasangan tidak ditemukan'; end if;
  select count(*) into v_n from profiles where household_id = v_id;
  if v_n >= 2 then raise exception 'Kode ini sudah dipakai dua orang'; end if;
  update profiles set household_id = v_id where id = auth.uid();
end $$;

create or replace function public.leave_household() returns void
language plpgsql security definer set search_path = public as $$
declare v_id uuid := public.my_household();
begin
  if v_id is null then return; end if;
  update profiles set household_id = null where id = auth.uid();
  if not exists (select 1 from profiles where household_id = v_id) then delete from households where id = v_id; end if;
end $$;

-- ---------- RPC: lisensi ----------
create or replace function public.redeem_license(p_code text) returns text
language plpgsql security definer set search_path = public as $$
declare l licenses%rowtype;
begin
  select * into l from licenses where code = upper(trim(p_code)) for update;
  if not found then raise exception 'Kode lisensi tidak valid'; end if;
  if l.redeemed_by is not null and l.redeemed_by <> auth.uid() then raise exception 'Kode lisensi sudah dipakai akun lain'; end if;
  update licenses set redeemed_by = auth.uid(), redeemed_at = now() where code = l.code;
  update profiles set plan = l.plan,
    plan_expires_at = case when l.duration_days is null then null
      else greatest(coalesce(plan_expires_at, now()), now()) + make_interval(days => l.duration_days) end
  where id = auth.uid();
  return l.plan;
end $$;

revoke execute on function public.create_household, public.join_household, public.leave_household, public.redeem_license from anon;

-- ---------- Realtime ----------
do $$ begin
  alter publication supabase_realtime add table public.transactions, public.wallets, public.goals, public.categories;
exception when duplicate_object then null; end $$;

-- ---------- Storage foto nota ----------
insert into storage.buckets (id, name, public) values ('receipts', 'receipts', false) on conflict (id) do nothing;
drop policy if exists "nota: baca" on storage.objects;
create policy "nota: baca" on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and ((storage.foldername(name))[1] = auth.uid()::text or (storage.foldername(name))[1] = public.my_household()::text));
drop policy if exists "nota: unggah" on storage.objects;
create policy "nota: unggah" on storage.objects for insert to authenticated
  with check (bucket_id = 'receipts' and ((storage.foldername(name))[1] = auth.uid()::text or (storage.foldername(name))[1] = public.my_household()::text));
drop policy if exists "nota: hapus" on storage.objects;
create policy "nota: hapus" on storage.objects for delete to authenticated using (bucket_id = 'receipts' and owner = auth.uid());

-- =========================================================
-- v1.1 — Tracking Ibadah
-- =========================================================
alter table public.profiles add column if not exists ibadah jsonb default '{}'::jsonb;
grant update (ibadah) on public.profiles to authenticated;

create table if not exists public.ibadah_logs (
  id text primary key,                        -- '<user_id>_<YYYY-MM-DD>'
  owner_id uuid not null references auth.users on delete cascade default auth.uid(),
  household_id uuid references public.households on delete set null,
  date date not null,
  sholat jsonb default '{}'::jsonb, sunnah jsonb default '{}'::jsonb,
  tilawah int default 0, puasa text, dzikir jsonb default '{}'::jsonb,
  created_at timestamptz default now(),
  unique (owner_id, date)
);
alter table public.ibadah_logs enable row level security;
drop policy if exists "ibadah: baca" on public.ibadah_logs;
create policy "ibadah: baca" on public.ibadah_logs for select
  using (owner_id = auth.uid() or (household_id is not null and household_id = public.my_household()));
drop policy if exists "ibadah: kelola" on public.ibadah_logs;
create policy "ibadah: kelola" on public.ibadah_logs for all
  using (owner_id = auth.uid()) with check (owner_id = auth.uid() and (household_id is null or household_id = public.my_household()));
do $$ begin
  alter publication supabase_realtime add table public.ibadah_logs;
exception when duplicate_object then null; end $$;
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
-- v1.3 — Diary (jalankan sekali di SQL Editor)
alter table public.planner_pages add column if not exists date date;
alter table public.planner_pages add column if not exists meta jsonb default '{}'::jsonb;
create index if not exists planner_diary_idx on public.planner_pages(owner_id, date desc);

-- ---------- Catat pakai suara (v1.4) ----------
-- Kuota harian dihitung di server. Kolom ini tidak bisa diubah pengguna (lihat grant update di atas).
alter table public.profiles add column if not exists voice_day date;
alter table public.profiles add column if not exists voice_count int default 0;

-- Ambil 1 kuota secara atomik. Mengembalikan sisa kuota (>= 0) bila berhasil, -1 bila habis.
create or replace function public.use_voice_quota(p_uid uuid, p_day date, p_limit int)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update profiles set
    voice_count = case when voice_day = p_day then coalesce(voice_count, 0) + 1 else 1 end,
    voice_day = p_day
  where id = p_uid and (voice_day is distinct from p_day or coalesce(voice_count, 0) < p_limit)
  returning voice_count into n;
  if n is null then return -1; end if;
  return p_limit - n;
end $$;

-- Kembalikan 1 kuota bila AI gagal memproses
create or replace function public.refund_voice_quota(p_uid uuid, p_day date)
returns void language sql security definer set search_path = public as $$
  update profiles set voice_count = greatest(coalesce(voice_count, 0) - 1, 0) where id = p_uid and voice_day = p_day;
$$;

-- Hanya server (service_role) yang boleh memanggil fungsi kuota
revoke execute on function public.use_voice_quota(uuid, date, int), public.refund_voice_quota(uuid, date) from public, anon, authenticated;
grant execute on function public.use_voice_quota(uuid, date, int), public.refund_voice_quota(uuid, date) to service_role;

-- ---------- Suara+ (langganan kuota suara, v1.4.1) ----------
-- Kode lisensi dengan plan 'voice_plus' + duration_days (mis. 30) menambah masa Suara+ tanpa mengubah lisensi utama.
alter table public.profiles add column if not exists voice_plus_until timestamptz;

create or replace function public.redeem_license(p_code text) returns text
language plpgsql security definer set search_path = public as $$
declare l licenses%rowtype; p profiles%rowtype;
begin
  select * into l from licenses where code = upper(trim(p_code)) for update;
  if not found then raise exception 'Kode lisensi tidak valid'; end if;
  if l.redeemed_by is not null and l.redeemed_by <> auth.uid() then raise exception 'Kode lisensi sudah dipakai akun lain'; end if;
  if l.plan = 'voice_plus' then
    select * into p from profiles where id = auth.uid();
    if not (p.plan in ('lifetime', 'pro') and (p.plan_expires_at is null or p.plan_expires_at > now())) then
      raise exception 'Aktifkan lisensi Tertata dulu, baru masukkan kode Suara+';
    end if;
    if l.redeemed_by is not null then return l.plan; end if; -- sudah dipakai akun ini, jangan ditambah dua kali
    update licenses set redeemed_by = auth.uid(), redeemed_at = now() where code = l.code;
    update profiles set voice_plus_until = greatest(coalesce(voice_plus_until, now()), now()) + make_interval(days => coalesce(l.duration_days, 30))
    where id = auth.uid();
    return l.plan;
  end if;
  update licenses set redeemed_by = auth.uid(), redeemed_at = now() where code = l.code;
  update profiles set plan = l.plan,
    plan_expires_at = case when l.duration_days is null then null
      else greatest(coalesce(plan_expires_at, now()), now()) + make_interval(days => l.duration_days) end
  where id = auth.uid();
  return l.plan;
end $$;
revoke execute on function public.redeem_license from anon;

-- =========================================================
-- Coba gratis 14 hari + paket bulanan. Jalankan sekali di SQL Editor. Aman dijalankan ulang.
-- Akun yang sudah ada TIDAK tersentuh: trial_until mereka kosong = tidak pernah dikunci.
-- =========================================================
alter table public.profiles add column if not exists trial_until timestamptz;
-- (kolom ini tidak masuk daftar "grant update", jadi tidak bisa diubah pengguna)

-- Hanya pendaftar dari jalur coba gratis (membawa trial_start) yang mendapat batas 14 hari, dihitung sejak mulai mencoba.
-- Pendaftar lain, termasuk pembeli dari iklan, trial_until-nya tetap kosong seperti akun lama.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_start timestamptz;
begin
  begin
    v_start := least(now(), (new.raw_user_meta_data->>'trial_start')::timestamptz);
    if new.raw_user_meta_data->>'trial_start' is null then v_start := null; end if; -- least() mengabaikan null
  exception when others then v_start := null; -- isian aneh tidak boleh menggagalkan pendaftaran
  end;
  insert into public.profiles (id, name, trial_until)
  values (new.id, coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)), v_start + interval '14 days')
  on conflict (id) do nothing;
  return new;
end $$;

-- Jatah gratis scan AI per hari untuk akun tanpa lisensi (dihitung di server, tidak bisa diubah pengguna)
alter table public.profiles add column if not exists scan_day date;
alter table public.profiles add column if not exists scan_day_count int default 0;
create or replace function public.use_scan_quota(p_uid uuid, p_day date, p_limit int)
returns int language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update profiles set
    scan_day_count = case when scan_day = p_day then coalesce(scan_day_count, 0) + 1 else 1 end,
    scan_day = p_day
  where id = p_uid and (scan_day is distinct from p_day or coalesce(scan_day_count, 0) < p_limit)
  returning scan_day_count into n;
  if n is null then return -1; end if;
  return p_limit - n;
end $$;
create or replace function public.refund_scan_quota(p_uid uuid, p_day date)
returns void language sql security definer set search_path = public as $$
  update profiles set scan_day_count = greatest(coalesce(scan_day_count, 0) - 1, 0) where id = p_uid and scan_day = p_day;
$$;
revoke execute on function public.use_scan_quota(uuid, date, int), public.refund_scan_quota(uuid, date) from public, anon, authenticated;
grant execute on function public.use_scan_quota(uuid, date, int), public.refund_scan_quota(uuid, date) to service_role;

-- Perbaikan sebelum menjual paket bulanan:
-- 1) akun seumur hidup tidak bisa turun menjadi bulanan; 2) kode bulanan yang sama tidak bisa dipakai berulang.
create or replace function public.redeem_license(p_code text) returns text
language plpgsql security definer set search_path = public as $$
declare l licenses%rowtype; p profiles%rowtype;
begin
  select * into l from licenses where code = upper(trim(p_code)) for update;
  if not found then raise exception 'Kode lisensi tidak valid'; end if;
  if l.redeemed_by is not null and l.redeemed_by <> auth.uid() then raise exception 'Kode lisensi sudah dipakai akun lain'; end if;
  select * into p from profiles where id = auth.uid() for update;
  if l.plan = 'voice_plus' then
    if not coalesce(p.plan in ('lifetime', 'pro') and (p.plan_expires_at is null or p.plan_expires_at > now()), false) then
      raise exception 'Aktifkan lisensi Tertata dulu, baru masukkan kode Suara+';
    end if;
    if l.redeemed_by is not null then return l.plan; end if; -- sudah dipakai akun ini, jangan ditambah dua kali
    update licenses set redeemed_by = auth.uid(), redeemed_at = now() where code = l.code;
    update profiles set voice_plus_until = greatest(coalesce(voice_plus_until, now()), now()) + make_interval(days => coalesce(l.duration_days, 30))
    where id = auth.uid();
    return l.plan;
  end if;
  if l.duration_days is not null then
    if p.plan = 'lifetime' and p.plan_expires_at is null then raise exception 'Akunmu sudah seumur hidup, kode bulanan ini tidak diperlukan'; end if;
    if l.redeemed_by is not null then raise exception 'Kode ini sudah kamu pakai. Untuk memperpanjang, beli kode baru ya'; end if;
  end if;
  update licenses set redeemed_by = auth.uid(), redeemed_at = now() where code = l.code;
  update profiles set plan = l.plan,
    plan_expires_at = case when l.duration_days is null then null
      else greatest(coalesce(plan_expires_at, now()), now()) + make_interval(days => l.duration_days) end
  where id = auth.uid();
  return l.plan;
end $$;
revoke execute on function public.redeem_license from anon;

-- v1.6 — Dokumen penting (jalankan sekali di SQL Editor SEBELUM aplikasi versi ini tayang).
-- Hanya menambah tabel, fungsi, dan bucket baru; tidak mengubah data atau aturan yang sudah ada.
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users on delete cascade default auth.uid(),
  title text not null check (char_length(title) between 1 and 80),
  folder text not null check (char_length(folder) between 1 and 30),
  files jsonb not null default '[]'::jsonb,   -- [{ path, type, size }]
  created_at timestamptz not null default now()
);
create index if not exists documents_owner_idx on public.documents(owner_id, created_at desc);
alter table public.documents enable row level security;
revoke all on public.documents from anon;
grant select, insert, update, delete on public.documents to authenticated;
drop policy if exists "dokumen: pemilik" on public.documents;
create policy "dokumen: pemilik" on public.documents for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());

-- Berkas: privat, maksimal 4 MB per berkas, hanya foto JPEG dan PDF. Jalur: <user_id>/<dokumen>/<berkas>
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 4194304, array['image/jpeg', 'application/pdf']) on conflict (id) do nothing;

-- Ruang per akun 10 MB. Unggahan dokumen juga berhenti bila seluruh penyimpanan (termasuk foto nota) mencapai 800 MB,
-- supaya tetap di bawah batas paket gratis Supabase (1 GB). Naikkan 838860800 bila paketnya sudah ditingkatkan.
create or replace function public.dokumen_muat() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(sum((o.metadata->>'size')::bigint) filter (where o.bucket_id = 'documents' and (storage.foldername(o.name))[1] = auth.uid()::text), 0) < 10485760
     and coalesce(sum((o.metadata->>'size')::bigint), 0) < 838860800
  from storage.objects o;
$$;
revoke execute on function public.dokumen_muat() from public, anon;
grant execute on function public.dokumen_muat() to authenticated;

drop policy if exists "dokumen: baca" on storage.objects;
create policy "dokumen: baca" on storage.objects for select to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "dokumen: unggah" on storage.objects;
create policy "dokumen: unggah" on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text and public.dokumen_muat());
drop policy if exists "dokumen: hapus" on storage.objects;
create policy "dokumen: hapus" on storage.objects for delete to authenticated
  using (bucket_id = 'documents' and (storage.foldername(name))[1] = auth.uid()::text);
