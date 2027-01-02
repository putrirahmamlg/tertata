// Tampilan "Kertas Pop-up": ikon kertas, panggung di kartu utama, dan gerakan kecil.
// Modul ini hanya dimuat bila tema itu dipakai. Ia menghias halaman yang sudah jadi; data dan halaman aslinya tidak diubah.
import { store } from './store.js';
import { esc, sheet } from './ui.js';
import { SHOLAT, getLog, sholatDone } from './ibadah.js';
import { pickStatus } from './views/ibadah.js';

const IKON = 'amal amplop api ashar baju bintang buku bunga catat toples centang dompet dzuhur film folder gembok gerigi grafik hati hp isya jam kado kakbah kamera kardus kartu koin koper lampu lentera maghrib mangkuk masjid mik motor obat orang palet perisai pesawat pin planner puzzle ransel rumah sampah struk subuh target tas tasbih toko transfer tunai ulang lonceng'.split(' ');
const EMOJI = { '🤲': 'amal', '💝': 'amal', '💌': 'amplop', '🔥': 'api', '👗': 'baju', '✨': 'bintang', '🌟': 'bintang', '📖': 'buku', '📗': 'buku', '📚': 'buku', '🌸': 'bunga', '🌷': 'bunga', '➕': 'catat', '🏦': 'toples', '✅': 'centang', '👛': 'dompet',
  '☀️': 'dzuhur', '🌅': 'subuh', '🌇': 'maghrib', '🎬': 'film', '🗂️': 'folder', '📁': 'folder', '🔒': 'gembok', '⚙️': 'gerigi', '⚙︎': 'gerigi', '📊': 'grafik', '📈': 'grafik', '💑': 'hati', '💗': 'hati', '📱': 'hp', '🌙': 'isya', '⏰': 'jam', '🎁': 'kado', '🕋': 'kakbah',
  '📷': 'kamera', '📦': 'kardus', '💳': 'kartu', '💰': 'koin', '🪙': 'koin', '💼': 'koper', '💡': 'lampu', '🧠': 'lampu', '🍜': 'mangkuk', '🕌': 'masjid', '🎙': 'mik', '🛵': 'motor', '💊': 'obat', '🩺': 'obat', '👤': 'orang', '🎨': 'palet', '🛡️': 'perisai', '📤': 'pesawat',
  '📍': 'pin', '📒': 'planner', '📝': 'planner', '📅': 'ulang', '🔁': 'ulang', '🔄': 'ulang', '🧩': 'puzzle', '🎒': 'ransel', '🏠': 'rumah', '🗑️': 'sampah', '🗑': 'sampah', '🧾': 'struk', '🎯': 'target', '🛒': 'tas', '🛍️': 'tas', '📿': 'tasbih', '🏪': 'toko', '⇄': 'transfer', '💵': 'tunai', '🔔': 'lonceng' };
const polos = e => e.replace(/[\uFE0E\uFE0F]/g, '');
const PETA = Object.fromEntries(Object.entries(EMOJI).map(([k, v]) => [polos(k), v]));
const CARI = new RegExp(`(?:${Object.keys(PETA).join('|')})[\uFE0E\uFE0F]?`, 'gu');
// tulisan pengguna sendiri (jurnal, kanvas, to-do, Al-Qur'an) tidak diubah
const LEWATI = 'option,textarea,script,svg,.jr-book,.jl,.cv-wrap,.cv-tools,.cv-sub,.dbody,.task,.qar,.qayah,.theme-card,.theme-grid,.voice-btn,.kt';
const ikon = (n, kelas = '') => { const i = IKON.indexOf(n); return `<i class="kt ${kelas}" data-i="${n}" style="--x:${i % 10};--y:${Math.floor(i / 10)}" aria-hidden="true"></i>`; };
const keNode = html => { const t = document.createElement('template'); t.innerHTML = html; return t.content; };
const diam = () => matchMedia('(prefers-reduced-motion:reduce)').matches;

/* ---------- Emoji -> ikon kertas ---------- */
function gantiEmoji(root) {
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), kena = [];
  while (w.nextNode()) { const n = w.currentNode; CARI.lastIndex = 0; if (CARI.test(n.data) && !n.parentElement.closest(LEWATI)) kena.push(n); }
  kena.forEach(n => n.replaceWith(keNode(esc(n.data).replace(CARI, e => ikon(PETA[polos(e)])))));
}

/* ---------- Panggung ---------- */
const waktu = () => { const h = new Date().getHours(); return h >= 4 && h < 11 ? 'pagi' : h >= 11 && h < 15 ? 'siang' : h >= 15 && h < 18 ? 'sore' : 'malam'; };
const gbr = (n, k, w, h) => `<img class="${k}" src="icons/kertas/${n}.webp" width="${w}" height="${h}" alt="" decoding="async">`;
const BUKIT = '<svg class="bukit" viewBox="0 0 400 120" preserveAspectRatio="none" aria-hidden="true"><path class="b1" d="M0 58C60 20 120 24 180 52S310 78 400 26V120H0Z"/><path class="b2" d="M0 92C80 56 170 74 240 84S350 74 400 62V120H0Z"/></svg>';
// Tokoh di kartu uang. Pembeli ada laki-laki dan perempuan, jadi bawaannya berdua dan bisa diganti (ketuk tokohnya, atau di Tema & Gaya).
const TOKOH = { berdua: 'Berdua', pria: 'Laki-laki', wanita: 'Perempuan', tanpa: 'Tanpa tokoh' };
const tokoh = () => { const t = store.profile?.theme?.tokoh; return TOKOH[t] ? t : 'berdua'; };
const gambarTokoh = (x, minus) => { const n = x === 'pria' ? 'suami' : 'bunda', b = x === 'pria' ? ['suami-badan', 300, 456, 206, 24] : ['bunda-badan2', 300, 450, 229, 26];
  return minus ? `<div class="org">${gbr(`${n}-pikir`, 'bd', 300, b[2])}</div>` : `<div class="org ${x}">${gbr(b[0], 'bd', b[1], b[2])}<div class="kpl">${gbr(`${n}-kepala`, '', 200, b[3])}${gbr(`${n}-kedip`, 'kd2', 73, b[4])}</div></div>`; };
const pilihanTokoh = () => `<div class="pilih-tokoh">${Object.entries(TOKOH).map(([k, l]) => `<button type="button" data-tokoh="${k}" class="${k === tokoh() ? 'on' : ''}" aria-pressed="${k === tokoh()}"><span>${(k === 'berdua' ? ['pria', 'wanita'] : k === 'tanpa' ? [] : [k]).map(x => gbr(x === 'pria' ? 'suami-kepala' : 'bunda-kepala', '', 200, x === 'pria' ? 206 : 229)).join('') || ikon('dzuhur')}</span>${l}</button>`).join('')}</div>`;
const simpanTokoh = k => store.saveProfile({ theme: { preset: 'popup', ...(store.profile?.theme || {}), tokoh: k } });
const LANGIT = { pagi: 'subuh', siang: 'dzuhur', sore: 'maghrib', malam: 'isya' };
const mega = '<i class="mega m1"></i><i class="mega m2"></i>';
function panggungUang(h) {
  const w = waktu(), minus = /^−/.test(h.querySelector('.big')?.textContent || '');
  h.dataset.w = w;
  const t = tokoh(), siapa = (t === 'berdua' ? ['pria', 'wanita'] : t === 'tanpa' ? [] : [t]).map(x => gambarTokoh(x, minus)).join('');
  h.prepend(keNode(`<div class="pg">${ikon(LANGIT[w] === 'subuh' || LANGIT[w] === 'maghrib' ? 'dzuhur' : LANGIT[w], 'surya')}${mega}${BUKIT}${siapa && `<div class="tokoh ${t}" role="button" tabindex="0" aria-label="Ganti tokoh">${siapa}</div>`}</div>`));
  h.querySelectorAll('.stats>div').forEach(d => { const l = d.querySelector('.small'); if (!l) return;
    const n = /pemasukan/i.test(l.textContent) ? 'tunai' : /pengeluaran/i.test(l.textContent) ? 'struk' : ''; if (n) { d.classList.add(n); d.prepend(keNode(ikon(n))); } });
}
function panggungIbadah(h) {
  const jadwal = h.id === 'jadwal'; // gambar masjid hanya di halaman utama Ibadah; di halaman lain teksnya selebar layar
  h.prepend(keNode(`<div class="pg"><i class="bt" style="left:52%;top:16%"></i><i class="bt" style="left:63%;top:34%;--w:1s"></i><i class="bt" style="left:92%;top:42%;--w:2s"></i>${jadwal ? ikon('isya', 'surya') + gbr('masjid', 'msj', 520, 423) : ''}</div>`));
}
// Baris jam sholat: tiap waktu punya lentera yang menyala bila sudah dicatat
function lentera(h) {
  const b = h.querySelector(':scope>.row:last-child'); if (!b || b.children.length !== 6 || b.classList.contains('jam')) return;
  b.classList.add('jam'); b.removeAttribute('style'); const log = getLog();
  SHOLAT.forEach(([k, l], i) => { const c = b.children[i + 1]; c.classList.toggle('nyala', !!log.sholat?.[k]); c.prepend(keNode(ikon('lentera'))); c.dataset.lt = k; c.setAttribute('role', 'button'); c.setAttribute('aria-label', `Catat sholat ${l}`); });
  b.children[0].prepend(keNode(ikon('jam')));
}
const WAKTU = Object.fromEntries(SHOLAT.map(([k]) => [k, k]));

const HIAS = {
  tema(v) { if (v.querySelector('.pilih-tokoh')) return; const g = v.querySelector('.theme-grid'); g?.after(keNode(`<div class="section-title"><h3>Tokoh di kartu uang</h3></div>${pilihanTokoh()}`)); },
  beranda(v) {
    const c = v.querySelector(':scope>a.card[href="#/ibadah"]');
    if (c && !c.querySelector('.lima')) { const log = getLog(); c.lastElementChild.remove(); c.classList.add('ib');
      c.append(keNode(`<div class="lima">${SHOLAT.map(([k, l]) => `<button type="button" data-lt="${k}" class="${log.sholat?.[k] ? 'nyala' : ''}" aria-label="Catat sholat ${l}${log.sholat?.[k] ? ', sudah dicatat' : ''}">${ikon(WAKTU[k])}<span>${l}</span></button>`).join('')}</div>`)); }
  },
  ibadah(v) {
    v.querySelectorAll('.item[data-s]').forEach(r => { const o = r.querySelector('.ico'); if (o.dataset.ok) return; o.dataset.ok = 1;
      const k = r.dataset.s, done = o.textContent.trim() !== '○'; o.removeAttribute('style'); r.classList.toggle('nyala', done); o.replaceChildren(keNode(ikon(WAKTU[k]) + (done ? ikon('centang', 'cap') : ''))); });
    const wrap = v.querySelector('#dzwrap'); if (wrap && !wrap.querySelector('.biji')) tasbih(wrap);
    const q = v.querySelector(':scope>a.card[href="#/quran"] .ico'); if (q) q.classList.add('besar');
  },
};

/* ---------- Tasbih: butirnya ikut berputar tiap ketukan ---------- */
function tasbih(wrap) {
  const ring = wrap.querySelector('#ring'); if (!ring) return; const svg = ring.ownerSVGElement, N = 33, R = 106;
  svg.insertAdjacentHTML('beforeend', `<g class="biji">${Array.from({ length: N }, (_, i) => { const a = (i + .5) / N * 2 * Math.PI - Math.PI / 2; return `<circle cx="${(120 + R * Math.cos(a)).toFixed(1)}" cy="${(120 + R * Math.sin(a)).toFixed(1)}" r="9.4"/>`; }).join('')}</g>`);
  const g = svg.querySelector('.biji'), C = 2 * Math.PI * 110; 
  const isi = () => { const f = parseFloat(ring.getAttribute('stroke-dasharray')) / C, n = Math.round(f * N); [...g.children].forEach((c, i) => c.classList.toggle('on', i < n)); };
  isi(); new MutationObserver(() => { isi(); if (!diam()) g.animate([{ transform: `rotate(${-360 / N}deg)` }, { transform: 'rotate(0)' }], { duration: 160, easing: 'ease-out' }); }).observe(ring, { attributes: true, attributeFilter: ['stroke-dasharray'] });
}

/* ---------- Angka utama berjalan ke nilai baru ---------- */
const lalu = {};
const nilai = s => Number(s.replace(/[^\d]/g, '')) * (/^−/.test(s) ? -1 : 1);
function hitungNaik(h, hal) {
  const b = h.querySelector('.big'), t = b?.firstChild; if (!t || t.nodeType !== 3 || !/^−?Rp/.test(t.data)) return;
  const akhir = t.data, ke = nilai(akhir), dari = lalu[hal]; lalu[hal] = ke;
  if (dari == null || dari === ke || diam()) return;
  const nf = new Intl.NumberFormat('id-ID'), t0 = performance.now(), D = 550;
  (function jalan(now) { const p = Math.min(1, Math.max(0, (now - t0) / D)), e = 1 - (1 - p) ** 3, x = Math.round(dari + (ke - dari) * e);
    t.data = p < 1 ? `${x < 0 ? '−' : ''}Rp${nf.format(Math.abs(x))}` : akhir; if (p < 1 && b.isConnected) requestAnimationFrame(jalan); })(t0);
  b.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.07)' }, { transform: 'scale(1)' }], { duration: 500 });
}

/* ---------- Menghias setiap kali halaman digambar ---------- */
const hal = () => (location.hash.replace(/^#\/?/, '') || 'beranda').split('/')[0];
const KELOMPOK = { beranda: 'beranda', keuangan: 'keuangan', budget: 'keuangan', target: 'keuangan', dompet: 'keuangan', transaksi: 'keuangan', rutin: 'keuangan', ibadah: 'ibadah', quran: 'ibadah', planner: 'planner', scan: 'scan' };
function hias() {
  const v = document.getElementById('view'), h = hal(), b = document.body, kel = KELOMPOK[h] || 'lain';
  if (b.dataset.hal !== kel) b.dataset.hal = kel;
  b.dataset.waktu = waktu();
  const utama = v.querySelector(':scope>.hero');
  if (utama && !utama.querySelector('.pg')) {
    const uang = kel === 'beranda' || kel === 'keuangan'; uang ? panggungUang(utama) : panggungIbadah(utama);
    if (uang) hitungNaik(utama, h);
    utama.classList.toggle('lebar', h === 'keuangan' || utama === v.firstElementChild);
  }
  if (utama?.id === 'jadwal') { if (!utama.querySelector('.pg')) panggungIbadah(utama); lentera(utama); }
  const lebar = !!utama?.classList.contains('lebar'); if (b.classList.contains('ada-panggung') !== lebar) b.classList.toggle('ada-panggung', lebar);
  HIAS[h]?.(v);
  ['topbar', 'view', 'bottomnav', 'sheet-root', 'toast'].forEach(id => gantiEmoji(document.getElementById(id)));
  amati(v);
}

// Kartu di bawah layar berdiri saat digulir. Tidak pernah disembunyikan lebih dulu, jadi isi selalu terbaca.
let io;
function amati(v) {
  if (!io || !document.body.classList.contains('masuk')) return;
  v.querySelectorAll(':scope>.card,:scope>.grid2>.tile,:scope>.section-title').forEach(e => { if (!e.dataset.io && e.getBoundingClientRect().top > innerHeight) { e.dataset.io = 1; io.observe(e); } });
}

/* ---------- Umpan balik ---------- */
function terbang(nama) {
  if (diam()) return; const el = keNode(ikon(nama, 'terbang')).firstChild; document.body.append(el);
  const y = innerHeight * .62;
  el.animate([{ transform: `translate(-50%,${y}px) scale(.3)`, opacity: 0 }, { transform: `translate(-50%,${y - 90}px) scale(1.5) rotate(-10deg)`, opacity: 1, offset: .35 }, { transform: 'translate(-50%,110px) scale(.5) rotate(14deg)', opacity: 0 }], { duration: 850, easing: 'cubic-bezier(.4,0,.3,1)' }).onfinish = () => el.remove();
}
function taburan() {
  if (diam()) return; const W = ['#f0b73f', '#d6604f', '#4c9a94', '#d98fa0', '#b9a4d6', '#fffaf0'], f = document.createElement('div'); f.className = 'tabur'; document.body.append(f);
  for (let i = 0; i < 26; i++) { const k = document.createElement('i'); k.style.background = W[i % 6]; f.append(k);
    const a = Math.PI * (1.15 + .7 * Math.random()), r = 130 + Math.random() * 190, x = Math.cos(a) * r, y = Math.sin(a) * r;
    k.animate([{ transform: 'translate(0,0) rotate(0) scale(.4)', opacity: 1 }, { transform: `translate(${x}px,${y}px) rotate(${200 + i * 31}deg) scale(1)`, opacity: 1, offset: .45, easing: 'ease-in' }, { transform: `translate(${x * 1.2}px,${y + 420}px) rotate(${600 + i * 40}deg) scale(1)`, opacity: 0 }], { duration: 1500 + Math.random() * 500, easing: 'cubic-bezier(.1,.7,.3,1)', fill: 'forwards' }); }
  setTimeout(() => f.remove(), 2100);
}
let nTx = null, nSh = null;
function pantau() {
  const t = store.data.transactions, s = sholatDone(getLog());
  if (nTx != null && t.length > nTx) { const b = t.find(x => x.created_at && Date.now() - new Date(x.created_at) < 8000); if (b && !document.hidden) terbang(b.type === 'income' ? 'koin' : b.type === 'expense' ? 'struk' : 'transfer'); }
  if (nSh != null && s === 5 && nSh < 5) taburan();
  nTx = t.length; nSh = s;
}
function gelembung(rect) {
  document.querySelector('.glm')?.remove(); const t = rect.querySelector('title')?.textContent; if (!t) return;
  const wadah = rect.closest('.chart'), a = rect.getBoundingClientRect(), b = wadah.getBoundingClientRect(), el = document.createElement('div');
  el.className = 'glm'; el.textContent = t; wadah.append(el); const w = el.offsetWidth;
  el.style.left = Math.max(6, Math.min(b.width - w - 6, a.left - b.left + a.width / 2 - w / 2)) + 'px'; el.style.top = Math.max(4, a.top - b.top - 40) + 'px';
  wadah.querySelectorAll('rect.pilih').forEach(r => r.classList.remove('pilih')); rect.classList.add('pilih');
}
const GOYANG = [{ transform: 'none' }, { transform: 'scale(1.22) rotate(-11deg)' }, { transform: 'scale(1.1) rotate(8deg)' }, { transform: 'none' }];
function ketuk(e) {
  const a = e.target.closest?.('.tokoh'); if (a) return void (diam() || a.animate([{ transform: 'none' }, { transform: 'translateY(-16px) rotate(-3deg)' }, { transform: 'translateY(0) rotate(2deg)' }, { transform: 'none' }], { duration: 520, easing: 'ease-out' }));
  const k = e.target.closest?.('.tile,.item,.btn,.card.row,.bottomnav a,.lima button,[data-lt],.chip')?.querySelector('.kt'); if (k && !diam()) k.animate(GOYANG, { duration: 380 });
}
function klik(e) {
  const l = e.target.closest?.('[data-lt]'); if (l) { e.preventDefault(); e.stopPropagation(); return pickStatus(l.dataset.lt); } // catat sholat langsung dari Beranda / lentera
  const p = e.target.closest?.('[data-tokoh]'); if (p) { simpanTokoh(p.dataset.tokoh); document.querySelector('.sheet-bg')?.click(); return; }
  if (e.target.closest?.('.tokoh')) return sheet(`<h2>Siapa yang tampil di sini?</h2><p class="small muted" style="margin:4px 0 14px">Bisa diganti kapan saja di Tema & Gaya.</p>${pilihanTokoh()}`);
  const r = e.target.closest?.('.chart rect'); if (r) gelembung(r); else document.querySelector('.glm')?.remove();
}

/* ---------- Pasang & lepas ---------- */
let mo, tMasuk, lepasStore, navAsli;
const masuk = () => { document.body.classList.add('masuk'); clearTimeout(tMasuk); tMasuk = setTimeout(() => document.body.classList.remove('masuk'), 1100); };
export function pasang() {
  if (mo) return;
  io = new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting) { io.unobserve(x.target); x.target.classList.add('tegak'); } }), { rootMargin: '0px 0px 30px' });
  mo = new MutationObserver(hias); ['topbar', 'view', 'sheet-root', 'toast'].forEach(id => mo.observe(document.getElementById(id), { childList: true, subtree: true }));
  addEventListener('hashchange', masuk, true); document.addEventListener('pointerdown', ketuk, { passive: true }); document.addEventListener('click', klik, true);
  const nav = document.getElementById('bottomnav'); navAsli = [...nav.querySelectorAll('.ni')].map(n => n.textContent);
  nav.querySelector('[data-nav="keuangan"] .ni').innerHTML = ikon('dompet'); // dompet, supaya beda dari koin
  pantau(); lepasStore = store.on(pantau); masuk(); hias();
}
// Ganti ke tema lain: semua hiasan dibuang, lalu halaman digambar ulang seperti biasa
export function lepas() {
  if (!mo) return; mo.disconnect(); mo = null; io.disconnect(); lepasStore(); clearTimeout(tMasuk); nTx = nSh = null;
  removeEventListener('hashchange', masuk, true); document.removeEventListener('pointerdown', ketuk); document.removeEventListener('click', klik, true);
  document.querySelectorAll('.bottomnav .ni').forEach((n, i) => (n.textContent = navAsli[i]));
  document.body.classList.remove('masuk', 'ada-panggung'); delete document.body.dataset.hal; delete document.body.dataset.waktu;
  dispatchEvent(new Event('hashchange'));
}
