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
