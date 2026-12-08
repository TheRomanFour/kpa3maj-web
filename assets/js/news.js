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

  let cache;
  async function load() {
    await loadVrste();
    if (cache) return cache;
    const r = await fetch('data/vijesti.json', { cache: 'no-cache' });
    let items = await r.json();
    // demo vijesti iz admin sučelja (samo u ovom pregledniku, kad nema PHP-a)
    try {
      const demo = JSON.parse(localStorage.getItem('kpa-demo-news') || '[]');
      if (demo.length) {
        const ids = new Set(demo.map(d => d.id));
        items = demo.concat(items.filter(i => !ids.has(i.id)));
        const del = new Set(JSON.parse(localStorage.getItem('kpa-demo-deleted') || '[]'));
        items = items.filter(i => !del.has(i.id));
        document.body.insertAdjacentHTML('beforeend', '<div class="demo-bar">Prikazane su i tvoje testne vijesti (vidiš ih samo ti) <button type="button">Obriši testne</button></div>');
        document.querySelector('.demo-bar button').onclick = () => {
          ['kpa-demo-news', 'kpa-demo-deleted', 'kpa-demo-vrste'].forEach(k => localStorage.removeItem(k));
          location.reload();
        };
      }
    } catch (e) {}
    items.sort((a, b) => b.date.localeCompare(a.date));
    cache = items;
    return items;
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
    const items = await load();
    const [a, ...rest] = items;
    el.innerHTML = `<div class="news-feature">${card(a, 'big')}<div class="news-side">${rest.slice(0, 3).map(i => card(i, 'row')).join('')}</div></div>`;
  }

  /* ---- filtri: vrsta + godina + pretraga ----
     Tipke kad stanu u širinu, inače padajući izbornici; pretraga je na uskom ekranu gumb s povećalom. */
  const norm = s => String(s).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');
  function filters(items, opts) {
    const params = new URLSearchParams(location.search);
    const st = { cat: params.get('vrsta') || 'sve', year: params.get('godina') || 'sve', q: params.get('q') || '' };
    const bar = document.querySelector('.filterbar');
    const catsEl = bar.querySelector('.cats'), yearEl = bar.querySelector('.yearbar');
    const input = bar.querySelector('.fb-search input'), sBtn = bar.querySelector('.fb-search-btn');
    const TOP = 5;
    const index = items.map(opts.text);
    const counts = {}; items.forEach(i => counts[i.cat || 'klub'] = (counts[i.cat || 'klub'] || 0) + 1);
    const cats = [{ id: 'sve', label: 'Sve vrste' }, ...vrste.filter(v => counts[v.id]), ...(opts.extraCats || [])];

    function renderCats() {
      catsEl.innerHTML = cats.map(v => `<button class="chip" data-c="${esc(v.id)}" aria-pressed="${v.id === st.cat}">${v.id !== 'sve' && v.id !== 'stari' ? `<i data-cat="${esc(v.id)}"></i>` : ''}${esc(v.id === 'sve' ? 'Sve' : v.label)}${counts[v.id] ? ` <small>${counts[v.id]}</small>` : ''}</button>`).join('')
        + `<label class="sel sel--full${st.cat !== 'sve' ? ' is-on' : ''}"><span class="sr">Vrsta</span><select data-cat-select>${cats.map(v => `<option value="${esc(v.id)}"${v.id === st.cat ? ' selected' : ''}>${esc(v.label)}${counts[v.id] ? ` (${counts[v.id]})` : ''}</option>`).join('')}</select></label>`;
    }
    function renderYears() {
      if (st.cat === 'stari') { yearEl.hidden = true; return; }
      yearEl.hidden = false;
      const pool = st.cat === 'sve' ? items : items.filter(i => (i.cat || 'klub') === st.cat);
      const yc = {}; pool.forEach(i => { const y = i.date.slice(0, 4); yc[y] = (yc[y] || 0) + 1; });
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

    st.match = (it, k) => {
      if (!(st.cat === 'sve' || (it.cat || 'klub') === st.cat)) return false;
      if (!(st.year === 'sve' || it.date.startsWith(st.year))) return false;
      const nq = norm(st.q.trim());
      return !nq || nq.split(/\s+/).every(w => index[k].includes(w));
    };
    return st;
  }

  /* ---- popis vijesti ---- */
  async function list(el) {
    const items = await load();
    let shown = 18;
    const countEl = document.querySelector('[data-count]');
    const st = filters(items, { text: i => norm(i.title + ' ' + strip((i.body || []).join(' '))), onChange: () => { shown = 18; render(); } });
    function render(append) {
      const f = items.filter((it, k) => st.match(it, k));
      const slice = f.slice(0, shown);
      let html = '', lastY = null, start = append ? el.querySelectorAll('.post').length : 0;
      slice.forEach((it, k) => {
        const y = it.date.slice(0, 4);
        if (st.year === 'sve' && !st.q && y !== lastY) html += `<div class="year-split" aria-hidden="true">${y}</div>`;
        lastY = y;
        html += card(it).replace('class="post', k >= start ? 'class="post is-new' : 'class="post');
      });
      el.innerHTML = html || `<p class="empty">Nema vijesti za ovaj odabir. Promijeni vrstu, godinu ili pojam za pretragu.</p>`;
      countEl.textContent = f.length === 1 ? '1 vijest' : `${f.length} vijesti`;
      document.querySelector('.more').hidden = f.length <= shown;
    }
    document.querySelector('.more button').addEventListener('click', () => { shown += 18; render(true); });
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
    const items = await load();
    const id = window.KPA_ID || new URLSearchParams(location.search).get('id');
    const k = items.findIndex(i => i.id === id);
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
    const items = (await load()).filter(i => (i.images || []).length >= 1);
    let extra = [];
    try { extra = await (await fetch('data/galerija.json')).json(); } catch (e) {}
    const countEl = document.querySelector('[data-count]');
    const st = filters(items, { text: i => norm(i.title), extraCats: extra.length ? [{ id: 'stari', label: 'Stari albumi' }] : [], onChange: render });
    function render() {
      let albums;
      if (st.cat === 'stari') albums = extra.filter(a => !st.q || norm(a.title).includes(norm(st.q.trim()))).map(a => ({ title: a.title, sub: `${a.images.length} fotografija`, images: a.images }));
      else albums = items.filter((it, k) => st.match(it, k)).map(i => ({ title: i.title, sub: `${fmtDate(i.date)} · ${i.images.length} fot.`, images: i.images, id: i.id, cat: i.cat }));
      const photos = albums.reduce((n, a) => n + a.images.length, 0);
      countEl.textContent = `${albums.length} albuma · ${photos} fotografija`;
      el.innerHTML = albums.map((a, k) => `<button class="album${k === 0 ? ' album--wide' : ''}" data-k="${k}">
        <img src="${esc(imgSrc(a.images[0], k !== 0))}" alt="" loading="lazy">
        <span class="album__t">${a.cat && st.cat === 'sve' ? `<em class="post__tag" data-cat="${esc(a.cat)}">${esc(catLabel(a.cat))}</em>` : ''}<strong>${esc(a.title)}</strong><span>${esc(a.sub)}</span></span></button>`).join('')
        || '<p class="empty">Nema albuma za ovaj odabir. Promijeni vrstu, godinu ili pojam za pretragu.</p>';
      el.querySelectorAll('.album').forEach(b => b.onclick = () => {
        const a = albums[+b.dataset.k];
        KPA.lightbox(a.images.map(img => ({ full: imgSrc(img), thumb: imgSrc(img, true) })), 0);
      });
    }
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
