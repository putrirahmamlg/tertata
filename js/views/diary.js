// Diary: timeline kejadian harian yang enak dibaca, tanpa membuka planner satu per satu.
import { store } from '../store.js';
import { esc, sheet, toast, todayISO, fmtDate, monthLabel, compressImage, confirmSheet } from '../ui.js';
import { MOODS, DIARY_TAGS, diaryEntries, upcomingYearly, onThisDay, newDiaryKey, savePage, removePage, pset, dayMarks, setDayMarks } from '../planner.js';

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
        <div class="dbody ${open || !long ? '' : 'clamp'}">${esc(body).replace(/\n/g, '<br>')}</div>
        ${long && !full ? `<button class="linkbtn" data-more="${e.id}">${open ? 'Tutup' : 'Baca selengkapnya'}</button>` : ''}
        ${e.meta?.photo ? `<img class="dphoto" data-photo="${esc(e.meta.photo)}" alt="">` : ''}
      </div>
      ${e.kind === 'diary' ? `<button class="x btn sm ghost" data-edit="${e.id}" aria-label="Ubah">✏️</button>` : `<a class="x btn sm ghost" href="#/planner" data-day="${e.date}" aria-label="Buka planner">↗</a>`}
    </div></article>`;
}
export async function loadPhotos(root) {
  for (const img of root.querySelectorAll('img[data-photo]')) { const u = await store.receiptUrl(img.dataset.photo); if (u) img.src = u; else img.remove(); }
}

export function renderDiaryTab(pc, rerender, onOpenDay) {
  const all = diaryEntries();
  const q = D.q.toLowerCase();
  const list = all.filter(e => (D.tag === 'all' || (D.tag === 'daynote' ? e.kind === 'daynote' : e.meta?.tag === D.tag)) &&
    (!q || (e.title + ' ' + e.notes).toLowerCase().includes(q)));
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
    <div id="feed">${feed || `<div class="empty"><div class="e">📖</div><p>${q || D.tag !== 'all' ? 'Tidak ada yang cocok.' : 'Diary-mu masih kosong. Tulis kejadian hari ini: ulang tahun, barang baru, momen bahagia, atau sekadar curhat.'}</p></div>`}</div>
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
  let photoData = null; const MARKS = pset().marks; let marks = dayMarks(e.date);
  sheet(`<h2>${entry ? 'Ubah diary' : 'Tulis diary'}</h2>
    <label class="f">Tanggal</label><input class="input" type="date" id="dd" value="${e.date}"/>
    <label class="f">Jenis kejadian</label><div class="chips" style="flex-wrap:wrap">${Object.entries(DIARY_TAGS).map(([k, [i, l]]) => `<button class="chip ${e.meta.tag === k ? 'on' : ''}" data-tg="${k}">${i} ${l}</button>`).join('')}</div>
    <label class="f">Judul</label><input class="input" id="dt" value="${esc(e.title || '')}" placeholder="mis. Ulang tahun Ibu ke-55 / Beli HP baru" maxlength="80"/>
    <label class="f">Ceritakan</label><textarea class="input" id="db" rows="6" placeholder="Apa yang terjadi? Bagaimana perasaanmu?">${esc(e.notes || '')}</textarea>
    <label class="f">Perasaan</label><div class="mood">${MOODS.map(([m], i) => `<button class="${e.mood === i ? 'on' : ''}" data-md="${i}">${m}</button>`).join('')}</div>
    ${MARKS.length ? `<label class="f">Tandai di kalender bulanan</label><div class="chips" style="flex-wrap:wrap" id="mks"></div>` : ''}
    <div class="row" style="margin-top:14px"><label class="btn ghost sm">📷 ${e.meta.photo ? 'Ganti foto' : 'Tambah foto'}<input type="file" accept="image/*" hidden id="dp"/></label><span class="small muted" id="pinfo">${e.meta.photo ? 'Ada foto' : ''}</span></div>
    <label class="row" style="margin-top:14px"><span class="grow"><b>🔁 Ingatkan setiap tahun</b><div class="small muted">Untuk ulang tahun, anniversary, hari penting</div></span>
      <span class="toggle"><input type="checkbox" id="dy" ${e.meta.yearly ? 'checked' : ''}/><span></span></span></label>
    <button class="btn block" id="ds" style="margin-top:16px">Simpan</button>${entry ? `<button class="btn line block" id="dx" style="margin-top:8px">Hapus</button>` : ''}`, (el, close) => {
    el.querySelectorAll('[data-tg]').forEach(b => b.onclick = () => { e.meta.tag = b.dataset.tg; el.querySelectorAll('[data-tg]').forEach(x => x.classList.toggle('on', x === b));
      if (b.dataset.tg === 'ultah') el.querySelector('#dy').checked = true; });
    const drawMarks = () => { const box = el.querySelector('#mks'); if (!box) return;
      box.innerHTML = MARKS.map(m => { const on = marks.includes(m.k); return `<button class="chip ${on ? 'on' : ''}" data-mk="${m.k}" style="${on ? `background:${m.c};border-color:${m.c};color:#fff` : `border-color:${m.c}`}">${m.i} ${esc(m.n)}</button>`; }).join('');
      box.querySelectorAll('[data-mk]').forEach(b => b.onclick = () => { const k = b.dataset.mk; marks = marks.includes(k) ? marks.filter(x => x !== k) : [...marks, k]; drawMarks(); }); };
    drawMarks();
    el.querySelector('#dd').onchange = ev => { if (!entry) { marks = dayMarks(ev.target.value || todayISO()); drawMarks(); } };
    el.querySelectorAll('[data-md]').forEach(b => b.onclick = () => { e.mood = e.mood === +b.dataset.md ? null : +b.dataset.md; el.querySelectorAll('[data-md]').forEach(x => x.classList.toggle('on', +x.dataset.md === e.mood)); });
    el.querySelector('#dp').onchange = async ev => { const f = ev.target.files[0]; if (!f) return; try { photoData = await compressImage(f, 1200, 0.8); } catch { return toast('Foto tidak bisa dibaca. Coba pilih foto lain.'); } el.querySelector('#pinfo').textContent = '✓ Foto dipilih'; };
    el.querySelector('#ds').onclick = async () => {
      e.title = el.querySelector('#dt').value.trim(); e.notes = el.querySelector('#db').value.trim(); e.date = el.querySelector('#dd').value || todayISO(); e.meta.yearly = el.querySelector('#dy').checked;
      if (!e.title && !e.notes) return toast('Tulis judul atau ceritanya dulu ya');
      const btn = el.querySelector('#ds'); btn.disabled = true; btn.textContent = 'Menyimpan…';
      try { if (photoData) e.meta.photo = await store.saveReceipt(photoData); await savePage(e);
        const before = dayMarks(e.date); if (MARKS.length && before.slice().sort().join() !== marks.slice().sort().join()) await setDayMarks(e.date, marks);
        close(); toast('Tersimpan di diary 📖'); done?.(); }
      catch (err) { toast('Gagal: ' + err.message); btn.disabled = false; btn.textContent = 'Simpan'; }
    };
    el.querySelector('#dx')?.addEventListener('click', async () => { close(); if (await confirmSheet('Hapus catatan diary ini?')) { await removePage(e.id); done?.(); } });
  });
}
