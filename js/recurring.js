// Transaksi rutin: pengeluaran/pemasukan yang tercatat otomatis (mis. sedekah subuh Rp5.000 tiap hari).
// Aturan disimpan di profil (ikut sinkron antar-HP); transaksinya dibuat saat aplikasi dibuka.
import { store } from './store.js';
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
// ID tetap per aturan + tanggal: dua HP yang dibuka bersamaan tidak mencatat dobel.
async function fixedId(s) {
  if (!crypto.subtle) return undefined;
  const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

let running = false;
export async function runRecurring() {
  if (running || !store.profile?.onboarded) return 0; running = true; let made = 0;
  try {
    const today = todayISO();
    for (const r of rules()) {
      if (r.active === false || !r.amount || !r.wallet_id || !store.data.wallets.some(w => w.id === r.wallet_id)) continue;
      const done = new Set([...(r.skip || []), ...store.data.transactions.filter(t => t.items?.recurring === r.id).map(t => t.date)]);
      const d = new Date((r.start || today) + 'T00:00'); let guard = 0;
      while (iso(d) <= today && guard++ < 400) {
        const ds = iso(d);
        if (matches(r, d) && !done.has(ds) && made < 62) {
          await store.save('transactions', { id: await fixedId(r.id + ds), type: r.type || 'expense', amount: +r.amount, category_id: r.category_id || null, wallet_id: r.wallet_id,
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
