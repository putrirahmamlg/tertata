export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = new Intl.NumberFormat('id-ID');
export const rp = n => { n = Math.round(Number(n) || 0); return (n < 0 ? '−' : '') + 'Rp' + nf.format(Math.abs(n)); };
export const rpShort = n => { n = Number(n) || 0; const a = Math.abs(n);
  const s = n < 0 ? '−' : ''; n = a;
  if (a >= 1e9) return s + 'Rp' + (n / 1e9).toFixed(1).replace('.0', '') + 'M';
  if (a >= 1e6) return s + 'Rp' + (n / 1e6).toFixed(1).replace('.0', '') + 'jt';
  if (a >= 1e3) return s + 'Rp' + Math.round(n / 1e3) + 'rb'; return s + rp(n); };
export const parseRp = s => Number(String(s).replace(/[^\d]/g, '')) || 0;
export const todayISO = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
const BULAN_PANJANG = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
export const fmtDate = iso => { const d = new Date(iso + (iso.length === 10 ? 'T00:00' : '')); return `${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`; };
export const fmtDay = iso => { const d = new Date(iso + 'T00:00'); const t = todayISO();
  const y = new Date(); y.setDate(y.getDate() - 1); const yi = new Date(y - y.getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
  if (iso === t) return 'Hari ini'; if (iso === yi) return 'Kemarin'; return `${HARI[d.getDay()]}, ${d.getDate()} ${BULAN[d.getMonth()]}`; };
export const monthLabel = ym => { const [y, m] = ym.split('-'); return `${BULAN_PANJANG[+m - 1]} ${y}`; };
export const greet = () => { const h = new Date().getHours(); return h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : h < 18 ? 'Selamat sore' : 'Selamat malam'; };
export const longToday = () => { const d = new Date(); return `${HARI[d.getDay()]}, ${d.getDate()} ${BULAN_PANJANG[d.getMonth()]} ${d.getFullYear()}`; };

let toastT;
export function toast(msg) { const t = document.getElementById('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2400); }

export function sheet(html, onMount) {
  const root = document.getElementById('sheet-root');
  root.innerHTML = `<div class="sheet-bg"></div><div class="sheet"><div class="grab"></div>${html}</div>`;
  const close = () => { root.innerHTML = ''; window.dispatchEvent(new Event('sheet-closed')); };
  root.querySelector('.sheet-bg').onclick = close;
  const el = root.querySelector('.sheet');
  onMount?.(el, close);
  return close;
}
export const confirmSheet = (msg, yes = 'Ya, hapus') => new Promise(res => sheet(`<h2>${esc(msg)}</h2><div class="row" style="margin-top:18px"><button class="btn ghost grow" data-n>Batal</button><button class="btn danger grow" data-y>${yes}</button></div>`,
  (el, close) => { el.querySelector('[data-n]').onclick = () => { close(); res(false); }; el.querySelector('[data-y]').onclick = () => { close(); res(true); }; }));

export function topbar(title, { back = false, right = '' } = {}) {
  document.getElementById('topbar').innerHTML = `${back ? `<button class="back" onclick="history.length>1?history.back():location.hash='#/beranda'">←</button>` : ''}<h1 class="grow">${title}</h1>${right}`;
}

// format input rupiah saat diketik
export function moneyInput(el) {
  const f = () => { const n = parseRp(el.value); el.value = n ? nf.format(n) : ''; };
  el.addEventListener('input', f); f();
}

// kompres gambar → dataURL jpeg
export function compressImage(file, max = 1400, q = 0.82) {
  return new Promise((res, rej) => {
    const img = new Image(); const url = URL.createObjectURL(file);
    img.onload = () => { const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas'); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); // PNG transparan tidak jadi hitam
      g.drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url); res(c.toDataURL('image/jpeg', q)); };
    img.onerror = rej; img.src = url;
  });
}

/* Getar: Android pakai Vibration API; iPhone (Safari tidak punya vibrate) pakai trik switch iOS 18+ yang memicu haptic. */
let hapEl;
export function haptic(pattern = 15) {
  try { if (navigator.vibrate && navigator.vibrate(pattern)) return true; } catch {}
  try {
    if (!hapEl) { hapEl = document.createElement('label'); hapEl.setAttribute('aria-hidden', 'true');
      hapEl.style.cssText = 'position:fixed;left:-99px;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
      hapEl.innerHTML = '<input type="checkbox" switch tabindex="-1">'; document.body.appendChild(hapEl); }
    const n = Array.isArray(pattern) ? Math.ceil(pattern.length / 2) : 1;
    for (let i = 0; i < n; i++) i ? setTimeout(() => hapEl.click(), i * 180) : hapEl.click();
  } catch {}
  return false;
}
