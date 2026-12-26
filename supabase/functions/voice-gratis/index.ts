// Supabase Edge Function: voice-gratis (jalur coba gratis; sama dengan voice-entry + jatah harian tanpa lisensi)
// "Catat pakai suara": rekaman suara pengguna (mis. "beli seblak 20 ribu") diubah Gemini jadi catatan keuangan.
// Kuota harian dihitung di database lewat fungsi use_voice_quota (atomik), jadi tidak bisa diakali dari HP.
// Deploy: supabase functions deploy voice-gratis
// Secret:  GEMINI_API_KEY (sama dengan scan-receipt). Opsional: VOICE_DAILY_QUOTA (default 2), VOICE_PLUS_QUOTA (default 20), GEMINI_MODEL
import { createClient } from 'npm:@supabase/supabase-js@2';

// Kunci model baru; kunci lama hanya cadangan sampai Supabase menghentikannya (awal 2027).
const apiKey = (baru: string, lama: string): string => {
  try { const k = JSON.parse(Deno.env.get(baru) ?? '{}').default; if (k) return k; } catch { /* pakai kunci lama */ }
  return Deno.env.get(lama)!;
};

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

// Tanggal hari ini menurut WIB (UTC+7)
const todayWIB = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

const prompt = (today: string, expCats: string[], incCats: string[]) => `Kamu mendengarkan rekaman suara berbahasa Indonesia (bisa campur bahasa daerah/gaul) dari pengguna aplikasi catatan keuangan.
Hari ini ${HARI[new Date(today + 'T00:00:00Z').getUTCDay()]}, ${today}.
Ubah ucapannya menjadi daftar transaksi. Kembalikan JSON saja: {"transcript": string, "transactions": [{"type": "expense"|"income", "amount": number, "merchant": string, "note": string, "date": "YYYY-MM-DD", "category": string}]}
Aturan:
- transcript = tulisan persis apa yang diucapkan.
- amount dalam rupiah, angka bulat tanpa titik. "20 ribu"/"20rb"/"dua puluh ribu"/"20k"/"goceng"=5000, "ceban"=10000, "gocap"=50000, "cepek"=100000, "sejuta"=1000000, "1,5 juta"=1500000.
- merchant = barang/tempat singkat, huruf awal kapital (mis. "Seblak", "Bensin Pertalite", "Gaji Desember"). note boleh kosong.
- date: hari ini kecuali disebut lain ("kemarin" = sehari sebelum ${today}, "tadi pagi" = hari ini).
- type income bila menerima uang (gaji, dapat, dikasih, jual, transferan masuk); selain itu expense.
- category WAJIB salah satu dari daftar ini sesuai type. Pengeluaran: ${JSON.stringify(expCats)}. Pemasukan: ${JSON.stringify(incCats)}.
- Bila beberapa barang disebut dengan harga masing-masing, buat satu transaksi per barang (maksimal 10).
- Bila tidak ada transaksi/nominal yang jelas, kembalikan "transactions": [].`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  let admin: ReturnType<typeof createClient> | null = null, uid = '', reserved = false, day = todayWIB();
  try {
    const auth = req.headers.get('Authorization') ?? '';
    const url = Deno.env.get('SUPABASE_URL')!;
    const userClient = createClient(url, apiKey('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY'), { global: { headers: { Authorization: auth } } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: 'Silakan login dulu' }, 401);
    uid = user.id;

    admin = createClient(url, apiKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY'));
    const { data: p } = await admin.from('profiles').select('*').eq('id', uid).single();
    const premium = p && ['lifetime', 'pro'].includes(p.plan) && (!p.plan_expires_at || new Date(p.plan_expires_at) > new Date());
    // Hanya akun dari jalur coba gratis (trial_until terisi) yang dapat jatah harian; akun lain tetap seperti semula
    if (!premium && !p?.trial_until) return json({ error: 'Catat pakai suara khusus pemegang lisensi' }, 403);

    const body = await req.json();
    const audio = String(body.audio ?? ''), mime = String(body.mime ?? 'audio/wav');
    if (!audio || audio.length > 3_000_000) return json({ error: 'Rekaman tidak valid / terlalu panjang' }, 400);
    if (!/^audio\/(wav|x-wav|mp3|mpeg|aac|ogg|flac|webm|mp4)$/.test(mime)) return json({ error: 'Format rekaman tidak didukung' }, 400);
    const clean = (a: unknown, def: string[]) => Array.isArray(a) ? a.map(x => String(x).slice(0, 40)).slice(0, 40) : def;
    const expCats = clean(body.expense_categories, ['Makan & Minum', 'Belanja Harian', 'Transportasi', 'Tagihan', 'Kesehatan', 'Fashion & Diri', 'Hiburan', 'Pendidikan & Anak', 'Lainnya']);
    const incCats = clean(body.income_categories, ['Gaji', 'Lainnya']);

    // Ambil 1 kuota secara atomik (gagal bila sudah habis hari ini)
    const plus = !!p?.voice_plus_until && new Date(p.voice_plus_until) > new Date();
    const limit = plus ? Number(Deno.env.get('VOICE_PLUS_QUOTA') ?? 20) : premium ? Number(Deno.env.get('VOICE_DAILY_QUOTA') ?? 2) : Number(Deno.env.get('FREE_AI_DAILY') ?? 1); // tanpa lisensi: jatah gratis
    const { data: left, error: qErr } = await admin.rpc('use_voice_quota', { p_uid: uid, p_day: day, p_limit: limit });
    if (qErr) { console.error(qErr); return json({ error: 'Gagal mengecek kuota' }, 500); }
    if (left === null || left < 0) return json({ error: `Kuota catat suara hari ini (${limit}x) sudah habis. Besok bisa lagi ya 😊`, quota_left: 0, limit, plus }, 429);
    reserved = true;

    const model = Deno.env.get('GEMINI_MODEL') ?? 'gemini-3.1-flash-lite';
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${Deno.env.get('GEMINI_API_KEY')}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ inline_data: { mime_type: mime, data: audio } }, { text: prompt(day, expCats, incCats) }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0 },
      }),
    });
    if (!r.ok) { console.error(await r.text()); throw new Error('ai'); }
    const out = await r.json();
    const text = out.candidates?.[0]?.content?.parts?.map((x: { text?: string }) => x.text ?? '').join('') ?? '{}';
    const d = JSON.parse(text.replace(/^```json|```$/g, '').trim());
    const tx = (Array.isArray(d.transactions) ? d.transactions : []).slice(0, 10).map((t: Record<string, unknown>) => ({
      type: t.type === 'income' ? 'income' : 'expense',
      amount: Math.max(0, Math.round(Number(t.amount) || 0)),
      merchant: String(t.merchant ?? '').slice(0, 60),
      note: String(t.note ?? '').slice(0, 120),
      date: /^\d{4}-\d{2}-\d{2}$/.test(String(t.date ?? '')) && String(t.date) <= day ? t.date : day,
      category: String(t.category ?? '').slice(0, 40),
    })).filter((t: { amount: number }) => t.amount > 0);

    return json({ transcript: String(d.transcript ?? '').slice(0, 500), transactions: tx, quota_left: left, limit, plus });
  } catch (e) {
    console.error(e);
    // AI gagal → kuota dikembalikan supaya pengguna tidak rugi
    if (reserved && admin) await admin.rpc('refund_voice_quota', { p_uid: uid, p_day: day }).then(() => {}, () => {});
    return json({ error: 'Gagal memahami rekaman, coba lagi' }, 500);
  }
});
