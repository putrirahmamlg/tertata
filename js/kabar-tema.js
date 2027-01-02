// Kartu kecil "tampilan baru". Muncul sekali per HP untuk pengguna yang temanya belum Kertas Pop-up, lalu tidak muncul lagi.
import { store } from './store.js';
const KUNCI = 'kabar-tema-kertas', SAMPAI = '2027-02-28';
const baca = () => { try { return localStorage.getItem(KUNCI); } catch { return '1'; } };
export const tandaiKabarTema = () => { try { localStorage.setItem(KUNCI, '1'); } catch {} };
const diBeranda = () => /^#?\/?(beranda)?$/.test(location.hash);

const CSS = `.kbt{position:fixed;inset:0;z-index:45;background:rgba(30,15,25,.45);display:grid;place-items:center;padding:24px;animation:fade .2s}
.kbt-k{outline:0;width:100%;max-width:310px;background:#fffaf3;color:#35222b;border-radius:24px;text-align:center;padding:0 20px 18px;box-shadow:0 6px 0 #e0bfb3,0 26px 50px -18px rgba(0,0,0,.55);font-family:'Plus Jakarta Sans',var(--font)}
.kbt-g{position:relative;height:124px;margin:0 -20px 16px;border-radius:24px 24px 0 0;overflow:hidden;background:linear-gradient(transparent calc(100% - 3px),#fffaf3 0),linear-gradient(#f8c07a,#fbdcb4)}
.kbt-g::after{content:"";position:absolute;left:0;right:0;bottom:-1px;height:14px;background:radial-gradient(circle at 50% 16px,#fffaf3 15px,transparent 15.6px) 50% 0/28px 14px repeat-x}
.kbt-g img{position:absolute;width:104px;height:auto;top:16px;left:50%;transform-origin:50% 75%;animation:kbt .7s .15s cubic-bezier(.3,1.45,.5,1) backwards}
.kbt-g .p{margin-left:-88px}.kbt-g .w{margin-left:-16px;animation-delay:.28s}
.kbt h2{font-size:1.25rem;font-weight:800;font-family:inherit}.kbt p{margin:6px 0 16px;font-size:.92rem;color:#6e5561}
.kbt button{display:block;width:100%;min-height:46px;border:0;border-radius:15px;font-weight:700;background:none;color:#6e5561}
.kbt .u{background:#a93c57;color:#fff;box-shadow:0 4px 0 #73263a;margin-bottom:8px}
@keyframes kbt{from{transform:perspective(600px) rotateX(-88deg)}}
@media (prefers-reduced-motion:reduce){.kbt,.kbt *{animation:none!important}}`;

function kartu(judul, isi, ya, tidak, onYa, onTidak) {
  const el = document.createElement('div'); el.className = 'kbt';
  el.innerHTML = `<style>${CSS}</style><div class="kbt-k" tabindex="-1" role="dialog" aria-modal="true" aria-label="${judul}"><div class="kbt-g"><img class="p" src="icons/kertas/suami.webp" width="300" height="480" alt=""><img class="w" src="icons/kertas/bunda.webp" width="300" height="479" alt=""></div>
    <h2>${judul}</h2><p>${isi}</p><button type="button" class="u">${ya}</button><button type="button" class="t">${tidak}</button></div>`;
  const tutup = () => { el.remove(); removeEventListener('hashchange', tutup); };
  el.querySelector('.u').onclick = () => { tutup(); onYa?.(); }; el.querySelector('.t').onclick = () => { tutup(); onTidak?.(); };
  el.onclick = e => { if (e.target === el) tutup(); };
  addEventListener('hashchange', tutup); document.body.append(el); el.firstElementChild.nextElementSibling.focus({ preventScroll: true });
}

export function kabarTema() {
  const p = store.profile; if (baca() || !p?.onboarded || p.theme?.preset === 'popup' || store.locked() || new Date() > new Date(SAMPAI)) return;
  const coba = () => {
    if (baca() || !diBeranda() || document.hidden || document.querySelector('.sheet,.rm-banner') || store.profile?.theme?.preset === 'popup') return;
    tandaiKabarTema();
    kartu('Tampilan baru: Kertas Pop-up', 'Lebih berwarna, ikonnya bergerak, dan sholat bisa dicatat langsung dari Beranda. Catatanmu tetap sama.', 'Coba sekarang', 'Nanti saja', async () => {
      const lama = store.profile.theme || { preset: 'pastel' };
      await store.saveProfile({ theme: { preset: 'popup' } });
      setTimeout(() => { if (store.profile?.theme?.preset === 'popup' && diBeranda()) kartu('Suka tampilannya?', 'Bisa diganti kapan saja lewat tombol Tema di kanan atas Beranda.', 'Pakai ini', 'Kembali ke tema lama', null, () => store.saveProfile({ theme: lama })); }, 6000);
    });
  };
  setTimeout(coba, 1500); addEventListener('hashchange', () => setTimeout(coba, 1500)); // dicoba lagi bila tadi sedang di halaman lain
}
