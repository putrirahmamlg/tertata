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
  // Kuota scan AI per bulan untuk pemegang lisensi
  AI_SCAN_QUOTA: 50,
  // Kuota catat suara per hari (dihitung di server; angka ini hanya untuk tampilan)
  VOICE_QUOTA: 2, VOICE_PLUS_QUOTA: 20,
  // Link beli Suara+ (langganan kuota suara 1 bulan)
  VOICE_PLUS_URL: 'https://pu3digital.orderhero.id/form/tertata-suara-plus',
};
