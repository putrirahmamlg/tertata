// Tema berbasis kepribadian. Tiap tema = palet + font + bentuk + pola latar.
export const THEMES = {
  popup: {
    name: 'Kertas Pop-up', emoji: '🎈', vibe: 'Ceria, hidup, ikonnya bergerak',
    bg: '#FDEEE6', surface: '#FFFAF3', surface2: '#F9E2D8', text: '#35222B', muted: '#6E5561',
    accent: '#A93C57', accent2: '#3F8580', line: '#ECD9CF', income: '#1F7A4D', expense: '#BE3F31',
    font: 'Plus Jakarta Sans', heading: 'Bricolage Grotesque', radius: 20, pattern: 'none', dark: false, skin: 'popup', wght: '400;500;600;700;800',
  },
  pastel: {
    name: 'Soft Pastel', emoji: '🌸', vibe: 'Lembut, ceria, penuh perasaan',
    bg: '#FFF7F9', surface: '#FFFFFF', surface2: '#FDEEF2', text: '#4A3B40', muted: '#9B8790',
    accent: '#E88AA6', accent2: '#A9C8E8', line: '#F3DDE4', income: '#5BAE8C', expense: '#E07A8E',
    font: 'Quicksand', heading: 'Quicksand', radius: 22, pattern: 'dots', dark: false,
  },
  minimal: {
    name: 'Minimalis', emoji: '◻️', vibe: 'Rapi, fokus, tanpa distraksi',
    bg: '#F6F6F4', surface: '#FFFFFF', surface2: '#EFEFEC', text: '#1E1E1E', muted: '#86867F',
    accent: '#1E1E1E', accent2: '#B9B9B2', line: '#E4E4DF', income: '#3B8B5A', expense: '#C2493D',
    font: 'Inter', heading: 'Inter', radius: 12, pattern: 'none', dark: false,
  },
  academia: {
    name: 'Dark Academia', emoji: '📚', vibe: 'Klasik, intelektual, tenang',
    bg: '#1E1916', surface: '#2A231F', surface2: '#342B26', text: '#EDE3D6', muted: '#A8998A',
    accent: '#C9A26B', accent2: '#7E8F6A', line: '#3D332D', income: '#9DB07E', expense: '#D2866B',
    font: 'Lora', heading: 'Cormorant Garamond', radius: 10, pattern: 'paper', dark: true,
  },
  kawaii: {
    name: 'Cute Kawaii', emoji: '🧸', vibe: 'Imut, playful, penuh warna',
    bg: '#FFF9E9', surface: '#FFFFFF', surface2: '#FFF0F3', text: '#5A4650', muted: '#A8939C',
    accent: '#FF8FAB', accent2: '#7FD1C3', line: '#FBE3C8', income: '#4DB59A', expense: '#FF7A93',
    font: 'Baloo 2', heading: 'Baloo 2', radius: 26, pattern: 'hearts', dark: false,
  },
  boho: {
    name: 'Earthy Boho', emoji: '🌿', vibe: 'Hangat, natural, membumi',
    bg: '#F4ECE3', surface: '#FBF7F2', surface2: '#EDE1D3', text: '#3F3229', muted: '#8F7D6E',
    accent: '#B5694A', accent2: '#8A9A6B', line: '#E2D3C2', income: '#6F8A55', expense: '#B5694A',
    font: 'DM Sans', heading: 'DM Serif Display', radius: 18, pattern: 'grain', dark: false,
  },
  ocean: {
    name: 'Ocean Calm', emoji: '🌊', vibe: 'Sejuk, damai, seimbang',
    bg: '#EEF6F7', surface: '#FFFFFF', surface2: '#E1F0F2', text: '#23404A', muted: '#7B969D',
    accent: '#2F8F9D', accent2: '#F2B880', line: '#D3E6E9', income: '#2F9D78', expense: '#E07B67',
    font: 'Nunito', heading: 'Nunito', radius: 18, pattern: 'waves', dark: false,
  },
  midnight: {
    name: 'Midnight Focus', emoji: '🌙', vibe: 'Ambisius, modern, produktif',
    bg: '#0F1220', surface: '#181C2E', surface2: '#21263B', text: '#E6E9F5', muted: '#8C93AE',
    accent: '#7C9CFF', accent2: '#F7A8C4', line: '#2A3049', income: '#5ED3A0', expense: '#FF8A8A',
    font: 'Plus Jakarta Sans', heading: 'Plus Jakarta Sans', radius: 16, pattern: 'grid', dark: true,
  },
};

export const FONTS = ['Quicksand', 'Inter', 'Lora', 'Cormorant Garamond', 'Baloo 2', 'DM Sans', 'DM Serif Display', 'Nunito', 'Plus Jakarta Sans', 'Caveat', 'Poppins'];
export const PATTERNS = { none: 'Polos', dots: 'Titik', grid: 'Kotak', paper: 'Kertas', hearts: 'Hati', waves: 'Ombak', grain: 'Tekstur' };

// Kuis kepribadian → tema
export const QUIZ = [
  { q: 'Akhir pekan idealmu?', a: [
    ['Ngopi cantik & foto-foto', { pastel: 2, kawaii: 1 }],
    ['Baca buku di pojok tenang', { academia: 2, minimal: 1 }],
    ['Jalan ke alam / pantai', { boho: 1, ocean: 2 }],
    ['Kejar target & side project', { midnight: 2, minimal: 1 }],
  ]},
  { q: 'Mejamu biasanya…', a: [
    ['Penuh stiker & pernak-pernik', { kawaii: 2, pastel: 1 }],
    ['Bersih, cuma laptop & 1 buku', { minimal: 2, midnight: 1 }],
    ['Ada tanaman & barang kayu', { boho: 2, ocean: 1 }],
    ['Tumpukan buku & lilin aroma', { academia: 2 }],
  ]},
  { q: 'Warna yang paling bikin kamu nyaman?', a: [
    ['Pink & lilac lembut', { pastel: 2, kawaii: 1 }],
    ['Hitam, putih, abu', { minimal: 2 }],
    ['Cokelat, hijau zaitun, krem', { boho: 2, academia: 1 }],
    ['Biru tua / biru laut', { ocean: 1, midnight: 2 }],
  ]},
];

export function quizResult(answers) {
  const score = {};
  answers.forEach(s => Object.entries(s).forEach(([k, v]) => (score[k] = (score[k] || 0) + v)));
  return Object.entries(score).sort((a, b) => b[1] - a[1])[0]?.[0] || 'pastel';
}

const PATTERN_CSS = (c, line) => ({
  none: 'none',
  dots: `radial-gradient(${line} 1.2px, transparent 1.3px) 0 0/18px 18px`,
  grid: `linear-gradient(${line} 1px, transparent 1px) 0 0/22px 22px, linear-gradient(90deg, ${line} 1px, transparent 1px) 0 0/22px 22px`,
  paper: `repeating-linear-gradient(0deg, transparent 0 27px, ${line} 27px 28px)`,
  hearts: `radial-gradient(circle at 30% 30%, ${line} 2px, transparent 3px) 0 0/26px 26px, radial-gradient(circle at 70% 70%, ${line} 1.5px, transparent 2.5px) 0 0/26px 26px`,
  waves: `radial-gradient(ellipse 30px 8px at 50% 100%, transparent 70%, ${line} 72%, transparent 80%) 0 0/40px 20px`,
  grain: `radial-gradient(${line} 0.8px, transparent 1px) 0 0/7px 7px, radial-gradient(${line} 0.6px, transparent 0.8px) 3px 4px/11px 11px`,
});

// Tampilan dengan gambar & gerakan sendiri (mis. kertas pop-up). Berkasnya baru diunduh bila temanya dipilih.
export let skinReady = Promise.resolve();
function setSkin(skin, aksen) {
  const d = document.documentElement.dataset, lama = d.skin || '';
  aksen ? d.aksen = '1' : delete d.aksen;
  if ((skin || '') === lama) return;
  if (!skin) { delete d.skin; document.getElementById('skin-css')?.remove(); import('./popup.js').then(m => m.lepas()); return; }
  d.skin = skin;
  const css = new Promise(res => { const l = document.createElement('link'); l.id = 'skin-css'; l.rel = 'stylesheet'; l.href = 'css/popup.css'; l.onload = l.onerror = res; document.head.append(l); });
  skinReady = Promise.all([css, import('./popup.js')]).then(([, m]) => { if (d.skin === skin) m.pasang(); }).catch(e => console.warn('tampilan', e));
}

export function applyTheme(t = {}) {
  const base = THEMES[t.preset] || THEMES.pastel;
  const th = { ...base, ...(t.accent ? { accent: t.accent } : {}), ...(t.font ? { font: t.font, heading: t.font } : {}),
    ...(t.radius != null ? { radius: t.radius } : {}), ...(t.pattern ? { pattern: t.pattern } : {}) };
  const r = document.documentElement.style;
  const set = (k, v) => r.setProperty(k, v);
  set('--bg', th.bg); set('--surface', th.surface); set('--surface2', th.surface2); set('--text', th.text);
  set('--muted', th.muted); set('--accent', th.accent); set('--accent2', th.accent2); set('--line', th.line);
  set('--income', th.income); set('--expense', th.expense); set('--radius', th.radius + 'px');
  set('--font', `'${th.font}', system-ui, sans-serif`); set('--heading', `'${th.heading}', '${th.font}', system-ui, serif`);
  set('--pattern', PATTERN_CSS(th.accent, th.line)[th.pattern] || 'none');
  set('--on-accent', isLight(th.accent) ? '#1E1E1E' : '#FFFFFF');
  document.documentElement.dataset.dark = th.dark ? '1' : '0';
  setSkin(base.skin, !!t.accent);
  const fams = [...new Set([th.font, th.heading])].map(f => 'family=' + f.replace(/ /g, '+') + `:wght@${th.wght || '400;500;600;700'}`).join('&');
  const link = document.getElementById('theme-font');
  const href = `https://fonts.googleapis.com/css2?${fams}&display=swap`;
  if (link && link.getAttribute('href') !== href) link.setAttribute('href', href); // font tidak dimuat ulang tiap kali data disimpan
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', th.bg);
  return th;
}

function isLight(hex) {
  const h = hex.replace('#', ''); const n = parseInt(h.length === 3 ? h.split('').map(c => c + c).join('') : h, 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return (0.299 * r + 0.587 * g + 0.114 * b) > 170;
}
