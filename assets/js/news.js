/* KPA "3. maj" — vijesti, arhiva, galerija (podaci iz data/vijesti.json) */
(function () {
  const MEDIA = 'media/';
  const MONTHS = ['siječnja', 'veljače', 'ožujka', 'travnja', 'svibnja', 'lipnja', 'srpnja', 'kolovoza', 'rujna', 'listopada', 'studenoga', 'prosinca'];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const strip = h => { const d = document.createElement('div'); d.innerHTML = h; return d.textContent || ''; };
  const fmtDate = iso => { const [y, m, d] = iso.split('-').map(Number); return `${d}. ${MONTHS[m - 1]} ${y}.`; };
  const src = (img, thumb) => MEDIA + img[0] + (thumb ? '-t' : '') + '.webp';
  const PLACEHOLDER = '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M6 40c6-5 12-5 18 0s12 5 18 0 12-5 16-2"/><path d="M6 50c6-5 12-5 18 0s12 5 18 0 12-5 16-2"/><circle cx="40" cy="18" r="4"/><circle cx="48" cy="10" r="2.5"/><circle cx="33" cy="9" r="2"/></svg>';

  let vrste = null;
  async function loadVrste() {
    if (vrste) return vrste;
    try { vrste = await (await fetch('data/vrste.json', { cache: 'no-cache' })).json(); } catch (e) { vrste = []; }
    try { const extra = JSON.parse(localStorage.getItem('kpa-demo-vrste') || '[]'); extra.forEach(v => { if (!vrste.some(x => x.id === v.id)) vrste.push(v); }); } catch (e) {}
    return vrste;
  }
  const catLabel = id => ((vrste || []).find(v => v.id === id) || { label: 'Klupski život' }).label;

  /* ---- učitavanje: vijesti su podijeljene po godinama (data/v/<godina>.json) ----
     data/v/godine.json je mali sažetak (broj vijesti i albuma po godini i vrsti), pa stranica
     dohvaća samo godine koje stvarno prikazuje. Ako podjela ne postoji (ili ima testnih vijesti
     iz admina), učita se cijela data/vijesti.json kao prije. */
  const byDate = (a, b) => b.date.localeCompare(a.date);
  const years = {};          // godina -> Promise<vijesti>
  let metaP;
  function demoItems() {
    try { return JSON.parse(localStorage.getItem('kpa-demo-news') || '[]'); } catch (e) { return []; }
  }
  function demoBar() {
    document.body.insertAdjacentHTML('beforeend', '<div class="demo-bar">Prikazane su i tvoje testne vijesti (vidiš ih samo ti) <button type="button">Obriši testne</button></div>');
    document.querySelector('.demo-bar button').onclick = () => {
      ['kpa-demo-news', 'kpa-demo-deleted', 'kpa-demo-vrste'].forEach(k => localStorage.removeItem(k));
      location.reload();
    };
  }
  // sažetak iz punog popisa (kad podjele nema)
  function summarize(items) {
    const g = {};
    items.forEach(it => {
      const y = it.date.slice(0, 4), c = it.cat || 'klub';
      const m = g[y] || (g[y] = { g: y, vrste: {}, albumi: {} });
      m.vrste[c] = (m.vrste[c] || 0) + 1;
      if ((it.images || []).length) { const a = m.albumi[c] || (m.albumi[c] = [0, 0]); a[0]++; a[1] += it.images.length; }
      (years[y] || (years[y] = [])).push(it);
    });
    Object.keys(years).forEach(y => { if (Array.isArray(years[y])) years[y] = Promise.resolve(years[y].sort(byDate)); });
    return { godine: Object.values(g).sort((a, b) => b.g.localeCompare(a.g)) };
  }
  async function loadAll() {
    let items = await (await fetch('data/vijesti.json', { cache: 'no-cache' })).json();
    const demo = demoItems();
    if (demo.length) {
      const ids = new Set(demo.map(d => d.id));
      const del = new Set(JSON.parse(localStorage.getItem('kpa-demo-deleted') || '[]'));
      items = demo.concat(items.filter(i => !ids.has(i.id))).filter(i => !del.has(i.id));
      demoBar();
    }
    return summarize(items.sort(byDate));
  }
  function meta() {
    if (!metaP) metaP = (async () => {
      await loadVrste();
      if (demoItems().length) return loadAll();
      try {
        const r = await fetch('data/v/godine.json', { cache: 'no-cache' });
        if (!r.ok) throw new Error(r.status);
        return await r.json();
      } catch (e) { return loadAll(); }
    })();
    return metaP;
  }
  function loadYear(y) {
    if (!years[y]) years[y] = fetch(`data/v/${y}.json`, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(a => a.sort(byDate));
    return years[y];
  }
  async function loadYears(ys) { return (await Promise.all(ys.map(loadYear))).flat().sort(byDate); }
  // broj vijesti (ili albuma) za vrstu i godinu iz sažetka
  function counter(M, kind) {
    return (cat, y) => M.godine.filter(g => !y || g.g === y).reduce((n, g) => {
      const t = g[kind];
      if (cat === 'sve') return n + Object.values(t).reduce((a, v) => a + (Array.isArray(v) ? v[0] : v), 0);
      const v = t[cat]; return n + (Array.isArray(v) ? v[0] : v || 0);
    }, 0);
  }

  // svaka vijest ima svoju stranicu vijesti/<id>.html (stvara je GitHub Action); dok je nema, 404 preusmjeri na vijest.html?id=
  const newsUrl = id => `vijesti/${encodeURIComponent(id)}.html`;
  const imgSrc = (img, thumb) => img[0].startsWith('data:') ? img[0] : src(img, thumb);

  function card(it, variant = '') {
    const img = it.images && it.images[0];
    const ex = strip((it.body || []).join(' ')).slice(0, 220);
    const cls = 'post' + (variant ? ' post--' + variant : '') + (img ? '' : ' post--noimg');
    const thumb = img ? `<img src="${esc(imgSrc(img, variant !== 'big'))}" alt="" loading="lazy" width="${img[1] || 520}" height="${img[2] || 390}">` : PLACEHOLDER;
    const count = it.images && it.images.length > 1 ? `<span class="post__count">${it.images.length} fotografija</span>` : '';
    return `<a class="${cls}" href="${newsUrl(it.id)}">
      <div class="post__img">${thumb}${variant === 'row' ? '' : count}</div>
      <div><div class="post__date">${fmtDate(it.date)}<span class="post__tag" data-cat="${esc(it.cat || 'klub')}">${esc(catLabel(it.cat || 'klub'))}</span></div>
      <h3 class="post__title">${esc(it.title)}</h3>
      ${variant === 'row' ? '' : `<p class="post__ex">${esc(ex)}</p>`}</div></a>`;
  }

  /* ---- naslovnica: zadnje 4 ---- */
  async function home(el) {
    const M = await meta(), ys = [];
    let n = 0;
    for (const g of M.godine) { ys.push(g.g); n += Object.values(g.vrste).reduce((a, v) => a + v, 0); if (n >= 4) break; }
    const [a, ...rest] = await loadYears(ys);
    el.innerHTML = `<div class="news-feature">${card(a, 'big')}<div class="news-side">${rest.slice(0, 3).map(i => card(i, 'row')).join('')}</div></div>`;
  }

  /* ---- filtri: vrsta + godina + pretraga ----
     Tipke kad stanu u širinu, inače padajući izbornici; pretraga je na uskom ekranu gumb s povećalom. */
  const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');
  function filters(opts) {
    const params = new URLSearchParams(location.search);
    const st = { cat: params.get('vrsta') || 'sve', year: params.get('godina') || 'sve', q: params.get('q') || '' };
    const bar = document.querySelector('.filterbar');
    const catsEl = bar.querySelector('.cats'), yearEl = bar.querySelector('.yearbar');
    const input = bar.querySelector('.fb-search input'), sBtn = bar.querySelector('.fb-search-btn');
    const TOP = 5;
    const index = new Map();
    const counts = {}; vrste.forEach(v => counts[v.id] = opts.count(v.id)); (opts.extraCats || []).forEach(v => counts[v.id] = v.n);
    const cats = [{ id: 'sve', label: 'Sve vrste' }, ...vrste.filter(v => counts[v.id]), ...(opts.extraCats || [])];

    function renderCats() {
      catsEl.innerHTML = cats.map(v => `<button class="chip" data-c="${esc(v.id)}" aria-pressed="${v.id === st.cat}">${v.id !== 'sve' && v.id !== 'stari' ? `<i data-cat="${esc(v.id)}"></i>` : ''}${esc(v.id === 'sve' ? 'Sve' : v.label)}${counts[v.id] ? ` <small>${counts[v.id]}</small>` : ''}</button>`).join('')
        + `<label class="sel sel--full${st.cat !== 'sve' ? ' is-on' : ''}"><span class="sr">Vrsta</span><select data-cat-select>${cats.map(v => `<option value="${esc(v.id)}"${v.id === st.cat ? ' selected' : ''}>${esc(v.label)}${counts[v.id] ? ` (${counts[v.id]})` : ''}</option>`).join('')}</select></label>`;
    }
    function renderYears() {
      if (st.cat === 'stari') { yearEl.hidden = true; return; }
      yearEl.hidden = false;
      const yc = {}; opts.years.forEach(y => { const n = opts.count(st.cat, y); if (n) yc[y] = n; });
      const ys = Object.keys(yc).sort().reverse();
      if (st.year !== 'sve' && !ys.includes(st.year)) st.year = 'sve';
      const top = ys.slice(0, TOP), older = ys.slice(TOP), olderOn = older.includes(st.year);
      yearEl.innerHTML = `<button class="chip chip--year" data-y="sve" aria-pressed="${st.year === 'sve'}">Sve godine</button>`
        + top.map(y => `<button class="chip chip--year" data-y="${y}" aria-pressed="${y === st.year}">${y}</button>`).join('')
        + (older.length ? `<label class="sel sel--older${olderOn ? ' is-on' : ''}"><span class="sr">Starije godine</span><select data-year-select>
            <option value="">${olderOn ? st.year : 'Starije'}</option>${older.map(y => `<option value="${y}"${y === st.year ? ' selected' : ''}>${y} (${yc[y]})</option>`).join('')}</select></label>` : '')
        + `<label class="sel sel--full${st.year !== 'sve' ? ' is-on' : ''}"><span class="sr">Godina</span><select data-year-select><option value="sve">Sve godine</option>${ys.map(y => `<option value="${y}"${y === st.year ? ' selected' : ''}>${y} (${yc[y]})</option>`).join('')}</select></label>`;
    }
    // stanu li tipke? ako ne – padajući izbornik
    function fit() {
      [catsEl, yearEl].forEach(row => {
        row.classList.remove('is-collapsed');
        const chips = [...row.querySelectorAll('.chip, .sel--older')];
        if (!chips.length) return;
        const need = chips.reduce((w, c) => w + c.offsetWidth + 6, 0);
        row.classList.toggle('is-collapsed', need > row.clientWidth + 1);
      });
      bar.classList.toggle('is-compact', catsEl.classList.contains('is-collapsed') && (yearEl.hidden || yearEl.classList.contains('is-collapsed')));
      const on = catsEl.querySelector('.chip[aria-pressed="true"]');
      if (on && !catsEl.classList.contains('is-collapsed')) catsEl.scrollLeft = on.offsetLeft - catsEl.offsetLeft - 16;
    }
    const sync = () => {
      const u = new URL(location);
      st.cat === 'sve' ? u.searchParams.delete('vrsta') : u.searchParams.set('vrsta', st.cat);
      st.year === 'sve' ? u.searchParams.delete('godina') : u.searchParams.set('godina', st.year);
      st.q ? u.searchParams.set('q', st.q) : u.searchParams.delete('q');
      history.replaceState(null, '', u);
    };
    const changed = () => { sync(); opts.onChange(); };
    renderCats(); renderYears();
    requestAnimationFrame(fit);
    if ('ResizeObserver' in window) new ResizeObserver(() => fit()).observe(bar); else addEventListener('resize', fit);

    catsEl.addEventListener('click', e => {
      const b = e.target.closest('[data-c]'); if (!b) return;
      st.cat = b.dataset.c; renderCats(); renderYears(); fit(); changed();
    });
    yearEl.addEventListener('click', e => {
      const b = e.target.closest('[data-y]'); if (!b) return;
      st.year = b.dataset.y; renderYears(); fit(); changed();
    });
    bar.addEventListener('change', e => {
      if (e.target.matches('[data-cat-select]')) { st.cat = e.target.value; renderCats(); renderYears(); }
      else if (e.target.matches('[data-year-select]')) { if (!e.target.value) return; st.year = e.target.value; renderYears(); }
      else return;
      fit(); changed();
    });

    // pretraga
    input.value = st.q;
    if (st.q) bar.classList.add('search-open');
    let t; input.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { st.q = input.value; changed(); }, 180); });
    input.addEventListener('keydown', e => { if (e.key === 'Enter') input.blur(); });
    sBtn.addEventListener('click', () => {
      const open = bar.classList.toggle('search-open');
      sBtn.setAttribute('aria-expanded', open);
      if (open) input.focus(); else if (st.q) { st.q = ''; input.value = ''; changed(); }
    });

    st.match = it => {
      if (!(st.cat === 'sve' || (it.cat || 'klub') === st.cat)) return false;
      if (!(st.year === 'sve' || it.date.startsWith(st.year))) return false;
      const nq = norm(st.q.trim());
      if (!nq) return true;
      if (!index.has(it.id)) index.set(it.id, norm(opts.text(it)));
      return nq.split(/\s+/).every(w => index.get(it.id).includes(w));
    };
    // koje godine treba dohvatiti da se prikaže prvih `shown` rezultata
    st.need = shown => {
      if (st.q.trim()) return opts.years;                      // pretraga gleda sve godine
      if (st.year !== 'sve') return [st.year];
      const out = []; let n = 0;
      for (const y of opts.years) { const c = opts.count(st.cat, y); if (!c) continue; out.push(y); n += c; if (n >= shown) break; }
      return out;
    };
    st.total = () => opts.count(st.cat, st.year === 'sve' ? null : st.year);
    return st;
  }

  /* ---- popis vijesti ---- */
  async function list(el) {
    const M = await meta(), count = counter(M, 'vrste');
    let shown = 18, run = 0;
    const countEl = document.querySelector('[data-count]'), moreEl = document.querySelector('.more');
    const st = filters({ years: M.godine.map(g => g.g), count, text: i => i.title + ' ' + strip((i.body || []).join(' ')), onChange: () => { shown = 18; render(); } });
    async function render(append) {
      const my = ++run;
      if (st.q.trim()) countEl.textContent = 'Pretražujem…';
      const items = await loadYears(st.need(shown));
      if (my !== run) return;                                  // u međuvremenu je promijenjen odabir
      const f = items.filter(st.match);
      const total = st.q.trim() ? f.length : st.total();
      const slice = f.slice(0, shown);
      let html = '', lastY = null, start = append ? el.querySelectorAll('.post').length : 0;
      slice.forEach((it, k) => {
        const y = it.date.slice(0, 4);
        if (st.year === 'sve' && !st.q && y !== lastY) html += `<div class="year-split" aria-hidden="true">${y}</div>`;
        lastY = y;
        html += card(it).replace('class="post', k >= start ? 'class="post is-new' : 'class="post');
      });
      el.innerHTML = html || `<p class="empty">Nema vijesti za ovaj odabir. Promijeni vrstu, godinu ili pojam za pretragu.</p>`;
      countEl.textContent = total === 1 ? '1 vijest' : `${total} vijesti`;
      moreEl.hidden = total <= shown;
    }
    moreEl.querySelector('button').addEventListener('click', () => { shown += 18; render(true); });
    render();
  }

  /* ---- dnevnik urona na dnu vijesti ---- */
  function diveBox(u) {
    if (!u) return '';
    const n = v => String(v).replace('.', ',');
    const rows = [
      ['Mjesto', u.mjesto], ['Najveća dubina', u.dubina != null && `${n(u.dubina)} m`], ['Trajanje', u.trajanje != null && `${n(u.trajanje)} min`],
      ['More na površini', u.tpov != null && `${n(u.tpov)} °C`], ['More na dnu', u.tdno != null && `${n(u.tdno)} °C`],
      ['Vidljivost', u.vidljivost != null && `${n(u.vidljivost)} m`], ['Struja', u.struja], ['Ronilaca', u.ronilaca],
      ['Vrijeme i more', u.uvjeti], ['Viđeno', u.napomena]
    ].filter(r => r[1] || r[1] === 0);
    if (!rows.length) return '';
    return `<aside class="dive-log" aria-label="Podaci o uronu"><h2>Podaci o uronu</h2><dl>${rows.map(([k, v]) => `<div${['Vrijeme i more', 'Viđeno', 'Mjesto'].includes(k) ? ' class="wide"' : ''}><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl></aside>`;
  }

  /* ---- jedna vijest ---- */
  async function article(el) {
    // zasebna stranica vijesti (vijesti/<id>.html) već sadrži cijeli tekst – ništa ne treba dohvaćati
    if (window.KPA_ID && el.querySelector('h1') && !demoItems().length) return;
    const id = window.KPA_ID || new URLSearchParams(location.search).get('id') || '';
    const M = await meta(), all = M.godine.map(g => g.g), y = id.slice(0, 4), at = all.indexOf(y);
    // godina vijesti i susjedne (za „starija/novija”); ako id ne počinje godinom, sve
    let items = await loadYears(at < 0 ? all : all.slice(Math.max(0, at - 1), at + 2));
    let k = items.findIndex(i => i.id === id);
    if (k < 0 && at >= 0) { items = await loadYears(all); k = items.findIndex(i => i.id === id); }
    if (k < 0) {
      el.innerHTML = `<h1>Vijest nije pronađena</h1><p>Možda je premještena ili joj je promijenjen naslov.</p><p><a class="btn btn--sea" href="vijesti.html">Sve vijesti</a></p>`;
      return;
    }
    const it = items[k];
    document.title = `${it.title} – KPA „3. maj” Rijeka`;
    if (!window.KPA_ID) { const c = document.querySelector('link[rel=canonical]'); if (c) c.href = new URL(newsUrl(it.id), c.href.replace(/[^/]*$/, '')).href; }
    const body = (it.body || []).map(p => `<p>${p}</p>`).join('');
    const gal = (it.images || []).map((img, n) =>
      `<button data-full="${esc(imgSrc(img))}" data-thumb="${esc(imgSrc(img, true))}" aria-label="Otvori fotografiju ${n + 1}"><img src="${esc(imgSrc(img, true))}" alt="" loading="lazy" width="${img[1] || 520}" height="${img[2] || 390}"></button>`).join('');
    const newer = items[k - 1], older = items[k + 1];
    el.innerHTML = `
      <div class="crumbs"><a href="vijesti.html">Vijesti</a> / ${it.date.slice(0, 4)}</div>
      <div class="article__date">${fmtDate(it.date)}</div>
      <h1>${esc(it.title)}</h1>
      <div class="article__body prose">${body}</div>
      ${diveBox(it.uron)}
      ${gal ? `<div class="gallery" data-lb>${gal}</div>` : ''}
      <nav class="pager" aria-label="Druge vijesti">
        ${older ? `<a href="${newsUrl(older.id)}"><span>Starija vijest</span><strong>${esc(older.title)}</strong></a>` : '<span></span>'}
        ${newer ? `<a href="${newsUrl(newer.id)}"><span>Novija vijest</span><strong>${esc(newer.title)}</strong></a>` : '<span></span>'}
      </nav>`;
    // stari linkovi na dokumente: docs/... ostaju relativni
  }

  /* ---- galerija: albumi iz vijesti ---- */
  async function gallery(el) {
    const M = await meta(), count = counter(M, 'albumi');
    let extra = [];
    try { extra = await (await fetch('data/galerija.json')).json(); } catch (e) {}
    const photos = (cat, y) => M.godine.filter(g => !y || g.g === y).reduce((n, g) =>
      n + Object.entries(g.albumi).filter(([c]) => cat === 'sve' || c === cat).reduce((a, [, v]) => a + v[1], 0), 0);
    const countEl = document.querySelector('[data-count]'), moreEl = document.querySelector('.more');
    let shown = 24, run = 0;
    const st = filters({ years: M.godine.map(g => g.g), count, text: i => i.title, extraCats: extra.length ? [{ id: 'stari', label: 'Stari albumi', n: extra.length }] : [], onChange: () => { shown = 24; render(); } });
    async function render() {
      const my = ++run;
      let albums, total, nPhotos;
      if (st.cat === 'stari') {
        albums = extra.filter(a => !st.q || norm(a.title).includes(norm(st.q.trim()))).map(a => ({ title: a.title, sub: `${a.images.length} fotografija`, images: a.images }));
        total = albums.length; nPhotos = albums.reduce((n, a) => n + a.images.length, 0);
      } else {
        const items = (await loadYears(st.need(shown))).filter(i => (i.images || []).length);
        if (my !== run) return;
        albums = items.filter(st.match).map(i => ({ title: i.title, sub: `${fmtDate(i.date)} · ${i.images.length} fot.`, images: i.images, id: i.id, cat: i.cat }));
        const y = st.year === 'sve' ? null : st.year;
        total = st.q.trim() ? albums.length : count(st.cat, y);
        nPhotos = st.q.trim() ? albums.reduce((n, a) => n + a.images.length, 0) : photos(st.cat, y);
      }
      const slice = albums.slice(0, shown);
      countEl.textContent = `${total} albuma · ${nPhotos} fotografija`;
      el.innerHTML = slice.map((a, k) => `<button class="album${k === 0 ? ' album--wide' : ''}" data-k="${k}">
        <img src="${esc(imgSrc(a.images[0], k !== 0))}" alt="" loading="lazy">
        <span class="album__t">${a.cat && st.cat === 'sve' ? `<em class="post__tag" data-cat="${esc(a.cat)}">${esc(catLabel(a.cat))}</em>` : ''}<strong>${esc(a.title)}</strong><span>${esc(a.sub)}</span></span></button>`).join('')
        || '<p class="empty">Nema albuma za ovaj odabir. Promijeni vrstu, godinu ili pojam za pretragu.</p>';
      moreEl.hidden = total <= shown;
      el.querySelectorAll('.album').forEach(b => b.onclick = () => {
        const a = slice[+b.dataset.k];
        KPA.lightbox(a.images.map(img => ({ full: imgSrc(img), thumb: imgSrc(img, true) })), 0);
      });
    }
    moreEl.querySelector('button').addEventListener('click', () => { shown += 24; render(); });
    render();
  }

  const run = { home, list, article, gallery };
  document.querySelectorAll('[data-news]').forEach(el => {
    run[el.dataset.news](el).catch(err => {
      console.error(err);
      el.innerHTML = '<p class="empty">Vijesti se trenutno ne mogu učitati. Osvježi stranicu za nekoliko trenutaka.</p>';
    });
  });
})();
