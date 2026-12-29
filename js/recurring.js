// Transaksi rutin: pengeluaran/pemasukan yang tercatat otomatis (mis. sedekah subuh Rp5.000 tiap hari).
// Aturan disimpan di profil (ikut sinkron antar-HP); transaksinya dibuat saat aplikasi dibuka.
import { store, fixedId } from './store.js';
import { pset, savePset } from './planner.js';
import { todayISO } from './ui.js';

export const RFREQ = { daily: 'Setiap hari', weekly: 'Setiap minggu', monthly: 'Setiap bulan' };
export const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
export const rules = () => pset().recurring || [];
export const saveRules = list => savePset({ recurring: list });

const iso = d => new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
export function describeRule(r) {
  if (r.freq === 'weekly') return `Setiap ${HARI[r.dow ?? 1]}`;
  if (r.freq === 'monthly') return `Setiap tanggal ${r.dom || 1}`;
  return 'Setiap hari';
}
function matches(r, d) {
  if (r.freq === 'weekly') return d.getDay() === (r.dow ?? 1);
  if (r.freq === 'monthly') { const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); return d.getDate() === Math.min(r.dom || 1, last); }
  return true;
}

// Tanggal yang transaksinya dihapus/dipindah pengguna tidak dicatat ulang.
export async function skipRecurring(t) {
  const list = rules(); if (!list.some(r => r.id === t.items?.recurring)) return;
  await saveRules(list.map(r => r.id === t.items.recurring ? { ...r, skip: [...new Set([...(r.skip || []), t.date])] } : r));
}

let running = false;
export async function runRecurring() {
  if (running || !store.profile?.onboarded || store.locked() || store.fiturTerkunci('rutin')) return 0; running = true; let made = 0;
  try {
    const today = todayISO();
    for (const r of rules()) {
      if (r.active === false || !r.amount || !r.wallet_id || !store.data.wallets.some(w => w.id === r.wallet_id)) continue;
      const done = new Set([...(r.skip || []), ...store.data.transactions.filter(t => t.items?.recurring === r.id).map(t => t.date)]);
      const d = new Date((r.start || today) + 'T00:00'); let guard = 0;
      while (iso(d) <= today && guard++ < 400) {
        const ds = iso(d);
        if (matches(r, d) && !done.has(ds) && made < 62) {
          await store.save('transactions', { id: await fixedId(r.id + ds), type: r.type || 'expense', amount: +r.amount, category_id: store.data.categories.some(c => c.id === r.category_id) ? r.category_id : null, // kategori yang sudah dihapus ditolak server
             wallet_id: r.wallet_id,
            merchant: r.name, note: 'Tercatat otomatis (transaksi rutin)', date: ds, items: { recurring: r.id } });
          done.add(ds); made++;
        }
        d.setDate(d.getDate() + 1);
      }
    }
  } catch (e) { console.warn('transaksi rutin', e); }
  running = false; return made;
}
let timer;
export function startRecurring() { clearInterval(timer); runRecurring(); timer = setInterval(runRecurring, 30 * 60 * 1000); }
