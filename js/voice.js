// Catat pakai suara: rekam ucapan (mis. "beli seblak 20 ribu") → AI Gemini di server → form transaksi terisi otomatis.
// Kuota harian dihitung di server (Edge Function voice-entry). Di HP hanya untuk tampilan sisa kuota.
import { store } from './store.js';
import { sheet, esc, rp, toast, fmtDay, haptic } from './ui.js';
import { myCategories } from './calc.js';
import { paywall, kunciSheet } from './paywall.js';
import { openTxForm } from './views/finance.js';
import { CONFIG } from './config.js';

const MAX_SEC = 15;
export const todayWIB = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
export const isVoicePlus = () => { const u = store.profile?.voice_plus_until; return !!u && new Date(u) > new Date(); };
export const voiceLimit = () => isVoicePlus() ? CONFIG.VOICE_PLUS_QUOTA : store.isPremium() ? CONFIG.VOICE_QUOTA : CONFIG.FREE_AI_DAILY;
export const voiceUsedToday = () => { const p = store.profile || {}; return p.voice_day === todayWIB() ? p.voice_count || 0 : 0; };
const quotaLeftLocal = () => Math.max(0, voiceLimit() - voiceUsedToday());

// Tawaran Suara+: kotak kecil yang bisa ditutup, hanya saat kuota harian habis (rekaman ke-3). Ditutup = tidak muncul lagi hari itu.
const OFFER_KEY = 'tertata-voiceplus-dismiss';
function offerBox() {
  if (isVoicePlus() || !CONFIG.VOICE_PLUS_URL || localStorage.getItem(OFFER_KEY) === todayWIB()) return '';
  return `<div class="card tint small" data-offer style="margin-top:12px;position:relative;padding-right:36px">
    <button data-offer-x aria-label="Tutup" style="position:absolute;top:6px;right:8px;border:0;background:none;font-size:1rem;color:var(--muted);cursor:pointer">✕</button>
    <b>Mau catat pakai suara lebih sering?</b><br>Dengan <b>Suara+</b>, kuotamu jadi ${CONFIG.VOICE_PLUS_QUOTA}x sehari selama 30 hari, cukup Rp15.000.
    <a href="${CONFIG.VOICE_PLUS_URL}" target="_blank" rel="noopener" style="display:block;margin-top:6px;font-weight:600">Lihat Suara+ →</a></div>`;
}

/* ---------- rekaman → WAV 16 kHz mono (format yang pasti dibaca Gemini, dari Android maupun iPhone) ---------- */
async function toWav(blob) {
  const AC = window.AudioContext || window.webkitAudioContext;
  const ac = new AC();
  const buf = await new Promise((res, rej) => blob.arrayBuffer().then(ab => ac.decodeAudioData(ab, res, rej), rej));
  ac.close?.();
  const rate = 16000, len = Math.ceil(buf.duration * rate);
  const off = new (window.OfflineAudioContext || window.webkitOfflineAudioContext)(1, len, rate);
  const src = off.createBufferSource(); src.buffer = buf; src.connect(off.destination); src.start();
  const pcm = (await off.startRendering()).getChannelData(0);
  const out = new DataView(new ArrayBuffer(44 + pcm.length * 2));
  const w = (o, s) => [...s].forEach((c, i) => out.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); out.setUint32(4, 36 + pcm.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true); out.setUint32(24, rate, true);
  out.setUint32(28, rate * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true); w(36, 'data'); out.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) { const s = Math.max(-1, Math.min(1, pcm[i])); out.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
  return new Blob([out], { type: 'audio/wav' });
}
const toB64 = blob => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.onerror = rej; r.readAsDataURL(blob); });

async function sendToAI(blob) {
  let audio, mime;
  try { audio = await toB64(await toWav(blob)); mime = 'audio/wav'; }
  catch { audio = await toB64(blob); mime = (blob.type || 'audio/webm').split(';')[0]; }
  const { data, error } = await store.sb.functions.invoke(store.jalurCoba() ? 'voice-gratis' : 'voice-entry', { body: {
    audio, mime, expense_categories: myCategories('expense').map(c => c.name), income_categories: myCategories('income').map(c => c.name) } });
  if (error) { let msg = error.message, body = {}; try { body = await error.context.json(); msg = body.error || msg; } catch {} const e = new Error(msg); e.quota_left = body.quota_left; throw e; }
  return data; // { transcript, transactions[], quota_left, limit }
}

function markUsed(left, limit = voiceLimit()) { store.profile = { ...(store.profile || {}), voice_day: todayWIB(), voice_count: limit - left }; }

/* ---------- tampilan ---------- */
export function openVoiceEntry() {
  if (store.fiturTerkunci('suara')) return kunciSheet('suara');
  const gratis = !store.isPremium() && !isVoicePlus();
  if (!store.aiAllowed() && store.blocked()) return;
  if (store.aiAllowed() && gratis && !quotaLeftLocal()) return paywall('suara');
  const daftar = store.jalurCoba() && store.mode !== 'cloud';
  if (!store.aiAllowed()) {
    return sheet(`<h2>🎙 Catat pakai suara</h2><p class="muted">Cukup bilang <b>"beli seblak 20 ribu"</b>, Tertata langsung mencatatnya. ${daftar ? 'Daftar akun gratis untuk mencobanya.' : 'Fitur ini khusus pemegang lisensi.'}</p>
      <a class="btn block" href="#/${daftar ? 'akun' : 'lisensi'}" style="margin-top:12px">${daftar ? 'Masuk / Daftar akun' : '✨ Aktifkan lisensi'}</a>`, (el, close) => el.querySelector('a').addEventListener('click', close));
  }
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    return sheet(`<h2>🎙 Catat pakai suara</h2><p class="muted">Browser ini belum mendukung rekam suara. Coba buka Tertata lewat Chrome (Android) atau Safari (iPhone) versi terbaru.</p>`);
  }
  let rec, stream, chunks = [], timer, sec = 0, closed = false;
  const stopAll = () => { clearInterval(timer); try { rec?.state === 'recording' && rec.stop(); } catch {} stream?.getTracks().forEach(t => t.stop()); };

  sheet('<div id="vz"></div>', (el, close) => {
    const box = el.querySelector('#vz');
    const bg = document.querySelector('#sheet-root .sheet-bg');
    const doClose = () => { closed = true; stopAll(); close(); };
    bg.onclick = doClose;

    const idle = (msg = '') => {
      const left = quotaLeftLocal();
      box.innerHTML = `<h2>🎙 Catat pakai suara</h2>
        <p class="small muted" style="margin:4px 0 0">Tekan tombol, lalu ucapkan transaksinya. Contoh:<br><i>"beli seblak 20 ribu"</i>, <i>"bensin 30 ribu sama parkir 2 ribu"</i>, <i>"kemarin dapat transferan 500 ribu"</i></p>
        ${msg ? `<div class="card tint small" style="margin-top:12px">${msg}</div>` : ''}
        <div class="center" style="margin:22px 0 8px"><button class="voice-btn" data-rec ${left ? '' : 'style="opacity:.45;box-shadow:none"'} aria-label="Mulai rekam">🎙</button></div>
        <p class="center small muted" style="margin:0">${left ? `Sisa hari ini: <b>${left}x</b> rekaman · maks ${MAX_SEC} detik` : `Kuota ${voiceLimit()}x hari ini sudah terpakai. Besok bisa lagi ya 😊`}</p><div data-offer-slot></div>`;
      box.querySelector('[data-rec]').addEventListener('click', () => left ? start() : showOffer());
    };
    const showOffer = () => {
      const slot = box.querySelector('[data-offer-slot]'); if (!slot) return;
      const html = offerBox(); if (!html) return toast('Kuota catat suara hari ini sudah habis');
      slot.innerHTML = html;
      slot.querySelector('[data-offer-x]').onclick = () => { localStorage.setItem(OFFER_KEY, todayWIB()); slot.innerHTML = ''; };
    };

    async function start() {
      try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }); }
      catch { return idle('🔇 Izin mikrofon ditolak. Buka pengaturan browser → izinkan mikrofon untuk Tertata, lalu coba lagi.'); }
      if (closed) return stopAll();
      chunks = []; sec = 0;
      const type = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm', 'audio/ogg'].find(t => MediaRecorder.isTypeSupported?.(t));
      rec = new MediaRecorder(stream, type ? { mimeType: type } : undefined);
      rec.ondataavailable = e => e.data.size && chunks.push(e.data);
      rec.onstop = () => { stream.getTracks().forEach(t => t.stop()); if (!closed) process(new Blob(chunks, { type: rec.mimeType || type || 'audio/webm' })); };
      rec.start(); haptic(20);
      box.innerHTML = `<h2>🎙 Mendengarkan…</h2><p class="small muted" style="margin:4px 0 0">Ucapkan transaksinya, lalu ketuk tombol untuk selesai.</p>
        <div class="center" style="margin:22px 0 8px"><button class="voice-btn rec" data-stop aria-label="Selesai">■</button></div>
        <p class="center" style="margin:0"><b id="vt">0</b><span class="small muted"> / ${MAX_SEC} detik</span></p>`;
      box.querySelector('[data-stop]').onclick = () => { clearInterval(timer); if (sec < 1) { setTimeout(() => rec.state === 'recording' && rec.stop(), 600); } else rec.stop(); };
      timer = setInterval(() => { sec++; const t = box.querySelector('#vt'); if (t) t.textContent = sec; if (sec >= MAX_SEC) { clearInterval(timer); rec.state === 'recording' && rec.stop(); } }, 1000);
    }

    async function process(blob) {
      box.innerHTML = `<div class="center" style="padding:24px 0"><div class="loader"></div><b>AI sedang mencatat…</b><p class="small muted">Biasanya 2–5 detik</p></div>`;
      let r;
      try { r = await sendToAI(blob); }
      catch (e) { if (e.quota_left === 0) { markUsed(0); if (closed) return; if (gratis) { doClose(); return paywall('suara'); } idle(); showOffer(); return; } return !closed && idle('😕 ' + esc(e.message)); }
      if (closed) return;
      markUsed(r.quota_left, r.limit);
      if (!r.transactions?.length) return idle(`🤔 Belum ada nominal yang terdengar${r.transcript ? `: <i>"${esc(r.transcript)}"</i>` : ''}. Coba sebut barang dan harganya, mis. "beli seblak 20 ribu".`);
      result(r);
    }

    function result(r) {
      if (r.transactions.length === 1) { doClose(); return openTxForm(toForm(r.transactions[0], r.transcript)); }
      closed = true; stopAll(); showList(r);
    }
    idle();
  });
}

function toForm(t, transcript) {
  const cats = myCategories(t.type);
  const c = cats.find(x => x.name.toLowerCase() === String(t.category).toLowerCase()) || cats.find(x => x.name === 'Lainnya') || cats[0];
  return { type: t.type, amount: t.amount, merchant: t.merchant, note: t.note, date: t.date, category_id: c?.id, _free: true, _source: `🎙 Dicatat dari suara: "${esc(transcript)}". Cek dulu sebelum simpan ya.` };
}

// Beberapa transaksi dalam satu rekaman: tampilkan daftar, bisa dicek satu-satu atau disimpan sekaligus
function showList(r, saved = new Set()) {
  const list = r.transactions;
  if (saved.size === list.length) return toast('Semua transaksi tercatat ✅');
  sheet(`<h2>🎙 ${list.length} transaksi terdengar</h2><p class="small muted" style="margin:4px 0 0"><i>"${esc(r.transcript)}"</i></p>
    <div class="list" style="margin-top:10px">${list.map((t, i) => `<div class="item"><div class="grow"><b>${esc(t.merchant || t.category)}</b><div class="small muted">${esc(t.category)} · ${fmtDay(t.date)}</div></div>
      <div class="amt ${t.type === 'income' ? 'in' : 'out'}">${t.type === 'income' ? '+' : '−'}${rp(t.amount)}</div>
      <button class="btn sm ${saved.has(i) ? 'ghost' : ''}" data-i="${i}" ${saved.has(i) ? 'disabled' : ''}>${saved.has(i) ? '✓' : 'Cek'}</button></div>`).join('')}</div>
    <button class="btn block" data-all style="margin-top:14px">Simpan ${saved.size ? 'sisanya' : 'semua'} (${list.length - saved.size})</button>
    <p class="center small muted" style="margin:8px 0 0">Sisa kuota suara hari ini: ${r.quota_left}x</p>`, (el, close) => {
    el.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { const i = +b.dataset.i; close();
      openTxForm(toForm(list[i], r.transcript), { onSaved: () => { saved.add(i); showList(r, saved); } }); });
    el.querySelector('[data-all]').onclick = async e => {
      const btn = e.currentTarget; btn.disabled = true; btn.textContent = 'Menyimpan…';
      const wallet_id = store.data.wallets[0]?.id;
      try {
        for (let i = 0; i < list.length; i++) if (!saved.has(i)) { const { _source, _free: free, ...row } = toForm(list[i], r.transcript); await store.save('transactions', { ...row, wallet_id }, { free }); saved.add(i); }
        close(); toast(`${list.length} transaksi tercatat ✅`);
      } catch (err) { toast('Gagal menyimpan: ' + (err.message || err)); btn.disabled = false; btn.textContent = 'Simpan sisanya'; }
    };
  });
}
