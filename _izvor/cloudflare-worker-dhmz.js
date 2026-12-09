// Cloudflare Worker: posrednik za DHMZ mjerenja (zrak i more) za stranicu KPA „3. maj” Rijeka.
// DHMZ ne dopušta pregledniku da izravno čita njihove XML datoteke (CORS), pa ih ovaj Worker
// dohvati, pretvori u JSON i vrati stranici. Rezultat se pamti 10 minuta, pa DHMZ dobije
// najviše nekoliko zahtjeva na sat bez obzira na broj posjetitelja.
// Izvori: https://vrijeme.hr/hrvatska_n.xml i https://vrijeme.hr/more_n.xml (DHMZ – meteo.hr)
// Isti JSON kao .github/scripts/dhmz.py, pa stranica ne vidi razliku.

const CACHE_SECONDS = 600;
const UA = 'kpa3maj-web (Klub podvodnih aktivnosti 3. maj Rijeka)';

const ent = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const tag = (xml, name) => { const m = xml.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`)); return m ? ent(m[1]).trim() : null; };
const all = (xml, name) => [...xml.matchAll(new RegExp(`<${name}(\\s[^>]*)?(?:/>|>([\\s\\S]*?)</${name}>)`, 'g'))].map(m => ({ attr: m[1] || '', text: ent(m[2] || '').trim() }));
const num = s => { if (s == null || String(s).trim() === '') return null; const n = parseFloat(String(s).replace(',', '.')); return Number.isFinite(n) ? n : null; };

async function getXML(url) {
  const r = await fetch(url, { headers: { 'User-Agent': UA }, cf: { cacheTtl: CACHE_SECONDS, cacheEverything: true } });
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.text();
}

function zrak(xml) {
  const dt = tag(xml, 'DatumTermin') || '';
  const out = { datum: tag(dt, 'Datum'), termin: tag(dt, 'Termin'), postaje: {} };
  for (const g of all(xml, 'Grad')) {
    const x = g.text, ime = tag(x, 'GradIme'), p = tag(x, 'Podatci');
    if (!ime || p == null) continue;
    out.postaje[ime] = {
      lat: num(tag(x, 'Lat')), lon: num(tag(x, 'Lon')),
      t: num(tag(p, 'Temp')), vlaga: num(tag(p, 'Vlaga')), tlak: num(tag(p, 'Tlak')),
      vjetar_smjer: tag(p, 'VjetarSmjer'), vjetar_ms: num(tag(p, 'VjetarBrzina')), vrijeme: tag(p, 'Vrijeme')
    };
  }
  return out;
}

function more(xml) {
  const out = { datum: tag(xml, 'Datum'), termini: [], postaje: {} };
  all(xml, 'Podatci').forEach((pod, i) => {
    const post = all(pod.text, 'Postaja')[0], vals = all(pod.text, 'Termin').map(t => t.text);
    if (i === 0) { out.termini = vals; return; }
    if (!post) return;
    const ime = post.text.replace(/\*+\s*$/, '').trim();
    const mjerenja = out.termini.map((h, k) => ({ h, t: num(vals[k]) })).filter(m => m.t !== null);
    out.postaje[ime] = { autom: /autom="1"/.test(post.attr), mjerenja };
  });
  return out;
}

async function build() {
  const data = { dohvaceno: new Date().toISOString().replace(/\.\d+Z$/, '+00:00'), izvor: 'DHMZ – meteo.hr' };
  const [z, m] = await Promise.allSettled([getXML('https://vrijeme.hr/hrvatska_n.xml'), getXML('https://vrijeme.hr/more_n.xml')]);
  data.zrak = z.status === 'fulfilled' ? zrak(z.value) : null;
  data.more = m.status === 'fulfilled' ? more(m.value) : null;
  if (!data.zrak && !data.more) throw new Error('DHMZ nije dostupan');
  return data;
}

const CORS = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': 'GET, OPTIONS' };

export default {
  async fetch(request, env, ctx) {
    if (request.method === 'OPTIONS') return new Response(null, { headers: CORS });
    if (request.method !== 'GET') return new Response('Samo GET', { status: 405, headers: CORS });
    const cache = caches.default, key = new Request(new URL('/dhmz.json', request.url).toString());
    let res = await cache.match(key);
    if (!res) {
      try {
        const body = JSON.stringify(await build());
        res = new Response(body, { headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': `public, max-age=${CACHE_SECONDS}` } });
        ctx.waitUntil(cache.put(key, res.clone()));
      } catch (e) {
        return new Response(JSON.stringify({ greska: String(e.message || e) }), { status: 502, headers: { 'Content-Type': 'application/json; charset=utf-8', ...CORS } });
      }
    }
    res = new Response(res.body, res);
    Object.entries(CORS).forEach(([k, v]) => res.headers.set(k, v));
    return res;
  }
};
