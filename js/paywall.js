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
    const url = b.dataset.buy === 'lifetime' ? CONFIG.BUY_TRIAL_URL : CONFIG.BUY_MONTHLY_URL;
    url ? window.open(url, '_blank', 'noopener') : toast('Link pembelian paket ini belum dipasang');
  });
}

// Fitur yang terkunci di versi gratis (store.fiturTerkunci). Sisanya terbuka.
export const FITUR_PAKET = {
  berdua: ['💑', 'Catat berdua', 'Suami catat di HP-nya, kamu langsung lihat di HP-mu. Ada dompet bersama dan target bersama.'],
  rutin: ['🔁', 'Transaksi rutin', 'Cicilan, listrik, dan SPP cukup diatur sekali. Tertata mencatatnya sendiri sesuai jadwal.'],
  grafik: ['📊', 'Grafik pengeluaran', 'Lihat uangmu paling banyak habis ke mana, per hari, per kategori, dan setahun penuh.'],
  target: ['🏦', 'Target tabungan', 'Pasang target dana darurat, liburan, atau sekolah anak, lalu lihat perlu menyisihkan berapa tiap bulan.'],
  scan: ['📷', 'Foto struk', 'Foto struknya, lalu toko, tanggal, total, dan rincian belanja terisi sendiri.'],
  suara: ['🎙', 'Catat pakai suara', 'Cukup bilang “beli seblak 20 ribu”, Tertata langsung mencatatnya.'],
  dokumen: ['🗂️', 'Dokumen penting', 'Simpan foto atau PDF KTP, KK, ijazah, dan BPKB di satu tempat, rapi per folder.'],
  planner: ['📒', 'Planner & jurnal', 'To-do, kebiasaan, jadwal mingguan, jurnal harian, dan halaman tulis tangan dengan stiker.'],
};
export const kunciHTML = k => { const [ikon, nama, isi] = FITUR_PAKET[k];
  return `<div class="card tint center"><div style="font-size:2.4rem">${ikon}</div><h2 style="margin:6px 0 4px">${nama}</h2><p class="small muted" style="margin:0">${isi}</p>
    <p class="small" style="margin:10px 0 0"><b>🔒 Terbuka setelah pilih paket</b></p><div style="text-align:left">${plansHTML()}</div>
    <a class="btn line block" style="margin-top:12px" href="#/lisensi">Sudah punya kode lisensi</a></div>`; };

// lembar pilihan paket untuk fitur yang dibuka lewat tombol, bukan lewat halaman
export const kunciSheet = k => sheet(kunciHTML(k), (el, close) => { bindPlans(el); el.querySelector('a[href]').addEventListener('click', close); });

const JATAH = `${CONFIG.FREE_AI_DAILY} scan AI dan ${CONFIG.FREE_AI_DAILY} catat suara gratis setiap hari`;

// sebab: kosong = masa coba habis, 'scan' / 'suara' = jatah gratis hari ini sudah terpakai. lain = tombol pilihan kedua.
export function paywall(sebab, lain) {
  if (document.querySelector('[data-paywall]')) return;
  const akun = store.mode === 'cloud', bulanan = store.access().why === 'bulanan';
  const [judul, isi] = sebab ? [`${sebab === 'scan' ? 'Scan AI' : 'Catat suara'} gratis hari ini sudah terpakai`, `Besok kamu dapat jatah gratis lagi. Mau lanjut sekarang? Pilih paket: scan AI ${CONFIG.AI_SCAN_QUOTA} kali per bulan dan catat suara ${CONFIG.VOICE_QUOTA} kali sehari.`]
    : [bulanan ? 'Masa aktif bulananmu sudah selesai' : 'Masa coba gratismu sudah selesai', `Catatanmu aman dan tetap bisa dilihat. ${akun ? `Kamu masih dapat ${JATAH}.` : `Daftar akun gratis untuk tetap dapat ${JATAH}.`} Untuk mencatat sepuasnya, pilih paket.`];
  sheet(`<div data-paywall><h2>${judul}</h2><p class="muted" style="margin:6px 0 0">${isi}</p>
    ${plansHTML()}
    ${lain ? `<button class="btn ghost block" style="margin-top:12px" data-lain>${lain.label}</button>` : ''}
    ${akun ? '' : '<a class="btn ghost block" style="margin-top:12px" href="#/akun" data-tutup>Daftar akun gratis</a>'}
    <a class="btn line block" style="margin-top:10px" href="#/lisensi" data-tutup>Sudah punya kode lisensi</a></div>`,
  (el, close) => { bindPlans(el); el.querySelectorAll('[data-tutup]').forEach(a => a.addEventListener('click', close));
    el.querySelector('[data-lain]')?.addEventListener('click', () => { close(); lain.go(); }); });
}

// Kartu beranda: hanya muncul saat masa coba, saat paket bulanan hampir habis, atau sesudah habis.
export function accessCard() {
  const a = store.access();
  const card = (t, s, b) => `<div class="card tint" style="margin-bottom:14px"><b>${t}</b><p class="small muted" style="margin:4px 0 10px">${s}</p><a class="btn sm" href="#/lisensi">${b}</a></div>`;
  if (a.state === 'trial') return card(a.days <= 1 ? 'Hari terakhir coba gratis' : `Coba gratis: sisa ${a.days} hari`, `Catat keuangan, planner, jurnal, dan ibadah terbuka sampai ${tgl(a.until)}.`, 'Lihat pilihan paket');
  if (a.state === 'gratis') return card(a.bulananHabis ? 'Masa aktif bulananmu sudah selesai' : 'Kamu memakai versi gratis', 'Catat keuangan dan ibadah gratis selamanya. Foto struk, catat suara, planner, dan fitur lainnya terbuka dengan paket.', 'Lihat pilihan paket');
  if (a.state === 'locked') return card(a.why === 'bulanan' ? 'Masa aktif bulananmu sudah selesai' : 'Masa coba gratismu sudah selesai', `Ibadah tetap bisa dipakai, dan ${store.mode === 'cloud' ? 'kamu dapat' : 'dengan akun gratis kamu dapat'} ${JATAH}.`, 'Pilih paket');
  if (a.state === 'premium' && a.until && a.days <= 5) return card(a.days <= 1 ? 'Paket bulananmu berakhir hari ini' : `Paket bulananmu tinggal ${a.days} hari`, `Aktif sampai ${tgl(a.until)}. Beli lagi sekarang, sisa harinya tetap dihitung.`, 'Perpanjang');
  return '';
}
