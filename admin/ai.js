/* KPA "3. maj" — AI pomoćnik za pisanje vijesti (Google Gemini).
   Iz kratke bilješke i fotografija složi naslov, odlomke i predloži vrstu.
   - GitHub/demo: preglednik zove Gemini izravno s ključem urednika (spremljen samo u tom pregledniku)
   - Plus Hosting: ide preko api/ai.php, ključ je na serveru */
window.KPAAI = function (opts) {
  const ENDPOINT = m => `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`;
  const models = [opts.model || 'gemini-flash-latest', opts.fallback || 'gemini-flash-lite-latest'];

  const SYSTEM = `Ti si urednik web stranice Kluba podvodnih aktivnosti „3. maj” iz Rijeke (ronilački klub: ronjenje, tečajevi, natjecanja u podvodnoj orijentaciji i plivanju perajama, eko akcije čišćenja podmorja, podvodna fotografija, izleti klupskim brodom MB Andrej).
Od kratke bilješke člana kluba napiši vijest za stranicu kluba.

Pravila:
- Piši na hrvatskom standardnom jeziku (ijekavica), toplo i informativno, kao klub koji piše svojim članovima i javnosti. Prvo lice množine („održali smo”, „naši ronioci”).
- Duljina i oblik kao u primjerima kluba (obično 2–5 rečenica, najviše 3 kratka odlomka). Bez emotikona, bez hashtagova, bez naslova unutar teksta, bez navodnika oko cijelog teksta.
- NE IZMIŠLJAJ činjenice. Imena, brojke, mjesta, datume, rezultate, partnere i količine smiješ navesti SAMO ako su u bilješci. Ako nešto nije navedeno, jednostavno to izostavi.
- Fotografije smiješ koristiti samo za općeniti opis prizora (npr. more, brod, ronioci u opremi, vreće s otpadom). Nikad ne prepoznaj ni ne imenuj osobe na fotografijama.
- Naslov: kratak i konkretan, do 70 znakova, bez točke na kraju.
- Zadnji odlomak može biti kratka zahvala sudionicima ili poziv na sljedeće druženje, ali samo ako se uklapa i bez izmišljanja detalja.
- Odaberi vrstu (id) iz zadanog popisa koja najbolje odgovara.`;

  async function toPart(src) {
    // src: data:URL ili relativna putanja do sličice
    let b64, mime = 'image/webp';
    if (src.startsWith('data:')) { mime = src.slice(5, src.indexOf(';')); b64 = src.split(',')[1]; }
    else {
      const blob = await (await fetch(src)).blob(); mime = blob.type || mime;
      b64 = await new Promise(res => { const r = new FileReader(); r.onload = () => res(String(r.result).split(',')[1]); r.readAsDataURL(blob); });
    }
    return { inline_data: { mime_type: mime, data: b64 } };
  }

  const DIVE_LABELS = { mjesto: 'mjesto urona', dubina: 'najveća dubina (m)', trajanje: 'trajanje (min)', tpov: 'more na površini (°C)', tdno: 'more na dnu (°C)', vidljivost: 'vidljivost (m)', struja: 'struja', ronilaca: 'broj ronilaca', uvjeti: 'vrijeme i more', napomena: 'viđeno / napomena' };
  function buildRequest({ note, date, vrste, title, photos, dive }) {
    const diveText = dive ? '\nPodaci iz ronilačkog dnevnika (ispisuju se ispod vijesti kao tablica, pa ih ne nabrajaj sve – iskoristi samo zanimljivosti, npr. dubinu, vidljivost ili što ste vidjeli):\n' +
      Object.entries(dive).map(([k, v]) => `- ${DIVE_LABELS[k] || k}: ${v}`).join('\n') : '';
    const parts = [{ text:
`Bilješka člana: ${note.trim()}${diveText}
${title ? `Radni naslov: ${title}\n` : ''}Datum događaja: ${date}
Broj fotografija: ${photos.length}
Moguće vrste (id: naziv): ${vrste.map(v => `${v.id}: ${v.label}`).join('; ')}` }];
    return { parts };
  }

  // upute kluba o stilu (data/ai-upute.json) – šalju se automatski uz svaki zahtjev
  let style = null;
  async function loadStyle() {
    if (style !== null) return style;
    try { style = (await (await fetch(opts.base + 'data/ai-upute.json', { cache: 'no-cache' })).json()).upute || ''; } catch (e) { style = ''; }
    return style;
  }
  const plain = h => String(h).replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
  // 3 dosadašnje objave iste vrste kao uzor stila
  function examples(news, cat) {
    const ok = n => n.body && n.body.length && !/^test/i.test(n.title) && !/slike\s*$/i.test(n.title) && plain(n.body.join(' ')).length > 140;
    const same = news.filter(n => ok(n) && n.cat === cat), rest = news.filter(n => ok(n) && n.cat !== cat);
    return same.slice(0, 3).concat(rest.slice(0, Math.max(0, 3 - same.length)))
      .map(n => `NASLOV: ${n.title}\nTEKST: ${plain(n.body.join('\n\n')).slice(0, 700)}`);
  }

  async function compose(input) {
    const photoParts = await Promise.all(input.photos.slice(0, 4).map(toPart));
    const user = buildRequest(input);
    user.parts.push(...photoParts);
    const st = await loadStyle();
    const ex = examples(input.news || [], input.cat);
    const sys = SYSTEM
      + (st ? `\n\nSTIL KLUBA:\n${st}` : '')
      + (ex.length ? `\n\nPRIMJERI DOSADAŠNJIH OBJAVA KLUBA (uzor za ton, duljinu i oblik – ne kopiraj činjenice iz njih):\n\n${ex.join('\n\n---\n\n')}` : '');
    const body = {
      system_instruction: { parts: [{ text: sys }] },
      contents: [{ role: 'user', parts: user.parts }],
      generationConfig: {
        temperature: 0.6,
        responseMimeType: 'application/json',
        responseSchema: {
          type: 'OBJECT',
          properties: {
            naslov: { type: 'STRING' },
            odlomci: { type: 'ARRAY', items: { type: 'STRING' } },
            vrsta: { type: 'STRING', enum: input.vrste.map(v => v.id) }
          },
          required: ['naslov', 'odlomci', 'vrsta']
        }
      }
    };
    let last;
    for (const m of models) {
      try {
        const data = opts.viaServer ? await opts.viaServer(m, body) : await direct(m, body);
        const text = (data.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
        if (!text) throw new Error(data.promptFeedback?.blockReason ? 'AI je odbio zahtjev. Preformuliraj bilješku.' : 'AI nije vratio tekst. Pokušaj ponovno.');
        const out = JSON.parse(text);
        return { title: String(out.naslov || '').trim().replace(/\.$/, ''), body: (out.odlomci || []).map(s => String(s).trim()).filter(Boolean), cat: out.vrsta };
      } catch (e) {
        last = e;
        if (!(e.status === 404 || e.status === 429 || e.status === 503)) break; // probaj rezervni model samo kad ovaj nije dostupan
      }
    }
    throw last;
  }

  async function direct(model, body) {
    const key = opts.getKey();
    if (!key) throw Object.assign(new Error('Nedostaje AI ključ.'), { code: 'nokey' });
    const r = await fetch(ENDPOINT(model), { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw httpError(r.status, j);
    return j;
  }

  function httpError(status, j) {
    const msg = j.error?.message || '';
    if (status === 400 && /API key/i.test(msg)) return Object.assign(new Error('AI ključ nije ispravan. Provjeri ga ili napravi novi.'), { code: 'nokey', status });
    if (status === 403) return Object.assign(new Error('AI ključ nema pristup ovom modelu ili usluga nije dostupna za ovaj račun.'), { code: 'nokey', status });
    if (status === 429) return Object.assign(new Error('Dosegnuto je besplatno ograničenje za danas ili minutu. Pokušaj malo kasnije.'), { status });
    return Object.assign(new Error(`AI greška ${status}${msg ? ': ' + msg.slice(0, 140) : ''}`), { status });
  }

  return { compose, httpError };
};
