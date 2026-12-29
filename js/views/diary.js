// Diary: timeline kejadian harian yang enak dibaca, tanpa membuka planner satu per satu.
import { store } from '../store.js';
import { esc, sheet, toast, todayISO, fmtDate, monthLabel, compressImage, confirmSheet } from '../ui.js';
import { MOODS, questionFor, DIARY_TAGS, diaryEntries, upcomingYearly, onThisDay, newDiaryKey, savePage, removePage, pset, dayMarks, setDayMarks } from '../planner.js';
import { tambahanPopup } from '../paywall.js';
import { CONFIG } from '../config.js';

// huruf tulisan tangan hanya dimuat saat jurnal dibuka
document.head.insertAdjacentHTML('beforeend', '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Caveat:wght@500;700&display=swap">');
const MC = ['#F58FB0', '#F7A983', '#F5CB6B', '#8DB8E6', '#B59BE0'];
export const face = i => `<svg viewBox="0 0 48 48" role="img" aria-label="${MOODS[i][1]}"><circle cx="24" cy="24" r="22" fill="${MC[i]}"/><g fill="none" stroke="#4A3B40" stroke-width="2.8" stroke-linecap="round">${['<path d="M13 21q3-5 6 0M29 21q3-5 6 0"/><path d="M15 28q9 12 18 0z" fill="#4A3B40"/>', '<path d="M16 19v2M32 19v2M16 29q8 7 16 0"/>', '<path d="M16 19v2M32 19v2M17 31h14"/>', '<path d="M16 20v2M32 20v2M16 33q8-7 16 0"/>', '<path d="M12 20q4 4 8 0M28 20q4 4 8 0M18 32q3-3 6 0t6 0"/>'][i]}</g></svg>`;
// alamat foto diingat 50 menit (berlaku 1 jam) supaya membolak-balik halaman tidak memuat ulang
const urls = new Map();
export async function photoUrl(path) {
  const c = urls.get(path); if (c && c.until > Date.now()) return c.u;
  const u = await store.receiptUrl(path); if (u) urls.set(path, { u, until: Date.now() + 3e6 }); return u;
}
let draft = null; // tulisan baru yang belum disimpan, tidak hilang bila lembarnya tertutup tak sengaja

const D = { q: '', tag: 'all', open: new Set() };
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

export function entryCard(e, { full = false } = {}) {
  const tag = DIARY_TAGS[e.meta?.tag] || (e.kind === 'daynote' ? ['📝', 'Catatan harian'] : DIARY_TAGS.momen);
  const d = new Date(e.date + 'T00:00'); const body = e.notes || '';
  const long = body.length > 180 || body.split('\n').length > 4; const open = full || D.open.has(e.id);
  return `<article class="card diary" data-e="${e.id}">
    <div class="row" style="align-items:flex-start">
      <div class="dbadge"><b>${d.getDate()}</b><span>${HARI[d.getDay()].slice(0, 3)}</span></div>
      <div class="grow">
        <div class="small muted">${tag[0]} ${tag[1]}${e.mood != null ? ' · ' + MOODS[e.mood][0] : ''}${e.meta?.yearly ? ' · 🔁 tahunan' : ''}</div>
        ${e.title ? `<h3 style="margin-top:2px">${esc(e.title)}</h3>` : ''}
        ${e.meta?.q ? `<div class="small muted" style="margin-top:4px">${esc(e.meta.q)}</div>` : ''}
        <div class="dbody ${open || !long ? '' : 'clamp'}">${esc(body).replace(/\n/g, '<br>')}</div>
        ${long && !full ? `<button class="linkbtn" data-more="${e.id}">${open ? 'Tutup' : 'Baca selengkapnya'}</button>` : ''}
        ${e.meta?.photo ? `<img class="dphoto" data-photo="${esc(e.meta.photo)}" alt="">` : ''}
      </div>
      ${e.kind === 'diary' ? `<button class="x btn sm ghost" data-edit="${e.id}" aria-label="Ubah">✏️</button>` : `<a class="x btn sm ghost" href="#/planner" data-day="${e.date}" aria-label="Buka planner">↗</a>`}
    </div></article>`;
}
export async function loadPhotos(root) {
  for (const img of root.querySelectorAll('img[data-photo]')) { const u = await photoUrl(img.dataset.photo).catch(() => null); if (u) img.src = u; else if (!img.closest('.jr-pic')) img.remove(); }
}

export function renderDiaryTab(pc, rerender, onOpenDay) {
  const all = diaryEntries();
  const q = D.q.toLowerCase();
  const list = all.filter(e => (D.tag === 'all' || (D.tag === 'daynote' ? e.kind === 'daynote' : e.meta?.tag === D.tag)) &&
    (!q || (e.title + ' ' + e.notes + ' ' + (e.meta?.q || '')).toLowerCase().includes(q)));
  const up = upcomingYearly(30); const otd = onThisDay();
  let feed = '', lastM = '';
  list.forEach(e => { const m = e.date.slice(0, 7); if (m !== lastM) { feed += `<div class="daylabel" style="font-size:.9rem;margin-top:20px">${monthLabel(m)}</div>`; lastM = m; } feed += entryCard(e); });
  pc.innerHTML = `
    <div class="row"><input class="input grow" id="dq" placeholder="🔍 Cari kenangan… (mis. ulang tahun, hp)" value="${esc(D.q)}"/></div>
    <div class="chips" style="margin:10px 0 4px"><button class="chip ${D.tag === 'all' ? 'on' : ''}" data-tag="all">Semua</button>
      ${Object.entries(DIARY_TAGS).map(([k, [i, l]]) => `<button class="chip ${D.tag === k ? 'on' : ''}" data-tag="${k}">${i} ${l}</button>`).join('')}
      <button class="chip ${D.tag === 'daynote' ? 'on' : ''}" data-tag="daynote">📝 Catatan harian</button></div>
    ${!q && D.tag === 'all' && up.length ? `<div class="card tint" style="margin-top:10px"><b>🔔 Momen tahunan mendatang</b>${up.map(x => `<div class="row between small" style="margin-top:8px">
      <span>${DIARY_TAGS[x.p.meta?.tag]?.[0] || '✨'} ${esc(x.p.title || 'Momen')}${x.years > 0 ? ` <span class="muted">(${x.years} tahun)</span>` : ''}</span><b>${x.left === 0 ? 'Hari ini! 🎉' : x.left === 1 ? 'Besok' : x.left + ' hari lagi'}</b></div>`).join('')}</div>` : ''}
    ${!q && D.tag === 'all' && otd.length ? `<div class="card tint" style="margin-top:10px"><b>🕰️ Hari ini di tahun-tahun lalu</b>${otd.map(e => `<div class="small" style="margin-top:8px"><b>${e.date.slice(0, 4)}</b> · ${esc(e.title || (e.notes || '').slice(0, 60))}</div>`).join('')}</div>` : ''}
    <div id="feed">${feed || `<div class="empty"><div class="e">📖</div><p>${q || D.tag !== 'all' ? 'Tidak ada yang cocok.' : 'Jurnalmu masih kosong. Tulis kejadian hari ini: ulang tahun, barang baru, momen bahagia, atau sekadar curhat.'}</p></div>`}</div>
    <button class="btn diary-fab" data-new>✍️ Tulis</button>`;
  const dq = pc.querySelector('#dq'); let t;
  dq.oninput = () => { clearTimeout(t); t = setTimeout(() => { D.q = dq.value; rerender(); setTimeout(() => { const n = document.getElementById('dq'); n?.focus(); n?.setSelectionRange(n.value.length, n.value.length); }, 0); }, 350); };
  pc.querySelectorAll('[data-tag]').forEach(b => b.onclick = () => { D.tag = b.dataset.tag; rerender(); });
  pc.querySelectorAll('[data-more]').forEach(b => b.onclick = () => { const id = b.dataset.more; D.open.has(id) ? D.open.delete(id) : D.open.add(id); rerender(); });
  pc.querySelectorAll('[data-edit]').forEach(b => b.onclick = () => openDiaryEditor(all.find(e => e.id === b.dataset.edit), rerender));
  pc.querySelectorAll('[data-day]').forEach(a => a.onclick = ev => { ev.preventDefault(); onOpenDay(a.dataset.day); });
  pc.querySelector('[data-new]').onclick = () => openDiaryEditor(null, rerender);
  loadPhotos(pc);
}

export function openDiaryEditor(entry, done, date = todayISO()) {
  const e = entry ? { ...entry, meta: { ...(entry.meta || {}) } } : { key: newDiaryKey(), date, title: '', notes: '', mood: null, meta: { tag: 'momen' }, tasks: [], schedule: [], ink: [], stickers: [], texts: [], habits: {} };
  delete e.kind;
  // halaman kedua di hari yang sama mendapat pertanyaan berikutnya
  let skip = entry ? 0 : diaryEntries().filter(x => x.kind === 'diary' && x.date === date).length;
  if (!entry) { e.meta.q = questionFor(date, skip); if (draft?.date === date) { e.notes = draft.notes; e.mood = draft.mood; e.meta.q = draft.q; } }
  const more = !!entry && (!!e.title || !!e.meta.yearly || (e.meta.tag || 'momen') !== 'momen');
  let photoData = null; const MARKS = pset().marks; let marks = dayMarks(e.date);
  sheet(`<div id="qw"></div>
    <textarea class="input jr-input" id="db" rows="5" aria-label="Tulisan jurnal" placeholder="Tulis di sini…">${esc(e.notes || '')}</textarea>
    <div class="jr-moods">${MOODS.map(([, n], i) => `<button class="${e.mood === i ? 'on' : ''}" data-md="${i}" aria-pressed="${e.mood === i}">${face(i)}${n}</button>`).join('')}</div>
    <div class="row"><label class="btn ghost" id="pl">📷 <span id="pinfo">${e.meta.photo ? 'Ganti foto' : 'Foto'}</span><input type="file" accept="image/*" hidden id="dp"/></label><button class="btn grow" id="ds">${entry ? 'Simpan' : 'Tempel di jurnal'}</button></div>
    <div class="small muted" id="sisa" style="margin-top:8px;min-height:1.3em"></div>
    <details class="jr-det" ${more ? 'open' : ''}><summary>Judul, tanggal, dan pengingat</summary>
    <label class="f">Judul</label><input class="input" id="dt" value="${esc(e.title || '')}" placeholder="mis. Ulang tahun Ibu ke-55 / Beli HP baru" maxlength="80"/>
    <label class="f">Tanggal</label><input class="input" type="date" id="dd" value="${e.date}"/>
    <label class="f">Jenis kejadian</label><div class="chips" style="flex-wrap:wrap">${Object.entries(DIARY_TAGS).map(([k, [i, l]]) => `<button class="chip ${e.meta.tag === k ? 'on' : ''}" data-tg="${k}">${i} ${l}</button>`).join('')}</div>
    ${MARKS.length ? `<label class="f">Tandai di kalender bulanan</label><div class="chips" style="flex-wrap:wrap" id="mks"></div>` : ''}
    <label class="row" style="margin-top:14px"><span class="grow"><b>🔁 Ingatkan setiap tahun</b><div class="small muted">Untuk ulang tahun, anniversary, hari penting</div></span>
      <span class="toggle"><input type="checkbox" id="dy" ${e.meta.yearly ? 'checked' : ''}/><span></span></span></label></details>
    ${entry ? `<button class="btn line block" id="dx" style="margin-top:12px">Hapus halaman ini</button>` : ''}`, (el, close) => {
    const keep = () => { if (!entry) draft = { date, q: e.meta.q, mood: e.mood, notes: el.querySelector('#db').value }; };
    const drawQ = () => { const w = el.querySelector('#qw');
      w.innerHTML = e.meta.q ? `<h2>${esc(e.meta.q)}</h2><div class="row small" style="margin:6px 0 10px;gap:16px">${entry ? '' : '<button class="linkbtn" data-ganti>Ganti pertanyaan</button>'}<button class="linkbtn" data-bebas>Tulis bebas</button></div>`
        : `<h2>${entry ? 'Ubah halaman' : 'Tulis bebas'}</h2><div class="row small" style="margin:6px 0 10px">${entry ? '' : '<button class="linkbtn" data-ganti>Pakai pertanyaan</button>'}</div>`;
      w.querySelector('[data-ganti]')?.addEventListener('click', () => { e.meta.q = questionFor(date, ++skip); drawQ(); keep(); });
      w.querySelector('[data-bebas]')?.addEventListener('click', () => { delete e.meta.q; drawQ(); keep(); }); };
    drawQ(); el.querySelector('#db').oninput = keep;
    el.querySelectorAll('[data-tg]').forEach(b => b.onclick = () => { e.meta.tag = b.dataset.tg; el.querySelectorAll('[data-tg]').forEach(x => x.classList.toggle('on', x === b));
      if (b.dataset.tg === 'ultah') el.querySelector('#dy').checked = true; });
    const drawMarks = () => { const box = el.querySelector('#mks'); if (!box) return;
      box.innerHTML = MARKS.map(m => { const on = marks.includes(m.k); return `<button class="chip ${on ? 'on' : ''}" data-mk="${m.k}" style="${on ? `background:${m.c};border-color:${m.c};color:#fff` : `border-color:${m.c}`}">${m.i} ${esc(m.n)}</button>`; }).join('');
      box.querySelectorAll('[data-mk]').forEach(b => b.onclick = () => { const k = b.dataset.mk; marks = marks.includes(k) ? marks.filter(x => x !== k) : [...marks, k]; drawMarks(); }); };
    drawMarks();
    el.querySelector('#dd').onchange = ev => { if (!entry) { marks = dayMarks(ev.target.value || todayISO()); drawMarks(); } };
    el.querySelectorAll('[data-md]').forEach(b => b.onclick = () => { e.mood = e.mood === +b.dataset.md ? null : +b.dataset.md; el.querySelectorAll('[data-md]').forEach(x => { const on = +x.dataset.md === e.mood; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); }); keep(); });
    // jatah foto: dicek saat formulir dibuka, dan sekali lagi oleh server saat menyimpan
    let sisa = null; const label = el.querySelector('#pl'), awalFoto = e.meta.photo ? 'Ganti foto' : 'Foto';
    const cekSisa = () => store.fotoSisa().then(s => { sisa = s; const x = el.querySelector('#sisa'); if (!s || !x) return;
      x.textContent = s.gratis ? `Sisa ${s.gratis} dari ${CONFIG.FOTO_GRATIS} foto gratis bulan ini${s.tambahan ? `, plus ${s.tambahan} foto tambahan` : ''}` : s.tambahan ? `Sisa ${s.tambahan} foto tambahan` : 'Jatah foto bulan ini habis. Menulis tetap bebas.'; }).catch(() => {});
    const tawar = () => tambahanPopup('foto', { sebab: `${CONFIG.FOTO_GRATIS} foto gratis bulan ini sudah terpakai. Bulan depan dapat ${CONFIG.FOTO_GRATIS} lagi.`, selesai: cekSisa });
    cekSisa(); label.onclick = ev => { if (sisa && !photoData && !sisa.gratis && !sisa.tambahan) { ev.preventDefault(); tawar(); } };
    el.querySelector('#dp').onchange = async ev => { const f = ev.target.files[0]; if (!f) return; try { photoData = await compressImage(f, 800, 0.7); } catch { return toast('Foto tidak bisa dibaca. Coba pilih foto lain.'); } el.querySelector('#pinfo').textContent = 'Ganti foto'; const pl = el.querySelector('#pl'); pl.classList.add('jr-pick'); pl.style.backgroundImage = `linear-gradient(#0006,#0006),url(${photoData})`; };
    el.querySelector('#ds').onclick = async () => {
      e.title = el.querySelector('#dt').value.trim(); e.notes = el.querySelector('#db').value.trim(); e.date = el.querySelector('#dd').value || todayISO(); e.meta.yearly = el.querySelector('#dy').checked;
      if (!e.title && !e.notes) return toast('Tulis dulu sedikit ya');
      const btn = el.querySelector('#ds'); btn.disabled = true; btn.textContent = 'Menyimpan…';
      try { if (photoData) { e.meta.photo = await store.saveReceipt(photoData, { own: true, jatah: true }); urls.set(e.meta.photo, { u: photoData, until: Date.now() + 3e6 }); photoData = null; } const row = await savePage(e); draft = null;
        const before = dayMarks(e.date); if (MARKS.length && before.slice().sort().join() !== marks.slice().sort().join()) await setDayMarks(e.date, marks);
        close(); toast('Tersimpan di jurnal'); done?.(row, !entry); }
      catch (err) {
        if (err.jatahHabis) { photoData = null; label.classList.remove('jr-pick'); label.style.backgroundImage = ''; el.querySelector('#pinfo').textContent = awalFoto; el.querySelector('#dp').value = ''; cekSisa(); tawar(); }
        toast(err.jatahHabis ? 'Foto belum ikut tersimpan. Tulisanmu masih di sini.' : 'Gagal: ' + err.message); btn.disabled = false; btn.textContent = entry ? 'Simpan' : 'Tempel di jurnal'; }
    };
    el.querySelector('#dx')?.addEventListener('click', async () => { close(); if (await confirmSheet('Hapus halaman jurnal ini?')) { await removePage(e.id); done?.(); } });
  });
}
