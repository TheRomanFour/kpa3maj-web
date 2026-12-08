/* KPA "3. maj" — spremanje vijesti izravno u GitHub repozitorij.
   Svako spremanje je JEDAN commit (vijesti.json + fotografije + dnevna kopija),
   pa je cijela povijest promjena sačuvana i svako stanje se može vratiti. */
window.KPAGitHub = function (cfg, token) {
  const API = `https://api.github.com/repos/${cfg.owner}/${cfg.repo}`;
  const H = { 'Authorization': `Bearer ${token}`, 'Accept': 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };

  async function gh(path, opts = {}) {
    const r = await fetch(path.startsWith('http') ? path : API + path, { ...opts, headers: { ...H, ...(opts.headers || {}) }, cache: 'no-store' });
    if (r.status === 401) throw Object.assign(new Error('GitHub token nije ispravan ili je istekao. Prijavi se ponovno s novim tokenom.'), { status: 401 });
    if (r.status === 403 && r.headers.get('x-ratelimit-remaining') === '0') throw new Error('GitHub je privremeno ograničio broj zahtjeva. Pokušaj za nekoliko minuta.');
    if (!r.ok) { const t = await r.text(); throw Object.assign(new Error(`GitHub greška ${r.status}`), { status: r.status, body: t }); }
    return r.status === 204 ? null : r;
  }
  const json = async (path, opts) => (await gh(path, opts)).json();

  // tekstualna datoteka u točno određenom commitu (bez predmemorije)
  async function readText(path, ref) {
    const r = await gh(`/contents/${encodeURI(path)}?ref=${ref}`, { headers: { Accept: 'application/vnd.github.raw+json' } });
    return r.text();
  }
  async function exists(path, ref) {
    try { await gh(`/contents/${encodeURI(path)}?ref=${ref}`, { method: 'HEAD' }); return true; }
    catch (e) { if (e.status === 404) return false; throw e; }
  }

  async function check() {
    const repo = await json('');
    if (!repo.permissions || !repo.permissions.push) throw new Error('Ovaj token može čitati repozitorij, ali ne i spremati u njega. Kod izrade tokena za „Contents” odaberi „Read and write”.');
    let login = '';
    try { login = (await json('https://api.github.com/user')).login; } catch (e) {}
    return { login };
  }

  async function head() {
    const ref = await json(`/git/ref/heads/${cfg.branch}`);
    const commit = await json(`/git/commits/${ref.object.sha}`);
    return { sha: ref.object.sha, tree: commit.tree.sha };
  }

  async function load() {
    const h = await head();
    const [vijesti, vrste] = await Promise.all([readText('data/vijesti.json', h.sha), readText('data/vrste.json', h.sha)]);
    return { news: JSON.parse(vijesti), vrste: JSON.parse(vrste), sha: h.sha };
  }

  const today = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
  const pretty = x => JSON.stringify(x, null, 1) + '\n';

  /* mutate(state) dobiva {news, vrste} najnovije verzije i vraća {news?, vrste?, files?}
     files: [{path, base64}] – npr. fotografije. Ako netko drugi u međuvremenu spremi, pokušava ponovno. */
  async function commit(mutate, message) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const h = await head();
      const oldNewsText = await readText('data/vijesti.json', h.sha);
      const state = { news: JSON.parse(oldNewsText), vrste: JSON.parse(await readText('data/vrste.json', h.sha)) };
      const res = await mutate(state);
      const entries = [];
      const blob = async (path, content, encoding) => {
        const b = await json('/git/blobs', { method: 'POST', body: JSON.stringify({ content, encoding }) });
        entries.push({ path, mode: '100644', type: 'blob', sha: b.sha });
      };
      for (const f of (res.files || [])) await blob(f.path, f.base64, 'base64');
      if (res.news) {
        // dnevna sigurnosna kopija: stanje prije prve promjene u danu
        const arh = `data/arhiva/vijesti-${today()}.json`;
        if (!(await exists(arh, h.sha))) await blob(arh, oldNewsText, 'utf-8');
        await blob('data/vijesti.json', pretty(res.news), 'utf-8');
      }
      if (res.vrste) await blob('data/vrste.json', pretty(res.vrste), 'utf-8');
      const tree = await json('/git/trees', { method: 'POST', body: JSON.stringify({ base_tree: h.tree, tree: entries }) });
      const c = await json('/git/commits', { method: 'POST', body: JSON.stringify({ message, tree: tree.sha, parents: [h.sha] }) });
      try {
        await json(`/git/refs/heads/${cfg.branch}`, { method: 'PATCH', body: JSON.stringify({ sha: c.sha, force: false }) });
        return { news: res.news || state.news, vrste: res.vrste || state.vrste, commit: c.sha };
      } catch (e) {
        if (e.status === 422 || e.status === 409) continue; // netko je spremio u međuvremenu – ponovi s novim stanjem
        throw e;
      }
    }
    throw new Error('Spremanje nije uspjelo jer je netko drugi istovremeno spremao. Pokušaj ponovno.');
  }

  // čitanje i izmjena bilo koje JSON datoteke (npr. data/mjerenja.json) – jedan commit, uz ponavljanje kod sukoba
  async function readJSON(path) {
    const h = await head();
    try { return JSON.parse(await readText(path, h.sha)); } catch (e) { if (e.status === 404) return []; throw e; }
  }
  async function updateJSON(path, fn, message) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const h = await head();
      let cur = [];
      try { cur = JSON.parse(await readText(path, h.sha)); } catch (e) { if (e.status !== 404) throw e; }
      const next = await fn(cur);
      const b = await json('/git/blobs', { method: 'POST', body: JSON.stringify({ content: pretty(next), encoding: 'utf-8' }) });
      const tree = await json('/git/trees', { method: 'POST', body: JSON.stringify({ base_tree: h.tree, tree: [{ path, mode: '100644', type: 'blob', sha: b.sha }] }) });
      const c = await json('/git/commits', { method: 'POST', body: JSON.stringify({ message, tree: tree.sha, parents: [h.sha] }) });
      try { await json(`/git/refs/heads/${cfg.branch}`, { method: 'PATCH', body: JSON.stringify({ sha: c.sha, force: false }) }); return next; }
      catch (e) { if (e.status === 422 || e.status === 409) continue; throw e; }
    }
    throw new Error('Spremanje nije uspjelo jer je netko drugi istovremeno spremao. Pokušaj ponovno.');
  }

  return { check, load, commit, readJSON, updateJSON };
};
