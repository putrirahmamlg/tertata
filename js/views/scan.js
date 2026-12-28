import { store } from '../store.js';
import { topbar, esc, toast, compressImage, todayISO } from '../ui.js';
import { scanWithAI, scanOffline } from '../ocr.js';
import { myCategories } from '../calc.js';
import { openTxForm } from './finance.js';
import { openVoiceEntry, todayWIB } from '../voice.js';
import { paywall, kunciHTML, bindPlans } from '../paywall.js';
import { CONFIG } from '../config.js';

// sisa jatah scan AI gratis hari ini untuk akun tanpa lisensi
const freeLeft = () => { const p = store.profile || {}; return Math.max(0, CONFIG.FREE_AI_DAILY - (p.scan_day === todayWIB() ? p.scan_day_count || 0 : 0)); };

export function renderScan(root) {
  topbar('Scan Nota');
  if (store.fiturTerkunci('scan')) { root.innerHTML = kunciHTML('scan'); return bindPlans(root); }
  const ai = store.aiAllowed();
  const gratis = ai && !store.isPremium();
  root.innerHTML = `
    <div class="card tint row" style="gap:12px"><div style="font-size:1.6rem">${ai ? '✨' : '📴'}</div>
      <div class="grow small">${ai ? `<b>${gratis ? `Scan AI gratis: sisa ${freeLeft()} hari ini` : 'Scan AI aktif'}</b><br>Toko, tanggal, total & rincian item terbaca otomatis.` : '<b>Mode OCR offline</b><br>Gratis, cocok untuk struk yang jelas. Total & tanggal terbaca otomatis, rincian item kadang meleset.'}</div></div>
    ${!ai ? `<a class="small" href="#/${store.jalurCoba() && store.mode !== 'cloud' ? 'akun' : 'lisensi'}" style="display:block;margin:8px 4px 0">✨ ${store.jalurCoba() && store.mode !== 'cloud' ? 'Daftar akun gratis untuk Scan AI yang lebih akurat' : 'Aktifkan Scan AI yang lebih akurat'} →</a>` : ''}
    <div id="stage" style="margin-top:14px">
      <div class="scan-drop"><div class="e">🧾</div><h2>Foto notamu</h2><p class="muted small">Letakkan struk di permukaan rata dan terang, pastikan semua tulisan masuk frame.</p>
        <div class="grid2" style="margin-top:14px">
          <label class="btn">📷 Kamera<input type="file" accept="image/*" capture="environment" hidden data-file /></label>
          <label class="btn ghost">🖼 Galeri<input type="file" accept="image/*" hidden data-file /></label></div></div>
      <button class="btn line block" data-voice style="margin-top:12px">🎙 Tidak ada nota? Catat pakai suara</button>
      <div class="card" style="margin-top:12px"><b>Tips biar akurat</b><ul class="small muted" style="margin:6px 0 0;padding-left:18px">
        <li>Hindari bayangan & lipatan</li><li>Foto tegak lurus dari atas</li><li>Struk thermal yang pudar sebaiknya segera difoto</li></ul></div>
    </div>`;
  root.querySelector('[data-voice]').onclick = () => openVoiceEntry();
  root.querySelectorAll('[data-file]').forEach(inp => inp.onchange = e => e.target.files[0] && process(e.target.files[0]));

  async function process(file, biasa = false) {
    const ai = !biasa && store.aiAllowed();
    if (!ai && store.blocked()) return;
    // jatah gratis habis: tawarkan paket. Selama belum terkunci, scan biasa tetap boleh dipakai.
    const habis = () => paywall('scan', store.locked() ? null : { label: 'Pakai scan biasa tanpa AI', go: () => process(file, true) });
    if (ai && gratis && !freeLeft()) return habis();
    const stage = root.querySelector('#stage');
    let dataUrl; try { dataUrl = await compressImage(file); } catch { return toast('Foto tidak bisa dibaca. Coba foto ulang atau pilih JPG/PNG.'); }
    stage.innerHTML = `<img class="preview" src="${dataUrl}" alt="Nota"/><div class="card center" style="margin-top:12px"><div class="loader"></div>
      <b id="st">${ai ? 'AI sedang membaca notamu…' : 'Menyiapkan mesin OCR…'}</b><p class="small muted" id="sub">${ai ? 'Biasanya 3–6 detik' : 'Pertama kali butuh internet untuk mengunduh data bahasa'}</p></div>`;
    const st = stage.querySelector('#st'), sub = stage.querySelector('#sub');
    let r, source;
    try {
      if (ai) { r = await scanWithAI(dataUrl); source = `✨ Dibaca oleh AI${r.quota_left != null ? ` · sisa kuota ${gratis ? 'hari' : 'bulan'} ini ${r.quota_left}` : ''}. Cek dulu sebelum simpan ya.`;
        if (gratis) store.profile = { ...store.profile, scan_day: todayWIB(), scan_day_count: CONFIG.FREE_AI_DAILY - r.quota_left }; }
      else throw new Error('offline');
    } catch (e) {
      if (e.freeUsed) { store.profile = { ...store.profile, scan_day: todayWIB(), scan_day_count: CONFIG.FREE_AI_DAILY }; renderScan(root); return habis(); }
      if (ai) toast('Scan AI gagal: ' + e.message + '. Beralih ke OCR offline…');
      try {
        r = await scanOffline(dataUrl, p => { st.textContent = `Membaca tulisan… ${Math.round(p * 100)}%`; sub.textContent = 'Proses di HP-mu, tanpa kirim data'; });
        source = '📴 Dibaca OCR offline. Mohon cek jumlah & kategori sebelum simpan.';
      } catch (e2) { stage.innerHTML = `<div class="empty"><div class="e">😕</div><p>${esc(e2.message)}</p><button class="btn" onclick="location.reload()">Coba lagi</button></div>`; return; }
    }
    const cats = myCategories('expense');
    const cat = cats.find(c => c.name === r.category_hint) || cats.find(c => c.name === 'Belanja Harian') || cats[0];
    stage.innerHTML = `<img class="preview" src="${dataUrl}" alt="Nota"/>
      <div class="card" style="margin-top:12px"><div class="row between"><b>${esc(r.merchant || 'Toko tidak terbaca')}</b><span class="badge">${r.total ? 'Terbaca' : 'Perlu dicek'}</span></div>
      <p class="small muted" style="margin:4px 0 0">${r.items?.length || 0} item · ${r.date || 'tanggal tidak terbaca (pakai hari ini)'}</p>
      <button class="btn block" style="margin-top:12px" data-review>Lanjut cek & simpan</button>
      <label class="btn line block" style="margin-top:8px">📷 Foto ulang<input type="file" accept="image/*" capture="environment" hidden data-file /></label></div>`;
    stage.querySelector('[data-file]').onchange = e => e.target.files[0] && process(e.target.files[0]);
    const open = () => openTxForm({ type: 'expense', amount: r.total || 0, merchant: r.merchant || '', date: r.date && r.date <= todayISO() ? r.date : todayISO(),
      items: (r.items || []).map(i => ({ name: String(i.name || '').slice(0, 60), qty: +i.qty || 1, price: +i.price || 0 })), category_id: cat?.id, receipt_data: dataUrl, _free: ai, _source: source },
      { onSaved: () => (location.hash = '#/keuangan') });
    stage.querySelector('[data-review]').onclick = open;
    open();
  }
}
