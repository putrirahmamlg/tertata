// Lapisan data terpadu: Mode Lokal (IndexedDB di HP) atau Mode Cloud (Supabase + realtime).
import { CONFIG } from './config.js';

const TABLES = ['wallets', 'categories', 'transactions', 'goals', 'ibadah_logs', 'planner_pages'];
export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now() + Math.random().toString(16).slice(2));

// ID tetap dari sebuah teks: dua HP yang dibuka bersamaan tidak membuat data dobel.
export async function fixedId(s) {
  if (!crypto.subtle) return undefined;
  const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

export const DEFAULT_CATEGORIES = [
  ['Makan & Minum', '🍜', '#F4A261', 'expense', 1500000], ['Belanja Harian', '🛒', '#E76F51', 'expense', 1000000],
  ['Transportasi', '🛵', '#2A9D8F', 'expense', 500000], ['Tagihan', '💡', '#E9C46A', 'expense', 750000],
  ['Kesehatan', '💊', '#90BE6D', 'expense', 300000], ['Fashion & Diri', '👗', '#F28482', 'expense', 300000],
  ['Hiburan', '🎬', '#9D8DF1', 'expense', 300000], ['Pendidikan & Anak', '🎒', '#4D96FF', 'expense', 500000],
  ['Sedekah & Zakat', '🤲', '#43AA8B', 'expense', 0],
  ['Tabungan & Investasi', '💰', '#2F8F9D', 'expense', 0], ['Lainnya', '📦', '#ADB5BD', 'expense', 0],
  ['Gaji', '💼', '#43AA8B', 'income', 0], ['Usaha / Jualan', '🏪', '#57CC99', 'income', 0], ['Pemasukan Lain', '🎁', '#80ED99', 'income', 0],
].map(([name, icon, color, type, budget], i) => ({ name, icon, color, type, budget, sort: i }));
const SAVINGS = DEFAULT_CATEGORIES.find(c => c.name === 'Tabungan & Investasi');
const LIKE_SAVINGS = /tabung|nabung|saving|invest|reksa ?dana|saham|deposito|dana darurat|logam mulia/i; // kategori serupa buatan pengguna

/* ---------- IndexedDB kecil ---------- */
let _db;
function idb() {
  if (_db) return _db;
  _db = new Promise((res, rej) => {
    const r = indexedDB.open('tertata', 3);
    r.onupgradeneeded = () => { [...TABLES, 'receipts', 'kv'].forEach(t => r.result.objectStoreNames.contains(t) || r.result.createObjectStore(t, { keyPath: t === 'kv' ? 'k' : 'id' })); };
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
  return _db;
}
async function tx(store, mode, fn) {
  const db = await idb();
  return new Promise((res, rej) => { const t = db.transaction(store, mode); const s = t.objectStore(store); const out = fn(s); t.oncomplete = () => res(out?.result ?? out); t.onerror = () => rej(t.error); });
}
export const local = {
  all: s => tx(s, 'readonly', st => st.getAll()),
  get: (s, k) => tx(s, 'readonly', st => st.get(k)),
  put: (s, v) => tx(s, 'readwrite', st => st.put(v)),
  del: (s, k) => tx(s, 'readwrite', st => st.delete(k)),
  clear: s => tx(s, 'readwrite', st => st.clear()),
};
export const kv = { get: async k => (await local.get('kv', k))?.v, set: (k, v) => local.put('kv', { k, v }) };

/* ---------- Jalur ke Supabase lewat domain Tertata ----------
   Beberapa provider internet memblokir *.supabase.co. Semua panggilan HTTP (login, data, RPC,
   storage, scan AI) diarahkan ke /sb/... di domain Tertata sendiri, lalu Vercel meneruskannya
   ke Supabase (lihat vercel.json). SUPABASE_URL tetap dipakai sebagai identitas proyek supaya
   sesi login yang sudah ada tidak hilang. */
const SB_ORIGIN = CONFIG.SUPABASE_URL ? new URL(CONFIG.SUPABASE_URL).origin : '';
const SB_PROXY = CONFIG.SUPABASE_PROXY && SB_ORIGIN ? new URL(CONFIG.SUPABASE_PROXY, location.origin).href.replace(/\/$/, '') : '';
export const viaProxy = u => (SB_PROXY && typeof u === 'string' && u.startsWith(SB_ORIGIN + '/')) ? SB_PROXY + u.slice(SB_ORIGIN.length) : u;
// Perpanjangan login (token berlaku 1 jam). Pustaka Supabase menghapus login pada jawaban apa pun yang bukan
// gangguan jaringan, termasuk "terlalu banyak permintaan" (429) atau halaman blokir provider. Di sini hanya penolakan
// yang memang berarti login sudah tidak berlaku yang diteruskan; sisanya dianggap gangguan sementara (503).
const LOGIN_DEAD = /refresh_token_not_found|refresh_token_already_used|session_not_found|session_expired|user_not_found|user_banned|invalid refresh token/i;
const within = ms => (AbortSignal.timeout ? { signal: AbortSignal.timeout(ms) } : {});
async function refreshLogin(url, init) {
  for (const u of new Set([viaProxy(url), url])) { // lewat domain Tertata dulu, lalu langsung ke Supabase
    try {
      const r = await fetch(u, { ...init, ...within(u === url ? 6000 : 12000) }); const body = await r.clone().text();
      let j; try { j = JSON.parse(body); } catch {}
      if ((r.ok && j?.access_token) || (!r.ok && j && LOGIN_DEAD.test(body))) return r;
    } catch {}
  }
  return new Response('{"msg":"Server belum bisa dihubungi"}', { status: 503, headers: { 'Content-Type': 'application/json' } });
}
function proxyFetch(input, init) {
  if (typeof input === 'string' && input.includes('/auth/v1/token?grant_type=refresh_token')) return refreshLogin(input, init);
  if (typeof input === 'string') return fetch(viaProxy(input), init);
  if (input instanceof URL) return fetch(viaProxy(input.href), init);
  if (input instanceof Request && viaProxy(input.url) !== input.url) return fetch(new Request(viaProxy(input.url), input), init);
  return fetch(input, init);
}
// pustaka Supabase disimpan di aplikasi sendiri (tidak bergantung pada CDN luar)
function loadSupabaseLib() {
  if (window.supabase?.createClient) return Promise.resolve(window.supabase);
  return new Promise((res, rej) => {
    const sc = document.createElement('script'); sc.src = new URL('vendor/supabase-2.120.1.js', import.meta.url).href;
    sc.onload = () => window.supabase?.createClient ? res(window.supabase) : rej(new Error('supabase-js gagal dimuat'));
    sc.onerror = () => rej(new Error('supabase-js gagal dimuat')); document.head.appendChild(sc);
  });
}

/* ---------- Store ---------- */
const listeners = new Set();
const PROFILE_COLS = ['name', 'theme', 'home_widgets', 'onboarded', 'ibadah', 'planner'];
const bulanIni = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 7); // WIB, sama dengan server
const pending = new Map(); // 'tabel:id' → simpanan terakhir yang masih berjalan
const lastSaved = new Map(); // 'tabel:id' → waktu selesai simpan
let profileJob = Promise.resolve(), profilePending = 0, profileAt = 0;
const saveError = e => Object.assign(new Error(/fetch|network|load failed/i.test(e.message || '') ? 'Periksa koneksi internet' : e.message || String(e)), { saveFailed: true });
const active = p => !!p && ['lifetime', 'pro'].includes(p.plan) && (!p.plan_expires_at || new Date(p.plan_expires_at) > new Date());
export const store = {
  mode: 'local', sb: null, user: null,
  profile: null, household: null, partner: null,
  data: { wallets: [], categories: [], transactions: [], goals: [], ibadah_logs: [], planner_pages: [] },
  cloudReady: !!(CONFIG.SUPABASE_URL && CONFIG.SUPABASE_ANON_KEY),

  on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  emit() { listeners.forEach(f => f(this)); },

  hasLogin() { try { return !!localStorage.getItem(`sb-${new URL(CONFIG.SUPABASE_URL).hostname.split('.')[0]}-auth-token`); } catch { return false; } },
  async init() {
    const had = this.cloudReady && this.hasLogin();
    if (this.cloudReady) {
      try {
        // link reset kata sandi dari email membawa type=recovery; tandai sebelum Supabase membersihkan URL
        this.recovery = /type=recovery/.test(location.hash + location.search);
        const { createClient } = await loadSupabaseLib();
        this.sb = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY, { global: { fetch: proxyFetch } });
        const { data } = await this.sb.auth.getSession();
        // gagal memuat (sinyal putus) tidak boleh dianggap akun kosong: tampilkan layar "coba lagi"
        if (data.session) try { await this.enterCloud(data.session.user); } catch (e) { console.warn(e); this.loadError = true; }
        this.sb.auth.onAuthStateChange((ev, s) => { if (ev === 'SIGNED_OUT') { if (!this.leaving) sessionStorage.setItem('login-habis', '1'); location.reload(); } if (ev === 'PASSWORD_RECOVERY') { this.recovery = true; location.hash = '#/sandi-baru'; } });
        if (this.recovery && data.session) location.hash = '#/sandi-baru';
      } catch (e) { console.warn('Cloud tidak tersedia, pakai mode lokal', e); }
    }
    // login masih tersimpan tapi belum bisa dipakai (sinyal putus, server sibuk): jangan tampilkan halaman masuk
    if (this.mode === 'local' && had) { if (this.hasLogin()) this.loadError = true; else this.expired = true; }
    if (this.mode === 'local') await this.loadLocal();
  },

  /* ----- lokal ----- */
  async loadLocal() {
    this.profile = (await kv.get('profile')) || null;
    this.trialStart = await kv.get('trial_start');
    // Masa coba hanya untuk orang yang PERTAMA KALI membuka Tertata lewat link ?coba=gratis.
    // Yang sudah memakai Tertata, pembeli, dan pengguna dari iklan (link biasa) tidak pernah masuk jalur ini.
    this.organik = !!(this.trialStart || await kv.get('jalur_coba'));
    if (!this.organik && !this.profile?.onboarded && new URLSearchParams(location.search).get('coba') === 'gratis') await kv.set('jalur_coba', this.organik = true);
    // supaya tetap di jalur yang sama setelah dipasang ke layar utama
    if (this.organik) document.querySelector('link[rel=manifest]')?.setAttribute('href', 'manifest-coba.webmanifest');
    for (const t of TABLES) this.data[t] = await local.all(t);
    if (!this.data.categories.length) {
      for (const c of DEFAULT_CATEGORIES) await local.put('categories', { id: uid(), ...c });
      await local.put('wallets', { id: uid(), name: 'Dompet Utama', icon: '👛', type: 'personal' });
      for (const t of ['categories', 'wallets']) this.data[t] = await local.all(t);
    }
    await this.addSavingsCategory();
  },

  /* ----- cloud ----- */
  async enterCloud(user) {
    this.mode = 'cloud'; this.user = user;
    await this.refreshProfile();
    await this.loadCloud();
    if (!this.data.categories.some(c => c.owner_id === user.id)) {
      await this.sb.from('categories').insert(DEFAULT_CATEGORIES.map(c => ({ ...c, owner_id: user.id })));
      await this.sb.from('wallets').insert({ name: 'Dompet Pribadi', icon: '👛', type: 'personal', owner_id: user.id });
      await this.loadCloud();
    }
    await this.addSavingsCategory();
    this.subscribe();
  },
  // Akun yang dibuat sebelum "Tabungan & Investasi" menjadi kategori bawaan mendapatkannya sekali saja.
  // Dilewati bila sudah punya kategori serupa; ditandai supaya tidak muncul lagi bila pengguna menghapusnya.
  async addSavingsCategory() {
    const KEY = 'kat_tabungan', cloud = this.mode === 'cloud';
    try {
      if (cloud ? !this.profile || this.profile.planner?.[KEY] : await kv.get(KEY)) return;
      const has = this.data.categories.some(c => (!cloud || c.owner_id === this.user.id) && c.type === 'expense' && LIKE_SAVINGS.test(c.name));
      if (!has) {
        // urutan 9 = tepat sebelum "Lainnya" di akun lama (nilai sama, yang lebih baru di atas)
        const row = { ...SAVINGS, id: (cloud && await fixedId(this.user.id + KEY)) || uid(), created_at: new Date().toISOString() };
        if (cloud) {
          row.owner_id = this.user.id;
          const { error } = await this.sb.from('categories').upsert(row, { ignoreDuplicates: true }); if (error) throw error;
        } else await local.put('categories', Object.assign(row, { sort: 8.5 }));
        this.data.categories.unshift(row);
      }
      if (!cloud) return void await kv.set(KEY, true);
      const { data, error } = await this.sb.from('profiles').select('planner').eq('id', this.user.id).maybeSingle(); if (error) throw error;
      const planner = { ...(data?.planner || {}), [KEY]: true };
      const r = await this.sb.from('profiles').update({ planner }).eq('id', this.user.id); if (r.error) throw r.error;
      this.profile.planner = planner;
    } catch (e) { console.warn('kategori tabungan', e); } // dicoba lagi saat aplikasi dibuka berikutnya
  },
  async refreshProfile() {
    const { data: p, error } = await this.sb.from('profiles').select('*').eq('id', this.user.id).maybeSingle();
    if (error) throw error;
    this.profile = p ? { ...p, theme: p.theme || {} } : null;
    this.household = null; this.partner = null;
    if (p?.household_id) {
      const { data: h } = await this.sb.from('households').select('*').eq('id', p.household_id).maybeSingle();
      this.household = h;
      const { data: mem } = await this.sb.from('profiles').select('id,name,plan,plan_expires_at').eq('household_id', p.household_id).neq('id', this.user.id);
      this.partner = mem?.[0] || null;
    }
  },
  async loadCloud() {
    const res = await Promise.all(TABLES.map(t => this._all(t)));
    TABLES.forEach((t, i) => (this.data[t] = res[i]));
  },
  // server memberi maksimal 1000 baris sekali minta, jadi diambil per halaman sampai habis
  async _all(t) {
    const N = 1000, out = [];
    for (let i = 0; ; i += N) {
      const { data, error } = await this.sb.from(t).select('*').order('created_at', { ascending: false }).order('id').range(i, i + N - 1);
      if (error) throw error;
      out.push(...data); if (data.length < N) return out;
    }
  },
  // dipanggil saat aplikasi dibuka lagi dari latar: perubahan yang terlewat selama HP tidur ikut terambil
  async refresh() {
    if (this.mode !== 'cloud' || this.loadError || pending.size || profilePending) return;
    const pAt = profileAt; const { data: p } = await this.sb.from('profiles').select('*').eq('id', this.user.id).maybeSingle();
    if (p && !profilePending && pAt === profileAt) this.profile = { ...p, theme: p.theme || {} };
    const before = lastSaved.size + ':' + Math.max(0, ...lastSaved.values());
    const res = await Promise.all(TABLES.map(t => this._all(t)));
    if (pending.size || before !== lastSaved.size + ':' + Math.max(0, ...lastSaved.values())) return; // ada simpanan baru selagi memuat
    TABLES.forEach((t, i) => (this.data[t] = res[i])); this.emit();
  },
  _chan: null,
  subscribe() {
    if (this._chan) this.sb.removeChannel(this._chan);
    this._chan = this.sb.channel('tertata-sync');
    TABLES.forEach(t => this._chan.on('postgres_changes', { event: '*', schema: 'public', table: t }, payload => {
      const arr = this.data[t];
      if (payload.eventType === 'DELETE') this.data[t] = arr.filter(r => r.id !== payload.old.id);
      else {
        const id = payload.new?.id, key = t + ':' + id; if (!id) return;
        if (pending.has(key) || Date.now() - (lastSaved.get(key) || 0) < 4000) return; // gema simpanan sendiri, isinya bisa lebih lama dari layar
        const i = arr.findIndex(r => r.id === id); i >= 0 ? (arr[i] = { ...arr[i], ...payload.new }) : arr.unshift(payload.new);
        if (t === 'transactions' && payload.eventType === 'INSERT' && payload.new.owner_id !== this.user.id) window.dispatchEvent(new CustomEvent('partner-tx', { detail: payload.new })); }
      this.emit();
    }));
    this._chan.subscribe();
  },

  /* ----- API umum ----- */
  // Data di layar berubah seketika, lalu dikirim ke server. Simpanan untuk baris yang sama antre berurutan
  // supaya yang lama tidak menimpa yang baru. Bila gagal, perubahan dibatalkan dan error dilempar.
  // free: hasil jatah gratis scan AI / suara, boleh disimpan walau masa coba sudah habis
  async save(table, row, { free } = {}) {
    if (!free) this._guard(table);
    row = { ...row };
    if (!row.id) row.id = uid();
    if (!row.created_at) row.created_at = new Date().toISOString();
    if (this.mode === 'cloud') {
      row.owner_id = row.owner_id || this.user.id;
      if (table === 'transactions' || table === 'goals') {
        const w = this.data.wallets.find(w => w.id === row.wallet_id);
        row.household_id = (table === 'goals' ? row.shared : w?.type === 'shared') ? this.profile?.household_id || null : null;
      }
      if (table === 'ibadah_logs') row.household_id = this.profile?.household_id || null;
    }
    const arr = this.data[table]; const i = arr.findIndex(r => r.id === row.id); const prev = i >= 0 ? arr[i] : null;
    i >= 0 ? (arr[i] = row) : arr.unshift(row);
    this.emit();
    const key = table + ':' + row.id;
    const job = (pending.get(key) || Promise.resolve()).catch(() => {}).then(() => this._push(table, row));
    pending.set(key, job);
    try { await job; lastSaved.set(key, Date.now()); }
    catch (e) {
      const cur = this.data[table], j = cur.indexOf(row);
      if (j >= 0) { prev ? (cur[j] = prev) : cur.splice(j, 1); this.emit(); }
      throw saveError(e);
    } finally { if (pending.get(key) === job) pending.delete(key); }
    return row;
  },
  async _push(table, row) {
    if (this.mode !== 'cloud') return local.put(table, row);
    // data bersama milik pasangan hanya boleh diubah (update), aturan server menolak upsert atas nama orang lain
    const q = this.sb.from(table);
    const { error } = row.owner_id === this.user.id ? await q.upsert(row) : await q.update(row).eq('id', row.id);
    if (error) throw error;
  },
  async remove(table, id) {
    if (this.mode === 'cloud') { const { error } = await this.sb.from(table).delete().eq('id', id); if (error) throw error; }
    else await local.del(table, id);
    this.data[table] = this.data[table].filter(r => r.id !== id); this.emit();
  },
  savePart(col, part) { return this.saveProfile({ [col]: { ...(this.profile?.[col] || {}), ...part } }, { col, part }); },
  async saveProfile(patch, merge) {
    if (this.mode === 'local' && this.organik && patch.onboarded && !this.trialStart) await kv.set('trial_start', this.trialStart = new Date().toISOString());
    const prev = this.profile; const mine = this.profile = { ...(prev || {}), ...patch };
    this.emit();
    // hanya kolom yang berubah yang dikirim, berurutan
    // Setelan ibadah/planner (part) digabung dengan isi terbaru di server, supaya HP/tab lain yang masih
    // memegang daftar lama tidak menghapus amalan, hafalan, atau kebiasaan yang baru ditambahkan.
    const cols = Object.fromEntries(PROFILE_COLS.filter(k => k in patch).map(k => [k, mine[k] ?? (k === 'home_widgets' ? null : k === 'onboarded' ? false : k === 'name' ? '' : {})]));
    profilePending++; const job = profileJob = profileJob.catch(() => {}).then(async () => {
      if (this.mode !== 'cloud') return kv.set('profile', mine);
      if (merge) { const { data, error } = await this.sb.from('profiles').select(merge.col).eq('id', this.user.id).maybeSingle(); if (error) throw error;
        cols[merge.col] = { ...(data?.[merge.col] || {}), ...merge.part }; }
      const { error } = await this.sb.from('profiles').update(cols).eq('id', this.user.id); if (error) throw error;
    });
    try { await job; } catch (e) { if (this.profile === mine) { this.profile = prev; this.emit(); } throw saveError(e); }
    finally { profilePending--; profileAt = Date.now(); }
  },

  /* ----- foto nota ----- */
  // own: foto pribadi (jurnal) disimpan di folder pengguna sendiri, bukan folder rumah tangga yang bisa dibaca pasangan
  // jatah: foto Jurnal baru, dihitung server dari folder jurnal/ (migration-tambahan.sql)
  async saveReceipt(dataUrl, { free, own, jatah } = {}) {
    if (!free) this._guard();
    jatah = jatah && this.jatahFoto();
    const habis = () => Object.assign(new Error('Jatah foto Jurnal bulan ini sudah habis'), { jatahHabis: true });
    if (this.mode === 'cloud') {
      const blob = await (await fetch(dataUrl)).blob();
      const folder = !own && this.profile?.household_id || this.user.id;
      const path = `${folder}/${jatah ? 'jurnal/' : ''}${uid()}.jpg`;
      const { error } = await this.sb.storage.from('receipts').upload(path, blob, { contentType: 'image/jpeg' });
      if (error) throw jatah && /row-level security/i.test(error.message || '') ? habis() : error; return path;
    }
    if (jatah) { const s = await this.fotoSisa(); if (!s.gratis) throw habis(); await kv.set('foto_jurnal', { bulan: bulanIni(), n: CONFIG.FOTO_GRATIS - s.gratis + 1 }); }
    const id = uid(); await local.put('receipts', { id, dataUrl }); return 'local:' + id;
  },
  // { gratis, tambahan } sisa foto Jurnal; null = belum diketahui (sinyal putus), server yang memutuskan saat menyimpan
  // Berlaku sendiri begitu migration-tambahan.sql jalan (kolomnya ada); sebelum itu foto Jurnal belum dibatasi.
  jatahFoto() { return this.mode === 'local' || !!this.profile && 'foto_tambahan' in this.profile; },
  async fotoSisa() {
    if (!this.jatahFoto()) return null;
    if (this.mode === 'cloud') { const { data, error } = await this.sb.rpc('foto_jurnal'); return error ? null : data; }
    const k = await kv.get('foto_jurnal'); return { gratis: Math.max(0, CONFIG.FOTO_GRATIS - (k?.bulan === bulanIni() ? k.n : 0)), tambahan: 0 };
  },
  // Dokumen Penting: fitur tambahan sekali bayar, terpisah dari lisensi
  // Kolomnya belum ada = migration-tambahan.sql belum jalan, kode belum bisa ditukar, jadi pembelian belum ditawarkan.
  bisaBeliTambahan() { return !!this.profile && 'dokumen_at' in this.profile; },
  dokumenTerbuka() { return this.mode === 'cloud' && !!this.profile?.dokumen_at; },
  async receiptUrl(path) {
    if (!path) return null;
    if (path.startsWith('local:')) return (await local.get('receipts', path.slice(6)))?.dataUrl || null;
    if (!this.sb) return null;
    const { data } = await this.sb.storage.from('receipts').createSignedUrl(path, 3600);
    return viaProxy(data?.signedUrl) || null;
  },

  /* ----- status lisensi & masa coba -----
     premium : punya lisensi (seumur hidup atau bulanan yang masih aktif)
     partner : pasangannya punya lisensi, jadi tidak pernah terkunci
     lama    : bukan dari jalur coba gratis (pengguna lama, atau pembeli dari iklan yang belum memasukkan kode); tampilannya seperti biasa
     trial   : pencoba lama yang masih dalam 14 hari semua terbuka · gratis : gratis selamanya, sebagian fitur terkunci */
  access() {
    const p = this.profile || {}, now = Date.now(), at = v => { const until = new Date(v); return { until, days: Math.max(0, Math.ceil((until - now) / 864e5)) }; };
    // khusus pratinjau: ?coba=habis memperlihatkan versi gratis dengan fitur terkunci
    if (location.hostname !== 'tertata-nine.vercel.app' && new URLSearchParams(location.search).get('coba') === 'habis') return { state: 'gratis' };
    if (this.isPremium()) return { state: 'premium', ...(p.plan_expires_at ? at(p.plan_expires_at) : {}) };
    if (this.mode === 'cloud' && active(this.partner)) return { state: 'partner' };
    // server mengisi trial_until = mulai mencoba + TRIAL_DAYS
    const start = this.mode === 'cloud' ? p.trial_until && +new Date(p.trial_until) - CONFIG.TRIAL_DAYS * 864e5 : this.trialStart && +new Date(this.trialStart);
    if (!start) return { state: 'lama' };
    const e = at(start + CONFIG.TRIAL_DAYS * 864e5);
    return start < +new Date(CONFIG.FREE_SINCE) && e.until > now ? { state: 'trial', ...e } : { state: 'gratis', bulananHabis: p.plan === 'pro' };
  },
  jalurCoba() { return ['trial', 'gratis'].includes(this.access().state); },
  // k = nama fitur di CONFIG.FREE_LOCKED; tanpa k = apakah memakai versi gratis
  fiturTerkunci(k) { return this.access().state === 'gratis' && (!k || CONFIG.FREE_LOCKED.includes(k)); },
  // Mencatat tidak pernah terkunci sejak gratis selamanya. Penjaganya dibiarkan bila kelak masa coba berbatas waktu dipakai lagi.
  locked() { return this.access().state === 'locked'; },
  // dipanggil sebelum membuka formulir: true = terkunci dan pilihan paket sudah ditampilkan
  blocked() { if (!this.locked()) return false; window.dispatchEvent(new Event('akses-terkunci')); return true; },
  // scan AI & catat suara: pemegang lisensi, dan pencoba lama dalam 14 hari dengan jatah per hari (kolom scan_day ada = server sudah mendukung).
  aiAllowed() { return this.mode === 'cloud' && (this.isPremium() || this.access().state === 'trial' && 'scan_day' in (this.profile || {})); },
  _guard(table) {
    if (table === 'ibadah_logs' || this.importing || !this.blocked()) return;
    setTimeout(() => this.emit()); throw Object.assign(new Error('Masa coba sudah selesai'), { locked: true });
  },
  isPremium() {
    return active(this.profile);
  },
};
