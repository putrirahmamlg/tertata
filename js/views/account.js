import { store, local } from '../store.js';
import { isVoicePlus, voiceLimit, voiceUsedToday } from '../voice.js';
import { esc, topbar, toast, confirmSheet } from '../ui.js';
import { CONFIG } from '../config.js';
import { plansHTML, bindPlans, kunciHTML, pakaiKode, tambahanPopup, TAMBAHAN } from '../paywall.js';

const needCloud = (root, what) => {
  if (!store.cloudReady) { root.innerHTML = `<div class="empty"><div class="e">☁️</div><p>${what} membutuhkan server cloud yang belum dikonfigurasi.<br><span class="small">(Pemilik aplikasi: isi SUPABASE_URL & SUPABASE_ANON_KEY di <code>js/config.js</code>)</span></p></div>`; return true; }
  if (store.mode !== 'cloud') { root.innerHTML = `<div class="empty"><div class="e">🔐</div><p>${what} membutuhkan akun.</p><a class="btn" href="#/akun">Masuk / Daftar</a></div>`; return true; }
  return false;
};

export async function renderAccount(root) {
  topbar('Akun', { back: true });
  if (!store.cloudReady) return needCloud(root, 'Akun');
  if (store.mode === 'cloud') {
    const localTx = (await Promise.all(['transactions', 'goals', 'ibadah_logs', 'planner_pages'].map(t => local.all(t)))).reduce((a, x) => a + x.length, 0);
    root.innerHTML = `<div class="card"><p class="small muted">Masuk sebagai</p><h2>${esc(store.user.email)}</h2><p class="small muted">Data tersinkron otomatis ke semua perangkat yang login dengan akun ini.</p></div>
      ${localTx ? `<div class="card tint"><b>📦 Ada ${localTx} catatan dari mode tanpa akun</b><p class="small muted">Pindahkan ke akunmu supaya ikut tersinkron.</p><button class="btn sm" data-import>Pindahkan sekarang</button></div>` : ''}
      <a class="btn ghost block" style="margin-top:14px" href="#/sandi-baru">🔑 Ganti kata sandi</a>
      <button class="btn line block" style="margin-top:10px" data-out>Keluar</button>`;
    root.querySelector('[data-out]').onclick = async () => { if (await confirmSheet('Keluar dari akun?', 'Keluar')) { store.leaving = true; await store.sb.auth.signOut({ scope: 'local' }); location.hash = ''; location.reload(); } };
    root.querySelector('[data-import]')?.addEventListener('click', e => importLocal(e.target));
    return;
  }
  let mode = 'login';
  // browser di dalam WA/IG/FB sering tidak menyimpan login, jadi pengguna diminta masuk setiap kali membuka
  const inApp = /FBAN|FBAV|Instagram|WhatsApp|Line\/|TikTok|musical_ly|; wv\)/i.test(navigator.userAgent);
  const draw = () => {
    root.innerHTML = `<div class="center" style="margin:10px 0 18px"><div style="font-size:2.6rem">🌸</div><h2>${mode === 'login' ? 'Masuk ke akunmu' : 'Buat akun baru'}</h2></div>
      ${inApp ? '<div class="card tint small" style="margin-bottom:12px"><b>Supaya tidak diminta masuk terus</b><br>Kamu membuka Tertata dari dalam aplikasi lain. Ketuk menu ⋮ atau ⋯, pilih "Buka di Chrome/Safari", lalu masuk di sana.</div>' : ''}
      <div class="seg"><button data-m="login" class="${mode === 'login' ? 'on' : ''}">Masuk</button><button data-m="daftar" class="${mode === 'daftar' ? 'on' : ''}">Daftar</button></div>
      ${mode === 'daftar' ? `<label class="f">Nama panggilan</label><input class="input" id="nm" />` : ''}
      <label class="f">Email</label><input class="input" id="em" type="email" autocomplete="email" />
      <label class="f">Kata sandi</label><input class="input" id="pw" type="password" autocomplete="${mode === 'login' ? 'current-password' : 'new-password'}" placeholder="min. 6 karakter" />
      <button class="btn block" id="go" style="margin-top:18px">${mode === 'login' ? 'Masuk' : 'Daftar'}</button>
      ${mode === 'login' ? `<p class="center"><a href="#" class="small" data-forgot>Lupa kata sandi?</a></p>` : ''}
      ${!store.profile?.onboarded ? `<p class="center"><a href="#/beranda" class="small muted">← Kembali</a></p>` : ''}`;
    root.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { mode = b.dataset.m; draw(); });
    root.querySelector('[data-forgot]')?.addEventListener('click', async e => { e.preventDefault(); const em = root.querySelector('#em').value.trim(); if (!em) return toast('Isi email dulu');
      const { error } = await store.sb.auth.resetPasswordForEmail(em, { redirectTo: location.origin + location.pathname }); toast(error ? error.message : 'Link reset dikirim ke email'); });
    root.querySelector('#go').onclick = async () => {
      const email = root.querySelector('#em').value.trim(), password = root.querySelector('#pw').value, btn = root.querySelector('#go');
      if (!email || password.length < 6) return toast('Email & kata sandi (min. 6) wajib diisi');
      btn.disabled = true; btn.textContent = 'Memproses…';
      const res = mode === 'login' ? await store.sb.auth.signInWithPassword({ email, password })
        : await store.sb.auth.signUp({ email, password, options: { data: { name: root.querySelector('#nm').value.trim(), ...(store.organik ? { trial_start: store.trialStart || new Date().toISOString() } : {}) } } });
      if (res.error) { btn.disabled = false; btn.textContent = mode === 'login' ? 'Masuk' : 'Daftar'; return toast(trAuth(res.error.message)); }
      if (!res.data.session) { root.innerHTML = `<div class="empty"><div class="e">📬</div><p>Cek email <b>${esc(email)}</b> untuk konfirmasi, lalu kembali dan masuk.</p></div>`; return; }
      await store.enterCloud(res.data.user); location.hash = '#/beranda'; location.reload();
    };
  };
  draw();
}
export function renderNewPassword(root) {
  topbar('Kata sandi baru', { back: !store.recovery });
  if (store.mode !== 'cloud') { root.innerHTML = `<div class="empty"><div class="e">🔑</div><p>Link reset sudah kedaluwarsa atau belum masuk.<br>Minta link baru lewat "Lupa kata sandi?" di halaman Masuk.</p><a class="btn" href="#/akun">Ke halaman Masuk</a></div>`; return; }
  root.innerHTML = `<div class="center" style="margin:10px 0 18px"><div style="font-size:2.6rem">🔑</div><h2>Buat kata sandi baru</h2><p class="small muted">${esc(store.user.email)}</p></div>
    <label class="f">Kata sandi baru</label><input class="input" id="pw1" type="password" autocomplete="new-password" placeholder="min. 6 karakter" />
    <label class="f">Ulangi kata sandi baru</label><input class="input" id="pw2" type="password" autocomplete="new-password" />
    <button class="btn block" id="go" style="margin-top:18px">Simpan kata sandi</button>`;
  root.querySelector('#go').onclick = async () => {
    const a = root.querySelector('#pw1').value, b = root.querySelector('#pw2').value, btn = root.querySelector('#go');
    if (a.length < 6) return toast('Kata sandi minimal 6 karakter');
    if (a !== b) return toast('Kedua kata sandi belum sama');
    btn.disabled = true; btn.textContent = 'Menyimpan…';
    const { error } = await store.sb.auth.updateUser({ password: a });
    if (error) { btn.disabled = false; btn.textContent = 'Simpan kata sandi'; return toast(/different from the old/i.test(error.message) ? 'Kata sandi baru harus beda dari yang lama' : error.message); }
    store.recovery = false; toast('Kata sandi berhasil diganti ✅'); location.hash = '#/beranda';
  };
}

const trAuth = m => /invalid login/i.test(m) ? 'Email atau kata sandi salah' : /already registered/i.test(m) ? 'Email sudah terdaftar, silakan masuk' : m;

async function importLocal(btn) {
  btn.disabled = true; btn.textContent = 'Memindahkan…'; store.importing = true;
  const lc = await local.all('categories'), lt = await local.all('transactions'), lg = await local.all('goals');
  const wallet = store.data.wallets.find(w => w.owner_id === store.user.id && w.type === 'personal');
  const mine = store.data.categories.filter(c => c.owner_id === store.user.id);
  // kategori buatan sendiri ikut dibuat di akun, supaya pemasukan tidak masuk ke kategori pengeluaran
  const mapCat = async (id, type) => { const l = lc.find(c => c.id === id); if (!l) return (mine.find(c => c.type === type && /lain/i.test(c.name)) || mine.find(c => c.type === type))?.id;
    let c = mine.find(c => c.name === l.name && c.type === l.type);
    if (!c) mine.push(c = await store.save('categories', { ...l, id: undefined, owner_id: undefined }));
    return c.id; };
  try {
    for (const t of lt) {
      let receipt_path = null;
      if (t.receipt_path?.startsWith('local:')) { const r = await local.get('receipts', t.receipt_path.slice(6)); if (r) receipt_path = await store.saveReceipt(r.dataUrl); }
      await store.save('transactions', { ...t, wallet_id: wallet.id, category_id: t.category_id ? await mapCat(t.category_id, t.type) : null, receipt_path, owner_id: undefined, household_id: undefined });
      await local.del('transactions', t.id);
    }
    for (const g of lg) { await store.save('goals', { ...g, shared: false }); await local.del('goals', g.id); }
    // ibadah & planner: hari yang sudah punya catatan di akun tidak ditimpa
    for (const t of ['ibadah_logs', 'planner_pages']) for (const x of await local.all(t)) {
      const id = `${store.user.id}_${t === 'ibadah_logs' ? x.date : x.key}`;
      if (store.data[t].some(r => r.id === id)) continue;
      const row = { ...x, id, owner_id: undefined, household_id: undefined }; if (t === 'planner_pages') delete row.household_id;
      if (row.meta?.photo?.startsWith('local:')) { const r = await local.get('receipts', row.meta.photo.slice(6)); row.meta = { ...row.meta, photo: r ? await store.saveReceipt(r.dataUrl, { own: true }) : null }; }
      await store.save(t, row); await local.del(t, x.id);
    }
    toast('Data berhasil dipindahkan 🎉'); location.reload();
  } catch (e) { toast('Gagal: ' + e.message); btn.disabled = false; btn.textContent = 'Coba lagi'; store.importing = false; }
}

export function renderCouple(root) {
  topbar('Mode Pasangan', { back: true });
  const kunci = store.fiturTerkunci('berdua');
  if (kunci && store.mode !== 'cloud') { root.innerHTML = `${kunciHTML('berdua')}<div class="card"><b>Punya kode dari pasangan?</b><p class="small muted" style="margin:4px 0 10px">Daftar akun gratis dulu, lalu masukkan kodenya di sini.</p><a class="btn ghost block" href="#/akun">Masuk / Daftar akun</a></div>`; return bindPlans(root); }
  if (needCloud(root, 'Mode pasangan')) return;
  const h = store.household;
  if (h) {
    root.innerHTML = `<div class="card center"><div style="font-size:2.6rem">💑</div>
        <h2>${store.partner ? `Terhubung dengan ${esc(store.partner.name || 'pasangan')}` : 'Menunggu pasangan bergabung'}</h2>
        ${!store.partner ? `<p class="muted small">Minta pasanganmu install aplikasi ini, daftar, lalu masukkan kode berikut di menu Mode Pasangan:</p>
          <div style="font-size:2rem;font-weight:800;letter-spacing:.2em;font-family:var(--heading);margin:10px 0">${esc(h.invite_code)}</div>
          <button class="btn sm ghost" data-copy>📋 Salin kode</button> <button class="btn sm ghost" data-wa>💬 Kirim via WhatsApp</button>` : ''}</div>
      <div class="card"><b>Apa yang dibagikan?</b><ul class="small muted" style="padding-left:18px;margin:6px 0 0">
        <li>Transaksi di <b>Dompet Bersama</b> & target bersama, muncul real-time di dua HP</li>
        <li>Dompet pribadi tetap <b>privat</b>, tidak terlihat pasangan</li></ul></div>
      <button class="btn line block" style="margin-top:14px" data-leave>Putuskan koneksi</button>`;
    root.querySelector('[data-copy]')?.addEventListener('click', () => { navigator.clipboard?.writeText(h.invite_code); toast('Kode disalin'); });
    root.querySelector('[data-wa]')?.addEventListener('click', () => window.open('https://wa.me/?text=' + encodeURIComponent(`Yuk kelola keuangan bareng di ${CONFIG.APP_NAME}! Masukkan kode pasangan: ${h.invite_code}\n${location.origin + location.pathname}`)));
    root.querySelector('[data-leave]').onclick = async () => { if (!(await confirmSheet('Putuskan koneksi dengan pasangan?', 'Putuskan'))) return;
      const { error } = await store.sb.rpc('leave_household'); if (error) return toast(error.message); location.reload(); };
    return;
  }
  // coba gratis: membuat undangan terkunci, tetapi pasangan dari pemilik lisensi tetap bisa memasukkan kode
  root.innerHTML = `${kunci ? kunciHTML('berdua') : `<div class="center" style="margin:6px 0 16px"><div style="font-size:3rem">💑</div><h2>Kelola keuangan berdua</h2>
      <p class="muted small">Suami scan nota di kantor, istri langsung lihat di rumah. Ada dompet bersama, target bersama, dan tetap bisa punya dompet pribadi.</p></div>
    <div class="card"><b>Kamu yang mengundang?</b><p class="small muted">Buat kode lalu bagikan ke pasangan.</p><button class="btn block" data-create>Buat kode undangan</button></div>`}
    <div class="card"><b>Punya kode dari pasangan?</b><input class="input" id="code" placeholder="mis. A7K2Q9" maxlength="8" style="margin-top:10px;text-transform:uppercase;letter-spacing:.15em;text-align:center;font-weight:700"/>
      <button class="btn ghost block" style="margin-top:10px" data-join>Gabung</button></div>`;
  bindPlans(root);
  root.querySelector('[data-create]')?.addEventListener('click', async () => { const { error } = await store.sb.rpc('create_household'); if (error) return toast(error.message); await reload(); });
  root.querySelector('[data-join]').onclick = async () => { const code = root.querySelector('#code').value.trim().toUpperCase(); if (!code) return;
    const { error } = await store.sb.rpc('join_household', { p_code: code }); if (error) return toast(error.message); toast('Berhasil terhubung 💑'); await reload(); };
}
async function reload() { await store.refreshProfile(); await store.loadCloud(); store.subscribe(); store.emit(); }

// Fitur tambahan sekali bayar, tampil di halaman Lisensi untuk semua pemilik akun
const tambahanCard = () => { if (store.mode !== 'cloud') return '';
  const baris = (k, ket, tombol) => `<div class="row" style="margin-top:12px"><div style="font-size:1.5rem">${TAMBAHAN[k].ikon}</div><div class="grow"><b>${k === 'dokumen' ? 'Dokumen Penting' : 'Foto Jurnal'}</b><div class="small muted" ${k === 'foto' ? 'data-sisa' : ''}>${ket}</div></div>${tombol}</div>`;
  return `<div class="card"><b>Fitur tambahan</b>
    ${store.dokumenTerbuka() ? baris('dokumen', 'Sudah terbuka selamanya', '<a class="btn sm ghost" href="#/dokumen">Buka</a>') : baris('dokumen', `${CONFIG.PRICE_DOKUMEN}, sekali bayar`, '<button class="btn sm" data-tambahan="dokumen">Buka kunci</button>')}
    ${!CONFIG.FOTO_JATAH || store.fiturTerkunci('planner') ? '' : baris('foto', `${CONFIG.FOTO_GRATIS} foto gratis per bulan`, '<button class="btn sm ghost" data-tambahan="foto">Tambah</button>')}</div>`; };
const bindTambahan = root => { root.querySelectorAll('[data-tambahan]').forEach(b => b.onclick = () => tambahanPopup(b.dataset.tambahan, { selesai: () => renderLicense(root) }));
  const s = root.querySelector('[data-sisa]'); if (s) store.fotoSisa().then(x => { if (x) s.textContent = `Sisa ${x.gratis} gratis bulan ini${x.tambahan ? ` + ${x.tambahan} tambahan` : ''}`; }).catch(() => {}); };

export function renderLicense(root) {
  topbar('Lisensi & Scan AI', { back: true });
  if (!store.jalurCoba() && needCloud(root, 'Aktivasi lisensi')) return;
  const p = store.profile || {};
  if (store.isPremium()) {
    root.innerHTML = `<div class="hero center"><div style="font-size:2.4rem">✨</div><div class="big">${p.plan_expires_at ? 'Paket bulanan' : 'Lifetime'}</div>
      <div class="sub">${p.plan_expires_at ? 'Aktif sampai ' + new Date(p.plan_expires_at).toLocaleDateString('id-ID') : 'Aktif selamanya, terima kasih sudah mendukung!'}</div></div>
      <div class="card"><b>Kuota Scan AI</b><p class="small muted" style="margin:4px 0 0">${p.scan_month === new Date().toISOString().slice(0, 7) ? p.scan_count : 0} / ${CONFIG.AI_SCAN_QUOTA} scan bulan ini. Kuota diperbarui tiap awal bulan.</p></div>
      <div class="card"><b>🎙 Catat pakai suara</b><p class="small muted" style="margin:4px 0 0">${voiceUsedToday()} / ${voiceLimit()} rekaman hari ini.
        ${isVoicePlus() ? `Suara+ aktif sampai ${new Date(p.voice_plus_until).toLocaleDateString('id-ID')}.` : `Mau ${CONFIG.VOICE_PLUS_QUOTA}x sehari? <a href="${CONFIG.VOICE_PLUS_URL}" target="_blank" rel="noopener">Ambil Suara+ →</a>`}</p>
        <div class="row" style="gap:8px;margin-top:10px"><input class="input grow" id="vcode" placeholder="Kode Suara+" style="text-transform:uppercase;margin:0"/><button class="btn sm" data-vgo>Aktifkan</button></div></div>
      ${p.plan_expires_at ? `<div class="card"><b>Perpanjang atau pindah ke seumur hidup</b>${plansHTML()}<label class="f">Kode baru</label><input class="input" id="code" placeholder="Tempel kode dari email" style="text-transform:uppercase"/><button class="btn block" style="margin-top:10px" data-go>Aktifkan</button></div>` : ''}
      ${tambahanCard()}
      <a class="btn block" style="margin-top:12px" href="#/bonus">🎁 Buka bonus pembeli</a>`;
    bindPlans(root); bindCode(root); bindTambahan(root);
    root.querySelector('[data-vgo]').onclick = async () => { if (await pakaiKode(root.querySelector('#vcode').value)) renderLicense(root); };
    return;
  }
  if (store.jalurCoba()) return renderPlans(root);
  root.innerHTML = `<div class="card tint"><h2>✨ Buka fitur premium</h2><ul class="small" style="padding-left:18px">
      <li><b>Scan nota AI</b>: toko, tanggal, total & rincian item terbaca akurat</li><li>${CONFIG.AI_SCAN_QUOTA} scan AI per bulan</li><li>Semua fitur & tema baru di update berikutnya</li></ul></div>
    <div class="card"><b>Sudah punya kode lisensi?</b><input class="input" id="code" placeholder="TTA-XXXX-XXXX" style="margin-top:10px;text-transform:uppercase;text-align:center;letter-spacing:.1em;font-weight:700"/>
      <button class="btn block" style="margin-top:10px" data-go>Aktifkan</button></div>
    ${CONFIG.BUY_URL ? `<div class="card"><b>Belum punya kode?</b><p class="small muted" style="margin:4px 0 10px">Sekali bayar, tanpa biaya bulanan. Kode lisensi dikirim ke emailmu.</p><a class="btn line block" href="${CONFIG.BUY_URL}" target="_blank" rel="noopener">Beli lisensi</a></div>` : ''}${tambahanCard()}`;
  bindCode(root); bindTambahan(root);
}
function renderPlans(root) {
  const a = store.access();
  const status = a.state === 'trial' ? `Coba gratismu sisa ${a.days} hari.` : a.state === 'gratis' ? `${a.bulananHabis ? 'Masa aktif bulananmu sudah selesai. ' : ''}Versi gratis bisa dipakai terus. Paket membuka fitur yang terkunci.` : a.state === 'locked' ? (a.why === 'bulanan' ? 'Masa aktif bulananmu sudah selesai.' : 'Masa coba gratismu sudah selesai.') + ' Catatanmu aman dan tetap bisa dilihat. Scan AI dan catat suara gratis 1x sehari tetap ada untuk pemilik akun.' : '';
  const cloud = store.mode === 'cloud';
  root.innerHTML = `<div class="card tint"><h2>Pilih paket Tertata</h2>${status ? `<p class="small" style="margin:4px 0 0">${status}</p>` : ''}
      <ul class="small" style="padding-left:18px;margin:10px 0 0"><li><b>Planner & jurnal</b>, termasuk tulis tangan</li><li>Catat berdua dengan pasangan di dua HP</li><li>Grafik pengeluaran, transaksi rutin, dan target tabungan</li><li><b>Scan nota AI</b> ${CONFIG.AI_SCAN_QUOTA} kali per bulan</li><li>Catat pakai suara ${CONFIG.VOICE_QUOTA} kali sehari</li><li>Bonus ebook, printable, dan 25 stiker</li></ul>
      ${plansHTML()}<p class="small muted" style="margin:10px 0 0">Setelah bayar, kode lisensi dikirim ke emailmu.</p></div>
    <div class="card"><b>Sudah punya kode lisensi?</b>${cloud ? `<input class="input" id="code" placeholder="TTA-XXXX-XXXX" style="margin-top:10px;text-transform:uppercase;text-align:center;letter-spacing:.1em;font-weight:700"/>
      <button class="btn block" style="margin-top:10px" data-go>Aktifkan</button>` : `<p class="small muted" style="margin:4px 0 10px">Masuk atau daftar dulu, lalu masukkan kodenya. Catatan di HP ini bisa dipindahkan ke akunmu.</p><a class="btn block" href="#/akun">Masuk / Daftar akun</a>`}</div>${tambahanCard()}`;
  bindPlans(root); bindCode(root); bindTambahan(root);
}
function bindCode(root) {
  const go = root.querySelector('[data-go]'); if (!go) return;
  go.onclick = () => pakaiKode(root.querySelector('#code').value);
}

const BONUS_DIR = 'bonus/05a3766d7d/';
export const BONUSES = [
  ['💑', 'Uang Kita, Rencana Kita', 'Ebook panduan keuangan rumah tangga berdua · 14 hal.', 'Uang-Kita-Rencana-Kita.pdf'],
  ['🗂', 'Printable Planner Pack', 'Menu mingguan, daftar belanja, anggaran, tracker cicilan & habit · A4', 'Printable-Planner-Pack.pdf'],
  ['🤲', 'Doa Harian & Target Ibadah 30 Hari', 'Doa pilihan + pelacak ibadah 30 hari · 10 hal.', 'Doa-Harian-Target-Ibadah-30-Hari.pdf'],
];
export function renderBonus(root) {
  topbar('Bonus pembeli', { back: true });
  const ok = store.isPremium();
  root.innerHTML = `<div class="card tint"><h2>🎁 Bonus eksklusif</h2><p class="small muted" style="margin:6px 0 0">${ok ? 'Terima kasih sudah membeli Tertata! Unduh bonusmu di bawah ini.' : 'Bonus ini terbuka setelah lisensi aktif.'}</p></div>
    <div class="card"><div class="list">${BONUSES.map(([i, t, d, f]) => `<a class="item" ${ok ? `href="${BONUS_DIR}${f}" target="_blank" download` : 'href="#/lisensi"'} style="text-decoration:none;color:inherit"><div class="ico">${i}</div><div class="grow"><b>${t}</b><div class="small muted">${d}</div></div><span class="muted">${ok ? '⬇' : '🔒'}</span></a>`).join('')}
      <a class="item" href="${ok ? '#/planner' : '#/lisensi'}" style="text-decoration:none;color:inherit"><div class="ico">✨</div><div class="grow"><b>25 stiker eksklusif</b><div class="small muted">Langsung ada di alat Stiker pada kanvas Planner</div></div><span class="muted">${ok ? '›' : '🔒'}</span></a></div></div>
    ${ok ? '' : '<a class="btn block" href="#/lisensi">Masukkan kode lisensi</a>'}`;
}
