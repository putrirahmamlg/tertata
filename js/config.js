// ===== KONFIGURASI APLIKASI =====
// Kosongkan SUPABASE_URL & SUPABASE_ANON_KEY untuk "Mode Lokal" (data hanya di HP, tanpa login).
// Isi keduanya untuk mengaktifkan akun, mode pasangan real-time, lisensi, dan scan nota AI.
// Lihat README.md bagian "Setup Supabase".
export const CONFIG = {
  APP_NAME: 'Tertata',
  SUPABASE_URL: 'https://bbxzxcwxadsblgyhhrer.supabase.co',
  // Jalur proxy di domain Tertata (vercel.json) agar tetap bisa login walau provider memblokir supabase.co. Kosongkan untuk koneksi langsung.
  SUPABASE_PROXY: '/sb',
  // Publishable key (pengganti anon key lama yang dihentikan Supabase awal 2027). Aman dilihat publik; data dijaga RLS.
  SUPABASE_ANON_KEY: 'sb_publishable_FUY7jJg0E1xWa2gelvqpXw_veNAfWea',
  // Link tempat pembeli membeli lisensi (misal halaman OrderHero / Scalev kamu)
  BUY_URL: 'https://pu3digital.orderhero.id/form/tertata?utm_source=aplikasi&utm_medium=halaman-lisensi&utm_campaign=aplikasi-tertata&utm_content=tombol-beli',
  // Jalur coba gratis (tertata-nine.vercel.app/?coba=gratis). Pengguna lama, pembeli, dan pengguna dari iklan tidak tersentuh.
  BUY_TRIAL_URL: 'https://pu3digital.orderhero.id/form/tertata?utm_source=aplikasi&utm_campaign=coba-gratis&utm_content=lifetime',
  // Link paket 1 bulan (kode plan 'pro', 30 hari)
  BUY_MONTHLY_URL: 'https://pu3digital.orderhero.id/form/tertata-bulanan?utm_source=aplikasi&utm_campaign=coba-gratis&utm_content=bulanan',
  PRICE_LIFETIME: 'Rp99.000', PRICE_MONTHLY: 'Rp20.000',
  // Jalur ?coba=gratis: gratis selamanya, fitur di FREE_LOCKED terbuka setelah membeli paket (penjelasannya di FITUR_PAKET, paywall.js).
  FREE_LOCKED: ['scan', 'suara', 'planner', 'grafik', 'berdua', 'rutin', 'target'],
  // Yang mulai mencoba sebelum FREE_SINCE dijanjikan 14 hari semua fitur terbuka; sesudah itu mereka ikut versi gratis selamanya.
  FREE_SINCE: '2026-12-28T14:16:00+07:00', TRIAL_DAYS: 14,
  // Jatah gratis per hari untuk akun pencoba lama yang masih dalam 14 hari: 1 scan AI dan 1 catat suara (dihitung di server)
  FREE_AI_DAILY: 1,
  // Kuota scan AI per bulan untuk pemegang lisensi
  AI_SCAN_QUOTA: 50,
  // Kuota catat suara per hari (dihitung di server; angka ini hanya untuk tampilan)
  VOICE_QUOTA: 2, VOICE_PLUS_QUOTA: 20,
  // Link beli Suara+ (langganan kuota suara 1 bulan)
  VOICE_PLUS_URL: 'https://pu3digital.orderhero.id/form/tertata-suara-plus',
  // Fitur tambahan sekali bayar, berlaku untuk semua akun termasuk pemegang lisensi (hak belinya dicatat dan dijaga server, migration-tambahan.sql)
  DOKUMEN_URL: 'https://pu3digital.orderhero.id/form/tertata-dokumen?utm_source=aplikasi&utm_campaign=fitur-tambahan&utm_content=dokumen', PRICE_DOKUMEN: 'Rp25.000',
  FOTO_URL: 'https://pu3digital.orderhero.id/form/tertata-foto-jurnal?utm_source=aplikasi&utm_campaign=fitur-tambahan&utm_content=foto-jurnal', PRICE_FOTO: 'Rp15.000',
  // Foto Jurnal gratis per bulan, dan isi satu paket tambahan (tanpa masa berlaku)
  FOTO_GRATIS: 10, FOTO_PAKET: 50,
  // false = jatah foto Jurnal belum berlaku (tanpa batas, tanpa tawaran). Ubah ke true hanya setelah migration-tambahan.sql jalan.
  FOTO_JATAH: false,
};
