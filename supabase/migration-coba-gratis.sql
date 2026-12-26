-- =========================================================
-- Coba gratis 14 hari + paket bulanan. Jalankan sekali di SQL Editor. Aman dijalankan ulang.
-- Akun yang sudah ada TIDAK tersentuh: trial_until mereka kosong = tidak pernah dikunci.
-- =========================================================
alter table public.profiles add column if not exists trial_until timestamptz;
-- (kolom ini tidak masuk daftar "grant update", jadi tidak bisa diubah pengguna)

-- Akun baru mendapat 14 hari. Bila sebelumnya sudah mencoba tanpa akun, dihitung sejak mulai mencoba.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_start timestamptz := now();
begin
  begin
    v_start := least(now(), coalesce((new.raw_user_meta_data->>'trial_start')::timestamptz, now()));
  exception when others then v_start := now(); -- isian aneh tidak boleh menggagalkan pendaftaran
  end;
  insert into public.profiles (id, name, trial_until)
  values (new.id, coalesce(new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)), v_start + interval '14 days')
  on conflict (id) do nothing;
  return new;
end $$;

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
