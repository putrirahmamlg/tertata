import { store } from './store.js';
import { todayISO } from './ui.js';

export const thisMonth = () => todayISO().slice(0, 7);
export const catById = id => store.data.categories.find(c => c.id === id) || { name: 'Lainnya', icon: '📦', color: '#ADB5BD' };
export const walletById = id => store.data.wallets.find(w => w.id === id);
export const myCategories = type => store.data.categories.filter(c => (!c.owner_id || !store.user || c.owner_id === store.user.id) && (!type || c.type === type)).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));

export function txOf({ month, wallet } = {}) {
  return store.data.transactions.filter(t => (!month || (t.date || '').startsWith(month)) && (!wallet || wallet === 'all' || t.wallet_id === wallet))
    .sort((a, b) => (b.date + b.created_at).localeCompare(a.date + a.created_at));
}
// Transfer antar dompet disimpan sebagai 2 baris: transfer_out (dompet asal) & transfer_in (dompet tujuan).
// Tidak dihitung sebagai pemasukan/pengeluaran, tapi tetap mengubah saldo tiap dompet.
export const isTransfer = t => t.type === 'transfer_out' || t.type === 'transfer_in';
export const sign = t => (t.type === 'income' || t.type === 'transfer_in' ? 1 : -1);
export function summary(month = thisMonth(), wallet) {
  const list = txOf({ month, wallet }); let inc = 0, exp = 0;
  list.forEach(t => { if (isTransfer(t)) return; t.type === 'income' ? (inc += +t.amount) : (exp += +t.amount); });
  return { inc, exp, net: inc - exp, list };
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
  const [y, m] = month.split('-').map(Number); const days = new Date(y, m, 0).getDate();
  const arr = Array.from({ length: days }, () => 0);
  txOf({ month, wallet }).filter(t => t.type === 'expense').forEach(t => { const d = +t.date.slice(8, 10); arr[d - 1] += +t.amount; });
  return arr;
}
export const shiftMonth = (ym, n) => { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };
