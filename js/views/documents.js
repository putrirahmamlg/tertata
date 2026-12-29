import { store } from '../store.js';
import { esc, topbar, toast, sheet, confirmSheet, fmtDate } from '../ui.js';
import { tambahanPopup } from '../paywall.js';
import { CONFIG } from '../config.js';
import { FOLDERS, MB, MAX_FILE, MAX_TOTAL, MAX_PAGES, BATAS, loadDocs, usedBytes, fmtSize, prepareFile, addDoc, updateDoc, removeDoc, fileBlob } from '../documents.js';

const S = { q: '', popup: false };
const iconOf = f => FOLDERS.find(x => x[0] === f)?.[1] || '📁';
const allFolders = docs => [...FOLDERS.map(f => f[0]), ...new Set(docs.map(d => d.folder).filter(f => !FOLDERS.some(x => x[0] === f)))];
const href = f => '#/dokumen/' + encodeURIComponent(f);
const row = d => `<div class="item" data-doc="${esc(d.id)}" role="button" tabindex="0"><div class="ico">${d.files[0]?.type === 'application/pdf' ? '📄' : '🖼️'}</div>
  <div class="grow"><b>${esc(d.title)}</b><div class="small muted">${esc(d.folder)} · ${d.files.length > 1 ? d.files.length + ' halaman · ' : ''}${fmtDate(d.created_at)}</div></div><span class="muted">›</span></div>`;

export async function renderDocuments(root, folderParam) {
  let folder = ''; try { folder = decodeURIComponent(folderParam || ''); } catch {}
  topbar(folder ? `${iconOf(folder)} ${esc(folder)}` : 'Dokumen Penting', { back: true });
  if (store.mode !== 'cloud') { root.innerHTML = `<div class="empty"><div class="e">🗂️</div><p>Dokumen disimpan di akunmu supaya tidak hilang saat ganti HP. Masuk atau daftar akun dulu ya.</p><p class="small muted">Fitur tambahan ${CONFIG.PRICE_DOKUMEN}, sekali bayar.</p><a class="btn" href="#/akun">Masuk / Daftar</a></div>`; return; }
  const here = location.hash;
  root.innerHTML = '<div class="loader"></div>';
  let docs; try { docs = await loadDocs(); } catch (e) {
    if (location.hash !== here) return;
    root.innerHTML = `<div class="empty"><div class="e">📶</div><p>Dokumen belum bisa dimuat. ${esc(e.message)}</p><button class="btn" data-again>Coba lagi</button></div>`;
    root.querySelector('[data-again]').onclick = () => renderDocuments(root, folderParam); return; }
  if (location.hash !== here) return; // sudah pindah halaman selagi memuat
  const again = () => { if (location.hash === here) renderDocuments(root, folderParam); };
  const used = usedBytes(docs), kunci = !store.dokumenTerbuka();
  const buka = () => tambahanPopup('dokumen', { selesai: again });

  if (folder) {
    const l = docs.filter(d => d.folder === folder);
    root.innerHTML = l.length ? `<div class="card"><div class="list">${l.map(row).join('')}</div></div>` : `<div class="empty"><div class="e">${iconOf(folder)}</div><p>Folder ini masih kosong.</p></div>`;
  } else {
    root.innerHTML = `<input class="input" id="q" placeholder="🔍 Cari dokumen… (mis. KTP)" value="${esc(S.q)}"/><div id="isi" style="margin-top:14px"></div>
      <div class="card" style="margin-top:14px"><div class="row between small"><span>Ruang terpakai</span><span class="muted">${used ? fmtSize(used) : '0 KB'} dari ${MAX_TOTAL / MB} MB</span></div>
        <div class="progress ${used > MAX_TOTAL * .9 ? 'warn' : ''}" style="margin-top:8px"><i style="width:${Math.min(100, used / MAX_TOTAL * 100)}%"></i></div>
        <p class="small muted" style="margin:10px 0 0">${BATAS}. Kalau penuh, hapus dokumen lama dulu.</p>
        <p class="small muted" style="margin:6px 0 0">🔒 Hanya bisa dibuka dari akunmu. Pasangan yang terhubung tidak bisa melihatnya. Tetap simpan dokumen aslinya ya.</p></div>`;
    const isi = root.querySelector('#isi'), q = root.querySelector('#q');
    const draw = () => { S.q = q.value; const k = S.q.trim().toLowerCase();
      const hit = k && docs.filter(d => (d.title + ' ' + d.folder).toLowerCase().includes(k));
      isi.innerHTML = hit ? (hit.length ? `<div class="card"><div class="list">${hit.map(row).join('')}</div></div>` : '<div class="empty"><p>Tidak ada yang cocok.</p></div>')
        : `<div class="grid2">${allFolders(docs).map(f => { const n = docs.filter(d => d.folder === f).length;
          return `<a class="tile" href="${esc(href(f))}"><div class="ico">${iconOf(f)}</div><b>${esc(f)}</b><div class="small muted">${n ? n + ' dokumen' : esc(FOLDERS.find(x => x[0] === f)?.[2] || 'Kosong')}</div></a>`; }).join('')}</div>`;
      bind(); };
    q.oninput = draw; draw();
  }
  // Terkunci: dokumen yang telanjur disimpan tetap bisa dibuka, disimpan ke HP, dan dihapus; menambah yang baru perlu membeli.
  if (kunci) root.insertAdjacentHTML('afterbegin', `<div class="card tint" style="margin-bottom:14px"><b>🔒 Dokumen Penting masih terkunci</b><p class="small muted" style="margin:4px 0 10px">${docs.length ? 'Dokumen yang sudah kamu simpan tetap bisa dibuka, disimpan ke HP, dan dihapus. Untuk menambah yang baru, buka kuncinya' : 'Buka sekali, pakai selamanya'}: ${CONFIG.PRICE_DOKUMEN}, sekali bayar.</p><button class="btn sm block" data-buka>Buka kunci</button></div>`);
  root.querySelector('[data-buka]')?.addEventListener('click', buka);
  function bind() { if (kunci) root.querySelectorAll('a.tile').forEach(a => { if (!docs.some(d => href(d.folder) === a.getAttribute('href'))) a.onclick = e => { e.preventDefault(); buka(); }; });
     root.querySelectorAll('[data-doc]').forEach(b => b.onclick = () => openDoc(docs.find(d => d.id === b.dataset.doc), docs, again)); }
  bind();
  root.insertAdjacentHTML('beforeend', '<div style="height:64px"></div><button class="btn diary-fab" data-new>＋ Tambah dokumen</button>');
  root.querySelector('[data-new]').onclick = () => kunci ? buka() : openAdd(docs, folder, again);
  if (kunci && !docs.length && !S.popup) { S.popup = true; buka(); } // langsung tampil sekali tiap aplikasi dibuka
}

const folderField = (docs, cur) => `<label class="f">Folder</label><select class="input" id="fd">${[...new Set([...allFolders(docs), cur])].map(f => `<option value="${esc(f)}" ${f === cur ? 'selected' : ''}>${iconOf(f)} ${esc(f)}</option>`).join('')}<option value="">＋ Folder baru…</option></select>
  <input class="input" id="fn" placeholder="Nama folder baru" maxlength="30" style="margin-top:8px" hidden/>`;
const bindFolder = el => { const s = el.querySelector('#fd'), n = el.querySelector('#fn'); s.onchange = () => { n.hidden = !!s.value; if (!s.value) n.focus(); }; return () => s.value || n.value.trim(); };

function openAdd(docs, folder, done) {
  const files = [];
  sheet(`<h2>Tambah dokumen</h2>
    <label class="f">Nama dokumen</label><input class="input" id="t" maxlength="80" placeholder="mis. KTP Ayah"/>
    ${folderField(docs, folder || 'Identitas')}
    <label class="f">Foto atau PDF (maksimal ${MAX_PAGES} berkas, ${MAX_FILE / MB} MB per berkas)</label>
    <div class="row"><label class="btn ghost sm grow">📷 Foto<input type="file" accept="image/*" capture="environment" hidden data-pick/></label><label class="btn ghost sm grow">📎 Galeri / PDF<input type="file" accept="image/*,application/pdf" multiple hidden data-pick/></label></div>
    <div class="list" id="fl" style="margin-top:8px"></div>
    <button class="btn block" id="s" style="margin-top:16px">Simpan</button>`, (el, close) => {
    const getFolder = bindFolder(el), btn = el.querySelector('#s'); let busy = 0;
    const draw = () => { el.querySelector('#fl').innerHTML = files.map((f, i) => `<div class="item" style="cursor:default"><div class="ico">${f.type === 'application/pdf' ? '📄' : '🖼️'}</div><div class="grow small">Halaman ${i + 1} · ${fmtSize(f.size)}</div><button class="btn sm ghost" data-rm="${i}" aria-label="Buang halaman ${i + 1}">✕</button></div>`).join('');
      el.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { files.splice(+b.dataset.rm, 1); draw(); });
      btn.disabled = busy > 0; btn.textContent = busy ? 'Menyiapkan berkas…' : 'Simpan'; };
    el.querySelectorAll('[data-pick]').forEach(p => p.onchange = async () => {
      const picked = [...p.files]; p.value = ''; busy++; draw();
      for (const f of picked) { if (files.length >= MAX_PAGES) { toast(`Maksimal ${MAX_PAGES} berkas per dokumen`); break; } try { files.push(await prepareFile(f)); } catch (e) { toast(e.message); } }
      busy--; draw(); });
    btn.onclick = async () => {
      const title = el.querySelector('#t').value.trim(), fd = getFolder();
      if (!title) return toast('Isi nama dokumennya dulu ya'); if (!fd) return toast('Isi nama foldernya dulu ya'); if (!files.length) return toast('Pilih foto atau PDF dulu ya');
      if (usedBytes(docs) + files.reduce((a, f) => a + f.size, 0) > MAX_TOTAL) return toast('Ruang tidak cukup. Hapus dokumen lama dulu ya.');
      btn.disabled = true; btn.textContent = 'Mengunggah…';
      try { await addDoc({ title, folder: fd, files }); close(); toast('Dokumen tersimpan 🗂️'); done(); }
      catch (e) { toast('Belum tersimpan. ' + e.message); btn.disabled = false; btn.textContent = 'Simpan'; }
    };
  });
}

function openDoc(doc, docs, done) {
  sheet(`<h2>${esc(doc.title)}</h2><p class="small muted" style="margin:4px 0 12px">${iconOf(doc.folder)} ${esc(doc.folder)} · ${fmtSize(usedBytes([doc]))}</p>
    <div id="pg" class="stack"><div class="loader"></div></div>
    <button class="btn block" id="sh" style="margin-top:14px" hidden>Bagikan / kirim</button>
    <div class="row" style="margin-top:8px"><button class="btn ghost grow" id="ed">Ubah nama / folder</button><button class="btn line" id="rm">Hapus</button></div>`, async (el, close) => {
    el.querySelector('#ed').onclick = () => openEdit(doc, docs, done);
    el.querySelector('#rm').onclick = async () => { if (!(await confirmSheet(`Hapus "${doc.title}"? Tidak bisa dikembalikan.`))) return;
      try { await removeDoc(doc); toast('Dokumen dihapus'); done(); } catch (e) { toast('Belum terhapus. ' + e.message); } };
    const pg = el.querySelector('#pg'), urls = [];
    window.addEventListener('sheet-closed', () => setTimeout(() => urls.forEach(u => URL.revokeObjectURL(u)), 60000), { once: true });
    try {
      const blobs = await Promise.all(doc.files.map(fileBlob)); if (!el.isConnected) return;
      const name = i => `${doc.title.replace(/[\\/:*?"<>|]/g, '-')}${blobs.length > 1 ? '-' + (i + 1) : ''}.${blobs[i].type === 'application/pdf' ? 'pdf' : 'jpg'}`;
      pg.innerHTML = blobs.map((b, i) => { const u = URL.createObjectURL(b); urls.push(u); const pdf = b.type === 'application/pdf';
        return `<div>${pdf ? '<div class="card tint center" style="font-size:2.4rem">📄</div>' : `<img src="${u}" alt="${esc(doc.title)} halaman ${i + 1}" style="width:100%;border-radius:12px;display:block"/>`}
          <a class="btn ghost sm block" style="margin-top:8px" href="${u}" download="${esc(name(i))}">⬇️ ${pdf ? 'Buka / simpan PDF' : 'Simpan ke HP'}</a></div>`; }).join('');
      const files = blobs.map((b, i) => new File([b], name(i), { type: b.type })), sh = el.querySelector('#sh');
      if (navigator.canShare?.({ files })) { sh.hidden = false; sh.onclick = () => navigator.share({ files }).catch(() => {}); }
    } catch (e) { pg.innerHTML = `<p class="small muted center">Berkas belum bisa dibuka. ${esc(e.message)}</p>`; }
  });
}

function openEdit(doc, docs, done) {
  sheet(`<h2>Ubah dokumen</h2><label class="f">Nama dokumen</label><input class="input" id="t" maxlength="80" value="${esc(doc.title)}"/>${folderField(docs, doc.folder)}
    <button class="btn block" id="s" style="margin-top:16px">Simpan</button>`, (el, close) => {
    const getFolder = bindFolder(el), btn = el.querySelector('#s');
    btn.onclick = async () => { const title = el.querySelector('#t').value.trim(), folder = getFolder(); if (!title || !folder) return toast('Nama dan folder perlu diisi');
      btn.disabled = true; try { await updateDoc(doc.id, { title, folder }); close(); toast('Tersimpan'); done(); } catch (e) { btn.disabled = false; toast('Belum tersimpan. ' + e.message); } };
  });
}
