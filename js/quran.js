// Data Al-Qur'an: teks Utsmani (Tanzil) + terjemah Kemenag lewat api.alquran.cloud (gratis, tanpa API key).
// Audio murottal per ayat dari CDN Islamic Network. Data yang sudah dibuka disimpan di HP (IndexedDB) supaya bisa dibaca offline.
import { kv } from './store.js';
import { SURAH, settings, saveSettings, getLog, saveLog, sunnahList, QURAN_PAGES } from './ibadah.js';
import { todayISO } from './ui.js';

const API = 'https://api.alquran.cloud/v1/';
const AR = 'quran-uthmani', ID = 'id.indonesian';
export const audioUrl = n => `https://cdn.islamic.network/quran/audio/128/ar.alafasy/${n}.mp3`;
export const BISMILLAH = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ';

export const AYAT = [7, 286, 200, 176, 120, 165, 206, 75, 129, 109, 123, 111, 43, 52, 99, 128, 111, 110, 98, 135, 112, 78, 118, 64, 77, 227, 93, 88, 69, 60, 34, 30, 73, 54, 45, 83, 182, 88, 75, 85, 54, 53, 89, 59, 37, 35, 38, 29, 18, 45, 60, 49, 62, 55, 78, 96, 29, 22, 24, 13, 14, 11, 11, 18, 12, 12, 30, 52, 52, 44, 28, 28, 20, 56, 40, 31, 50, 40, 46, 42, 29, 19, 36, 25, 22, 17, 19, 26, 30, 20, 15, 21, 11, 8, 8, 19, 5, 8, 8, 11, 11, 8, 3, 9, 5, 4, 7, 3, 6, 3, 5, 4, 5, 6];
// awal setiap juz: [surah, ayat]
export const JUZ = [[1, 1], [2, 142], [2, 253], [3, 93], [4, 24], [4, 148], [5, 83], [6, 111], [7, 88], [8, 41], [9, 93], [11, 6], [12, 53], [15, 1], [17, 1], [18, 75], [21, 1], [23, 1], [25, 21], [27, 56], [29, 46], [33, 31], [36, 28], [39, 32], [41, 47], [46, 1], [51, 31], [58, 1], [67, 1], [78, 1]];
const MAKKIYAH = new Set([1, 6, 7, 10, 11, 12, 14, 15, 16, 17, 18, 19, 20, 21, 23, 25, 26, 27, 28, 29, 30, 31, 32, 34, 35, 36, 37, 38, 39, 40, 41, 42, 43, 44, 45, 46, 50, 51, 52, 53, 54, 56, 67, 68, 69, 70, 71, 72, 73, 74, 75, 77, 78, 79, 80, 81, 82, 83, 84, 85, 86, 87, 88, 89, 90, 91, 92, 93, 94, 95, 96, 97, 100, 101, 102, 103, 104, 105, 106, 107, 108, 109, 111, 112, 113, 114]);
export const surahInfo = n => ({ n, name: SURAH[n - 1], ayat: AYAT[n - 1], type: MAKKIYAH.has(n) ? 'Makkiyah' : 'Madaniyah' });

async function getJSON(url) {
  const r = await fetch(url); if (!r.ok) throw new Error('Gagal memuat Al-Qur\'an');
  const j = await r.json(); if (j.code !== 200) throw new Error('Gagal memuat Al-Qur\'an'); return j.data;
}

// Gabungkan teks Arab + terjemah jadi daftar ayat yang seragam.
function merge(ar, id) {
  return ar.map((a, i) => {
    const s = a.surah?.number; let text = a.text.replace(/^﻿/, '');
    // ayat 1 setiap surah (kecuali Al-Fatihah) diawali basmalah di data Tanzil: dipisah agar tampil sebagai judul
    if (a.numberInSurah === 1 && s !== 1) { const w = text.split(/\s+/);
      if (w.length > 4 && w[0].replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '') === 'بسم') text = w.slice(4).join(' '); }
    return { n: a.number, s, a: a.numberInSurah, p: a.page, j: a.juz, sajda: !!a.sajda, ar: text, id: id[i]?.text || '' };
  });
}

// kind: 'surah' | 'juz' | 'hal'
export async function loadAyat(kind, num) {
  const key = `quran:v1:${kind}:${num}`;
  const cached = await kv.get(key); if (cached) return cached;
  let ayat;
  if (kind === 'surah') {
    const [ar, id] = await getJSON(`${API}surah/${num}/editions/${AR},${ID}`);
    ar.ayahs.forEach(a => (a.surah = { number: ar.number })); ayat = merge(ar.ayahs, id.ayahs);
  } else {
    const path = kind === 'juz' ? 'juz' : 'page';
    const [ar, id] = await Promise.all([getJSON(`${API}${path}/${num}/${AR}`), getJSON(`${API}${path}/${num}/${ID}`)]);
    ayat = merge(ar.ayahs, id.ayahs);
  }
  await kv.set(key, ayat); return ayat;
}

/* ---------- Penanda terakhir baca + sambungan ke tilawah ---------- */
export const bookmark = () => settings().quran_mark || null;
export const prefs = () => ({ terjemah: true, size: 1, ...JSON.parse(localStorage.getItem('quran_prefs') || '{}') });
export const setPrefs = p => localStorage.setItem('quran_prefs', JSON.stringify({ ...prefs(), ...p }));

// Simpan penanda di ayat x. Kalau halamannya maju dari posisi tilawah, selisihnya dicatat ke tilawah hari ini.
// Lompatan jauh (mis. baca Al-Kahfi hari Jumat) tidak dihitung otomatis: pengguna memilih mode-nya.
export const JUMP_LIMIT = 20;
export function pagesAhead(x) { const pos = settings().page_pos || 0; return x.p - pos; }
// mode: 'add' (catat selisih halaman ke tilawah hari ini) | 'move' (pindahkan posisi khatam saja) | 'none' (penanda saja)
export async function markRead(x, { mode = 'add' } = {}) {
  const s = settings(); const pos = s.page_pos || 0;
  const patch = { quran_mark: { s: x.s, a: x.a, p: x.p, n: x.n, at: todayISO() } };
  let added = 0;
  if (mode !== 'none' && x.p > pos) {
    if (mode === 'add') { added = x.p - pos; const l = getLog(); l.tilawah = (+l.tilawah || 0) + added; await saveLog(l); }
    if (x.p >= QURAN_PAGES) Object.assign(patch, { page_pos: 0, khatam_count: (s.khatam_count || 0) + 1, khatam_start: todayISO() });
    else Object.assign(patch, { page_pos: x.p, khatam_start: s.khatam_start || todayISO() });
  }
  await saveSettings(patch); return added;
}

// Selesai membaca Al-Mulk / Al-Kahfi → centang amalan sunnah yang sama (kalau ada di daftar pengguna).
export async function tickSunnah(surah) {
  const k = { 18: 'alkahfi', 67: 'almulk' }[surah]; if (!k || !sunnahList().some(x => x.k === k)) return false;
  const l = getLog(); if (l.sunnah?.[k]) return false; l.sunnah = { ...l.sunnah, [k]: true }; await saveLog(l); return true;
}
