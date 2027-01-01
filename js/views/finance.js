import { store } from '../store.js';
import { esc, rp, rpShort, fmtDay, fmtDate, monthLabel, topbar, sheet, toast, moneyInput, parseRp, todayISO, confirmSheet } from '../ui.js';
import { summary, sisaPeriode, byCategory, budgets, dailySeries, thisMonth, shiftMonth, periodLabel, periodRange, periodOf, periodStartDay, catById, walletById, myCategories, txOf, walletsTotal, isTransfer, isOpening, openingFor, sign } from '../calc.js';
import { uid } from '../store.js';
import { rules as recurringRules, RFREQ, describeRule, skipRecurring } from '../recurring.js';
import { barChart, donut } from '../charts.js';
import { guessCategory } from '../ocr.js';
import { openShareRecap } from '../share-recap.js';
import { openVoiceEntry } from '../voice.js';
import { kunciHTML, bindPlans } from '../paywall.js';

// month null = selalu periode yang sedang berjalan (dihitung saat tampil, setelah tanggal gajian dari profil termuat)
const fState = { month: null, wallet: 'all', tab: 'tx', cat: null, year: null };
const curMonth = () => fState.month || thisMonth();
// setiap kali halaman Keuangan dibuka, kembali ke periode yang sedang berjalan
window.addEventListener('hashchange', () => { if (/^#\/keuangan\/?$/.test(location.hash)) { fState.month = null; fState.cat = null; } });

export function txRow(t) {
  if (isOpening(t)) { const w = walletById(t.wallet_id);
    return `<div class="item" onclick="location.hash='#/transaksi/${t.id}'"><div class="ico" style="background:var(--surface2)">🏁</div>
      <div class="grow"><div style="font-weight:600">Saldo awal</div><div class="small muted">${w ? esc(w.icon + ' ' + w.name) : ''}</div></div>
      <div class="amt muted">${sign(t) < 0 ? '−' : '+'}${rpShort(t.amount)}</div></div>`; }
  if (isTransfer(t)) { const w = walletById(t.wallet_id), peer = walletById(t.items?.transfer?.peer); const out = t.type === 'transfer_out';
    return `<div class="item" onclick="location.hash='#/transaksi/${t.id}'"><div class="ico" style="background:var(--surface2)">⇄</div>
      <div class="grow"><div style="font-weight:600">${out ? 'Transfer ke' : 'Transfer dari'} ${esc(peer ? peer.icon + ' ' + peer.name : 'dompet lain')}</div>
      <div class="small muted">${w ? esc(w.icon + ' ' + w.name) : ''}${t.note ? ' · ' + esc(t.note) : ''}</div></div>
      <div class="amt muted">${out ? '−' : '+'}${rpShort(t.amount)}</div></div>`; }
  const c = catById(t.category_id); const w = walletById(t.wallet_id);
  const who = store.mode === 'cloud' && t.owner_id !== store.user?.id ? ` · oleh ${esc(store.partner?.name || 'pasangan')}` : '';
  return `<div class="item" onclick="location.hash='#/transaksi/${t.id}'">
    <div class="ico" style="background:${c.color}22">${c.icon}</div>
    <div class="grow"><div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(t.merchant || t.note || c.name)}</div>
      <div class="small muted">${esc(c.name)}${w?.type === 'shared' ? ' · 💑 Bersama' : ''}${who}${t.receipt_path ? ' · 🧾' : ''}${t.items?.recurring ? ' · 🔁' : ''}</div></div>
    <div class="amt ${t.type === 'income' ? 'in' : 'out'}">${t.type === 'income' ? '+' : '−'}${rpShort(t.amount)}</div></div>`;
}

export function groupedList(list) {
  if (!list.length) return `<div class="empty"><div class="e">🧾</div><p>Belum ada transaksi.<br>Coba scan nota pertamamu!</p></div>`;
  let out = '', last = '';
  list.forEach(t => { if (t.date !== last) { out += `<div class="daylabel">${fmtDay(t.date)}</div>`; last = t.date; } out += txRow(t); });
  return `<div class="list">${out}</div>`;
}

// Kartu sisa uang (Keuangan & Beranda): sisa bulan lalu ikut dihitung dan asal angkanya terlihat.
export function sisaCard(s, { month = thisMonth(), wallet = 'all', judul = 'Sisa bulan ini' } = {}) {
  const semua = wallet === 'all', total = walletsTotal(wallet), kini = month === thisMonth();
  const adaTransfer = s.list.some(t => isTransfer(t) && !isOpening(t)), adaAwal = s.list.some(isOpening);
  const baris = (l, n) => `<div class="stat-row"><span class="small">${l}</span><b>${rp(n)}</b></div>`;
  const kaki = kini && s.sisa < 0 ? 'Minus? Mungkin uang awalmu belum dicatat. <b>Isi saldo dompet</b> ›'
    : Math.round(total) === Math.round(s.sisa) ? (semua ? 'Lihat saldo tiap dompet ›' : 'Lihat dompet ›') : `${kini ? `Total saldo ${semua ? 'semua dompet' : 'dompet ini'}` : 'Saldo sekarang'}: <b>${rp(total)}</b> ›`;
  return `<div class="hero"><div class="sub">${month < thisMonth() ? 'Sisa di akhir bulan' : judul}</div><div class="big">${rp(s.sisa)}</div>
      <div class="stats">${s.carry ? baris('Sisa bulan lalu', s.carry) : ''}${s.moved ? baris(semua || !adaTransfer ? 'Saldo awal' : adaAwal ? 'Saldo awal & transfer' : 'Transfer', s.moved) : ''}
        <div><span class="small">Pemasukan</span><b>${rp(s.inc)}</b></div><div><span class="small">Pengeluaran</span><b>${rp(s.exp)}</b></div></div>
      <a href="#/dompet" class="sub" style="display:block;margin-top:10px;color:inherit;text-decoration:none">👛 ${kaki}</a></div>`;
}

export function renderFinance(root) {
  topbar('Keuangan', { right: `<a class="btn sm ghost" href="#/dompet">👛 Dompet</a>` });
  const month = curMonth(); if (fState.wallet !== 'all' && !walletById(fState.wallet)) fState.wallet = 'all'; // dompetnya sudah dihapus
  const s = sisaPeriode(month, fState.wallet);
  const cats = byCategory(month, fState.wallet);
  const notStarted = periodRange(month)[0] > todayISO();
  const wallets = store.data.wallets;
  root.innerHTML = `
    <div class="row between" style="margin-bottom:10px">
      <button class="btn sm ghost" data-m="-1">‹</button><button class="btn sm ghost" data-period style="font-weight:700">${periodLabel(month)} ⚙︎</button><button class="btn sm ghost" data-m="1">›</button></div>
    ${notStarted ? `<div class="card tint" style="text-align:center;margin-bottom:12px"><b>Periode ini belum dimulai</b><p class="small muted" style="margin:4px 0 10px">Periode ${periodLabel(month)} baru mulai tanggal ${fmtDay(periodRange(month)[0])}.</p><button class="btn sm" data-now>Kembali ke periode sekarang</button></div>` : ''}
    ${wallets.length > 1 ? `<div class="chips" style="margin-bottom:12px"><button class="chip ${fState.wallet === 'all' ? 'on' : ''}" data-w="all">Semua</button>
      ${wallets.map(w => `<button class="chip ${fState.wallet === w.id ? 'on' : ''}" data-w="${w.id}">${w.icon} ${esc(w.name)}</button>`).join('')}</div>` : ''}
    ${sisaCard(s, { month, wallet: fState.wallet })}
    <div class="grid2" style="margin-top:12px">
      <button class="btn" data-add>＋ Catat manual</button><a class="btn ghost" href="#/scan">${store.fiturTerkunci('scan') ? '🔒' : '📷'} Scan nota</a></div>
    <button class="btn line block" data-voice style="margin-top:8px">${store.fiturTerkunci('suara') ? '🔒' : '🎙'} Catat pakai suara</button>
    <div class="grid2" style="margin-top:12px">
      <a class="tile" href="#/budget"><div class="ico">🎯</div><b>Budget</b><div class="small muted">${budgets(month).filter(b => b.pct >= 0.8).length} kategori hampir habis</div></a>
      <a class="tile" href="#/target"><div class="ico">🏦</div><b>Target Tabungan</b><div class="small muted">${store.fiturTerkunci('target') ? '🔒 Terbuka dengan paket' : `${store.data.goals.length} target aktif`}</div></a>
      <button class="tile" data-transfer style="text-align:left;font:inherit;color:inherit"><div class="ico">⇄</div><b>Transfer</b><div class="small muted">Pindah uang antar dompet</div></button>
      <a class="tile" href="#/rutin"><div class="ico">🔁</div><b>Transaksi rutin</b><div class="small muted">${store.fiturTerkunci('rutin') ? '🔒 Terbuka dengan paket' : `${recurringRules().filter(r => r.active !== false).length} tercatat otomatis`}</div></a></div>
    <button class="btn line block" data-recap style="margin-top:12px">📤 Kirim rekap ke WhatsApp</button>
    <div class="seg" style="margin:18px 0 6px"><button data-tab="tx" class="${fState.tab === 'tx' ? 'on' : ''}">Transaksi</button><button data-tab="an" class="${fState.tab === 'an' ? 'on' : ''}">Analisis</button><button data-tab="yr" class="${fState.tab === 'yr' ? 'on' : ''}">Tahunan</button></div>
    <div id="tabc"></div>`;
  const tabc = root.querySelector('#tabc');
  if (fState.tab === 'tx') { const fc = fState.cat && catById(fState.cat); const list = fState.cat ? s.list.filter(t => t.type === 'expense' && String(t.category_id) === fState.cat) : s.list;
    tabc.innerHTML = `${fc ? `<div class="row between card tint" style="padding:10px 14px"><span>${fc.icon} <b>${esc(fc.name)}</b> · ${list.length} transaksi · ${rp(list.reduce((a, t) => a + +t.amount, 0))}</span><button class="btn sm ghost" data-clearcat aria-label="Tampilkan semua">✕</button></div>` : ''}${notStarted && !list.length ? '' : `<div class="card">${groupedList(list)}</div>`}`; }
  else if (store.fiturTerkunci('grafik')) { tabc.innerHTML = kunciHTML('grafik'); bindPlans(tabc); }
  else if (fState.tab === 'yr') tabc.innerHTML = yearRecap();
  else {
    const today = todayISO(); const [pa, pb] = periodRange(month); const hi = today >= pa && today < pb ? Math.round((new Date(today + 'T00:00') - new Date(pa + 'T00:00')) / 864e5) : -1;
    const ser = dailySeries(month, fState.wallet); const days = ser.filter(Boolean).length;
    tabc.innerHTML = `<div class="card chart"><h3>Pengeluaran harian</h3><p class="small muted">Rata-rata ${rp(s.exp / Math.max(1, hi >= 0 ? hi + 1 : ser.length))}/hari · ${days} hari belanja</p>${barChart(ser, { highlight: hi })}</div>
      <div class="card"><h3 style="margin-bottom:4px">Ke mana uangmu pergi?</h3><p class="small muted" style="margin:0 0 10px">Ketuk kategori untuk melihat transaksinya</p>${cats.length ? donut(cats, s.exp) : '<p class="muted">Belum ada pengeluaran.</p>'}</div>
      ${cats.length ? `<div class="card"><h3>Kategori terbesar</h3><div class="list">${cats.map(x => `<div class="item" data-cat="${x.id}"><div class="ico" style="background:${x.cat.color}22">${x.cat.icon}</div><div class="grow"><b>${esc(x.cat.name)}</b><div class="progress" style="margin-top:6px"><i style="width:${(x.v / cats[0].v) * 100}%;background:${x.cat.color}"></i></div></div><div class="amt">${rpShort(x.v)}</div></div>`).join('')}</div></div>` : ''}`;
  }
  root.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { const m = shiftMonth(month, +b.dataset.m); fState.month = m === thisMonth() ? null : m; renderFinance(root); });
  root.querySelector('[data-now]')?.addEventListener('click', () => { fState.month = null; renderFinance(root); });
  root.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { fState.wallet = b.dataset.w; renderFinance(root); });
  root.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { fState.tab = b.dataset.tab; renderFinance(root); });
  root.querySelector('[data-add]').onclick = () => openTxForm();
  root.querySelector('[data-voice]').onclick = () => openVoiceEntry();
  root.querySelector('[data-transfer]').onclick = () => openTransferForm();
  root.querySelector('[data-recap]').onclick = () => openShareRecap(fState.wallet);
  root.querySelector('[data-period]').onclick = () => editPeriod(() => { fState.month = null; renderFinance(root); });
  root.querySelectorAll('[data-cat]').forEach(r => r.onclick = () => { fState.cat = r.dataset.cat; fState.tab = 'tx'; renderFinance(root); root.querySelector('#tabc')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  root.querySelector('[data-clearcat]')?.addEventListener('click', () => { fState.cat = null; renderFinance(root); });
  root.querySelectorAll('[data-y]').forEach(b => b.onclick = () => { fState.year = String(+(fState.year || thisMonth().slice(0, 4)) + +b.dataset.y); renderFinance(root); });
  root.querySelectorAll('[data-ym]').forEach(r => r.onclick = () => { const m = r.dataset.ym; fState.month = m === thisMonth() ? null : m; fState.tab = 'tx'; renderFinance(root); window.scrollTo({ top: 0, behavior: 'smooth' }); });
}

/* ---------- Rekap tahunan: per periode bulanan + kumulatif ---------- */
const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
function yearRecap() {
  const now = thisMonth(), y = fState.year || now.slice(0, 4), S = periodStartDay();
  const firstTx = store.data.transactions.reduce((a, t) => (t.date && t.date < a ? t.date : a), todayISO());
  const minYear = periodOf(firstTx).slice(0, 4);
  const months = Array.from({ length: 12 }, (_, i) => `${y}-${String(i + 1).padStart(2, '0')}`).filter(m => m <= now && m >= periodOf(firstTx)); // mulai dari periode transaksi pertama
  const rows = months.map(m => { const s = sisaPeriode(m, fState.wallet); return { m, ...s, cum: s.sisa }; });
  const bawa = rows[0]?.carry || 0, pindah = rows.reduce((a, r) => a + r.moved, 0), akhir = rows.at(-1)?.sisa || 0;
  const tot = rows.reduce((a, r) => ({ inc: a.inc + r.inc, exp: a.exp + r.exp }), { inc: 0, exp: 0 });
  const cats = {}; rows.forEach(r => r.list.forEach(t => { if (t.type === 'expense') cats[t.category_id] = (cats[t.category_id] || 0) + +t.amount; }));
  const top = Object.entries(cats).map(([id, v]) => ({ id, v, cat: catById(id) })).sort((a, b) => b.v - a.v).slice(0, 5);
  const maxE = Math.max(1, ...rows.map(r => Math.max(r.exp, r.inc)));
  const H = 110; const isCur = y === now.slice(0, 4);
  return `<div class="row between" style="margin:6px 0 10px"><button class="btn sm ghost" data-y="-1" ${y <= minYear ? 'disabled' : ''}>‹</button><b>Tahun ${y}</b><button class="btn sm ghost" data-y="1" ${isCur ? 'disabled' : ''}>›</button></div>
    ${!rows.length ? `<div class="empty"><div class="e">📅</div><p>Belum ada periode di tahun ${y}.</p></div>` : `
    <div class="hero"><div class="sub">Sisa ${isCur ? 'sampai sekarang' : 'di akhir ' + y}</div><div class="big">${rp(akhir)}</div>
      <div class="stats">${bawa ? `<div class="stat-row"><span class="small">Sisa tahun lalu</span><b>${rp(bawa)}</b></div>` : ''}${pindah ? `<div class="stat-row"><span class="small">${fState.wallet === 'all' ? 'Saldo awal' : 'Saldo awal & transfer'}</span><b>${rp(pindah)}</b></div>` : ''}<div><span class="small">Total pemasukan</span><b>${rp(tot.inc)}</b></div><div><span class="small">Total pengeluaran</span><b>${rp(tot.exp)}</b></div></div>
      <div class="sub" style="margin-top:8px">Rata-rata pengeluaran ${rp(tot.exp / rows.length)}/bulan</div></div>
    <div class="card chart" style="margin-top:12px"><h3>Pemasukan vs pengeluaran per bulan</h3>
      <div class="row" style="align-items:flex-end;gap:2px;height:${H + 20}px;margin-top:10px">${rows.map(r => `<div class="center" data-ym="${r.m}" style="flex:1;cursor:pointer">
        <div style="height:${H}px;display:flex;align-items:flex-end;justify-content:center;gap:2px">
          <div title="Pemasukan ${rp(r.inc)}" style="width:38%;max-width:10px;height:${Math.max(r.inc ? 3 : 1, (r.inc / maxE) * H)}px;border-radius:3px;background:var(--accent2,#8FB9A8);opacity:${r.inc ? 1 : .2}"></div>
          <div title="Pengeluaran ${rp(r.exp)}" style="width:38%;max-width:10px;height:${Math.max(r.exp ? 3 : 1, (r.exp / maxE) * H)}px;border-radius:3px;background:var(--accent);opacity:${r.exp ? 1 : .2}"></div></div>
        <div class="small ${r.m === now ? '' : 'muted'}" style="font-size:.65rem;${r.m === now ? 'font-weight:700' : ''}">${BLN[+r.m.slice(5) - 1]}</div></div>`).join('')}</div>
      <div class="row small muted" style="gap:14px;margin-top:8px;justify-content:center"><span><i style="display:inline-block;width:10px;height:10px;border-radius:3px;vertical-align:-1px;background:var(--accent2,#8FB9A8)"></i> Pemasukan</span><span><i style="display:inline-block;width:10px;height:10px;border-radius:3px;vertical-align:-1px;background:var(--accent)"></i> Pengeluaran</span></div></div>
    <div class="card"><h3 style="margin-bottom:4px">Rincian per bulan</h3><p class="small muted" style="margin:0 0 8px">${S === 1 ? 'Ketuk bulan untuk melihat transaksinya.' : `Periode dimulai tanggal ${S} (tanggal gajian). Ketuk bulan untuk melihat transaksinya.`}</p>
      <table class="items-table" style="font-size:.85rem"><tr class="muted small"><td>Bulan</td><td style="text-align:right">Masuk</td><td style="text-align:right">Keluar</td><td style="text-align:right">Selisih</td><td style="text-align:right">Sisa uang</td></tr>
      ${rows.map(r => `<tr data-ym="${r.m}" style="cursor:pointer"><td><b>${BLN[+r.m.slice(5) - 1]}</b>${r.m === now ? ' <span class="small muted">(berjalan)</span>' : ''}</td><td style="text-align:right">${rpShort(r.inc)}</td><td style="text-align:right">${rpShort(r.exp)}</td>
        <td style="text-align:right" class="${r.net < 0 ? 'amt out' : ''}">${r.net < 0 ? '−' : ''}${rpShort(Math.abs(r.net))}</td><td style="text-align:right" class="${r.cum < 0 ? 'amt out' : ''}"><b>${r.cum < 0 ? '−' : ''}${rpShort(Math.abs(r.cum))}</b></td></tr>`).join('')}
      <tr><td><b>Total</b></td><td style="text-align:right"><b>${rpShort(tot.inc)}</b></td><td style="text-align:right"><b>${rpShort(tot.exp)}</b></td><td style="text-align:right"><b>${rpShort(tot.inc - tot.exp)}</b></td><td style="text-align:right"><b>${rpShort(akhir)}</b></td></tr></table>
      <p class="small muted" style="margin:8px 0 0">Selisih = uang masuk dikurangi uang keluar bulan itu. Sisa uang = uang di akhir bulan, termasuk sisa bulan sebelumnya dan saldo awal.</p></div>
    ${top.length ? `<div class="card"><h3>Pengeluaran terbesar tahun ini</h3><div class="list">${top.map(x => `<div class="item" style="cursor:default"><div class="ico" style="background:${x.cat.color}22">${x.cat.icon}</div><div class="grow"><b>${esc(x.cat.name)}</b><div class="progress" style="margin-top:6px"><i style="width:${(x.v / top[0].v) * 100}%;background:${x.cat.color}"></i></div></div><div class="amt">${rpShort(x.v)}</div></div>`).join('')}</div></div>` : ''}`}`;
}

/* ---------- Transfer antar dompet ---------- */
export function openTransferForm(pre = {}) {
  if (store.blocked()) return;
  const ws = store.data.wallets;
  if (ws.length < 2) return sheet(`<h2>Transfer antar dompet</h2><p class="muted">Buat minimal 2 dompet dulu (mis. Tunai & BCA), lalu pindahkan uang di antaranya tanpa tercatat sebagai pemasukan atau pengeluaran.</p><a class="btn block" href="#/dompet" style="margin-top:12px">＋ Tambah dompet</a>`, (el, close) => el.querySelector('a').addEventListener('click', close));
  const richest = [...ws].sort((a, b) => walletsTotal(b.id) - walletsTotal(a.id))[0];
  const t = { amount: 0, from: fState.wallet !== 'all' ? fState.wallet : richest.id, to: null, date: todayISO(), note: '', ...pre };
  if (!t.to || t.to === t.from) t.to = ws.find(w => w.id !== t.from).id;
  const opts = sel => ws.map(w => `<option value="${w.id}" ${w.id === sel ? 'selected' : ''}>${w.icon} ${esc(w.name)}</option>`).join('');
  sheet(`<h2>⇄ Transfer antar dompet</h2><p class="small muted" style="margin:4px 0 0">Tidak dihitung sebagai pemasukan/pengeluaran. Saldo dompet asal berkurang, dompet tujuan bertambah.</p>
    <label class="f">Jumlah (Rp)</label><input class="input big" id="amt" inputmode="numeric" placeholder="0"/>
    <label class="f">Dari dompet</label><select class="input" id="fr">${opts(t.from)}</select>
    <div class="center" style="margin:6px 0 -6px"><button class="btn sm ghost" id="sw" aria-label="Tukar arah">⇅</button></div>
    <label class="f">Ke dompet</label><select class="input" id="to">${opts(t.to)}</select>
    <div class="grid2"><div><label class="f">Tanggal</label><input class="input" type="date" id="dt" value="${t.date}"/></div><div><label class="f">Catatan</label><input class="input" id="nt" placeholder="mis. Tarik tunai ATM"/></div></div>
    <button class="btn block" id="save" style="margin-top:18px">Simpan transfer</button>`, (el, close) => {
    const amt = el.querySelector('#amt'); moneyInput(amt);
    el.querySelector('#sw').onclick = () => { const a = el.querySelector('#fr').value; el.querySelector('#fr').value = el.querySelector('#to').value; el.querySelector('#to').value = a; };
    el.querySelector('#save').onclick = async () => {
      const amount = parseRp(amt.value), from = el.querySelector('#fr').value, to = el.querySelector('#to').value;
      if (!amount) { amt.focus(); return toast('Isi jumlahnya dulu ya'); }
      if (from === to) return toast('Pilih dompet asal dan tujuan yang berbeda');
      const btn = el.querySelector('#save'); btn.disabled = true; btn.textContent = 'Menyimpan…';
      const id = uid(), date = el.querySelector('#dt').value || todayISO(), note = el.querySelector('#nt').value.trim();
      try {
        await store.save('transactions', { type: 'transfer_out', amount, wallet_id: from, category_id: null, merchant: 'Transfer', note, date, items: { transfer: { id, peer: to } } });
        await store.save('transactions', { type: 'transfer_in', amount, wallet_id: to, category_id: null, merchant: 'Transfer', note, date, items: { transfer: { id, peer: from } } });
        close(); toast(`Transfer ${rp(amount)} tercatat ⇄`);
      } catch (e) { toast('Gagal: ' + (e.message || e)); btn.disabled = false; btn.textContent = 'Simpan transfer'; }
    };
  });
}

/* ---------- Form transaksi (manual & hasil scan) ---------- */
export function openTxForm(pre = {}, { onSaved } = {}) {
  if (!pre._free && store.blocked()) return;
  const t = { type: 'expense', amount: 0, date: todayISO(), wallet_id: fState.wallet !== 'all' ? fState.wallet : store.data.wallets[0]?.id, ...pre };
  const draw = (el, close) => {
    const cats = myCategories(t.type);
    if (!cats.find(c => c.id === t.category_id)) t.category_id = cats[0]?.id;
    el.innerHTML = `<div class="grab"></div><h2>${pre.id ? 'Ubah' : pre.receipt_data || pre.receipt_path ? 'Cek hasil scan' : 'Catat transaksi'}</h2>
      ${pre._source ? `<p class="small muted" style="margin:4px 0 0">${pre._source}</p>` : ''}
      <div class="seg" style="margin-top:12px"><button data-ty="expense" class="${t.type === 'expense' ? 'on' : ''}">Pengeluaran</button><button data-ty="income" class="${t.type === 'income' ? 'on' : ''}">Pemasukan</button></div>
      <label class="f">Jumlah (Rp)</label><input class="input big" id="amt" inputmode="numeric" value="${Math.round(t.amount) || ''}" placeholder="0" />
      <div class="chips" style="margin-top:8px">${[5000, 10000, 20000, 50000, 100000].map(v => `<button class="chip" data-q="${v}">+${v / 1000}rb</button>`).join('')}</div>
      <label class="f">Kategori</label><div class="chips wrap" style="flex-wrap:wrap">${cats.map(c => `<button class="chip ${c.id === t.category_id ? 'on' : ''}" data-c="${c.id}">${c.icon} ${esc(c.name)}</button>`).join('')}${t.type === 'income' ? '<button class="chip" data-newcat>＋ Kategori baru</button>' : ''}</div>
      <label class="f">${t.type === 'income' ? 'Sumber' : 'Toko / keterangan'}</label><input class="input" id="mer" value="${esc(t.merchant || '')}" placeholder="${t.type === 'income' ? 'mis. Gaji Desember' : 'mis. Indomaret'}" />
      <div class="grid2"><div><label class="f">Tanggal</label><input class="input" type="date" id="dt" value="${t.date}" /></div>
        <div><label class="f">Dompet</label><select class="input" id="wl">${store.data.wallets.map(w => `<option value="${w.id}" ${w.id === t.wallet_id ? 'selected' : ''}>${w.icon} ${esc(w.name)}</option>`).join('')}</select></div></div>
      <label class="f">Catatan</label><input class="input" id="nt" value="${esc(t.note || '')}" placeholder="opsional" />
      ${t.items?.length ? `<label class="f">Rincian item (${t.items.length})</label><div class="card" style="padding:10px 12px"><table class="items-table">${t.items.map(i => `<tr><td>${esc(i.name)}${i.qty > 1 ? ` ×${i.qty}` : ''}</td><td>${rp(i.price)}</td></tr>`).join('')}</table></div>` : ''}
      ${t.receipt_data ? `<img class="receipt-thumb" src="${t.receipt_data}" alt="Foto nota" style="max-height:160px;object-fit:cover" />` : ''}
      <button class="btn block" id="save" style="margin-top:18px">Simpan</button>`;
    const amt = el.querySelector('#amt'); moneyInput(amt);
    const sync = () => { t.amount = parseRp(amt.value); t.merchant = el.querySelector('#mer').value.trim(); t.date = el.querySelector('#dt').value || todayISO(); t.wallet_id = el.querySelector('#wl').value; t.note = el.querySelector('#nt').value.trim(); };
    el.querySelectorAll('[data-ty]').forEach(b => b.onclick = () => { sync(); t.type = b.dataset.ty; draw(el, close); });
    el.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { sync(); t.category_id = b.dataset.c; t._picked = true; draw(el, close); });
    el.querySelector('[data-newcat]')?.addEventListener('click', () => { sync(); close(); editCategory(newIncome(), c => { if (c) { t.category_id = c.id; t._picked = true; } sheet('', draw); }); });
    el.querySelectorAll('[data-q]').forEach(b => b.onclick = () => { amt.value = String(parseRp(amt.value) + +b.dataset.q); amt.dispatchEvent(new Event('input')); });
    el.querySelector('#mer').addEventListener('change', e => { if (t._picked || t.type !== 'expense') return; const g = guessCategory(e.target.value); const c = g && cats.find(x => x.name === g);
      if (c && c.id !== t.category_id) { sync(); t.category_id = c.id; draw(el, close); toast(`Kategori otomatis: ${c.name}`); } });
    el.querySelector('#save').onclick = async () => {
      sync(); if (!t.amount) { amt.focus(); return toast('Isi jumlahnya dulu ya'); }
      const btn = el.querySelector('#save'); btn.disabled = true; btn.textContent = 'Menyimpan…';
      try {
        const { receipt_data, _source, _picked, _free: free, ...row } = t;
        if (receipt_data) row.receipt_path = await store.saveReceipt(receipt_data, { free });
        const saved = await store.save('transactions', row, { free });
        if (pre.id && pre.items?.recurring && row.date !== pre.date) skipRecurring(pre).catch(() => {});
        close(); toast(t.type === 'income' ? 'Pemasukan tercatat 💚' : 'Pengeluaran tercatat ✅');
        checkBudget(saved); onSaved?.(saved);
      } catch (e) { console.error(e); toast('Gagal menyimpan: ' + (e.message || e)); btn.disabled = false; btn.textContent = 'Simpan'; }
    };
  };
  sheet('', (el, close) => draw(el, close));
}

function checkBudget(t) {
  if (t.type !== 'expense') return;
  const b = budgets(periodOf(t.date)).find(x => x.c.id === t.category_id); if (!b) return;
  if (b.pct >= 1) setTimeout(() => toast(`⚠️ Budget ${b.c.name} sudah terlewati (${Math.round(b.pct * 100)}%)`), 2500);
  else if (b.pct >= 0.8) setTimeout(() => toast(`🔔 Budget ${b.c.name} tinggal ${rp(b.c.budget - b.spent)}`), 2500);
}

/* ---------- Detail transaksi ---------- */
export async function renderTxDetail(root, id) {
  const t = store.data.transactions.find(x => x.id === id);
  topbar('Detail', { back: true });
  if (!t) return (root.innerHTML = `<div class="empty"><div class="e">🔍</div>Transaksi tidak ditemukan.</div>`);
  if (isOpening(t)) { const w = walletById(t.wallet_id);
    root.innerHTML = `<div class="card center"><div class="ico" style="margin:0 auto;width:60px;height:60px;font-size:1.8rem;background:var(--surface2)">🏁</div>
      <h2 style="margin-top:10px">Saldo awal</h2><div style="font-size:1.8rem;font-weight:800;margin-top:4px">${sign(t) < 0 ? '−' : ''}${rp(t.amount)}</div>
      <p class="muted small">${w ? esc(w.icon + ' ' + w.name) : ''}</p>
      <p class="small muted">Uang yang sudah ada sebelum kamu mulai mencatat. Tidak dihitung sebagai pemasukan atau pengeluaran.</p></div>
      <a class="btn block" href="#/dompet" style="margin-top:14px">Ubah saldo di menu Dompet</a>`;
    return;
  }
  if (isTransfer(t)) {
    const pair = store.data.transactions.filter(x => x.items?.transfer?.id && x.items.transfer.id === t.items?.transfer?.id);
    const out = pair.find(x => x.type === 'transfer_out') || t, inn = pair.find(x => x.type === 'transfer_in');
    const wf = walletById(out.wallet_id), wt = walletById(inn?.wallet_id || out.items?.transfer?.peer);
    root.innerHTML = `<div class="card center"><div class="ico" style="margin:0 auto;width:60px;height:60px;font-size:1.8rem;background:var(--surface2)">⇄</div>
      <h2 style="margin-top:10px">Transfer antar dompet</h2><div style="font-size:1.8rem;font-weight:800;margin-top:4px">${rp(t.amount)}</div>
      <p class="muted small">${fmtDate(t.date)} · ${wf ? esc(wf.icon + ' ' + wf.name) : '?'} → ${wt ? esc(wt.icon + ' ' + wt.name) : '?'}</p>${t.note ? `<p>${esc(t.note)}</p>` : ''}
      <p class="small muted">Tidak dihitung sebagai pemasukan atau pengeluaran.</p></div>
      <button class="btn danger block" data-del style="margin-top:14px">🗑 Hapus transfer</button>`;
    root.querySelector('[data-del]').onclick = async () => { if (!(await confirmSheet('Hapus transfer ini? Saldo kedua dompet kembali seperti semula.'))) return;
      for (const x of (pair.length ? pair : [t])) await store.remove('transactions', x.id); history.back(); toast('Transfer dihapus'); };
    return;
  }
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
  root.querySelector('[data-del]')?.addEventListener('click', async () => { if (await confirmSheet('Hapus transaksi ini?')) { if (t.items?.recurring) await skipRecurring(t); await store.remove('transactions', t.id); history.back(); toast('Transaksi dihapus'); } });
}

/* ---------- Budget ---------- */
export function renderBudget(root) {
  topbar('Budget Bulanan', { back: true });
  const m = thisMonth(); const spent = Object.fromEntries(byCategory(m).map(x => [x.id, x.v]));
  const cats = myCategories('expense'), incs = myCategories('income');
  const got = {}; txOf({ month: m }).forEach(t => { if (t.type === 'income') got[t.category_id] = (got[t.category_id] || 0) + +t.amount; });
  const totB = cats.reduce((s, c) => s + (+c.budget || 0), 0); const totS = cats.reduce((s, c) => s + (+c.budget ? spent[c.id] || 0 : 0), 0);
  root.innerHTML = `<div class="card tint"><div class="row between"><span class="muted small">${periodLabel(m)}</span><b>${rp(totS)} / ${rp(totB)}</b></div>
    <div class="progress ${totS / totB >= 1 ? 'over' : totS / totB >= 0.8 ? 'warn' : ''}" style="margin-top:10px"><i style="width:${Math.min(100, (totS / (totB || 1)) * 100)}%"></i></div>
    <p class="small muted" style="margin:8px 0 0">Ketuk kategori untuk mengubah budget. Isi 0 bila tidak ingin dibatasi.</p></div>
    <div class="card"><div class="list">${cats.map(c => { const s = spent[c.id] || 0, p = c.budget ? s / c.budget : 0;
      return `<div class="item" data-c="${c.id}"><div class="ico" style="background:${c.color}22">${c.icon}</div><div class="grow">
        <div class="row between"><b>${esc(c.name)}</b><span class="small ${p >= 1 ? 'amt out' : 'muted'}">${c.budget ? `${rpShort(s)} / ${rpShort(c.budget)}` : 'tanpa batas'}</span></div>
        ${c.budget ? `<div class="progress ${p >= 1 ? 'over' : p >= 0.8 ? 'warn' : ''}" style="margin-top:6px"><i style="width:${Math.min(100, p * 100)}%"></i></div>` : ''}</div></div>`; }).join('')}</div></div>
    <button class="btn line block" style="margin-top:12px" data-new>＋ Tambah kategori pengeluaran</button>
    <div class="card" style="margin-top:18px"><h3>Kategori pemasukan</h3><p class="small muted" style="margin:4px 0 6px">Dari mana saja uangmu masuk. Ketuk untuk mengubah nama atau ikonnya.</p>
      <div class="list">${incs.map(c => `<div class="item" data-c="${c.id}"><div class="ico" style="background:${c.color}22">${c.icon}</div><div class="grow"><b>${esc(c.name)}</b></div>
        <span class="small ${got[c.id] ? 'amt in' : 'muted'}">${got[c.id] ? '+' + rpShort(got[c.id]) : 'belum ada'}</span></div>`).join('')}</div></div>
    <button class="btn line block" style="margin-top:12px" data-newinc>＋ Tambah kategori pemasukan</button>`;
  root.querySelectorAll('[data-c]').forEach(r => r.onclick = () => editCategory(store.data.categories.find(c => c.id === r.dataset.c)));
  root.querySelector('[data-new]').onclick = () => editCategory({ type: 'expense', icon: '✨', color: '#9D8DF1', budget: 0, sort: 99 });
  root.querySelector('[data-newinc]').onclick = () => editCategory(newIncome());
}
const newIncome = () => ({ type: 'income', icon: '💵', color: '#57CC99', budget: 0, sort: 99 });
// done(kategori | null): dipakai formulir catat untuk kembali ke isian yang belum disimpan, juga saat batal
function editCategory(c, done) {
  c = { ...c }; const inc = c.type === 'income';
  const ICONS = inc ? ['💵', '💼', '🏪', '🎁', '💰', '💻', '📱', '🛍️', '📦', '🏠', '🚗', '🤝', '🎉', '📈', '🌾', '🍜', '✂️', '🎓', '🤲', '✨']
    : ['🍜', '☕', '🛒', '🛵', '⛽', '💡', '📱', '💊', '👗', '💄', '🎬', '🎒', '👶', '🐱', '🏠', '🎁', '✈️', '🤲', '💰', '📦', '✨'];
  sheet(`<h2>${c.id ? 'Ubah kategori' : inc ? 'Kategori pemasukan baru' : 'Kategori baru'}</h2>
    <label class="f">Nama</label><input class="input" id="n" value="${esc(c.name || '')}" maxlength="40" ${inc ? 'placeholder="mis. Freelance, Uang kos, THR"' : ''} />
    <label class="f">Ikon</label><div class="chips" style="flex-wrap:wrap">${ICONS.map(i => `<button class="chip ${i === c.icon ? 'on' : ''}" data-i="${i}">${i}</button>`).join('')}</div>
    ${inc ? '' : `<label class="f">Budget per bulan (Rp)</label><input class="input" id="b" inputmode="numeric" value="${c.budget || ''}" placeholder="0 = tanpa batas" />`}
    <button class="btn block" id="s" style="margin-top:16px">Simpan</button>
    ${done ? '<button class="btn line block" id="x" style="margin-top:8px">Batal</button>' : ''}
    ${c.id ? `<button class="btn line block" id="d" style="margin-top:8px">Hapus kategori</button>` : ''}`, (el, close) => {
    const bud = el.querySelector('#b'); if (bud) moneyInput(bud);
    if (done) { const back = () => { close(); done(null); }; el.querySelector('#x').onclick = back; document.querySelector('#sheet-root .sheet-bg').onclick = back; }
    el.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { c.icon = b.dataset.i; el.querySelectorAll('[data-i]').forEach(x => x.classList.toggle('on', x === b)); });
    el.querySelector('#s').onclick = async () => { const n = el.querySelector('#n'), name = n.value.trim(); if (!name) { n.focus(); return toast('Isi nama kategorinya dulu ya'); }
      if (inc && myCategories('income').some(x => x.id !== c.id && x.name.toLowerCase() === name.toLowerCase())) return toast('Kategori itu sudah ada');
      const btn = el.querySelector('#s'); btn.disabled = true;
      try { const saved = await store.save('categories', { ...c, name, budget: bud ? parseRp(bud.value) : 0 }); close(); toast('Kategori disimpan'); done?.(saved); }
      catch (e) { toast('Gagal menyimpan: ' + (e.message || e)); btn.disabled = false; } };
    el.querySelector('#d')?.addEventListener('click', async () => { close(); if (!(await confirmSheet('Hapus kategori ini? Transaksinya tetap ada dan masuk ke Lainnya.'))) return; await store.remove('categories', c.id); toast('Kategori dihapus'); });
  });
}

/* ---------- Target tabungan ---------- */
export function renderGoals(root) {
  topbar('Target Tabungan', { back: true });
  if (store.fiturTerkunci('target')) { root.innerHTML = kunciHTML('target'); return bindPlans(root); }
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
    <div class="grid2" style="margin-top:8px"><button class="btn line" data-edit>Ubah</button>${store.mode !== 'cloud' || g.owner_id === store.user.id ? '<button class="btn line" data-del>Hapus</button>' : ''}</div>`, (el, close) => {
    moneyInput(el.querySelector('#a'));
    const upd = async sign => { const v = parseRp(el.querySelector('#a').value); if (!v) return; const now = store.data.goals.find(x => x.id === g.id) || g; const s = store.save('goals', { ...now, saved: Math.max(0, +now.saved + sign * v) }); close(); await s;
      toast(sign > 0 ? 'Setoran tercatat 🎉' : 'Saldo target dikurangi'); };
    el.querySelector('[data-plus]').onclick = () => upd(1); el.querySelector('[data-min]').onclick = () => upd(-1);
    el.querySelector('[data-edit]').onclick = () => { close(); editGoal({ ...g }); };
    el.querySelector('[data-del]')?.addEventListener('click', async () => { close(); if (await confirmSheet('Hapus target ini?')) await store.remove('goals', g.id); });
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
  const bal = id => all.filter(t => t.wallet_id === id).reduce((s, t) => s + sign(t) * t.amount, 0);
  root.innerHTML = `<div class="card"><div class="list">${store.data.wallets.map(w => `<div class="item" data-w="${w.id}"><div class="ico">${w.icon}</div>
      <div class="grow"><b>${esc(w.name)}</b><div class="small muted">${w.type === 'shared' ? '💑 Bersama pasangan' : '🔒 Pribadi'}</div></div><b>${rp(bal(w.id))}</b></div>`).join('')}</div></div>
    <p class="small muted center" style="margin:10px 4px 0">${store.data.wallets.some(w => bal(w.id) < 0) ? 'Saldo minus? Biasanya karena uang awal belum dicatat. Ketuk dompetnya, lalu isi saldo sekarang.' : 'Saldo tidak sesuai? Ketuk dompetnya, lalu isi saldo sekarang.'}</p>
    ${store.data.wallets.length > 1 ? `<button class="btn block" style="margin-top:12px" data-transfer>⇄ Transfer antar dompet</button>` : ''}
    <button class="btn line block" style="margin-top:12px" data-new>＋ Tambah dompet pribadi</button>
    ${!store.household ? `<div class="card tint" style="margin-top:14px"><b>💑 Mau berbagi dompet dengan pasangan?</b><p class="small muted">Hubungkan akun dengan suami/istri agar pengeluaran bersama tercatat real-time di dua HP.</p><a class="btn sm" href="#/pasangan">Hubungkan pasangan</a></div>` : ''}`;
  root.querySelectorAll('[data-w]').forEach(r => r.onclick = () => editWallet(store.data.wallets.find(w => w.id === r.dataset.w)));
  root.querySelector('[data-new]').onclick = () => editWallet({ icon: '💳', type: 'personal' });
  root.querySelector('[data-transfer]')?.addEventListener('click', () => openTransferForm());
}
// Samakan saldo dompet dengan uang yang benar-benar ada: selisihnya disimpan sebagai satu baris "Saldo awal" per dompet.
async function setBalance(walletId, target) {
  const old = store.data.transactions.find(t => t.wallet_id === walletId && isOpening(t));
  const diff = openingFor(walletId, target);
  if (!diff) { if (old) await store.remove('transactions', old.id); return; }
  await store.save('transactions', { ...(old || { date: todayISO(), category_id: null, note: '' }), type: diff > 0 ? 'transfer_in' : 'transfer_out', amount: Math.abs(diff), wallet_id: walletId, merchant: 'Saldo awal', items: { opening: true } });
}
function editWallet(w) {
  w = { ...w };
  const IC = ['👛', '💳', '🏦', '📱', '💵', '🪙', '🏪'];
  const canEdit = store.mode !== 'cloud' || w.owner_id === store.user?.id || !w.id;
  const now = w.id ? walletsTotal(w.id) : 0;
  sheet(`<h2>${w.id ? 'Ubah dompet' : 'Dompet baru'}</h2>
    <label class="f">Nama</label><input class="input" id="n" value="${esc(w.name || '')}" placeholder="mis. BCA, GoPay, Tunai" ${canEdit ? '' : 'disabled'} />
    <label class="f">Ikon</label><div class="chips">${IC.map(i => `<button class="chip ${i === w.icon ? 'on' : ''}" data-i="${i}">${i}</button>`).join('')}</div>
    ${canEdit ? `<label class="f">${w.id ? 'Saldo sekarang (Rp)' : 'Saldo awal (Rp)'}</label><input class="input" id="b" inputmode="numeric" placeholder="${now < 0 ? 'mis. 3.000.000' : '0'}"/>
      <p class="small muted" style="margin:6px 0 0">${now < 0 ? `Tercatat sekarang <b>${rp(now)}</b>. ` : ''}Isi sesuai uang yang benar-benar ada. Tidak dihitung sebagai pemasukan.</p>` : ''}
    ${canEdit ? `<button class="btn block" id="s" style="margin-top:16px">Simpan</button>${w.id && store.data.wallets.length > 1 ? `<button class="btn line block" id="d" style="margin-top:8px">Hapus dompet</button>` : ''}` : '<p class="small muted">Dompet ini milik pasangan.</p>'}`, (el, close) => {
    el.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { w.icon = b.dataset.i; el.querySelectorAll('[data-i]').forEach(x => x.classList.toggle('on', x === b)); });
    const b = el.querySelector('#b'); let changed = false;
    if (b) { const fmt = () => { const d = b.value.replace(/\D/g, ''); b.value = d ? (+d).toLocaleString('id-ID') : ''; };
      if (w.id && now >= 0) { b.value = String(Math.round(now)); fmt(); }
      b.addEventListener('input', () => { changed = true; fmt(); }); }
    el.querySelector('#s')?.addEventListener('click', async e => {
      const name = el.querySelector('#n').value.trim(); if (!name) { el.querySelector('#n').focus(); return toast('Isi nama dompetnya dulu ya'); }
      const btn = e.currentTarget; btn.disabled = true; btn.textContent = 'Menyimpan…';
      try {
        const saved = await store.save('wallets', { ...w, name }); w.id = saved.id; w.created_at = saved.created_at;
        if (changed && b.value) await setBalance(saved.id, parseRp(b.value));
        close(); toast('Dompet disimpan');
      } catch (err) { toast('Gagal menyimpan: ' + (err.message || err)); btn.disabled = false; btn.textContent = 'Simpan'; }
    });
    el.querySelector('#d')?.addEventListener('click', async () => { close();
      if (store.data.transactions.some(t => t.wallet_id === w.id && !isOpening(t))) return toast('Dompet masih punya transaksi');
      if (await confirmSheet('Hapus dompet ini?')) { for (const t of store.data.transactions.filter(t => t.wallet_id === w.id)) await store.remove('transactions', t.id); await store.remove('wallets', w.id); } });
  });
}

/* ---------- Transaksi rutin ---------- */
export function renderRecurring(root) {
  topbar('Transaksi rutin', { back: true });
  if (store.fiturTerkunci('rutin')) { root.innerHTML = kunciHTML('rutin'); return bindPlans(root); }
  const list = recurringRules();
  root.innerHTML = `<div class="card tint small">🔁 Pengeluaran atau pemasukan yang selalu sama (sedekah subuh, uang jajan anak, cicilan, gaji) cukup diatur sekali. Tertata mencatatnya otomatis sesuai jadwal setiap kali aplikasi dibuka.</div>
    <div class="card"><div class="list">${list.map(r => { const c = catById(r.category_id); const w = walletById(r.wallet_id);
      return `<div class="item" data-r="${r.id}" style="${r.active === false ? 'opacity:.5' : ''}"><div class="ico" style="background:${c.color}22">${c.icon}</div>
        <div class="grow"><b>${esc(r.name)}</b><div class="small muted">${describeRule(r)} · ${w ? esc(w.icon + ' ' + w.name) : 'dompet dihapus'}${r.active === false ? ' · dijeda' : ''}</div></div>
        <div class="amt ${r.type === 'income' ? 'in' : 'out'}">${r.type === 'income' ? '+' : '−'}${rpShort(r.amount)}</div></div>`; }).join('') || '<p class="small muted" style="margin:6px 2px">Belum ada transaksi rutin.</p>'}</div></div>
    <button class="btn block" data-new style="margin-top:12px">＋ Tambah transaksi rutin</button>`;
  root.querySelectorAll('[data-r]').forEach(x => x.onclick = () => editRule({ ...list.find(r => r.id === x.dataset.r) }, () => renderRecurring(root)));
  root.querySelector('[data-new]').onclick = () => editRule(null, () => renderRecurring(root));
}
function editRule(r, done) {
  const isNew = !r;
  const mainW = [...store.data.wallets].sort((a, b) => walletsTotal(b.id) - walletsTotal(a.id))[0];
  r = r || { id: uid(), type: 'expense', amount: 0, name: '', category_id: null, wallet_id: mainW?.id, freq: 'daily', dow: 5, dom: 1, start: todayISO(), active: true };
  const draw = (el, close) => {
    const cats = myCategories(r.type); if (!cats.find(c => c.id === r.category_id)) r.category_id = (cats.find(c => /sedekah/i.test(c.name)) && r.type === 'expense' && isNew ? cats.find(c => /sedekah/i.test(c.name)) : cats[0])?.id;
    el.innerHTML = `<div class="grab"></div><h2>${isNew ? 'Transaksi rutin baru' : 'Ubah transaksi rutin'}</h2>
      <div class="seg" style="margin-top:12px"><button data-ty="expense" class="${r.type === 'expense' ? 'on' : ''}">Pengeluaran</button><button data-ty="income" class="${r.type === 'income' ? 'on' : ''}">Pemasukan</button></div>
      <label class="f">Nama</label><input class="input" id="nm" value="${esc(r.name)}" placeholder="${r.type === 'income' ? 'mis. Gaji bulanan' : 'mis. Sedekah subuh'}" maxlength="40"/>
      <label class="f">Jumlah (Rp)</label><input class="input big" id="amt" inputmode="numeric" value="${r.amount || ''}" placeholder="0"/>
      <label class="f">Kategori</label><div class="chips" style="flex-wrap:wrap">${cats.map(c => `<button class="chip ${c.id === r.category_id ? 'on' : ''}" data-c="${c.id}">${c.icon} ${esc(c.name)}</button>`).join('')}${r.type === 'income' ? '<button class="chip" data-newcat>＋ Kategori baru</button>' : ''}</div>
      <label class="f">Dompet</label><select class="input" id="wl">${store.data.wallets.map(w => `<option value="${w.id}" ${w.id === r.wallet_id ? 'selected' : ''}>${w.icon} ${esc(w.name)}</option>`).join('')}</select>
      <label class="f">Jadwal</label><div class="chips">${Object.entries(RFREQ).map(([k, l]) => `<button class="chip ${r.freq === k ? 'on' : ''}" data-f="${k}">${l}</button>`).join('')}</div>
      ${r.freq === 'weekly' ? `<div class="chips" style="margin-top:8px;flex-wrap:wrap">${['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'].map((h, i) => `<button class="chip ${r.dow === i ? 'on' : ''}" data-dow="${i}">${h}</button>`).join('')}</div>` : ''}
      ${r.freq === 'monthly' ? `<div class="row" style="margin-top:8px;gap:8px"><span class="small muted">Tanggal</span><input class="input" id="dom" inputmode="numeric" value="${r.dom || 1}" style="width:80px"/><span class="small muted">tiap bulan</span></div>` : ''}
      <label class="f">Mulai dicatat tanggal</label><input class="input" type="date" id="st" value="${r.start}"/>
      ${!isNew ? `<label class="row" style="margin-top:14px"><span class="grow"><b>Aktif</b><div class="small muted">Matikan untuk menjeda sementara</div></span><span class="toggle"><input type="checkbox" id="ac" ${r.active !== false ? 'checked' : ''}/><span></span></span></label>` : ''}
      <button class="btn block" id="save" style="margin-top:16px">Simpan</button>${!isNew ? `<button class="btn line block" id="del" style="margin-top:8px">Hapus aturan</button>` : ''}`;
    const amt = el.querySelector('#amt'); moneyInput(amt);
    const sync = () => { r.name = el.querySelector('#nm').value.trim(); r.amount = parseRp(amt.value); r.wallet_id = el.querySelector('#wl').value; r.start = el.querySelector('#st').value || todayISO();
      const dm = el.querySelector('#dom'); if (dm) r.dom = Math.max(1, Math.min(31, parseInt(dm.value) || 1)); const ac = el.querySelector('#ac'); if (ac) r.active = ac.checked; };
    el.querySelectorAll('[data-ty]').forEach(b => b.onclick = () => { sync(); r.type = b.dataset.ty; r.category_id = null; draw(el, close); });
    el.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { sync(); r.category_id = b.dataset.c; draw(el, close); });
    el.querySelector('[data-newcat]')?.addEventListener('click', () => { sync(); close(); editCategory(newIncome(), c => { if (c) r.category_id = c.id; sheet('', draw); }); });
    el.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { sync(); r.freq = b.dataset.f; draw(el, close); });
    el.querySelectorAll('[data-dow]').forEach(b => b.onclick = () => { sync(); r.dow = +b.dataset.dow; draw(el, close); });
    el.querySelector('#save').onclick = async () => { sync();
      if (!r.name) return el.querySelector('#nm').focus(); if (!r.amount) { amt.focus(); return toast('Isi jumlahnya dulu ya'); }
      const list = recurringRules().filter(x => x.id !== r.id); list.push(r); close();
      const { saveRules, runRecurring } = await import('../recurring.js'); await saveRules(list);
      const n = await runRecurring(); toast(n ? `Tersimpan, ${n} transaksi tercatat otomatis 🔁` : 'Transaksi rutin tersimpan 🔁'); done(); };
    el.querySelector('#del')?.addEventListener('click', async () => { close(); if (!(await confirmSheet('Hapus aturan ini? Transaksi yang sudah tercatat tidak ikut terhapus.'))) return;
      const { saveRules } = await import('../recurring.js'); await saveRules(recurringRules().filter(x => x.id !== r.id)); done(); });
  };
  sheet('', draw);
}

/* ---------- Tanggal mulai periode (tanggal gajian) ---------- */
function editPeriod(done) {
  let S = periodStartDay();
  sheet('', (el, close) => {
    const draw = () => { el.innerHTML = `<div class="grab"></div><h2>Periode keuangan</h2>
      <p class="small muted" style="margin:4px 0 10px">Kalau gajian bukan tanggal 1, pilih tanggal gajianmu. Semua hitungan Keuangan (sisa, budget, grafik, analisis) mengikuti periode ini.</p>
      <label class="f">Periode dimulai setiap tanggal</label>
      <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:6px">${Array.from({ length: 28 }, (_, i) => i + 1).map(d => `<button class="chip ${d === S ? 'on' : ''}" data-d="${d}" style="justify-content:center">${d}</button>`).join('')}</div>
      <div class="card tint small" style="margin-top:12px">Contoh: ${S === 1 ? '1 – akhir bulan (kalender biasa)' : `tanggal ${S} sampai ${S - 1} bulan berikutnya, mis. ${S} Nov – ${S - 1} Des`}</div>
      <button class="btn block" id="ok" style="margin-top:14px">Simpan</button>`;
      el.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { S = +b.dataset.d; draw(); });
      el.querySelector('#ok').onclick = async () => { const { savePset } = await import('../planner.js'); close(); await savePset({ period_start: S }); toast(S === 1 ? 'Periode kembali ke tanggal 1' : `Periode keuangan mulai tanggal ${S} 🗓`); done(); }; };
    draw();
  });
}
