// Data planner: halaman harian/mingguan/bulanan/catatan + pengaturan alat tulis.
import { store, uid } from './store.js';

export const MOODS = [['😄', 'Senang'], ['🙂', 'Baik'], ['😐', 'Biasa'], ['😔', 'Sedih'], ['😣', 'Lelah']];
export const DEFAULT_HABITS = [{ k: 'air', n: 'Minum 8 gelas', i: '💧' }, { k: 'olahraga', n: 'Olahraga', i: '🏃‍♀️' }, { k: 'baca', n: 'Membaca', i: '📚' }, { k: 'tidur', n: 'Tidur cukup', i: '😴' }];
export const TEMPLATES = { polos: 'Polos', garis: 'Bergaris', kotak: 'Kotak-kotak', titik: 'Titik (dotted)', cornell: 'Cornell', jadwal: 'Jadwal harian', todo: 'To-do list', syukur: 'Jurnal syukur' };
export const COVERS = ['#E88AA6', '#A9C8E8', '#C9A26B', '#8A9A6B', '#9D8DF1', '#2F8F9D', '#F4A261', '#1E1E1E'];

// Semua alat yang tersedia. Pengguna bisa menyalakan/mematikan & mengurutkan.
export const TOOLS = {
  pena: ['✒️', 'Pena'], pensil: ['✏️', 'Pensil'], stabilo: ['🖍️', 'Stabilo'], penghapus: ['🧽', 'Penghapus'],
  garis: ['📏', 'Garis lurus'], kotak: ['⬜', 'Kotak'], lingkaran: ['⭕', 'Lingkaran'], teks: ['🔤', 'Teks'],
  stiker: ['🌟', 'Stiker'], pilih: ['✋', 'Pindah/hapus'], laser: ['🔴', 'Laser pointer'],
};
export const DEFAULT_TOOLS = ['pena', 'stabilo', 'penghapus', 'garis', 'teks', 'stiker', 'pilih'].map(k => ({ k, on: true }))
  .concat(['pensil', 'kotak', 'lingkaran', 'laser'].map(k => ({ k, on: false })));
export const DEFAULT_COLORS = ['#2B2B2B', '#E05A6D', '#3B82F6', '#2F9D78', '#F2A33A', '#9D6BE0'];
// Paket stiker eksklusif pembeli (file SVG di /stickers)
export const STICKER_PACK = ['lunas', 'gajian', 'hemat', 'sedekah', 'alhamdulillah', 'bismillah', 'penting', 'jangan-lupa', 'tagihan', 'belanja', 'me-time', 'target', 'hati', 'bintang', 'bunga', 'bulan', 'koin', 'centang', 'kilau', 'kopi', 'rumah', 'masjid', 'washi-rose', 'washi-sage', 'washi-butter'];
export const STICKERS = ['⭐', '🌸', '💖', '✨', '🌷', '🍀', '☕', '📌', '✅', '❗', '💡', '🎯', '🎉', '🌙', '☀️', '🌈', '🐱', '🐻', '🍓', '🎀', '📚', '💪', '🕌', '🤲'];

// Penanda warna di kalender bulanan (mis. masa haid). Bisa diubah/ditambah pengguna.
export const DEFAULT_MARKS = [{ k: 'haid', n: 'Haid', i: '🌸', c: '#E05A6D' }, { k: 'penting', n: 'Momen penting', i: '⭐', c: '#F2A33A' },
  { k: 'libur', n: 'Libur / cuti', i: '🌴', c: '#2F9D78' }, { k: 'sehat', n: 'Kontrol / sakit', i: '🩺', c: '#3B82F6' }];
export const MARK_COLORS = ['#E05A6D', '#F2A33A', '#2F9D78', '#3B82F6', '#9D6BE0', '#E88AA6', '#2F8F9D', '#8A6B4E'];
export const pset = () => ({ habits: DEFAULT_HABITS, tools: DEFAULT_TOOLS, colors: DEFAULT_COLORS, stylusOnly: false, marks: DEFAULT_MARKS, ...(store.profile?.planner || {}) });
export const savePset = patch => store.savePart('planner', patch);

const mine = () => store.data.planner_pages.filter(p => store.mode !== 'cloud' || p.owner_id === store.user.id);
const idFor = key => (store.mode === 'cloud' ? `${store.user.id}_${key}` : key);
export const getPage = (key, defaults = {}) => mine().find(p => p.key === key) ||
  { id: idFor(key), key, tasks: [], schedule: [], notes: '', habits: {}, mood: null, ink: [], stickers: [], texts: [], template: 'polos', ...defaults };
export const savePage = page => store.save('planner_pages', { ...page, id: page.id || idFor(page.key) });
export const removePage = id => store.remove('planner_pages', id);
export const notebooks = () => mine().filter(p => p.key.startsWith('note:') && !p.key.includes('~p')).sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
export const newNoteKey = () => 'note:' + uid();

/* ---------- Buku catatan banyak halaman: note:<id> = hal. 1, note:<id>~p2 = hal. 2, dst. ---------- */
export const noteBase = key => key.split('~p')[0];
export const notePageNo = key => +(key.split('~p')[1] || 1);
export const notePageKey = (base, n) => (n <= 1 ? base : `${base}~p${n}`);
export function notePageCount(base) {
  const subs = mine().filter(p => p.key.startsWith(base + '~p')).map(p => notePageNo(p.key));
  return Math.max(getPage(base).meta?.pages || 1, ...subs, 1);
}
export async function addNotePage(base) {
  const b = getPage(base); const n = notePageCount(base) + 1;
  b.meta = { ...(b.meta || {}), pages: n }; await savePage(b);
  await savePage({ ...getPage(notePageKey(base, n)), title: b.title, cover: b.cover, template: b.template });
  return notePageKey(base, n);
}
export async function removeNotebook(base) {
  for (const p of mine().filter(p => p.key === base || p.key.startsWith(base + '~p'))) await removePage(p.id);
}
export async function removeNotePage(base, n) { // hanya halaman terakhir (> 1) yang bisa dihapus agar nomor tidak loncat
  const p = mine().find(x => x.key === notePageKey(base, n)); if (p) await removePage(p.id);
  const b = getPage(base); b.meta = { ...(b.meta || {}), pages: n - 1 }; await savePage(b);
}

export const dayKey = iso => 'day:' + iso;
export function weekStart(iso) { const d = new Date(iso + 'T00:00'); const off = (d.getDay() + 6) % 7; d.setDate(d.getDate() - off); return toISO(d); }
export const toISO = d => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
export const addDays = (iso, n) => { const d = new Date(iso + 'T00:00'); d.setDate(d.getDate() + n); return toISO(d); };
export const weekKey = iso => 'week:' + weekStart(iso);
export const monthKey = ym => 'month:' + ym;

/* ---------- Penanda tanggal (disimpan di meta halaman harian) ---------- */
export const dayMarks = iso => getPage(dayKey(iso)).meta?.marks || [];
export async function setDayMarks(iso, marks) {
  const p = getPage(dayKey(iso)); p.meta = { ...(p.meta || {}), marks: [...new Set(marks)] }; p.date = p.date || iso; return savePage(p);
}
export const toggleDayMark = (iso, k) => { const m = dayMarks(iso); return setDayMarks(iso, m.includes(k) ? m.filter(x => x !== k) : [...m, k]); };
// Kelompokkan tanggal berurutan jadi rentang: ['2026-12-03','2026-12-04','2026-12-05','2026-12-09'] → [[3,5],[9,9]]
export function dayRanges(isos) {
  const n = isos.map(d => +d.slice(8)).sort((a, b) => a - b); const out = [];
  for (const x of n) { const last = out[out.length - 1]; if (last && x === last[1] + 1) last[1] = x; else out.push([x, x]); }
  return out;
}

/* ---------- Diary / buku harian ---------- */
export const DIARY_TAGS = {
  momen: ['✨', 'Momen'], ultah: ['🎂', 'Ulang tahun'], keluarga: ['👨‍👩‍👧', 'Keluarga'], belanja: ['🛍️', 'Belanja besar'],
  kerja: ['💼', 'Kerja/Usaha'], ibadah: ['🕌', 'Ibadah'], jalan: ['✈️', 'Jalan-jalan'], kesehatan: ['🩺', 'Kesehatan'], curhat: ['💭', 'Curhat'],
};
export const newDiaryKey = () => 'diary:' + uid();
export function diaryEntries() {
  const own = mine().filter(p => p.key.startsWith('diary:')).map(p => ({ ...p, kind: 'diary' }));
  // catatan dari planner harian ikut tampil di timeline
  const dayNotes = mine().filter(p => p.key.startsWith('day:') && (p.notes || '').trim()).map(p => ({ ...p, kind: 'daynote', date: p.key.slice(4), title: '', meta: {} }));
  return [...own, ...dayNotes].sort((a, b) => (b.date + (b.created_at || '')).localeCompare(a.date + (a.created_at || '')));
}
// Pertanyaan jurnal: satu per hari, berputar; bisa diganti atau dilewati.
export const QUESTIONS = ['Hal kecil apa yang bikin kamu tersenyum hari ini?', 'Siapa yang bikin harimu lebih ringan?', 'Apa yang kamu syukuri dari hari ini?', 'Apa yang akhirnya kamu mulai?',
  'Apa yang ingin kamu ingat dari hari ini?', 'Bagian mana dari hari ini yang paling tenang?', 'Apa yang bikin kamu bangga pada dirimu?', 'Doa apa yang paling sering kamu ucapkan belakangan ini?',
  'Apa yang kamu pelajari hari ini?', 'Obrolan apa yang masih kamu ingat?', 'Apa yang sedang kamu tunggu?', 'Makanan apa yang paling enak hari ini?', 'Apa yang ingin kamu lepaskan malam ini?',
  'Kebaikan siapa yang kamu terima hari ini?', 'Kapan kamu merasa paling jadi dirimu sendiri?', 'Apa yang bikin capek, dan apa yang menolongmu?', 'Uang yang kamu keluarkan hari ini, mana yang paling berarti?',
  'Tempat mana yang bikin kamu betah hari ini?', 'Apa yang ingin kamu katakan ke orang rumah?', 'Kebiasaan kecil apa yang berhasil kamu jaga?', 'Apa yang dulu kamu doakan dan sekarang sudah ada?',
  'Apa yang mau kamu lakukan berbeda besok?', 'Lagu, ayat, atau kalimat apa yang menemanimu hari ini?', 'Hal apa yang hampir kamu lupa syukuri?', 'Apa yang kamu tunda, dan kenapa?',
  'Siapa yang sedang kamu rindukan?', 'Apa keputusan kecil yang kamu syukuri?', 'Apa yang bikin rumah terasa rumah hari ini?', 'Kalau hari ini punya judul, apa judulnya?', 'Apa yang ingin kamu maafkan?', 'Apa satu hal yang cukup untuk hari ini?'];
export function questionFor(iso, skip = 0) {
  if (!skip && iso.slice(5) === '01-01') return 'Satu kalimat untuk menemani tahunmu?';
  if (!skip && iso.slice(5) === '12-31') return 'Apa yang paling kamu syukuri dari tahun ini?';
  const [y, m, d] = iso.split('-').map(Number); const n = Math.round(Date.UTC(y, m - 1, d) / 864e5);
  return QUESTIONS[(n + skip) % QUESTIONS.length];
}
/* Surat untuk diri sendiri: satu per tahun, key 'surat:2027', dibuka 31 Desember tahun itu. Yang ditulis di bulan Desember untuk akhir tahun depan. */
export const letters = () => mine().filter(p => /^surat:\d{4}$/.test(p.key) && p.meta?.buka).sort((a, b) => a.key.localeCompare(b.key));
export const letterTarget = (today = toISO(new Date())) => +today.slice(0, 4) + (today.slice(5, 7) === '12' ? 1 : 0);
const md = iso => iso.slice(5);
export function upcomingYearly(days = 30, today = toISO(new Date())) {
  const y = +today.slice(0, 4);
  return mine().filter(p => p.key.startsWith('diary:') && p.meta?.yearly && p.date).map(p => {
    let next = `${y}-${md(p.date)}`; if (next < today) next = `${y + 1}-${md(p.date)}`;
    const left = Math.round((new Date(next) - new Date(today)) / 864e5);
    return { p, next, left, years: +next.slice(0, 4) - +p.date.slice(0, 4) };
  }).filter(x => x.left <= days).sort((a, b) => a.left - b.left);
}
export const onThisDay = (today = toISO(new Date())) => diaryEntries().filter(e => e.date && md(e.date) === md(today) && e.date.slice(0, 4) < today.slice(0, 4));
