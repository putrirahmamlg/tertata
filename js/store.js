// Lapisan data terpadu: Mode Lokal (IndexedDB di HP) atau Mode Cloud (Supabase + realtime).
import { CONFIG } from './config.js';

const TABLES = ['wallets', 'categories', 'transactions', 'goals', 'ibadah_logs', 'planner_pages'];
export const uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now() + Math.random().toString(16).slice(2));

export const DEFAULT_CATEGORIES = [
  ['Makan & Minum', '🍜', '#F4A261', 'expense', 1500000], ['Belanja Harian', '🛒', '#E76F51', 'expense', 1000000],
  ['Transportasi', '🛵', '#2A9D8F', 'expense', 500000], ['Tagihan', '💡', '#E9C46A', 'expense', 750000],
  ['Kesehatan', '💊', '#90BE6D', 'expense', 300000], ['Fashion & Diri', '👗', '#F28482', 'expense', 300000],
  ['Hiburan', '🎬', '#9D8DF1', 'expense', 300000], ['Pendidikan & Anak', '🎒', '#4D96FF', 'expense', 500000],
  ['Sedekah & Zakat', '🤲', '#43AA8B', 'expense', 0], ['Lainnya', '📦', '#ADB5BD', 'expense', 0],
  ['Gaji', '💼', '#43AA8B', 'income', 0], ['Usaha / Jualan', '🏪', '#57CC99', 'income', 0], ['Pemasukan Lain', '🎁', '#80ED99', 'income', 0],
].map(([name, icon, color, type, budget], i) => ({ name, icon, color, type, budget, sort: i }));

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

/* ---------- Store ---------- */
const listeners = new Set();
export const store = {
  mode: 'local', sb: null, user: null,
  profile: null, household: null, partner: null,
  data: { wallets: [], categories: [], transactions: [], goals: [], ibadah_logs: [], planner_pages: [] },
  cloudReady: !!(CONFIG.SUPABASE_URL && CONFIG.SUPABASE_ANON_KEY),

  on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  emit() { listeners.forEach(f => f(this)); },

  async init() {
    if (this.cloudReady) {
      try {
        const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2');
        this.sb = createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY);
        const { data } = await this.sb.auth.getSession();
        if (data.session) await this.enterCloud(data.session.user);
        this.sb.auth.onAuthStateChange((ev, s) => { if (ev === 'SIGNED_OUT') location.reload(); });
      } catch (e) { console.warn('Cloud tidak tersedia, pakai mode lokal', e); }
    }
    if (this.mode === 'local') await this.loadLocal();
  },

  /* ----- lokal ----- */
  async loadLocal() {
    this.profile = (await kv.get('profile')) || null;
    for (const t of TABLES) this.data[t] = await local.all(t);
    if (!this.data.categories.length) {
      for (const c of DEFAULT_CATEGORIES) await local.put('categories', { id: uid(), ...c });
      await local.put('wallets', { id: uid(), name: 'Dompet Utama', icon: '👛', type: 'personal' });
      for (const t of ['categories', 'wallets']) this.data[t] = await local.all(t);
    }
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
    this.subscribe();
  },
  async refreshProfile() {
    const { data: p } = await this.sb.from('profiles').select('*').eq('id', this.user.id).maybeSingle();
    this.profile = p ? { ...p, theme: p.theme || {} } : null;
    this.household = null; this.partner = null;
    if (p?.household_id) {
      const { data: h } = await this.sb.from('households').select('*').eq('id', p.household_id).maybeSingle();
      this.household = h;
      const { data: mem } = await this.sb.from('profiles').select('id,name').eq('household_id', p.household_id).neq('id', this.user.id);
      this.partner = mem?.[0] || null;
    }
  },
  async loadCloud() {
    const res = await Promise.all(TABLES.map(t => this.sb.from(t).select('*').order('created_at', { ascending: false })));
    TABLES.forEach((t, i) => { if (!res[i].error) this.data[t] = res[i].data; });
  },
  _chan: null,
  subscribe() {
    if (this._chan) this.sb.removeChannel(this._chan);
    this._chan = this.sb.channel('tertata-sync');
    TABLES.forEach(t => this._chan.on('postgres_changes', { event: '*', schema: 'public', table: t }, payload => {
      const arr = this.data[t];
      if (payload.eventType === 'DELETE') this.data[t] = arr.filter(r => r.id !== payload.old.id);
      else { const i = arr.findIndex(r => r.id === payload.new.id); i >= 0 ? (arr[i] = payload.new) : arr.unshift(payload.new);
        if (t === 'transactions' && payload.eventType === 'INSERT' && payload.new.owner_id !== this.user.id) window.dispatchEvent(new CustomEvent('partner-tx', { detail: payload.new })); }
      this.emit();
    }));
    this._chan.subscribe();
  },

  /* ----- API umum ----- */
  async save(table, row) {
    row = { ...row };
    if (!row.id) row.id = uid();
    if (!row.created_at) row.created_at = new Date().toISOString();
    if (this.mode === 'cloud') {
      row.owner_id = row.owner_id || this.user.id;
      if (table === 'transactions' || table === 'goals') {
        const w = this.data.wallets.find(w => w.id === row.wallet_id);
        row.household_id = (table === 'goals' ? row.shared : (w?.type === 'shared' || !!w?.household_id)) ? this.profile?.household_id || null : null;
      }
      if (table === 'ibadah_logs') row.household_id = this.profile?.household_id || null;
      const { error } = await this.sb.from(table).upsert(row);
      if (error) throw error;
    } else await local.put(table, row);
    const arr = this.data[table]; const i = arr.findIndex(r => r.id === row.id);
    i >= 0 ? (arr[i] = row) : arr.unshift(row);
    this.emit(); return row;
  },
  // Buka/tutup dompet pribadi ke pasangan: dompet + seluruh transaksinya ikut terlihat/tersembunyi
  async shareWallet(w, on) {
    const hid = on ? this.profile?.household_id || null : null;
    if (on && !hid) throw new Error('Hubungkan pasangan dulu');
    const { error } = await this.sb.from('wallets').update({ household_id: hid }).eq('id', w.id);
    if (error) throw error;
    const r = await this.sb.from('transactions').update({ household_id: hid }).eq('wallet_id', w.id).eq('owner_id', this.user.id);
    if (r.error) throw r.error;
    const ww = this.data.wallets.find(x => x.id === w.id); if (ww) ww.household_id = hid;
    this.data.transactions.forEach(t => { if (t.wallet_id === w.id && t.owner_id === this.user.id) t.household_id = hid; });
    this.emit();
  },
  async remove(table, id) {
    if (this.mode === 'cloud') { const { error } = await this.sb.from(table).delete().eq('id', id); if (error) throw error; }
    else await local.del(table, id);
    this.data[table] = this.data[table].filter(r => r.id !== id); this.emit();
  },
  async saveProfile(patch) {
    this.profile = { ...(this.profile || {}), ...patch };
    if (this.mode === 'cloud') { const p = this.profile; await this.sb.from('profiles').update({ name: p.name, theme: p.theme, home_widgets: p.home_widgets, onboarded: !!p.onboarded, ibadah: p.ibadah || {}, planner: p.planner || {} }).eq('id', this.user.id); }
    else await kv.set('profile', this.profile);
    this.emit();
  },

  /* ----- foto nota ----- */
  async saveReceipt(dataUrl) {
    if (this.mode === 'cloud') {
      const blob = await (await fetch(dataUrl)).blob();
      const folder = this.profile?.household_id || this.user.id;
      const path = `${folder}/${uid()}.jpg`;
      const { error } = await this.sb.storage.from('receipts').upload(path, blob, { contentType: 'image/jpeg' });
      if (error) throw error; return path;
    }
    const id = uid(); await local.put('receipts', { id, dataUrl }); return 'local:' + id;
  },
  async receiptUrl(path) {
    if (!path) return null;
    if (path.startsWith('local:')) return (await local.get('receipts', path.slice(6)))?.dataUrl || null;
    if (!this.sb) return null;
    const { data } = await this.sb.storage.from('receipts').createSignedUrl(path, 3600);
    return data?.signedUrl || null;
  },

  /* ----- status lisensi ----- */
  isPremium() {
    const p = this.profile; if (!p) return false;
    if (!['lifetime', 'pro'].includes(p.plan)) return false;
    return !p.plan_expires_at || new Date(p.plan_expires_at) > new Date();
  },
};
