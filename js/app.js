import { fillIcons } from './icons.js';
import { store, kv } from './store.js';
import { applyTheme } from './themes.js';
import { toast, rp, esc } from './ui.js';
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

async function route(keepScroll = false) {
  const y = window.scrollY;
  const [name, ...params] = (location.hash.replace(/^#\/?/, '') || 'beranda').split('/');
  document.getElementById('sheet-root').innerHTML = '';
  if (name !== 'quran') stopAudio();
  const needOnb = !store.profile?.onboarded;
  if (needOnb && name !== 'akun' && name !== 'sandi-baru') { document.body.classList.add('no-nav'); document.getElementById('topbar').innerHTML = ''; return renderOnboarding(view()); }
  document.body.classList.toggle('no-nav', false);
  document.querySelectorAll('.bottomnav a').forEach(a => a.classList.toggle('on', a.dataset.nav === name || name === 'quran' && a.dataset.nav === 'ibadah' || (name === 'budget' || name === 'target' || name === 'dompet' || name === 'rutin') && a.dataset.nav === 'keuangan'));
  const fn = routes[name] || renderHome;
  view().innerHTML = '';
  if (!keepScroll) window.scrollTo(0, 0);
  await fn(view(), ...params);
  if (keepScroll) window.scrollTo(0, y); // perubahan data (centang, simpan) tidak melempar layar ke atas
}
export const rerender = () => route();

let rerenderT;
store.on(() => { applyTheme(store.profile?.theme); clearTimeout(rerenderT); rerenderT = setTimeout(() => { if (!document.querySelector('.sheet') && !/^#\/(scan|planner\/kanvas|ibadah\/dzikir|quran\/)/.test(location.hash) && !document.activeElement?.matches('input,textarea')) route(true); }, 60); });

window.addEventListener('partner-tx', e => {
  const t = e.detail; if (t.type?.startsWith('transfer')) return; toast(`💑 ${store.partner?.name || 'Pasangan'} mencatat ${t.type === 'income' ? 'pemasukan' : 'pengeluaran'} ${rp(t.amount)}${t.merchant ? ' di ' + t.merchant : ''}`);
});
window.addEventListener('hashchange', () => route());

(async function boot() {
  try { await store.init(); } catch (e) { console.error(e); }
  applyTheme(store.profile?.theme);
  fillIcons();
  route();
  startReminders().catch(e => console.warn('pengingat', e));
  startRecurring();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});
})();
