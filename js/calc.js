import { store } from './store.js';
import { todayISO } from './ui.js';

/* ---------- Periode keuangan ----------
   Bawaan: tanggal 1 s.d. akhir bulan. Bila pengguna memilih tanggal mulai (mis. tanggal gajian 25),
   periode '2026-11' = 25 Nov – 24 Des. Kunci periode = bulan tempat periode DIMULAI. */
const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
export const periodStartDay = () => Math.max(1, Math.min(28, +(store.profile?.planner?.period_start) || 1));
const pad = n => String(n).padStart(2, '0');
const addMonth = (ym, d) => { const [y, m] = ym.split('-').map(Number); const t = new Date(y, m - 1 + d, 1); return `${t.getFullYear()}-${pad(t.getMonth() + 1)}`; };
export function periodRange(month) { const S = periodStartDay(); return [`${month}-${pad(S)}`, `${addMonth(month, 1)}-${pad(S)}`]; } // [mulai, sebelum]
export const periodOf = iso => { const S = periodStartDay(); return +iso.slice(8, 10) >= S ? iso.slice(0, 7) : addMonth(iso.slice(0, 7), -1); };
export const thisMonth = () => periodOf(todayISO());
export function periodLabel(month) {
  const S = periodStartDay(); const [y, m] = month.split('-').map(Number);
  if (S === 1) return `${['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'][m - 1]} ${y}`;
  const n = new Date(y, m, 1); return `${S} ${BLN[m - 1]} – ${S - 1} ${BLN[n.getMonth()]} ${n.getFullYear()}`;
}
export const catById = id => store.data.categories.find(c => c.id === id) || { name: 'Lainnya', icon: '📦', color: '#ADB5BD' };
export const walletById = id => store.data.wallets.find(w => w.id === id);
export const myCategories = type => store.data.categories.filter(c => (!c.owner_id || !store.user || c.owner_id === store.user.id) && (!type || c.type === type)).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));

export function txOf({ month, wallet } = {}) {
  const [a, b] = month ? periodRange(month) : [];
  return store.data.transactions.filter(t => (!month || ((t.date || '') >= a && (t.date || '') < b)) && (!wallet || wallet === 'all' || t.wallet_id === wallet))
    .sort((a, b) => (b.date + b.created_at).localeCompare(a.date + a.created_at));
}
// Transfer antar dompet disimpan sebagai 2 baris: transfer_out (dompet asal) & transfer_in (dompet tujuan).
// Tidak dihitung sebagai pemasukan/pengeluaran, tapi tetap mengubah saldo tiap dompet.
export const isTransfer = t => t.type === 'transfer_out' || t.type === 'transfer_in';
// Saldo awal dompet: disimpan seperti transfer (mengubah saldo, bukan pemasukan/pengeluaran) dengan tanda items.opening.
export const isOpening = t => !!t.items?.opening;
export const openingFor = (walletId, target) => Math.round(target - store.data.transactions.filter(t => t.wallet_id === walletId && !isOpening(t)).reduce((s, t) => s + sign(t) * +t.amount, 0));
export const sign = t => (t.type === 'income' || t.type === 'transfer_in' ? 1 : -1);
export function summary(month = thisMonth(), wallet) {
  const list = txOf({ month, wallet }); let inc = 0, exp = 0;
  list.forEach(t => { if (isTransfer(t)) return; t.type === 'income' ? (inc += +t.amount) : (exp += +t.amount); });
  return { inc, exp, net: inc - exp, list };
}
// Uang yang dibawa dari periode sebelumnya → uang di akhir periode.
// carry = saldo tepat sebelum periode mulai; moved = saldo awal & transfer di periode ini (bukan pemasukan/pengeluaran).
// Selalu berlaku: sisa = carry + moved + inc - exp, dan untuk periode berjalan sama dengan saldo di menu Dompet.
export function sisaPeriode(month = thisMonth(), wallet) {
  const s = summary(month, wallet), mulai = periodRange(month)[0]; let carry = 0, moved = 0;
  txOf({ wallet }).forEach(t => { if ((t.date || '') < mulai) carry += sign(t) * t.amount; });
  s.list.forEach(t => { if (isTransfer(t)) moved += sign(t) * t.amount; });
  return { ...s, carry, moved, sisa: carry + moved + s.net };
}
export function totalBalance() {
  let b = 0; store.data.transactions.forEach(t => (b += sign(t) * t.amount)); return b;
}
// Saldo berjalan semua bulan (sama dengan angka di menu Dompet), termasuk sisa bulan-bulan lalu
export const walletsTotal = (wallet) => txOf({ wallet }).reduce((s, t) => s + sign(t) * t.amount, 0);
export function byCategory(month = thisMonth(), wallet) {
  const m = {}; txOf({ month, wallet }).filter(t => t.type === 'expense').forEach(t => (m[t.category_id] = (m[t.category_id] || 0) + +t.amount));
  return Object.entries(m).map(([id, v]) => ({ cat: catById(id), id, v })).sort((a, b) => b.v - a.v);
}
export function budgets(month = thisMonth()) {
  const spent = Object.fromEntries(byCategory(month).map(x => [x.id, x.v]));
  return myCategories('expense').filter(c => +c.budget > 0).map(c => ({ c, spent: spent[c.id] || 0, pct: (spent[c.id] || 0) / c.budget }))
    .sort((a, b) => b.pct - a.pct);
}
export function dailySeries(month = thisMonth(), wallet) {
  const [a, b] = periodRange(month); const start = new Date(a + 'T00:00'); const days = Math.round((new Date(b + 'T00:00') - start) / 864e5);
  const arr = Array.from({ length: days }, () => 0);
  txOf({ month, wallet }).filter(t => t.type === 'expense').forEach(t => { const i = Math.round((new Date(t.date + 'T00:00') - start) / 864e5); if (i >= 0 && i < days) arr[i] += +t.amount; });
  return arr;
}
export const shiftMonth = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
