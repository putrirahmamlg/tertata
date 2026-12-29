import { store } from '../store.js';
import { CONFIG } from '../config.js';
import { esc, rp, rpShort, greet, longToday, topbar } from '../ui.js';
import { summary, budgets, txOf, thisMonth, walletsTotal } from '../calc.js';
import { accessCard } from '../paywall.js';
import { txRow } from './finance.js';
import { getPage as getPlan, savePage as savePlan, dayKey, upcomingYearly, onThisDay, DIARY_TAGS, diaryEntries, questionFor, letters } from '../planner.js';
import { todayISO } from '../ui.js';
import { getLog, sholatDone, streak, jadwalHariIni, nextPrayer, fmtMins, settings as ibSettings, SHOLAT, SURAH } from '../ibadah.js';

export const WIDGETS = {
  ringkasan: '💰 Ringkasan keuangan', ibadah: '🕌 Ibadah hari ini', planner: '📒 To-do hari ini', diary: '📖 Jurnal & momen', aksi: '⚡ Aksi cepat', pasangan: '💑 Kartu pasangan', budget: '🎯 Peringatan budget',
  target: '🏦 Target tabungan', terbaru: '🧾 Transaksi terbaru', menu: '🧩 Menu lainnya',
};
export const DEFAULT_WIDGETS = Object.keys(WIDGETS).map(k => ({ k, on: true }));

// Kabar fitur baru di atas beranda. Baru muncul setelah pembeliannya terbuka di server. Hilang setelah ditutup, setelah fiturnya dibuka, atau lewat tanggal akhir.
const KABAR = 'kabar-dokumen', sudahBaca = () => { try { return !!localStorage.getItem(KABAR); } catch { return true; } };
const tandaiBaca = () => { try { localStorage.setItem(KABAR, '1'); } catch {} };
const kabarCard = () => sudahBaca() || todayISO() > '2027-01-31' || !store.bisaBeliTambahan() || store.dokumenTerbuka() ? '' : `<div class="card tint" data-kabar style="margin-bottom:14px">
  <div class="row" style="align-items:flex-start"><div style="font-size:1.8rem">🗂️</div><div class="grow"><b>Baru: Dokumen Penting</b><p class="small muted" style="margin:4px 0 0">Foto KTP, KK, ijazah, atau BPKB sekali saja. Pas dibutuhkan, tinggal buka Tertata. ${CONFIG.PRICE_DOKUMEN}, sekali bayar, terbuka selamanya.</p></div>
    <button class="btn sm ghost" data-kabar-x aria-label="Tutup kabar">✕</button></div>
  <a class="btn sm block" style="margin-top:10px" href="#/dokumen" data-kabar-go>Lihat Dokumen Penting</a></div>`;

export function renderHome(root) {
  const p = store.profile || {};
  topbar(`<span class="small muted" style="display:block;font-family:var(--font);font-weight:500;font-size:.8rem">${longToday()}</span>${greet()}, ${esc(p.name || 'kamu')} ${store.isPremium() ? '✨' : ''}`,
    { right: `<a href="#/tema" class="btn sm ghost" aria-label="Tema">🎨</a><a href="#/pengaturan" class="btn sm ghost" aria-label="Pengaturan">⚙️</a>` });
  const s = summary(thisMonth());
  const W = {
    ringkasan: () => `<div class="hero"><div class="sub">Sisa uang bulan ini</div><div class="big">${rp(s.net)}</div>
      <div class="stats"><div><span class="small">Masuk</span><b>${rp(s.inc)}</b></div><div><span class="small">Keluar</span><b>${rp(s.exp)}</b></div></div>
      <a href="#/dompet" class="sub" style="display:block;margin-top:10px;color:inherit;text-decoration:none">👛 Total saldo semua dompet: <b>${rp(walletsTotal())}</b> · termasuk sisa bulan lalu ›</a></div>`,
    aksi: () => `<div class="grid2" style="grid-template-columns:repeat(4,1fr);gap:8px;margin-top:14px">
      ${[['#/scan', '📷', 'Scan'], ['#/keuangan', '➕', 'Catat'], ['#/budget', '🎯', 'Budget'], ['#/target', '🏦', 'Target']].map(([h, i, l]) =>
        `<a href="${h}" class="tile center" style="padding:10px 4px"><div style="font-size:1.4rem">${i}</div><div class="small">${l}</div></a>`).join('')}</div>`,
    pasangan: () => store.household ? (() => { const shared = txOf({ month: thisMonth() }).filter(t => t.household_id);
        const me = shared.filter(t => t.owner_id === store.user.id && t.type === 'expense').reduce((a, t) => a + +t.amount, 0);
        const pa = shared.filter(t => t.owner_id !== store.user.id && t.type === 'expense').reduce((a, t) => a + +t.amount, 0);
        return `<div class="section-title"><h2>💑 Keuangan bersama</h2><a href="#/pasangan">Kelola</a></div><div class="card">
          <div class="row between small"><span>Kamu: <b>${rpShort(me)}</b></span><span>${esc(store.partner?.name || 'Pasangan')}: <b>${rpShort(pa)}</b></span></div>
          <div class="progress" style="margin-top:8px;background:var(--accent2)"><i style="width:${me + pa ? (me / (me + pa)) * 100 : 50}%"></i></div>
          <p class="small muted" style="margin:8px 0 0">Total pengeluaran bersama bulan ini ${rp(me + pa)}</p></div>`; })()
      : `<div class="card tint" style="margin-top:14px"><div class="row"><div style="font-size:1.8rem">💑</div><div class="grow"><b>Kelola uang berdua</b><div class="small muted">Hubungkan dengan suami/istri, pengeluaran tercatat real-time di dua HP.</div></div></div>
          <a class="btn sm block" style="margin-top:10px" href="#/pasangan">Hubungkan pasangan</a></div>`,
    budget: () => { const b = budgets().filter(x => x.pct >= 0.7).slice(0, 3); if (!b.length) return '';
      return `<div class="section-title"><h2>Budget perlu perhatian</h2><a href="#/budget">Semua</a></div><div class="card">${b.map(x => `
        <div style="margin:6px 0 12px"><div class="row between small"><span>${x.c.icon} ${esc(x.c.name)}</span><span class="${x.pct >= 1 ? 'amt out' : 'muted'}">${Math.round(x.pct * 100)}%</span></div>
        <div class="progress ${x.pct >= 1 ? 'over' : x.pct >= 0.8 ? 'warn' : ''}" style="margin-top:6px"><i style="width:${Math.min(100, x.pct * 100)}%"></i></div></div>`).join('')}</div>`; },
    target: () => { if (store.fiturTerkunci('target')) return ''; const g = store.data.goals.slice(0, 2); if (!g.length) return '';
      return `<div class="section-title"><h2>Target tabungan</h2><a href="#/target">Semua</a></div>${g.map(x => `<div class="card"><div class="row between"><b>${x.icon} ${esc(x.name)}</b><span class="small">${Math.round(Math.min(1, x.saved / x.target) * 100)}%</span></div>
        <div class="progress" style="margin-top:8px"><i style="width:${Math.min(100, (x.saved / x.target) * 100)}%"></i></div></div>`).join('')}`; },
    terbaru: () => { const l = txOf({}).slice(0, 5);
      return `<div class="section-title"><h2>Transaksi terbaru</h2><a href="#/keuangan">Semua</a></div><div class="card">${l.length ? `<div class="list">${l.map(txRow).join('')}</div>` : `<div class="empty"><div class="e">🧾</div><p>Belum ada catatan. ${store.fiturTerkunci('scan') ? 'Ketuk ➕ Catat untuk mencatat belanja pertamamu.' : 'Ketuk tombol 📷 untuk scan nota pertamamu.'}</p></div>`}</div>`; },
    ibadah: () => { const l = getLog(); const n = sholatDone(l);
      return `<a href="#/ibadah" class="card row" style="margin-top:14px;text-decoration:none;color:inherit"><div class="ico">🕌</div>
        <div class="grow"><b id="np">${ibSettings().loc ? 'Memuat jadwal…' : 'Atur lokasi jadwal sholat'}</b><div class="small muted">Sholat ${n}/5 hari ini · 🔥 ${streak()} hari</div></div>
        <div class="row" style="gap:3px">${SHOLAT.map(([k]) => `<i style="width:8px;height:22px;border-radius:4px;background:var(--accent);opacity:${l.sholat?.[k] ? 1 : .18}"></i>`).join('')}</div></a>
      <a href="${ibSettings().quran_mark ? `#/quran/surah/${ibSettings().quran_mark.s}/${ibSettings().quran_mark.a}` : '#/quran'}" class="card row" style="margin-top:10px;text-decoration:none;color:inherit"><div class="ico">📖</div>
        <div class="grow"><b>${ibSettings().quran_mark ? 'Lanjut baca Al-Qur\'an' : 'Baca Al-Qur\'an'}</b><div class="small muted">${ibSettings().quran_mark ? `${SURAH[ibSettings().quran_mark.s - 1]} : ${ibSettings().quran_mark.a} · ` : ''}Tilawah hari ini ${l.tilawah || 0} hlm</div></div><span class="muted">›</span></a>`; },
    planner: () => { if (store.fiturTerkunci('planner')) return ''; const pg = getPlan(dayKey(todayISO())); const open = pg.tasks.map((t, i) => ({ ...t, i })).filter(t => !t.done).slice(0, 4);
      return `<div class="section-title"><h2>To-do hari ini</h2><a href="#/planner">Planner</a></div><div class="card">${open.length ? open.map(t => `<div class="task"><button class="ck" data-hck="${t.i}"></button><div class="grow tx">${t.time ? `<b class="small" style="color:var(--accent)">${t.time}</b> ` : ''}${esc(t.t)}</div></div>`).join('')
        : `<p class="small muted" style="margin:0">${pg.tasks.length ? 'Semua tugas hari ini beres 🎉' : 'Belum ada to-do. <a href="#/planner">Tulis rencanamu</a>'}</p>`}</div>`; },
    diary: () => { if (store.fiturTerkunci('planner')) return ''; const t = todayISO(), up = upcomingYearly(14); const otd = onThisDay();
      const surat = letters().find(l => l.meta.buka <= t && !l.meta.dibaca), sudah = diaryEntries().some(e => e.kind === 'diary' && e.date === t);
      const ke = `href="#/planner" onclick="sessionStorage.setItem('ptab','diary')"`;
      return `<div class="section-title"><h2>📖 Jurnal</h2><a ${ke}>Buka jurnal</a></div>
        ${surat ? `<a class="card row" href="#/planner/surat/${surat.key.slice(6)}" style="text-decoration:none;color:inherit"><div class="ico">💌</div><div class="grow"><b>Suratmu sudah boleh dibuka</b><div class="small muted">Dari kamu untuk kamu</div></div><span class="muted">›</span></a>` : ''}
        ${sudah ? '' : `<a class="card row" ${ke} style="text-decoration:none;color:inherit"><div class="grow"><div class="small muted">Pertanyaan hari ini</div><b>${questionFor(t)}</b></div><span class="btn sm">Tulis</span></a>`}
        ${up.length || otd.length ? '<div class="card">' : ''}${up.map(x => `<div class="row between small" style="padding:4px 0"><span>${DIARY_TAGS[x.p.meta?.tag]?.[0] || '✨'} ${esc(x.p.title || 'Momen')}</span><b>${x.left === 0 ? 'Hari ini 🎉' : x.left === 1 ? 'Besok' : x.left + ' hari lagi'}</b></div>`).join('')}
        ${otd.map(e => `<div class="small" style="padding:4px 0">🕰️ <b>${e.date.slice(0, 4)}</b> · ${esc(e.title || (e.notes || '').slice(0, 50))}</div>`).join('')}${up.length || otd.length ? '</div>' : ''}`; },
    menu: () => `<div class="section-title"><h2>Menu lainnya</h2></div><div class="grid2">
      <a class="tile" href="#/ibadah"><div class="ico">🕌</div><b>Ibadah</b><div class="small muted">Sholat, tilawah, puasa, dzikir</div></a>
      <a class="tile" href="#/planner"><div class="ico">📒</div><b>Planner</b><div class="small muted">Harian, mingguan, buku catatan</div></a>
      <a class="tile row" href="#/dokumen" style="grid-column:1/-1;display:flex"><div class="ico" style="margin:0">🗂️</div><div class="grow"><b>Dokumen penting</b><div class="small muted">KTP, KK, ijazah, sertifikat</div></div><span class="muted">›</span></a></div>`,
  };
  const order = p.home_widgets?.length ? [...p.home_widgets, ...DEFAULT_WIDGETS.filter(d => !p.home_widgets.some(w => w.k === d.k))] : DEFAULT_WIDGETS;
  root.innerHTML = accessCard() + kabarCard() + order.filter(w => w.on && W[w.k]).map(w => W[w.k]()).join('') +
    `<p class="center" style="margin-top:22px"><a class="small" href="#/widget">✏️ Atur tampilan beranda</a></p>`;
  root.querySelector('[data-kabar-x]')?.addEventListener('click', () => { tandaiBaca(); root.querySelector('[data-kabar]').remove(); });
  root.querySelector('[data-kabar-go]')?.addEventListener('click', tandaiBaca);
  root.querySelectorAll('[data-hck]').forEach(b => b.onclick = async () => { const pg = getPlan(dayKey(todayISO())); pg.tasks[+b.dataset.hck].done = true; await savePlan(pg); });
  const np = root.querySelector('#np');
  if (np && ibSettings().loc) jadwalHariIni().then(j => { const n = nextPrayer(j); if (n) np.textContent = `${n.label} ${n.time} · ${fmtMins(n.mins)} lagi`; }).catch(() => (np.textContent = 'Jadwal sholat'));
}
