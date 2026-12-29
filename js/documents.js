// Dokumen penting: foto/PDF di penyimpanan privat Supabase (bucket "documents"), hanya bisa dibaca pemilik akunnya.
// Tidak ikut store.TABLES supaya aplikasi tetap terbuka walau migration-dokumen.sql belum dijalankan.
import { store, uid } from './store.js';
import { compressImage } from './ui.js';

export const FOLDERS = [['Identitas', '🪪', 'KTP, KK, SIM, paspor'], ['Keluarga', '👨‍👩‍👧', 'Buku nikah, akta lahir'], ['Pendidikan', '🎓', 'Ijazah, rapor, sertifikat'],
  ['Rumah & Kendaraan', '🏠', 'Sertifikat, BPKB, STNK'], ['Kesehatan', '🩺', 'BPJS, hasil lab, resep'], ['Keuangan', '💳', 'Polis, kontrak, bukti bayar'], ['Lainnya', '📁', 'Dokumen lain']];
// Angka ini juga dijaga server (migration-dokumen.sql); ubah keduanya bersamaan.
export const MB = 1048576, MAX_FILE = 4 * MB, MAX_TOTAL = 10 * MB, MAX_PAGES = 6;
export const BATAS = `Kapasitas ${MAX_TOTAL / MB} MB per akun, maksimal ${MAX_FILE / MB} MB per berkas`;

let cache = null, owner = null;
const bucket = () => store.sb.storage.from('documents');
const fail = e => { throw new Error(/fetch|network|load failed/i.test(e.message || '') ? 'Periksa koneksi internet' : /row-level security|exceeded/i.test(e.message || '') ? 'Ruang penyimpanan sedang penuh' : e.message || String(e)); };

export async function loadDocs(force) {
  if (cache && !force && owner === store.user.id) return cache;
  const { data, error } = await store.sb.from('documents').select('*').order('created_at', { ascending: false });
  if (error) fail(error);
  owner = store.user.id; return cache = data;
}
export const usedBytes = docs => docs.reduce((a, d) => a + d.files.reduce((b, f) => b + f.size, 0), 0);
export const fmtSize = n => n >= MB ? (n / MB).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';

// Berkas pilihan pengguna → { blob, type, size }. Foto dikecilkan, PDF dibiarkan utuh.
export async function prepareFile(file) {
  if (file.type === 'application/pdf' || /\.pdf$/i.test(file.name)) {
    if (file.size > MAX_FILE) throw new Error(`PDF maksimal ${MAX_FILE / MB} MB`);
    return { blob: file.slice(0, file.size, 'application/pdf'), type: 'application/pdf', size: file.size };
  }
  let url; try { url = await compressImage(file, 2000, 0.82); } catch { throw new Error('Berkas ini tidak bisa dibaca. Pilih foto atau PDF.'); }
  const blob = await (await fetch(url)).blob();
  return { blob, type: 'image/jpeg', size: blob.size };
}

export async function addDoc({ title, folder, files }) {
  const id = uid(), done = [];
  try {
    for (const f of files) {
      const path = `${store.user.id}/${id}/${uid()}.${f.type === 'application/pdf' ? 'pdf' : 'jpg'}`;
      const { error } = await bucket().upload(path, f.blob, { contentType: f.type }); if (error) throw error;
      done.push({ path, type: f.type, size: f.size });
    }
    const { data, error } = await store.sb.from('documents').insert({ id, owner_id: store.user.id, title, folder, files: done }).select().single();
    if (error) throw error;
    cache = [data, ...(cache || [])]; return data;
  } catch (e) { if (done.length) await bucket().remove(done.map(f => f.path)).catch(() => {}); fail(e); }
}
export async function updateDoc(id, patch) {
  const { data, error } = await store.sb.from('documents').update(patch).eq('id', id).select().single(); if (error) fail(error);
  cache = cache.map(d => d.id === id ? data : d); return data;
}
export async function removeDoc(doc) {
  const { error } = await bucket().remove(doc.files.map(f => f.path)); if (error) fail(error);
  const r = await store.sb.from('documents').delete().eq('id', doc.id); if (r.error) fail(r.error);
  cache = cache.filter(d => d.id !== doc.id);
}
// diunduh dengan login pengguna, tanpa membuat link yang bisa diteruskan ke orang lain
export async function fileBlob(f) { const { data, error } = await bucket().download(f.path); if (error) fail(error); return new Blob([data], { type: f.type }); }
