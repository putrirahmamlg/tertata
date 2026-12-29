-- Buat 50 kode lisensi LIFETIME (sekali bayar). Jalankan di SQL Editor, lalu salin hasilnya.
-- Tiap kode hanya bisa dipakai 1 akun.
insert into public.licenses (code, plan)
select 'TTA-' || upper(substr(md5(random()::text), 1, 4)) || '-' || upper(substr(md5(random()::text), 1, 4)), 'lifetime'
from generate_series(1, 50)
on conflict do nothing
returning code;

-- Contoh nanti untuk LANGGANAN 30 hari:
-- insert into public.licenses (code, plan, duration_days)
-- select 'TTP-' || upper(substr(md5(random()::text),1,4)) || '-' || upper(substr(md5(random()::text),1,4)), 'pro', 30
-- from generate_series(1, 50) returning code;

-- Lihat kode yang belum terjual/terpakai:
-- select code, note from public.licenses where redeemed_by is null order by created_at;

-- Tandai kode sudah dikirim ke pembeli:
-- update public.licenses set note = 'Bu Rina 0812xxxx' where code = 'TTA-XXXX-XXXX';

-- Jadikan akunmu sendiri lifetime (ganti email):
-- update public.profiles set plan = 'lifetime' where id = (select id from auth.users where email = 'emailkamu@gmail.com');

-- Kode SUARA+ (kuota catat suara 20x/hari selama 30 hari). Pembeli harus sudah punya lisensi Tertata.
-- insert into public.licenses (code, plan, duration_days)
-- select 'TTS-' || upper(substr(md5(random()::text),1,4)) || '-' || upper(substr(md5(random()::text),1,4)), 'voice_plus', 30
-- from generate_series(1, 100) on conflict do nothing returning code;

-- Kode DOKUMEN PENTING (sekali bayar) dan 50 FOTO JURNAL (sekali beli). Berlaku untuk semua akun.
-- insert into public.licenses (code, plan)
-- select 'TTD-' || upper(substr(md5(random()::text),1,4)) || '-' || upper(substr(md5(random()::text),1,4)), 'dokumen'
-- from generate_series(1, 100) on conflict do nothing returning code;
-- insert into public.licenses (code, plan)
-- select 'TTF-' || upper(substr(md5(random()::text),1,4)) || '-' || upper(substr(md5(random()::text),1,4)), 'foto_50'
-- from generate_series(1, 100) on conflict do nothing returning code;
