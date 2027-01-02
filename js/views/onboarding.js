import { store } from '../store.js';
import { THEMES, QUIZ, quizResult, applyTheme } from '../themes.js';
import { esc } from '../ui.js';
import { tandaiKabarTema } from '../kabar-tema.js';
import { CONFIG } from '../config.js';

export function renderOnboarding(root) {
  const st = { step: store.mode === 'cloud' || !store.cloudReady ? 1 : 0, name: store.profile?.name || '', answers: [], theme: 'pastel' };
  const dots = () => `<div class="dots-step">${[1, 2, 3, 4, 5].map(i => `<i class="${i === st.step ? 'on' : ''}"></i>`).join('')}</div>`;

  const draw = () => {
    let h = '';
    if (st.step === 0) {
      h = `<div style="font-size:3.4rem">🌸</div><h1 style="margin-top:12px">Selamat datang di ${CONFIG.APP_NAME}</h1>
        <p class="muted">Planner, keuangan, dan ibadah dalam satu aplikasi yang tampilannya mengikuti kepribadianmu.</p>
        <div style="margin-top:auto" class="stack">
          <a class="btn ${store.organik ? 'ghost ' : ''}block" ${store.organik ? 'style="order:2"' : ''} href="#/akun">Masuk / Daftar akun</a>
          <button class="btn ${store.organik ? '' : 'ghost '}block" data-local>${store.organik ? 'Pakai gratis tanpa daftar' : 'Coba dulu tanpa akun'}</button>
          <p class="small muted center" ${store.organik ? 'style="order:3"' : ''}>${store.organik ? 'Keuangan dan ibadah gratis selamanya. Foto struk, catat suara, dan planner terbuka dengan paket.' : 'Akun dibutuhkan untuk mode pasangan, sinkron antar-HP, dan scan nota AI.'}</p>
        </div>`;
    } else if (st.step === 1) {
      h = `${dots()}<div style="font-size:3rem">👋</div><h1 style="margin-top:10px">Hai! Boleh kenalan?</h1>
        <p class="muted">Kami pakai namamu untuk sapaan di beranda.</p>
        <label class="f">Nama panggilan</label><input class="input" id="nm" placeholder="mis. Putri" value="${esc(st.name)}" maxlength="30" />
        <div style="margin-top:auto"><button class="btn block" data-next>Lanjut</button></div>`;
    } else if (st.step >= 2 && st.step <= 4) {
      const q = QUIZ[st.step - 2];
      h = `${dots()}<p class="muted small">Kuis kepribadian · ${st.step - 1}/3</p><h1>${q.q}</h1>
        ${q.a.map((a, i) => `<button class="opt" data-a="${i}">${a[0]}</button>`).join('')}
        <div style="margin-top:auto" class="center"><button class="btn line sm" data-skip>Lewati kuis</button></div>`;
    } else {
      h = `${dots()}<p class="muted small">Tema yang cocok untukmu</p><h1>${THEMES[st.theme].emoji} ${THEMES[st.theme].name}</h1>
        <p class="muted">${THEMES[st.theme].vibe}. Kamu bisa ganti atau mengatur warna & font kapan saja.</p>
        <div class="theme-grid" style="margin-top:10px">${Object.entries(THEMES).map(([k, t]) => `
          <button class="theme-card ${k === st.theme ? 'on' : ''}" data-t="${k}" style="background:${t.bg};color:${t.text};font-family:'${t.font}'">
            <b>${t.emoji} ${t.name}</b><div class="sw"><i style="background:${t.accent}"></i><i style="background:${t.accent2}"></i><i style="background:${t.surface2}"></i></div>
          </button>`).join('')}</div>
        <div style="margin-top:20px"><button class="btn block" data-finish>Mulai pakai ${CONFIG.APP_NAME} ✨</button></div>`;
    }
    root.innerHTML = `<div class="onb">${h}</div>`;
    bind();
  };

  const bind = () => {
    root.querySelector('[data-local]')?.addEventListener('click', () => { st.step = 1; draw(); });
    root.querySelector('[data-next]')?.addEventListener('click', () => {
      st.name = root.querySelector('#nm').value.trim(); if (!st.name) return root.querySelector('#nm').focus(); st.step = 2; draw(); });
    root.querySelectorAll('[data-a]').forEach(b => b.onclick = () => {
      st.answers.push(QUIZ[st.step - 2].a[+b.dataset.a][1]); st.step++;
      if (st.step === 5) { st.theme = quizResult(st.answers); applyTheme({ preset: st.theme }); } draw(); });
    root.querySelector('[data-skip]')?.addEventListener('click', () => { st.step = 5; draw(); });
    root.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { st.theme = b.dataset.t; applyTheme({ preset: st.theme }); draw(); });
    root.querySelector('[data-finish]')?.addEventListener('click', async () => {
      tandaiKabarTema(); // baru saja memilih tema sendiri, tidak perlu dikabari
      await store.saveProfile({ name: st.name, onboarded: true, theme: { preset: st.theme }, plan: store.profile?.plan || 'free' });
      location.hash = '#/beranda';
    });
  };
  draw();
}
