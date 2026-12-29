import { store, local, kv } from '../store.js';
import { THEMES, FONTS, PATTERNS, applyTheme } from '../themes.js';
import { esc, topbar, toast, sheet, confirmSheet, todayISO } from '../ui.js';
import { WIDGETS, DEFAULT_WIDGETS } from './home.js';
import { catById, walletById } from '../calc.js';
import { CONFIG } from '../config.js';

export function renderSettings(root) {
  topbar('Pengaturan');
  const p = store.profile || {};
  const plan = store.isPremium() ? (p.plan_expires_at ? 'Bulanan' : 'Lifetime ✨') : ({ trial: 'Coba gratis', gratis: 'Versi gratis', locked: 'Masa coba selesai' })[store.access().state] || 'Gratis';
  const row = (href, ico, t, sub = '') => `<a class="item" href="${href}" style="text-decoration:none;color:inherit"><div class="ico">${ico}</div><div class="grow"><b>${t}</b>${sub ? `<div class="small muted">${sub}</div>` : ''}</div><span class="muted">›</span></a>`;
  root.innerHTML = `
    <div class="card row"><div class="ico" style="width:52px;height:52px;font-size:1.5rem;background:var(--accent);color:var(--on-accent)">${esc((p.name || '?')[0].toUpperCase())}</div>
      <div class="grow"><h2>${esc(p.name || '')}</h2><div class="small muted">${store.mode === 'cloud' ? esc(store.user.email) : 'Mode lokal (tanpa akun)'} · <span class="badge ${store.isPremium() ? '' : 'soft'}">${plan}</span></div></div>
      <button class="btn sm ghost" data-name>Ubah</button></div>
    <div class="section-title"><h3>Tampilan</h3></div>
    <div class="card"><div class="list">${row('#/tema', '🎨', 'Tema & gaya', 'Warna, font, sudut, pola latar')}${row('#/widget', '🧩', 'Susun beranda', 'Tampilkan / sembunyikan & urutkan kartu')}${row('#/pengingat', '🔔', 'Pengingat & bunyi', 'Waktu sholat dan to-do berjam')}</div></div>
    <div class="section-title"><h3>Akun</h3></div>
    <div class="card"><div class="list">
      ${row('#/akun', '👤', store.mode === 'cloud' ? 'Akun saya' : 'Masuk / Daftar', store.mode === 'cloud' ? 'Keluar, sinkronisasi' : store.cloudReady ? 'Aktifkan sinkron & mode pasangan' : 'Cloud belum dikonfigurasi')}
      ${row('#/pasangan', '💑', 'Mode pasangan', store.household ? 'Terhubung dengan ' + esc(store.partner?.name || 'pasangan') : 'Belum terhubung')}
      ${row('#/lisensi', '✨', 'Lisensi & Scan AI', store.isPremium() ? 'Aktif' : 'Masukkan kode lisensi')}
      ${row('#/bonus', '🎁', 'Bonus pembeli', '3 ebook & printable + 25 stiker eksklusif')}</div></div>
    <div class="section-title"><h3>Data</h3></div>
    <div class="card"><div class="list">
      ${row('#/dokumen', '🗂️', 'Dokumen penting', 'KTP, KK, ijazah, sertifikat')}
      <a class="item" data-csv><div class="ico">📊</div><div class="grow"><b>Ekspor ke Excel (CSV)</b><div class="small muted">Semua transaksi</div></div></a>
      ${store.mode === 'local' ? `<a class="item" data-reset><div class="ico">🗑</div><div class="grow"><b>Hapus semua data lokal</b></div></a>` : ''}</div></div>
    <p class="center small muted" style="margin-top:24px">${CONFIG.APP_NAME} v1.0 · dibuat dengan 💗</p>`;
  root.querySelector('[data-name]').onclick = () => sheet(`<h2>Nama panggilan</h2><input class="input" id="n" value="${esc(p.name || '')}" style="margin-top:12px"/><button class="btn block" id="s" style="margin-top:12px">Simpan</button>`,
    (el, close) => el.querySelector('#s').onclick = async () => { await store.saveProfile({ name: el.querySelector('#n').value.trim() || p.name }); close(); });
  root.querySelector('[data-csv]').onclick = exportCSV;
  root.querySelector('[data-reset]')?.addEventListener('click', async () => {
    if (!(await confirmSheet('Hapus semua data di HP ini? Tidak bisa dibatalkan.'))) return;
    for (const t of ['wallets', 'categories', 'transactions', 'goals', 'ibadah_logs', 'planner_pages', 'receipts', 'kv']) await local.clear(t);
    if (store.trialStart) await kv.set('trial_start', store.trialStart); // masa coba tidak terulang
    location.hash = ''; location.reload();
  });
}

function exportCSV() {
  const q = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const rows = [['Tanggal', 'Jenis', 'Jumlah', 'Kategori', 'Toko/Keterangan', 'Dompet', 'Catatan']].concat(
    store.data.transactions.map(t => [t.date, t.items?.opening ? 'Saldo awal' : ({ income: 'Pemasukan', expense: 'Pengeluaran', transfer_in: 'Transfer masuk', transfer_out: 'Transfer keluar' })[t.type] || t.type, t.amount, catById(t.category_id).name, t.merchant, walletById(t.wallet_id)?.name, t.note]));
  const blob = new Blob(['﻿' + rows.map(r => r.map(q).join(',')).join('\n')], { type: 'text/csv' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `tertata-transaksi-${todayISO()}.csv`; a.click();
  toast('File CSV diunduh');
}

export function renderTheme(root) {
  topbar('Tema & Gaya', { back: true });
  const t = { preset: 'pastel', ...(store.profile?.theme || {}) };
  const base = THEMES[t.preset];
  const ACC = ['#E88AA6', '#FF8FAB', '#C77DFF', '#7C9CFF', '#2F8F9D', '#43AA8B', '#8A9A6B', '#E9A23B', '#B5694A', '#C9A26B', '#E07A5F', '#1E1E1E'];
  root.innerHTML = `
    <div class="section-title" style="margin-top:4px"><h3>Pilih kepribadian</h3></div>
    <div class="theme-grid">${Object.entries(THEMES).map(([k, x]) => `
      <button class="theme-card ${k === t.preset ? 'on' : ''}" data-p="${k}" style="background:${x.bg};color:${x.text};font-family:'${x.font}'">
        <b>${x.emoji} ${x.name}</b><div class="sw"><i style="background:${x.accent}"></i><i style="background:${x.accent2}"></i><i style="background:${x.surface2}"></i></div>
        <div style="font-size:.72rem;opacity:.75">${x.vibe}</div></button>`).join('')}</div>
    <div class="section-title"><h3>Warna aksen</h3>${t.accent ? '<a href="#" data-reset="accent">Reset</a>' : ''}</div>
    <div class="card"><div class="colors">${ACC.map(c => `<button style="background:${c}" class="${(t.accent || base.accent).toLowerCase() === c.toLowerCase() ? 'on' : ''}" data-a="${c}" aria-label="${c}"></button>`).join('')}
      <label style="position:relative"><button style="background:conic-gradient(red,yellow,lime,cyan,blue,magenta,red)" aria-label="Warna bebas"></button><input type="color" data-ac value="${t.accent || base.accent}" style="position:absolute;inset:0;opacity:0"/></label></div></div>
    <div class="section-title"><h3>Font</h3>${t.font ? '<a href="#" data-reset="font">Reset</a>' : ''}</div>
    <div class="chips" style="flex-wrap:wrap">${FONTS.map(f => `<button class="chip ${(t.font || base.font) === f ? 'on' : ''}" data-f="${f}" style="font-family:'${f}'">${f}</button>`).join('')}</div>
    <div class="section-title"><h3>Bentuk sudut</h3></div>
    <div class="card"><input type="range" min="4" max="30" value="${t.radius ?? base.radius}" data-r style="width:100%;accent-color:var(--accent)"/>
      <div class="row between small muted"><span>Tegas</span><span>Membulat</span></div></div>
    <div class="section-title"><h3>Pola latar</h3></div>
    <div class="chips" style="flex-wrap:wrap">${Object.entries(PATTERNS).map(([k, l]) => `<button class="chip ${(t.pattern || base.pattern) === k ? 'on' : ''}" data-pt="${k}">${l}</button>`).join('')}</div>
    <button class="btn line block" style="margin-top:22px" data-quiz>🔮 Ulangi kuis kepribadian</button>`;
  const save = async patch => { const theme = { ...t, ...patch }; Object.keys(theme).forEach(k => theme[k] == null && delete theme[k]); applyTheme(theme); await store.saveProfile({ theme }); };
  root.querySelectorAll('[data-p]').forEach(b => b.onclick = () => save({ preset: b.dataset.p, accent: null, font: null, radius: null, pattern: null }));
  root.querySelectorAll('[data-a]').forEach(b => b.onclick = () => save({ accent: b.dataset.a }));
  root.querySelector('[data-ac]').onchange = e => save({ accent: e.target.value });
  root.querySelectorAll('[data-f]').forEach(b => b.onclick = () => save({ font: b.dataset.f }));
  const r = root.querySelector('[data-r]'); r.oninput = () => document.documentElement.style.setProperty('--radius', r.value + 'px'); r.onchange = () => save({ radius: +r.value });
  root.querySelectorAll('[data-pt]').forEach(b => b.onclick = () => save({ pattern: b.dataset.pt }));
  root.querySelectorAll('[data-reset]').forEach(a => a.onclick = e => { e.preventDefault(); save({ [a.dataset.reset]: null }); });
  root.querySelector('[data-quiz]').onclick = () => store.saveProfile({ onboarded: false });
}

export function renderHomeWidgets(root) {
  topbar('Susun Beranda', { back: true });
  let list = (store.profile?.home_widgets?.length ? store.profile.home_widgets : DEFAULT_WIDGETS).map(w => ({ ...w }));
  Object.keys(WIDGETS).forEach(k => list.some(w => w.k === k) || list.push({ k, on: false }));
  const draw = () => {
    root.innerHTML = `<p class="small muted">Atur kartu yang muncul di beranda dan urutannya.</p><div class="card"><div class="list">${list.map((w, i) => `
      <div class="item" style="cursor:default"><div class="grow"><b>${WIDGETS[w.k]}</b></div>
        <button class="btn sm ghost" data-up="${i}" ${i ? '' : 'disabled'}>↑</button><button class="btn sm ghost" data-dn="${i}" ${i < list.length - 1 ? '' : 'disabled'}>↓</button>
        <label class="toggle"><input type="checkbox" data-on="${i}" ${w.on ? 'checked' : ''}/><span></span></label></div>`).join('')}</div></div>`;
    const commit = () => store.saveProfile({ home_widgets: list });
    root.querySelectorAll('[data-up]').forEach(b => b.onclick = () => { const i = +b.dataset.up; [list[i - 1], list[i]] = [list[i], list[i - 1]]; commit(); draw(); });
    root.querySelectorAll('[data-dn]').forEach(b => b.onclick = () => { const i = +b.dataset.dn; [list[i + 1], list[i]] = [list[i], list[i + 1]]; commit(); draw(); });
    root.querySelectorAll('[data-on]').forEach(b => b.onchange = () => { list[+b.dataset.on].on = b.checked; commit(); });
  };
  draw();
}
