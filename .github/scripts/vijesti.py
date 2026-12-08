# Stvara zasebnu HTML stranicu za svaku vijest (vijesti/<id>.html), sitemap.xml i robots.txt.
# Zašto: Facebook, WhatsApp i Google ne izvršavaju JavaScript, pa im svaka vijest
# treba vlastiti naslov, opis, sliku i tekst već u HTML-u.
# Pokreće ga GitHub Action (.github/workflows/vijesti.yml) nakon svake promjene vijesti,
# a može i ručno:  python3 .github/scripts/vijesti.py  (iz korijena repozitorija)
import html, json, os, re, sys
from datetime import date

ROOT = sys.argv[1] if len(sys.argv) > 1 else '.'
P = lambda *a: os.path.join(ROOT, *a)
OUT = 'vijesti'
MJ = ['siječnja', 'veljače', 'ožujka', 'travnja', 'svibnja', 'lipnja', 'srpnja', 'kolovoza', 'rujna', 'listopada', 'studenoga', 'prosinca']

cfg = json.load(open(P('data', 'admin.json'), encoding='utf-8'))
ADRESA = cfg.get('adresa', '').rstrip('/') + '/'
news = json.load(open(P('data', 'vijesti.json'), encoding='utf-8'))
news.sort(key=lambda x: x['date'], reverse=True)
try:
    vrste = {v['id']: v['label'] for v in json.load(open(P('data', 'vrste.json'), encoding='utf-8'))}
except Exception:
    vrste = {}
tpl = open(P('vijest.html'), encoding='utf-8').read()

esc = lambda s: html.escape(str(s or ''), quote=True)
def text(h):
    t = re.sub(r'<[^>]+>', ' ', h or '')
    return re.sub(r'\s+', ' ', html.unescape(t)).strip()
def fdate(iso):
    y, m, d = map(int, iso.split('-'))
    return f'{d}. {MJ[m - 1]} {y}.'
def url(it):
    return f'{OUT}/{it["id"]}.html'
def safe_id(i):
    return re.fullmatch(r'[A-Za-z0-9._-]{1,120}', i or '') is not None

def page(k, it):
    title = it.get('title') or 'Vijest'
    full = f'{title} – KPA „3. maj” Rijeka'
    desc = text(' '.join(it.get('body') or []))
    desc = (desc[:157].rsplit(' ', 1)[0] + '…') if len(desc) > 160 else (desc or 'Vijest Kluba podvodnih aktivnosti „3. maj” Rijeka.')
    imgs = it.get('images') or []
    img = f'{ADRESA}media/{imgs[0][0]}.webp' if imgs and not imgs[0][0].startswith('data:') else f'{ADRESA}assets/img/og.jpg'
    me = ADRESA + url(it)
    meta = f'''<title>{esc(full)}</title>
<meta name="description" content="{esc(desc)}">
<base href="../">
<link rel="canonical" href="{esc(me)}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="KPA „3. maj” Rijeka">
<meta property="og:url" content="{esc(me)}">
<meta property="og:title" content="{esc(title)}">
<meta property="og:description" content="{esc(desc)}">
<meta property="og:image" content="{esc(img)}">
<meta property="article:published_time" content="{esc(it['date'])}">
<meta name="twitter:card" content="summary_large_image">
<script>window.KPA_ID={json.dumps(it['id'])}</script>'''
    newer = news[k - 1] if k > 0 else None
    older = news[k + 1] if k + 1 < len(news) else None
    body = ''.join(f'<p>{p}</p>' for p in it.get('body') or [])
    gal = ''.join(
        f'<button data-full="media/{esc(i[0])}.webp" data-thumb="media/{esc(i[0])}-t.webp" aria-label="Otvori fotografiju {n + 1}">'
        f'<img src="media/{esc(i[0])}-t.webp" alt="" loading="lazy" width="{i[1] if len(i) > 1 else 520}" height="{i[2] if len(i) > 2 else 390}"></button>'
        for n, i in enumerate(imgs) if not i[0].startswith('data:'))
    pager = lambda o, lbl: f'<a href="{esc(url(o))}"><span>{lbl}</span><strong>{esc(o["title"])}</strong></a>' if o else '<span></span>'
    article = f'''<div class="crumbs"><a href="vijesti.html">Vijesti</a> / {it['date'][:4]}</div>
      <div class="article__date">{fdate(it['date'])}</div>
      <h1>{esc(title)}</h1>
      <div class="article__body prose">{body}</div>
      {f'<div class="gallery" data-lb>{gal}</div>' if gal else ''}
      <nav class="pager" aria-label="Druge vijesti">{pager(older, 'Starija vijest')}{pager(newer, 'Novija vijest')}</nav>'''
    s = re.sub(r'\s*<meta property="og:[^>]*>|\s*<meta name="twitter:[^>]*>|\s*<link rel="canonical"[^>]*>', '', tpl)
    s = re.sub(r'<title>.*?</title>\s*<meta name="description"[^>]*>', lambda m: meta, s, count=1, flags=re.S)
    s = s.replace('href="#sadrzaj"', f'href="{esc(url(it))}#sadrzaj"')
    s = re.sub(r'(<article class="article" data-news="article">).*?(</article>)', lambda m: m.group(1) + article + m.group(2), s, count=1, flags=re.S)
    return s

os.makedirs(P(OUT), exist_ok=True)
want = set()
for k, it in enumerate(news):
    if not safe_id(it.get('id')) or not it.get('date'):
        continue
    name = f'{it["id"]}.html'
    want.add(name)
    new = page(k, it)
    f = P(OUT, name)
    if not os.path.exists(f) or open(f, encoding='utf-8').read() != new:
        open(f, 'w', encoding='utf-8').write(new)
for f in os.listdir(P(OUT)):
    if f.endswith('.html') and f not in want:
        os.remove(P(OUT, f))

# sitemap.xml + robots.txt
pages = ['', 'vijesti.html', 'klub.html', 'tecajevi.html', 'natjecanja.html', 'ekologija.html', 'galerija.html', 'more.html', 'clanstvo.html', 'kontakt.html']
today = date.today().isoformat()
rows = [f'<url><loc>{ADRESA}{p}</loc><lastmod>{news[0]["date"] if p in ("", "vijesti.html") else today}</lastmod></url>' for p in pages]
rows += [f'<url><loc>{esc(ADRESA + url(it))}</loc><lastmod>{(it.get("updated") or it["date"])[:10]}</lastmod></url>' for it in news if safe_id(it.get('id'))]
sm = '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' + '\n'.join(rows) + '\n</urlset>\n'
old = open(P('sitemap.xml'), encoding='utf-8').read() if os.path.exists(P('sitemap.xml')) else ''
# lastmod "danas" ne smije stvarati novi commit svaki put
if re.sub(r'<lastmod>[^<]*</lastmod>', '', old) != re.sub(r'<lastmod>[^<]*</lastmod>', '', sm) or not old:
    open(P('sitemap.xml'), 'w', encoding='utf-8').write(sm)
base = '/' + ADRESA.split('://', 1)[-1].split('/', 1)[-1] if '/' in ADRESA.split('://', 1)[-1] else '/'
open(P('robots.txt'), 'w', encoding='utf-8').write(f'User-agent: *\nDisallow: {base}admin/\nDisallow: {base}api/\n\nSitemap: {ADRESA}sitemap.xml\n')
print(len(want), 'stranica vijesti')
