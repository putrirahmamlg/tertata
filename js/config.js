// ===== KONFIGURASI APLIKASI =====
// Kosongkan SUPABASE_URL & SUPABASE_ANON_KEY untuk "Mode Lokal" (data hanya di HP, tanpa login).
// Isi keduanya untuk mengaktifkan akun, mode pasangan real-time, lisensi, dan scan nota AI.
// Lihat README.md bagian "Setup Supabase".
export const CONFIG = {
  APP_NAME: 'Tertata',
  SUPABASE_URL: '',
  SUPABASE_ANON_KEY: '',
  // Link tempat pembeli membeli lisensi (misal halaman OrderHero / Scalev kamu)
  BUY_URL: '',
  // Kuota scan AI per bulan untuk pemegang lisensi
  AI_SCAN_QUOTA: 150,
};
