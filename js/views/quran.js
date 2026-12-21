// Menu Al-Qur'an: daftar surah/juz/halaman, pembaca mushaf + terjemah, audio murottal, penanda terakhir baca.
import { esc, topbar, sheet, toast, haptic } from '../ui.js';
import { settings, getLog, QURAN_PAGES } from '../ibadah.js';
import { AYAT, JUZ, surahInfo, loadAyat, audioUrl, BISMILLAH, bookmark, prefs, setPrefs, markRead, pagesAhead, JUMP_LIMIT, tickSunnah } from '../quran.js';

const SIZES = [1.55, 1.85, 2.2];
let fontLoaded = false;
function loadFont() {
  if (fontLoaded) return; fontLoaded = true;
  const l = document.createElement('link'); l.rel = 'stylesheet';
  l.href = 'https://fonts.googleapis.com/css2?family=Amiri+Quran&display=swap'; document.head.appendChild(l);
}

export function renderQuran(root, kind, num, ayah) {
  stopAudio();
  if (['surah', 'juz', 'hal'].includes(kind) && +num) return renderReader(root, kind, +num, +ayah || 0);
  return renderIndex(root);
}

/* ---------- Daftar ---------- */
function renderIndex(root) {
  topbar('Al-Qur\'an', { back: true });
  const s = settings(); const bm = bookmark(); const log = getLog(); const pos = s.page_pos || 0;
  const tab = sessionStorage.getItem('qtab') || 'surah';
  root.innerHTML = `
    <div class="hero"><div class="sub">${bm ? 'Terakhir dibaca' : 'Mulai membaca'}</div>
      <div class="big" style="font-size:1.45rem">${bm ? `${esc(surahInfo(bm.s).name)} : ${bm.a}` : 'Al-Fatihah'}</div>
      <div class="sub">${bm ? `Hal. ${bm.p} · ` : ''}Tilawah hari ini ${log.tilawah || 0} hlm · posisi khatam hal. ${pos}/${QURAN_PAGES}</div>
      <div class="row" style="margin-top:12px;position:relative;z-index:1">
        <a class="btn sm" style="background:#fff;color:#333" href="${bm ? `#/quran/surah/${bm.s}/${bm.a}` : '#/quran/surah/1'}">${bm ? '▶ Lanjutkan' : '▶ Mulai'}</a>
        ${pos > 0 && pos < QURAN_PAGES ? `<a class="btn sm" style="background:rgba(255,255,255,.25);color:#fff" href="#/quran/hal/${Math.min(QURAN_PAGES, pos + 1)}">📖 Hal. ${pos + 1} (khatam)</a>` : ''}</div></div>
    <div class="chips" style="margin:16px 0 10px">${[['surah', 'Surah'], ['juz', 'Juz'], ['hal', 'Halaman']].map(([k, l]) => `<button class="chip ${tab === k ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div>
    <div id="qlist"></div>`;
  const list = root.querySelector('#qlist');
  const draw = t => {
    sessionStorage.setItem('qtab', t);
    root.querySelectorAll('[data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === t));
    if (t === 'surah') {
      list.innerHTML = `<input class="input" id="qcari" placeholder="Cari surah (nama atau nomor)" style="margin-bottom:10px"/>
        <div class="card"><div class="list">${AYAT.map((_, i) => { const x = surahInfo(i + 1);
          return `<a class="item" href="#/quran/surah/${x.n}" data-nm="${esc(x.name.toLowerCase().replace(/[^a-z0-9]/g, ''))} ${x.n}" style="text-decoration:none;color:inherit"><div class="ico qno">${x.n}</div>
            <div class="grow"><b>${esc(x.name)}</b><div class="small muted">${x.type} · ${x.ayat} ayat</div></div>${bm?.s === x.n ? '<span title="Terakhir dibaca">🔖</span>' : ''}</a>`; }).join('')}</div></div>`;
      const q = list.querySelector('#qcari');
      q.oninput = () => { const v = q.value.toLowerCase().replace(/[^a-z0-9]/g, '');
        list.querySelectorAll('[data-nm]').forEach(a => { a.style.display = !v || a.dataset.nm.split(' ').some(w => w.includes(v)) ? '' : 'none'; }); };
    } else if (t === 'juz') {
      list.innerHTML = `<div class="card"><div class="list">${JUZ.map(([su, ay], i) => `<a class="item" href="#/quran/juz/${i + 1}" style="text-decoration:none;color:inherit"><div class="ico qno">${i + 1}</div>
        <div class="grow"><b>Juz ${i + 1}</b><div class="small muted">Mulai ${esc(surahInfo(su).name)} : ${ay}</div></div></a>`).join('')}</div></div>`;
    } else {
      list.innerHTML = `<div class="card"><b>Buka halaman mushaf</b><p class="small muted" style="margin:4px 0 10px">Standar mushaf Madinah, 604 halaman. Cocok untuk target khatam.</p>
        <div class="row"><input class="input grow" id="qhal" inputmode="numeric" placeholder="1–604" value="${pos > 0 && pos < QURAN_PAGES ? pos + 1 : ''}"/><button class="btn" data-go>Buka</button></div></div>`;
      list.querySelector('[data-go]').onclick = () => { const v = +list.querySelector('#qhal').value; if (!v || v < 1 || v > QURAN_PAGES) return toast('Halaman 1–604'); location.hash = `#/quran/hal/${v}`; };
    }
  };
  root.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => draw(b.dataset.tab));
  draw(tab);
}

/* ---------- Pembaca ---------- */
async function renderReader(root, kind, num, gotoAyah) {
  loadFont();
  const title = kind === 'surah' ? surahInfo(num).name : kind === 'juz' ? `Juz ${num}` : `Halaman ${num}`;
  topbar(esc(title), { back: true, right: `<button class="btn sm ghost" data-qset aria-label="Pengaturan bacaan">Aa</button>` });
  document.querySelector('[data-qset]').onclick = () => openPrefs(root);
  root.innerHTML = `<div class="center" style="padding:40px 0"><div class="loader"></div><p class="small muted">Memuat ayat…</p></div>`;
  let ayat;
  try { ayat = await loadAyat(kind, num); }
  catch { root.innerHTML = `<div class="empty"><div class="e">📶</div><p>Belum bisa memuat. Periksa internet, lalu coba lagi. Bagian yang sudah pernah dibuka tetap bisa dibaca offline.</p><button class="btn" onclick="location.reload()">Coba lagi</button></div>`; return; }
  if (!location.hash.startsWith(`#/quran/${kind}/${num}`)) return; // pengguna sudah pindah halaman

  const p = prefs(); const bm = bookmark();
  const head = s => { const x = surahInfo(s);
    return `<div class="card qhead center"><div class="small muted">${x.type} · ${x.ayat} ayat</div><h2 style="margin:4px 0">${esc(x.name)}</h2>
      ${s !== 1 && s !== 9 ? `<div class="qar" style="text-align:center;margin-top:6px">${BISMILLAH}</div>` : ''}</div>`; };
  const nav = kind === 'surah' ? [num > 1 && [`#/quran/surah/${num - 1}`, '← ' + surahInfo(num - 1).name], num < 114 && [`#/quran/surah/${num + 1}`, surahInfo(num + 1).name + ' →']]
    : kind === 'juz' ? [num > 1 && [`#/quran/juz/${num - 1}`, `← Juz ${num - 1}`], num < 30 && [`#/quran/juz/${num + 1}`, `Juz ${num + 1} →`]]
    : [num > 1 && [`#/quran/hal/${num - 1}`, `← Hal. ${num - 1}`], num < QURAN_PAGES && [`#/quran/hal/${num + 1}`, `Hal. ${num + 1} →`]];
  const last = ayat[ayat.length - 1];
  root.innerHTML = `<div id="qread" class="${p.terjemah ? '' : 'no-tr'}" style="--qsize:${SIZES[p.size] || SIZES[1]}rem">
    ${kind === 'surah' ? head(num) : ''}
    ${ayat.map(x => `${kind !== 'surah' && x.a === 1 ? head(x.s) : ''}
      <div class="qayah ${bm?.n === x.n ? 'marked' : ''}" id="q${x.n}" data-n="${x.n}">
        <div class="row between small muted"><span class="qbadge">${kind === 'surah' ? x.a : `${esc(surahInfo(x.s).name)} : ${x.a}`}</span><span>${x.sajda ? '۩ Sajdah · ' : ''}Hal. ${x.p}<span class="qbm">${bm?.n === x.n ? ' · 🔖' : ''}</span></span></div>
        <div class="qar">${esc(x.ar)}</div>
        <div class="qtr">${esc(x.id)}</div></div>`).join('')}
    <div class="card" style="margin-top:14px"><b>Sudah selesai membaca?</b><p class="small muted" style="margin:4px 0 10px">Penanda disimpan di ayat terakhir, dan halaman yang terbaca otomatis masuk ke tilawah hari ini.</p>
      <button class="btn block" data-done>✅ Selesai sampai ${kind === 'surah' ? 'ayat ' + last.a : esc(surahInfo(last.s).name) + ' : ' + last.a}</button></div>
    <div class="row between" style="margin-top:12px">${nav.map(x => x ? `<a class="btn ghost sm" href="${x[0]}">${esc(x[1])}</a>` : '<span></span>').join('')}</div>
    <p class="small muted center" style="margin-top:16px">Teks: Tanzil · Terjemah: Kemenag RI · Audio: Mishary Alafasy</p></div>
    <div class="qplayer" id="qplayer" hidden><button class="btn sm" data-pp>⏸</button><div class="grow small" id="qnow"></div><button class="btn sm ghost" data-stop>✕</button></div>`;

  root.querySelectorAll('.qayah').forEach(el => el.onclick = () => ayahMenu(ayat, ayat.find(x => x.n === +el.dataset.n), root, kind));
  root.querySelector('[data-done]').onclick = () => doMark(last, root, { finished: kind === 'surah' ? num : 0 });
  root.querySelector('[data-pp]').onclick = () => { if (!audio) return; audio.paused ? audio.play() : audio.pause(); };
  root.querySelector('[data-stop]').onclick = stopAudio;

  const target = gotoAyah && ayat.find(x => x.a === gotoAyah && (kind === 'surah' || x.s === bm?.s));
  if (target) requestAnimationFrame(() => document.getElementById('q' + target.n)?.scrollIntoView({ block: 'center' }));
}

function ayahMenu(ayat, x, root, kind) {
  haptic(10);
  const ref = `QS ${surahInfo(x.s).name} : ${x.a}`;
  sheet(`<h2>${esc(ref)}</h2><p class="small muted" style="margin:4px 0 14px">Halaman ${x.p} · Juz ${x.j}</p>
    <div class="list">
      <div class="item" data-act="play"><div class="ico">▶️</div><div class="grow"><b>Putar murottal dari ayat ini</b><div class="small muted">Lanjut otomatis ke ayat berikutnya</div></div></div>
      <div class="item" data-act="mark"><div class="ico">🔖</div><div class="grow"><b>Tandai terakhir baca</b><div class="small muted">Halaman yang terbaca masuk ke tilawah hari ini</div></div></div>
      <div class="item" data-act="copy"><div class="ico">📋</div><div class="grow"><b>Salin ayat & terjemah</b></div></div>
      <div class="item" data-act="wa"><div class="ico">💬</div><div class="grow"><b>Bagikan ke WhatsApp</b></div></div></div>`, (el, close) => {
    const text = `${x.ar}\n\n"${x.id}"\n(${ref})`;
    el.querySelector('[data-act=play]').onclick = () => { close(); playFrom(ayat, ayat.indexOf(x), root); };
    el.querySelector('[data-act=mark]').onclick = () => { close(); doMark(x, root, { finished: kind === 'surah' && x.a === AYAT[x.s - 1] ? x.s : 0 }); };
    el.querySelector('[data-act=copy]').onclick = async () => { close(); try { await navigator.clipboard.writeText(text); toast('Ayat disalin'); } catch { toast('Gagal menyalin'); } };
    el.querySelector('[data-act=wa]').onclick = () => { close(); window.open('https://wa.me/?text=' + encodeURIComponent(text)); };
  });
}

// Simpan penanda + catat tilawah. Lompatan jauh ditanyakan dulu supaya target khatam tidak kacau.
async function doMark(x, root, { finished = 0 } = {}) {
  const ahead = pagesAhead(x); const pos = settings().page_pos || 0;
  const after = added => {
    root.querySelectorAll('.qayah.marked').forEach(e => { e.classList.remove('marked'); e.querySelector('.qbm').textContent = ''; });
    const el = document.getElementById('q' + x.n); if (el) { el.classList.add('marked'); el.querySelector('.qbm').textContent = ' · 🔖'; }
    haptic(20); toast(added > 0 ? `🔖 Tersimpan · +${added} halaman tilawah hari ini` : '🔖 Penanda terakhir baca disimpan');
  };
  const finish = async mode => {
    const added = await markRead(x, { mode });
    after(added);
    if (finished && await tickSunnah(finished)) setTimeout(() => toast(`✨ Amalan ${surahInfo(finished).name} hari ini tercentang`), 2600);
  };
  if (ahead <= JUMP_LIMIT) return finish('add');
  sheet(`<h2>Catat ke target khatam?</h2><p class="small muted" style="margin:6px 0 14px">Posisi khatammu di hal. ${pos}, sedangkan ayat ini di hal. ${x.p} (${ahead} halaman lebih jauh).</p>
    <div class="list">
      <div class="item" data-m="none"><div class="ico">🔖</div><div class="grow"><b>Simpan penanda saja</b><div class="small muted">Mis. baca Al-Kahfi atau surat pilihan. Posisi khatam tetap hal. ${pos}.</div></div></div>
      <div class="item" data-m="move"><div class="ico">📍</div><div class="grow"><b>Pindahkan posisi khatam ke hal. ${x.p}</b><div class="small muted">Tanpa menambah jumlah halaman hari ini</div></div></div>
      <div class="item" data-m="add"><div class="ico">📖</div><div class="grow"><b>Saya memang membaca ${ahead} halaman</b><div class="small muted">Dicatat ke tilawah hari ini</div></div></div></div>`,
    (el, close) => el.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { close(); finish(b.dataset.m); }));
}

function openPrefs(root) {
  const p = prefs();
  sheet(`<h2>Tampilan bacaan</h2>
    <div class="row between" style="margin-top:14px"><b>Tampilkan terjemah</b><button class="chip ${p.terjemah ? 'on' : ''}" data-tr>${p.terjemah ? 'Aktif' : 'Mati'}</button></div>
    <b style="display:block;margin-top:16px">Ukuran huruf Arab</b><div class="chips" style="margin-top:8px">${['Kecil', 'Sedang', 'Besar'].map((l, i) => `<button class="chip ${p.size === i ? 'on' : ''}" data-sz="${i}">${l}</button>`).join('')}</div>`, (el, close) => {
    const rd = root.querySelector('#qread');
    el.querySelector('[data-tr]').onclick = () => { setPrefs({ terjemah: !p.terjemah }); rd?.classList.toggle('no-tr', p.terjemah); close(); };
    el.querySelectorAll('[data-sz]').forEach(b => b.onclick = () => { setPrefs({ size: +b.dataset.sz }); rd?.style.setProperty('--qsize', SIZES[+b.dataset.sz] + 'rem'); close(); });
  });
}

/* ---------- Audio murottal ---------- */
let audio = null, queue = [], qi = 0, playerRoot = null;
function playFrom(ayat, i, root) {
  stopAudio(); queue = ayat; qi = i; playerRoot = root;
  audio = new Audio(); audio.preload = 'auto';
  audio.onended = () => { qi++; if (qi < queue.length) playCur(); else { stopAudio(); toast('Murottal selesai'); } };
  audio.onerror = () => { toast('Audio gagal dimuat. Periksa internet.'); stopAudio(); };
  audio.onplay = audio.onpause = () => { const b = playerRoot?.querySelector('[data-pp]'); if (b) b.textContent = audio?.paused ? '▶' : '⏸'; };
  playCur();
}
function playCur() {
  const x = queue[qi]; if (!x || !audio) return;
  audio.src = audioUrl(x.n); audio.play().catch(() => {});
  const pl = playerRoot?.querySelector('#qplayer'); if (pl) pl.hidden = false;
  const now = playerRoot?.querySelector('#qnow'); if (now) now.innerHTML = `<b>${esc(surahInfo(x.s).name)} : ${x.a}</b><div class="muted">Mishary Alafasy</div>`;
  playerRoot?.querySelectorAll('.qayah.playing').forEach(e => e.classList.remove('playing'));
  const el = document.getElementById('q' + x.n); if (el) { el.classList.add('playing'); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
  const nx = queue[qi + 1]; if (nx) { const pre = new Audio(); pre.preload = 'auto'; pre.src = audioUrl(nx.n); }
}
export function stopAudio() {
  if (audio) { audio.onerror = audio.onended = audio.onpause = null; audio.pause(); audio.removeAttribute('src'); audio = null; }
  document.querySelectorAll('.qayah.playing').forEach(e => e.classList.remove('playing'));
  const pl = document.getElementById('qplayer'); if (pl) pl.hidden = true;
}
