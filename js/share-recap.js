// Kirim rekap keuangan ke WhatsApp (gratis: dikirim dari WA pengguna sendiri lewat wa.me / menu Bagikan).
import { store } from './store.js';
import { esc, rp, todayISO, toast, sheet } from './ui.js';
import { periodRange, periodLabel, thisMonth, catById, walletById, isTransfer, budgets } from './calc.js';

const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const d0 = iso => new Date(iso + 'T00:00');
const iso = d => { const x = new Date(d); x.setMinutes(x.getMinutes() - x.getTimezoneOffset()); return x.toISOString().slice(0, 10); };
const shortDate = s => { const d = d0(s); return `${d.getDate()} ${BLN[d.getMonth()]}`; };
const addDays = (s, n) => { const d = d0(s); d.setDate(d.getDate() + n); return iso(d); };

function rangeOf(kind) {
  const today = todayISO();
  if (kind === 'week') { const a = addDays(today, -6); return { a, b: addDays(today, 1), label: `${shortDate(a)} – ${shortDate(today)} ${d0(today).getFullYear()}` }; }
  const m = thisMonth(); const [a, b] = periodRange(m);
  return { a, b: today < b ? addDays(today, 1) : b, label: periodLabel(m), month: m };
}

export function buildRecap({ kind = 'week', wallet = 'all', brand = true } = {}) {
  const { a, b, label, month } = rangeOf(kind);
  const list = store.data.transactions.filter(t => !isTransfer(t) && (t.date || '') >= a && (t.date || '') < b && (wallet === 'all' || t.wallet_id === wallet));
  let inc = 0, exp = 0; const byCat = {};
  list.forEach(t => { if (t.type === 'income') inc += +t.amount; else { exp += +t.amount; byCat[t.category_id] = (byCat[t.category_id] || 0) + +t.amount; } });
  const top = Object.entries(byCat).sort((x, y) => y[1] - x[1]).slice(0, 3);
  const days = Math.max(1, Math.round((d0(b) - d0(a)) / 864e5));
  const w = wallet !== 'all' && walletById(wallet);
  const L = [];
  L.push(`📒 *Rekap keuangan ${kind === 'week' ? '7 hari terakhir' : 'bulan ini'}*`);
  L.push(`${label}${w ? ` · ${w.icon} ${w.name}` : ''}`);
  L.push('');
  if (!list.length) L.push('Belum ada transaksi di periode ini.');
  else {
    if (inc) L.push(`💚 Pemasukan: ${rp(inc)}`);
    L.push(`💸 Pengeluaran: ${rp(exp)}`);
    if (inc) L.push(`🧾 Selisih masuk & keluar: ${rp(inc - exp)}`);
    L.push(`📊 Rata-rata: ${rp(exp / days)}/hari`);
    if (top.length) { L.push(''); L.push('*Pengeluaran terbesar:*'); top.forEach(([id, v], i) => { const c = catById(id); L.push(`${i + 1}. ${c.icon} ${c.name}: ${rp(v)}`); }); }
    if (month && wallet === 'all') {
      const warn = budgets(month).filter(x => x.pct >= 0.8).slice(0, 3);
      if (warn.length) { L.push(''); warn.forEach(x => L.push(x.pct >= 1 ? `⚠️ Budget ${x.c.name} sudah terlewati (${Math.round(x.pct * 100)}%)` : `🔔 Budget ${x.c.name} tinggal ${rp(x.c.budget - x.spent)}`)); }
    }
  }
  if (brand) { L.push(''); L.push('_Dicatat rapi dengan Tertata ✨_'); }
  return L.join('\n');
}

export function openShareRecap(defWallet = 'all') {
  const S = { kind: 'week', wallet: defWallet, brand: true };
  const shared = store.data.wallets.find(w => w.type === 'shared');
  sheet('', (el, close) => {
    const draw = () => {
      const text = buildRecap(S);
      el.innerHTML = `<div class="grab"></div><h2>📤 Kirim rekap ke WhatsApp</h2>
        <p class="small muted" style="margin:4px 0 0">Dikirim dari WhatsApp-mu sendiri. Pilih penerimanya nanti: pasangan, grup keluarga, atau chat ke diri sendiri.</p>
        <div class="seg" style="margin-top:12px"><button data-k="week" class="${S.kind === 'week' ? 'on' : ''}">7 hari terakhir</button><button data-k="month" class="${S.kind === 'month' ? 'on' : ''}">Bulan ini</button></div>
        ${store.data.wallets.length > 1 ? `<div class="chips" style="margin-top:10px;flex-wrap:wrap"><button class="chip ${S.wallet === 'all' ? 'on' : ''}" data-w="all">Semua dompet</button>${shared ? `<button class="chip ${S.wallet === shared.id ? 'on' : ''}" data-w="${shared.id}">💑 Dompet Bersama</button>` : ''}${store.data.wallets.filter(w => w.type !== 'shared').map(w => `<button class="chip ${S.wallet === w.id ? 'on' : ''}" data-w="${w.id}">${w.icon} ${esc(w.name)}</button>`).join('')}</div>` : ''}
        <div class="card tint" style="margin-top:12px;white-space:pre-wrap;font-size:.92rem;line-height:1.5">${esc(text).replace(/\*([^*\n]+)\*/g, '<b>$1</b>').replace(/_([^_\n]+)_/g, '<i>$1</i>')}</div>
        <label class="row" style="margin-top:10px"><span class="grow small">Sertakan tanda "Dicatat rapi dengan Tertata"</span><span class="toggle"><input type="checkbox" id="br" ${S.brand ? 'checked' : ''}/><span></span></span></label>
        <a class="btn block" id="wa" href="https://wa.me/?text=${encodeURIComponent(text)}" target="_blank" rel="noopener" style="margin-top:14px;background:#1FAF5A;border-color:#1FAF5A;color:#fff">Kirim lewat WhatsApp</a>
        <div class="grid2" style="margin-top:8px">${navigator.share ? '<button class="btn ghost" id="sh">Bagikan lainnya</button>' : ''}<button class="btn ghost" id="cp" ${navigator.share ? '' : 'style="grid-column:1/-1"'}>Salin teks</button></div>`;
      el.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { S.kind = b.dataset.k; draw(); });
      el.querySelectorAll('[data-w]').forEach(b => b.onclick = () => { S.wallet = b.dataset.w; draw(); });
      el.querySelector('#br').onchange = e => { S.brand = e.target.checked; draw(); };
      el.querySelector('#wa').onclick = () => setTimeout(close, 300);
      el.querySelector('#sh')?.addEventListener('click', async () => { try { await navigator.share({ text }); close(); } catch (e) { /* dibatalkan */ } });
      el.querySelector('#cp').onclick = async () => { try { await navigator.clipboard.writeText(text); toast('Rekap disalin 📋'); } catch { toast('Gagal menyalin, coba tombol WhatsApp'); } };
    };
    draw();
  });
}
