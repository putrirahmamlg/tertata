# 🌸 Tertata: Planner, Keuangan & Ibadah

Aplikasi web (PWA) yang bisa di-install di HP seperti aplikasi biasa. Tampilannya mengikuti kepribadian pengguna.

## Fitur versi 1.0
- **Onboarding + kuis kepribadian** yang memilihkan 1 dari 7 tema: Soft Pastel, Minimalis, Dark Academia, Cute Kawaii, Earthy Boho, Ocean Calm, dan Midnight Focus
- **Kustomisasi**: warna aksen, font, bentuk sudut, pola latar, serta susunan kartu beranda
- **Keuangan**: catat pemasukan/pengeluaran, multi-dompet, kategori + budget bulanan dengan peringatan, grafik harian & donat kategori, target tabungan, dan ekspor CSV
- **Scan nota hybrid**
  - *Gratis*: OCR offline di HP (Tesseract), tanpa API key
  - *Premium*: AI Gemini membaca toko, tanggal, total, dan rincian item. API key aman di server
- **Mode pasangan (suami-istri)**: kode undangan, Dompet Bersama, target bersama, sinkron real-time, dan notifikasi saat pasangan mencatat. Dompet pribadi tetap privat
- **Lisensi sekali bayar** (`lifetime`), dengan sistem langganan (`pro` + masa berlaku) yang sudah disiapkan
- **Tracking Ibadah** (v1.1)
  - Jadwal sholat otomatis (standar Kemenag RI) dengan hitung mundur dan pengingat
  - Checklist 5 waktu (berjamaah, tepat waktu, terlambat, qadha, berhalangan), streak, dan grafik 7 hari
  - Amalan sunnah: tahajud, dhuha, rawatib, witir, Al-Mulk, Al-Kahfi, dzikir pagi/petang
  - Tilawah dengan posisi halaman/juz, target khatam, dan saran jumlah halaman per hari
  - Kalender puasa (Ramadhan, qadha, Senin-Kamis, Ayyamul Bidh, Arafah) dan penghitung hutang qadha
  - Tasbih digital (6 dzikir, bergetar tiap putaran) dan tracker hafalan 114 surat
  - Sedekah yang tersambung ke menu Keuangan, plus progres ibadah pasangan dan tombol "Ingatkan" via WhatsApp
- Bisa dibuka **offline**

- **Planner** (v1.2)
  - Harian: mood, to-do berjam, kebiasaan, catatan
  - Mingguan: fokus minggu ini, ringkasan per hari, habit tracker
  - Bulanan: kalender mood & tugas, target bulanan
  - Buku catatan dengan sampul & 8 template kertas
  - Kanvas tulis tangan: pena (peka tekanan stylus), pensil, stabilo, penghapus, garis/kotak/lingkaran, teks, stiker emoji & foto, laser pointer, undo/redo, ekspor PNG
  - Toolbar bisa diatur (tambah/sembunyikan/urutkan alat), warna kustom, mode stylus saja
- **Jurnal** (dulu Diary, `js/views/journal.js`): baris `diary:` yang sama ditampilkan sebagai buku tempel, satu pertanyaan per hari (`meta.q`), dan surat bersegel per tahun (key `surat:2027`; segelnya hanya di tampilan aplikasi). Foto jurnal baru masuk folder pengguna sendiri.
- **Diary / buku harian** (v1.3): timeline kejadian per bulan, label (ulang tahun, belanja besar, keluarga, dll), foto, pencarian, pengingat momen tahunan, "hari ini di tahun lalu", dan catatan harian planner ikut tampil
- Input manual lebih cepat: tombol nominal cepat & kategori otomatis dari nama toko

---

## Cara pakai cepat (Mode Lokal)
Tanpa setup apa pun, aplikasi langsung bisa dipakai. Data tersimpan di HP saja, scan memakai OCR offline.

## Setup lengkap (akun, pasangan, lisensi, scan AI)

### 1. Buat project Supabase (gratis)
1. Daftar di https://supabase.com → **New project**
2. Buka **SQL Editor** → tempel isi `supabase/schema.sql` → **Run**. File ini aman dijalankan ulang setiap ada update.
3. Buka **Project Settings → API**, salin **Project URL** dan **publishable key** (`sb_publishable_...`)
4. Isi keduanya di `js/config.js`:
   ```js
   SUPABASE_URL: 'https://xxxx.supabase.co',
   SUPABASE_ANON_KEY: 'sb_publishable_...',
   ```
5. *(Opsional)* Di **Authentication → Providers → Email**, matikan "Confirm email" supaya pembeli bisa langsung masuk tanpa verifikasi email.

### 2. Aktifkan Scan AI (Gemini)
1. Buat API key di https://aistudio.google.com/apikey dan aktifkan billing supaya tidak terkena limit gratis
2. Install Supabase CLI, lalu jalankan dari folder ini:
   ```bash
   supabase login
   supabase link --project-ref <ref-project-kamu>
   supabase secrets set GEMINI_API_KEY=<key-kamu>
   supabase functions deploy scan-receipt
   ```
   Opsional: `supabase secrets set AI_SCAN_QUOTA=50 GEMINI_MODEL=gemini-3.1-flash-lite`

Perkiraan biaya: ±Rp25–40 per scan. Kuota default 50 scan/bulan per pengguna, jadi biaya maksimal sekitar Rp2.000/pengguna/bulan.

### 3. Hosting
- **Vercel / Netlify** (bisa untuk repo private): Import repo → Framework "Other" → Deploy. Tidak perlu build command.
- **GitHub Pages**: Settings → Pages → Branch `main` / root. Untuk akun gratis, repo harus public.

Setelah online, pembeli membuka link di HP, lalu memilih menu browser → **Tambahkan ke Layar Utama**.

### 4. Menjual lisensi
1. Jalankan `supabase/generate-licenses.sql` di SQL Editor untuk membuat 50 kode (`TTA-XXXX-XXXX`)
2. Kirim 1 kode ke setiap pembeli, misalnya otomatis lewat OrderHero/Scalev setelah pembayaran
3. Pembeli login → **Atur → Lisensi & Scan AI** → masukkan kode. Satu kode hanya untuk satu akun.
4. Isi `BUY_URL` di `js/config.js` dengan link halaman jualanmu

**Pindah ke langganan nanti:** buat kode dengan `plan = 'pro'` dan `duration_days = 30`. Masa aktif otomatis bertambah setiap kode baru dimasukkan. Pembeli lifetime lama tidak terpengaruh.

**Coba gratis 14 hari:** jalankan `supabase/migration-coba-gratis.sql`, deploy fungsi baru `scan-gratis` dan `voice-gratis` (fungsi lama `scan-receipt` dan `voice-entry` tidak diubah), baru tayangkan aplikasinya. Akun jalur coba mendapat 1 scan AI + 1 catat suara per hari (`FREE_AI_DAILY`). Hanya berlaku untuk orang baru yang masuk lewat link `/?coba=gratis`. Akun lama, pembeli, dan pengguna dari iklan (`trial_until` kosong) tidak tersentuh. Setelah habis, keuangan/planner/diary hanya bisa dilihat, ibadah tetap terbuka. Pratinjau keadaan habis: tambahkan `?coba=habis` (tidak berlaku di domain utama).

---

## Struktur
```
index.html, manifest.webmanifest, sw.js   → kerangka PWA
css/app.css                                → gaya (semua warna lewat variabel tema)
js/config.js                               → konfigurasi
js/themes.js                               → tema kepribadian & kuis
js/store.js                                → data lokal (IndexedDB) / cloud (Supabase realtime)
js/ocr.js                                  → OCR offline + parser struk Indonesia + panggilan AI
js/views/*                                 → halaman
supabase/schema.sql                        → tabel, keamanan (RLS), fungsi pasangan & lisensi
supabase/functions/scan-receipt            → server scan AI
```

Keamanan: pengguna tidak bisa mengubah `plan` atau kuota sendiri karena kolom tersebut dikunci di database, dan API key Gemini hanya ada di server.

**Dokumen penting:** jalankan `supabase/migration-dokumen.sql` sebelum menayangkan aplikasinya. Foto/PDF disimpan di bucket privat `documents` (10 MB per akun, 4 MB per berkas; unggahan berhenti saat total penyimpanan 800 MB). Batas di `js/documents.js` dan di SQL harus sama.
