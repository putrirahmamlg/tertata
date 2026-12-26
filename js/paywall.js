// Masa coba & pilihan paket: kartu di beranda, pilihan paket, dan lembar "masa coba selesai".
import { store } from './store.js';
import { sheet, toast, fmtDate } from './ui.js';
import { CONFIG } from './config.js';

const tgl = d => fmtDate(new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10));

export const plansHTML = () => `<div class="grid2 plans" style="align-items:stretch;margin-top:12px">
  <button class="tile plan" data-buy="lifetime" style="text-align:left;border:2px solid var(--accent);color:inherit;font:inherit"><span class="badge">Paling hemat</span>
    <div style="margin-top:8px"><b>Seumur hidup</b></div><div style="font-size:1.25rem;font-weight:800">${CONFIG.PRICE_LIFETIME}</div><div class="small muted">Sekali bayar, tanpa biaya bulanan</div></button>
  <button class="tile plan" data-buy="monthly" style="text-align:left;color:inherit;font:inherit"><span class="badge soft">Lebih ringan</span>
    <div style="margin-top:8px"><b>1 bulan</b></div><div style="font-size:1.25rem;font-weight:800">${CONFIG.PRICE_MONTHLY}</div><div class="small muted">Tidak ada tagihan otomatis</div></button></div>`;

export function bindPlans(el) {
  el.querySelectorAll('[data-buy]').forEach(b => b.onclick = () => {
    const url = b.dataset.buy === 'lifetime' ? CONFIG.BUY_URL : CONFIG.BUY_MONTHLY_URL;
    url ? window.open(url, '_blank', 'noopener') : toast('Link pembelian paket ini belum dipasang');
  });
}

export function paywall() {
  if (document.querySelector('[data-paywall]')) return;
  const bulanan = store.access().why === 'bulanan';
  sheet(`<div data-paywall><h2>${bulanan ? 'Masa aktif bulananmu sudah selesai' : 'Masa coba gratismu sudah selesai'}</h2>
    <p class="muted" style="margin:6px 0 0">Catatanmu aman dan tetap bisa dilihat, transaksimu juga bisa diunduh. Pilih paket untuk mulai mencatat lagi.</p>
    ${plansHTML()}
    <a class="btn line block" style="margin-top:12px" href="#/lisensi" data-code>Sudah punya kode lisensi</a></div>`,
  (el, close) => { bindPlans(el); el.querySelector('[data-code]').addEventListener('click', close); });
}

// Kartu beranda: hanya muncul saat masa coba, saat paket bulanan hampir habis, atau sesudah habis.
export function accessCard() {
  const a = store.access();
  const card = (t, s, b) => `<div class="card tint" style="margin-bottom:14px"><b>${t}</b><p class="small muted" style="margin:4px 0 10px">${s}</p><a class="btn sm" href="#/lisensi">${b}</a></div>`;
  if (a.state === 'trial') return card(a.days <= 1 ? 'Hari terakhir coba gratis' : `Coba gratis: sisa ${a.days} hari`, `Keuangan, planner, diary, dan ibadah terbuka sampai ${tgl(a.until)}.`, 'Lihat pilihan paket');
  if (a.state === 'locked') return card(a.why === 'bulanan' ? 'Masa aktif bulananmu sudah selesai' : 'Masa coba gratismu sudah selesai', 'Catatanmu aman dan tetap bisa dilihat. Ibadah tetap bisa dipakai seperti biasa.', 'Pilih paket');
  if (a.state === 'premium' && a.until && a.days <= 5) return card(a.days <= 1 ? 'Paket bulananmu berakhir hari ini' : `Paket bulananmu tinggal ${a.days} hari`, `Aktif sampai ${tgl(a.until)}. Beli lagi sekarang, sisa harinya tetap dihitung.`, 'Perpanjang');
  return '';
}
