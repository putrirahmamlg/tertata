// Halaman setelan pengingat: sholat, to-do, dan bunyi.
import { topbar, toast, esc } from '../ui.js';
import { settings as ibSettings, saveSettings as saveIb } from '../ibadah.js';
import { rset, saveRset, sholatOn, start, upcoming, testReminder, playSound } from '../reminders.js';

async function askPermission() {
  if (!('Notification' in window)) return true; // tetap ada bunyi & pop-up di dalam aplikasi
  if (Notification.permission === 'granted') return true;
  const p = await Notification.requestPermission();
  if (p !== 'granted') toast('Notifikasi HP tidak diizinkan. Pengingat tetap berbunyi selama Tertata terbuka.');
  return true;
}

export function renderReminders(root) {
  topbar('Pengingat', { back: true });
  const s = rset(); const ib = ibSettings();
  const perm = 'Notification' in window ? Notification.permission : 'unsupported';
  const chips = (name, val) => `<div class="chips" style="margin-top:8px;flex-wrap:wrap">${[[0, 'Tepat waktu saja'], [5, '5 mnt sebelum'], [10, '10 mnt sebelum'], [15, '15 mnt sebelum'], [30, '30 mnt sebelum']]
    .map(([v, l]) => `<button class="chip ${val === v ? 'on' : ''}" data-${name}="${v}">${l}</button>`).join('')}</div>`;
  const up = upcoming();
  root.innerHTML = `
    ${perm === 'denied' ? `<div class="card tint small">🔕 Notifikasi untuk Tertata sedang diblokir di HP ini. Bunyi dan pop-up tetap muncul saat aplikasi terbuka. Untuk notifikasi di layar kunci, izinkan lewat pengaturan browser/HP.</div>` : ''}
    <div class="card"><label class="row"><span class="grow"><b>🕌 Pengingat waktu sholat</b><div class="small muted">${ib.loc ? 'Lokasi: ' + esc(ib.loc.label || ib.loc.city) : 'Atur lokasi dulu supaya jadwalnya tepat'}</div></span>
      <span class="toggle"><input type="checkbox" id="sh" ${sholatOn() ? 'checked' : ''}/><span></span></span></label>
      ${sholatOn() ? chips('sb', s.sholat_before) : ''}${!ib.loc ? `<a class="btn sm ghost" href="#/ibadah/lokasi" style="margin-top:10px">📍 Atur lokasi</a>` : ''}</div>
    <div class="card"><label class="row"><span class="grow"><b>📝 Pengingat to-do & jadwal</b><div class="small muted">Untuk tugas di Planner yang diberi jam</div></span>
      <span class="toggle"><input type="checkbox" id="td" ${s.todo ? 'checked' : ''}/><span></span></span></label>
      ${s.todo ? chips('tb', s.todo_before) : ''}</div>
    <div class="card"><label class="row"><span class="grow"><b>🔔 Bunyi pengingat</b><div class="small muted">Lonceng lembut untuk sholat, "ting-ting" untuk to-do</div></span>
      <span class="toggle"><input type="checkbox" id="sd" ${s.sound ? 'checked' : ''}/><span></span></span></label>
      <div class="grid2" style="margin-top:10px"><button class="btn ghost sm" data-test="sholat">▶ Tes pengingat sholat</button><button class="btn ghost sm" data-test="todo">▶ Tes pengingat to-do</button></div></div>
    <div class="card"><b>Pengingat hari ini</b>${up.length ? `<div class="list" style="margin-top:6px">${up.map(x => `<div class="row between small" style="padding:6px 0"><span>${esc(x.label)}</span><b>${x.at}</b></div>`).join('')}</div>`
      : `<p class="small muted" style="margin:6px 0 0">Belum ada. Nyalakan pengingat sholat, atau beri jam pada tugas di Planner.</p>`}</div>
    <p class="small muted" style="margin:4px 6px">Supaya pengingat berbunyi, biarkan Tertata tetap terbuka (boleh di latar belakang). Kalau aplikasi ditutup sepenuhnya, HP tidak bisa membunyikan pengingat.</p>`;
  const re = () => renderReminders(root);
  root.querySelector('#sh').onchange = async e => { if (e.target.checked) await askPermission(); await saveIb({ notif: e.target.checked }); await start(); toast(e.target.checked ? 'Pengingat sholat aktif 🕌' : 'Pengingat sholat dimatikan'); re(); };
  root.querySelector('#td').onchange = async e => { if (e.target.checked) await askPermission(); saveRset({ todo: e.target.checked }); toast(e.target.checked ? 'Pengingat to-do aktif 📝' : 'Pengingat to-do dimatikan'); re(); };
  root.querySelector('#sd').onchange = e => { saveRset({ sound: e.target.checked }); if (e.target.checked) playSound('todo'); };
  root.querySelectorAll('[data-sb]').forEach(b => b.onclick = () => { saveRset({ sholat_before: +b.dataset.sb }); re(); });
  root.querySelectorAll('[data-tb]').forEach(b => b.onclick = () => { saveRset({ todo_before: +b.dataset.tb }); re(); });
  root.querySelectorAll('[data-test]').forEach(b => b.onclick = async () => { await askPermission(); testReminder(b.dataset.test); });
}
