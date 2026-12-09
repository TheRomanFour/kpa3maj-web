# Generator statičkih stranica za KPA "3. maj" Rijeka.
# Pokretanje:  python3 gen.py   (zapisuje HTML datoteke u ../site)
import re, json, os, html
from bs4 import BeautifulSoup

SITE = os.environ.get('SITE', os.path.join(os.path.dirname(__file__), '..'))
OLD = os.environ.get('OLD', os.path.join(os.path.dirname(__file__), 'stara-stranica'))
VERSION = '24'
# Brojevi telefona privremeno skriveni (originali u brojevi-telefona-original.json, izvan repozitorija)
TEL_DEZURSTVA = '09X XXX XXXX'
# javna adresa stranice (za Facebook/WhatsApp preglede i Google) – mijenja se u data/admin.json "adresa"
ADRESA = json.load(open(os.path.join(SITE, 'data', 'admin.json'), encoding='utf-8')).get('adresa', '').rstrip('/') + '/'

def M(base, thumb=False):
    return f"media/{base}{'-t' if thumb else ''}.webp"

LOGO = '<span class="brand__mark" aria-hidden="true"></span>'

ICON = {
 'sun': '<svg class="sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/></svg>',
 'moon': '<svg class="moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>',
 'menu': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M4 8h16M4 16h16"/></svg>',
 'search': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>',
 'down': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4v15M6 13l6 6 6-6"/></svg>',
 'mail': '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/></svg>',
}

NAV = [('vijesti.html', 'Vijesti'), ('klub.html', 'Klub'), ('tecajevi.html', 'Tečajevi'), ('natjecanja.html', 'Natjecanja'),
       ('ekologija.html', 'Ekologija'), ('galerija.html', 'Galerija'), ('more.html', 'More'), ('clanstvo.html', 'Članstvo'), ('kontakt.html', 'Kontakt')]

def head(title, desc, page, current, name=''):
    nav = ''.join(f'<a href="{h}"{" aria-current=\"page\"" if h == current else ""}>{t}</a>' for h, t in NAV) + '<a class="btn nav-cta" href="kontakt.html">Zaroni s nama</a>'
    full_title = title if page == 'home' else f'{title} – KPA „3. maj” Rijeka'
    return f'''<!doctype html>
<html lang="hr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{html.escape(full_title)}</title>
<meta name="description" content="{html.escape(desc)}">
<meta name="theme-color" content="#062338">
<meta property="og:title" content="{html.escape(full_title)}">
<meta property="og:description" content="{html.escape(desc)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="KPA „3. maj” Rijeka">
<meta property="og:url" content="{ADRESA}{'' if name == 'index.html' else name}">
<meta property="og:image" content="{ADRESA}assets/img/og.jpg">
<meta property="og:locale" content="hr_HR">
<meta name="twitter:card" content="summary_large_image">
<link rel="canonical" href="{ADRESA}{'' if name == 'index.html' else name}">
<link rel="icon" href="assets/img/favicon.png" type="image/png">
<link rel="apple-touch-icon" href="assets/img/apple-touch-icon.png">
<link rel="preload" href="assets/fonts/bricolage-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="assets/css/style.css?v={VERSION}">
<script>try{{var t=localStorage.getItem('kpa-theme');document.documentElement.dataset.theme=t||(matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light')}}catch(e){{}}</script>
</head>
<body class="page-{page}">
<a class="skip" href="#sadrzaj">Preskoči na sadržaj</a>
<header class="site-head{' is-plain' if page != 'home' else ''}">
  <div class="wrap">
    <a class="brand" href="index.html" aria-label="KPA 3. maj – naslovnica">{LOGO}<span class="brand__name">KPA „3. maj”<small>Klub podvodnih aktivnosti · Rijeka</small></span></a>
    <nav class="nav" id="izbornik" aria-label="Glavni izbornik">{nav}</nav>
    <div class="head-tools">
      <button class="icon-btn theme-btn" type="button" aria-label="Promijeni temu">{ICON['sun']}{ICON['moon']}</button>
      <button class="icon-btn menu-btn" type="button" aria-controls="izbornik" aria-expanded="false" aria-label="Izbornik">{ICON['menu']}</button>
      <a class="btn head-cta" href="kontakt.html">Zaroni s nama</a>
    </div>
  </div>
</header>
<a class="sea-pill" href="more.html" data-sea-pill hidden><i aria-hidden="true"></i><span>More</span> <b>–</b></a>
<div class="gauge" data-max="{40 if page == 'home' else 20}" aria-hidden="true"><div class="gauge__track"></div><span class="gauge__mark">−0,0 m</span></div>
<main id="sadrzaj">
'''

FOOT = '''</main>
<footer class="site-foot">
  <div class="wrap">
    <div class="foot-grid">
      <div>
        <a class="brand" href="index.html">''' + LOGO + '''<span class="brand__name">KPA „3. maj”<small>Klub podvodnih aktivnosti · Rijeka</small></span></a>
        <p>Lučica Brgudi, Kantrida<br>Pulska 3, 51000 Rijeka</p>
        <p><a href="mailto:kpa3maj@kpa3maj.hr">kpa3maj@kpa3maj.hr</a></p>
      </div>
      <div><h2>Klub</h2><ul><li><a href="klub.html">O nama</a></li><li><a href="klub.html#povijest">Povijest</a></li><li><a href="klub.html#brod">MB Andrej</a></li><li><a href="kontakt.html">Kontakt osobe</a></li></ul></div>
      <div><h2>Aktivnosti</h2><ul><li><a href="tecajevi.html">Tečajevi</a></li><li><a href="natjecanja.html">Natjecanja</a></li><li><a href="ekologija.html">Ekologija</a></li><li><a href="galerija.html">Galerija</a></li><li><a href="more.html">Stanje mora</a></li></ul></div>
      <div><h2>Za članove</h2><ul><li><a href="clanstvo.html">Članarina</a></li><li><a href="clanstvo.html#dezurstva">Dežurstva</a></li><li><a href="clanstvo.html#pravilnik">Pravilnik i privatnost</a></li><li><a href="admin/">Prijava za urednike</a></li></ul></div>
    </div>
    <p class="foot-big" aria-hidden="true"><a href="kontakt.html" tabindex="-1">Zaroni s nama.</a></p>
    <div class="foot-legal"><span>© <span data-year>2026</span> Klub podvodnih aktivnosti „3. maj” Rijeka</span><span>Član Hrvatskog ronilačkog saveza i Društva sportova na moru „3. maj”</span></div>
  </div>
</footer>
<a class="m-cta" href="kontakt.html"><span class="m-cta__dot" aria-hidden="true"></span>Zaroni s nama</a>
<script src="assets/js/main.js?v=''' + VERSION + '''" defer></script>
<script src="assets/js/more.js?v=''' + VERSION + '''" defer></script>
'''

def page(name, title, desc, pagekey, current, body, scripts=''):
    out = head(title, desc, pagekey, current, name) + body + FOOT + scripts + '</body>\n</html>\n'
    open(os.path.join(SITE, name), 'w', encoding='utf-8').write(out)

def page_head(title, lead, crumbs=None):
    c = f'<div class="crumbs">{crumbs}</div>' if crumbs else ''
    return f'<section class="page-head"><div class="wrap">{c}<h1>{title}</h1>{f"<p>{lead}</p>" if lead else ""}</div></section>'

def figure(base, cap='', w=None, h=None):
    return f'<figure><img src="{M(base)}" alt="{html.escape(cap)}" loading="lazy"><figcaption>{cap}</figcaption></figure>' if cap else f'<figure><img src="{M(base)}" alt="" loading="lazy"></figure>'

def doclink(path, label):
    ext = path.rsplit('.', 1)[-1].lower()
    return f'<li><a href="docs/{html.escape(path)}" data-ext="{ext}">{label}</a></li>'

def old_archive(path):
    """Očisti stari sadržaj (2006.–2008.) u jednostavan HTML."""
    raw = open(os.path.join(OLD, path), 'rb').read().decode('cp1250', 'replace')
    s = BeautifulSoup(raw, 'html.parser').find(id='main-text')
    for t in s.find_all(['img', 'script', 'style']): t.decompose()
    for t in s.find_all(True):
        if t.name in ('a',):
            hrf = (t.get('href') or '').replace('\\', '/')
            t.attrs = {'href': hrf} if hrf.startswith(('docs/', 'http', 'mailto')) else {}
            if not t.attrs: t.unwrap()
        elif t.name in ('table', 'tr', 'td', 'p', 'strong', 'b', 'em', 'br', 'ul', 'li'):
            t.attrs = {}
        else:
            t.unwrap()
    h = str(s.decode_contents())
    h = re.sub(r'<p>\s*(&nbsp;|\xa0)?\s*</p>', '', h)
    h = re.sub(r'\s+', ' ', h)
    return h

# =====================================================================
# NASLOVNICA
# =====================================================================
home = f'''
<section class="hero">
  <div class="hero__img"><img class="hero__day" src="assets/img/hero.webp" srcset="assets/img/hero-s.webp 900w, assets/img/hero.webp 1440w" sizes="100vw" alt="Grupa ronilaca kluba pod morem" fetchpriority="high"><img class="hero__night" data-src="assets/img/hero-night.webp" data-srcset="assets/img/hero-night-s.webp 900w, assets/img/hero-night.webp 1920w" sizes="100vw" alt="Ronilac sa svjetiljkom u tami podmorja"></div>
  <canvas aria-hidden="true"></canvas>
  <div class="wrap cond-wrap"><a class="cond-bar" href="more.html" data-conditions aria-label="Stanje mora i vremena u Rijeci uživo">
    <span class="cond-bar__live"><i aria-hidden="true"></i>Rijeka uživo</span>
    <span>Zrak <b data-c="air">…</b></span><span class="cb-extra">Vjetar <b data-c="wind">…</b></span><span class="cb-extra">Valovi <b data-c="wave">…</b></span><span class="cond-bar__sea">More <b data-c="sea">…</b></span><span class="cond-bar__club" hidden>Klub <b data-c="club">…</b></span><span class="cond-bar__more" aria-hidden="true">više<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M9 6l6 6-6 6"/></svg></span>
  </a></div>
  <div class="wrap hero__body">
    <h1><span class="l">Zaroni</span><span class="l">s nama</span><span class="l">u Kvarner.</span></h1>
    <p class="hero__lead">Klub podvodnih aktivnosti „3. maj” iz Rijeke. Ronimo, natječemo se i čistimo podmorje, a sve to volonterski, iz lučice Brgudi na Kantridi.</p>
    <div class="hero__cta">
      <a class="btn" href="tecajevi.html">Upiši tečaj ronjenja</a>
      <a class="btn btn--ghost" href="#vijesti">Što je novo {ICON['down']}</a>
    </div>
  </div>
  <div class="hero__meta"><strong>od 1960-ih</strong>ronimo s Kantride, kao klub od 1995.</div>
  <div class="surface" aria-hidden="true"><svg viewBox="0 0 2880 70" preserveAspectRatio="none"><path fill="currentColor" d="M0 38 C240 10 480 10 720 38 S1200 66 1440 38 S1920 10 2160 38 S2640 66 2880 38 V70 H0Z"/></svg></div>
</section>

<section class="section" id="vijesti">
  <div class="wrap">
    <div class="sec-head reveal"><h2>Iz kluba</h2><a class="btn btn--sea" href="vijesti.html">Sve vijesti i arhiva</a></div>
    <div data-news="home" aria-live="polite"><p class="empty">Učitavam vijesti…</p></div>
  </div>
</section>

<section class="section" style="padding-top:0">
  <div class="wrap">
    <div class="sec-head reveal"><h2>Što radimo</h2><p>Četiri stvari koje nas drže na okupu.</p></div>
    <div class="do-list">
      <article class="do reveal">
        <div class="do__img"><img src="{M('images/2025/gita2025_09')}" alt="Ronilac sa svjetiljkom u podmorskoj špilji" loading="lazy"><img class="do__small" src="{M('images/2025/supovi2025_03', True)}" alt="Klupski brod MB Andrej" loading="lazy"></div>
        <div><h3>Ronjenje s klubom</h3><p>Članovi s položenom kategorijom rone vikendom ispred kluba i na izletima klupskim brodom MB Andrej. Klub posuđuje opremu i puni boce, a ljeti idemo na gitu, tjedan ili dva po Kvarneru i Dalmaciji.</p><a class="do__link" href="klub.html#brod">O brodu i izletima</a></div>
      </article>
      <article class="do reveal">
        <div class="do__img"><img src="{M('images/2019/tecajR1_2019_08')}" alt="Polaznici tečaja R1 pod vodom s instruktorom" loading="lazy"><img class="do__small" src="{M('images/2025/djeca2025_01', True)}" alt="Djeca s tečaja ronjenja na klupskom brodu" loading="lazy"></div>
        <div><h3>Tečajevi od R1 do instruktora</h3><p>Tečaj za ronioca s jednom zvjezdicom traje dva tjedna krajem lipnja. Svu opremu, knjigu i liječnički pregled osigurava klub. Ljeti vodimo i tečaj za djecu od 6 do 14 godina.</p><a class="do__link" href="tecajevi.html">Kako se upisati</a></div>
      </article>
      <article class="do reveal">
        <div class="do__img"><img src="{M('images/2025/natjecanje2025_08')}" alt="Natjecatelji s monoperajama u krugu" loading="lazy"><img class="do__small" src="{M('images/2025/natjecanje2025_09', True)}" alt="Proglašenje pobjednika" loading="lazy"></div>
        <div><h3>Podvodna orijentacija i peraje</h3><p>Natjecateljska sekcija trenira na bazenu Kantrida i nastupa za Hrvatsku na europskim i svjetskim natjecanjima. Na jezeru Lepenice organiziramo utrke od 1989.</p><a class="do__link" href="natjecanja.html">Rezultati i sekcija</a></div>
      </article>
      <article class="do reveal">
        <div class="do__img"><img src="{M('images/2023/eko2023_brgudi_01')}" alt="Ronioci izvlače otpad s morskog dna" loading="lazy"><img class="do__small" src="{M('images/2024/eko2024_malinska_01', True)}" alt="Sudionici eko akcije u Malinskoj" loading="lazy"></div>
        <div><h3>Čišćenje podmorja</h3><p>Svake godine izlazimo na eko akcije, od Preluka do Raba. U Kraljevici je 2025. izvučeno više od tri tone otpada.</p><a class="do__link" href="ekologija.html">Eko akcije</a></div>
      </article>
    </div>
  </div>
</section>

<section class="section section--deep">
  <div class="wrap fact reveal">
    <div class="fact__num">1250</div>
    <div><p>mladih bjeloglavih supova prstenovali su naši ronioci na liticama Kvarnera od 1990. godine.</p><small>Gnijezda su na morskim liticama do kojih se stiže samo s mora, pa ornitolozima svake godine pomažemo brodom i ronilačkom vještinom. U 2025. je to bila 36. godina zaredom.</small></div>
  </div>
</section>

<section class="section">
  <div class="wrap">
    <div class="sec-head reveal"><h2>Kako postati član</h2><p>Bez obzira imaš li kategoriju ili tek želiš probati.</p></div>
    <ol class="steps reveal">
      <li><h3>Javi nam se</h3><p>Pošalji zahtjev za učlanjenje na <a href="mailto:kpa3maj@kpa3maj.hr">kpa3maj@kpa3maj.hr</a>. Izvršni odbor ga razmatra na sljedećem sastanku.</p></li>
      <li><h3>Položi R1 ili donesi svoju kategoriju</h3><p>Ako još ne roniš, upiši tečaj R1 krajem lipnja. Uz tečaj dobivaš i člansku iskaznicu za tu godinu.</p></li>
      <li><h3>Plati članarinu i roni</h3><p>Uz članarinu i iskaznicu HRS-a roniš s vođom ronjenja, posuđuješ opremu i puniš boce u klubu.</p></li>
    </ol>
  </div>
</section>

<section class="section section--sea" id="kontakt">
  <div class="wrap contact-grid">
    <div class="reveal">
      <h2>Nađi nas na Kantridi</h2>
      <p class="lead">Klub je u lučici Brgudi, uz Sportski park „3. maj”. Stažni uroni za članove su subotom i nedjeljom od 9 do 10 sati.</p>
      <dl class="contact-list">
        <dt>E-mail</dt><dd><a href="mailto:kpa3maj@kpa3maj.hr">kpa3maj@kpa3maj.hr</a></dd>
        <dt>Adresa</dt><dd>Pulska 3, 51000 Rijeka</dd>
      </dl>
      <p style="margin-top:2rem"><a class="btn" href="kontakt.html">Sve kontakt osobe</a></p>
    </div>
    <div class="map reveal"><iframe title="Karta: KPA 3. maj, Kantrida" loading="lazy" src="https://maps.google.com/maps?q=Pulska%203%2C%2051000%20Rijeka&z=15&output=embed" referrerpolicy="no-referrer-when-downgrade"></iframe></div>
  </div>
</section>
'''
page('index.html', 'KPA „3. maj” Rijeka – Zaroni s nama', 'Klub podvodnih aktivnosti „3. maj” Rijeka: tečajevi ronjenja, podvodna orijentacija, plivanje perajama i čišćenje podmorja Kvarnera.', 'home', '', home,
     '<script src="assets/js/news.js?v=' + VERSION + '" defer></script>\n')

# =====================================================================
# VIJESTI
# =====================================================================
vij = page_head('Vijesti', 'Sve što se događalo u klubu od 2007. do danas: natjecanja, eko akcije, tečajevi i izleti.') + f'''
<section class="section section--tight"><div class="wrap">
<div class="filterbar">
    <div class="fb-search"><label class="search"><span class="sr">Pretraži</span>{ICON['search']}<input type="search" placeholder="Pretraži vijesti, npr. Lepenice, supovi, R1…" autocomplete="off" enterkeyhint="search"></label></div>
    <div class="fb-row">
      <button class="icon-btn fb-search-btn" type="button" aria-label="Pretraži" aria-expanded="false">{ICON['search']}</button>
      <div class="cats" role="group" aria-label="Vrsta"></div>
      <div class="yearbar" role="group" aria-label="Godina"></div>
    </div>
  </div>
  <p class="fb-count" data-count></p>
  <div class="grid" data-news="list" aria-live="polite" style="margin-top:1.25rem"></div>
  <div class="more" hidden><button class="btn btn--sea" type="button">Prikaži još</button></div>
</div></section>'''
page('vijesti.html', 'Vijesti', 'Vijesti i arhiva Kluba podvodnih aktivnosti „3. maj” Rijeka od 2007. godine.', 'news', 'vijesti.html', vij,
     '<script src="assets/js/news.js?v=' + VERSION + '" defer></script>\n')

art = '<section class="page-head" style="padding-bottom:0"><div class="wrap"><article class="article" data-news="article"><p class="empty">Učitavam…</p></article></div></section><div style="height:5rem"></div>'
page('vijest.html', 'Vijest', 'Vijest Kluba podvodnih aktivnosti „3. maj” Rijeka.', 'article', 'vijesti.html', art,
     '<script src="assets/js/news.js?v=' + VERSION + '" defer></script>\n')

# =====================================================================
# KLUB (o nama + povijest + brod)
# =====================================================================
klub = page_head('Klub na Kantridi od 1960-ih', 'Volonterska udruga ronilaca, natjecatelja i zaljubljenika u more. Smješteni smo u lučici Brgudi, uz Sportski park „3. maj”.') + f'''
<section class="section"><div class="wrap layout">
<div class="prose">
  <h2>O nama</h2>
  <p>Klub podvodnih aktivnosti „3. maj” nalazi se u lučici Brgudi na Kantridi, u neposrednoj blizini BI „3. maj” i Sportskog parka „3. maj”. Uz Jedriličarski klub „3. maj” i Klub sportskih ribolovaca „3. maj” član je Društva sportova na moru „3. maj”. Član smo i Hrvatskog ronilačkog saveza, a preko Zajednice tehničke kulture Rijeka i Hrvatske zajednice tehničke kulture. Na mnogim projektima i akcijama surađujemo s Gradom Rijekom, Primorsko-goranskom županijom i Gradom Opatijom.</p>
  <p>Klub djeluje kao udruga građana koji sudjeluju u sportskim, rekreativnim, organizacijskim i edukacijskim aktivnostima. <strong>Rad u klubu isključivo je volonterski.</strong></p>
  <h3>Sekcije</h3>
  <ul>
    <li><strong>Rekreativna sekcija</strong> je okosnica kluba: okuplja najviše članova i organizira stažna ronjenja i izlete brodom. Član koji je položio barem početnu kategoriju, platio članarinu i ima iskaznicu HRS-a roni u organizaciji kluba s vođom ronjenja (R3), posuđuje klupsku opremu i puni boce.</li>
    <li><strong>Natjecateljska sekcija</strong> nastupa u podvodnoj orijentaciji, plivanju perajama i brzinskom ronjenju, podvodnim vještinama i podvodnoj fotografiji. Natjecateljima klub nabavlja opremu, dijelom ručne izrade, i omogućuje treninge na bazenu Kantrida.</li>
    <li><strong>Ekološka sekcija</strong> odlazi na akcije čišćenja priobalja i podmorja. S Gradom Rijekom i Gradom Opatijom organiziramo čišćenja Kvarnerskog akvatorija.</li>
    <li><strong>Nastavna komisija</strong> jednom godišnje organizira tečaj za početnu ronilačku kategoriju po CMAS-u, a po potrebi i tečajeve za više kategorije.</li>
  </ul>

  <h2 id="povijest">Povijest</h2>
  <p>Povijest kluba seže u šezdesete, kada se u Radničkom društvu sportskih aktivnosti na moru „3. maj” prvi put javila inicijativa za osnivanje sekcije podvodnih ribolovaca. Iz redova vrsnih apneaša razvila se potreba za ronjenjem sa zračnim spremnicima.</p>
  <ol class="timeline">
    <li><b>1969.</b><p>Zvonimir Karamarko, Miljenko Kuzele i Slobodan Petković, na poziv predsjednika društva Deprata, osvajaju prvo mjesto na državnom prvenstvu u Herceg Novom.</p></li>
    <li><b>1970.</b><p>U sekciji podvodnih ronilaca aktivni su samostalni ronioci Aleksandar Mikuličić i Zvonimir Karamarko. Društvo šalje Antona Gona i Mira Broznića na tečaj za mlađeg ronioca.</p></li>
    <li><b>1971.</b><p>Mikuličić i Karamarko polažu za instruktore, a klub počinje organizirati vlastite tečajeve. Preko Narodne tehnike Rijeka stiže deset novih kompleta za ronjenje. Ekipa Karamarko, Peršić, Matrljan i Leidl natječe se u Božavi.</p></li>
    <li><b>1989.</b><p>Klub organizira Otvoreno republičko prvenstvo Hrvatske u podvodnoj orijentaciji na jezeru Lepenice u Fužinama. Od tada redovito organiziramo natjecanja u orijentaciji, a kasnije i u podvodnoj fotografiji.</p></li>
    <li><b>1990.</b><p>Počinje suradnja na prstenovanju bjeloglavih supova na kvarnerskim liticama.</p></li>
    <li><b>1995.</b><p>29. rujna sekcija postaje samostalni Klub podvodnih aktivnosti „3. maj”.</p></li>
    <li><b>2007.</b><p>Organiziramo 5. utrku Svjetskog kupa u podvodnoj orijentaciji, a utrke Svjetskog kupa slijede i 2009.–2013.</p></li>
    <li><b>2017.</b><p>Na Lepenicama se vozi finalna utrka Otvorenog europskog kupa „Kup 3. maj”.</p></li>
  </ol>

  <h2 id="brod">MB Andrej</h2>
  <p>U staroj dokumentaciji Društva brod se prvi put spominje 1962. godine, kada je BI „3. maj” zamoljen da sagradi brod za potrebe Društva. Motorni brod „Nebojša” dobio je plovidbenu dozvolu 1964. Od tada je prošao nekoliko remonta: ravna krma zamijenjena je duljom i oblom, jarbola više nema, dodana je natkabina, ugrađen je novi Perkins, a 2000. dobio je gumenjak s motorom i tendu.</p>
  <p>Godine 1999. brod je preimenovan u <strong>„Andrej”</strong>, u sjećanje na Andreja Jenuša, člana koji je nesretno stradao ronjeći ispred riječke luke 1994. Održavanje broda svake godine rade sami članovi.</p>
  <p>Izleti brodom organiziraju se vikendom cijele godine kad vrijeme dopušta, a gite traju tjedan dana zimi i dva tjedna ljeti. Na malom prostoru broda nastaju prijateljstva i doživljaji koji se pamte.</p>
  <div class="duo" data-lb>
    <button style="all:unset;cursor:zoom-in" data-full="{M('Fotogalerija/800x600/Brod_1960tih')}"><figure style="margin:0"><img src="{M('Fotogalerija/800x600/Brod_1960tih-t')}" alt="Brod 1960-ih" loading="lazy"><figcaption>Brod 1960-ih</figcaption></figure></button>
    <button style="all:unset;cursor:zoom-in" data-full="{M('Fotogalerija/800x600/Brod')}"><figure style="margin:0"><img src="{M('Fotogalerija/800x600/Brod-t')}" alt="MB Andrej" loading="lazy"><figcaption>MB Andrej</figcaption></figure></button>
    <button style="all:unset;cursor:zoom-in" data-full="{M('Fotogalerija/800x600/Brod_2')}"><figure style="margin:0"><img src="{M('Fotogalerija/800x600/Brod_2-t')}" alt="MB Andrej" loading="lazy"><figcaption>MB Andrej</figcaption></figure></button>
    <button style="all:unset;cursor:zoom-in" data-full="{M('Fotogalerija/800x600/Brod_3')}"><figure style="margin:0"><img src="{M('Fotogalerija/800x600/Brod_3-t')}" alt="Brod danas" loading="lazy"><figcaption>Brod danas</figcaption></figure></button>
  </div>
</div>
<aside>
  <div class="note"><h3>Ukratko</h3><ul style="padding-left:1.1em;margin:0">
    <li>Udruga građana, rad volonterski</li><li>Član HRS-a i DŠM „3. maj”</li><li>Lučica Brgudi, Kantrida</li><li>Klupski brod MB Andrej</li></ul></div>
  <div class="note note--bova"><h3>Želiš roniti s nama?</h3><p>Javi se na <a href="mailto:kpa3maj@kpa3maj.hr">kpa3maj@kpa3maj.hr</a> ili pogledaj <a href="clanstvo.html">korake za učlanjenje</a>.</p></div>
</aside>
</div></section>'''
page('klub.html', 'O klubu, povijest i MB Andrej', 'O Klubu podvodnih aktivnosti „3. maj” Rijeka, njegovoj povijesti od 1960-ih i klupskom brodu MB Andrej.', 'inner', 'klub.html', klub)

# =====================================================================
# TEČAJEVI
# =====================================================================
tec = page_head('Tečajevi ronjenja', 'Instruktori kluba vode tečajeve za R1, R2, R3 i instruktore, a ljeti i tečaj za djecu.') + f'''
<section class="section"><div class="wrap layout">
<div class="prose">
  <h2>Tečaj R1: ronilac s jednom zvjezdicom</h2>
  <p>Tečaj se održava jednom godišnje, krajem lipnja ili početkom srpnja, i traje dva tjedna. Teorija je svaki dan u 20 sati, a praktični dio radi se u više grupa po dogovoru tijekom dana.</p>
  <h3>Uvjeti</h3>
  <ul><li>najmanje 14 godina (za maloljetne polaznike roditelj dolazi potpisati suglasnost)</li><li>znanje plivanja</li><li>dobro zdravstveno stanje</li></ul>
  <h3>Što dobivaš</h3>
  <ul><li>člansku iskaznicu kluba za tekuću godinu</li><li>svu potrebnu ronilačku opremu tijekom tečaja</li><li>didaktički materijal: knjigu, log book, plastične dekompresijske tablice, torbicu i naljepnice</li><li>liječnički pregled</li><li>termine na bazenu</li></ul>
  <div class="gallery" data-lb style="columns:3 160px">
    {''.join(f'<button data-full="{M(b)}" data-thumb="{M(b,True)}"><img src="{M(b,True)}" alt="" loading="lazy"></button>' for b in ['images/2019/tecajR1_2019_06','images/2019/tecajR1_2019_08','images/2019/tecajR1_2019_01'])}
  </div>

  <p><a class="btn btn--sea" href="vijesti.html?vrsta=tecaj">Vijesti o tečajevima</a></p>
  <h2>Više kategorije i instruktori</h2>
  <p>Po potrebi organiziramo tečajeve za R2 i R3, a klub je bio domaćin i tečajeva za instruktore, voditelje ronjenja i kompresoriste. Trenutno ih vode licencirani instruktori kluba. Za termine pitaj na e-mail kluba.</p>

  <h2 id="djeca">Tečaj za djecu</h2>
  <p>Na ljetnom tečaju djeca uče kulturu života na moru: čitanje pomorskih karata, vezanje čvorova, ekologiju, floru i faunu mora i ugrožene vrste. Uče i osnove teorije ronjenja (sastav zraka, tlak, sigurnost). U praktičnom dijelu upoznaju opremu, pravilno plivanje perajama, korištenje maske i disalice, izjednačavanje tlaka, pražnjenje maske, pravilan izron i ronjenje u paru.</p>
  <p>Ljeti 2025. tečaj je završilo 15 djece od 6 do 14 godina, uz izlete klupskim brodom i posjet interpretacijskom centru mora.</p>
  <h3>Ciljevi programa</h3>
  <ul><li>edukacija djece i mladih</li><li>uključivanje djece u sportske aktivnosti kluba</li><li>promicanje ronilačkih znanja i vještina</li><li>kvalitetnije provođenje slobodnog vremena</li><li>razvijanje svijesti o vrijednosti volontiranja</li><li>pomlađivanje članstva</li></ul>
  <div class="gallery" data-lb style="columns:3 160px">
    {''.join(f'<button data-full="{M(b)}" data-thumb="{M(b,True)}"><img src="{M(b,True)}" alt="" loading="lazy"></button>' for b in ['images/2025/djeca2025_01','images/2025/djeca2025_02','images/2025/djeca2025_03'])}
  </div>
</div>
<aside>
  <div class="note note--bova"><h3>Prijava za tečaj</h3><p>Pošalji na <a href="mailto:kpa3maj@kpa3maj.hr?subject=Prijava%20za%20te%C4%8Daj">kpa3maj@kpa3maj.hr</a>:</p><ul style="padding-left:1.1em"><li>ime i prezime</li><li>broj telefona</li><li>e-mail</li><li>godinu rođenja</li></ul><p><a class="btn" href="mailto:kpa3maj@kpa3maj.hr?subject=Prijava%20za%20te%C4%8Daj">{ICON['mail']} Prijavi se</a></p></div>
  <div class="note"><h3>Kada?</h3><p>R1: krajem lipnja ili početkom srpnja, dva tjedna.<br>Djeca: ljeti, termin objavljujemo u <a href="vijesti.html">vijestima</a>.</p></div>
</aside>
</div></section>'''
page('tecajevi.html', 'Tečajevi ronjenja R1, R2, R3 i za djecu', 'Tečajevi ronjenja u Rijeci: R1 krajem lipnja, više kategorije i ljetni tečaj za djecu. Klub osigurava opremu.', 'inner', 'tecajevi.html', tec)

# =====================================================================
# NATJECANJA (sport + natjecateljska + fotografija + kupovi)
# =====================================================================
arch = ''
for y in ('2008', '2007', '2006'):
    try: arch += f'<details class="archive"><summary>Natjecateljska sekcija {y}.</summary><div class="archive__body">{old_archive(f"{y}/08_natjecateljska_sekcija.html")}</div></details>'
    except FileNotFoundError: pass
farch = ''
for y in ('2007', '2006'):
    try: farch += f'<details class="archive"><summary>Podvodna fotografija {y}.</summary><div class="archive__body">{old_archive(f"{y}/09_fotografija.html")}</div></details>'
    except FileNotFoundError: pass

nat = page_head('Natjecanja', 'Podvodna orijentacija, plivanje perajama i brzinsko ronjenje, podvodne vještine i podvodna fotografija.') + f'''
<section class="section"><div class="wrap layout">
<div class="prose">
  <h2>Natjecateljska sekcija</h2>
  <p>Sekcija se bavi dvama srodnim sportovima: <strong>plivanjem perajama i brzinskim ronjenjem</strong> te <strong>podvodnom orijentacijom</strong>. Ekipa trenira na bazenu Kantrida, a natječe se na regionalnim, državnim i međunarodnim natjecanjima, uključujući Svjetski kup. Plivanje perajama ide u 50-metarskim bazenima na dionicama od 50 do 1500 m, s monoperajom i disalicom, a u brzinskom ronjenju s monoperajom i malom bocom.</p>
  <figure><img src="{M('images/2025/natjecanje2025_07')}" alt="Natjecatelji KPA 3. maj s monoperajama" loading="lazy"><figcaption>Europsko prvenstvo u podvodnoj orijentaciji, Estonija 2025.</figcaption></figure>
  <h3>Kako izgleda podvodna orijentacija</h3>
  <p>Natječe se u jezerima ili moru s vidljivošću do dva metra. Natjecatelj gura ispred sebe posebnu bocu s kompasom i pliva monoperajom. Cilj je bez izranjanja što brže proći zadanu stazu.</p>
  <ul>
    <li><strong>Reperi</strong>: pronaći pet objekata zadanim redoslijedom</li>
    <li><strong>M-course</strong>: zaobići tri nevidljiva objekta i proći kroz cilj</li>
    <li><strong>Paralelni slalom</strong>: kraća kombinacija repera i M-coursea, dva natjecatelja na ispadanje do finala</li>
    <li>te ekipna disciplina, <strong>MONK</strong> i <strong>zvijezda</strong></li>
  </ul>
  <p>Dugi niz godina KPA „3. maj” drži sam vrh domaćih ljestvica u plivanju perajama i podvodnoj orijentaciji. Naši natjecatelji redovito nastupaju za reprezentaciju. Na Europskom prvenstvu 2025. u Estoniji Josip Štefanić osvojio je treće mjesto u paralelnom slalomu.</p>

  <h2>Organizacija natjecanja</h2>
  <p>Od 1989. organiziramo natjecanja u podvodnoj orijentaciji na jezeru Lepenice kraj Fužina. Bili smo domaćin utrka Svjetskog kupa 2007. i 2009.–2013. te finala Otvorenog europskog kupa 2017.</p>
  <ul class="docs">
    {doclink('Kup2017/Kup2017_propozicije.pdf','Kup „3. maj” 2017. – propozicije')}
    {doclink('Kup2017/open_european_cup_in_underwater_orienteering.pdf','Open European Cup 2017 – rezultati')}
    {doclink('Kup2013/2013_world_cup_race_in_underwater_orienteering_2013.pdf','Svjetski kup 2013. – bilten')}
    {doclink('Kup2013/2013_results-m-course.pdf','Svjetski kup 2013. – M-course')}
    {doclink('Kup2012/Results_M-Course_2012.pdf','Svjetski kup 2012. – M-course')}
    {doclink('Bilteni svjetski kup 2011/8_Results Team Event v. A (total).pdf','Svjetski kup 2011. – ekipno')}
    {doclink('Results World Cup 3.Maj.pdf','Svjetski kup 3. maj – rezultati')}
  </ul>

  <p><a class="btn btn--sea" href="vijesti.html?vrsta=natjecanje">Sve vijesti s natjecanja</a></p>
  <h2 id="fotografija">Podvodna fotografija</h2>
  <p>Razvojem tehnologije fotoaparati i podvodna kućišta postali su dostupni širem krugu ljudi, pa je podvodna fotografija sve popularnija. Pod pokroviteljstvom Hrvatskog ronilačkog saveza svake se godine održavaju Kup Hrvatske, Memorijalni kup Antun Gavranović i Državno prvenstvo, u kategorijama ambijent, makro i riba. Članovi kluba redovito osvajaju zapažene rezultate, pojedinačno i ekipno.</p>
  <div class="gallery" data-lb style="columns:3 160px">
    {''.join(f'<button data-full="{M(b)}" data-thumb="{M(b,True)}"><img src="{M(b,True)}" alt="" loading="lazy"></button>' for b in ['images/2024/foto2024_02','images/2023/foto2023_04','images/2023/foto2023_10','images/2024/foto2024_06','images/2023/foto2023_07','images/2023/foto2023_12'])}
  </div>

  <h2>Arhiva</h2>
  {arch}{farch}
</div>
<aside>
  <div class="note"><h3>Discipline u kojima nastupamo</h3><ul style="padding-left:1.1em;margin:0"><li>podvodna orijentacija</li><li>plivanje perajama i brzinsko ronjenje</li><li>podvodne vještine u bazenu i moru</li><li>podvodna fotografija</li><li>plivanje perajama na velike udaljenosti</li></ul></div>
  <div class="note note--bova"><h3>Treniraj s nama</h3><p>Za natjecateljsku sekciju i korištenje bazena javi se <a href="kontakt.html">Josipu Štefaniću</a>.</p></div>
</aside>
</div></section>'''
page('natjecanja.html', 'Natjecanja: orijentacija, peraje, fotografija', 'Natjecateljska sekcija KPA „3. maj”: podvodna orijentacija, plivanje perajama, brzinsko ronjenje i podvodna fotografija.', 'inner', 'natjecanja.html', nat)

# =====================================================================
# EKOLOGIJA
# =====================================================================
eko = page_head('Čistimo podmorje Kvarnera', 'Ekološka sekcija svake godine izlazi na akcije čišćenja priobalja i podmorja, od Preluka do Raba.') + f'''
<section class="section"><div class="wrap layout">
<div class="prose">
  <p class="lead">Otpad koji ronioci izvade s dna luka i uvala pokazuje koliko je svijest o očuvanju prirode još niska. Zato redovito sudjelujemo u akcijama s drugim klubovima, udrugama, gradovima i turističkim zajednicama, a s Gradom Rijekom i Gradom Opatijom organiziramo čišćenja Kvarnerskog akvatorija.</p>
  <div class="gallery" data-lb style="columns:2 220px">
    {''.join(f'<button data-full="{M(b)}" data-thumb="{M(b,True)}"><img src="{M(b,True)}" alt="" loading="lazy"></button>' for b in ['images/2023/eko2023_brgudi_01','images/2025/eko2025_kraljevica_01','images/2024/eko2024_malinska_01','images/2025/eko2025_preluk_02'])}
  </div>
  <h2>Nedavne akcije</h2>
  <ul>
    <li><strong>Preluk, listopad 2025.</strong> „More spaja” u organizaciji USPDR Ajkule, s roniocima iz Rijeke, Zagreba, Zagorja, Duge Rese i Slovenije.</li>
    <li><strong>Kraljevica, svibanj 2025.</strong> Izvučeno više od tri tone otpada, uz lokalnu akciju u Omišlju i Njivicama.</li>
    <li><strong>Rab, Kampor, svibanj 2025.</strong> S KPA Amfora uklonjeno oko 8 m³ otpada.</li>
    <li><strong>Brgudi, Pećine i Opatija, jesen 2024.</strong> Čišćenje ispred vlastitog kluba i na susjednim lokacijama.</li>
  </ul>
  <p><a class="btn btn--sea" href="vijesti.html?vrsta=eko">Sve eko akcije</a> <a class="btn btn--ghost" href="galerija.html?vrsta=eko">Fotografije s akcija</a></p>
  <h2>Supovi</h2>
  <p>Od 1990. pomažemo ornitolozima u prstenovanju mladih bjeloglavih supova na kvarnerskim liticama, do kojih se stiže samo s mora. U 2025., 36. godini zaredom, prstenovana su 53 mlada supa, ukupno 1250 od početka akcije.</p>
  <figure><img src="{M('images/2025/supovi2025_02')}" alt="Mladi bjeloglavi sup na litici" loading="lazy"><figcaption>Prstenovanje supova, svibanj 2025.</figcaption></figure>
  <h2>Izvješća</h2>
  <ul class="docs">
    {doclink('eko_akcije 2009.pdf','Ekološke akcije 2009.')}
    {doclink('2019/eko2019cres.pdf','Eko akcija Cres 2019.')}
    {doclink('2019/Supovi.pdf','Supovi 2019.')}
  </ul>
</div>
<aside>
  <div class="note note--bova"><h3>Pridruži se akciji</h3><p>Akcije najavljujemo u <a href="vijesti.html">vijestima</a>. Na čišćenje priobalja mogu doći i oni koji ne rone.</p></div>
  <div class="note"><h3>Misli globalno, djeluj lokalno</h3><p>U sezoni kupanja svatko od nas može obratiti malo više pažnje na okoliš.</p></div>
</aside>
</div></section>'''
page('ekologija.html', 'Ekologija i čišćenje podmorja', 'Eko akcije KPA „3. maj”: čišćenje podmorja Kvarnera i prstenovanje bjeloglavih supova od 1990.', 'inner', 'ekologija.html', eko)

# =====================================================================
# GALERIJA
# =====================================================================
gal = page_head('Galerija', 'Albumi iz vijesti, po vrsti događanja i godini, te stari albumi s prve stranice kluba.') + f'''
<section class="section section--tight"><div class="wrap">
<div class="filterbar">
    <div class="fb-search"><label class="search"><span class="sr">Pretraži</span>{ICON['search']}<input type="search" placeholder="Pretraži albume, npr. gita, Lepenice…" autocomplete="off" enterkeyhint="search"></label></div>
    <div class="fb-row">
      <button class="icon-btn fb-search-btn" type="button" aria-label="Pretraži" aria-expanded="false">{ICON['search']}</button>
      <div class="cats" role="group" aria-label="Vrsta"></div>
      <div class="yearbar" role="group" aria-label="Godina"></div>
    </div>
  </div>
  <p class="fb-count" data-count></p>
  <div class="albums" data-news="gallery" style="margin-top:1rem"></div>
  <div class="more" hidden><button class="btn btn--sea" type="button">Prikaži još</button></div>
</div></section>'''
page('galerija.html', 'Galerija', 'Fotogalerija Kluba podvodnih aktivnosti „3. maj” Rijeka.', 'inner', 'galerija.html', gal,
     '<script src="assets/js/news.js?v=' + VERSION + '" defer></script>\n')

# =====================================================================
# ČLANSTVO (članarina + dežurstva + pravilnik)
# =====================================================================
cl = page_head('Članstvo', 'Kako se učlaniti, kako platiti članarinu i kada su stažni uroni.') + f'''
<section class="section"><div class="wrap layout">
<div class="prose">
  <h2>Novi članovi</h2>
  <ol class="steps" style="grid-template-columns:1fr;margin:1.5rem 0 2rem">
    <li><h3>Pošalji zahtjev</h3><p>Zahtjev za učlanjenje pošalji na <a href="mailto:kpa3maj@kpa3maj.hr?subject=Zahtjev%20za%20u%C4%8Dlanjenje">kpa3maj@kpa3maj.hr</a>.</p></li>
    <li><h3>Izvršni odbor odlučuje</h3><p>Na sljedećem sastanku odbor razmatra tvoj zahtjev i šalje ti pristupnicu.</p></li>
    <li><h3>Ispuni pristupnicu</h3><p>Nakon toga uplati članarinu i dobrodošao u klub.</p></li>
  </ol>
  <h2>Postojeći članovi</h2>
  <p>Članovi koji su platili članarinu za prošlu godinu mogu uplatiti izravno na račun kluba:</p>
  <div class="note" style="max-width:520px"><p style="margin:0;font:600 1.1rem/1.6 var(--f-body)">Klub podvodnih aktivnosti 3. Maj<br>Pulska 3, 51000 Rijeka<br>IBAN: <strong style="font-family:var(--f-display);letter-spacing:.02em">HR85 2402 0061 1001 2506 5</strong><br>Opis plaćanja: članarina [godina] – ime i prezime</p></div>

  <h2 id="dezurstva">Dežurstva i stažni uroni</h2>
  <p>Termini stažnih urona ispred kluba:</p>
  <ul><li><strong>subota</strong> od 9 do 10 sati</li><li><strong>nedjelja</strong> od 9 do 10 sati</li></ul>
  <p>Na stažne urone najavi se voditeljima ronjenja barem dan ranije. Za sve ostale informacije javi se odgovornoj osobi, Fisniku, na {TEL_DEZURSTVA}.</p>
  <ul class="docs">{doclink('2024/dezurstvo_11_24.pdf','Popis dežurnih – studeni 2024.')}</ul>

  <h2 id="pravilnik">Pravilnik i politika privatnosti</h2>
  <ul class="docs">
    <li><a href="http://www.diving-hrs.hr/temeljni-dokumenti/pravilnici-i-uredbe" data-ext="web" target="_blank" rel="noopener">Važeći pravilnici i zakoni o ronjenju (HRS)</a></li>
    {doclink('2. KPA_ Politika privatnosti.pdf','Politika privatnosti KPA „3. maj”')}
  </ul>
</div>
<aside>
  <div class="note note--bova"><h3>Što dobivaš kao član</h3><p>Ronjenje u organizaciji kluba s vođom ronjenja, posudbu klupske opreme i punjenje boca. Uvjet je barem početna kategorija, plaćena članarina i iskaznica HRS-a.</p></div>
</aside>
</div></section>'''
page('clanstvo.html', 'Članstvo, članarina i dežurstva', 'Kako postati član KPA „3. maj” Rijeka, uplata članarine, stažni uroni i pravilnici.', 'inner', 'clanstvo.html', cl)

# =====================================================================
# KONTAKT
# =====================================================================
ko = page_head('Kontakt', 'Najbrže ćeš nas dobiti e-mailom. Za tečajeve i učlanjenje piši na adresu kluba.') + f'''
<section class="section"><div class="wrap contact-grid">
<div>
  <dl class="contact-list">
    <dt>E-mail kluba</dt><dd><a href="mailto:kpa3maj@kpa3maj.hr">kpa3maj@kpa3maj.hr</a></dd>
    <dt>Adresa</dt><dd>Pulska 3, 51000 Rijeka</dd>
    <dt>Klub i more</dt><dd>Lučica Brgudi, Kantrida</dd>
    <dt>Stažni uroni</dt><dd>subota i nedjelja, 9–10 h</dd>
  </dl>
  <h2 style="margin-top:3rem;font-size:1.6rem">Kontakt osobe</h2>
  <div class="people">
    <div class="person"><span>Predsjednik kluba</span><strong>Nikola Kesten</strong></div>
    <div class="person"><span>Tajnik kluba</span><strong>Vedran Ljubetić</strong></div>
    <div class="person"><span>Tajnica kluba</span><strong>Rozita Kuzman</strong></div>
    <div class="person"><span>Natjecateljska sekcija i bazen</span><strong>Josip Štefanić</strong></div>
    <div class="person"><span>Stažni uroni</span><strong>Fisnik</strong><br>{TEL_DEZURSTVA}</div>
  </div>
</div>
<div class="map"><iframe title="Karta: Pulska 3, Rijeka" loading="lazy" src="https://maps.google.com/maps?q=Pulska%203%2C%2051000%20Rijeka&z=15&output=embed" referrerpolicy="no-referrer-when-downgrade"></iframe></div>
</div></section>
<section class="section section--deep"><div class="wrap" style="text-align:center">
  <h2>Zaroni s nama</h2>
  <p style="margin:0 auto 2rem;color:var(--muted)">Pošalji nam ime, broj telefona i godinu rođenja, a mi ti javimo termin sljedećeg tečaja.</p>
  <a class="btn" href="mailto:kpa3maj@kpa3maj.hr?subject=Zaroni%20s%20nama">{ICON['mail']} Piši klubu</a>
</div></section>'''
page('kontakt.html', 'Kontakt', 'Kontakt Kluba podvodnih aktivnosti „3. maj” Rijeka: e-mail, adresa, kontakt osobe i karta.', 'inner', 'kontakt.html', ko)

# =====================================================================
# STANJE MORA
# =====================================================================
mo = '<style>.sea-pill{display:none!important}</style>' + page_head('Stanje mora', 'Temperatura mora, vjetar i valovi kod Rijeke i duž cijele obale – uživo i za sljedećih pet dana.') + """
<section class="section section--tight"><div class="wrap">
  <div class="sec-head"><h2>Rijeka, Kantrida</h2><p data-more-time>Učitavam…</p></div>
  <div class="conds" data-more-now aria-live="polite"><p class="empty">Učitavam podatke…</p></div>
  <div class="profile-wrap">
    <div><h3>Temperatura po dubini</h3>
      <p>Procjena za Riječki zaljev: površina je temperatura mora s interneta (ili, ako postoji, svježe mjerenje kluba ispred kluba), a ispod nje tipičan profil za ovo doba godine. Zimi je more izmiješano pa je gotovo jednako toplo do dna. Od proljeća do jeseni topli površinski sloj završava termoklinom na 10–20 m, ispod koje je voda primjetno hladnija.</p>
      <p class="profile-note" data-profile-note>Orijentacijska procjena s interneta, ne mjerenje. Isti izračun vidiš uz dubinomjer dok se spuštaš niz stranicu.</p></div>
    <div class="profile" data-more-profile></div>
  </div>
  <h3 style="margin-top:2.5rem">Sljedećih 5 dana</h3>
  <ol class="forecast" data-more-forecast></ol>
</div></section>
<section class="section section--tight"><div class="wrap">
  <div class="sec-head"><h2>Duž obale</h2><p>Trenutno stanje, od Umaga do Dubrovnika.</p></div>
  <div class="coast-wrap"><table class="coast">
    <thead><tr><th scope="col">Mjesto</th><th scope="col">More</th><th scope="col">Zrak</th><th scope="col">Vjetar</th><th scope="col">Valovi</th><th scope="col">Za ronjenje</th></tr></thead>
    <tbody data-more-coast><tr><td colspan="6" class="empty">Učitavam…</td></tr></tbody>
  </table></div>
  <div class="note" style="margin-top:2rem">
    <h3>Kako čitati</h3>
    <p>Temperature zraka i mora označene s <strong>DHMZ</strong> su stvarna mjerenja Državnog hidrometeorološkog zavoda (<a href="https://meteo.hr" target="_blank" rel="noopener">meteo.hr</a>); za Rijeku se more mjeri na postaji Opatija. Ostalo (vjetar, valovi, prognoza i mjesta bez DHMZ postaje) su modelske procjene servisa <a href="https://open-meteo.com/" target="_blank" rel="noopener">Open-Meteo</a> (CC BY 4.0). Ako je klub nedavno izmjerio temperaturu ispred kluba, koristi se to mjerenje. Ocjena „za ronjenje” je samo orijentacijska, prema visini valova i udarima vjetra – odluku o uronu uvijek donosi voditelj ronjenja. Službene prognoze: <a href="https://meteo.hr/prognoze.php?section=prognoze_specp&amp;param=pomorci" target="_blank" rel="noopener">DHMZ za pomorce</a>.</p>
  </div>
</div></section>"""
page('more.html', 'Stanje mora uživo', 'Temperatura mora, vjetar i valovi u Rijeci i duž hrvatske obale uživo, s prognozom za 5 dana.', 'inner', 'more.html', mo)

# 404
nf = '<section class="page-head" style="min-height:70vh"><div class="wrap"><h1>Ovdje je samo pijesak.</h1><p>Stranica koju tražiš ne postoji ili je premještena s nove stranice kluba.</p><p><a class="btn" href="index.html">Na naslovnicu</a> <a class="btn btn--sea" href="vijesti.html">Vijesti</a></p></div></section>'
page('404.html', 'Stranica nije pronađena', 'Stranica nije pronađena.', 'inner', '', nf)
# nova vijest čija zasebna stranica (vijesti/<id>.html) još nije generirana -> otvori je preko vijest.html?id=
_p = os.path.join(SITE, '404.html'); _s = open(_p, encoding='utf-8').read()
_s = _s.replace('<meta charset="utf-8">', '<meta charset="utf-8">\n<script>(function(){var m=location.pathname.match(/^(.*\\/)vijesti\\/([^\\/]+)\\.html$/);if(m)location.replace(m[1]+"vijest.html?id="+m[2])})()</script>', 1)
open(_p, 'w', encoding='utf-8').write(_s)

# ---- preusmjeravanja sa starih adresa ----
REDIR = {'01_vijesti.html': 'vijesti.html', '02_europski_kup.html': 'natjecanja.html', '02_svjetski_kup.html': 'natjecanja.html',
         '03_ronjenje.html': 'klub.html', '04_dezurstva.html': 'clanstvo.html#dezurstva', '05_pravilnik.html': 'clanstvo.html#pravilnik',
         '06_tecajevi.html': 'tecajevi.html', '07_sport.html': 'natjecanja.html', '08_natjecateljska_sekcija.html': 'natjecanja.html',
         '09_fotografija.html': 'natjecanja.html#fotografija', '10_ekologija.html': 'ekologija.html', '11_tecaj_s_djecom.html': 'tecajevi.html#djeca',
         '12_mb_andrej.html': 'klub.html#brod', '13_foto_galerija.html': 'galerija.html', '14_povijest.html': 'klub.html#povijest',
         '15_kontakt_osobe.html': 'kontakt.html', '16_o_nama.html': 'klub.html', '17_clanarina.html': 'clanstvo.html'}
for y in ('2022-2023-2024', '2019-2020-2021', '2016-2017-2018', '2013-2014-2015', '2010-2011-2012', '2007-2008-2009'):
    REDIR[f'01_vijesti_{y}.html'] = f'vijesti.html?godina={y[:4]}'
for old, new in REDIR.items():
    open(os.path.join(SITE, old), 'w', encoding='utf-8').write(
        f'<!doctype html><html lang="hr"><head><meta charset="utf-8"><title>Premješteno</title><link rel="canonical" href="{new}"><meta http-equiv="refresh" content="0; url={new}"></head><body><p>Stranica je premještena: <a href="{new}">{new}</a></p></body></html>')
json.dump(REDIR, open(os.path.join(os.path.dirname(__file__), 'redirects.json'), 'w'))
print('ok')
