import { store } from '../store.js';
import { esc, rp, rpShort, fmtDay, fmtDate, monthLabel, topbar, sheet, toast, moneyInput, parseRp, todayISO, confirmSheet } from '../ui.js';
import { summary, byCategory, budgets, dailySeries, thisMonth, shiftMonth, catById, walletById, myCategories, txOf, walletsTotal } from '../calc.js';
import { barChart, donut } from '../charts.js';
import { guessCategory } from '../ocr.js';

const fState = { month: thisMonth(), wallet: 'all', tab: 'tx' };

export function txRow(t) {
  const c = catById(t.category_id); const w = walletById(t.wallet_id);
  const who = store.mode === 'cloud' && t.owner_id !== store.user?.id ? ` · oleh ${esc(store.partner?.name || 'pasangan')}` : '';
  return `<div class="item" onclick="location.hash='#/transaksi/${t.id}'">
    <div class="ico" style="background:${c.color}22">${c.icon}</div>
    <div class="grow"><div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(t.merchant || t.note || c.name)}</div>
      <div class="small muted">${esc(c.name)}${w?.type === 'shared' ? ' · 💑 Bersama' : ''}${who}${t.receipt_path ? ' · 🧾' : ''}</div></div>
    <div class="amt ${t.type === 'income' ? 'in' : 'out'}">${t.type === 'income' ? '+' : '−'}${rpShort(t.amount)}</div></div>`;
}

export function groupedList(list) {
  if (!list.length) return `<div class="empty"><div class="e">🧾</div><p>Belum ada transaksi.<br>Coba scan nota pertamamu!</p></div>`;
  let out = '', last = '';
  list.forEach(t => { if (t.date !== last) { out += `<div class="daylabel">${fmtDay(t.date)}</div>`; last = t.date; } out += txRow(t); });
  return `<div class="list">${out}</div>`;
}

export function renderFinance(root) {
  topbar('Keuangan', { right: `<a class="btn sm ghost" href="#/dompet">👛 Dompet</a>` });
  const s = summary(fState.month, fState.wallet);
  const cats = byCategory(fState.month, fState.wallet);
  const wallets = store.data.wallets;
  root.innerHTML = `
    <div class="row between" style="margin-bottom:10px">
      <button class="btn sm ghost" data-m="-1">‹</button><b>${monthLabel(fState.month)}</b><button class="btn sm ghost" data-m="1">›</button></div>
    ${wallets.length > 1 ? `<div class="chips" style="margin-bottom:12px"><button class="chip ${fState.wallet === 'all' ? 'on' : ''}" data-w="all">Semua</button>
      ${wallets.map(w => `<button class="chip ${fState.wallet === w.id ? 'on' : ''}" data-w="${w.id}">${w.icon} ${esc(w.name)}</button>`).join('')}</div>` : ''}
    <div class="hero"><div class="sub">Sisa bulan ini</div><div class="big">${rp(s.net)}</div>
      <div class="stats"><div><span class="small">Pemasukan</span><b>${rp(s.inc)}</b></div><div><span class="small">Pengeluaran</span><b>${rp(s.exp)}</b></div></div>
      <a href="#/dompet" class="sub" style="display:block;margin-top:10px;color:inherit;text-decoration:none">👛 Total saldo ${fState.wallet === 'all' ? 'semua dompet' : 'dompet ini'}: <b>${rp(walletsTotal(fState.wallet))}</b> · termasuk sisa bulan lalu ›</a></div>
    <div class="grid2" style="margin-top:12px">
      <button class="btn" data-add>＋ Catat manual</button><a class="btn ghost" href="#/scan">📷 Scan nota</a></div>
    <div class="grid2" style="margin-top:12px">
      <a class="tile" href="#/budget"><div class="ico">🎯</div><b>Budget</b><div class="small muted">${budgets(fState.month).filter(b => b.pct >= 0.8).length} kategori hampir habis</div></a>
      <a class="tile" href="#/target"><div class="ico">🏦</div><b>Target Tabungan</b><div class="small muted">${store.data.goals.length} target aktif</div></a></div>
    <div class="seg" style="margin:18px 0 6px"><button data-tab="tx" class="${fState.tab === 'tx' ? 'on' : ''}">Transaksi</button><button data-tab="an" class="${fState.tab === 'an' ? 'on' : ''}">Analisis</button></div>
    <div id="tabc"></div>`;
  const tabc = root.querySelector('#tabc');
  if (fState.tab === 'tx') tabc.innerHTML = `<div class="card">${groupedList(s.list)}</div>`;
  else {
    const today = todayISO(); const hi = today.startsWith(fState.month) ? +today.slice(8) - 1 : -1;
    const ser = dailySeries(fState.month, fState.wallet); const days = ser.filter(Boolean).length;
    tabc.innerHTML = `<div class="card chart"><h3>Pengeluaran harian</h3><p class="small muted">Rata-rata ${rp(s.exp / Math.max(1, hi >= 0 ? hi + 1 : ser.length))}/hari · ${days} hari belanja</p>${barChart(ser, { highlight: hi })}</div>
      <div class="card"><h3 style="margin-bottom:12px">Ke mana uangmu pergi?</h3>${cats.length ? donut(cats, s.exp) : '<p class="muted">Belum ada pengeluaran.</p>'}</div>
      ${cats.length ? `<div class="card"><h3>Kategori terbesar</h3><div class="list">${cats.map(x => `<div class="item" style="cursor:default"><div class="ico" style="background:${x.cat.color}22">${x.cat.icon}</div><div class="grow"><b>${esc(x.cat.name)}</b><div class="progress" style="margin-top:6px"><i style="width:${(x.v / cats[0].v) * 100}%;background:${x.cat.color}"></i></div></div><div class="amt">${rpShort(x.v)}</div></div>`).join('')}</div></div>` : ''}`;
  }
  root.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { fState.month = shiftMonth(fState.month, +b.dataset.m); renderFinance(root); });
  root.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { fState.wallet = b.dataset.w; renderFinance(root); });
  root.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { fState.tab = b.dataset.tab; renderFinance(root); });
  root.querySelector('[data-add]').onclick = () => openTxForm();
}

/* ---------- Form transaksi (manual & hasil scan) ---------- */
export function openTxForm(pre = {}, { onSaved } = {}) {
  const t = { type: 'expense', amount: 0, date: todayISO(), wallet_id: fState.wallet !== 'all' ? fState.wallet : store.data.wallets[0]?.id, ...pre };
  const draw = (el, close) => {
    const cats = myCategories(t.type);
    if (!cats.find(c => c.id === t.category_id)) t.category_id = cats[0]?.id;
    el.innerHTML = `<div class="grab"></div><h2>${pre.id ? 'Ubah' : pre.receipt_data || pre.receipt_path ? 'Cek hasil scan' : 'Catat transaksi'}</h2>
      ${pre._source ? `<p class="small muted" style="margin:4px 0 0">${pre._source}</p>` : ''}
      <div class="seg" style="margin-top:12px"><button data-ty="expense" class="${t.type === 'expense' ? 'on' : ''}">Pengeluaran</button><button data-ty="income" class="${t.type === 'income' ? 'on' : ''}">Pemasukan</button></div>
      <label class="f">Jumlah (Rp)</label><input class="input big" id="amt" inputmode="numeric" value="${t.amount || ''}" placeholder="0" />
      <div class="chips" style="margin-top:8px">${[5000, 10000, 20000, 50000, 100000].map(v => `<button class="chip" data-q="${v}">+${v / 1000}rb</button>`).join('')}</div>
      <label class="f">Kategori</label><div class="chips wrap" style="flex-wrap:wrap">${cats.map(c => `<button class="chip ${c.id === t.category_id ? 'on' : ''}" data-c="${c.id}">${c.icon} ${esc(c.name)}</button>`).join('')}</div>
      <label class="f">${t.type === 'income' ? 'Sumber' : 'Toko / keterangan'}</label><input class="input" id="mer" value="${esc(t.merchant || '')}" placeholder="${t.type === 'income' ? 'mis. Gaji Desember' : 'mis. Indomaret'}" />
      <div class="grid2"><div><label class="f">Tanggal</label><input class="input" type="date" id="dt" value="${t.date}" /></div>
        <div><label class="f">Dompet</label><select class="input" id="wl">${store.data.wallets.map(w => `<option value="${w.id}" ${w.id === t.wallet_id ? 'selected' : ''}>${w.icon} ${esc(w.name)}</option>`).join('')}</select></div></div>
      <label class="f">Catatan</label><input class="input" id="nt" value="${esc(t.note || '')}" placeholder="opsional" />
      ${t.items?.length ? `<label class="f">Rincian item (${t.items.length})</label><div class="card" style="padding:10px 12px"><table class="items-table">${t.items.map(i => `<tr><td>${esc(i.name)}${i.qty > 1 ? ` ×${i.qty}` : ''}</td><td>${rp(i.price)}</td></tr>`).join('')}</table></div>` : ''}
      ${t.receipt_data ? `<img class="receipt-thumb" src="${t.receipt_data}" alt="Foto nota" style="max-height:160px;object-fit:cover" />` : ''}
      <button class="btn block" id="save" style="margin-top:18px">Simpan</button>`;
    const amt = el.querySelector('#amt'); moneyInput(amt);
    const sync = () => { t.amount = parseRp(amt.value); t.merchant = el.querySelector('#mer').value.trim(); t.date = el.querySelector('#dt').value; t.wallet_id = el.querySelector('#wl').value; t.note = el.querySelector('#nt').value.trim(); };
    el.querySelectorAll('[data-ty]').forEach(b => b.onclick = () => { sync(); t.type = b.dataset.ty; draw(el, close); });
    el.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { sync(); t.category_id = b.dataset.c; t._picked = true; draw(el, close); });
    el.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { amt.value = String(parseRp(amt.value) + +b.dataset.q); amt.dispatchEvent(new Event('input')); });
    el.querySelector('#mer').addEventListener('change', e => { if (t._picked || t.type !== 'expense') return; const g = guessCategory(e.target.value); const c = g && cats.find(x => x.name === g);
      if (c && c.id !== t.category_id) { sync(); t.category_id = c.id; draw(el, close); toast(`Kategori otomatis: ${c.name}`); } });
    el.querySelector('#save').onclick = async () => {
      sync(); if (!t.amount) { amt.focus(); return toast('Isi jumlahnya dulu ya'); }
      const btn = el.querySelector('#save'); btn.disabled = true; btn.textContent = 'Menyimpan…';
      try {
        const { receipt_data, _source, _picked, ...row } = t;
        if (receipt_data) row.receipt_path = await store.saveReceipt(receipt_data);
        const saved = await store.save('transactions', row);
        close(); toast(t.type === 'income' ? 'Pemasukan tercatat 💚' : 'Pengeluaran tercatat ✅');
        checkBudget(saved); onSaved?.(saved);
      } catch (e) { console.error(e); toast('Gagal menyimpan: ' + (e.message || e)); btn.disabled = false; btn.textContent = 'Simpan'; }
    };
  };
  sheet('', (el, close) => draw(el, close));
}

function checkBudget(t) {
  if (t.type !== 'expense') return;
  const b = budgets(t.date.slice(0, 7)).find(x => x.c.id === t.category_id); if (!b) return;
  if (b.pct >= 1) setTimeout(() => toast(`⚠️ Budget ${b.c.name} sudah terlewati (${Math.round(b.pct * 100)}%)`), 2500);
  else if (b.pct >= 0.8) setTimeout(() => toast(`🔔 Budget ${b.c.name} tinggal ${rp(b.c.budget - b.spent)}`), 2500);
}

/* ---------- Detail transaksi ---------- */
export async function renderTxDetail(root, id) {
  const t = store.data.transactions.find(x => x.id === id);
  topbar('Detail', { back: true });
  if (!t) return (root.innerHTML = `<div class="empty"><div class="e">🔍</div>Transaksi tidak ditemukan.</div>`);
  const c = catById(t.category_id); const w = walletById(t.wallet_id);
  const mine = store.mode !== 'cloud' || t.owner_id === store.user.id;
  root.innerHTML = `<div class="card center"><div class="ico" style="margin:0 auto;width:60px;height:60px;font-size:1.8rem;background:${c.color}22">${c.icon}</div>
      <h2 style="margin-top:10px">${esc(t.merchant || c.name)}</h2>
      <div class="amt ${t.type === 'income' ? 'in' : 'out'}" style="font-size:1.8rem;margin-top:4px">${t.type === 'income' ? '+' : '−'}${rp(t.amount)}</div>
      <p class="muted small">${fmtDate(t.date)} · ${esc(c.name)} · ${w ? w.icon + ' ' + esc(w.name) : ''}${!mine ? ` · dicatat ${esc(store.partner?.name || 'pasangan')}` : ''}</p>
      ${t.note ? `<p>${esc(t.note)}</p>` : ''}</div>
    ${t.items?.length ? `<div class="card"><h3>Rincian</h3><table class="items-table" style="margin-top:8px">${t.items.map(i => `<tr><td>${esc(i.name)}${i.qty > 1 ? ` ×${i.qty}` : ''}</td><td>${rp(i.price)}</td></tr>`).join('')}</table></div>` : ''}
    <div id="rc"></div>
    ${mine ? `<div class="grid2" style="margin-top:14px"><button class="btn ghost" data-edit>✏️ Ubah</button><button class="btn danger" data-del>🗑 Hapus</button></div>` : ''}`;
  if (t.receipt_path) { root.querySelector('#rc').innerHTML = `<div class="card"><h3>Foto nota</h3><div class="loader"></div></div>`;
    const url = await store.receiptUrl(t.receipt_path);
    root.querySelector('#rc').innerHTML = url ? `<div class="card"><h3>Foto nota</h3><a href="${url}" target="_blank"><img class="receipt-thumb" src="${url}" alt="Foto nota"/></a></div>` : ''; }
  root.querySelector('[data-edit]')?.addEventListener('click', () => openTxForm({ ...t }));
  root.querySelector('[data-del]')?.addEventListener('click', async () => { if (await confirmSheet('Hapus transaksi ini?')) { await store.remove('transactions', t.id); history.back(); toast('Transaksi dihapus'); } });
}

/* ---------- Budget ---------- */
export function renderBudget(root) {
  topbar('Budget Bulanan', { back: true });
  const m = thisMonth(); const spent = Object.fromEntries(byCategory(m).map(x => [x.id, x.v]));
  const cats = myCategories('expense');
  const totB = cats.reduce((s, c) => s + (+c.budget || 0), 0); const totS = cats.reduce((s, c) => s + (+c.budget ? spent[c.id] || 0 : 0), 0);
  root.innerHTML = `<div class="card tint"><div class="row between"><span class="muted small">${monthLabel(m)}</span><b>${rp(totS)} / ${rp(totB)}</b></div>
    <div class="progress ${totS / totB >= 1 ? 'over' : totS / totB >= 0.8 ? 'warn' : ''}" style="margin-top:10px"><i style="width:${Math.min(100, (totS / (totB || 1)) * 100)}%"></i></div>
    <p class="small muted" style="margin:8px 0 0">Ketuk kategori untuk mengubah budget. Isi 0 bila tidak ingin dibatasi.</p></div>
    <div class="card"><div class="list">${cats.map(c => { const s = spent[c.id] || 0, p = c.budget ? s / c.budget : 0;
      return `<div class="item" data-c="${c.id}"><div class="ico" style="background:${c.color}22">${c.icon}</div><div class="grow">
        <div class="row between"><b>${esc(c.name)}</b><span class="small ${p >= 1 ? 'amt out' : 'muted'}">${c.budget ? `${rpShort(s)} / ${rpShort(c.budget)}` : 'tanpa batas'}</span></div>
        ${c.budget ? `<div class="progress ${p >= 1 ? 'over' : p >= 0.8 ? 'warn' : ''}" style="margin-top:6px"><i style="width:${Math.min(100, p * 100)}%"></i></div>` : ''}</div></div>`; }).join('')}</div></div>
    <button class="btn line block" style="margin-top:12px" data-new>＋ Tambah kategori</button>`;
  root.querySelectorAll('[data-c]').forEach(r => r.onclick = () => editCategory(store.data.categories.find(c => c.id === r.dataset.c)));
  root.querySelector('[data-new]').onclick = () => editCategory({ type: 'expense', icon: '✨', color: '#9D8DF1', budget: 0, sort: 99 });
}
function editCategory(c) {
  const ICONS = ['🍜', '☕', '🛒', '🛵', '⛽', '💡', '📱', '💊', '👗', '💄', '🎬', '🎒', '👶', '🐱', '🏠', '🎁', '✈️', '🤲', '📦', '✨'];
  sheet(`<h2>${c.id ? 'Ubah kategori' : 'Kategori baru'}</h2>
    <label class="f">Nama</label><input class="input" id="n" value="${esc(c.name || '')}" />
    <label class="f">Ikon</label><div class="chips" style="flex-wrap:wrap">${ICONS.map(i => `<button class="chip ${i === c.icon ? 'on' : ''}" data-i="${i}">${i}</button>`).join('')}</div>
    <label class="f">Budget per bulan (Rp)</label><input class="input" id="b" inputmode="numeric" value="${c.budget || ''}" placeholder="0 = tanpa batas" />
    <button class="btn block" id="s" style="margin-top:16px">Simpan</button>
    ${c.id ? `<button class="btn line block" id="d" style="margin-top:8px">Hapus kategori</button>` : ''}`, (el, close) => {
    moneyInput(el.querySelector('#b'));
    el.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { c.icon = b.dataset.i; el.querySelectorAll('[data-i]').forEach(x => x.classList.toggle('on', x === b)); });
    el.querySelector('#s').onclick = async () => { const name = el.querySelector('#n').value.trim(); if (!name) return;
      await store.save('categories', { ...c, name, budget: parseRp(el.querySelector('#b').value) }); close(); toast('Kategori disimpan'); };
    el.querySelector('#d')?.addEventListener('click', async () => { await store.remove('categories', c.id); close(); toast('Kategori dihapus'); });
  });
}

/* ---------- Target tabungan ---------- */
export function renderGoals(root) {
  topbar('Target Tabungan', { back: true });
  const g = store.data.goals;
  root.innerHTML = `${g.length ? g.map(x => { const p = Math.min(1, x.saved / x.target);
      const left = x.deadline ? Math.ceil((new Date(x.deadline) - new Date()) / 864e5 / 30) : 0;
      return `<div class="card" data-g="${x.id}"><div class="row"><div class="ico">${x.icon || '🏦'}</div><div class="grow"><b>${esc(x.name)}</b>
        <div class="small muted">${x.shared ? '💑 Target bersama · ' : ''}${x.deadline ? 'Target ' + fmtDate(x.deadline) : 'Tanpa tenggat'}</div></div><b>${Math.round(p * 100)}%</b></div>
        <div class="progress" style="margin-top:10px"><i style="width:${p * 100}%"></i></div>
        <div class="row between small" style="margin-top:6px"><span>${rp(x.saved)}</span><span class="muted">dari ${rp(x.target)}</span></div>
        ${left > 0 && p < 1 ? `<p class="small muted" style="margin:6px 0 0">💡 Sisihkan ${rp((x.target - x.saved) / left)}/bulan agar tercapai.</p>` : ''}</div>`; }).join('')
    : `<div class="empty"><div class="e">🏦</div><p>Belum ada target. Mulai dari impian kecil, misalnya dana darurat atau liburan.</p></div>`}
    <button class="btn block" style="margin-top:12px" data-new>＋ Buat target</button>`;
  root.querySelectorAll('[data-g]').forEach(c => c.onclick = () => goalSheet(store.data.goals.find(x => x.id === c.dataset.g)));
  root.querySelector('[data-new]').onclick = () => editGoal({ icon: '🏦', saved: 0 });
}
function goalSheet(g) {
  sheet(`<h2>${g.icon} ${esc(g.name)}</h2><p class="muted">${rp(g.saved)} dari ${rp(g.target)}</p>
    <label class="f">Tambah / kurangi setoran (Rp)</label><input class="input big" id="a" inputmode="numeric" placeholder="0" />
    <div class="grid2" style="margin-top:12px"><button class="btn" data-plus>＋ Setor</button><button class="btn ghost" data-min>− Ambil</button></div>
    <div class="grid2" style="margin-top:8px"><button class="btn line" data-edit>Ubah</button><button class="btn line" data-del>Hapus</button></div>`, (el, close) => {
    moneyInput(el.querySelector('#a'));
    const upd = async sign => { const v = parseRp(el.querySelector('#a').value); if (!v) return; await store.save('goals', { ...g, saved: Math.max(0, +g.saved + sign * v) }); close();
      toast(sign > 0 ? 'Setoran tercatat 🎉' : 'Saldo target dikurangi'); };
    el.querySelector('[data-plus]').onclick = () => upd(1); el.querySelector('[data-min]').onclick = () => upd(-1);
    el.querySelector('[data-edit]').onclick = () => { close(); editGoal({ ...g }); };
    el.querySelector('[data-del]').onclick = async () => { close(); if (await confirmSheet('Hapus target ini?')) await store.remove('goals', g.id); };
  });
}
function editGoal(g) {
  const IC = ['🏦', '🏠', '🚗', '✈️', '🕋', '💍', '🎓', '👶', '🛡️', '💻'];
  sheet(`<h2>${g.id ? 'Ubah target' : 'Target baru'}</h2>
    <label class="f">Nama target</label><input class="input" id="n" value="${esc(g.name || '')}" placeholder="mis. DP Rumah" />
    <label class="f">Ikon</label><div class="chips">${IC.map(i => `<button class="chip ${i === g.icon ? 'on' : ''}" data-i="${i}">${i}</button>`).join('')}</div>
    <div class="grid2"><div><label class="f">Target (Rp)</label><input class="input" id="t" inputmode="numeric" value="${g.target || ''}" /></div>
      <div><label class="f">Tenggat</label><input class="input" type="date" id="d" value="${g.deadline || ''}" /></div></div>
    ${store.household ? `<label class="row" style="margin-top:14px"><span class="grow">💑 Jadikan target bersama pasangan</span><span class="toggle"><input type="checkbox" id="sh" ${g.shared ? 'checked' : ''}/><span></span></span></label>` : ''}
    <button class="btn block" id="s" style="margin-top:16px">Simpan</button>`, (el, close) => {
    moneyInput(el.querySelector('#t'));
    el.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { g.icon = b.dataset.i; el.querySelectorAll('[data-i]').forEach(x => x.classList.toggle('on', x === b)); });
    el.querySelector('#s').onclick = async () => { const name = el.querySelector('#n').value.trim(), target = parseRp(el.querySelector('#t').value);
      if (!name || !target) return toast('Isi nama dan nominal target');
      await store.save('goals', { ...g, name, target, deadline: el.querySelector('#d').value || null, shared: !!el.querySelector('#sh')?.checked }); close(); toast('Target disimpan ✨'); };
  });
}

/* ---------- Dompet ---------- */
export function renderWallets(root) {
  topbar('Dompet', { back: true });
  const all = txOf({});
  const bal = id => all.filter(t => t.wallet_id === id).reduce((s, t) => s + (t.type === 'income' ? +t.amount : -t.amount), 0);
  root.innerHTML = `<div class="card"><div class="list">${store.data.wallets.map(w => `<div class="item" data-w="${w.id}"><div class="ico">${w.icon}</div>
      <div class="grow"><b>${esc(w.name)}</b><div class="small muted">${w.type === 'shared' ? '💑 Bersama pasangan' : '🔒 Pribadi'}</div></div><b>${rp(bal(w.id))}</b></div>`).join('')}</div></div>
    <button class="btn line block" style="margin-top:12px" data-new>＋ Tambah dompet pribadi</button>
    ${!store.household ? `<div class="card tint" style="margin-top:14px"><b>💑 Mau berbagi dompet dengan pasangan?</b><p class="small muted">Hubungkan akun dengan suami/istri agar pengeluaran bersama tercatat real-time di dua HP.</p><a class="btn sm" href="#/pasangan">Hubungkan pasangan</a></div>` : ''}`;
  root.querySelectorAll('[data-w]').forEach(r => r.onclick = () => editWallet(store.data.wallets.find(w => w.id === r.dataset.w)));
  root.querySelector('[data-new]').onclick = () => editWallet({ icon: '💳', type: 'personal' });
}
function editWallet(w) {
  const IC = ['👛', '💳', '🏦', '📱', '💵', '🪙', '🏪'];
  const canEdit = store.mode !== 'cloud' || w.owner_id === store.user?.id || !w.id;
  sheet(`<h2>${w.id ? 'Ubah dompet' : 'Dompet baru'}</h2>
    <label class="f">Nama</label><input class="input" id="n" value="${esc(w.name || '')}" placeholder="mis. BCA, GoPay, Tunai" ${canEdit ? '' : 'disabled'} />
    <label class="f">Ikon</label><div class="chips">${IC.map(i => `<button class="chip ${i === w.icon ? 'on' : ''}" data-i="${i}">${i}</button>`).join('')}</div>
    ${canEdit ? `<button class="btn block" id="s" style="margin-top:16px">Simpan</button>${w.id && store.data.wallets.length > 1 ? `<button class="btn line block" id="d" style="margin-top:8px">Hapus dompet</button>` : ''}` : '<p class="small muted">Dompet ini milik pasangan.</p>'}`, (el, close) => {
    el.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { w.icon = b.dataset.i; el.querySelectorAll('[data-i]').forEach(x => x.classList.toggle('on', x === b)); });
    el.querySelector('#s')?.addEventListener('click', async () => { const name = el.querySelector('#n').value.trim(); if (!name) return; await store.save('wallets', { ...w, name }); close(); });
    el.querySelector('#d')?.addEventListener('click', async () => { close();
      if (store.data.transactions.some(t => t.wallet_id === w.id)) return toast('Dompet masih punya transaksi');
      if (await confirmSheet('Hapus dompet ini?')) await store.remove('wallets', w.id); });
  });
}
