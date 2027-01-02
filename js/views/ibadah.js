import { store } from '../store.js';
import { esc, rp, topbar, sheet, toast, todayISO, fmtDate, fmtDay, monthLabel, haptic } from '../ui.js';
import { SHOLAT, STATUS, SUNNAH, PUASA, QURAN_PAGES, SURAH, DZIKIR, settings, saveSettings, getLog, saveLog, myLogs, partnerLog,
  sholatDone, streak, lastDays, jadwalHariIni, nextPrayer, fmtMins, startReminder, sunnahList, dzikirList, newKey, ibadahScore } from '../ibadah.js';
import { txOf, thisMonth, myCategories, shiftMonth } from '../calc.js';
import { openTxForm } from './finance.js';
import { playSound, ctx as unlockAudio } from '../reminders.js';

const HARI3 = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];

// Hari yang sedang dicatat di halaman Ibadah. null = hari ini. Boleh mundur sampai 6 hari (isi susulan), tidak bisa ke depan.
let iDay = null;
const curDay = () => (iDay && iDay < todayISO() ? iDay : todayISO());
const dayName = iso => { const f = fmtDay(iso); return f === 'Kemarin' ? 'kemarin' : f; };
// setiap kali halaman Ibadah dibuka lagi, kembali ke hari ini
window.addEventListener('hashchange', () => { if (/^#\/ibadah\/?$/.test(location.hash)) iDay = null; });

export function renderIbadah(root, sub) {
  const subs = { tilawah: renderTilawah, puasa: renderPuasa, dzikir: renderDzikir, hafalan: renderHafalan, lokasi: renderLokasi };
  if (subs[sub]) return subs[sub](root);
  return renderMain(root);
}

async function renderMain(root) {
  topbar('Ibadah', { right: `<a class="btn sm ghost" href="#/ibadah/lokasi">📍</a>` });
  const s = settings(); const day = curDay(); const isToday = day === todayISO(); const log = getLog(day); const done = sholatDone(log); const st = streak();
  const sedekah = myCategories('expense').find(c => /sedekah/i.test(c.name));
  const sedekahBulan = sedekah ? txOf({ month: thisMonth() }).filter(t => t.category_id === sedekah.id).reduce((a, t) => a + +t.amount, 0) : 0;
  const pl = partnerLog();
  const week = lastDays(7);
  root.innerHTML = `
    <div class="hero" id="jadwal"><div class="sub">${s.loc ? '📍 ' + esc(s.loc.label || s.loc.city) : 'Jadwal sholat'}</div>
      ${s.loc ? `<div class="loader" style="border-color:rgba(255,255,255,.3);border-top-color:#fff"></div>` : `<div class="big" style="font-size:1.3rem">Atur lokasimu dulu</div>
        <p class="sub">Supaya jadwal sholat sesuai kotamu (standar Kemenag RI).</p><a class="btn sm" style="background:#fff;color:#333" href="#/ibadah/lokasi">Atur lokasi</a>`}</div>
    <div class="section-title"><h2>Sholat ${isToday ? 'hari ini' : esc(dayName(day))}</h2><span class="small muted">${done}/5${isToday ? ` · 🔥 ${st} hari` : ''}</span></div>
    <div class="row between" style="margin:-4px 0 8px"><button class="btn sm ghost" data-day="-1" ${day <= week[0].iso ? 'disabled' : ''}>‹ Hari sebelumnya</button>
      ${isToday ? '<span class="small muted">Lupa mencatat? Isi susulan</span>' : '<button class="btn sm" data-day="0">Kembali ke hari ini</button>'}
      ${isToday ? '<span style="width:34px"></span>' : '<button class="btn sm ghost" data-day="1">›</button>'}</div>
    ${isToday ? '' : `<p class="small muted" style="margin:0 0 8px">Mengisi catatan susulan untuk ${esc(dayName(day))}. Amalan sunnah di bawah juga ikut tanggal ini.</p>`}
    <div class="card"><div class="list">${SHOLAT.map(([k, label]) => { const v = log.sholat?.[k];
      return `<div class="item" data-s="${k}"><div class="ico" style="${v ? 'background:color-mix(in srgb,var(--accent) 20%,var(--surface))' : ''}">${v ? STATUS[v][0] : '○'}</div>
        <div class="grow"><b>${label}</b><div class="small muted" data-t="${k}">${v ? STATUS[v][1] : 'Belum dicatat'}</div></div><span class="muted small" data-time="${k}"></span></div>`; }).join('')}</div></div>
    <div class="section-title"><h2>Amalan sunnah${isToday ? '' : ` <span class="small muted" style="font-weight:400">· ${esc(dayName(day))}</span>`}</h2><a href="#" data-atur-sunnah>Atur</a></div>
    <div class="chips" style="flex-wrap:wrap">${sunnahList().map(x => `<button class="chip ${log.sunnah?.[x.k] ? 'on' : ''}" data-su="${x.k}">${esc(x.l)}</button>`).join('') || '<span class="small muted">Belum ada amalan. Ketuk "Atur" untuk menambah.</span>'}</div>
    <div class="section-title"><h2>7 hari terakhir</h2><span class="small muted">${week.reduce((a, x) => a + ibadahScore(x.log).total, 0)} ibadah</span></div>
    <div class="card">${(() => { const sc = week.map(x => ibadahScore(x.log)); const max = Math.max(8, ...sc.map(x => x.total));
      return `<div class="row between" style="align-items:flex-end">${week.map(({ iso, d }, i) => { const v = sc[i]; const H = 84;
        return `<div class="center" data-pick="${iso}" style="flex:1;cursor:pointer;${iso === day && !isToday ? 'background:var(--surface2);border-radius:10px;' : ''}"><div style="height:${H}px;display:flex;flex-direction:column;justify-content:flex-end;align-items:center">
          ${v.sunnah ? `<div style="width:60%;max-width:22px;height:${(v.sunnah / max) * H}px;border-radius:6px 6px 0 0;background:var(--accent2,#8FB9A8)"></div>` : ''}
          <div style="width:60%;max-width:22px;height:${Math.max(v.total ? 0 : 4, (v.wajib / max) * H)}px;border-radius:${v.sunnah ? '0 0 6px 6px' : '6px'};background:var(--accent);opacity:${v.total ? 1 : .15}"></div></div>
          <div class="small ${iso === day ? '' : 'muted'}" style="margin-top:4px;${iso === day ? 'font-weight:700' : ''}">${HARI3[d.getDay()]}</div><div class="small muted">${v.total}</div></div>`; }).join('')}</div>
        <p class="small muted center" style="margin:8px 0 0">Ketuk salah satu hari untuk melihat atau mengisi catatannya</p>
        <div class="row small muted" style="gap:14px;margin-top:10px;justify-content:center"><span><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:var(--accent);vertical-align:-1px"></i> Wajib</span>
          <span><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:var(--accent2,#8FB9A8);vertical-align:-1px"></i> Sunnah (amalan, tilawah, dzikir, puasa)</span></div>`; })()}</div>
    ${store.household && store.partner ? `<div class="card tint" style="margin-top:12px"><div class="row"><div style="font-size:1.6rem">💑</div><div class="grow"><b>${esc(store.partner.name || 'Pasangan')} hari ini</b>
      <div class="small muted">${pl ? `Sholat ${sholatDone(pl)}/5${pl.tilawah ? ` · tilawah ${pl.tilawah} hlm` : ''}${pl.puasa ? ' · puasa' : ''}` : 'Belum ada catatan'}</div></div>
      <button class="btn sm" data-nudge>Ingatkan</button></div></div>` : ''}
    <a class="card row" href="#/quran" style="margin-top:22px;text-decoration:none;color:inherit"><div class="ico">📖</div><div class="grow"><b>Baca Al-Qur'an</b>
      <div class="small muted">${s.quran_mark ? `Lanjutkan ${SURAH[s.quran_mark.s - 1]} : ${s.quran_mark.a}` : 'Mushaf, terjemah Kemenag & murottal'}</div></div><span class="btn sm">${s.quran_mark ? 'Lanjut' : 'Buka'}</span></a>
    <div class="section-title"><h2>Lainnya</h2></div>
    <div class="grid2">
      <a class="tile" href="#/ibadah/tilawah"><div class="ico">📖</div><b>Tilawah</b><div class="small muted">Hal. ${s.page_pos}/${QURAN_PAGES} · hari ini ${log.tilawah || 0} hlm</div></a>
      <a class="tile" href="#/ibadah/puasa"><div class="ico">🌙</div><b>Puasa</b><div class="small muted">${log.puasa ? 'Hari ini: ' + PUASA[log.puasa][1] : s.qadha_debt ? `Hutang qadha ${s.qadha_debt} hari` : 'Catat puasamu'}</div></a>
      <a class="tile" href="#/ibadah/dzikir"><div class="ico">📿</div><b>Dzikir</b><div class="small muted">${Object.values(log.dzikir || {}).reduce((a, b) => a + b, 0)} hitungan hari ini</div></a>
      <a class="tile" href="#/ibadah/hafalan"><div class="ico">🧠</div><b>Hafalan</b><div class="small muted">${Object.values(s.hafalan).filter(v => v === 'hafal').length} surat hafal</div></a></div>
    <div class="card" style="margin-top:12px"><div class="row"><div class="ico">🤲</div><div class="grow"><b>Sedekah bulan ini</b><div class="small muted">${rp(sedekahBulan)} · tercatat juga di Keuangan</div></div>
      <button class="btn sm" data-sedekah>＋ Catat</button></div></div>`;

  const goDay = iso => { iDay = iso >= todayISO() ? null : iso; renderMain(root); };
  root.querySelectorAll('[data-day]').forEach(b => b.onclick = () => { const n = +b.dataset.day; if (!n) return goDay(todayISO());
    const d = new Date(day + 'T00:00'); d.setDate(d.getDate() + n); const iso = new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
    if (iso >= week[0].iso) goDay(iso); });
  root.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => { goDay(b.dataset.pick); root.querySelector('.section-title')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); });
  root.querySelectorAll('[data-s]').forEach(r => r.onclick = () => pickStatus(r.dataset.s, day));
  root.querySelectorAll('[data-su]').forEach(b => b.onclick = async () => { const l = getLog(day); l.sunnah = { ...l.sunnah, [b.dataset.su]: !l.sunnah?.[b.dataset.su] }; await saveLog(l); });
  root.querySelector('[data-atur-sunnah]').onclick = e => { e.preventDefault(); editSunnah(); };
  root.querySelector('[data-sedekah]').onclick = () => openTxForm({ type: 'expense', category_id: sedekah?.id, merchant: 'Sedekah' });
  root.querySelector('[data-nudge]')?.addEventListener('click', () => window.open('https://wa.me/?text=' + encodeURIComponent(`Sayang, sudah sholat belum? 🤍 Yuk catat di ${location.origin + location.pathname}#/ibadah`)));

  if (s.loc) {
    try {
      const j = await jadwalHariIni(); const n = nextPrayer(j);
      const el = root.querySelector('#jadwal'); if (!el) return;
      el.innerHTML = `<div class="row between"><span class="sub">📍 ${esc(s.loc.label || s.loc.city)}</span><span class="sub">${esc(j.today?.hijri || '')}</span></div>
        ${n ? `<div class="sub" style="margin-top:8px">${n.besok ? 'Besok, ' : ''}menuju ${n.label}</div><div class="big">${n.time}</div><div class="sub">${fmtMins(n.mins)} lagi</div>` : ''}
        <div class="row between" style="margin-top:14px;background:rgba(255,255,255,.18);border-radius:calc(var(--radius)*.6);padding:10px 8px">
          ${[['imsak', 'Imsak'], ...SHOLAT].map(([k, l]) => `<div class="center" style="flex:1;${n?.k === k && !n.besok ? 'font-weight:800' : 'opacity:.9'}"><div style="font-size:.68rem">${l}</div><b style="font-size:.85rem">${j.today.times[k]}</b></div>`).join('')}</div>`;
      if (isToday) SHOLAT.forEach(([k]) => { const t = root.querySelector(`[data-time="${k}"]`); if (t) t.textContent = j.today.times[k]; });
    } catch (e) { const el = root.querySelector('#jadwal'); if (el) el.innerHTML = `<div class="sub">📍 ${esc(s.loc.label || s.loc.city)}</div><p>${esc(e.message)}. Periksa koneksi internet.</p>`; }
  }
}

/* ---------- Atur amalan sunnah ---------- */
const SUNNAH_IC = ['🌙', '☀️', '🤲', '✨', '📖', '📗', '🌅', '🌇', '🕌', '💧', '🧕', '💝', '📿', '🌿'];
function editSunnah() {
  let list = sunnahList().map(x => ({ ...x }));
  const draw = (el, close) => {
    el.innerHTML = `<div class="grab"></div><h2>Amalan sunnah</h2><p class="small muted" style="margin:4px 0 10px">Sesuaikan dengan kebiasaanmu. Ubah nama langsung di kolomnya, hapus yang tidak dipakai, atau tambah yang baru.</p>
      <div class="list">${list.map((x, i) => `<div class="item" style="cursor:default;gap:6px"><input class="input grow" data-l="${i}" value="${esc(x.l)}" maxlength="40"/>
        <button class="btn sm ghost" data-up="${i}" aria-label="Naikkan" ${i ? '' : 'disabled'}>↑</button><button class="btn sm ghost" data-del="${i}" aria-label="Hapus">✕</button></div>`).join('') || '<p class="small muted">Daftar kosong.</p>'}</div>
      <label class="f">Tambah amalan</label><div class="chips">${SUNNAH_IC.map((ic, k) => `<button class="chip ${k === 0 ? 'on' : ''}" data-ic="${ic}">${ic}</button>`).join('')}</div>
      <div class="row" style="margin-top:8px"><input class="input grow" id="sn" placeholder="mis. Sholat hajat, Baca Yasin, Puasa Daud" maxlength="36"/><button class="btn" id="sa">＋</button></div>
      <button class="btn block" id="ok" style="margin-top:16px">Simpan</button>
      <button class="btn line block" id="rs" style="margin-top:8px">Kembalikan daftar bawaan</button>`;
    const sync = () => el.querySelectorAll('[data-l]').forEach(inp => { const v = inp.value.trim(); if (v) list[+inp.dataset.l].l = v; });
    let icon = SUNNAH_IC[0];
    el.querySelectorAll('[data-ic]').forEach(b => b.onclick = () => { icon = b.dataset.ic; el.querySelectorAll('[data-ic]').forEach(x => x.classList.toggle('on', x === b)); });
    el.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { sync(); list.splice(+b.dataset.del, 1); draw(el, close); });
    el.querySelectorAll('[data-up]').forEach(b => b.onclick = () => { sync(); const i = +b.dataset.up; [list[i - 1], list[i]] = [list[i], list[i - 1]]; draw(el, close); });
    const add = () => { const n = el.querySelector('#sn').value.trim(); if (n) list.push({ k: newKey('s_'), l: `${icon} ${n}` }); return n; };
    el.querySelector('#sa').onclick = () => { sync(); if (!add()) return el.querySelector('#sn').focus(); draw(el, close); toast('Ditambahkan. Ketuk Simpan kalau sudah selesai'); };
    el.querySelector('#sn').onkeydown = e => { if (e.key === 'Enter') el.querySelector('#sa').click(); };
    el.querySelector('#ok').onclick = async () => { sync(); add(); close(); // nama yang sudah diketik tapi belum ditekan ＋ ikut tersimpan
      await saveSettings({ sunnah_list: list }); toast('Amalan sunnah disimpan 🤍'); };
    el.querySelector('#rs').onclick = async () => { close(); await saveSettings({ sunnah_list: null }); toast('Kembali ke daftar bawaan'); };
  };
  sheet('', draw);
}

export function pickStatus(k, day = todayISO()) {
  const today = day === todayISO();
  const label = SHOLAT.find(s => s[0] === k)[1]; const cur = getLog(day).sholat?.[k];
  sheet(`<h2>Sholat ${label}${today ? '' : ` <span class="small muted" style="font-weight:400">· ${esc(dayName(day))}</span>`}</h2><div class="list" style="margin-top:8px">${Object.entries(STATUS).map(([v, [i, l]]) => `<div class="item" data-v="${v}"><div class="ico">${i}</div><b class="grow">${l}</b>${cur === v ? '✓' : ''}</div>`).join('')}
    ${cur ? `<div class="item" data-v=""><div class="ico">↩️</div><b class="grow">Hapus catatan</b></div>` : ''}</div>`, (el, close) => {
    el.querySelectorAll('[data-v]').forEach(r => r.onclick = async () => { close(); const l = getLog(day); l.sholat = { ...l.sholat, [k]: r.dataset.v || null }; await saveLog(l);
      if (sholatDone(l) === 5) toast(today ? 'MasyaAllah, 5 waktu lengkap hari ini 🤍' : `Catatan ${dayName(day)} lengkap 5 waktu 🤍`); else if (!today) toast(`Tersimpan untuk ${dayName(day)}`); });
  });
}

/* ---------- Lokasi ---------- */
function renderLokasi(root) {
  topbar('Lokasi & Pengingat', { back: true });
  const s = settings();
  root.innerHTML = `<div class="card"><b>📍 Lokasi jadwal sholat</b><p class="small muted">Sekarang: ${s.loc ? esc(s.loc.label || s.loc.city) : 'belum diatur'} · metode Kemenag RI</p>
      <button class="btn block" data-gps>Gunakan lokasi HP</button>
      <label class="f">atau ketik nama kota</label><div class="row"><input class="input grow" id="city" placeholder="mis. Malang" value="${esc(s.loc?.city || '')}"/><button class="btn" data-city>Simpan</button></div></div>
    <a class="card row" href="#/pengingat" style="text-decoration:none;color:inherit"><div class="ico">🔔</div><div class="grow"><b>Pengingat & bunyi</b><div class="small muted">${s.notif ? 'Pengingat sholat aktif' : 'Pengingat sholat belum aktif'} · atur bunyi & pengingat to-do</div></div><span class="muted">›</span></a>`;
  root.querySelector('[data-gps]').onclick = () => {
    if (!navigator.geolocation) return toast('HP tidak mendukung lokasi');
    toast('Mengambil lokasi…');
    navigator.geolocation.getCurrentPosition(async p => { await saveSettings({ loc: { lat: +p.coords.latitude.toFixed(4), lng: +p.coords.longitude.toFixed(4), label: 'Lokasi saat ini' } }); toast('Lokasi disimpan'); location.hash = '#/ibadah'; },
      () => toast('Izin lokasi ditolak, ketik nama kota saja'), { timeout: 15000 });
  };
  root.querySelector('[data-city]').onclick = async () => { const c = root.querySelector('#city').value.trim(); if (!c) return;
    await saveSettings({ loc: { city: c, label: c } }); toast('Lokasi disimpan'); location.hash = '#/ibadah'; };

}

/* ---------- Tilawah ---------- */
function renderTilawah(root) {
  topbar('Tilawah & Khatam', { back: true });
  const s = settings(); const log = getLog();
  const pos = s.page_pos || 0; const juz = Math.min(30, Math.floor(Math.max(0, pos - 2) / 20) + 1);
  const start = s.khatam_start || todayISO(); const elapsed = Math.max(0, Math.round((new Date(todayISO()) - new Date(start)) / 864e5));
  const daysLeft = Math.max(1, s.khatam_days - elapsed); const perDay = Math.ceil((QURAN_PAGES - pos) / daysLeft);
  const week = lastDays(7); const total7 = week.reduce((a, x) => a + (+x.log.tilawah || 0), 0);
  root.innerHTML = `<div class="hero center"><div class="sub">Posisi bacaan</div><div class="big">Hal. ${pos}</div><div class="sub">Juz ${juz} · ${Math.round((pos / QURAN_PAGES) * 100)}% menuju khatam${s.khatam_count ? ` · sudah khatam ${s.khatam_count}×` : ''}</div>
      <div class="progress" style="margin-top:12px;background:rgba(255,255,255,.25)"><i style="width:${(pos / QURAN_PAGES) * 100}%;background:#fff"></i></div></div>
    <a class="btn block" style="margin-top:12px" href="#/quran/hal/${Math.min(QURAN_PAGES, pos + 1)}">📖 Baca di aplikasi mulai hal. ${Math.min(QURAN_PAGES, pos + 1)}</a>
    <div class="card" style="margin-top:12px"><b>Hari ini: ${log.tilawah || 0} halaman</b><p class="small muted" style="margin:4px 0 10px">Target ${perDay} halaman/hari agar khatam dalam ${daysLeft} hari lagi.</p>
      <div class="row wrap">${[1, 2, 5, 10, 20].map(n => `<button class="chip" data-add="${n}">+${n} hlm</button>`).join('')}</div>
      <div class="row" style="margin-top:10px"><input class="input grow" id="pg" inputmode="numeric" placeholder="atau ketik halaman terakhir (1–604)"/><button class="btn" data-set>OK</button></div>
      <p class="small muted" style="margin:10px 0 0">Membaca dari menu Al-Qur'an? Halamannya tercatat otomatis saat kamu menandai terakhir baca.</p></div>
    <div class="card"><div class="row between"><b>7 hari terakhir</b><span class="small muted">${total7} halaman</span></div>
      <div class="row between" style="align-items:flex-end;margin-top:10px">${week.map(({ d, log: l }) => `<div class="center" style="flex:1"><div style="height:50px;display:flex;align-items:flex-end;justify-content:center"><div style="width:55%;max-width:20px;height:${Math.max(3, Math.min(50, (l.tilawah || 0) * 2.5))}px;border-radius:5px;background:var(--accent);opacity:${l.tilawah ? 1 : .15}"></div></div><div class="small muted">${HARI3[d.getDay()]}</div></div>`).join('')}</div></div>
    <div class="card"><b>🎯 Target khatam</b><div class="chips" style="margin-top:10px">${[[30, '1 bulan'], [60, '2 bulan'], [90, '3 bulan'], [10, '10 hari (Ramadhan)']].map(([d, l]) => `<button class="chip ${s.khatam_days === d ? 'on' : ''}" data-kd="${d}">${l}</button>`).join('')}</div></div>`;
  const setPos = async (newPos, added) => {
    const s = settings(); added = Math.min(added, Math.max(0, QURAN_PAGES - (s.page_pos || 0))); newPos = Math.max(0, Math.min(QURAN_PAGES, newPos)); const l = getLog(); l.tilawah = Math.max(0, (+l.tilawah || 0) + added); const job = saveLog(l); // posisi disimpan bersamaan supaya ketukan cepat tidak memakai posisi lama
    if (newPos >= QURAN_PAGES) { await Promise.all([job, saveSettings({ page_pos: 0, khatam_count: (s.khatam_count || 0) + 1, khatam_start: todayISO() })]); toast('🎉 Alhamdulillah, khatam! Semoga berkah'); }
    else await Promise.all([job, saveSettings({ page_pos: newPos, khatam_start: s.khatam_start || todayISO() })]);
  };
  root.querySelectorAll('[data-add]').forEach(b => b.onclick = () => setPos((settings().page_pos || 0) + +b.dataset.add, +b.dataset.add));
  root.querySelector('[data-set]').onclick = () => { const v = +root.querySelector('#pg').value; if (!v || v > QURAN_PAGES) return toast('Halaman 1–604'); setPos(v, Math.max(0, v - (settings().page_pos || 0))); };
  root.querySelectorAll('[data-kd]').forEach(b => b.onclick = () => saveSettings({ khatam_days: +b.dataset.kd, khatam_start: todayISO() }));
}

/* ---------- Puasa ---------- */
let pMonth = todayISO().slice(0, 7); // kalender puasa selalu bulan kalender
async function renderPuasa(root) {
  topbar('Puasa', { back: true });
  const s = settings(); const [y, m] = pMonth.split('-').map(Number);
  const first = new Date(y, m - 1, 1).getDay(); const days = new Date(y, m, 0).getDate();
  const logs = Object.fromEntries(myLogs().filter(l => l.date.startsWith(pMonth) && l.puasa).map(l => [l.date, l.puasa]));
  const count = Object.keys(logs).length;
  const today = todayISO(); const dow = new Date().getDay();
  const tip = dow === 0 || dow === 3 ? `Besok ${dow === 0 ? 'Senin' : 'Kamis'}, waktunya puasa sunnah 🌙` : null;
  root.innerHTML = `${tip ? `<div class="card tint small">💡 ${tip}</div>` : ''}<div id="bidh"></div>
    <div class="card"><div class="row between"><button class="btn sm ghost" data-m="-1">‹</button><b>${monthLabel(pMonth)}</b><button class="btn sm ghost" data-m="1">›</button></div>
      <div style="display:grid;grid-template-columns:repeat(7,1fr);gap:6px;margin-top:12px;text-align:center">
        ${HARI3.map(h => `<div class="small muted">${h}</div>`).join('')}${'<div></div>'.repeat(first)}
        ${Array.from({ length: days }, (_, i) => { const d = `${pMonth}-${String(i + 1).padStart(2, '0')}`; const v = logs[d];
          return `<button data-d="${d}" style="aspect-ratio:1;border-radius:12px;border:${d === today ? '2px solid var(--accent)' : '1px solid var(--line)'};background:${v ? 'color-mix(in srgb,var(--accent) 22%,var(--surface))' : 'var(--surface)'};font-size:.8rem;padding:0">
            <div>${i + 1}</div><div style="font-size:.85rem;line-height:1">${v ? PUASA[v][0] : ''}</div></button>`; }).join('')}</div>
      <p class="small muted" style="margin:10px 0 0">${count} hari puasa bulan ini. Ketuk tanggal untuk mencatat.</p></div>
    <div class="card"><div class="row"><div class="ico">🔁</div><div class="grow"><b>Hutang puasa (qadha)</b><div class="small muted">Berkurang otomatis setiap mencatat puasa qadha</div></div>
      <button class="btn sm ghost" data-q="-1">−</button><b style="min-width:28px;text-align:center">${s.qadha_debt || 0}</b><button class="btn sm ghost" data-q="1">＋</button></div></div>`;
  root.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { pMonth = shiftMonth(pMonth, +b.dataset.m); renderPuasa(root); });
  root.querySelectorAll('[data-q]').forEach(b => b.onclick = () => saveSettings({ qadha_debt: Math.max(0, (settings().qadha_debt || 0) + +b.dataset.q) }));
  root.querySelectorAll('[data-d]').forEach(b => b.onclick = () => {
    const d = b.dataset.d; const cur = getLog(d).puasa;
    sheet(`<h2>Puasa · ${fmtDate(d)}</h2><div class="list" style="margin-top:8px">${Object.entries(PUASA).map(([k, [i, l]]) => `<div class="item" data-p="${k}"><div class="ico">${i}</div><b class="grow">${l}</b>${cur === k ? '✓' : ''}</div>`).join('')}
      ${cur ? `<div class="item" data-p=""><div class="ico">↩️</div><b class="grow">Hapus</b></div>` : ''}</div>`, (el, close) => el.querySelectorAll('[data-p]').forEach(r => r.onclick = async () => {
      close(); const l = getLog(d); const nv = r.dataset.p || null;
      const owed = settings().qadha_debt || 0; const debt = owed - (nv === 'qadha' && cur !== 'qadha' ? 1 : 0) + (cur === 'qadha' && nv !== 'qadha' ? 1 : 0);
      l.puasa = nv; await saveLog(l); if (debt !== owed) await saveSettings({ qadha_debt: Math.max(0, debt) });
    }));
  });
  // info Ayyamul Bidh dari kalender hijriah
  if (s.loc) try { const j = await jadwalHariIni(); const hd = j?.today?.hday;
    if (hd && hd >= 10 && hd <= 15) root.querySelector('#bidh').innerHTML = `<div class="card tint small">🌕 Hari ini ${esc(j.today.hijri)}. Ayyamul Bidh jatuh pada tanggal 13–15 Hijriah.</div>`; } catch {}
}

/* ---------- Dzikir ---------- */
let dz = 0;
// Hitungan yang sedang berjalan dipegang di sini, bukan dibaca ulang dari store tiap ketukan: balasan simpan
// atau sinkron yang telat membawa angka lama dan dulu membuat hitungan mundur/tidak berubah.
const live = { date: '', counts: {}, dirty: false, saving: false, timer: 0 };
const dzCount = k => {
  const t = todayISO(); if (live.date !== t) Object.assign(live, { date: t, counts: {}, dirty: false });
  return live.counts[k] ?? (+getLog().dzikir?.[k] || 0);
};
const dzLog = () => { const l = getLog(live.date); return { ...l, dzikir: { ...l.dzikir, ...live.counts } }; };
function setDzCount(k, v) {
  dzCount(k); live.counts[k] = v; live.dirty = true;
  const l = dzLog(); store.data.ibadah_logs = [l, ...store.data.ibadah_logs.filter(x => x.id !== l.id)];
  dzSaveSoon();
}
const dzSaveSoon = (ms = 1200) => { clearTimeout(live.timer); live.timer = setTimeout(flushDzikir, ms); };
// Simpan satu per satu; ketukan yang masuk selagi menyimpan disimpan pada putaran berikutnya.
async function flushDzikir() {
  if (!live.dirty || live.saving) return;
  clearTimeout(live.timer); live.saving = true; live.dirty = false; const date = live.date; let wait = 1200;
  try { await saveLog(dzLog()); } catch { if (live.date === date) live.dirty = true; wait = 5000; }
  live.saving = false;
  if (live.dirty) dzSaveSoon(wait); else if (!onDzikir()) live.counts = {};
}
const onDzikir = () => location.hash.startsWith('#/ibadah/dzikir');
document.addEventListener('visibilitychange', () => { if (document.hidden) flushDzikir(); });
addEventListener('hashchange', () => { if (!onDzikir()) live.dirty ? flushDzikir() : live.saving || (live.counts = {}); });

function renderDzikir(root) {
  topbar('Dzikir', { back: true, right: `<button class="btn sm ghost" data-atur-dz>⚙️ Atur bacaan</button>` });
  const LIST = dzikirList(); if (dz >= LIST.length) dz = 0;
  const d = LIST[dz]; const n = dzCount(d.k); const r = n % d.n; const rounds = Math.floor(n / d.n);
  const C = 2 * Math.PI * 110; const canVibrate = !!navigator.vibrate;
  root.innerHTML = `<div class="chips">${LIST.map((x, i) => `<button class="chip ${i === dz ? 'on' : ''}" data-z="${i}">${esc(x.l)}</button>`).join('')}</div>
    <div class="dz-wrap" id="dzwrap"><button id="tap" class="dz-tap">
      <svg viewBox="0 0 240 240" style="position:absolute;inset:0;width:100%;height:100%"><circle cx="120" cy="120" r="110" fill="none" stroke="var(--surface2)" stroke-width="10"/>
        <circle id="ring" cx="120" cy="120" r="110" fill="none" stroke="var(--accent)" stroke-width="10" stroke-linecap="round" stroke-dasharray="${(r / d.n) * C} ${C}" transform="rotate(-90 120 120)"/></svg>
      <div style="position:relative"><div style="font-size:1.5rem;font-family:serif;direction:rtl;padding:0 26px;line-height:1.5">${d.ar ? esc(d.ar) : `<span style="font-family:var(--heading);direction:ltr;font-size:1.1rem">${esc(d.l)}</span>`}</div><div id="cnt" style="font-size:3.2rem;font-weight:800;font-family:var(--heading)">${r}</div><div class="small dz-sub" id="sub">dari ${d.n}${rounds ? ` · ${rounds} putaran` : ''}</div></div></button>
      ${canVibrate ? '' : '<input type="checkbox" switch id="dzhap" class="dz-hap" tabindex="-1" aria-hidden="true" hidden>'}</div>
    <p class="center small muted">Ketuk lingkaran untuk menghitung. ${canVibrate ? `HP bergetar kuat setiap mencapai ${d.n}.` : `Setiap mencapai ${d.n}, lingkaran berubah warna, disertai lonceng bila HP tidak disenyapkan.`}</p>
    <div class="card"><b>Total hari ini</b><div class="list">${LIST.map(x => `<div class="row between small" style="padding:6px 0"><span>${esc(x.l)}</span><b data-tot="${x.k}">${dzCount(x.k)}</b></div>`).join('')}</div>
      <button class="btn line sm" data-reset style="margin-top:8px">Reset ${esc(d.l)}</button></div>`;
  document.querySelector('[data-atur-dz]').onclick = () => editDzikir(() => renderDzikir(root));
  root.querySelectorAll('[data-z]').forEach(b => b.onclick = () => { dz = +b.dataset.z; renderDzikir(root); });
  const $ = q => root.querySelector(q);
  const wrap = $('#dzwrap'), tap = $('#tap'), ring = $('#ring'), cnt = $('#cnt'), sub = $('#sub'), tot = $(`[data-tot="${d.k}"]`), hap = $('#dzhap');
  // iPhone (iOS 26.5+) hanya bergetar bila jari benar-benar menyentuh sakelar bawaan Safari, tidak bisa dari skrip.
  // Jadi sakelar tak terlihat ditaruh di atas lingkaran khusus untuk ketukan yang akan mencapai target.
  const arm = v => { if (hap) hap.hidden = (v + 1) % d.n !== 0; };
  arm(n);
  let buzzUntil = 0;
  const count = () => {
    const v = dzCount(d.k) + 1, rr = v % d.n, done = rr === 0, now = performance.now();
    cnt.textContent = done ? `${d.n} ✓` : rr; ring.setAttribute('stroke-dasharray', `${(done ? 1 : rr / d.n) * C} ${C}`);
    sub.textContent = `dari ${d.n}${Math.floor(v / d.n) ? ` · ${Math.floor(v / d.n)} putaran` : ''}`; if (tot) tot.textContent = v;
    tap.classList.toggle('done', done);
    if (done) {
      haptic([300, 120, 300]); buzzUntil = now + 720; if (!canVibrate) playSound('dzikir');
      tap.animate?.([{ transform: 'scale(1)' }, { transform: 'scale(1.06)' }, { transform: 'scale(1)' }], { duration: 380 });
      toast(`✓ ${d.l} ${d.n}x selesai`);
    } else if (now > buzzUntil) haptic(20); // getar ketukan berikutnya tidak boleh memotong getar target
    setDzCount(d.k, v);
  };
  // Dihitung saat jari menyentuh, bukan saat klik: klik hilang bila jari sedikit bergeser atau dua jempol bergantian cepat.
  wrap.addEventListener('pointerdown', e => { if (e.button === 0) count(); });
  tap.addEventListener('click', e => { if (e.detail === 0) { count(); arm(dzCount(d.k)); } }); // papan ketik & pembaca layar
  // Sakelar baru dipasang/dilepas setelah klik ketukan ini selesai, supaya getarnya tidak maju atau mundur satu hitungan.
  for (const t of ['pointerup', 'pointercancel']) wrap.addEventListener(t, () => setTimeout(() => arm(dzCount(d.k)), 40));
  wrap.addEventListener('touchend', () => { if (!canVibrate) unlockAudio(); }); // Safari baru mengizinkan bunyi setelah jari terangkat
  wrap.addEventListener('contextmenu', e => e.preventDefault());
  $('[data-reset]').onclick = () => { setDzCount(d.k, 0); renderDzikir(root); };
}

function editDzikir(done) {
  let list = dzikirList().map(x => ({ ...x }));
  const draw = (el, close) => {
    el.innerHTML = `<div class="grab"></div><h2>Bacaan dzikir</h2><p class="small muted" style="margin:4px 0 10px">Atur bacaan dan target hitungannya sesuai wirid harianmu. Tulisan Arab boleh dikosongkan.</p>
      ${list.map((x, i) => `<div class="card" style="padding:12px;margin:8px 0">
        <div class="row" style="gap:6px"><input class="input grow" data-l="${i}" value="${esc(x.l)}" placeholder="Nama bacaan, mis. Subhanallah" maxlength="40"/><button class="btn sm ghost" data-del="${i}" aria-label="Hapus">✕</button></div>
        <input class="input" data-ar="${i}" value="${esc(x.ar || '')}" placeholder="Tulisan Arab (opsional)" dir="rtl" style="margin-top:6px"/>
        <div class="row" style="margin-top:6px;gap:8px"><span class="small muted">Target</span><input class="input" data-n="${i}" value="${x.n}" inputmode="numeric" style="width:90px"/><span class="small muted">kali per putaran</span></div></div>`).join('')}
      <button class="btn ghost block" id="add" style="margin-top:6px">＋ Tambah bacaan</button>
      <button class="btn block" id="ok" style="margin-top:12px">Simpan</button>
      <button class="btn line block" id="rs" style="margin-top:8px">Kembalikan bacaan bawaan</button>`;
    const sync = () => list.forEach((x, i) => { const l = el.querySelector(`[data-l="${i}"]`)?.value.trim(); if (l) x.l = l;
      x.ar = el.querySelector(`[data-ar="${i}"]`)?.value.trim() || ''; x.n = Math.max(1, Math.min(10000, parseInt(el.querySelector(`[data-n="${i}"]`)?.value) || 33)); });
    el.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { sync(); if (list.length <= 1) return toast('Sisakan minimal satu bacaan'); list.splice(+b.dataset.del, 1); draw(el, close); });
    el.querySelector('#add').onclick = () => { sync(); list.push({ k: newKey('d_'), l: '', ar: '', n: 33 }); draw(el, close); setTimeout(() => el.querySelector(`[data-l="${list.length - 1}"]`)?.focus(), 50); };
    el.querySelector('#ok').onclick = async () => { sync(); list = list.filter(x => x.l); if (!list.length) return toast('Isi minimal satu bacaan'); close(); dz = 0; await saveSettings({ dzikir_list: list }); toast('Bacaan dzikir disimpan 📿'); done(); };
    el.querySelector('#rs').onclick = async () => { close(); dz = 0; await saveSettings({ dzikir_list: null }); toast('Kembali ke bacaan bawaan'); done(); };
  };
  sheet('', draw);
}

/* ---------- Hafalan ---------- */
let hFilter = 'all';
function renderHafalan(root) {
  topbar('Hafalan Quran', { back: true });
  const h = settings().hafalan || {}; const ST = { sedang: ['🟡', 'Sedang menghafal'], hafal: ['🟢', 'Sudah hafal'], murajaah: ['🔵', 'Perlu murajaah'] };
  const cnt = k => Object.values(h).filter(v => v === k).length;
  const list = SURAH.map((n, i) => ({ n, i: i + 1, s: h[i + 1] })).filter(x => hFilter === 'all' || x.s === hFilter);
  root.innerHTML = `<div class="grid2" style="grid-template-columns:repeat(3,1fr)">${Object.entries(ST).map(([k, [i, l]]) => `<div class="tile center" style="padding:10px"><div>${i}</div><b>${cnt(k)}</b><div class="small muted">${l.split(' ')[0] === 'Sudah' ? 'Hafal' : l.split(' ')[0] === 'Perlu' ? 'Murajaah' : 'Sedang'}</div></div>`).join('')}</div>
    <div class="chips" style="margin:12px 0"><button class="chip ${hFilter === 'all' ? 'on' : ''}" data-f="all">Semua</button>${Object.entries(ST).map(([k, [i, l]]) => `<button class="chip ${hFilter === k ? 'on' : ''}" data-f="${k}">${i} ${l}</button>`).join('')}</div>
    <div class="card"><div class="list">${list.slice().reverse().map(x => `<div class="item" data-h="${x.i}"><div class="ico small" style="font-weight:700">${x.i}</div><b class="grow">${x.n}</b><span>${x.s ? ST[x.s][0] : ''}</span></div>`).join('') || '<p class="muted">Belum ada.</p>'}</div></div>
    <p class="small muted center">Diurutkan dari juz 30 (surat pendek) ke atas.</p>`;
  root.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { hFilter = b.dataset.f; renderHafalan(root); });
  root.querySelectorAll('[data-h]').forEach(r => r.onclick = () => { const i = r.dataset.h;
    sheet(`<h2>${i}. ${SURAH[i - 1]}</h2><div class="list" style="margin-top:8px">${Object.entries(ST).map(([k, [ic, l]]) => `<div class="item" data-v="${k}"><div class="ico">${ic}</div><b class="grow">${l}</b>${h[i] === k ? '✓' : ''}</div>`).join('')}
      ${h[i] ? `<div class="item" data-v=""><div class="ico">↩️</div><b class="grow">Hapus status</b></div>` : ''}</div>`, (el, close) => el.querySelectorAll('[data-v]').forEach(x => x.onclick = async () => {
      close(); const nh = { ...settings().hafalan }; x.dataset.v ? (nh[i] = x.dataset.v) : delete nh[i]; await saveSettings({ hafalan: nh }); }));
  });
}
