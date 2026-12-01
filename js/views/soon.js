import { topbar } from '../ui.js';
export function renderSoon(title, icon, desc) {
  topbar(title);
  document.getElementById('view').innerHTML = `<div class="empty" style="padding-top:50px"><div class="e" style="font-size:3.4rem">${icon}</div>
    <h2 style="margin-top:10px">${title} segera hadir</h2><p style="max-width:340px;margin:10px auto">${desc}</p>
    <span class="badge soft">Fase berikutnya</span></div>`;
}
