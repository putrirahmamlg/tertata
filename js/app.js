import { store, kv } from './store.js';
import { applyTheme } from './themes.js';
import { toast, rp, esc, todayISO } from './ui.js';
import { renderOnboarding } from './views/onboarding.js';
import { renderHome } from './views/home.js';
import { renderFinance, renderBudget, renderGoals, renderTxDetail, renderWallets, renderRecurring } from './views/finance.js';
import { startRecurring } from './recurring.js';
import { renderScan } from './views/scan.js';
import { renderSettings, renderTheme, renderHomeWidgets } from './views/settings.js';
import { renderAccount, renderCouple, renderLicense, renderBonus, renderNewPassword } from './views/account.js';
import { renderReminders } from './views/reminders.js';
import { start as startReminders } from './reminders.js';
import { renderSoon } from './views/soon.js';
import { renderIbadah } from './views/ibadah.js';
import { renderPlanner } from './views/planner.js';
import { renderQuran, stopAudio } from './views/quran.js';

const routes = {
  beranda: renderHome, keuangan: renderFinance, budget: renderBudget, target: renderGoals, dompet: renderWallets,
  transaksi: renderTxDetail, scan: renderScan, pengaturan: renderSettings, tema: renderTheme, widget: renderHomeWidgets,
  akun: renderAccount, 'sandi-baru': renderNewPassword, pasangan: renderCouple, lisensi: renderLicense, bonus: renderBonus,
  ibadah: renderIbadah, pengingat: renderReminders, rutin: renderRecurring,
  planner: renderPlanner, quran: renderQuran,
};

const view = () => document.getElementById('view');

// Sebelum store.init selesai belum diketahui apakah pengguna sudah masuk. iPhone bisa mengirim hashchange saat
// aplikasi baru dibuka; tanpa penjaga ini layar "Selamat datang" sempat tampil ke orang yang sudah punya akun.
let ready = false;
const SNAP_OK = /^(beranda|keuangan|budget|target|dompet|pengaturan|ibadah|planner)$/;
const LOADING = '<div class="center" style="padding-top:30vh"><div class="loader"></div><p class="small muted">Menghubungkan ke akunmu…</p></div>';
// Salinan terakhir hanya untuk dilihat (lihat store.js). Pindah halaman boleh, mengubah isi menunggu tersambung.
let hintAt = 0;
for (const ev of ['click', 'mousedown', 'pointerdown', 'touchstart', 'change', 'input', 'submit']) document.addEventListener(ev, e => {
  if (!store.syncing || !e.target.closest || e.target.closest('a[href^="#/"],[data-retry]')) return;
  if (!e.target.closest('#view,#topbar,#sheet-root')) return;
  e.stopPropagation(); if (ev === 'click' || ev === 'mousedown' || ev === 'submit') e.preventDefault();
  if (ev === 'click' && e.target.closest('button,a,input,label,select,textarea,[data-id],.item,.card') && Date.now() - hintAt > 2500) { hintAt = Date.now();
    toast(store.loadError ? '📶 Belum terhubung. Catatan bisa dilihat dulu, belum bisa diubah.' : 'Sebentar, sedang menyambungkan…'); }
}, { capture: true, passive: ev === 'touchstart' || ev === 'pointerdown' });
async function route(keepScroll = false) {
  if (!ready) return;
  if (store.loadError && !store.syncing) { document.body.classList.add('no-nav'); document.getElementById('topbar').innerHTML = '';
    view().innerHTML = `<div class="empty" style="padding-top:30vh"><div class="e">📶</div><p>Belum bisa menghubungkan ke akunmu. Aplikasi mencoba lagi otomatis.<br>Kamu tetap masuk dan catatanmu aman.</p><button class="btn" onclick="location.reload()">Coba lagi</button></div>`; return; }
  const y = window.scrollY;
  const [name, ...params] = (location.hash.replace(/^#\/?/, '') || 'beranda').split('/');
  document.getElementById('sheet-root').innerHTML = '';
  if (name !== 'quran') stopAudio();
  const needOnb = !store.profile?.onboarded;
  if (needOnb && name !== 'akun' && name !== 'sandi-baru') { document.body.classList.add('no-nav'); document.getElementById('topbar').innerHTML = ''; return renderOnboarding(view()); }
  document.body.classList.toggle('no-nav', false);
  document.querySelectorAll('.bottomnav a').forEach(a => a.classList.toggle('on', a.dataset.nav === name || name === 'quran' && a.dataset.nav === 'ibadah' || (name === 'budget' || name === 'target' || name === 'dompet' || name === 'rutin') && a.dataset.nav === 'keuangan'));
  // selagi menampilkan salinan terakhir, halaman yang langsung mengubah data menunggu sampai tersambung
  if (store.syncing && !SNAP_OK.test(name + (params.length ? '/' + params.join('/') : ''))) { document.getElementById('topbar').innerHTML = ''; view().innerHTML = LOADING; return; }
  const fn = routes[name] || renderHome;
  view().innerHTML = '';
  if (!keepScroll) window.scrollTo(0, 0);
  await fn(view(), ...params);
  if (keepScroll) window.scrollTo(0, y); // perubahan data (centang, simpan) tidak melempar layar ke atas
}
export const rerender = () => route();

let rerenderT, waiting = false;
const LIVE = /^#\/(scan|planner\/kanvas|ibadah\/dzikir|quran\/)/; // halaman yang memperbarui dirinya sendiri
const refreshView = (ms = 60) => { clearTimeout(rerenderT); rerenderT = setTimeout(() => {
  if (LIVE.test(location.hash)) return;
  // jangan ganggu orang yang sedang mengisi formulir: tampilan diperbarui begitu formulir ditutup / kolom ditinggalkan
  if (document.querySelector('.sheet') || document.activeElement?.matches('input:not([type=checkbox]):not([type=range]),textarea,select')) { waiting = true; return; }
  waiting = false; route(true); }, ms); };
store.on(() => { applyTheme(store.profile?.theme); refreshView(); });
window.addEventListener('sheet-closed', () => { if (waiting) refreshView(); });
document.addEventListener('focusout', () => { if (waiting) refreshView(250); });
// simpanan yang gagal selalu diberitahukan
window.addEventListener('unhandledrejection', e => { if (e.reason?.saveFailed) toast('⚠️ Belum tersimpan. ' + e.reason.message); });
// kembali dari latar belakang: ambil perubahan yang terlewat, dan segarkan layar bila hari sudah berganti
let hiddenAt = 0, day = todayISO();
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { hiddenAt = Date.now(); return; }
  if (day !== todayISO()) { day = todayISO(); refreshView(); }
  if (hiddenAt && Date.now() - hiddenAt > 60000 && store.profile?.onboarded) store.refresh().catch(() => {});
});

window.addEventListener('partner-tx', e => {
  const t = e.detail; if (t.type?.startsWith('transfer')) return; toast(`💑 ${store.partner?.name || 'Pasangan'} mencatat ${t.type === 'income' ? 'pemasukan' : 'pengeluaran'} ${rp(t.amount)}${t.merchant ? ' di ' + t.merchant : ''}`);
});
window.addEventListener('hashchange', () => route());

function syncBar(text) {
  let bar = document.querySelector('.sync-bar');
  if (!text) return bar?.remove();
  if (!bar) { bar = document.createElement('div'); bar.className = 'sync-bar'; bar.innerHTML = '<span></span><button data-retry>Coba lagi</button>';
    bar.querySelector('button').onclick = () => location.reload(); document.body.appendChild(bar); }
  bar.querySelector('span').textContent = text;
}

(async function boot() {
  const slow = setTimeout(() => { if (!store.syncing) view().innerHTML = LOADING; }, 1200);
  const early = await store.showSnapshot();
  if (early) { applyTheme(store.profile?.theme); ready = true; route(); }
  const lama = early && setTimeout(() => syncBar('📶 Sinyal lambat, masih menyambungkan. Ini catatan terakhirmu.'), 5000);
  try { await store.init(); } catch (e) { console.error(e); }
  clearTimeout(slow); clearTimeout(lama); if (!store.syncing) syncBar(''); navigator.storage?.persist?.().catch(() => {}); // minta HP tidak membuang data login saat memori penuh
  if (store.loadError) { // coba lagi sendiri: makin lama makin jarang, dan segera saat internet kembali
    const n = +sessionStorage.getItem('coba') || 0; sessionStorage.setItem('coba', n + 1);
    if (store.syncing) { // salinan terakhir tetap bisa dibaca; muat ulang hanya bila layar sedang di atas
      syncBar('📶 Belum terhubung. Ini catatan terakhirmu.');
      setInterval(() => { if (window.scrollY < 40 && !document.hidden) location.reload(); }, Math.min(60, 15 * 2 ** n) * 1000);
    } else setTimeout(() => location.reload(), Math.min(60, 4 * 2 ** n) * 1000); window.addEventListener('online', () => location.reload());
  } else sessionStorage.removeItem('coba');
  if (store.mode === 'local' && (store.expired || sessionStorage.getItem('login-habis'))) { sessionStorage.removeItem('login-habis');
    location.hash = '#/akun'; setTimeout(() => toast('Masa login berakhir. Masuk lagi ya, datamu aman di akun.'), 600); }
  applyTheme(store.profile?.theme);
  ready = true; if (!(early && store.loadError)) route(early && window.scrollY > 0); if (store.loadError) return;
  startReminders().catch(e => console.warn('pengingat', e));
  startRecurring();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
