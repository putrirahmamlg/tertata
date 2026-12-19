// ===== KONFIGURASI APLIKASI =====
// Kosongkan SUPABASE_URL & SUPABASE_ANON_KEY untuk "Mode Lokal" (data hanya di HP, tanpa login).
// Isi keduanya untuk mengaktifkan akun, mode pasangan real-time, lisensi, dan scan nota AI.
// Lihat README.md bagian "Setup Supabase".
export const CONFIG = {
  APP_NAME: 'Tertata',
  SUPABASE_URL: 'https://bbxzxcwxadsblgyhhrer.supabase.co',
  // Jalur proxy di domain Tertata (vercel.json) agar tetap bisa login walau provider memblokir supabase.co. Kosongkan untuk koneksi langsung.
  SUPABASE_PROXY: '/sb',
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJieHp4Y3d4YWRzYmxneWhocmVyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYxMDE2OTAsImV4cCI6MjExMTY3NzY5MH0.FQlsHht1x5UL2vMiXD3QXMMBBYl-GwNg876TViUJYcE',
  // Link tempat pembeli membeli lisensi (misal halaman OrderHero / Scalev kamu)
  BUY_URL: '',
  // Kuota scan AI per bulan untuk pemegang lisensi
  AI_SCAN_QUOTA: 50,
  // Kuota catat suara per hari (dihitung di server; angka ini hanya untuk tampilan)
  VOICE_QUOTA: 2, VOICE_PLUS_QUOTA: 20,
  // Link beli Suara+ (langganan kuota suara 1 bulan)
  VOICE_PLUS_URL: 'https://pu3digital.orderhero.id/form/tertata-suara-plus',
};
