// Logika ibadah: jadwal sholat (Kemenag via Aladhan), log harian, statistik.
import { store, kv } from './store.js';
import { todayISO } from './ui.js';

export const SHOLAT = [['subuh', 'Subuh', 'Fajr'], ['dzuhur', 'Dzuhur', 'Dhuhr'], ['ashar', 'Ashar', 'Asr'], ['maghrib', 'Maghrib', 'Maghrib'], ['isya', 'Isya', 'Isha']];
export const STATUS = { jamaah: ['🕌', 'Berjamaah'], tepat: ['✅', 'Tepat waktu'], telat: ['⏰', 'Terlambat'], qadha: ['🔁', 'Qadha'], halangan: ['🌸', 'Berhalangan'] };
export const SUNNAH = [['tahajud', '🌙 Tahajud'], ['dhuha', '☀️ Dhuha'], ['rawatib', '🤲 Rawatib'], ['witir', '✨ Witir'], ['almulk', '📖 Al-Mulk'], ['alkahfi', '📗 Al-Kahfi (Jumat)'], ['dzikirpagi', '🌅 Dzikir pagi'], ['dzikirpetang', '🌇 Dzikir petang']];
export const PUASA = { ramadhan: ['🌙', 'Ramadhan'], qadha: ['🔁', 'Qadha'], senin_kamis: ['📅', 'Senin-Kamis'], ayyamul_bidh: ['🌕', 'Ayyamul Bidh'], arafah: ['🕋', 'Arafah'], sunnah: ['✨', 'Sunnah lain'] };
export const QURAN_PAGES = 604;

export const settings = () => ({ khatam_days: 30, page_pos: 0, hafalan: {}, qadha_debt: 0, notif: false, ...(store.profile?.ibadah || {}) });
export const saveSettings = patch => store.saveProfile({ ibadah: { ...settings(), ...patch } });

const logId = date => (store.mode === 'cloud' ? `${store.user.id}_${date}` : date);
export const myLogs = () => store.data.ibadah_logs.filter(l => store.mode !== 'cloud' || l.owner_id === store.user.id);
export const getLog = (date = todayISO()) => myLogs().find(l => l.date === date) || { id: logId(date), date, sholat: {}, sunnah: {}, tilawah: 0, puasa: null, dzikir: {} };
export const saveLog = log => store.save('ibadah_logs', { ...log, id: log.id || logId(log.date) });
export const partnerLog = (date = todayISO()) => store.partner && store.data.ibadah_logs.find(l => l.owner_id === store.partner.id && l.date === date);

export const sholatDone = log => SHOLAT.filter(([k]) => log.sholat?.[k] && log.sholat[k] !== 'halangan').length;

/* ---------- Daftar amalan & dzikir yang bisa diatur sendiri ---------- */
export const sunnahList = () => settings().sunnah_list || SUNNAH.map(([k, l]) => ({ k, l }));
export const dzikirList = () => (settings().dzikir_list?.length ? settings().dzikir_list : DZIKIR);
export const newKey = p => p + Date.now().toString(36) + Math.random().toString(36).slice(2, 5);

// Skor ibadah harian untuk grafik: wajib (sholat 5 waktu + puasa Ramadhan/qadha) dan sunnah
// (amalan yang dicentang, tilawah, dzikir, puasa sunnah).
export function ibadahScore(log) {
  const puasaWajib = log.puasa === 'ramadhan' || log.puasa === 'qadha';
  const wajib = sholatDone(log) + (puasaWajib ? 1 : 0);
  const amalan = Object.values(log.sunnah || {}).filter(Boolean).length;
  const dz = Object.values(log.dzikir || {}).reduce((a, b) => a + (+b || 0), 0);
  const sunnah = amalan + ((+log.tilawah || 0) > 0 ? 1 : 0) + (dz > 0 ? 1 : 0) + (log.puasa && !puasaWajib ? 1 : 0);
  return { wajib, sunnah, total: wajib + sunnah, amalan, tilawah: +log.tilawah || 0, dzikir: dz };
}

export function streak() {
  let n = 0; const d = new Date();
  const iso = x => new Date(x - x.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  if (sholatDone(getLog(iso(d))) < 5) d.setDate(d.getDate() - 1); // hari ini belum lengkap → mulai dari kemarin
  for (let i = 0; i < 400; i++) { const l = getLog(iso(d)); const ok = SHOLAT.every(([k]) => l.sholat?.[k]); if (!ok) break; n++; d.setDate(d.getDate() - 1); }
  return n;
}
export function lastDays(n = 7) {
  const out = []; for (let i = n - 1; i >= 0; i--) { const d = new Date(); d.setDate(d.getDate() - i);
    const iso = new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); out.push({ iso, d, log: getLog(iso) }); }
  return out;
}

/* ---------- Jadwal sholat ---------- */
// method=20 → Kementerian Agama Republik Indonesia
async function fetchMonth(loc, y, m) {
  const key = `jadwal:${loc.lat?.toFixed?.(2) ?? loc.city}:${y}-${m}`;
  const cached = await kv.get(key); if (cached) return cached;
  const base = 'https://api.aladhan.com/v1/';
  const url = loc.lat != null ? `${base}calendar/${y}/${m}?latitude=${loc.lat}&longitude=${loc.lng}&method=20`
    : `${base}calendarByCity/${y}/${m}?city=${encodeURIComponent(loc.city)}&country=Indonesia&method=20`;
  const r = await fetch(url); if (!r.ok) throw new Error('Gagal mengambil jadwal sholat');
  const j = await r.json(); if (j.code !== 200) throw new Error('Lokasi tidak ditemukan');
  const days = j.data.map(d => ({
    date: d.date.gregorian.date.split('-').reverse().join('-'),
    hijri: `${d.date.hijri.day} ${d.date.hijri.month.en} ${d.date.hijri.year}`, hday: +d.date.hijri.day, hmonth: +d.date.hijri.month.number,
    times: Object.fromEntries([['imsak', 'Imsak'], ...SHOLAT.map(([k, , en]) => [k, en]), ['terbit', 'Sunrise']].map(([k, en]) => [k, d.timings[en].slice(0, 5)])),
  }));
  await kv.set(key, days); return days;
}
export async function jadwalHariIni() {
  const loc = settings().loc; if (!loc) return null;
  const t = todayISO(); const [y, m] = t.split('-').map(Number);
  const days = await fetchMonth(loc, y, m);
  const today = days.find(d => d.date === t);
  let tomorrow = days.find(d => d.date > t);
  if (!tomorrow) { try { const nx = m === 12 ? [y + 1, 1] : [y, m + 1]; tomorrow = (await fetchMonth(loc, ...nx))[0]; } catch {} }
  return { today, tomorrow, loc };
}
export function nextPrayer(j) {
  if (!j?.today) return null; const now = new Date(); const hm = now.getHours() * 60 + now.getMinutes();
  const toMin = s => { const [h, mi] = s.split(':').map(Number); return h * 60 + mi; };
  for (const [k, label] of SHOLAT) { const t = toMin(j.today.times[k]); if (t > hm) return { k, label, time: j.today.times[k], mins: t - hm }; }
  if (j.tomorrow) { const t = toMin(j.tomorrow.times.subuh); return { k: 'subuh', label: 'Subuh', time: j.tomorrow.times.subuh, mins: 1440 - hm + t, besok: true }; }
  return null;
}
export const fmtMins = m => (m >= 60 ? `${Math.floor(m / 60)} jam ${m % 60} mnt` : `${m} menit`);

/* ---------- Pengingat (saat aplikasi terbuka) ---------- */
let notifTimer;
export function startReminder(j) {
  clearInterval(notifTimer);
  if (!settings().notif || !('Notification' in window) || Notification.permission !== 'granted' || !j?.today) return;
  let lastFired = '';
  notifTimer = setInterval(() => {
    const now = new Date(); const hm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const hit = SHOLAT.find(([k]) => j.today.times[k] === hm);
    if (hit && lastFired !== hit[0]) { lastFired = hit[0];
      navigator.serviceWorker?.ready.then(r => r.showNotification(`Waktunya sholat ${hit[1]} 🕌`, { body: `${hm} · ${j.loc.label || j.loc.city}`, icon: 'icons/icon-192.png', tag: 'adzan' }))
        .catch(() => new Notification(`Waktunya sholat ${hit[1]} 🕌`)); }
  }, 20000);
}

export const SURAH = ['Al-Fatihah', 'Al-Baqarah', 'Ali Imran', 'An-Nisa', 'Al-Maidah', 'Al-An\'am', 'Al-A\'raf', 'Al-Anfal', 'At-Taubah', 'Yunus', 'Hud', 'Yusuf', 'Ar-Ra\'d', 'Ibrahim', 'Al-Hijr', 'An-Nahl', 'Al-Isra', 'Al-Kahfi', 'Maryam', 'Taha',
  'Al-Anbiya', 'Al-Hajj', 'Al-Mu\'minun', 'An-Nur', 'Al-Furqan', 'Asy-Syu\'ara', 'An-Naml', 'Al-Qasas', 'Al-Ankabut', 'Ar-Rum', 'Luqman', 'As-Sajdah', 'Al-Ahzab', 'Saba', 'Fatir', 'Yasin', 'As-Saffat', 'Sad', 'Az-Zumar', 'Gafir',
  'Fussilat', 'Asy-Syura', 'Az-Zukhruf', 'Ad-Dukhan', 'Al-Jasiyah', 'Al-Ahqaf', 'Muhammad', 'Al-Fath', 'Al-Hujurat', 'Qaf', 'Az-Zariyat', 'At-Tur', 'An-Najm', 'Al-Qamar', 'Ar-Rahman', 'Al-Waqi\'ah', 'Al-Hadid', 'Al-Mujadilah', 'Al-Hasyr', 'Al-Mumtahanah',
  'As-Saff', 'Al-Jumu\'ah', 'Al-Munafiqun', 'At-Tagabun', 'At-Talaq', 'At-Tahrim', 'Al-Mulk', 'Al-Qalam', 'Al-Haqqah', 'Al-Ma\'arij', 'Nuh', 'Al-Jinn', 'Al-Muzzammil', 'Al-Muddassir', 'Al-Qiyamah', 'Al-Insan', 'Al-Mursalat', 'An-Naba', 'An-Nazi\'at', 'Abasa',
  'At-Takwir', 'Al-Infitar', 'Al-Mutaffifin', 'Al-Insyiqaq', 'Al-Buruj', 'At-Tariq', 'Al-A\'la', 'Al-Gasyiyah', 'Al-Fajr', 'Al-Balad', 'Asy-Syams', 'Al-Lail', 'Ad-Duha', 'Asy-Syarh', 'At-Tin', 'Al-Alaq', 'Al-Qadr', 'Al-Bayyinah', 'Az-Zalzalah', 'Al-Adiyat',
  'Al-Qari\'ah', 'At-Takasur', 'Al-Asr', 'Al-Humazah', 'Al-Fil', 'Quraisy', 'Al-Ma\'un', 'Al-Kausar', 'Al-Kafirun', 'An-Nasr', 'Al-Lahab', 'Al-Ikhlas', 'Al-Falaq', 'An-Nas'];

export const DZIKIR = [
  { k: 'tasbih', ar: 'سُبْحَانَ اللّٰهِ', l: 'Subhanallah', n: 33 }, { k: 'tahmid', ar: 'اَلْحَمْدُ لِلّٰهِ', l: 'Alhamdulillah', n: 33 },
  { k: 'takbir', ar: 'اَللّٰهُ أَكْبَرُ', l: 'Allahu Akbar', n: 34 }, { k: 'istighfar', ar: 'أَسْتَغْفِرُ اللّٰهَ', l: 'Astaghfirullah', n: 100 },
  { k: 'tahlil', ar: 'لَا إِلٰهَ إِلَّا اللّٰهُ', l: 'La ilaha illallah', n: 100 }, { k: 'sholawat', ar: 'اَللّٰهُمَّ صَلِّ عَلٰى مُحَمَّدٍ', l: 'Sholawat', n: 100 },
];
