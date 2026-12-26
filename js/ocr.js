// Pembaca nota: (1) AI via Supabase Edge Function untuk pemegang lisensi, (2) OCR offline (Tesseract) untuk semua.
import { store } from './store.js';

/* ---------- AI ---------- */
export async function scanWithAI(dataUrl) {
  const { data, error } = await store.sb.functions.invoke(store.jalurCoba() ? 'scan-gratis' : 'scan-receipt', { body: { image: dataUrl.split(',')[1], mime: 'image/jpeg' } });
  if (error) { let msg = error.message, body = {}; try { body = await error.context.json(); msg = body.error || msg; } catch {} throw Object.assign(new Error(msg), { freeUsed: !!body.free_used }); }
  return data; // { merchant, date, total, items[], category_hint, quota_left }
}

/* ---------- OCR offline ---------- */
let tessP;
function loadTesseract() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  return (tessP ||= new Promise((res, rej) => { const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js'; s.onload = () => res(window.Tesseract); s.onerror = () => rej(new Error('Gagal memuat mesin OCR (butuh internet untuk pertama kali)')); document.head.appendChild(s); }));
}
function preprocess(dataUrl) {
  return new Promise(res => { const img = new Image(); img.onload = () => {
    const s = Math.min(1, 1800 / Math.max(img.width, img.height)); const c = document.createElement('canvas');
    c.width = img.width * s; c.height = img.height * s; const x = c.getContext('2d'); x.drawImage(img, 0, 0, c.width, c.height);
    const d = x.getImageData(0, 0, c.width, c.height), p = d.data;
    for (let i = 0; i < p.length; i += 4) { let g = 0.299 * p[i] + 0.587 * p[i + 1] + 0.114 * p[i + 2]; g = (g - 128) * 1.6 + 140; g = g < 0 ? 0 : g > 255 ? 255 : g; p[i] = p[i + 1] = p[i + 2] = g; }
    x.putImageData(d, 0, 0); res(c.toDataURL('image/png')); }; img.src = dataUrl; });
}
export async function scanOffline(dataUrl, onProgress) {
  const T = await loadTesseract();
  const img = await preprocess(dataUrl);
  const { data } = await T.recognize(img, 'ind+eng', { logger: m => m.status === 'recognizing text' && onProgress?.(m.progress) });
  return { ...parseReceipt(data.text), raw: data.text };
}

/* ---------- Parser struk Indonesia ---------- */
const AMT = /(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{2})?|\d{4,9})(?![\d])/gi;
export function toNumber(s) {
  s = s.replace(/rp\.?\s*/i, '').trim();
  const m = s.match(/^(\d{1,3}(?:[.,]\d{3})+)([.,]\d{2})?$/);
  if (m) return Number(m[1].replace(/[.,]/g, ''));
  return Number(s.replace(/[^\d]/g, '')) || 0;
}
const BULAN = { jan: 1, feb: 2, peb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, agu: 8, agt: 8, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, nop: 11, des: 12, dec: 12 };
export function parseDate(text) {
  const pad = n => String(n).padStart(2, '0');
  const fix = y => (y < 100 ? 2000 + y : y);
  const ok = (y, m, d) => m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 2015 && y <= 2100;
  let m = text.match(/\b(20\d{2})[-/.](\d{1,2})[-/.](\d{1,2})\b/);
  if (m && ok(+m[1], +m[2], +m[3])) return `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
  m = text.match(/\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/);
  if (m && ok(fix(+m[3]), +m[2], +m[1])) return `${fix(+m[3])}-${pad(m[2])}-${pad(m[1])}`;
  m = text.match(/\b(\d{1,2})[\s-]*(jan|feb|peb|mar|apr|mei|may|jun|jul|agu|agt|aug|sep|okt|oct|nov|nop|des|dec)[a-z]*[\s-]*(\d{2,4})\b/i);
  if (m && ok(fix(+m[3]), BULAN[m[2].toLowerCase()], +m[1])) return `${fix(+m[3])}-${pad(BULAN[m[2].toLowerCase()])}-${pad(m[1])}`;
  return null;
}
const TOTAL_KEYS = [/grand\s*total/i, /total\s*(belanja|bayar|tagihan|harga|pembayaran|item)?/i, /jumlah\s*(bayar|total)?/i, /tagihan/i, /amount\s*due/i, /netto|net\s*total/i];
const SKIP_KEYS = /(tunai|cash|kembali|kembalian|change|bayar\s*:?\s*$|debit|kredit|card|diskon|disc|hemat|ppn|pajak|tax|dpp|subtotal|sub\s*total|poin|point|member|npwp|telp|telepon|hp|no\.|kasir|struk|trans|harga\s*jual|harga\s*\/|volume|waktu|tanggal|tgl|jam)/i;

export function parseReceipt(text) {
  const lines = text.split(/\r?\n/).map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const amountsIn = l => [...l.matchAll(AMT)].map(m => toNumber(m[0])).filter(n => n >= 100 && n < 1e9);
  // total
  let total = 0, totalIdx = -1;
  outer: for (const key of TOTAL_KEYS) for (let i = lines.length - 1; i >= 0; i--) {
    const l = lines[i]; if (!key.test(l) || /sub\s*total/i.test(l)) continue;
    const a = amountsIn(l).length ? amountsIn(l) : amountsIn(lines[i + 1] || '');
    if (a.length) { total = a[a.length - 1]; totalIdx = i; break outer; }
  }
  if (!total) { const cand = lines.filter(l => !SKIP_KEYS.test(l)).flatMap(amountsIn); total = cand.length ? Math.max(...cand) : 0; }
  // merchant: baris awal yang mayoritas huruf
  const brand = lines.slice(0, 6).join(' ').match(BRANDS);
  const merchant = (brand ? brand[0].replace(/\b\w/g, c => c.toUpperCase()) : lines.slice(0, 5).find(l => /[a-z]{3,}/i.test(l) && (l.match(/[a-z]/gi) || []).length / l.length > 0.45 && !/struk|receipt|jl\.|jalan|telp|npwp/i.test(l)) || '').replace(/[^\w&'.\- ]/g, '').trim().slice(0, 40);
  // item: baris berisi teks + harga, sebelum total
  const items = [];
  const end = totalIdx > 0 ? totalIdx : lines.length;
  for (let i = 1; i < end; i++) {
    const l = lines[i]; if (SKIP_KEYS.test(l) || TOTAL_KEYS.some(k => k.test(l)) || parseDate(l)) continue;
    const a = amountsIn(l); const name = l.replace(AMT, '').replace(/\b\d+\s*[xX@]\b|[xX@]\s*\d+|[^a-zA-Z0-9 &'.\-]/g, ' ').replace(/\s+/g, ' ').replace(/(\s\d{1,3})+\s*$/, '').trim();
    if (a.length && /[a-z]{3,}/i.test(name) && a[a.length - 1] <= (total || Infinity)) {
      const q = l.match(/\b(\d{1,3})\s*[xX@]/) || l.match(/[xX]\s*(\d{1,3})\b/);
      items.push({ name: name.slice(0, 40), qty: q ? +q[1] : 1, price: a[a.length - 1] });
    }
  }
  return { merchant, date: parseDate(text), total, items: items.slice(0, 40), category_hint: guessCategory(merchant + ' ' + items.map(i => i.name).join(' ')) };
}

const BRANDS = /\b(indomaret|alfamart|alfamidi|superindo|hypermart|transmart|lawson|family ?mart|circle ?k|pertamina|shell|kimia farma|guardian|watsons|starbucks|kopi kenangan|janji jiwa|mcdonald'?s|kfc|hokben|gramedia|matahari)\b/i;
const CAT_RULES = [
  ['Tabungan & Investasi', /\btabungan\b|nabung|investasi|reksa ?dana|\bsaham\b|deposito/i],
  ['Belanja Harian', /indomaret|alfamart|alfamidi|superindo|hypermart|transmart|giant|lotte|hero|super ?market|minimarket|toko|grosir|sembako|lawson|family ?mart|circle ?k/i],
  ['Makan & Minum', /resto|restoran|rumah makan|warung|cafe|kafe|coffee|kopi|bakso|mie|ayam|sate|pizza|burger|kfc|mcd|mcdonald|starbucks|janji jiwa|kenangan|chatime|hokben|solaria|bakery|roti|martabak|nasi|food|\beat|\bteh\b|boba|richeese|wingstop|gacoan/i],
  ['Transportasi', /pertamina|shell|spbu|bp ?akr|vivo|gojek|grab|maxim|parkir|\btol\b|e-?toll|krl|mrt|transjakarta|\bkai\b|bensin|pertalite|pertamax/i],
  ['Kesehatan', /apotek|apotik|kimia farma|k-24|century|guardian|watsons|klinik|rumah sakit|rs |dokter|\blab/i],
  ['Tagihan', /pln|token|listrik|pdam|telkom|indihome|pulsa|internet|bpjs|wifi/i],
  ['Fashion & Diri', /fashion|uniqlo|h&m|zara|matahari|sepatu|baju|salon|barber|kosmetik|sociolla|skincare/i],
  ['Pendidikan & Anak', /gramedia|buku|sekolah|kursus|\bles\b|toys|mainan|baby|bayi|susu formula/i],
  ['Hiburan', /cinema|xxi|cgv|bioskop|netflix|spotify|game|karaoke|timezone/i],
];
export function guessCategory(text) { for (const [n, re] of CAT_RULES) if (re.test(text)) return n; return null; }
