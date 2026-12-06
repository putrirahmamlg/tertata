import { rpShort, rp, esc } from './ui.js';

// Batang pengeluaran harian
export function barChart(values, { height = 150, highlight = -1 } = {}) {
  const w = 320, pad = 18, n = values.length, max = Math.max(...values, 1);
  const bw = (w - pad) / n;
  const bars = values.map((v, i) => {
    const h = Math.max(v ? 3 : 1.5, (v / max) * (height - 34));
    return `<rect x="${pad + i * bw + bw * 0.18}" y="${height - 18 - h}" width="${bw * 0.64}" height="${h}" rx="${Math.min(4, bw * 0.3)}"
      fill="var(--accent)" opacity="${i === highlight ? 1 : v ? 0.55 : 0.18}"><title>Tgl ${i + 1}: ${rp(v)}</title></rect>`;
  }).join('');
  const ticks = [1, Math.ceil(n / 2), n].map(d => `<text x="${pad + (d - 0.5) * bw}" y="${height - 3}" font-size="9" text-anchor="middle" fill="var(--muted)">${d}</text>`).join('');
  return `<svg viewBox="0 0 ${w} ${height}" role="img" aria-label="Grafik pengeluaran harian">
    <line x1="${pad}" x2="${w}" y1="${height - 18}" y2="${height - 18}" stroke="var(--line)"/>
    <text x="0" y="10" font-size="9" fill="var(--muted)">${rpShort(max)}</text>${bars}${ticks}</svg>`;
}

// Donat per kategori
export function donut(items, total) {
  const R = 54, C = 2 * Math.PI * R; let off = 0;
  const top = items.slice(0, 5); const rest = items.slice(5).reduce((s, x) => s + x.v, 0);
  const segs = [...top.map(x => ({ c: x.cat.color, v: x.v, l: x.cat.icon + ' ' + x.cat.name, id: x.id })), ...(rest ? [{ c: '#BFBFBF', v: rest, l: '📦 Lainnya' }] : [])];
  const arcs = segs.map(s => { const len = (s.v / total) * C; const a = `<circle r="${R}" cx="70" cy="70" fill="none" stroke="${s.c}" stroke-width="20" stroke-dasharray="${Math.max(len - 2, 0.5)} ${C}" stroke-dashoffset="${-off}" transform="rotate(-90 70 70)"/>`; off += len; return a; }).join('');
  return `<div class="row" style="gap:16px;align-items:center">
    <svg viewBox="0 0 140 140" style="width:130px;flex:0 0 130px" role="img" aria-label="Komposisi pengeluaran">
      <circle r="${R}" cx="70" cy="70" fill="none" stroke="var(--surface2)" stroke-width="20"/>${arcs}
      <text x="70" y="66" text-anchor="middle" font-size="10" fill="var(--muted)">Total</text>
      <text x="70" y="82" text-anchor="middle" font-size="14" font-weight="700" fill="var(--text)">${rpShort(total)}</text></svg>
    <div class="legend grow">${segs.map(s => `<div class="row" ${s.id ? `data-cat="${s.id}" style="cursor:pointer"` : ''}><i class="dot" style="background:${s.c}"></i><span class="grow">${esc(s.l)}</span><b>${Math.round((s.v / total) * 100)}%</b></div>`).join('')}</div></div>`;
}
