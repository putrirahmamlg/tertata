// Pengingat berbunyi untuk jadwal sholat dan to-do yang punya jam.
// Berjalan selama aplikasi terbuka (termasuk saat layar HP masih menyala di latar).
import { store } from './store.js';
import { SHOLAT, settings as ibSettings, jadwalHariIni } from './ibadah.js';
import { pset, getPage, dayKey, savePage } from './planner.js';
import { todayISO, esc } from './ui.js';

/* ---------- Setelan ---------- */
// Setelan bunyi disimpan per perangkat (HP dan tablet boleh beda).
const LS = 'tertata-reminder';
export const rset = () => ({ sound: true, sholat_before: 10, todo: true, todo_before: 10, ...(JSON.parse(localStorage.getItem(LS) || '{}')) });
export const saveRset = patch => { localStorage.setItem(LS, JSON.stringify({ ...rset(), ...patch })); start(); };
export const sholatOn = () => !!ibSettings().notif;

/* ---------- Bunyi (disintesis, tanpa file audio) ---------- */
let ac;
export function ctx() { if (!ac) { const A = window.AudioContext || window.webkitAudioContext; if (A) ac = new A(); } if (ac?.state === 'suspended') ac.resume(); return ac; }
// Browser hanya mengizinkan bunyi setelah pengguna menyentuh layar sekali.
addEventListener('pointerdown', () => ctx(), { once: true, capture: true });

function bell(c, t, freq, dur = 1.6, gain = 0.25) {
  [1, 2.01, 3.02].forEach((h, i) => {
    const o = c.createOscillator(), g = c.createGain();
    o.type = 'sine'; o.frequency.value = freq * h;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain / (i + 1), t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur / (i * 0.6 + 1));
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur);
  });
}
export function playSound(kind = 'todo') {
  if (!rset().sound) return; const c = ctx(); if (!c) return; const t = c.currentTime + 0.05;
  if (kind === 'sholat') { // lonceng lembut naik-turun, diulang 3 kali (±7 detik)
    for (let r = 0; r < 3; r++) [523.25, 659.25, 783.99, 659.25].forEach((f, i) => bell(c, t + r * 2.4 + i * 0.45, f, 1.8, 0.22));
  } else if (kind === 'pre') { [659.25, 523.25].forEach((f, i) => bell(c, t + i * 0.35, f, 1.2, 0.18)); }
  else if (kind === 'dzikir') bell(c, t, 659.25, 1.4, 0.18); // satu lonceng lembut
  else { [783.99, 1046.5, 1318.5].forEach((f, i) => bell(c, t + i * 0.18, f, 1.3, 0.2)); } // to-do: "ting-ting-ting"
}

/* ---------- Tampilkan pengingat ---------- */
async function notify(title, body, tag, sticky) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const opt = { body, tag, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', vibrate: [200, 100, 200, 100, 400], requireInteraction: !!sticky, renotify: true, data: { url: location.pathname + (tag.startsWith('todo') ? '#/planner' : '#/ibadah') } };
  try { const r = await navigator.serviceWorker?.ready; if (r) return r.showNotification(title, opt); } catch {}
  try { new Notification(title, opt); } catch {}
}
function banner({ icon, title, body, actions = [] }) {
  document.querySelector('.rm-banner')?.remove();
  const el = document.createElement('div'); el.className = 'rm-banner'; el.setAttribute('role', 'alertdialog');
  el.innerHTML = `<div class="rm-card"><div class="rm-ic">${icon}</div><div class="rm-t">${esc(title)}</div><div class="rm-b">${esc(body)}</div>
    <div class="rm-a">${actions.map((a, i) => `<button class="btn ${i ? 'line' : ''}" data-i="${i}">${esc(a.label)}</button>`).join('')}<button class="btn ${actions.length ? 'ghost' : ''}" data-x>Oke</button></div></div>`;
  document.body.appendChild(el);
  el.querySelector('[data-x]').onclick = () => el.remove();
  el.querySelectorAll('[data-i]').forEach(b => b.onclick = async () => { el.remove(); await actions[+b.dataset.i].run(); });
}
function fire(ev) {
  playSound(ev.sound); navigator.vibrate?.([200, 100, 200, 100, 400]);
  notify(ev.title, ev.body, ev.tag, ev.sound === 'sholat');
  banner(ev);
}

/* ---------- Penjadwal ---------- */
let timer, jadwal = null, jadwalDate = '', jadwalLoc = ''; // lokasi ikut dicek supaya ganti kota langsung berlaku
const fired = new Set(JSON.parse(sessionStorage.getItem('rm-fired') || '[]'));
const mark = k => { fired.add(k); sessionStorage.setItem('rm-fired', JSON.stringify([...fired].slice(-200))); };
const toMin = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
const hm = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;

async function loadJadwal() {
  const t = todayISO(), loc = JSON.stringify(ibSettings().loc || null); if (jadwalDate === t && jadwal && jadwalLoc === loc) return;
  try { const j = await jadwalHariIni(); if (j?.today) { jadwal = j.today; jadwalDate = t; jadwalLoc = loc; } } catch {}
}

export function upcoming() { // daftar pengingat hari ini (untuk ditampilkan di halaman setelan)
  const s = rset(), out = [], t = todayISO();
  if (sholatOn() && jadwal && jadwalDate === t) SHOLAT.forEach(([k, l]) => out.push({ at: jadwal.times[k], label: `🕌 Sholat ${l}` }));
  if (s.todo) (getPage(dayKey(t)).tasks || []).filter(x => x.time && !x.done).forEach(x => out.push({ at: x.time, label: `📝 ${x.t}` }));
  return out.sort((a, b) => a.at.localeCompare(b.at));
}

function events() {
  const s = rset(), t = todayISO(), list = [];
  if (sholatOn() && jadwal && jadwalDate === t) SHOLAT.forEach(([k, l]) => {
    const at = toMin(jadwal.times[k]);
    list.push({ key: `s:${t}:${k}`, at, sound: 'sholat', icon: '🕌', tag: 'adzan', title: `Waktunya sholat ${l}`, body: `${jadwal.times[k]} · Yuk tunaikan sekarang 🤍` });
    if (s.sholat_before > 0) list.push({ key: `sp:${t}:${k}`, at: at - s.sholat_before, sound: 'pre', icon: '⏳', tag: 'adzan-pre', title: `${s.sholat_before} menit lagi ${l}`, body: `Adzan ${l} pukul ${jadwal.times[k]}. Siap-siap wudhu ya.` });
  });
  if (s.todo) { const page = getPage(dayKey(t));
    (page.tasks || []).forEach((x, i) => { if (!x.time || x.done) return; const at = toMin(x.time);
      const done = { label: 'Tandai selesai', run: async () => { const p = getPage(dayKey(t)); const tk = p.tasks.find(y => y.t === x.t && y.time === x.time); if (tk) { tk.done = true; await savePage(p); } } };
      list.push({ key: `t:${t}:${x.time}:${x.t}`, at, sound: 'todo', icon: '⏰', tag: `todo-${i}`, title: x.t, body: `Jadwalmu pukul ${x.time}`, actions: [done] });
      if (s.todo_before > 0) list.push({ key: `tp:${t}:${x.time}:${x.t}`, at: at - s.todo_before, sound: 'pre', icon: '🔔', tag: `todo-pre-${i}`, title: `${s.todo_before} menit lagi: ${x.t}`, body: `Dijadwalkan pukul ${x.time}` });
    }); }
  return list;
}

function tick() {
  if (!store.profile?.onboarded) return;
  const d = new Date(); const now = d.getHours() * 60 + d.getMinutes();
  // jalankan yang jatuh tempo dalam 2 menit terakhir (kalau HP sempat tidur sebentar)
  for (const ev of events()) if (ev.at <= now && now - ev.at <= 2 && !fired.has(ev.key)) { mark(ev.key); fire(ev); }
}

export async function start() {
  clearInterval(timer);
  if (sholatOn()) await loadJadwal();
  // tandai semua yang sudah lewat agar tidak berbunyi beruntun saat aplikasi baru dibuka
  const d = new Date(); const now = d.getHours() * 60 + d.getMinutes();
  for (const ev of events()) if (now - ev.at > 2) mark(ev.key);
  timer = setInterval(() => { if (sholatOn()) loadJadwal(); tick(); }, 15000);
  tick();
}
export const testReminder = kind => kind === 'sholat'
  ? fire({ sound: 'sholat', icon: '🕌', tag: 'adzan-test', title: 'Contoh pengingat sholat', body: 'Begini bunyi dan tampilannya saat waktu sholat tiba.' })
  : fire({ sound: 'todo', icon: '⏰', tag: 'todo-test', title: 'Contoh pengingat to-do', body: 'Begini bunyi dan tampilannya saat jadwalmu tiba.' });
export { hm };
