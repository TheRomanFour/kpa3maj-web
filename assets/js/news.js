/* KPA "3. maj" — vijesti, arhiva, galerija (podaci iz data/vijesti.json) */
(function () {
  const MEDIA = 'media/';
  const MONTHS = ['siječnja', 'veljače', 'ožujka', 'travnja', 'svibnja', 'lipnja', 'srpnja', 'kolovoza', 'rujna', 'listopada', 'studenoga', 'prosinca'];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const strip = h => { const d = document.createElement('div'); d.innerHTML = h; return d.textContent || ''; };
  const fmtDate = iso => { const [y, m, d] = iso.split('-').map(Number); return `${d}. ${MONTHS[m - 1]} ${y}.`; };
  const src = (img, thumb) => MEDIA + img[0] + (thumb ? '-t' : '') + '.webp';
  const PLACEHOLDER = '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M6 40c6-5 12-5 18 0s12 5 18 0 12-5 16-2"/><path d="M6 50c6-5 12-5 18 0s12 5 18 0 12-5 16-2"/><circle cx="40" cy="18" r="4"/><circle cx="48" cy="10" r="2.5"/><circle cx="33" cy="9" r="2"/></svg>';

  let cache;
  async function load() {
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
        document.body.insertAdjacentHTML('beforeend', '<div class="demo-bar">Demo: prikazane su i testne vijesti iz ovog preglednika</div>');
      }
    } catch (e) {}
    items.sort((a, b) => b.date.localeCompare(a.date));
    cache = items;
    return items;
  }
  const imgSrc = (img, thumb) => img[0].startsWith('data:') ? img[0] : src(img, thumb);

  function card(it, variant = '') {
    const img = it.images && it.images[0];
    const ex = strip((it.body || []).join(' ')).slice(0, 220);
    const cls = 'post' + (variant ? ' post--' + variant : '') + (img ? '' : ' post--noimg');
    const thumb = img ? `<img src="${esc(imgSrc(img, variant !== 'big'))}" alt="" loading="lazy" width="${img[1] || 520}" height="${img[2] || 390}">` : PLACEHOLDER;
    const count = it.images && it.images.length > 1 ? `<span class="post__count">${it.images.length} fotografija</span>` : '';
    return `<a class="${cls}" href="vijest.html?id=${encodeURIComponent(it.id)}">
      <div class="post__img">${thumb}${variant === 'row' ? '' : count}</div>
      <div><div class="post__date">${fmtDate(it.date)}</div>
      <h3 class="post__title">${esc(it.title)}</h3>
      ${variant === 'row' ? '' : `<p class="post__ex">${esc(ex)}</p>`}</div></a>`;
  }

  /* ---- naslovnica: zadnje 4 ---- */
  async function home(el) {
    const items = await load();
    const [a, ...rest] = items;
    el.innerHTML = `<div class="news-feature">${card(a, 'big')}<div class="news-side">${rest.slice(0, 3).map(i => card(i, 'row')).join('')}</div></div>`;
  }

  /* ---- popis vijesti ---- */
  async function list(el) {
    const items = await load();
    const params = new URLSearchParams(location.search);
    let year = params.get('godina') || 'sve';
    let q = params.get('q') || '';
    let shown = 18;
    const years = [...new Set(items.map(i => i.date.slice(0, 4)))];
    const yearsEl = document.querySelector('.years');
    const searchEl = document.querySelector('.search input');
    const countEl = document.querySelector('[data-count]');
    yearsEl.innerHTML = ['sve', ...years].map(y => `<button class="chip" data-y="${y}" aria-pressed="${y === year}">${y === 'sve' ? 'Sve godine' : y}</button>`).join('');
    searchEl.value = q;
    const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');
    const index = items.map(i => norm(i.title + ' ' + strip((i.body || []).join(' '))));

    function filtered() {
      const nq = norm(q.trim());
      return items.filter((it, k) => (year === 'sve' || it.date.startsWith(year)) && (!nq || nq.split(/\s+/).every(w => index[k].includes(w))));
    }
    function render(append) {
      const f = filtered();
      const slice = f.slice(0, shown);
      let html = '', lastY = null, start = append ? el.querySelectorAll('.post').length : 0;
      slice.forEach((it, k) => {
        const y = it.date.slice(0, 4);
        if (year === 'sve' && !q && y !== lastY) html += `<div class="year-split" aria-hidden="true">${y}</div>`;
        lastY = y;
        html += card(it).replace('class="post', k >= start ? 'class="post is-new' : 'class="post');
      });
      el.innerHTML = html || `<p class="empty">Nema vijesti za ovaj upit. Pokušaj s drugom riječi ili odaberi „Sve godine”.</p>`;
      countEl.textContent = f.length === 1 ? '1 vijest' : `${f.length} vijesti`;
      document.querySelector('.more').hidden = f.length <= shown;
      const u = new URL(location); year === 'sve' ? u.searchParams.delete('godina') : u.searchParams.set('godina', year);
      q ? u.searchParams.set('q', q) : u.searchParams.delete('q'); history.replaceState(null, '', u);
    }
    yearsEl.addEventListener('click', e => {
      const b = e.target.closest('[data-y]'); if (!b) return;
      year = b.dataset.y; shown = 18;
      yearsEl.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', c === b));
      render();
    });
    let t; searchEl.addEventListener('input', () => { clearTimeout(t); t = setTimeout(() => { q = searchEl.value; shown = 18; render(); }, 180); });
    document.querySelector('.more button').addEventListener('click', () => { shown += 18; render(true); });
    render();
  }

  /* ---- jedna vijest ---- */
  async function article(el) {
    const items = await load();
    const id = new URLSearchParams(location.search).get('id');
    const k = items.findIndex(i => i.id === id);
    if (k < 0) {
      el.innerHTML = `<h1>Vijest nije pronađena</h1><p>Možda je premještena ili joj je promijenjen naslov.</p><p><a class="btn btn--sea" href="vijesti.html">Sve vijesti</a></p>`;
      return;
    }
    const it = items[k];
    document.title = `${it.title} – KPA „3. maj” Rijeka`;
    const body = (it.body || []).map(p => `<p>${p}</p>`).join('');
    const gal = (it.images || []).map((img, n) =>
      `<button data-full="${esc(imgSrc(img))}" data-thumb="${esc(imgSrc(img, true))}" aria-label="Otvori fotografiju ${n + 1}"><img src="${esc(imgSrc(img, true))}" alt="" loading="lazy" width="${img[1] || 520}" height="${img[2] || 390}"></button>`).join('');
    const newer = items[k - 1], older = items[k + 1];
    el.innerHTML = `
      <div class="crumbs"><a href="vijesti.html">Vijesti</a> / ${it.date.slice(0, 4)}</div>
      <div class="article__date">${fmtDate(it.date)}</div>
      <h1>${esc(it.title)}</h1>
      <div class="article__body prose">${body}</div>
      ${gal ? `<div class="gallery" data-lb>${gal}</div>` : ''}
      <nav class="pager" aria-label="Druge vijesti">
        ${older ? `<a href="vijest.html?id=${encodeURIComponent(older.id)}"><span>Starija vijest</span><strong>${esc(older.title)}</strong></a>` : '<span></span>'}
        ${newer ? `<a href="vijest.html?id=${encodeURIComponent(newer.id)}"><span>Novija vijest</span><strong>${esc(newer.title)}</strong></a>` : '<span></span>'}
      </nav>`;
    // stari linkovi na dokumente: docs/... ostaju relativni
  }

  /* ---- galerija: albumi iz vijesti ---- */
  async function gallery(el) {
    const items = (await load()).filter(i => (i.images || []).length >= 3);
    let extra = [];
    try { extra = await (await fetch('data/galerija.json')).json(); } catch (e) {}
    const years = [...new Set(items.map(i => i.date.slice(0, 4)))];
    const yearsEl = document.querySelector('.years');
    let year = years[0];
    yearsEl.innerHTML = [...years, 'stari'].map(y => `<button class="chip" data-y="${y}" aria-pressed="${y === year}">${y === 'stari' ? 'Stari albumi' : y}</button>`).join('');
    function render() {
      let albums;
      if (year === 'stari') albums = extra.map(a => ({ title: a.title, sub: `${a.images.length} fotografija`, images: a.images }));
      else albums = items.filter(i => i.date.startsWith(year)).map(i => ({ title: i.title, sub: `${fmtDate(i.date)} · ${i.images.length} fotografija`, images: i.images, id: i.id }));
      el.innerHTML = albums.map((a, k) => `<button class="album${k === 0 ? ' album--wide' : ''}" data-k="${k}">
        <img src="${esc(imgSrc(a.images[0], k !== 0))}" alt="" loading="lazy">
        <span class="album__t"><strong>${esc(a.title)}</strong><span>${esc(a.sub)}</span></span></button>`).join('');
      el.querySelectorAll('.album').forEach(b => b.onclick = () => {
        const a = albums[+b.dataset.k];
        KPA.lightbox(a.images.map(img => ({ full: imgSrc(img), thumb: imgSrc(img, true) })), 0);
      });
    }
    yearsEl.addEventListener('click', e => {
      const b = e.target.closest('[data-y]'); if (!b) return;
      year = b.dataset.y; yearsEl.querySelectorAll('.chip').forEach(c => c.setAttribute('aria-pressed', c === b)); render();
    });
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
