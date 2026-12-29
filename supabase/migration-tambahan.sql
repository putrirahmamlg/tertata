-- v1.7 — Fitur tambahan berbayar: kunci Dokumen Penting (sekali bayar) dan jatah foto Jurnal + paket 50 foto (sekali beli).
-- Jalankan di SQL Editor SEBELUM aplikasi versi ini tayang. Aman dijalankan ulang. Butuh migration-dokumen.sql.
-- Kolom baru tidak masuk "grant update", jadi tidak bisa diubah pengguna.
alter table public.profiles add column if not exists dokumen_at timestamptz;      -- terisi = Dokumen Penting terbuka selamanya
alter table public.profiles add column if not exists foto_tambahan int not null default 0; -- jumlah foto tambahan yang pernah dibeli

-- Unggah dokumen: harus sudah membuka fitur, dan ruangnya cukup. Melihat dan menghapus dokumen lama tetap bisa.
create or replace function public.dokumen_muat() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.dokumen_at is not null)
     and coalesce(sum((o.metadata->>'size')::bigint) filter (where o.bucket_id = 'documents' and (storage.foldername(o.name))[1] = auth.uid()::text), 0) < 10485760
     and coalesce(sum((o.metadata->>'size')::bigint), 0) < 838860800
  from storage.objects o;
$$;
revoke execute on function public.dokumen_muat() from public, anon;
grant execute on function public.dokumen_muat() to authenticated;

-- Jatah foto Jurnal: 10 per bulan kalender (WIB). Lebihnya memakai foto tambahan yang dibeli, tanpa masa berlaku.
-- Pemakaian dihitung dari berkas di receipts/<user_id>/jurnal/, jadi tidak ada angka yang bisa melenceng.
create or replace function public.foto_jurnal() returns json
language sql stable security definer set search_path = '' as $$
  with b as (select to_char(o.created_at at time zone 'Asia/Jakarta', 'YYYY-MM') as bulan, count(*)::int as n from storage.objects o
      where o.bucket_id = 'receipts' and o.name like auth.uid()::text || '/jurnal/%' group by 1),
    x as (select coalesce((select n from b where bulan = to_char(now() at time zone 'Asia/Jakarta', 'YYYY-MM')), 0) as n,
      greatest(0, coalesce((select p.foto_tambahan from public.profiles p where p.id = auth.uid()), 0) - coalesce((select sum(greatest(0, n - 10)) from b), 0))::int as tambahan)
  select json_build_object('gratis', greatest(0, 10 - n), 'tambahan', tambahan) from x;
$$;
create or replace function public.foto_jurnal_boleh() returns boolean
language sql stable security definer set search_path = '' as $$
  select (j->>'gratis')::int + (j->>'tambahan')::int > 0 from (select public.foto_jurnal() as j) x;
$$;
revoke execute on function public.foto_jurnal(), public.foto_jurnal_boleh() from public, anon;
grant execute on function public.foto_jurnal(), public.foto_jurnal_boleh() to authenticated;
-- "restrictive" = syarat tambahan di atas aturan "nota: unggah"; foto nota dan bucket lain tidak terpengaruh
drop policy if exists "jurnal: jatah foto" on storage.objects;
create policy "jurnal: jatah foto" on storage.objects as restrictive for insert to authenticated
  with check (case when bucket_id = 'receipts' and (storage.foldername(name))[2] = 'jurnal' then public.foto_jurnal_boleh() else true end);

-- redeem_license: sama seperti sebelumnya, ditambah kode 'dokumen' dan 'foto_50'
create or replace function public.redeem_license(p_code text) returns text
language plpgsql security definer set search_path = public as $$
declare l licenses%rowtype; p profiles%rowtype;
begin
  select * into l from licenses where code = upper(trim(p_code)) for update;
  if not found then raise exception 'Kode lisensi tidak valid'; end if;
  if l.redeemed_by is not null and l.redeemed_by <> auth.uid() then raise exception 'Kode lisensi sudah dipakai akun lain'; end if;
  select * into p from profiles where id = auth.uid() for update;
  if l.plan = 'dokumen' then
    if l.redeemed_by is not null then return l.plan; end if;
    if p.dokumen_at is not null then raise exception 'Dokumen Penting di akunmu sudah terbuka, kode ini tidak diperlukan'; end if;
    update licenses set redeemed_by = auth.uid(), redeemed_at = now() where code = l.code;
    update profiles set dokumen_at = now() where id = auth.uid();
    return l.plan;
  end if;
  if l.plan = 'foto_50' then
    if l.redeemed_by is not null then raise exception 'Kode ini sudah kamu pakai. Untuk menambah foto lagi, beli kode baru ya'; end if;
    update licenses set redeemed_by = auth.uid(), redeemed_at = now() where code = l.code;
    update profiles set foto_tambahan = foto_tambahan + 50 where id = auth.uid();
    return l.plan;
  end if;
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
