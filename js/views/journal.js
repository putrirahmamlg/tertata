// Jurnal: catatan diary yang ditampilkan sebagai buku tempel, plus surat bersegel untuk diri sendiri di akhir tahun.
// Isinya baris yang sama dengan diary lama (key 'diary:…'); pertanyaan hari itu disimpan di meta.q.
import { store } from '../store.js';
import { esc, topbar, toast, todayISO, fmtDate, confirmSheet, sheet } from '../ui.js';
import { DIARY_TAGS, diaryEntries, letters, letterTarget, savePage, removePage } from '../planner.js';
import { renderDiaryTab, openDiaryEditor, entryCard, loadPhotos, face } from './diary.js';

const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const B = { mode: 'buku', year: null, id: null, open: false, animAt: 0 };
const still = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
const wait = ms => new Promise(r => setTimeout(r, still() ? 0 : ms));

/* ---------- satu halaman buku ---------- */
const hash = s => [...String(s)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const st = n => `stickers/${n}.svg`;
function pageHTML(e) {
  const d = new Date(e.date + 'T00:00'), h = hash(e.id), odd = h % 2, tag = e.meta?.tag && e.meta.tag !== 'momen' && DIARY_TAGS[e.meta.tag];
  const washi = st(['washi-rose', 'washi-sage', 'washi-butter'][h % 3]), stiker = st(['bunga', 'hati', 'bintang', 'kilau'][(h >> 3) % 4]);
  const photo = e.meta?.photo, tilt = odd ? -3 : 3;
  return `<div class="jr-top"><div class="grow"><div class="jr-date">${d.getDate()} ${BULAN[d.getMonth()]}</div><div class="jr-day">${HARI[d.getDay()]}${tag ? ` · ${tag[0]} ${tag[1]}` : e.kind === 'daynote' ? ' · Catatan harian' : ''}</div></div>
      ${e.mood != null ? `<span class="jr-mood">${face(e.mood)}</span>` : ''}</div>
    ${photo ? `<div class="jr-photo" style="transform:rotate(${tilt}deg);${odd ? 'margin-left:3%' : 'margin-left:auto;margin-right:2%'}"><img class="jr-washi" src="${washi}" alt="" style="transform:translateX(-50%) rotate(${-tilt * 2}deg)"><div class="jr-pic"><img data-photo="${esc(photo)}" alt="Foto jurnal"></div><img class="jr-stk" src="${stiker}" alt="" style="${odd ? 'right' : 'left'}:-13%"></div>` : ''}
    <div class="jr-body ${photo ? '' : 'nophoto'}">${e.meta?.q ? `<div class="jr-q">${esc(e.meta.q)}</div>` : ''}<div class="jr-fit"><div class="jr-txt">${e.title ? `<b>${esc(e.title)}</b>${e.notes ? '\n' : ''}` : ''}<span class="jr-words">${esc(e.notes || '')}</span></div></div>
      <button class="jr-more" data-full hidden>Baca semua</button></div>
    ${photo ? '' : `<img class="jr-deco" src="${washi}" alt="" style="transform:rotate(${tilt}deg)"><img class="jr-deco2" src="${stiker}" alt="">`}`;
}
// Tulisan pendek tampil besar, tulisan panjang mengecil; yang tetap tidak muat dibuka lewat "Baca semua".
function fit(pg) {
  const box = pg.querySelector('.jr-fit'), t = pg.querySelector('.jr-txt'), more = pg.querySelector('.jr-more'); if (!box) return;
  const max = pg.querySelector('.jr-photo') ? 8 : t.textContent.length < 40 ? 15 : 9.5;
  const ok = () => t.scrollHeight <= box.clientHeight + 1 && t.scrollWidth <= box.clientWidth + 1;
  more.hidden = true; let s = max;
  for (; s >= 5.6; s -= 0.4) { t.style.fontSize = s + 'cqw'; if (ok()) return; }
  more.hidden = false;
}

/* ---------- tab Jurnal ---------- */
export function renderJournalTab(pc, rerender, onOpenDay) {
  pc.innerHTML = `<div class="chips" style="margin-bottom:12px"><button class="chip ${B.mode === 'buku' ? 'on' : ''}" data-jm="buku">Halaman</button><button class="chip ${B.mode === 'daftar' ? 'on' : ''}" data-jm="daftar">Daftar & cari</button><span id="yr" class="row" style="gap:8px;margin-left:auto"></span></div><div id="jc"></div>`;
  pc.querySelectorAll('[data-jm]').forEach(b => b.onclick = () => { B.mode = b.dataset.jm; rerender(); });
  const jc = pc.querySelector('#jc');
  if (B.mode === 'daftar') return renderDiaryTab(jc, rerender, onOpenDay);
  book(jc, rerender, onOpenDay);
}

function book(root, rerender, onOpenDay) {
  const all = diaryEntries().filter(e => e.date).reverse(); // terlama di depan, seperti buku
  const now = +todayISO().slice(0, 4), years = [...new Set([now, ...all.map(e => +e.date.slice(0, 4))])].sort();
  const goto = B.id && all.find(e => e.id === B.id);
  if (goto) B.year = +goto.date.slice(0, 4);
  if (!years.includes(B.year)) B.year = now;
  const list = all.filter(e => +e.date.slice(0, 4) === B.year);
  let i = list.findIndex(e => e.id === B.id); if (i < 0) i = list.length - 1;
  if (!list.length) B.open = false;
  const anim = B.open && Date.now() - B.animAt < 500 && !still();
  const name = store.profile?.name;
  const yr = document.getElementById('yr'); yr.innerHTML = years.length > 1 ? years.map(y => `<button class="chip ${y === B.year ? 'on' : ''}" data-y="${y}">${y}</button>`).join('') : '';
  root.innerHTML = `
    <div class="jr-stage"><div class="jr-book ${B.open ? '' : 'closed'}" id="bk"><div class="jr-ribbon"></div><div class="jr-page" id="pg"></div>
      <button class="jr-cover" id="cv" aria-label="${list.length ? 'Buka buku jurnal' : 'Tulis halaman pertama'}"><img src="${st('kilau')}" alt=""><b>${B.year}</b><span>${name ? 'Jurnal ' + esc(name) : 'Jurnalku'}</span><i>${list.length ? 'Ketuk untuk membuka' : 'Ketuk untuk menulis halaman pertama'}</i></button></div></div>
    <div class="row between small" style="margin:14px 4px 8px;min-height:32px"><span class="muted" id="inf"></span><span id="act"></span></div>
    <div class="row"><button class="btn ghost" id="pv" aria-label="Halaman sebelumnya">‹</button><button class="btn grow" id="wr">${all.some(e => e.kind === 'diary' && e.date === todayISO()) ? 'Tulis lagi' : 'Tulis hari ini'}</button><button class="btn ghost" id="nx" aria-label="Halaman berikutnya">›</button></div>
    ${letterCard()}`;
  const $ = q => root.querySelector(q), bk = $('#bk'), pg = $('#pg');
  const after = (row, isNew) => { if (row) { B.id = row.id; B.open = true; if (isNew) { B.animAt = Date.now(); window.scrollTo(0, 0); } } rerender(); };
  const full = () => sheet(entryCard(list[i], { full: true }), (el, close) => { loadPhotos(el); el.querySelector('[data-edit]')?.addEventListener('click', () => { close(); openDiaryEditor(list[i], after); });
    el.querySelector('[data-day]')?.addEventListener('click', ev => { ev.preventDefault(); close(); onOpenDay(list[i].date); }); });
  const fill = (el, e) => { el.innerHTML = pageHTML(e); loadPhotos(el); fit(el); };
  const info = () => {
    $('#inf').textContent = !list.length ? 'Belum ada halaman' : B.open ? `Halaman ${i + 1} dari ${list.length}` : `${list.length} halaman`;
    $('#act').innerHTML = !B.open || !list.length ? '' : list[i].kind === 'diary' ? '<button class="linkbtn" data-ubah>Ubah halaman ini</button>' : '<button class="linkbtn" data-plan>Buka di Planner</button>';
    root.querySelector('[data-ubah]')?.addEventListener('click', () => openDiaryEditor(list[i], after));
    root.querySelector('[data-plan]')?.addEventListener('click', () => onOpenDay(list[i].date));
    $('#pv').disabled = !B.open; $('#nx').disabled = !list.length || B.open && i === list.length - 1;
  };
  const show = () => { if (!list.length) return; B.id = list[i].id; fill(pg, list[i]); info(); };
  let busy = false;
  const go = k => { if (busy || k < 0 || k >= list.length) return; const back = k < i;
    if (still()) { i = k; return show(); }
    busy = true; const leaf = document.createElement('div'); leaf.className = 'jr-page jr-leaf' + (back ? ' back' : '');
    bk.append(leaf); fill(leaf, list[back ? k : i]); i = k; if (!back) show(); else { B.id = list[i].id; info(); }
    setTimeout(() => { if (back) show(); leaf.remove(); busy = false; }, 640); };
  const open = () => { if (!list.length) return openDiaryEditor(null, after); B.open = true; bk.classList.remove('closed'); info(); };
  $('#cv').onclick = open; $('#wr').onclick = () => openDiaryEditor(null, after);
  $('#nx').onclick = () => (B.open ? go(i + 1) : open());
  $('#pv').onclick = () => { if (i > 0) return go(i - 1); if (!busy) { B.open = false; bk.classList.add('closed'); info(); } };
  yr.querySelectorAll('[data-y]').forEach(b => b.onclick = () => { B.year = +b.dataset.y; B.id = null; B.open = false; rerender(); });
  let x0 = null; pg.onpointerdown = e => { x0 = e.clientX; };
  pg.onpointerup = e => { if (x0 == null) return; const d = e.clientX - x0; x0 = null; if (d < -40) return go(i + 1); if (d > 40) return $('#pv').click();
    if (e.target.closest('[data-full],.jr-photo')) full(); };
  pg.onkeydown = e => { if (e.key === 'Enter' && e.target.closest('[data-full]')) { e.preventDefault(); full(); } };
  show(); info();
  document.fonts?.load('20px Caveat').then(() => pg.isConnected && !anim && fit(pg)).catch(() => {});
  if (anim) write(pg);
}
// Halaman baru: foto jatuh ke kertas, lalu tulisannya muncul huruf demi huruf.
async function write(pg) {
  pg.classList.add('fresh'); const t = pg.querySelector('.jr-words'), s = t.textContent; t.textContent = '';
  await wait(pg.querySelector('.jr-photo') ? 900 : 300);
  const step = Math.max(1, Math.ceil(s.length / 70));
  for (let k = 0; k < s.length && t.isConnected; k += step) { t.textContent = s.slice(0, k); await wait(24); }
  t.textContent = s;
}

/* ---------- surat untuk diri sendiri ---------- */
const daysLeft = iso => Math.max(0, Math.round((new Date(iso + 'T00:00') - new Date(todayISO() + 'T00:00')) / 864e5));
function letterCard() {
  const y = letterTarget(), ls = letters(), now = ls.find(l => +l.key.slice(6) === y);
  const row = (href, t, s) => `<a class="card row jr-lcard" href="${href}"><svg class="jr-env" viewBox="0 0 60 42" aria-hidden="true"><rect width="60" height="42" rx="5" fill="#F6D0C0"/><path d="M0 40 30 18 60 40" fill="#EFC1AF"/><path d="M1 2 30 25 59 2" fill="#FBE4D9" stroke="#E5B29E"/><circle cx="30" cy="24" r="7.5" fill="#A92F57"/></svg><div class="grow"><b>${t}</b><div class="small muted">${s}</div></div><span class="muted">›</span></a>`;
  return `<div class="section-title"><h2>Surat untuk diriku</h2></div>` +
    ls.filter(l => l !== now).map(l => row('#/planner/surat/' + l.key.slice(6), `Surat untuk akhir ${l.key.slice(6)}`, daysLeft(l.meta.buka) ? `Dibuka ${daysLeft(l.meta.buka)} hari lagi` : l.meta.dibaca ? 'Sudah dibuka, ketuk untuk membaca lagi' : 'Sudah boleh dibuka!')).join('') +
    (now ? row('#/planner/surat/' + y, `Tersegel sampai 31 Desember ${y}`, `Dibuka ${daysLeft(now.meta.buka)} hari lagi`)
      : row('#/planner/surat/' + y, `Tulis surat untuk akhir ${y}`, 'Tulis sekarang, baru bisa dibuka 31 Desember ' + y));
}

const SEAL = `<svg class="jl-seal" viewBox="0 0 90 90" aria-hidden="true"><path d="M45 4c9-3 15 4 23 8s15 9 15 18-1 13 1 21-6 15-13 20-13 14-23 14-17-3-25-8S9 64 6 55s1-15 1-23S13 16 21 12s15-5 24-8Z" fill="#8E2145"/><circle cx="45" cy="45" r="28" fill="#A92F57" stroke="#7a1938" stroke-width="2.5"/><path d="M45 61C31 51 27 43 31 36c4-6 12-5 14 1 2-6 10-7 14-1 4 7 0 15-14 25Z" fill="#F3B5C6"/><path d="M17 30c4-9 11-14 20-16" stroke="#fff" stroke-opacity=".45" stroke-width="4" fill="none" stroke-linecap="round"/></svg>`;
export function renderLetter(root, year) {
  document.body.classList.add('no-nav');
  const y = /^\d{4}$/.test(year || '') ? +year : letterTarget(), key = 'surat:' + y, buka = `${y}-12-31`;
  const l = letters().find(x => x.key === key), left = daysLeft(l?.meta.buka || buka), DRAF = 'surat-draf-' + y;
  topbar('Surat untuk diriku', { back: true });
  if (!l && y !== letterTarget()) { root.innerHTML = '<div class="empty"><p>Surat ini tidak ditemukan.</p></div>'; return; }
  let draf = ''; try { draf = sessionStorage.getItem(DRAF) || ''; } catch {}
  const sealed = !!l && (left > 0 || !l.meta.dibaca), canOpen = !!l && !left;
  root.innerHTML = `<div class="jl ${sealed ? 'sealed done' : ''}" id="jl"><div class="jl-env"><div class="jl-back"></div><div class="jl-front"></div><div class="jl-fold"></div><div class="jl-flap"></div>${SEAL}</div>
      <div class="jl-paper"><label for="lt">Halo, aku di akhir ${y}.</label><textarea id="lt" maxlength="1500" ${l ? 'readonly' : ''} placeholder="Apa yang kamu harapkan sudah terjadi? Apa yang ingin kamu ingat dari hari ini?">${canOpen ? esc(l.notes) : l ? '' : esc(draf)}</textarea><div class="jl-sign">Ditulis ${fmtDate(l?.meta.ditulis || todayISO())}</div></div>
      <div class="jl-info"><b>${canOpen ? 'Suratmu sudah boleh dibuka' : `Tersegel sampai 31 Des ${y}`}</b><span>${canOpen ? `Kamu menulisnya ${fmtDate(l.meta.ditulis)}` : `${left} hari lagi. Nanti muncul di Beranda saat waktunya.`}</span></div></div>
    <div style="margin-top:14px">${!l ? '<button class="btn block" id="seal">Segel suratnya</button><p class="small muted center" style="margin:10px 0 0">Setelah disegel, surat tidak bisa dibaca atau diubah sampai 31 Desember ' + y + '.</p>'
      : `${canOpen && sealed ? '<button class="btn block" id="open">Buka suratnya</button>' : ''}<button class="btn line block" id="del" style="margin-top:8px">Hapus surat ini</button>`}</div>`;
  const $ = q => root.querySelector(q), jl = $('#jl'), ta = $('#lt');
  if (!l) ta.oninput = () => { try { sessionStorage.setItem(DRAF, ta.value); } catch {} };
  $('#seal')?.addEventListener('click', async () => {
    const t = ta.value.trim(), b = $('#seal'); if (!t) { toast('Tulis suratnya dulu ya'); return ta.focus(); }
    b.disabled = true; b.textContent = 'Menyegel…';
    try { await savePage({ key, notes: t, tasks: [], schedule: [], ink: [], stickers: [], texts: [], habits: {}, mood: null, template: 'polos', meta: { buka, ditulis: todayISO() } }); }
    catch (e) { b.disabled = false; b.textContent = 'Segel suratnya'; return toast('Belum tersimpan. ' + e.message); }
    try { sessionStorage.removeItem(DRAF); } catch {}
    ta.readOnly = true; jl.classList.add('sealed', 'slip', 'openflap'); await wait(850); jl.classList.remove('slip'); await wait(650);
    jl.classList.remove('openflap'); await wait(600); jl.classList.add('done'); await wait(1400);
    if (jl.isConnected) renderLetter(root, String(y));
  });
  $('#open')?.addEventListener('click', async () => { $('#open').remove(); jl.classList.remove('done'); jl.classList.add('openflap'); await wait(750); jl.classList.add('slip'); await wait(900); jl.classList.remove('sealed', 'slip', 'openflap');
    await savePage({ ...l, meta: { ...l.meta, dibaca: todayISO() } }).catch(() => {}); });
  $('#del')?.addEventListener('click', async () => { if (await confirmSheet('Hapus surat ini? Isinya tidak bisa dikembalikan.')) { await removePage(l.id); toast('Surat dihapus'); history.length > 1 ? history.back() : (location.hash = '#/planner'); } });
}
export const openJournal = () => { sessionStorage.setItem('ptab', 'diary'); location.hash = '#/planner'; };
