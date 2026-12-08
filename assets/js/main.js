/* KPA "3. maj" — zajednički JS: tema, izbornik, dubinomjer, mjehurići, lightbox */
(function () {
  const root = document.documentElement;
  root.classList.add('js');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---- tema ---- */
  const themeBtn = document.querySelector('.theme-btn');
  // noćna naslovna fotografija se učitava tek kad zatreba (tamna tema)
  const night = document.querySelector('.hero__night');
  const loadNight = () => {
    if (!night || night.src) return;
    night.onload = () => night.classList.add('loaded');
    night.srcset = night.dataset.srcset; night.src = night.dataset.src;
  };
  const applyTheme = (t) => {
    root.dataset.theme = t;
    if (t === 'dark') loadNight();
    if (themeBtn) themeBtn.setAttribute('aria-label', t === 'dark' ? 'Uključi svijetlu temu' : 'Uključi tamnu temu');
  };
  if (themeBtn) {
    applyTheme(root.dataset.theme || 'light');
    themeBtn.addEventListener('click', () => {
      const t = root.dataset.theme === 'dark' ? 'light' : 'dark';
      applyTheme(t);
      try { localStorage.setItem('kpa-theme', t); } catch (e) {}
    });
    // dok korisnik sam ne odabere, tema prati postavku uređaja
    const mq = matchMedia('(prefers-color-scheme: dark)');
    if (mq.addEventListener) mq.addEventListener('change', e => { try { if (!localStorage.getItem('kpa-theme')) applyTheme(e.matches ? 'dark' : 'light'); } catch (x) {} });
  }

  /* ---- izbornik (mobitel) ---- */
  const menuBtn = document.querySelector('.menu-btn');
  if (menuBtn) {
    menuBtn.addEventListener('click', () => {
      const open = document.body.classList.toggle('nav-open');
      menuBtn.setAttribute('aria-expanded', open);
      document.body.style.overflow = open ? 'hidden' : '';
    });
    document.querySelectorAll('.nav a').forEach(a => a.addEventListener('click', () => {
      document.body.classList.remove('nav-open'); document.body.style.overflow = '';
      menuBtn.setAttribute('aria-expanded', false);
    }));
    addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('nav-open')) menuBtn.click(); });
  }

  /* ---- zaglavlje + dubinomjer ---- */
  const head = document.querySelector('.site-head');
  const hero = document.querySelector('.hero');
  const gauge = document.querySelector('.gauge');
  const mark = gauge && gauge.querySelector('.gauge__mark');
  const maxDepth = gauge ? +gauge.dataset.max || 30 : 30;
  // procijenjena temperatura na dubini (iz more.js) – drugi redak oznake
  let tempEl = null;
  if (mark) { tempEl = document.createElement('small'); tempEl.className = 'gauge__temp'; mark.appendChild(tempEl); }
  document.addEventListener('kpa:sea', () => { if (tempEl) { mark.title = 'Procjena temperature mora na toj dubini (sezonski profil + izmjerena površina)'; requestAnimationFrame(onScroll); } });
  const mcta = /kontakt\.html$/.test(location.pathname) ? null : document.querySelector('.m-cta');
  const foot = document.querySelector('.site-foot');
  let lastY = scrollY, ticking = false;
  function onScroll() {
    const y = scrollY;
    const heroH = hero ? hero.offsetHeight - 80 : 10;
    if (head) {
      head.classList.toggle('is-solid', y > heroH || (!hero && y > 10));
      head.classList.toggle('is-hidden', y > 400 && y > lastY && !document.body.classList.contains('nav-open'));
    }
    if (gauge) {
      const max = document.documentElement.scrollHeight - innerHeight;
      const p = max > 0 ? Math.min(1, Math.max(0, y / max)) : 0;
      mark.style.top = (p * 100) + '%';
      const z = p * maxDepth;
      mark.firstChild.textContent = '−' + z.toFixed(1).replace('.', ',') + ' m';
      const sp = window.KPA && KPA.seaProfile;
      if (sp && tempEl) { const t = sp.at(z); tempEl.textContent = t == null ? '' : '≈ ' + t.toFixed(1).replace('.', ',') + ' °C'; }
      gauge.classList.toggle('on-hero', !!hero && y < heroH - 200);
      document.body.classList.toggle('past-hero', !!hero && y > heroH - 200);
      gauge.classList.add('active');
      clearTimeout(gauge._t); gauge._t = setTimeout(() => gauge.classList.remove('active'), 1300);
    }
    if (mcta) {
      const nearFoot = foot && y + innerHeight > foot.offsetTop + 60;
      mcta.classList.toggle('show', y > (hero ? heroH - 120 : 320) && !nearFoot);
    }
    lastY = y; ticking = false;
  }
  addEventListener('scroll', () => { if (!ticking) { requestAnimationFrame(onScroll); ticking = true; } }, { passive: true });
  onScroll();

  /* ---- povlačenje po dubinomjeru (mobitel) ---- */
  if (gauge && matchMedia('(max-width: 900px)').matches) {
    let dragging = false;
    const go = e => {
      const r = gauge.getBoundingClientRect();
      const p = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
      scrollTo({ top: p * (document.documentElement.scrollHeight - innerHeight), behavior: 'instant' });
    };
    gauge.addEventListener('pointerdown', e => { dragging = true; gauge.classList.add('drag'); gauge.setPointerCapture(e.pointerId); go(e); });
    gauge.addEventListener('pointermove', e => { if (dragging) go(e); });
    const end = () => { dragging = false; gauge.classList.remove('drag'); };
    gauge.addEventListener('pointerup', end); gauge.addEventListener('pointercancel', end);
  }

  /* ---- mjehurići u heroju ---- */
  const cv = document.querySelector('.hero canvas');
  if (cv && !reduce) {
    const ctx = cv.getContext('2d');
    let w, h, dpr, bubbles = [], running = true;
    const resize = () => {
      dpr = Math.min(devicePixelRatio || 1, 2);
      w = cv.clientWidth; h = cv.clientHeight;
      cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const make = (init) => ({
      x: Math.random() * w,
      y: init ? Math.random() * h : h + 20,
      r: 1.5 + Math.random() * Math.random() * 7,
      s: .25 + Math.random() * .9,
      ph: Math.random() * 6.28,
      a: .15 + Math.random() * .4
    });
    resize(); addEventListener('resize', resize);
    // mjehurići se dižu iz grupe ronilaca – gušći u lijevoj polovici
    for (let i = 0; i < Math.min(70, w / 14); i++) bubbles.push(make(true));
    const io = new IntersectionObserver(([e]) => { running = e.isIntersecting; if (running) requestAnimationFrame(tick); });
    io.observe(cv);
    function tick(t) {
      if (!running) return;
      ctx.clearRect(0, 0, w, h);
      for (const b of bubbles) {
        b.y -= b.s * (1 + b.r / 6);
        const x = b.x + Math.sin(t / 900 + b.ph) * (2 + b.r);
        if (b.y < -20) Object.assign(b, make(false));
        const fade = Math.min(1, b.y / (h * .35));
        ctx.beginPath(); ctx.arc(x, b.y, b.r, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(220,245,245,${b.a * fade})`; ctx.lineWidth = 1; ctx.stroke();
        ctx.beginPath(); ctx.arc(x - b.r * .35, b.y - b.r * .35, b.r * .28, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,255,255,${b.a * fade * .9})`; ctx.fill();
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  /* ---- reveal ---- */
  const rev = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && !reduce) {
    const ro = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); ro.unobserve(e.target); } }), { rootMargin: '0px 0px -10% 0px' });
    rev.forEach(el => ro.observe(el));
  } else rev.forEach(el => el.classList.add('in'));

  /* ---- lightbox ---- */
  const ICON = {
    prev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M15 5l-7 7 7 7"/></svg>',
    next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M9 5l7 7-7 7"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>'
  };
  let lb, items = [], idx = 0, lastFocus;
  function buildLb() {
    lb = document.createElement('div');
    lb.className = 'lb'; lb.setAttribute('role', 'dialog'); lb.setAttribute('aria-modal', 'true'); lb.setAttribute('aria-label', 'Pregled fotografija');
    lb.innerHTML = `<div class="lb__bar"><span class="lb__count"></span><button class="icon-btn lb__close" aria-label="Zatvori">${ICON.x}</button></div>
      <div class="lb__stage"><img alt=""><button class="lb__nav lb__prev" aria-label="Prethodna">${ICON.prev}</button><button class="lb__nav lb__next" aria-label="Sljedeća">${ICON.next}</button></div>
      <div class="lb__thumbs"></div>`;
    document.body.appendChild(lb);
    lb.querySelector('.lb__close').onclick = close;
    lb.querySelector('.lb__prev').onclick = () => show(idx - 1);
    lb.querySelector('.lb__next').onclick = () => show(idx + 1);
    lb.addEventListener('click', e => { if (e.target.classList.contains('lb__stage')) close(); });
    let sx = null;
    const st = lb.querySelector('.lb__stage');
    st.addEventListener('touchstart', e => sx = e.touches[0].clientX, { passive: true });
    st.addEventListener('touchend', e => { if (sx === null) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) show(idx + (dx < 0 ? 1 : -1)); sx = null; });
    addEventListener('keydown', e => {
      if (!lb.classList.contains('open')) return;
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowLeft') show(idx - 1);
      if (e.key === 'ArrowRight') show(idx + 1);
    });
  }
  function show(i) {
    idx = (i + items.length) % items.length;
    const img = lb.querySelector('.lb__stage img');
    img.style.opacity = 0;
    const it = items[idx];
    const n = new Image(); n.src = it.full;
    n.onload = n.onerror = () => { img.src = it.full; img.alt = it.alt || ''; img.style.opacity = 1; };
    lb.querySelector('.lb__count').textContent = `${idx + 1} / ${items.length}`;
    lb.querySelectorAll('.lb__thumbs button').forEach((b, k) => b.setAttribute('aria-current', k === idx));
    const cur = lb.querySelectorAll('.lb__thumbs button')[idx];
    if (cur) cur.scrollIntoView({ block: 'nearest', inline: 'center' });
    lb.querySelectorAll('.lb__nav').forEach(b => b.hidden = items.length < 2);
  }
  function open(list, start) {
    if (!lb) buildLb();
    items = list; lastFocus = document.activeElement;
    const th = lb.querySelector('.lb__thumbs');
    th.innerHTML = items.length > 1 ? items.map((it, k) => `<button aria-label="Fotografija ${k + 1}"><img src="${it.thumb}" alt="" loading="lazy"></button>`).join('') : '';
    th.querySelectorAll('button').forEach((b, k) => b.onclick = () => show(k));
    lb.classList.add('open'); document.body.style.overflow = 'hidden';
    show(start || 0);
    lb.querySelector('.lb__close').focus();
  }
  function close() { lb.classList.remove('open'); document.body.style.overflow = ''; if (lastFocus) lastFocus.focus(); }
  window.KPA = Object.assign(window.KPA || {}, { lightbox: open });

  // statičke galerije u HTML-u: <div class="gallery" data-lb> s <button data-full data-thumb>
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-lb] [data-full]');
    if (!b) return;
    const g = b.closest('[data-lb]');
    const all = [...g.querySelectorAll('[data-full]')];
    open(all.map(x => ({ full: x.dataset.full, thumb: x.dataset.thumb || x.dataset.full, alt: x.dataset.alt })), all.indexOf(b));
  });

  /* ---- godina u podnožju ---- */
  document.querySelectorAll('[data-year]').forEach(el => el.textContent = new Date().getFullYear());
})();
