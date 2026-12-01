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
export const STICKERS = ['⭐', '🌸', '💖', '✨', '🌷', '🍀', '☕', '📌', '✅', '❗', '💡', '🎯', '🎉', '🌙', '☀️', '🌈', '🐱', '🐻', '🍓', '🎀', '📚', '💪', '🕌', '🤲'];

export const pset = () => ({ habits: DEFAULT_HABITS, tools: DEFAULT_TOOLS, colors: DEFAULT_COLORS, stylusOnly: false, ...(store.profile?.planner || {}) });
export const savePset = patch => store.saveProfile({ planner: { ...pset(), ...patch } });

const mine = () => store.data.planner_pages.filter(p => store.mode !== 'cloud' || p.owner_id === store.user.id);
const idFor = key => (store.mode === 'cloud' ? `${store.user.id}_${key}` : key);
export const getPage = (key, defaults = {}) => mine().find(p => p.key === key) ||
  { id: idFor(key), key, tasks: [], schedule: [], notes: '', habits: {}, mood: null, ink: [], stickers: [], texts: [], template: 'polos', ...defaults };
export const savePage = page => store.save('planner_pages', { ...page, id: page.id || idFor(page.key) });
export const removePage = id => store.remove('planner_pages', id);
export const notebooks = () => mine().filter(p => p.key.startsWith('note:')).sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
export const newNoteKey = () => 'note:' + uid();

export const dayKey = iso => 'day:' + iso;
export function weekStart(iso) { const d = new Date(iso + 'T00:00'); const off = (d.getDay() + 6) % 7; d.setDate(d.getDate() - off); return toISO(d); }
export const toISO = d => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
export const addDays = (iso, n) => { const d = new Date(iso + 'T00:00'); d.setDate(d.getDate() + n); return toISO(d); };
export const weekKey = iso => 'week:' + weekStart(iso);
export const monthKey = ym => 'month:' + ym;
