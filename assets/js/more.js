/* KPA "3. maj" — stanje mora i vremena uživo (Open-Meteo, bez ključa, CC BY 4.0) */
(function () {
  const RIJEKA = { name: 'Rijeka (Kantrida)', lat: 45.336, lon: 14.375 };
  // air/sea = nazivi DHMZ postaja (zrak: hrvatska_n.xml, more: more_n.xml)
  // zrak za Rijeku: DHMZ noću (oko 22–05 h) javlja samo nekoliko postaja, pa redom: Rijeka, Opatija, Rijeka-aerodrom (Krk)
  const AIR_RIJEKA = ['Rijeka', 'Opatija', 'Rijeka-aerodrom'];
  const COAST = [
    { name: 'Umag', lat: 45.43, lon: 13.52 },
    { name: 'Pula', lat: 44.87, lon: 13.84, air: ['Pula-aerodrom', 'Pula'], sea: 'Pula' },
    { name: 'Rijeka', lat: 45.336, lon: 14.375, air: AIR_RIJEKA, sea: 'Opatija' },
    { name: 'Krk', lat: 45.02, lon: 14.57, air: 'Malinska', sea: 'Malinska' },
    { name: 'Mali Lošinj', lat: 44.53, lon: 14.47, air: 'Mali Lošinj', sea: 'Mali Losinj' },
    { name: 'Rab', lat: 44.76, lon: 14.76, air: 'Rab', sea: 'Rab' },
    { name: 'Zadar', lat: 44.12, lon: 15.22, air: ['Zadar', 'Zadar-aerodrom'], sea: 'Zadar' },
    { name: 'Šibenik', lat: 43.73, lon: 15.89, air: 'Šibenik', sea: 'Šibenik' },
    { name: 'Split', lat: 43.51, lon: 16.44, air: ['Split-Marjan', 'Split-aerodrom'], sea: 'Split' },
    { name: 'Hvar', lat: 43.17, lon: 16.44, air: 'Hvar' },
    { name: 'Korčula', lat: 42.96, lon: 17.14 },
    { name: 'Dubrovnik', lat: 42.64, lon: 18.11, air: ['Dubrovnik', 'Dubrovnik-aerodrom'], sea: 'Dubrovnik' }
  ];
  // DHMZ mjerenja – svakih 30 min ih GitHub Action sprema u granu "podaci"
  // DHMZ mjerenja: prvo Cloudflare Worker (uvijek svježe, _izvor/cloudflare-worker-dhmz.js),
  // a ako ne radi, kopija koju GitHub Action sprema u granu "podaci"
  const DHMZ_WORKER = window.KPA_DHMZ || 'https://kpa-dhmz.vrsalovic-ivan.workers.dev/';
  const DHMZ_GITHUB = 'https://raw.githubusercontent.com/TheRomanFour/kpa3maj-web/podaci/dhmz.json';
  const TZ = 'Europe%2FZagreb';
  const BASE = window.KPA_BASE || '';
  const nf = (v, d = 1) => v == null || isNaN(v) ? '–' : Number(v).toFixed(d).replace('.', ',');

  // lokalni nazivi vjetrova po smjeru odakle pušu
  const WINDS = ['tramontana', 'bura', 'levant', 'jugo', 'oštro', 'lebić', 'pulenat', 'maestral'];
  const DIRS = ['S', 'SI', 'I', 'JI', 'J', 'JZ', 'Z', 'SZ'];
  const sector = deg => Math.round(((deg % 360) + 360) % 360 / 45) % 8;
  function wind(kmh, deg) {
    if (kmh == null) return { text: '–', short: '–' };
    const s = sector(deg);
    const strength = kmh < 5 ? 'tiho' : kmh < 20 ? 'slab' : kmh < 39 ? 'umjeren' : kmh < 62 ? 'jak' : 'olujni';
    if (kmh < 5) return { text: `tiho, ${nf(kmh, 0)} km/h`, short: 'tiho', name: '', dir: DIRS[s], strength };
    return { text: `${strength} ${WINDS[s]}, ${nf(kmh, 0)} km/h`, short: `${WINDS[s]} ${nf(kmh, 0)} km/h`, name: WINDS[s], dir: DIRS[s], strength };
  }
  function sky(code) {
    if (code == null) return '';
    if (code === 0) return 'vedro';
    if (code <= 2) return 'djelomično oblačno';
    if (code === 3) return 'oblačno';
    if (code <= 48) return 'magla';
    if (code <= 57) return 'rosulja';
    if (code <= 67) return 'kiša';
    if (code <= 77) return 'snijeg';
    if (code <= 82) return 'pljuskovi';
    return 'grmljavina';
  }
  // orijentacijska ocjena za ronjenje s obale/broda
  function diveRating(wave, gust) {
    if (wave == null) return null;
    const g = gust || 0;
    if (wave < 0.5 && g < 30) return { k: 'ok', t: 'povoljno' };
    if (wave < 1.0 && g < 45) return { k: 'mid', t: 'umjereno' };
    return { k: 'bad', t: 'nepovoljno' };
  }

  /* ---- procjena temperature po dubini (Riječki zaljev) ----
     Površina = izmjerena temperatura mora uživo. Ispod: tipičan sezonski profil –
     zimi izmiješan stupac (gotovo ista temperatura do dna), ljeti topao površinski sloj,
     termoklina i hladnija dubinska voda. Ovo je ORIJENTACIJSKA procjena, ne mjerenje. */
  //                 sij   velj  ožu   tra   svi   lip   srp   kol   ruj   lis   stu   pro
  const DEEP     = [14.0, 12.3, 11.8, 12.0, 12.8, 13.8, 14.6, 15.2, 15.8, 16.3, 16.2, 15.8]; // °C na ~40 m
  const MIXED    = [  26,   40,   55,   14,   10,    9,   11,   14,   20,   28,   24,   16]; // dubina izmiješanog sloja, m
  const THICK    = [  20,   20,   15,    8,    8,    8,    9,   10,   10,   12,   16,   20]; // debljina prijelaznog sloja, m
  function profile(T0, month) {
    const m = month - 1, mld = MIXED[m], th = THICK[m], Td = DEEP[m];
    return z => T0 == null ? null : Td + (T0 - Td) / (1 + Math.exp((z - (mld + th / 2)) / (th / 4.4))); // 1 iznad termokline, 0 ispod
  }
  // izmjerene točke (dubina, temperatura): linearno između njih, ispod najdublje ostaje zadnja vrijednost
  function measuredProfile(points) {
    const p = points.slice().sort((a, b) => a.z - b.z);
    return z => {
      if (z <= p[0].z) return p[0].t;
      for (let i = 1; i < p.length; i++) if (z <= p[i].z) return p[i - 1].t + (p[i].t - p[i - 1].t) * (z - p[i - 1].z) / (p[i].z - p[i - 1].z);
      return p[p.length - 1].t;
    };
  }
  window.KPA = Object.assign(window.KPA || {}, { seaProfile: null });
  // model ili, ako postoji svježe mjerenje ispred kluba, izmjerene vrijednosti (model samo dopunjava površinu ako nije izmjerena)
  function buildProfile(modelT0, meas, dsea) {
    // površina: DHMZ (najbliža postaja), inače model; profil po dubini: mjerenje kluba ako je mlađe od 3 dana
    const base = dsea ? dsea.t : modelT0;
    const model = profile(base, new Date().getMonth() + 1);
    if (!meas) return { T0: base, at: model, src: dsea ? 'dhmz' : 'model', dsea };
    const pts = meas.tocke.slice();
    if (!pts.some(p => p.z === 0) && base != null) pts.push({ z: 0, t: base });
    const f = measuredProfile(pts);
    return { T0: base, at: f, src: 'mjerenje', meas, dsea };
  }
  function publishProfile(modelT0, meas, dsea) {
    KPA.seaProfile = buildProfile(modelT0, meas, dsea);
    document.dispatchEvent(new CustomEvent('kpa:sea'));
  }
  // najnovije mjerenje ispred kluba (upisano u adminu), ako nije starije od 3 dana
  // temperatura na površini iz mjerenja kluba (najplića točka)
  const clubSurface = m => m.tocke.slice().sort((a, b) => a.z - b.z)[0];
  async function clubMeasurement() {
    try {
      let list = await (await fetch(BASE + 'data/mjerenja.json', { cache: 'no-cache' })).json();
      try { list = JSON.parse(localStorage.getItem('kpa-demo-mjerenja') || '[]').concat(list); } catch (e) {}
      const m = list.filter(x => x.tocke && x.tocke.length).sort((a, b) => b.vrijeme.localeCompare(a.vrijeme))[0];
      if (!m || Date.now() - new Date(m.vrijeme) > 3 * 864e5) return null;
      return m;
    } catch (e) { return null; }
  }
  const fmtWhen = iso => { const d = new Date(iso); return `${d.getDate()}.${d.getMonth() + 1}. u ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };

  let dhmzP = null;
  function dhmz() {
    if (!dhmzP) dhmzP = (DHMZ_WORKER ? getJSON(DHMZ_WORKER, 'kpa-dhmz-w', 10) : Promise.reject())
      .then(d => { if (!d || d.greska || (!d.zrak && !d.more)) throw 0; return d; })
      .catch(() => getJSON(DHMZ_GITHUB, 'kpa-dhmz', 10)).catch(() => null);
    return dhmzP;
  }
  const dTime = (datum, h) => { const [d, m, y] = String(datum || '').split('.'); return d ? new Date(`${y}-${m}-${d}T${String(h).padStart(2, '0')}:00:00`) : null; };
  // zrak s DHMZ postaje (svježe = do 3 h)
  // gdje su postaje (za opis izvora); morske postaje nemaju koordinate u DHMZ podacima
  const PLACE = { 'Rijeka': 'Kozala', 'Rijeka-aerodrom': 'Omišalj, Krk', 'Opatija': 'Opatija' };
  const SEA_POS = { 'Opatija': [45.337, 14.306] };
  function km(lat, lon) {
    if (lat == null || lon == null) return null;
    const r = Math.PI / 180, a = Math.sin((lat - RIJEKA.lat) * r / 2) ** 2 + Math.cos(lat * r) * Math.cos(RIJEKA.lat * r) * Math.sin((lon - RIJEKA.lon) * r / 2) ** 2;
    return Math.round(12742 * Math.asin(Math.sqrt(a)));
  }
  const where = (name, lat, lon) => { const d = km(lat, lon); return `postaja ${name}${PLACE[name] && PLACE[name] !== name ? ` (${PLACE[name]})` : ''}${d != null ? `, ${d} km od kluba` : ''}`; };
  // zrak: prva postaja s popisa koja ima svježe mjerenje
  function dAir(D, names) {
    for (const n of [].concat(names)) { const r = dAir1(D, n); if (r) return r; }
    return null;
  }
  function dAir1(D, name) {
    const z = D && D.zrak, p = z && z.postaje && z.postaje[name];
    if (!p || p.t == null) return null;
    const at = dTime(z.datum, z.termin);
    if (!at || Date.now() - at > 2 * 36e5) return null;
    return { t: p.t, at, name, vrijeme: p.vrijeme, lat: p.lat, lon: p.lon };
  }
  // more s DHMZ postaje: zadnje mjerenje (svježe = do 12 h)
  function dSea(D, name) {
    const m = D && D.more, p = m && m.postaje && m.postaje[name];
    if (!p || !p.mjerenja || !p.mjerenja.length) return null;
    const last = p.mjerenja[p.mjerenja.length - 1], at = dTime(m.datum, last.h);
    if (!at || Date.now() - at > 12 * 36e5) return null;
    return { t: last.t, at, name };
  }
  const hhmm = d => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;

  async function getJSON(url, key, ttlMin = 15) {
    try { const c = JSON.parse(sessionStorage.getItem(key) || 'null'); if (c && Date.now() - c.t < ttlMin * 60000) return c.d; } catch (e) {}
    const r = await fetch(url); if (!r.ok) throw new Error('Open-Meteo ' + r.status);
    const d = await r.json();
    try { sessionStorage.setItem(key, JSON.stringify({ t: Date.now(), d })); } catch (e) {}
    return d;
  }
  const marineURL = (lat, lon, extra = '') => `https://marine-api.open-meteo.com/v1/marine?latitude=${lat}&longitude=${lon}&current=sea_surface_temperature,wave_height,wave_direction,wave_period${extra}&timezone=${TZ}`;
  const wxURL = (lat, lon, extra = '') => `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,wind_speed_10m,wind_direction_10m,wind_gusts_10m,weather_code${extra}&wind_speed_unit=kmh&timezone=${TZ}`;

  async function rijekaNow() {
    const [m, w] = await Promise.all([
      getJSON(marineURL(RIJEKA.lat, RIJEKA.lon), 'kpa-more-m'),
      getJSON(wxURL(RIJEKA.lat, RIJEKA.lon), 'kpa-more-w')
    ]);
    return { m: m.current, w: w.current };
  }

  /* ---- oznaka uz dubinomjer + traka na naslovnici ---- */
  async function widgets() {
    const pill = document.querySelector('[data-sea-pill]'), bar = document.querySelector('[data-conditions]');
    if (!pill && !bar) return;
    let d;
    try { d = await rijekaNow(); } catch (e) { if (bar) bar.hidden = true; if (pill) pill.hidden = true; return; }
    const [meas, D] = await Promise.all([clubMeasurement(), dhmz()]);
    const dsea = dSea(D, 'Opatija'), dair = dAir(D, AIR_RIJEKA);
    publishProfile(d.m.sea_surface_temperature, meas, dsea);
    const sp = KPA.seaProfile, sst = sp.T0, wv = d.m.wave_height, wi = wind(d.w.wind_speed_10m, d.w.wind_direction_10m);
    const airT = dair ? dair.t : d.w.temperature_2m;
    const seaSrc = dsea ? `DHMZ Opatija, mjereno u ${hhmm(dsea.at)}` : `model za otvoreno more, ${d.m.time.slice(11)} h`;
    if (pill && sst != null) { pill.querySelector('b').textContent = `${nf(sst)} °C`; pill.hidden = false; pill.title = `More: ${seaSrc}` + (meas ? ` · ispred kluba ${nf(clubSurface(meas).t)} °C (${fmtWhen(meas.vrijeme)})` : ''); }
    if (bar) {
      bar.querySelector('[data-c="air"]').textContent = `${nf(airT)} °C`;
      bar.title = `Zrak: ${dair ? 'DHMZ ' + dair.name + ' ' + hhmm(dair.at) : 'model'} · More: ${seaSrc}${meas ? ' · Klub: izmjereno ispred kluba ' + fmtWhen(meas.vrijeme) : ''} · vjetar i valovi: Open-Meteo`;
      bar.querySelector('[data-c="wind"]').textContent = wi.short;
      bar.querySelector('[data-c="wave"]').textContent = `${nf(wv)} m`;
      bar.querySelector('[data-c="sea"]').textContent = `${nf(sst)} °C`;
      const club = bar.querySelector('[data-c="club"]');
      if (club) { club.textContent = meas ? `${nf(clubSurface(meas).t)} °C` : ''; club.parentElement.hidden = !meas; }
      bar.classList.add('is-live');
    }
  }

  /* ---- stranica Stanje mora ---- */
  async function page() {
    const now = document.querySelector('[data-more-now]');
    if (!now) return;
    try {
      const [m, w] = await Promise.all([
        getJSON(marineURL(RIJEKA.lat, RIJEKA.lon, '&daily=wave_height_max,wave_direction_dominant&forecast_days=5'), 'kpa-more-m5', 30),
        getJSON(wxURL(RIJEKA.lat, RIJEKA.lon, '&daily=temperature_2m_max,temperature_2m_min,wind_speed_10m_max,wind_gusts_10m_max,wind_direction_10m_dominant,weather_code&forecast_days=5'), 'kpa-more-w5', 30)
      ]);
      // temperatura mora po danu: prosjek satnih vrijednosti
      let sstDaily = {};
      try {
        const h = await getJSON(`https://marine-api.open-meteo.com/v1/marine?latitude=${RIJEKA.lat}&longitude=${RIJEKA.lon}&hourly=sea_surface_temperature&forecast_days=5&timezone=${TZ}`, 'kpa-more-sst5', 30);
        h.hourly.time.forEach((t, i) => { const d = t.slice(0, 10), v = h.hourly.sea_surface_temperature[i]; if (v != null) (sstDaily[d] = sstDaily[d] || []).push(v); });
        Object.keys(sstDaily).forEach(k => sstDaily[k] = sstDaily[k].reduce((a, b) => a + b, 0) / sstDaily[k].length);
      } catch (e) {}
      const c = m.current, cw = w.current, wi = wind(cw.wind_speed_10m, cw.wind_direction_10m), r = diveRating(c.wave_height, cw.wind_gusts_10m);
      const [meas, D] = await Promise.all([clubMeasurement(), dhmz()]);
      const dsea = dSea(D, 'Opatija'), dair = dAir(D, AIR_RIJEKA);
      const prof = buildProfile(c.sea_surface_temperature, meas, dsea);
      const T0 = prof.T0;
      const seaNote = dsea ? `DHMZ Opatija (najbliža postaja), mjereno u ${hhmm(dsea.at)}` : 'model za otvoreno more';
      const cs = meas && clubSurface(meas);
      const clubBox = meas ? `<div class="cond cond--club"><span>Ispred kluba</span><strong>${nf(cs.t)} °C</strong><small>naše mjerenje ${fmtWhen(meas.vrijeme)}${cs.z ? ` · na ${nf(cs.z, 0)} m` : ''}${meas.tocke.length > 1 ? ` · do ${nf(Math.max(...meas.tocke.map(p => p.z)), 0)} m dubine` : ''}</small></div>` : '';
      const airT = dair ? dair.t : cw.temperature_2m;
      const airNote = dair ? `DHMZ ${dair.name}${dair.name === 'Rijeka-aerodrom' ? ' (Krk)' : ''} u ${hhmm(dair.at)} · ${dair.vrijeme && dair.vrijeme !== '-' ? dair.vrijeme : sky(cw.weather_code)}` : sky(cw.weather_code);
      now.innerHTML = `
        <div class="cond cond--sea"><span>More</span><strong>${nf(T0)} °C</strong><small>${seaNote}</small></div>
        ${clubBox}
        <div class="cond"><span>Zrak</span><strong>${nf(airT)} °C</strong><small>${airNote}</small></div>
        <div class="cond"><span>Vjetar</span><strong>${nf(cw.wind_speed_10m, 0)} <em>km/h</em></strong><small>${wi.name ? `${wi.strength} ${wi.name} (${wi.dir})` : 'tiho'} · udari ${nf(cw.wind_gusts_10m, 0)} km/h</small></div>
        <div class="cond"><span>Valovi</span><strong>${nf(c.wave_height)} <em>m</em></strong><small>period ${nf(c.wave_period)} s</small></div>
        ${r ? `<div class="cond cond--dive" data-r="${r.k}"><span>Za ronjenje</span><strong>${r.t}</strong><small>orijentacijski, prema valovima i udarima vjetra</small></div>` : ''}`;
      const sp = SEA_POS[dsea ? dsea.name : ''] || [];
      now.insertAdjacentHTML('beforeend', `<p class="conds__src"><strong>Odakle su podaci:</strong>
        zrak – ${dair ? `DHMZ, ${where(dair.name, dair.lat, dair.lon)}, mjereno u ${hhmm(dair.at)}` : 'model Open-Meteo za Kantridu (DHMZ trenutno nema svježe mjerenje u blizini)'};
        more – ${dsea ? `DHMZ, ${where(dsea.name, sp[0], sp[1])}, mjereno u ${hhmm(dsea.at)}` : 'model Open-Meteo za otvoreno more kod Rijeke'};
        ${meas ? `ispred kluba – naše mjerenje (${fmtWhen(meas.vrijeme)}); ` : ''}vjetar, valovi i prognoza – model Open-Meteo za Kantridu.</p>`);
      document.querySelector('[data-more-time]').textContent = `Ažurirano ${c.time.slice(11)} h · ${c.time.slice(8, 10)}.${c.time.slice(5, 7)}.${c.time.slice(0, 4)}.`;
      drawProfile(prof, prof.T0);
      const pn = document.querySelector('[data-profile-note]');
      if (pn) pn.textContent = prof.src === 'mjerenje' ? `Narančaste točke su mjerenje ispred kluba (${fmtWhen(prof.meas.vrijeme)}), između njih vrijednosti su izračunate. Isprekidana linija je procjena.`
        : prof.src === 'dhmz' ? `Površina: DHMZ mjerenje u Opatiji (${hhmm(prof.dsea.at)}). Ispod površine je procjena prema sezonskom profilu. Isti izračun vidiš uz dubinomjer.`
        : 'Orijentacijska procjena s interneta, ne mjerenje. Isti izračun vidiš uz dubinomjer dok se spuštaš niz stranicu.';
      const days = ['ned', 'pon', 'uto', 'sri', 'čet', 'pet', 'sub'];
      const fc = document.querySelector('[data-more-forecast]');
      fc.innerHTML = w.daily.time.map((t, i) => {
        const dd = new Date(t + 'T12:00'), wd = wind(w.daily.wind_speed_10m_max[i], w.daily.wind_direction_10m_dominant[i]);
        const wave = m.daily?.wave_height_max?.[i], rr = diveRating(wave, w.daily.wind_gusts_10m_max[i]);
        return `<li><b>${i === 0 ? 'danas' : days[dd.getDay()]} <small>${dd.getDate()}.${dd.getMonth() + 1}.</small></b>
          <span class="fc-sky">${sky(w.daily.weather_code[i])}</span>
          <span>${nf(w.daily.temperature_2m_min[i], 0)}–${nf(w.daily.temperature_2m_max[i], 0)} °C</span>
          <span>${wd.name ? wd.name : 'tiho'} do ${nf(w.daily.wind_speed_10m_max[i], 0)} km/h</span>
          <span>valovi do ${nf(wave)} m</span>
          <span>more ${sstDaily[t] ? nf(sstDaily[t]) + ' °C' : '–'}</span>
          ${rr ? `<i data-r="${rr.k}">${rr.t}</i>` : ''}</li>`;
      }).join('');
    } catch (e) {
      now.innerHTML = '<p class="empty">Podaci se trenutno ne mogu učitati. Pokušaj ponovno za nekoliko minuta.</p>';
    }

    // cijela obala – jedan zahtjev za sve lokacije
    const tb = document.querySelector('[data-more-coast]');
    try {
      const lat = COAST.map(p => p.lat).join(','), lon = COAST.map(p => p.lon).join(',');
      const [ms, ws, D] = await Promise.all([getJSON(marineURL(lat, lon), 'kpa-coast-m'), getJSON(wxURL(lat, lon), 'kpa-coast-w'), dhmz()]);
      const M = Array.isArray(ms) ? ms : [ms], W = Array.isArray(ws) ? ws : [ws];
      tb.innerHTML = COAST.map((p, i) => {
        const c = M[i]?.current || {}, cw = W[i]?.current || {}, wi = wind(cw.wind_speed_10m, cw.wind_direction_10m), r = diveRating(c.wave_height, cw.wind_gusts_10m);
        const ds = p.sea && dSea(D, p.sea), da = p.air && dAir(D, p.air);
        const mark = x => x ? ` <sup title="DHMZ ${x.name}, ${hhmm(x.at)}">DHMZ</sup>` : '';
        return `<tr${p.name === 'Rijeka' ? ' class="is-home"' : ''}><th scope="row">${p.name}</th>
          <td class="num sea">${nf(ds ? ds.t : c.sea_surface_temperature)} °C${mark(ds)}</td><td class="num">${nf(da ? da.t : cw.temperature_2m)} °C${mark(da)}</td>
          <td>${wi.short}</td><td class="num">${nf(c.wave_height)} m</td><td>${r ? `<i data-r="${r.k}">${r.t}</i>` : '–'}</td></tr>`;
      }).join('');
    } catch (e) { tb.innerHTML = '<tr><td colspan="6" class="empty">Podaci za obalu trenutno nisu dostupni.</td></tr>'; }
  }

  function drawProfile(prof, modelT0) {
    const el = document.querySelector('[data-more-profile]');
    if (!el || prof.T0 == null) return;
    const f = prof.at, maxZ = 40, model = profile(modelT0, new Date().getMonth() + 1);
    const pts = []; for (let z = 0; z <= maxZ; z += 1) pts.push([f(z), z]);
    const mpts = []; if (prof.src === 'mjerenje' && modelT0 != null) for (let z = 0; z <= maxZ; z += 1) mpts.push([model(z), z]);
    const all = pts.concat(mpts).map(p => p[0]);
    const tMin = Math.floor(Math.min(...all) - 1), tMax = Math.ceil(Math.max(...all) + 1);
    const W = 520, H = 300, L = 46, T = 18, R = 16, B = 34;
    const x = t => L + (t - tMin) / (tMax - tMin) * (W - L - R), y = z => T + z / maxZ * (H - T - B);
    const path = pts.map((p, i) => `${i ? 'L' : 'M'}${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join('');
    const area = path + `L${x(tMin)},${y(maxZ)}L${x(tMin)},${y(0)}Z`;
    let grid = '';
    for (let z = 0; z <= maxZ; z += 10) grid += `<line x1="${L}" x2="${W - R}" y1="${y(z)}" y2="${y(z)}" class="pf-grid"/><text x="${L - 8}" y="${y(z) + 4}" text-anchor="end">${z} m</text>`;
    for (let t = tMin; t <= tMax; t += Math.max(1, Math.round((tMax - tMin) / 5))) grid += `<text x="${x(t)}" y="${H - 10}" text-anchor="middle">${t}°</text>`;
    const mpath = mpts.map((p, i) => `${i ? 'L' : 'M'}${x(p[0]).toFixed(1)},${y(p[1]).toFixed(1)}`).join('');
    const marks = prof.src === 'mjerenje'
      ? prof.meas.tocke.filter(p => p.z <= maxZ).map(p => `<circle cx="${x(p.t)}" cy="${y(p.z)}" r="5" class="pf-dot"/><text x="${x(p.t) + 9}" y="${y(p.z) + 4}" class="pf-val">${nf(p.t)} °C</text>`).join('')
        + (mpath ? `<path d="${mpath}" class="pf-model"/>` : '')
      : [5, 15, 30].map(z => `<circle cx="${x(f(z))}" cy="${y(z)}" r="4" class="pf-dot"/><text x="${x(f(z)) + 8}" y="${y(z) + 4}" class="pf-val">${nf(f(z))} °C</text>`).join('');
    el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Procjena temperature mora po dubini">
      <defs><linearGradient id="pfg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--seaglass)" stop-opacity=".55"/><stop offset="1" stop-color="var(--deep)" stop-opacity=".5"/></linearGradient></defs>
      ${grid}<path d="${area}" fill="url(#pfg)"/><path d="${path}" class="pf-line"/>${marks}</svg>`;
  }

  // za admin: prijedlog temperature površine (uživo) i na zadanoj dubini (procjena)
  // za admin: što stranica (model) procjenjuje sada – za usporedbu s mjerenjem
  KPA.seaModel = async () => {
    const d = await rijekaNow();
    const T0 = d.m.sea_surface_temperature;
    if (T0 == null) return null;
    const f = profile(T0, new Date().getMonth() + 1);
    return { T0, at: z => Math.round(f(z) * 10) / 10 };
  };

  widgets(); page();
})();
