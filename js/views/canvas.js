// Kanvas tulis tangan ala GoodNotes: pena, pensil, stabilo, penghapus, bentuk, teks, stiker, laser.
import { esc, topbar, sheet, toast, compressImage, confirmSheet } from '../ui.js';
import { kv, store } from '../store.js';
import { getPage, savePage, pset, savePset, TOOLS, TEMPLATES, STICKERS, STICKER_PACK, noteBase, notePageNo, notePageKey, notePageCount, addNotePage, removeNotePage } from '../planner.js';

const W = 1000, H = 1414, PAPER = '#FFFDF8', LINE = '#E4DCD2';
const SIZES = { pena: [2, 3.5, 6], pensil: [1.5, 2.5, 4], stabilo: [14, 22, 32], penghapus: [14, 26, 44], garis: [2, 4, 7], kotak: [2, 4, 7], lingkaran: [2, 4, 7] };
const HOURS = Array.from({ length: 18 }, (_, i) => i + 5);

export function drawTemplate(ctx, tpl) {
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = LINE; ctx.fillStyle = LINE; ctx.lineWidth = 1.5;
  const hl = (y, x1 = 60, x2 = W - 60) => { ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke(); };
  const vl = (x, y1, y2) => { ctx.beginPath(); ctx.moveTo(x, y1); ctx.lineTo(x, y2); ctx.stroke(); };
  const label = (t, x, y, size = 22) => { ctx.save(); ctx.fillStyle = '#B9ADA0'; ctx.font = `600 ${size}px system-ui, sans-serif`; ctx.fillText(t, x, y); ctx.restore(); };
  if (tpl === 'garis') { for (let y = 140; y < H - 40; y += 46) hl(y); ctx.strokeStyle = '#F2B8C0'; vl(110, 40, H - 40); }
  else if (tpl === 'kotak') { for (let x = 40; x < W; x += 40) vl(x, 0, H); for (let y = 40; y < H; y += 40) hl(y, 0, W); }
  else if (tpl === 'titik') { for (let x = 40; x < W; x += 40) for (let y = 40; y < H; y += 40) { ctx.beginPath(); ctx.arc(x, y, 2.2, 0, 7); ctx.fill(); } }
  else if (tpl === 'cornell') { ctx.lineWidth = 2.5; hl(150, 40, W - 40); vl(300, 150, 1170); hl(1170, 40, W - 40); ctx.lineWidth = 1.2; for (let y = 200; y < 1170; y += 46) hl(y, 310, W - 40);
    label('Judul & tanggal', 50, 120); label('Kata kunci / pertanyaan', 50, 190, 18); label('Catatan', 320, 190, 18); label('Ringkasan', 50, 1210, 18); }
  else if (tpl === 'jadwal') { label('Jadwal hari ini', 60, 90, 30); const top = 140, rh = (H - top - 40) / HOURS.length;
    HOURS.forEach((h, i) => { const y = top + i * rh; hl(y); label(String(h).padStart(2, '0') + ':00', 60, y + 30, 20); }); ctx.lineWidth = 1; vl(160, top, H - 40); }
  else if (tpl === 'todo') { label('To-do list', 60, 90, 30); for (let y = 160; y < H - 60; y += 62) { ctx.strokeRect(70, y - 30, 30, 30); hl(y, 120); } }
  else if (tpl === 'syukur') { const secs = [['Hari ini aku bersyukur atas…', 110], ['Hal baik yang terjadi hari ini', 520], ['Besok aku ingin…', 930]];
    secs.forEach(([t, y]) => { label(t, 60, y, 28); for (let k = 1; k <= 7; k++) hl(y + 20 + k * 46); }); }
}

function shapePoints(s) {
  const [x1, y1, x2, y2] = s.p;
  if (s.t === 'garis') return [x1, y1, x2, y2];
  if (s.t === 'kotak') return [x1, y1, x2, y1, x2, y2, x1, y2, x1, y1];
  if (s.t === 'lingkaran') { const cx = (x1 + x2) / 2, cy = (y1 + y2) / 2, rx = Math.abs(x2 - x1) / 2, ry = Math.abs(y2 - y1) / 2, o = [];
    for (let a = 0; a <= 64; a++) { const t = (a / 64) * Math.PI * 2; o.push(cx + rx * Math.cos(t), cy + ry * Math.sin(t)); } return o; }
  return null;
}
export function drawStroke(ctx, s) {
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = s.c;
  if (s.t === 'stabilo') { ctx.globalAlpha = 0.35; ctx.lineCap = 'butt'; ctx.globalCompositeOperation = 'multiply'; }
  if (s.t === 'pensil') ctx.globalAlpha = 0.8;
  const sp = shapePoints(s);
  if (sp) { ctx.lineWidth = s.w; ctx.beginPath(); ctx.moveTo(sp[0], sp[1]); for (let i = 2; i < sp.length; i += 2) ctx.lineTo(sp[i], sp[i + 1]); ctx.stroke(); ctx.restore(); return; }
  const p = s.p, n = p.length / 3;
  if (n === 1) { ctx.fillStyle = s.c; ctx.beginPath(); ctx.arc(p[0], p[1], s.w / 2, 0, 7); ctx.fill(); ctx.restore(); return; }
  const pr = s.t === 'pena' && s.pr; // tekanan stylus
  if (!pr) { ctx.lineWidth = s.w; ctx.beginPath(); ctx.moveTo(p[0], p[1]);
    for (let i = 1; i < n - 1; i++) { const mx = (p[i * 3] + p[i * 3 + 3]) / 2, my = (p[i * 3 + 1] + p[i * 3 + 4]) / 2; ctx.quadraticCurveTo(p[i * 3], p[i * 3 + 1], mx, my); }
    ctx.lineTo(p[(n - 1) * 3], p[(n - 1) * 3 + 1]); ctx.stroke(); }
  else for (let i = 1; i < n; i++) { ctx.lineWidth = s.w * (0.35 + (p[i * 3 + 2] / 100) * 1.3); ctx.beginPath(); ctx.moveTo(p[i * 3 - 3], p[i * 3 - 2]); ctx.lineTo(p[i * 3], p[i * 3 + 1]); ctx.stroke(); }
  ctx.restore();
}

export async function renderCanvas(root, key, title = 'Halaman') {
  document.body.classList.add('no-nav');
  const page = getPage(key);
  const isNote = key.startsWith('note:'); const base = isNote ? noteBase(key) : null; const pno = isNote ? notePageNo(key) : 1;
  if (isNote && pno > 1 && !page.created_at) { const b = getPage(base); Object.assign(page, { template: b.template, cover: b.cover, title: b.title }); }
  const ps = pset();
  const st = { tool: ps.tools.find(t => t.on && t.k !== 'pilih')?.k || 'pena', color: ps.colors[0], size: 1, sticker: '⭐', sel: null };
  let undo = [], redo = [];
  const snap = () => JSON.stringify({ ink: page.ink, stickers: page.stickers, texts: page.texts });
  const pushHist = () => { undo.push(snap()); if (undo.length > 40) undo.shift(); redo = []; };
  let saveT; const persist = () => { clearTimeout(saveT); saveT = setTimeout(() => savePage(page).then(r => (page.created_at = r.created_at)).catch(e => toast('Gagal simpan: ' + e.message)), 900); };
  const custom = (await kv.get('stickers')) || [];

  topbar(esc(title), { back: true, right: `<button class="btn sm ghost" data-undo aria-label="Urungkan">↶</button><button class="btn sm ghost" data-redo aria-label="Ulangi">↷</button><button class="btn sm ghost" data-menu aria-label="Menu">⋯</button>` });
  root.innerHTML = `<div class="cv-tools" id="tools"></div><div class="cv-sub" id="sub"></div>
    <div class="cv-wrap" id="wrap"><canvas id="bg"></canvas><canvas id="ink"></canvas><div id="ov" class="cv-ov"></div></div>
    ${isNote ? (() => { const n = notePageCount(base); return `<div class="cv-pager"><button class="btn sm ghost" data-pg="${pno - 1}" ${pno > 1 ? '' : 'disabled'} aria-label="Halaman sebelumnya">‹</button>
      <b class="small">Hal. ${pno} / ${n}</b><button class="btn sm ghost" data-pg="${pno + 1}" ${pno < n ? '' : 'disabled'} aria-label="Halaman berikutnya">›</button>
      <button class="btn sm" data-addpg>＋ Halaman</button>${pno > 1 && pno === n ? `<button class="btn sm ghost" data-delpg aria-label="Hapus halaman ini">🗑</button>` : ''}</div>`; })() : ''}`;
  let flipPage = null;
  if (isNote) {
    const go = async k => { clearTimeout(saveT); await savePage(page).catch(() => {}); location.replace('#/planner/kanvas/' + encodeURIComponent(k)); };
    flipPage = async dir => { const n = notePageCount(base), to = pno + dir; const w = root.querySelector('#wrap');
      if (to < 1 || to > n) { w.animate([{ transform: 'translateX(0)' }, { transform: `translateX(${-dir * 18}px)` }, { transform: 'translateX(0)' }], { duration: 260 });
        if (to > n) toast('Ini halaman terakhir. Ketuk ＋ Halaman untuk menambah'); return; }
      sessionStorage.setItem('cv-slide', String(dir));
      await w.animate([{ transform: 'translateX(0)', opacity: 1 }, { transform: `translateX(${-dir * 40}%)`, opacity: 0 }], { duration: 170, easing: 'ease-in', fill: 'forwards' }).finished;
      go(notePageKey(base, to)); };
    root.querySelectorAll('[data-pg]').forEach(b => b.onclick = () => go(notePageKey(base, +b.dataset.pg)));
    root.querySelector('[data-addpg]').onclick = async () => { clearTimeout(saveT); await savePage(page).catch(() => {}); const k = await addNotePage(base); toast('Halaman baru ditambahkan'); location.replace('#/planner/kanvas/' + encodeURIComponent(k)); };
    root.querySelector('[data-delpg]')?.addEventListener('click', async () => { if (!(await confirmSheet(`Hapus halaman ${pno} beserta isinya?`))) return; clearTimeout(saveT); await removeNotePage(base, pno); location.replace('#/planner/kanvas/' + encodeURIComponent(notePageKey(base, pno - 1))); });
  }
  const wrap = root.querySelector('#wrap'), bg = root.querySelector('#bg'), ink = root.querySelector('#ink'), ov = root.querySelector('#ov');
  const bx = bg.getContext('2d'), ix = ink.getContext('2d');
  { const sd = +sessionStorage.getItem('cv-slide'); if (sd) { sessionStorage.removeItem('cv-slide'); wrap.animate([{ transform: `translateX(${sd * 40}%)`, opacity: 0 }, { transform: 'translateX(0)', opacity: 1 }], { duration: 200, easing: 'ease-out' }); } }
  let scale = 1;

  const size = () => {
    const cw = wrap.clientWidth, ch = cw * H / W, dpr = Math.min(2, window.devicePixelRatio || 1);
    [bg, ink].forEach(c => { c.width = cw * dpr; c.height = ch * dpr; c.style.width = cw + 'px'; c.style.height = ch + 'px'; });
    wrap.style.height = ch + 'px'; scale = cw / W;
    bx.setTransform(cw * dpr / W, 0, 0, cw * dpr / W, 0, 0); ix.setTransform(cw * dpr / W, 0, 0, cw * dpr / W, 0, 0);
    drawTemplate(bx, page.template); redraw(); drawOverlay();
  };
  const redraw = () => { ix.clearRect(0, 0, W, H); page.ink.forEach(s => drawStroke(ix, s)); };

  /* ---------- toolbar ---------- */
  const drawTools = () => {
    const tools = ps.tools.filter(t => t.on);
    root.querySelector('#tools').innerHTML = tools.map(t => `<button class="cv-t ${st.tool === t.k ? 'on' : ''}" data-tool="${t.k}" title="${TOOLS[t.k][1]}">${TOOLS[t.k][0]}</button>`).join('') +
      `<label class="cv-t" title="Tambah foto/gambar" aria-label="Tambah foto/gambar">📷<input type="file" accept="image/*" hidden data-upst></label><button class="cv-t" data-cfg title="Atur alat">⚙️</button>`;
    const sub = root.querySelector('#sub');
    if (SIZES[st.tool] && st.tool !== 'penghapus' || st.tool === 'teks') {
      sub.innerHTML = ps.colors.map(c => `<button class="cv-c ${c === st.color ? 'on' : ''}" style="background:${c}" data-col="${c}"></button>`).join('') +
        `<label class="cv-c" style="background:conic-gradient(red,yellow,lime,cyan,blue,magenta,red);position:relative"><input type="color" data-newcol style="position:absolute;inset:0;opacity:0"></label>` +
        (SIZES[st.tool] ? `<span style="width:10px"></span>${[0, 1, 2].map(i => `<button class="cv-s ${st.size === i ? 'on' : ''}" data-size="${i}"><i style="width:${6 + i * 5}px;height:${6 + i * 5}px"></i></button>`).join('')}` : '');
    } else if (st.tool === 'penghapus') sub.innerHTML = `${[0, 1, 2].map(i => `<button class="cv-s ${st.size === i ? 'on' : ''}" data-size="${i}"><i style="width:${8 + i * 6}px;height:${8 + i * 6}px;background:transparent;border:2px solid var(--text)"></i></button>`).join('')}<span class="small muted" style="margin-left:6px">Hapus goresan yang tersentuh</span><button class="btn sm ghost" data-clear style="margin-left:auto">Bersihkan</button>`;
    else if (st.tool === 'stiker') sub.innerHTML = `<div class="chips" style="flex:1"><label class="chip">📷 Tambah foto/gambar<input type="file" accept="image/*" hidden data-upst></label>
      ${custom.map((u, i) => st.manage ? `<button class="chip" data-delimg="${i}" aria-label="Hapus foto ini" style="position:relative;border-color:#E05A6D"><img src="${u}" style="height:20px;opacity:.6"><b style="color:#E05A6D;margin-left:4px">✕</b></button>`
        : `<button class="chip ${st.sticker === 'img:' + i ? 'on' : ''}" data-st="img:${i}"><img src="${u}" style="height:20px"></button>`).join('')}
      ${custom.length ? `<button class="chip" data-manage>${st.manage ? '✓ Selesai' : '🗑 Hapus foto'}</button>` : ''}
      
      ${STICKERS.map(e => `<button class="chip ${st.sticker === e ? 'on' : ''}" data-st="${e}">${e}</button>`).join('')}
      ${store.isPremium() ? STICKER_PACK.map(n => `<button class="chip ${st.sticker === 'pk:' + n ? 'on' : ''}" data-st="pk:${n}"><img src="stickers/${n}.svg" style="height:20px"></button>`).join('') : `<button class="chip" data-lockpack>✨ Paket stiker eksklusif</button>`}</div>`;
    else if (st.tool === 'pilih') sub.innerHTML = `<span class="small muted">Ketuk stiker/teks untuk memilih → geser, ＋/－ ukuran, ⧉ duplikat, ✏️ ubah teks, 🗑 hapus. Ketuk 2× teks untuk langsung mengubah.</span>`;
    else if (st.tool === 'laser') sub.innerHTML = `<span class="small muted">Tunjuk sesuatu, jejaknya hilang sendiri. Cocok saat presentasi.</span>`;
    else sub.innerHTML = '';
    ink.style.touchAction = st.tool === 'pilih' || ps.stylusOnly ? 'pan-y' : 'none';
    ink.style.pointerEvents = st.tool === 'pilih' ? 'none' : 'auto';
    bindTools();
  };
  const bindTools = () => {
    root.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => { st.tool = b.dataset.tool; st.sel = null; drawTools(); drawOverlay(); });
    root.querySelectorAll('[data-col]').forEach(b => b.onclick = () => { st.color = b.dataset.col; drawTools(); });
    root.querySelector('[data-newcol]')?.addEventListener('change', async e => { const c = e.target.value; st.color = c; if (!ps.colors.includes(c)) { ps.colors = [...ps.colors.slice(-9), c]; savePset({ colors: ps.colors }); } drawTools(); });
    root.querySelectorAll('[data-size]').forEach(b => b.onclick = () => { st.size = +b.dataset.size; drawTools(); });
    root.querySelectorAll('[data-st]').forEach(b => b.onclick = () => { st.sticker = b.dataset.st; drawTools(); toast('Ketuk halaman untuk menempel stiker'); });
    root.querySelector('[data-manage]')?.addEventListener('click', () => { st.manage = !st.manage; drawTools(); if (st.manage) toast('Ketuk foto yang ingin dihapus dari daftar'); });
    root.querySelectorAll('[data-delimg]').forEach(b => b.onclick = async () => { const i = +b.dataset.delimg; custom.splice(i, 1); await kv.set('stickers', custom);
      if (st.sticker.startsWith('img:')) st.sticker = '⭐'; if (!custom.length) st.manage = false; drawTools();
      toast('Foto dihapus dari daftar. Foto yang sudah ditempel di halaman tetap ada (hapus lewat alat ✋).'); });
    root.querySelector('[data-lockpack]')?.addEventListener('click', () => { toast('25 stiker eksklusif terbuka setelah lisensi aktif ✨'); location.hash = '#/lisensi'; });
    root.querySelectorAll('[data-upst]').forEach(inp => inp.addEventListener('change', async e => { const f = e.target.files[0]; if (!f) return; const u = await compressImage(f, 900, 0.82);
      custom.push(u); if (custom.length > 24) custom.splice(0, custom.length - 24); await kv.set('stickers', custom); st.manage = false; st.tool = 'stiker'; st.sticker = 'img:' + (custom.length - 1); drawTools(); toast('Ketuk halaman untuk menempel foto 📷'); }));
    root.querySelector('[data-clear]')?.addEventListener('click', () => { if (!page.ink.length) return; pushHist(); page.ink = []; redraw(); persist(); toast('Goresan dibersihkan (bisa diurungkan ↶)'); });
    root.querySelector('[data-cfg]').onclick = toolSettings;
  };

  /* ---------- overlay: stiker & teks ---------- */
  const drawOverlay = () => {
    const canEditText = st.tool === 'pilih' || st.tool === 'teks';
    ov.innerHTML = [...page.stickers.map((s, i) => ({ ...s, kind: 'stickers', i })), ...page.texts.map((t, i) => ({ ...t, kind: 'texts', i }))].map(o => {
      const sel = st.tool === 'pilih' && st.sel && st.sel.kind === o.kind && st.sel.i === o.i;
      const inner = o.kind === 'stickers' ? (o.img ? `<img src="${o.img}" style="width:${o.s * scale}px;display:block" draggable="false">` : `<span style="font-size:${o.s * scale}px;line-height:1">${o.e}</span>`)
        : `<span style="font-size:${o.s * scale}px;color:${o.c};font-family:var(--font);white-space:pre-wrap;line-height:1.25;display:block">${esc(o.v)}</span>`;
      const bar = !sel ? '' : `<div class="cv-bar" style="${o.y * scale < 56 ? 'top:calc(100% + 8px);bottom:auto' : ''}">${o.kind === 'texts' ? '<button data-act="edit">✏️ Ubah</button>' : ''}<button data-act="smaller" aria-label="Perkecil">－</button><button data-act="bigger" aria-label="Perbesar">＋</button><button data-act="dup" aria-label="Duplikat">⧉</button><button data-act="del" class="del" aria-label="Hapus">🗑</button></div>`;
      const live = st.tool === 'pilih' || (st.tool === 'teks' && o.kind === 'texts');
      return `<div class="cv-obj ${sel ? 'sel' : ''}" data-k="${o.kind}" data-i="${o.i}" style="left:${o.x * scale}px;top:${o.y * scale}px;pointer-events:${live ? 'auto' : 'none'}">${bar}${inner}</div>`;
    }).join('');
    ov.style.pointerEvents = st.tool === 'pilih' ? 'auto' : 'none';
    ov.onpointerdown = e => { if (e.target === ov && st.sel) { st.sel = null; drawOverlay(); } };
    ov.querySelectorAll('.cv-obj').forEach(el => {
      const kind = el.dataset.k, i = +el.dataset.i;
      el.querySelectorAll('[data-act]').forEach(b => b.addEventListener('pointerdown', e => {
        e.stopPropagation(); e.preventDefault(); const o = page[kind][i]; const act = b.dataset.act;
        if (act === 'edit') return textSheet(o);
        pushHist();
        if (act === 'del') { page[kind].splice(i, 1); st.sel = null; }
        else if (act === 'dup') { page[kind].push({ ...o, x: Math.min(W - 60, o.x + 30), y: Math.min(H - 60, o.y + 30) }); st.sel = { kind, i: page[kind].length - 1 }; }
        else { const f = act === 'bigger' ? 1.2 : 1 / 1.2; o.s = Math.max(12, Math.min(900, Math.round(o.s * f))); }
        drawOverlay(); persist();
      }));
      let lastTap = 0;
      el.onpointerdown = e => {
        if (e.target.closest('[data-act]')) return;
        const o = page[kind][i];
        if (st.tool === 'teks') { e.preventDefault(); e.stopPropagation(); return textSheet(o); } // ketuk teks untuk mengubah
        if (st.tool !== 'pilih') return;
        e.preventDefault();
        const now = Date.now(); if (kind === 'texts' && now - lastTap < 350) { lastTap = 0; return textSheet(o); } lastTap = now;
        const wasSel = st.sel && st.sel.kind === kind && st.sel.i === i; st.sel = { kind, i };
        const sx = e.clientX, sy = e.clientY, ox = o.x, oy = o.y; let moved = false;
        try { el.setPointerCapture(e.pointerId); } catch {}
        el.onpointermove = m => { const dx = (m.clientX - sx) / scale, dy = (m.clientY - sy) / scale; if (!moved && Math.hypot(dx, dy) > 3) { moved = true; pushHist(); }
          if (!moved) return; o.x = Math.max(0, Math.min(W - 40, ox + dx)); o.y = Math.max(0, Math.min(H - 40, oy + dy)); el.style.left = o.x * scale + 'px'; el.style.top = o.y * scale + 'px'; };
        el.onpointerup = () => { el.onpointermove = null; if (moved) persist(); if (moved || !wasSel) drawOverlay(); };
      };
    });
  };

  /* ---------- menggambar ---------- */
  let cur = null, laserPts = [], laserRAF;
  let penSeen = false, warnedPen = false;
  const pos = e => { const r = ink.getBoundingClientRect(); return [Math.round((e.clientX - r.left) / scale), Math.round((e.clientY - r.top) / scale)]; };
  const eraseAt = (x, y) => { const R = SIZES.penghapus[st.size] / 2; const before = page.ink.length;
    page.ink = page.ink.filter(s => { const pts = shapePoints(s); const step = pts ? 2 : 3; const arr = pts || s.p;
      for (let i = 0; i < arr.length; i += step) if (Math.hypot(arr[i] - x, arr[i + 1] - y) < R + s.w / 2) return false;
      if (pts) for (let i = 0; i < pts.length - 2; i += 2) { const ax = pts[i], ay = pts[i + 1], bx2 = pts[i + 2], by2 = pts[i + 3]; const L = Math.hypot(bx2 - ax, by2 - ay) || 1;
        const t = Math.max(0, Math.min(1, ((x - ax) * (bx2 - ax) + (y - ay) * (by2 - ay)) / (L * L))); if (Math.hypot(ax + t * (bx2 - ax) - x, ay + t * (by2 - ay) - y) < R + s.w / 2) return false; }
      return true; });
    if (page.ink.length !== before) redraw(); };
  const laserLoop = () => { redraw(); const now = performance.now(); laserPts = laserPts.filter(p => now - p[2] < 700);
    if (laserPts.length) { ix.save(); ix.strokeStyle = '#FF3B30'; ix.lineCap = 'round'; ix.shadowColor = '#FF3B30'; ix.shadowBlur = 12;
      for (let i = 1; i < laserPts.length; i++) { ix.globalAlpha = 1 - (now - laserPts[i][2]) / 700; ix.lineWidth = 6; ix.beginPath(); ix.moveTo(laserPts[i - 1][0], laserPts[i - 1][1]); ix.lineTo(laserPts[i][0], laserPts[i][1]); ix.stroke(); }
      ix.restore(); laserRAF = requestAnimationFrame(laserLoop); } else laserRAF = null; };

  ink.addEventListener('pointerdown', e => {
    if (e.pointerType === 'pen') penSeen = true;
    if (ps.stylusOnly && e.pointerType === 'touch') { // jari untuk scroll
      if (!penSeen && !warnedPen && st.tool !== 'pilih') { warnedPen = true; setTimeout(() => toast('Mode stylus aktif, jadi jari/stylus pasif tidak menulis. Matikan di ⚙️ kalau stylusmu tidak terbaca.'), 400); }
      return; }
    e.preventDefault(); try { ink.setPointerCapture(e.pointerId); } catch {}
    const [x, y] = pos(e); const t = st.tool;
    if (t === 'teks') return textSheet(null, x, y);
    if (t === 'stiker') { pushHist(); const pk = st.sticker.startsWith('pk:') ? st.sticker.slice(3) : null;
      const img = pk ? `stickers/${pk}.svg` : st.sticker.startsWith('img:') ? custom[+st.sticker.slice(4)] : null;
      const sw = pk ? (pk.startsWith('washi') ? 260 : STICKER_PACK.indexOf(pk) < 12 ? 200 : 110) : 120;
      page.stickers.push(img ? { img, x: x - sw / 2, y: y - 40, s: sw } : { e: st.sticker, x: x - 30, y: y - 30, s: 64 }); drawOverlay(); persist(); return; }
    if (t === 'laser') { laserPts.push([x, y, performance.now()]); if (!laserRAF) laserLoop(); cur = { t: 'laser' }; return; }
    pushHist();
    if (t === 'penghapus') { cur = { t }; eraseAt(x, y); return; }
    const w = SIZES[t][st.size];
    cur = ['garis', 'kotak', 'lingkaran'].includes(t) ? { t, c: st.color, w, p: [x, y, x, y] }
      : { t, c: st.color, w, pr: e.pointerType === 'pen' && t === 'pena', p: [x, y, Math.round((e.pressure || 0.5) * 100)] };
  });
  ink.addEventListener('pointermove', e => {
    if (!cur) return; const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
    if (cur.t === 'laser') { evs.forEach(ev => { const [x, y] = pos(ev); laserPts.push([x, y, performance.now()]); }); if (!laserRAF) laserLoop(); return; }
    if (cur.t === 'penghapus') { evs.forEach(ev => eraseAt(...pos(ev))); return; }
    if (cur.p.length === 4 && ['garis', 'kotak', 'lingkaran'].includes(cur.t)) { const [x, y] = pos(e); cur.p[2] = x; cur.p[3] = y; redraw(); drawStroke(ix, cur); return; }
    evs.forEach(ev => { const [x, y] = pos(ev); const n = cur.p.length; if (Math.hypot(x - cur.p[n - 3], y - cur.p[n - 2]) < 1.5) return; cur.p.push(x, y, Math.round((ev.pressure || 0.5) * 100)); });
    redraw(); drawStroke(ix, cur);
  });
  const end = () => {
    if (!cur) return; const c = cur; cur = null;
    if (c.t === 'laser') return;
    if (c.t === 'penghapus') { persist(); return; }
    page.ink.push(c); redraw(); persist();
  };
  ink.addEventListener('pointerup', end); ink.addEventListener('pointercancel', end);

  // Geser halaman buku: 2 jari di mana saja, atau 1 jari bila jari tidak dipakai menulis (mode stylus / alat Pilih) dan di bilah halaman
  if (isNote) {
    const pts = new Map(); let sw = null, histMark = 0;
    const avg = () => { let x = 0, y = 0; pts.forEach(p => { x += p[0]; y += p[1]; }); return [x / pts.size, y / pts.size]; };
    const oneFinger = e => e.pointerType === 'touch' && (ps.stylusOnly || st.tool === 'pilih') && !e.target.closest('.cv-obj');
    wrap.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'touch') return;
      if (!pts.size) histMark = undo.length;
      pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2) { // jari kedua: batalkan coretan yang baru dimulai, mulai geser
        e.stopPropagation(); e.preventDefault(); cur = null;
        if (undo.length > histMark) { const sn = undo.pop(); Object.assign(page, JSON.parse(sn)); redo = []; drawOverlay(); }
        redraw(); const [x, y] = avg(); sw = { x, y, two: true };
      } else if (pts.size === 1 && oneFinger(e)) sw = { x: e.clientX, y: e.clientY, two: false };
      else if (pts.size > 2) e.stopPropagation();
    }, true);
    wrap.addEventListener('pointermove', e => { if (pts.has(e.pointerId)) pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (sw?.two && pts.size >= 2) { const [x] = avg(); wrap.style.transform = `translateX(${(x - sw.x) * 0.35}px)`; } }, true);
    const up = e => { if (!pts.has(e.pointerId)) return;
      const [x, y] = sw?.two ? avg() : pts.get(e.pointerId); pts.delete(e.pointerId);
      if (!sw) return; if (sw.two && pts.size) return; // tunggu semua jari terangkat
      const dx = x - sw.x, dy = y - sw.y; const wasTwo = sw.two; sw = null; wrap.style.transform = '';
      if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.4) flipPage(dx < 0 ? 1 : -1);
      else if (wasTwo) { /* geser terlalu pendek: abaikan */ } };
    wrap.addEventListener('pointerup', up, true); wrap.addEventListener('pointercancel', e => { pts.delete(e.pointerId); if (!pts.size) { sw = null; wrap.style.transform = ''; } }, true);
    const pager = root.querySelector('.cv-pager'); let ps0 = null;
    pager.addEventListener('pointerdown', e => { if (!e.target.closest('button')) ps0 = [e.clientX, e.clientY]; });
    pager.addEventListener('pointerup', e => { if (!ps0) return; const dx = e.clientX - ps0[0], dy = e.clientY - ps0[1]; ps0 = null; if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) flipPage(dx < 0 ? 1 : -1); });
    if (!localStorage.getItem('tertata-swipe-tip') && notePageCount(base) > 1) { localStorage.setItem('tertata-swipe-tip', '1'); setTimeout(() => toast('Tip: geser 2 jari ke kiri/kanan untuk pindah halaman 👆👆'), 600); }
  }

  // Tambah teks baru (x,y) atau ubah teks yang sudah ditempel (existing)
  function textSheet(existing, x = 0, y = 0) {
    const t = existing || { v: '', s: 40, c: st.color };
    const SZ = [[28, 'Kecil'], [40, 'Sedang'], [60, 'Besar'], [90, 'Judul']];
    sheet(`<h2>${existing ? 'Ubah teks' : 'Tambah teks'}</h2><textarea class="input" id="tx" rows="3" style="margin-top:10px" placeholder="Tulis sesuatu…">${esc(t.v)}</textarea>
      <label class="f">Ukuran</label><div class="chips">${SZ.map(([z, l]) => `<button class="chip ${Math.abs(t.s - z) < 6 ? 'on' : ''}" data-fs="${z}">${l}</button>`).join('')}</div>
      <label class="f">Warna</label><div class="row" style="gap:8px;flex-wrap:wrap">${ps.colors.map(c => `<button class="cv-c ${c === t.c ? 'on' : ''}" style="background:${c}" data-tc="${c}"></button>`).join('')}</div>
      <button class="btn block" id="ok" style="margin-top:14px">${existing ? 'Simpan perubahan' : 'Tempel'}</button>
      ${existing ? '<button class="btn line block" id="rm" style="margin-top:8px">Hapus teks</button>' : ''}`, (el, close) => {
      let fs = t.s, col = t.c; const ta = el.querySelector('#tx'); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
      el.querySelectorAll('[data-fs]').forEach(b => b.onclick = () => { fs = +b.dataset.fs; el.querySelectorAll('[data-fs]').forEach(q => q.classList.toggle('on', q === b)); });
      el.querySelectorAll('[data-tc]').forEach(b => b.onclick = () => { col = b.dataset.tc; el.querySelectorAll('[data-tc]').forEach(q => q.classList.toggle('on', q === b)); });
      el.querySelector('#ok').onclick = () => {
        const v = ta.value.trim(); if (!v && !existing) return close(); pushHist();
        if (existing) { if (!v) page.texts.splice(page.texts.indexOf(existing), 1); else Object.assign(existing, { v, s: fs, c: col }); }
        else page.texts.push({ v, x, y: y - fs * 0.6, s: fs, c: col });
        close(); drawOverlay(); persist(); };
      el.querySelector('#rm')?.addEventListener('click', () => { pushHist(); page.texts.splice(page.texts.indexOf(existing), 1); st.sel = null; close(); drawOverlay(); persist(); });
    });
  }

  function toolSettings() {
    let so = !!ps.stylusOnly; const list = ps.tools.map(t => ({ ...t })); Object.keys(TOOLS).forEach(k => list.some(t => t.k === k) || list.push({ k, on: false }));
    const draw = (el, close) => {
      el.innerHTML = `<div class="grab"></div><h2>Atur alat tulis</h2>
        <label class="row card tint" style="margin-top:10px"><span class="grow"><b>✍️ Mode stylus saja</b><div class="small muted">Hanya pen aktif (Apple Pencil, S Pen, pen tablet) yang menulis; jari untuk menggulir & geser halaman. Stylus pasif/karet terbaca sebagai jari, jadi biarkan mode ini mati.</div></span>
          <span class="toggle"><input type="checkbox" id="so" ${so ? 'checked' : ''}/><span></span></span></label>
        <p class="small muted" style="margin-top:14px">Nyalakan alat yang kamu butuhkan dan atur urutannya di toolbar.</p>
        <div class="list">${list.map((t, i) => `<div class="item" style="cursor:default"><span style="font-size:1.3rem">${TOOLS[t.k][0]}</span><b class="grow">${TOOLS[t.k][1]}</b>
          <button class="btn sm ghost" data-up="${i}" ${i ? '' : 'disabled'}>↑</button><label class="toggle"><input type="checkbox" data-on="${i}" ${t.on ? 'checked' : ''}/><span></span></label></div>`).join('')}</div>
        <div style="position:sticky;bottom:calc(-24px - env(safe-area-inset-bottom));background:var(--bg);padding:10px 0 4px;margin-top:6px"><button class="btn block" id="ok">Simpan</button></div>`;
      el.querySelector('#so').onchange = e => (so = e.target.checked);
      el.querySelectorAll('[data-up]').forEach(b => b.onclick = () => { const i = +b.dataset.up; [list[i - 1], list[i]] = [list[i], list[i - 1]]; draw(el, close); });
      el.querySelectorAll('[data-on]').forEach(b => b.onchange = () => (list[+b.dataset.on].on = b.checked));
      el.querySelector('#ok').onclick = () => { if (!list.some(t => t.on)) return toast('Nyalakan minimal satu alat');
        ps.tools = list; ps.stylusOnly = so; savePset({ tools: list, stylusOnly: so }); toast(so ? 'Mode stylus aktif: jari untuk menggulir' : 'Jari & stylus bisa menulis');
        if (!list.find(t => t.k === st.tool)?.on) st.tool = list.find(t => t.on).k; close(); drawTools(); drawOverlay(); };
    };
    sheet('', draw);
  }

  /* ---------- header buttons ---------- */
  const restore = s => { const o = JSON.parse(s); page.ink = o.ink; page.stickers = o.stickers; page.texts = o.texts; redraw(); drawOverlay(); persist(); };
  document.querySelector('[data-undo]').onclick = () => { if (!undo.length) return; redo.push(snap()); restore(undo.pop()); };
  document.querySelector('[data-redo]').onclick = () => { if (!redo.length) return; undo.push(snap()); restore(redo.pop()); };
  document.querySelector('[data-menu]').onclick = () => sheet(`<h2>Halaman</h2><label class="f">Template kertas</label>
      <div class="chips" style="flex-wrap:wrap">${Object.entries(TEMPLATES).map(([k, l]) => `<button class="chip ${page.template === k ? 'on' : ''}" data-tp="${k}">${l}</button>`).join('')}</div>
      <button class="btn ghost block" data-png style="margin-top:16px">⬇️ Simpan sebagai gambar</button>`, (el, close) => {
      el.querySelectorAll('[data-tp]').forEach(b => b.onclick = () => { page.template = b.dataset.tp; drawTemplate(bx, page.template); persist(); close(); });
      el.querySelector('[data-png]').onclick = async () => { close(); await exportPNG(); };
    });

  async function exportPNG() {
    const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
    drawTemplate(x, page.template); page.ink.forEach(s => drawStroke(x, s));
    for (const s of page.stickers) { if (s.img) { const im = new Image(); im.src = s.img; await im.decode().catch(() => {}); x.drawImage(im, s.x, s.y, s.s, s.s * (im.height / im.width || 1)); }
      else { x.font = `${s.s}px serif`; x.textBaseline = 'top'; x.fillText(s.e, s.x, s.y); } }
    page.texts.forEach(t => { x.fillStyle = t.c; x.font = `${t.s}px system-ui, sans-serif`; x.textBaseline = 'top'; t.v.split('\n').forEach((ln, i) => x.fillText(ln, t.x, t.y + i * t.s * 1.25)); });
    const a = document.createElement('a'); a.href = c.toDataURL('image/png'); a.download = `${title.replace(/[^\w-]+/g, '-')}.png`; a.click(); toast('Gambar disimpan');
  }

  window.addEventListener('resize', size, { once: true });
  drawTools(); size();
}
