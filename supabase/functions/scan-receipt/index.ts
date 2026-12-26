// Supabase Edge Function: scan-receipt
// Membaca foto nota dengan Gemini. API key disimpan sebagai secret di server — tidak pernah sampai ke HP pembeli.
// Deploy: supabase functions deploy scan-receipt
// Secret:  supabase secrets set GEMINI_API_KEY=xxxx  (opsional: GEMINI_MODEL, AI_SCAN_QUOTA)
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

const PROMPT = `Kamu membaca foto struk/nota belanja dari Indonesia. Kembalikan JSON saja dengan field:
merchant (nama toko, string), date (YYYY-MM-DD atau null), total (angka rupiah yang benar-benar dibayar, setelah diskon & pajak, tanpa titik/koma),
items (array {name, qty, price} dengan price = total harga baris itu), category_hint (salah satu: "Makan & Minum","Belanja Harian","Transportasi","Tagihan","Kesehatan","Fashion & Diri","Hiburan","Pendidikan & Anak","Lainnya").
Ingat format Indonesia: titik adalah pemisah ribuan (25.000 = 25000). Abaikan baris TUNAI/KEMBALI. Jika gambar bukan nota, kembalikan total 0.`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  try {
    const auth = req.headers.get('Authorization') ?? '';
    const url = Deno.env.get('SUPABASE_URL')!;
    const userClient = createClient(url, apiKey('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY'), { global: { headers: { Authorization: auth } } });
    const { data: { user } } = await userClient.auth.getUser();
    if (!user) return json({ error: 'Silakan login dulu' }, 401);

    const admin = createClient(url, apiKey('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY'));
    const { data: p } = await admin.from('profiles').select('*').eq('id', user.id).single();
    const premium = p && ['lifetime', 'pro'].includes(p.plan) && (!p.plan_expires_at || new Date(p.plan_expires_at) > new Date());
    const trial = !premium && !!p?.trial_until && new Date(p.trial_until) > new Date();
    if (!premium && !trial) return json({ error: 'Scan AI khusus pemegang lisensi' }, 403);

    const quota = trial ? Number(Deno.env.get('TRIAL_SCAN_QUOTA') ?? 10) : Number(Deno.env.get('AI_SCAN_QUOTA') ?? 50);
    const month = new Date().toISOString().slice(0, 7);
    const used = p.scan_month === month ? p.scan_count : 0;
    if (used >= quota) return json({ error: `Kuota scan AI bulan ini (${quota}) sudah habis` }, 429);

    const { image, mime } = await req.json();
    if (!image || image.length > 6_000_000) return json({ error: 'Gambar tidak valid / terlalu besar' }, 400);

    const model = Deno.env.get('GEMINI_MODEL') ?? 'gemini-3.1-flash-lite';
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${Deno.env.get('GEMINI_API_KEY')}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ inline_data: { mime_type: mime || 'image/jpeg', data: image } }, { text: PROMPT }] }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0 },
      }),
    });
    if (!r.ok) { console.error(await r.text()); return json({ error: 'Layanan AI sedang sibuk, coba lagi' }, 502); }
    const out = await r.json();
    const text = out.candidates?.[0]?.content?.parts?.map((x: { text?: string }) => x.text ?? '').join('') ?? '{}';
    const d = JSON.parse(text.replace(/^```json|```$/g, '').trim());

    await admin.from('profiles').update({ scan_month: month, scan_count: used + 1 }).eq('id', user.id);
    return json({
      merchant: String(d.merchant ?? '').slice(0, 60),
      date: /^\d{4}-\d{2}-\d{2}$/.test(d.date ?? '') ? d.date : null,
      total: Math.round(Number(d.total) || 0),
      items: Array.isArray(d.items) ? d.items.slice(0, 60) : [],
      category_hint: d.category_hint ?? null,
      quota_left: quota - used - 1,
    });
  } catch (e) {
    console.error(e);
    return json({ error: 'Gagal membaca nota' }, 500);
  }
});
