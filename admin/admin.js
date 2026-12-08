/* KPA "3. maj" — uređivanje vijesti. Tri načina rada:
   - server: Plus Hosting s PHP-om, sprema preko api/*.php (+ dnevne kopije u data/arhiva)
   - github: GitHub Pages, sprema izravno u repozitorij kao commit (prijava GitHub tokenom)
   - demo:   bez spremanja, sve ostaje samo u ovom pregledniku */
(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const API = '../api/';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const MONTHS = ['sij', 'velj', 'ožu', 'tra', 'svi', 'lip', 'srp', 'kol', 'ruj', 'lis', 'stu', 'pro'];
  const fmt = iso => { const [y, m, d] = iso.split('-'); return `${+d}. ${MONTHS[m - 1]} ${y}.`; };
  const thumbUrl = img => img[0].startsWith('data:') ? img[0] : '../media/' + img[0] + '-t.webp';

  let mode = 'demo', csrf = '', setup = false, gh = null, ghCfg = null, aiCfg = {}, ai = null, aiUndo = null, news = [], editing = null, photos = [], busy = 0, vrste = [];
  const today = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
  // datumi: u formi hrvatski oblik d.m.gggg., spremamo ISO (gggg-mm-dd) radi sortiranja
  const toHR = iso => { const [y, m, d] = iso.split('-'); return `${d}.${m}.${y}.`; };
  const isoOffset = days => { const d = new Date(); d.setDate(d.getDate() + days); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
  function parseHR(s) {
    const m = String(s).trim().match(/^(\d{1,2})\s*[.\/-]\s*(\d{1,2})\s*[.\/-]\s*(\d{4})\.?$/);
    if (!m) return null;
    const d = +m[1], mo = +m[2], y = +m[3];
    const dt = new Date(y, mo - 1, d);
    if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d || y < 1950 || y > 2100) return null;
    return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }
  // dopušta samo linkove, podebljano i kurziv; gole URL-ove pretvara u linkove
  function cleanPara(p) {
    const doc = new DOMParser().parseFromString(`<div>${p}</div>`, 'text/html');
    const walk = n => [...n.childNodes].map(c => {
      if (c.nodeType === 3) return esc(c.textContent);
      if (c.nodeType !== 1) return '';
      const t = c.tagName.toLowerCase(), inner = walk(c);
      if (t === 'a') {
        const h = c.getAttribute('href') || '';
        if (/^(https?:\/\/|mailto:|tel:|docs\/|[\w-]+\.html)/i.test(h)) return `<a href="${esc(h)}"${/^https?:/i.test(h) ? ' target="_blank" rel="noopener"' : ''}>${inner}</a>`;
        return inner;
      }
      if (['strong', 'b', 'em', 'i'].includes(t)) return `<${t}>${inner}</${t}>`;
      return inner;
    }).join('');
    let out = walk(doc.body.firstChild).trim();
    if (!/<a /.test(out)) out = out.replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)])/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
    return out;
  }
  // dnevnik urona: polja forme <-> objekt u vijesti
  const DIVE = { mjesto: 's', dubina: 'n', trajanje: 'n', tpov: 'n', tdno: 'n', vidljivost: 'n', struja: 's', ronilaca: 'n', uvjeti: 's', napomena: 's' };
  function readDive() {
    const o = {};
    for (const [k, t] of Object.entries(DIVE)) {
      const v = (form['d_' + k].value || '').trim();
      if (!v) continue;
      if (t === 'n') { const n = parseFloat(v.replace(',', '.')); if (!isNaN(n)) o[k] = n; }
      else o[k] = v.slice(0, 200);
    }
    return Object.keys(o).length ? o : null;
  }
  function fillDive(d) {
    for (const k of Object.keys(DIVE)) form['d_' + k].value = d && d[k] != null ? String(d[k]).replace('.', ',') : '';
    $('[data-dive]').open = !!d;
  }
  const catLabel = id => (vrste.find(v => v.id === id) || { label: 'Klupski život' }).label;
  async function loadVrste() {
    if (mode === 'github') return; // učitava se zajedno s vijestima iz repozitorija
    vrste = await (await fetch('../data/vrste.json', { cache: 'no-store' })).json();
    if (mode === 'demo') JSON.parse(localStorage.getItem('kpa-demo-vrste') || '[]').forEach(v => { if (!vrste.some(x => x.id === v.id)) vrste.push(v); });
  }
  function fillCats(sel) {
    const s = form.cat;
    s.innerHTML = vrste.map(v => `<option value="${esc(v.id)}">${esc(v.label)}</option>`).join('') + '<option value="__new">+ Nova vrsta…</option>';
    s.value = vrste.some(v => v.id === sel) ? sel : 'klub';
    $('.a-newcat').hidden = true;
  }

  function toast(msg) {
    const t = $('.a-toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('show'), 3200);
  }
  async function api(file, data) {
    const r = await fetch(API + file, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF': csrf }, body: JSON.stringify(data) });
    let j; try { j = await r.json(); } catch (e) { throw new Error('Server nije odgovorio ispravno (' + r.status + ').'); }
    if (!j.ok) throw new Error(j.error || 'Greška na serveru.');
    if (j.csrf) csrf = j.csrf;
    return j;
  }

  /* ---------- pokretanje ---------- */
  async function init() {
    let cfg = {};
    try { cfg = await (await fetch('../data/admin.json', { cache: 'no-store' })).json(); } catch (e) {}
    aiCfg = cfg.ai || {};
    const forced = cfg.nacin && cfg.nacin !== 'auto' ? cfg.nacin : null;
    if (forced === 'demo') sessionStorage.setItem('kpa-force-demo', '1');
    if (forced !== 'github' && forced !== 'demo') try {
      const r = await fetch(API + 'status.php', { credentials: 'same-origin', cache: 'no-store' });
      const j = await r.json();
      if (j && j.php) { mode = 'server'; csrf = j.csrf; setup = j.setup; if (j.user) return enter(j.user); }
    } catch (e) { mode = 'demo'; }
    if (forced === 'server' && mode !== 'server') { $('#login').hidden = false; $('#login .a-err').textContent = 'Server za spremanje (PHP) nije dostupan. Provjeri postavke hostinga.'; return; }
    if (mode === 'demo' && !sessionStorage.getItem('kpa-force-demo')) {
      ghCfg = cfg.github;
      if (ghCfg) {
        mode = 'github';
        const tok = localStorage.getItem('kpa-gh-token') || sessionStorage.getItem('kpa-gh-token');
        if (tok) {
          try { gh = KPAGitHub(ghCfg, tok); const me = await gh.check(); return enter(sessionStorage.getItem('kpa-gh-name') || localStorage.getItem('kpa-gh-name') || me.login); }
          catch (e) { localStorage.removeItem('kpa-gh-token'); sessionStorage.removeItem('kpa-gh-token'); }
        }
        return showLogin();
      }
    }
    if (mode === 'demo') {
      const m = $('.a-mode'); m.hidden = false;
      m.textContent = 'Demo način: ova kopija stranice nema server za spremanje. Vijesti koje dodaš vidjet ćeš samo ti, u ovom pregledniku. Za prijavu upiši bilo koje ime i lozinku „demo”.';
      if (sessionStorage.getItem('kpa-demo-user')) return enter(sessionStorage.getItem('kpa-demo-user'));
    }
    showLogin();
  }

  function showLogin() {
    $('#login').hidden = false; $('#dash').hidden = true;
    const f = $('#login form');
    if (setup) {
      $('[data-setup-hint]').hidden = false; $('[data-setup-only]').hidden = false;
      f.querySelector('h1').textContent = 'Postavi pristup';
      f.querySelector('button').textContent = 'Spremi i prijavi se';
      f.pass.autocomplete = 'new-password';
    }
    if (mode === 'github') {
      $('[data-gh-only]').hidden = false; $('[data-gh-hint]').hidden = false; $('[data-gh-demo]').hidden = false;
      $('[data-user-label]').firstChild.textContent = 'Tvoje ime';
      $('[data-pass-label]').firstChild.textContent = 'GitHub token';
      f.user.autocomplete = 'name'; f.user.placeholder = 'npr. Ivan';
      f.pass.autocomplete = 'off'; f.pass.placeholder = 'github_pat_…';
      f.user.value = localStorage.getItem('kpa-gh-name') || '';
      $('[data-gh-demo]').onclick = () => { sessionStorage.setItem('kpa-force-demo', '1'); location.reload(); };
    }
    f.user.focus();
    f.onsubmit = async e => {
      e.preventDefault();
      const err = $('.a-err', f); err.textContent = '';
      const user = f.user.value.trim(), pass = f.pass.value;
      if (!user || !pass) { err.textContent = 'Upiši korisničko ime i lozinku.'; return; }
      try {
        if (mode === 'github') {
          const btn = f.querySelector('button[type=submit]'); btn.disabled = true; btn.textContent = 'Provjeravam token…';
          try { gh = KPAGitHub(ghCfg, pass.trim()); await gh.check(); }
          finally { btn.disabled = false; btn.textContent = 'Prijavi se'; }
          const store = f.remember.checked ? localStorage : sessionStorage;
          store.setItem('kpa-gh-token', pass.trim()); store.setItem('kpa-gh-name', user);
          return enter(user);
        }
        if (mode === 'demo') {
          if (pass !== 'demo') throw new Error('U demo načinu lozinka je „demo”.');
          sessionStorage.setItem('kpa-demo-user', user); return enter(user);
        }
        if (setup && pass !== f.pass2.value) throw new Error('Lozinke se ne podudaraju.');
        const j = await api(setup ? 'setup.php' : 'login.php', { user, pass });
        setup = false; enter(j.user);
      } catch (x) { err.textContent = x.message; }
    };
  }

  async function enter(user) {
    $('#login').hidden = true; $('#dash').hidden = false;
    const u = $('.a-user'); u.hidden = false; $('span', u).textContent = user;
    $('[data-logout]').onclick = async () => {
      if (mode === 'demo') { sessionStorage.removeItem('kpa-demo-user'); sessionStorage.removeItem('kpa-force-demo'); }
      else if (mode === 'github') ['kpa-gh-token', 'kpa-gh-name'].forEach(k => { localStorage.removeItem(k); sessionStorage.removeItem(k); });
      else { try { await api('login.php', { action: 'logout' }); } catch (e) {} }
      location.reload();
    };
    const m = $('.a-mode');
    if (mode === 'github') { m.hidden = false; m.classList.add('a-mode--ok'); m.textContent = `Spremanje izravno u GitHub repozitorij ${ghCfg.owner}/${ghCfg.repo}. Promjene su na stranici vidljive za 2–3 minute.`; }
    await loadNews();
  }

  /* ---------- popis ---------- */
  async function loadNews() {
    if (mode === 'github') {
      const s = await gh.load(); news = s.news; vrste = s.vrste;
    } else {
      await loadVrste();
      news = await (await fetch('../data/vijesti.json', { cache: 'no-store' })).json();
    }
    if (mode === 'demo') {
      const demo = JSON.parse(localStorage.getItem('kpa-demo-news') || '[]');
      const del = new Set(JSON.parse(localStorage.getItem('kpa-demo-deleted') || '[]'));
      const ids = new Set(demo.map(d => d.id));
      news = demo.concat(news.filter(n => !ids.has(n.id) && !del.has(n.id)));
    }
    news.sort((a, b) => b.date.localeCompare(a.date));
    renderList();
  }
  function renderList() {
    const q = ($('[data-q]').value || '').toLowerCase();
    const list = news.filter(n => !q || n.title.toLowerCase().includes(q)).slice(0, 120);
    $('[data-list]').innerHTML = list.map(n => `<li><button data-id="${esc(n.id)}">
      ${n.images && n.images[0] ? `<img src="${esc(thumbUrl(n.images[0]))}" alt="" loading="lazy">` : '<span class="ph"></span>'}
      <span><strong>${esc(n.title)}</strong><span>${fmt(n.date)}${n.images && n.images.length ? ' · ' + n.images.length + ' fot.' : ''}<span class="a-cat-tag" data-cat="${esc(n.cat || 'klub')}">${esc(catLabel(n.cat || 'klub'))}</span></span></span>
      <em>Uredi</em></button></li>`).join('') || '<li class="empty">Nema vijesti za ovaj upit.</li>';
  }
  $('[data-q]').addEventListener('input', renderList);
  $('[data-list]').addEventListener('click', e => { const b = e.target.closest('[data-id]'); if (b) openEditor(news.find(n => n.id === b.dataset.id)); });
  $('[data-new]').addEventListener('click', () => openEditor(null));
  $('[data-backup]').addEventListener('click', async () => {
    try {
      let data = { news, vrste };
      if (mode === 'github') { const s = await gh.load(); data = { news: s.news, vrste: s.vrste }; }
      const blob = new Blob([JSON.stringify({ izvezeno: new Date().toISOString(), broj_vijesti: data.news.length, vrste: data.vrste, vijesti: data.news }, null, 1)], { type: 'application/json' });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
      a.download = `kpa3maj-vijesti-kopija-${today()}.json`; document.body.appendChild(a); a.click(); a.remove();
      toast(`Preuzeta kopija: ${data.news.length} vijesti.`);
    } catch (x) { toast(x.message); }
  });

  /* ---------- uređivač ---------- */
  const dlg = $('#editor'), form = $('#editor form');
  function openEditor(item) {
    editing = item;
    photos = item ? (item.images || []).map(img => ({ img, url: thumbUrl(img) })) : [];
    form.title.value = item ? item.title : '';
    form.date.value = toHR(item ? item.date : today());
    fillCats(item ? (item.cat || 'klub') : 'klub');
    fillDive(item && item.uron);
    form.body.value = item ? (item.body || []).join('\n\n') : '';
    $('[data-ed-title]').textContent = item ? 'Uredi vijest' : 'Nova vijest';
    $('[data-save]').textContent = item ? 'Spremi promjene' : 'Objavi';
    const del = $('[data-delete]'); del.hidden = !item; del.textContent = 'Obriši vijest'; del.dataset.armed = '';
    $('.a-err', form).textContent = ''; $('[data-progress]').textContent = '';
    aiUndo = null; $('[data-ai-undo]').hidden = true; $('[data-ai-key]').hidden = true;
    $('[data-ai-status]').textContent = 'Napiši par riječi (tko, što, gdje) i dodaj fotografije – AI složi naslov i tekst. Prije objave sve pregledaj.';
    renderThumbs();
    dlg.showModal();
    form.title.focus();
  }

  // kalendar i brzi gumbi za datum
  $('.a-cal').addEventListener('click', () => {
    const p = $('.a-datepick');
    p.value = parseHR(form.date.value) || today();
    if (p.showPicker) { try { p.showPicker(); return; } catch (e) {} }
    p.style.pointerEvents = 'auto'; p.focus(); p.click();
  });
  $('.a-datepick').addEventListener('change', e => { if (e.target.value) form.date.value = toHR(e.target.value); });
  $('.a-quick').addEventListener('click', e => { const b = e.target.closest('[data-day]'); if (b) form.date.value = toHR(isoOffset(+b.dataset.day)); });
  form.date.addEventListener('blur', () => { const iso = parseHR(form.date.value); if (iso) form.date.value = toHR(iso); });

  form.cat.addEventListener('change', () => {
    if (['izlet', 'tecaj'].includes(form.cat.value)) $('[data-dive]').open = true;
    const n = form.cat.value === '__new';
    $('.a-newcat').hidden = !n;
    if (n) form.newcat.focus();
  });
  $('[data-addcat]').addEventListener('click', async () => {
    const err = $('.a-err', form); err.textContent = '';
    const label = form.newcat.value.trim();
    if (!label) { err.textContent = 'Upiši naziv nove vrste.'; form.newcat.focus(); return; }
    const exists = vrste.find(v => v.label.toLowerCase() === label.toLowerCase());
    if (exists) { fillCats(exists.id); return; }
    try {
      let v;
      if (mode === 'demo') {
        v = { id: slug(label) || 'vrsta', label };
        const ex = JSON.parse(localStorage.getItem('kpa-demo-vrste') || '[]'); ex.push(v);
        localStorage.setItem('kpa-demo-vrste', JSON.stringify(ex));
      } else if (mode === 'github') {
        let made;
        const r = await gh.commit(s => {
          made = s.vrste.find(x => x.label.toLowerCase() === label.toLowerCase());
          if (made) return {};
          let id = slug(label) || 'vrsta', n = 2; const base = id;
          while (s.vrste.some(x => x.id === id)) id = base + '-' + n++;
          made = { id, label };
          return { vrste: [...s.vrste, made] };
        }, `Nova vrsta: ${label}\n\nUrednik: ${$('.a-user span').textContent}`);
        vrste = r.vrste; v = made;
      } else v = (await api('vrste.php', { label })).vrsta;
      if (!vrste.some(x => x.id === v.id)) vrste.push(v);
      form.newcat.value = ''; fillCats(v.id); toast(`Dodana vrsta „${v.label}”.`);
    } catch (x) { err.textContent = x.message; }
  });

  /* ---------- AI: složi tekst ---------- */
  const aiKey = () => localStorage.getItem('kpa-ai-key') || '';
  function getAI() {
    if (ai) return ai;
    ai = KPAAI({
      model: aiCfg.model, fallback: aiCfg.rezerva, getKey: aiKey, base: '../',
      viaServer: mode === 'server' ? async (model, body) => {
        const r = await fetch(API + 'ai.php', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF': csrf }, body: JSON.stringify({ action: 'generate', model, body }) });
        const j = await r.json().catch(() => ({}));
        if (j.code === 'nokey') throw Object.assign(new Error(j.error), { code: 'nokey' });
        if (!j.status && !j.ok) throw new Error(j.error || 'Greška na serveru.');
        if (j.status >= 400) throw ai.httpError(j.status, j.data || {});
        return j.data;
      } : null
    });
    return ai;
  }
  function showKeyPanel(msg) {
    $('[data-ai-key]').hidden = false;
    $('[data-ai-keynote]').textContent = mode === 'server' ? 'Ključ se sprema na server kluba i vrijedi za sve urednike.' : 'Ključ se sprema samo u ovaj preglednik.';
    if (msg) $('[data-ai-status]').textContent = msg;
    form.aikey.focus();
  }
  $('[data-ai-savekey]').addEventListener('click', async () => {
    const k = form.aikey.value.trim(), st = $('[data-ai-status]');
    if (k.length < 20) { st.textContent = 'Zalijepi cijeli ključ.'; return; }
    try {
      if (mode === 'server') await api('ai.php', { action: 'setkey', key: k });
      else localStorage.setItem('kpa-ai-key', k);
      form.aikey.value = ''; $('[data-ai-key]').hidden = true; st.textContent = 'Ključ je spremljen. Klikni ✨ Složi tekst.';
    } catch (x) { st.textContent = x.message; }
  });
  $('[data-ai]').addEventListener('click', async () => {
    const st = $('[data-ai-status]'), btn = $('[data-ai]');
    const note = form.body.value.trim() || form.title.value.trim();
    if (!note) { st.textContent = 'Prvo napiši bar jednu rečenicu što se dogodilo (u polje Tekst).'; form.body.focus(); return; }
    if (busy) { st.textContent = 'Pričekaj da se fotografije učitaju.'; return; }
    if (mode !== 'server' && !aiKey()) return showKeyPanel('Za AI treba besplatni ključ – upute su ispod.');
    btn.classList.add('busy'); st.textContent = 'AI slaže tekst…';
    try {
      const date = parseHR(form.date.value) || today();
      const res = await getAI().compose({
        note, date: toHR(date), title: form.title.value.trim(),
        vrste, photos: photos.filter(p => p.url).map(p => p.url), dive: readDive(),
        cat: form.cat.value, news
      });
      aiUndo = { title: form.title.value, body: form.body.value, cat: form.cat.value };
      if (res.title) form.title.value = res.title;
      form.body.value = res.body.join('\n\n');
      if (res.cat && vrste.some(v => v.id === res.cat)) form.cat.value = res.cat;
      form.body.classList.remove('ai-filled'); void form.body.offsetWidth; form.body.classList.add('ai-filled');
      st.textContent = 'Gotovo. Pročitaj, ispravi što treba pa objavi.';
      $('[data-ai-undo]').hidden = false;
    } catch (x) {
      if (x.code === 'nokey') showKeyPanel(x.message);
      else st.textContent = x.message;
    }
    btn.classList.remove('busy');
  });
  $('[data-ai-undo]').addEventListener('click', () => {
    if (!aiUndo) return;
    form.title.value = aiUndo.title; form.body.value = aiUndo.body; form.cat.value = aiUndo.cat;
    aiUndo = null; $('[data-ai-undo]').hidden = true; $('[data-ai-status]').textContent = 'Vraćen je tvoj tekst.';
  });

  function renderThumbs() {
    const ul = $('[data-thumbs]');
    ul.innerHTML = photos.map((p, k) => `<li draggable="true" data-k="${k}" class="${p.busy ? 'busy' : ''}" title="${k === 0 ? 'Naslovna fotografija' : 'Klikni za naslovnu'}">
      <img src="${esc(p.url)}" alt=""><button type="button" data-rm="${k}" aria-label="Ukloni fotografiju">×</button></li>`).join('');
  }
  const ul = $('[data-thumbs]');
  let dragK = null;
  ul.addEventListener('click', e => {
    const rm = e.target.closest('[data-rm]');
    if (rm) { photos.splice(+rm.dataset.rm, 1); return renderThumbs(); }
    const li = e.target.closest('li');
    if (li && +li.dataset.k > 0) { const [p] = photos.splice(+li.dataset.k, 1); photos.unshift(p); renderThumbs(); }
  });
  ul.addEventListener('dragstart', e => { const li = e.target.closest('li'); dragK = +li.dataset.k; li.classList.add('dragging'); });
  ul.addEventListener('dragover', e => e.preventDefault());
  ul.addEventListener('drop', e => {
    e.preventDefault(); const li = e.target.closest('li'); if (!li || dragK === null) return;
    const to = +li.dataset.k; const [p] = photos.splice(dragK, 1); photos.splice(to, 0, p); dragK = null; renderThumbs();
  });

  // smanjivanje u pregledniku → WebP
  async function shrink(file, max, q) {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => null);
    const src = bmp || await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
    const sw = src.width, sh = src.height, s = Math.min(1, max / Math.max(sw, sh));
    const c = document.createElement('canvas'); c.width = Math.round(sw * s); c.height = Math.round(sh * s);
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    return { data: c.toDataURL('image/webp', q), w: c.width, h: c.height };
  }
  async function addFiles(files) {
    const list = [...files].filter(f => f.type.startsWith('image/'));
    if (!list.length) return;
    for (const f of list) {
      const p = { busy: true, url: URL.createObjectURL(f) };
      photos.push(p); renderThumbs(); busy++; progress();
      try {
        if (mode === 'demo') {
          const t = await shrink(f, 520, .7);
          p.img = [t.data, t.w, t.h]; p.url = t.data;
        } else if (mode === 'github') {
          const full = await shrink(f, 1600, .8), thumb = await shrink(f, 520, .7);
          const d = new Date(), y = d.getFullYear(), pad = n => String(n).padStart(2, '0');
          const name = `uploads/${y}/${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}-${Math.random().toString(36).slice(2, 8)}`;
          p.img = [name, full.w, full.h]; p.url = thumb.data;
          p.pending = [{ path: `media/${name}.webp`, base64: full.data.split(',')[1] }, { path: `media/${name}-t.webp`, base64: thumb.data.split(',')[1] }];
        } else {
          const full = await shrink(f, 1600, .8), thumb = await shrink(f, 520, .7);
          const j = await api('upload.php', { full: full.data, thumb: thumb.data, w: full.w, h: full.h });
          p.img = j.image; p.url = thumb.data;
        }
      } catch (x) { photos.splice(photos.indexOf(p), 1); $('.a-err', form).textContent = `Fotografija ${f.name}: ${x.message}`; }
      p.busy = false; busy--; renderThumbs(); progress();
    }
  }
  function progress() { $('[data-progress]').textContent = busy ? `Učitavam fotografije (${busy})…` : ''; }
  const drop = $('.a-drop');
  drop.querySelector('input').addEventListener('change', e => { addFiles(e.target.files); e.target.value = ''; });
  ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, () => drop.classList.remove('over')));
  drop.addEventListener('drop', e => { e.preventDefault(); addFiles(e.dataTransfer.files); });

  function slug(s) { return s.toLowerCase().replace(/[čć]/g, 'c').replace(/ž/g, 'z').replace(/š/g, 's').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').slice(0, 50).replace(/^-|-$/g, ''); }

  $('[data-save]').addEventListener('click', async () => {
    const err = $('.a-err', form); err.textContent = '';
    if (busy) { err.textContent = 'Pričekaj da se fotografije učitaju.'; return; }
    const title = form.title.value.trim(), date = parseHR(form.date.value), cat = form.cat.value === '__new' ? 'klub' : form.cat.value;
    if (!title) { err.textContent = 'Upiši naslov vijesti.'; form.title.focus(); return; }
    if (!date) { err.textContent = 'Datum upiši kao dan.mjesec.godina, npr. 8.12.2026.'; form.date.focus(); return; }
    const body = form.body.value.split(/\n\s*\n/).map(p => p.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean);
    const images = photos.filter(p => p.img).map(p => p.img);
    const uron = readDive();
    const btn = $('[data-save]'); btn.disabled = true;
    try {
      if (mode === 'demo') {
        const demo = JSON.parse(localStorage.getItem('kpa-demo-news') || '[]');
        const id = editing ? editing.id : date + '-' + slug(title) + '-demo';
        const [y, m, d] = date.split('-');
        const item = { id, date, dateLabel: `${d}.${m}.${y}.`, cat, title, ...(uron ? { uron } : {}), body: body.map(p => esc(p).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>')), images };
        const k = demo.findIndex(x => x.id === id); k >= 0 ? demo[k] = item : demo.unshift(item);
        try { localStorage.setItem('kpa-demo-news', JSON.stringify(demo)); }
        catch (e) { throw new Error('Preglednik nema više mjesta za demo fotografije. Ukloni neke pa pokušaj ponovno.'); }
      } else if (mode === 'github') {
        $('[data-progress]').textContent = 'Spremam u GitHub…';
        const [y, m, d] = date.split('-');
        const files = photos.flatMap(p => p.pending || []);
        const who = $('.a-user span').textContent;
        const r = await gh.commit(s => {
          const list = s.news.slice();
          let id = editing ? editing.id : '';
          if (!id || !list.some(x => x.id === id)) {
            const base = date + '-' + slug(title); id = base; let n = 2;
            while (list.some(x => x.id === id)) id = base + '-' + n++;
          }
          const item = { id, date, dateLabel: `${d}.${m}.${y}.`, title, cat, body: body.map(cleanPara).filter(Boolean), images, ...(uron ? { uron } : {}), author: who, updated: new Date().toISOString() };
          const k = list.findIndex(x => x.id === id); k >= 0 ? list[k] = item : list.push(item);
          list.sort((a, b) => b.date.localeCompare(a.date));
          return { news: list, files };
        }, `${editing ? 'Uređena' : 'Nova'} vijest: ${title}\n\nUrednik: ${who}`);
        photos.forEach(p => delete p.pending);
        news = r.news;
      } else {
        await api('news.php', { id: editing ? editing.id : '', title, date, cat, body, images, uron });
      }
      dlg.close(); toast(mode === 'github' ? 'Spremljeno. Na stranici će biti za 2–3 minute.' : editing ? 'Promjene su spremljene.' : 'Vijest je objavljena.');
      await loadNews();
    } catch (x) { err.textContent = x.message; $('[data-progress]').textContent = ''; }
    btn.disabled = false;
  });

  $('[data-delete]').addEventListener('click', async e => {
    const b = e.currentTarget;
    if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = 'Klikni ponovno za brisanje'; return; }
    try {
      if (mode === 'demo') {
        const demo = JSON.parse(localStorage.getItem('kpa-demo-news') || '[]').filter(x => x.id !== editing.id);
        localStorage.setItem('kpa-demo-news', JSON.stringify(demo));
        const del = JSON.parse(localStorage.getItem('kpa-demo-deleted') || '[]'); del.push(editing.id);
        localStorage.setItem('kpa-demo-deleted', JSON.stringify(del));
      } else if (mode === 'github') {
        const id = editing.id, title = editing.title;
        await gh.commit(s => ({ news: s.news.filter(x => x.id !== id) }), `Obrisana vijest: ${title}\n\nUrednik: ${$('.a-user span').textContent}`);
      } else await api('news.php', { action: 'delete', id: editing.id });
      dlg.close(); toast('Vijest je obrisana.'); await loadNews();
    } catch (x) { $('.a-err', form).textContent = x.message; }
  });

  /* ---------- temperatura mora ispred kluba ---------- */
  const tdlg = $('#temp'), tform = $('#temp form');
  let tModel = null, tList = [];
  const n1 = v => v == null || isNaN(v) ? '–' : Number(v).toFixed(1).replace('.', ',');
  const num = v => { const x = parseFloat(String(v || '').replace(',', '.')); return isNaN(x) ? null : x; };
  function tRow(z, surface) {
    const tr = document.createElement('tr'); if (surface) tr.className = 'a-surface';
    tr.innerHTML = `<td>${surface ? 'Površina' : `<span class="a-unit"><input class="t-z" inputmode="decimal" value="${z ?? ''}" placeholder="m"> m</span>`}</td>
      <td><span class="a-unit"><input class="t-t" inputmode="decimal" placeholder="°C"> °C</span></td>
      <td class="a-model"></td><td>${surface ? '' : '<button type="button" class="a-rm" aria-label="Ukloni">×</button>'}</td>`;
    if (surface) tr.dataset.z = '0';
    $('[data-temp-rows]').appendChild(tr); updModel();
  }
  function rowZ(tr) { return tr.dataset.z === '0' ? 0 : num(tr.querySelector('.t-z').value); }
  function updModel() {
    $('[data-temp-rows]').querySelectorAll('tr').forEach(tr => {
      const z = rowZ(tr), cell = tr.querySelector('.a-model'), t = num(tr.querySelector('.t-t').value);
      if (!tModel || z == null) { cell.textContent = tModel ? '' : '…'; return; }
      const m = tModel.at(z), d = t != null ? t - m : null;
      cell.innerHTML = `${n1(m)} °C${d != null ? `<span class="a-diff ${d > 0.05 ? 'up' : d < -0.05 ? 'down' : ''}">${d > 0 ? '+' : ''}${n1(d)}</span>` : ''}`;
    });
  }
  $('[data-temp-rows]').addEventListener('input', updModel);
  $('[data-temp-rows]').addEventListener('click', e => { if (e.target.closest('.a-rm')) { e.target.closest('tr').remove(); } });
  $('[data-temp-add]').addEventListener('click', () => tRow('', false));

  async function tLoad() {
    if (mode === 'github') tList = await gh.readJSON('data/mjerenja.json');
    else { try { tList = await (await fetch('../data/mjerenja.json', { cache: 'no-store' })).json(); } catch (e) { tList = []; } }
    if (mode === 'demo') tList = JSON.parse(localStorage.getItem('kpa-demo-mjerenja') || '[]').concat(tList);
    tList.sort((a, b) => b.vrijeme.localeCompare(a.vrijeme));
    tHist();
  }
  function tHist() {
    const el = $('[data-temp-hist]');
    if (!tList.length) { el.innerHTML = '<p class="a-hint">Još nema mjerenja.</p>'; return; }
    el.innerHTML = `<table><thead><tr><th>Kada</th><th>Izmjereno (stranica je procjenjivala)</th><th></th></tr></thead><tbody>${tList.slice(0, 15).map(m => {
      const d = new Date(m.vrijeme);
      const pts = m.tocke.map(p => {
        const mp = m.model && (p.z === 0 ? m.model.t0 : (m.model.tocke || []).find(q => q.z === p.z)?.t);
        return `<span class="pt"><b>${n1(p.z).replace(',0', '')} m: ${n1(p.t)} °C</b>${mp != null ? ` <em>(${n1(mp)}, ${p.t - mp >= 0 ? '+' : ''}${n1(p.t - mp)})</em>` : ''}</span>`;
      }).join('');
      return `<tr><td>${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}.<br>${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}${m.autor ? `<br><em>${esc(m.autor)}</em>` : ''}</td><td>${pts}${m.napomena ? `<br><em>${esc(m.napomena)}</em>` : ''}</td><td><button type="button" class="a-del-m" data-mid="${esc(m.id)}">obriši</button></td></tr>`;
    }).join('')}</tbody></table>`;
  }
  $('[data-temp-hist]').addEventListener('click', async e => {
    const b = e.target.closest('[data-mid]'); if (!b) return;
    if (!b.dataset.armed) { b.dataset.armed = '1'; b.textContent = 'sigurno?'; return; }
    const id = b.dataset.mid;
    try {
      if (mode === 'github') tList = await gh.updateJSON('data/mjerenja.json', l => l.filter(x => x.id !== id), `Obrisano mjerenje temperature\n\nUrednik: ${$('.a-user span').textContent}`);
      else if (mode === 'server') tList = (await api('mjerenja.php', { action: 'delete', id })).list;
      else { localStorage.setItem('kpa-demo-mjerenja', JSON.stringify(JSON.parse(localStorage.getItem('kpa-demo-mjerenja') || '[]').filter(x => x.id !== id))); tList = tList.filter(x => x.id !== id); }
      tHist(); toast('Mjerenje je obrisano.');
    } catch (x) { $('.a-err', tform).textContent = x.message; }
  });

  $('[data-temp-open]').addEventListener('click', async () => {
    const now = new Date();
    tform.t_date.value = toHR(today());
    tform.t_time.value = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    tform.t_note.value = ''; $('.a-err', tform).textContent = '';
    $('[data-temp-rows]').innerHTML = '';
    tRow(0, true); [5, 10, 20].forEach(z => tRow(z, false));
    tdlg.showModal();
    try { tModel = window.KPA && KPA.seaModel ? await KPA.seaModel() : null; } catch (e) { tModel = null; }
    updModel();
    try { await tLoad(); } catch (x) { $('[data-temp-hist]').innerHTML = `<p class="a-err">${esc(x.message)}</p>`; }
  });

  $('[data-temp-save]').addEventListener('click', async () => {
    const err = $('.a-err', tform); err.textContent = '';
    const date = parseHR(tform.t_date.value);
    if (!date) { err.textContent = 'Datum upiši kao dan.mjesec.godina.'; return; }
    const time = tform.t_time.value || '12:00';
    const tocke = [];
    $('[data-temp-rows]').querySelectorAll('tr').forEach(tr => {
      const z = rowZ(tr), t = num(tr.querySelector('.t-t').value);
      if (z != null && t != null && z >= 0 && z <= 100 && t > -2 && t < 35) tocke.push({ z, t });
    });
    if (!tocke.length) { err.textContent = 'Upiši barem jednu temperaturu.'; return; }
    const item = {
      id: Math.random().toString(36).slice(2, 12),
      vrijeme: `${date}T${time}`,
      tocke: tocke.sort((a, b) => a.z - b.z),
      model: tModel ? { t0: Math.round(tModel.T0 * 10) / 10, tocke: tocke.filter(p => p.z > 0).map(p => ({ z: p.z, t: tModel.at(p.z) })) } : null,
      napomena: tform.t_note.value.trim().slice(0, 200),
      autor: $('.a-user span').textContent
    };
    const btn = $('[data-temp-save]'); btn.disabled = true; $('[data-temp-progress]').textContent = 'Spremam…';
    try {
      if (mode === 'github') tList = await gh.updateJSON('data/mjerenja.json', l => [item, ...l].sort((a, b) => b.vrijeme.localeCompare(a.vrijeme)), `Mjerenje temperature mora ${tform.t_date.value} ${time}\n\nUrednik: ${item.autor}`);
      else if (mode === 'server') tList = (await api('mjerenja.php', { action: 'add', item })).list;
      else { const l = JSON.parse(localStorage.getItem('kpa-demo-mjerenja') || '[]'); l.unshift(item); localStorage.setItem('kpa-demo-mjerenja', JSON.stringify(l)); tList.unshift(item); }
      tHist(); toast(mode === 'github' ? 'Mjerenje spremljeno. Na stranici za 1–2 minute.' : 'Mjerenje spremljeno.');
      $('[data-temp-rows]').querySelectorAll('.t-t').forEach(i => i.value = ''); updModel();
    } catch (x) { err.textContent = x.message; }
    btn.disabled = false; $('[data-temp-progress]').textContent = '';
  });

  init();
})();
