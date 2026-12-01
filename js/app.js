import { store, kv } from './store.js';
import { applyTheme } from './themes.js';
import { toast, rp, esc } from './ui.js';
import { renderOnboarding } from './views/onboarding.js';
import { renderHome } from './views/home.js';
import { renderFinance, renderBudget, renderGoals, renderTxDetail, renderWallets } from './views/finance.js';
import { renderScan } from './views/scan.js';
import { renderSettings, renderTheme, renderHomeWidgets } from './views/settings.js';
import { renderAccount, renderCouple, renderLicense } from './views/account.js';
import { renderSoon } from './views/soon.js';

const routes = {
  beranda: renderHome, keuangan: renderFinance, budget: renderBudget, target: renderGoals, dompet: renderWallets,
  transaksi: renderTxDetail, scan: renderScan, pengaturan: renderSettings, tema: renderTheme, widget: renderHomeWidgets,
  akun: renderAccount, pasangan: renderCouple, lisensi: renderLicense,
  ibadah: () => renderSoon('Tracking Ibadah', '🕌', 'Sholat 5 waktu + jadwal otomatis, tilawah & target khatam, puasa, dzikir counter, hafalan, dan sedekah yang terhubung ke keuangan.'),
  planner: () => renderSoon('Planner', '📒', 'Planner harian/mingguan/bulanan, kanvas tulis tangan ala GoodNotes, stiker, template halaman, habit & mood tracker.'),
};

const view = () => document.getElementById('view');

async function route() {
  const [name, ...params] = (location.hash.replace(/^#\/?/, '') || 'beranda').split('/');
  document.getElementById('sheet-root').innerHTML = '';
  const needOnb = !store.profile?.onboarded;
  if (needOnb && name !== 'akun') { document.body.classList.add('no-nav'); document.getElementById('topbar').innerHTML = ''; return renderOnboarding(view()); }
  document.body.classList.toggle('no-nav', false);
  document.querySelectorAll('.bottomnav a').forEach(a => a.classList.toggle('on', a.dataset.nav === name || (name === 'budget' || name === 'target' || name === 'dompet') && a.dataset.nav === 'keuangan'));
  const fn = routes[name] || renderHome;
  view().innerHTML = '';
  window.scrollTo(0, 0);
  await fn(view(), ...params);
}
export const rerender = () => route();

let rerenderT;
store.on(() => { applyTheme(store.profile?.theme); clearTimeout(rerenderT); rerenderT = setTimeout(() => { if (!document.querySelector('.sheet') && !location.hash.startsWith('#/scan')) route(); }, 60); });

window.addEventListener('partner-tx', e => {
  const t = e.detail; toast(`💑 ${store.partner?.name || 'Pasangan'} mencatat ${t.type === 'income' ? 'pemasukan' : 'pengeluaran'} ${rp(t.amount)}${t.merchant ? ' di ' + t.merchant : ''}`);
});
window.addEventListener('hashchange', route);

(async function boot() {
  try { await store.init(); } catch (e) { console.error(e); }
  applyTheme(store.profile?.theme);
  route();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
