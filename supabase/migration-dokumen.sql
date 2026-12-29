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
