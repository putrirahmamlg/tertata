// "Mulai dari awal": mengosongkan catatan satu akun tanpa menyentuh lisensi, Dokumen Penting, dan data milik berdua.
// Tanpa SQL tambahan: hanya memakai hak hapus yang sudah dimiliki pengguna atas barisnya sendiri. Aman diulang bila terputus di tengah.
import { store, local, uid, DEFAULT_CATEGORIES } from './store.js';

const ok = r => { if (r.error) throw r.error; return r.data; };
const chunk = (a, n = 100) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

// Semua berkas di folder pribadi pengguna (foto nota & jurnal), termasuk yang catatannya sudah lama dihapus.
async function ownFiles(bucket, dir) {
  const out = [], N = 1000;
  for (let i = 0; ; i += N) {
    const l = ok(await bucket.list(dir, { limit: N, offset: i }));
    for (const f of l) f.id ? out.push(`${dir}/${f.name}`) : out.push(...await ownFiles(bucket, `${dir}/${f.name}`));
    if (l.length < N) return out;
  }
}

// step(teks) dipanggil tiap tahap. Mengembalikan { berdua }: true bila masih ada catatan bersama yang sengaja dibiarkan.
export async function resetAccount(step = () => {}) {
  const { sb } = store, me = store.user.id, mine = t => sb.from(t).delete().eq('owner_id', me);
  step('Memeriksa akunmu…');
  // Dibaca ulang dari server: gagal membaca tidak boleh dianggap "tidak punya pasangan".
  const { household_id: house } = ok(await sb.from('profiles').select('household_id').eq('id', me).single());
  const partner = house ? ok(await sb.from('profiles').select('id').eq('household_id', house).neq('id', me)).length > 0 : false;
  // Baris ber-household_id terlihat oleh pasangan, jadi dibiarkan. Kecuali undangannya belum pernah dipakai siapa pun.
  const shared = r => !!r.household_id && !(r.household_id === house && !partner);
  const before = { tx: await store._all('transactions'), pages: await store._all('planner_pages') };

  // Aturan transaksi rutin dibersihkan paling dulu supaya tidak mencatat ulang di tengah proses.
  const planner = { kat_tabungan: true }; // penanda kategori bawaan "Tabungan & Investasi" (store.addSavingsCategory)
  ok(await sb.from('profiles').update({ planner, ibadah: {} }).eq('id', me));
  store.profile = { ...store.profile, planner, ibadah: {} };

  // Foto lebih dulu: alamatnya hanya diketahui selama catatannya masih ada.
  step('Menghapus foto…');
  const bucket = sb.storage.from('receipts');
  const kept = new Set(before.tx.filter(t => t.owner_id !== me || shared(t)).map(t => t.receipt_path).filter(Boolean));
  const gone = [...before.tx.filter(t => t.owner_id === me).map(t => t.receipt_path), ...before.pages.map(p => p.meta?.photo)].filter(Boolean);
  const files = [...new Set([...gone, ...await ownFiles(bucket, me)])].filter(p => !kept.has(p));
  for (const c of chunk(files)) ok(await bucket.remove(c));

  step('Menghapus catatan…');
  for (const t of ['transactions', 'goals']) {
    ok(await mine(t).is('household_id', null));
    if (house && !partner) ok(await mine(t).eq('household_id', house));
  }
  for (const t of ['ibadah_logs', 'planner_pages']) ok(await mine(t));

  step('Menyiapkan dompet dan kategori awal…');
  // Kategori bawaan dikembalikan ke isi awalnya. Kategori buatan sendiri yang masih dipakai transaksi bersama tidak dihapus,
  // supaya catatan di HP pasangan tidak berubah menjadi "Lainnya".
  const used = new Set((await store._all('transactions')).map(t => t.category_id));
  const cats = (await store._all('categories')).filter(c => c.owner_id === me), pick = new Set();
  const rows = DEFAULT_CATEGORIES.map(d => {
    const same = cats.filter(c => c.name === d.name && c.type === d.type), c = same.find(x => used.has(x.id)) || same[0];
    if (c) pick.add(c.id);
    return { ...d, id: c?.id || uid(), owner_id: me };
  });
  ok(await sb.from('categories').upsert(rows));
  for (const c of chunk(cats.filter(c => !pick.has(c.id) && !used.has(c.id)).map(c => c.id))) ok(await mine('categories').in('id', c));
  // Dompet baru dibuat sebelum yang lama dihapus, jadi akun tidak pernah tanpa dompet.
  const wallet = uid();
  ok(await sb.from('wallets').insert({ id: wallet, name: 'Dompet Pribadi', icon: '👛', type: 'personal', owner_id: me }));
  ok(await mine('wallets').is('household_id', null).neq('id', wallet));

  // Setelan yang hanya tersimpan di HP ini
  await local.del('kv', 'stickers').catch(() => {});
  try { ['tertata-reminder', 'quran_prefs'].forEach(k => localStorage.removeItem(k)); sessionStorage.clear(); } catch {}
  // Paling akhir: bila terputus sebelum ini, tombolnya masih bisa ditekan lagi dari Pengaturan.
  ok(await sb.from('profiles').update({ theme: {}, home_widgets: null, onboarded: false }).eq('id', me));
  return { berdua: partner };
}
