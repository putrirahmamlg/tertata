import { store } from '../store.js';
import { esc, topbar, sheet, toast, todayISO, fmtDay, fmtDate, monthLabel, confirmSheet } from '../ui.js';
import { MOODS, TEMPLATES, COVERS, pset, savePset, getPage, savePage, removePage, notebooks, newNoteKey, dayKey, weekKey, monthKey, weekStart, addDays } from '../planner.js';
import { shiftMonth } from '../calc.js';
import { renderCanvas } from './canvas.js';
import { renderDiaryTab, openDiaryEditor, entryCard, loadPhotos } from './diary.js';
import { diaryEntries } from '../planner.js';

const P = { tab: sessionStorage.getItem('ptab') || 'harian', date: todayISO(), month: todayISO().slice(0, 7) };
const HARI = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

export function renderPlanner(root, sub, key) {
  if (sub === 'kanvas' && key) {
    const k = decodeURIComponent(key); const pg = getPage(k);
    const title = k.startsWith('day:') ? fmtDay(k.slice(4)) : pg.title || 'Catatan';
    return renderCanvas(root, k, title);
  }
  sessionStorage.removeItem('ptab');
  topbar('Planner', { right: `<button class="btn sm ghost" data-today>Hari ini</button>` });
  document.querySelector('[data-today]').onclick = () => { P.date = todayISO(); P.month = P.date.slice(0, 7); renderPlanner(root); };
  root.innerHTML = `<div class="seg" style="margin-bottom:14px">${[['harian', 'Harian'], ['mingguan', 'Minggu'], ['bulanan', 'Bulan'], ['diary', 'Diary'], ['catatan', 'Buku']].map(([k, l]) => `<button data-tab="${k}" class="${P.tab === k ? 'on' : ''}">${l}</button>`).join('')}</div><div id="pc"></div>`;
  root.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { P.tab = b.dataset.tab; renderPlanner(root); });
  const pc = root.querySelector('#pc');
  if (P.tab === 'diary') return renderDiaryTab(pc, () => renderPlanner(root), d => { P.date = d; P.tab = 'harian'; renderPlanner(root); });
  ({ harian: daily, mingguan: weekly, bulanan: monthly, catatan: books })[P.tab](pc, root);
}

/* ---------- komponen to-do ---------- */
function taskList(page, { placeholder = 'Tambah tugas…', withTime = false } = {}) {
  const tasks = [...page.tasks].map((t, i) => ({ ...t, i })).sort((a, b) => (a.done - b.done) || (a.time || '99').localeCompare(b.time || '99'));
  return `<div>${tasks.map(t => `<div class="task ${t.done ? 'done' : ''}"><button class="ck" data-ck="${t.i}">${t.done ? '✓' : ''}</button>
      <div class="grow tx">${t.time ? `<b class="small" style="color:var(--accent)">${t.time}</b> ` : ''}${esc(t.t)}</div><button class="x" data-rm="${t.i}" aria-label="Hapus">✕</button></div>`).join('') ||
    `<p class="small muted" style="margin:6px 2px">Belum ada. Tulis yang ingin kamu selesaikan.</p>`}</div>
    <form class="row" data-add style="margin-top:10px">${withTime ? `<input class="input" type="time" name="tm" style="width:110px;flex:0 0 110px">` : ''}<input class="input grow" name="tx" placeholder="${placeholder}" autocomplete="off"/><button class="btn">＋</button></form>`;
}
function bindTasks(el, page, rerender) {
  el.querySelectorAll('[data-ck]').forEach(b => b.onclick = async () => { const t = page.tasks[+b.dataset.ck]; t.done = !t.done; await savePage(page); if (t.done) toast('Mantap, satu beres ✨'); rerender(); });
  el.querySelectorAll('[data-rm]').forEach(b => b.onclick = async () => { page.tasks.splice(+b.dataset.rm, 1); await savePage(page); rerender(); });
  el.querySelector('[data-add]').onsubmit = async e => { e.preventDefault(); const f = e.target; const t = f.tx.value.trim(); if (!t) return;
    page.tasks.push({ t, done: false, ...(f.tm?.value ? { time: f.tm.value } : {}) }); await savePage(page); rerender(); };
}

/* ---------- Harian ---------- */
function daily(pc, root) {
  const page = getPage(dayKey(P.date)); const ps = pset();
  const done = page.tasks.filter(t => t.done).length;
  pc.innerHTML = `
    <div class="row between"><button class="btn sm ghost" data-d="-1">‹</button><div class="center"><b>${fmtDay(P.date)}</b><div class="small muted">${fmtDate(P.date)}</div></div><button class="btn sm ghost" data-d="1">›</button></div>
    <div class="card" style="margin-top:12px"><div class="row between"><h3>Mood hari ini</h3><span class="small muted">${page.mood != null ? MOODS[page.mood][1] : ''}</span></div>
      <div class="mood" style="margin-top:10px">${MOODS.map(([e], i) => `<button class="${page.mood === i ? 'on' : ''}" data-mood="${i}">${e}</button>`).join('')}</div></div>
    <div class="section-title"><h2>To-do & jadwal</h2><span class="small muted">${done}/${page.tasks.length} selesai</span></div>
    <div class="card" id="tasks">${taskList(page, { withTime: true, placeholder: 'mis. Rapat 10.00 / beli kado' })}</div>
    <div class="section-title"><h2>Kebiasaan</h2><a href="#" data-habits>Atur</a></div>
    <div class="chips" style="flex-wrap:wrap">${ps.habits.map(h => `<button class="chip ${page.habits?.[h.k] ? 'on' : ''}" data-h="${h.k}">${h.i} ${esc(h.n)}</button>`).join('')}</div>
    <div class="section-title"><h2>📖 Diary hari ini</h2><a href="#" data-diary>＋ Tulis</a></div>
    <div id="dy">${diaryEntries().filter(e => e.kind === 'diary' && e.date === P.date).map(e => entryCard(e)).join('') || '<p class="small muted" style="margin:0 4px">Ada kejadian spesial? Ulang tahun, barang baru, momen bahagia… catat di diary.</p>'}</div>
    <div class="section-title"><h2>Catatan</h2></div>
    <div class="card"><textarea class="input" id="nt" rows="4" placeholder="Apa yang kamu pikirkan hari ini?" style="border:0;padding:0;background:transparent;resize:vertical">${esc(page.notes || '')}</textarea></div>
    <a class="card row" href="#/planner/kanvas/${encodeURIComponent(dayKey(P.date))}" style="margin-top:12px;text-decoration:none;color:inherit">
      <div class="ico">✍️</div><div class="grow"><b>Halaman tulis tangan</b><div class="small muted">${page.ink?.length || page.stickers?.length ? `${page.ink.length} goresan · ${page.stickers.length} stiker` : 'Corat-coret, stiker & template ala GoodNotes'}</div></div><span class="muted">›</span></a>`;
  const re = () => renderPlanner(root);
  pc.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { P.date = addDays(P.date, +b.dataset.d); re(); });
  pc.querySelectorAll('[data-mood]').forEach(b => b.onclick = async () => { page.mood = page.mood === +b.dataset.mood ? null : +b.dataset.mood; await savePage(page); re(); });
  pc.querySelectorAll('[data-h]').forEach(b => b.onclick = async () => { page.habits = { ...page.habits, [b.dataset.h]: !page.habits?.[b.dataset.h] }; await savePage(page); re(); });
  pc.querySelector('#nt').onblur = async e => { if (e.target.value !== (page.notes || '')) { page.notes = e.target.value; await savePage(page); toast('Catatan tersimpan'); } };
  pc.querySelector('[data-diary]').onclick = e => { e.preventDefault(); openDiaryEditor(null, re, P.date); };
  pc.querySelectorAll('#dy [data-edit]').forEach(b => b.onclick = () => openDiaryEditor(diaryEntries().find(x => x.id === b.dataset.edit), re));
  loadPhotos(pc);
  pc.querySelector('[data-habits]').onclick = e => { e.preventDefault(); editHabits(re); };
  bindTasks(pc.querySelector('#tasks'), page, re);
}

function editHabits(done) {
  let hs = pset().habits.map(h => ({ ...h }));
  const IC = ['💧', '🏃‍♀️', '📚', '😴', '🥗', '🧘‍♀️', '💊', '🚶‍♀️', '📵', '🧹', '✍️', '🌿'];
  const draw = (el, close) => {
    el.innerHTML = `<div class="grab"></div><h2>Kebiasaan harian</h2><div class="list">${hs.map((h, i) => `<div class="item" style="cursor:default"><span style="font-size:1.3rem">${h.i}</span><b class="grow">${esc(h.n)}</b><button class="x btn sm ghost" data-del="${i}">✕</button></div>`).join('')}</div>
      <label class="f">Tambah kebiasaan</label><div class="chips">${IC.map((i, k) => `<button class="chip ${k === 0 ? 'on' : ''}" data-ic="${i}">${i}</button>`).join('')}</div>
      <div class="row" style="margin-top:8px"><input class="input grow" id="hn" placeholder="mis. Jalan kaki 20 menit"/><button class="btn" id="ha">＋</button></div>
      <button class="btn block" id="ok" style="margin-top:14px">Simpan</button>`;
    let icon = IC[0];
    el.querySelectorAll('[data-ic]').forEach(b => b.onclick = () => { icon = b.dataset.ic; el.querySelectorAll('[data-ic]').forEach(x => x.classList.toggle('on', x === b)); });
    el.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { hs.splice(+b.dataset.del, 1); draw(el, close); });
    el.querySelector('#ha').onclick = () => { const n = el.querySelector('#hn').value.trim(); if (!n) return; hs.push({ k: 'h' + Date.now().toString(36), n, i: icon }); draw(el, close); };
    el.querySelector('#ok').onclick = async () => { close(); await savePset({ habits: hs }); done(); };
  };
  sheet('', draw);
}

/* ---------- Mingguan ---------- */
function weekly(pc, root) {
  const ws = weekStart(P.date); const days = Array.from({ length: 7 }, (_, i) => addDays(ws, i));
  const wp = getPage(weekKey(P.date)); const ps = pset(); const re = () => renderPlanner(root);
  pc.innerHTML = `
    <div class="row between"><button class="btn sm ghost" data-w="-7">‹</button><b>${fmtDate(days[0])} – ${fmtDate(days[6])}</b><button class="btn sm ghost" data-w="7">›</button></div>
    <div class="section-title"><h2>🎯 Fokus minggu ini</h2></div><div class="card" id="wt">${taskList(wp, { placeholder: 'mis. Selesaikan laporan' })}</div>
    <div class="section-title"><h2>Hari demi hari</h2></div>
    <div class="card"><div class="list">${days.map(d => { const p = getPage(dayKey(d)); const n = p.tasks.length, k = p.tasks.filter(t => t.done).length;
      return `<div class="item" data-go="${d}"><div class="ico" style="flex-direction:column;font-size:.75rem;${d === todayISO() ? 'background:var(--accent);color:var(--on-accent)' : ''}"><b>${HARI[new Date(d + 'T00:00').getDay()]}</b>${+d.slice(8)}</div>
        <div class="grow"><div class="small" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${p.tasks.slice(0, 2).map(t => (t.done ? '✓ ' : '• ') + esc(t.t)).join('  ') || '<span class="muted">Kosong</span>'}</div>
          ${n ? `<div class="progress" style="margin-top:6px;height:6px"><i style="width:${(k / n) * 100}%"></i></div>` : ''}</div>
        <span>${p.mood != null ? MOODS[p.mood][0] : ''}</span></div>`; }).join('')}</div></div>
    <div class="section-title"><h2>Habit tracker</h2></div>
    <div class="card" style="overflow-x:auto"><table style="width:100%;border-collapse:collapse;text-align:center;font-size:.85rem">
      <tr><td></td>${days.map(d => `<td class="muted small">${HARI[new Date(d + 'T00:00').getDay()]}</td>`).join('')}</tr>
      ${ps.habits.map(h => `<tr><td style="text-align:left;padding:6px 4px;white-space:nowrap">${h.i} <span class="small">${esc(h.n)}</span></td>${days.map(d => { const on = getPage(dayKey(d)).habits?.[h.k];
        return `<td><button data-hb="${h.k}|${d}" style="width:28px;height:28px;border-radius:8px;border:1.5px solid var(--line);background:${on ? 'var(--accent)' : 'transparent'};color:var(--on-accent)">${on ? '✓' : ''}</button></td>`; }).join('')}</tr>`).join('')}
    </table></div>`;
  pc.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { P.date = addDays(P.date, +b.dataset.w); re(); });
  pc.querySelectorAll('[data-go]').forEach(r => r.onclick = () => { P.date = r.dataset.go; P.tab = 'harian'; re(); });
  pc.querySelectorAll('[data-hb]').forEach(b => b.onclick = async () => { const [k, d] = b.dataset.hb.split('|'); const p = getPage(dayKey(d)); p.habits = { ...p.habits, [k]: !p.habits?.[k] }; await savePage(p); re(); });
  bindTasks(pc.querySelector('#wt'), wp, re);
}

/* ---------- Bulanan ---------- */
function monthly(pc, root) {
  const [y, m] = P.month.split('-').map(Number); const first = new Date(y, m - 1, 1).getDay(), days = new Date(y, m, 0).getDate();
  const mp = getPage(monthKey(P.month)); const re = () => renderPlanner(root);
  const moods = {}; let cells = '';
  for (let i = 1; i <= days; i++) { const d = `${P.month}-${String(i).padStart(2, '0')}`; const p = getPage(dayKey(d));
    if (p.mood != null) moods[p.mood] = (moods[p.mood] || 0) + 1;
    const open = p.tasks.filter(t => !t.done).length;
    cells += `<button data-go="${d}" style="aspect-ratio:1;border-radius:12px;border:${d === todayISO() ? '2px solid var(--accent)' : '1px solid var(--line)'};background:var(--surface);padding:2px;font-size:.78rem;position:relative">
      <div>${i}</div><div style="font-size:.95rem;line-height:1">${p.mood != null ? MOODS[p.mood][0] : ''}</div>${open ? `<i style="position:absolute;top:4px;right:5px;width:6px;height:6px;border-radius:50%;background:var(--accent)"></i>` : ''}</button>`; }
  pc.innerHTML = `
    <div class="row between"><button class="btn sm ghost" data-m="-1">‹</button><b>${monthLabel(P.month)}</b><button class="btn sm ghost" data-m="1">›</button></div>
    <div class="card" style="margin-top:12px"><div style="display:grid;grid-template-columns:repeat(7,1fr);gap:5px;text-align:center">
      ${HARI.map(h => `<div class="small muted">${h}</div>`).join('')}${'<div></div>'.repeat(first)}${cells}</div>
      <p class="small muted" style="margin:10px 0 0">• titik = ada tugas belum selesai · emoji = mood harian</p></div>
    ${Object.keys(moods).length ? `<div class="card"><b>Mood bulan ini</b><div class="row" style="margin-top:8px;gap:14px">${Object.entries(moods).sort((a, b) => b[1] - a[1]).map(([i, n]) => `<span>${MOODS[i][0]} <b>${n}</b></span>`).join('')}</div></div>` : ''}
    <div class="section-title"><h2>🌟 Target bulan ini</h2></div><div class="card" id="mt">${taskList(mp, { placeholder: 'mis. Nabung 1 juta, khatam 1x' })}</div>`;
  pc.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { P.month = shiftMonth(P.month, +b.dataset.m); re(); });
  pc.querySelectorAll('[data-go]').forEach(r => r.onclick = () => { P.date = r.dataset.go; P.tab = 'harian'; re(); });
  bindTasks(pc.querySelector('#mt'), mp, re);
}

/* ---------- Buku catatan ---------- */
function books(pc, root) {
  const list = notebooks(); const re = () => renderPlanner(root);
  pc.innerHTML = `<div class="grid2" style="grid-template-columns:repeat(3,1fr);gap:12px">
      <button class="nb-cover" data-new style="background:var(--surface2);color:var(--muted);border:2px dashed var(--line);justify-content:center;align-items:center;font-size:2rem">＋<span class="small">Buku baru</span></button>
      ${list.map(n => `<div style="position:relative"><a class="nb-cover" href="#/planner/kanvas/${encodeURIComponent(n.key)}" style="background:${n.cover || COVERS[0]}"><b style="font-size:.9rem;line-height:1.2">${esc(n.title || 'Tanpa judul')}</b>
        <span style="font-size:.68rem;opacity:.85">${TEMPLATES[n.template] || ''}</span></a><button data-ed="${n.id}" style="position:absolute;top:6px;right:6px;border:0;background:rgba(255,255,255,.85);border-radius:99px;width:26px;height:26px">⋯</button></div>`).join('')}</div>
    ${!list.length ? `<p class="center small muted" style="margin-top:16px">Buat buku untuk catatan kajian, jurnal, rencana belajar, resep, atau sketsa.</p>` : ''}`;
  pc.querySelector('[data-new]').onclick = () => editBook({ key: newNoteKey(), template: 'garis', cover: COVERS[0], tasks: [], schedule: [], ink: [], stickers: [], texts: [], habits: {} }, true, re);
  pc.querySelectorAll('[data-ed]').forEach(b => b.onclick = () => editBook({ ...list.find(n => n.id === b.dataset.ed) }, false, re));
}
function editBook(nb, isNew, re) {
  sheet(`<h2>${isNew ? 'Buku baru' : 'Ubah buku'}</h2>
    <label class="f">Judul</label><input class="input" id="t" value="${esc(nb.title || '')}" placeholder="mis. Catatan Kajian"/>
    <label class="f">Warna sampul</label><div class="colors">${COVERS.map(c => `<button style="background:${c}" class="${nb.cover === c ? 'on' : ''}" data-cv="${c}"></button>`).join('')}</div>
    <label class="f">Template kertas</label><div class="chips" style="flex-wrap:wrap">${Object.entries(TEMPLATES).map(([k, l]) => `<button class="chip ${nb.template === k ? 'on' : ''}" data-tp="${k}">${l}</button>`).join('')}</div>
    <button class="btn block" id="s" style="margin-top:16px">${isNew ? 'Buat & buka' : 'Simpan'}</button>${!isNew ? `<button class="btn line block" id="d" style="margin-top:8px">Hapus buku</button>` : ''}`, (el, close) => {
    el.querySelectorAll('[data-cv]').forEach(b => b.onclick = () => { nb.cover = b.dataset.cv; el.querySelectorAll('[data-cv]').forEach(x => x.classList.toggle('on', x === b)); });
    el.querySelectorAll('[data-tp]').forEach(b => b.onclick = () => { nb.template = b.dataset.tp; el.querySelectorAll('[data-tp]').forEach(x => x.classList.toggle('on', x === b)); });
    el.querySelector('#s').onclick = async () => { nb.title = el.querySelector('#t').value.trim() || 'Tanpa judul'; const saved = await savePage(nb); close();
      if (isNew) location.hash = '#/planner/kanvas/' + encodeURIComponent(saved.key); else re(); };
    el.querySelector('#d')?.addEventListener('click', async () => { close(); if (await confirmSheet('Hapus buku ini beserta isinya?')) { await removePage(nb.id); re(); } });
  });
}
