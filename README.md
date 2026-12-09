# KPA „3. maj” Rijeka – nova web stranica

Statična stranica bez build koraka (HTML, CSS, JS) s malim PHP dijelom za uređivanje vijesti.
Isti kod radi na **GitHub Pages** (za testiranje) i na **Plus Hostingu** (Plesk, Windows/IIS), gdje je i sadašnja stranica.

## Što je gdje

| Mapa / datoteka | Sadržaj |
|---|---|
| `index.html`, `klub.html`, `tecajevi.html`, `natjecanja.html`, `ekologija.html`, `galerija.html`, `clanstvo.html`, `kontakt.html` | Stranice |
| `vijesti.html`, `vijest.html` | Popis vijesti s pretragom i filtrom po godini, te jedna vijest s galerijom |
| `data/vijesti.json` | **Sve vijesti** (341 vijest od 2007. do 2025.) |
| `data/vrste.json` | Vrste događanja (Eko akcije, Tečajevi, Natjecanja…); nove se dodaju iz admina |
| `data/galerija.json` | Stari albumi iz Foto galerije |
| `media/` | Fotografije u WebP formatu (`*.webp` velika, `*-t.webp` sličica) |
| `docs/` | PDF i Word dokumenti na koje vijesti linkaju |
| `admin/` | Sučelje za urednike: prijava, „+ Nova vijest”, upload fotografija |
| `api/` | PHP za admin (radi samo na serveru s PHP-om) |
| `01_vijesti.html`, `16_o_nama.html` … | Preusmjeravanja sa starih adresa, da stari linkovi i Google i dalje rade |
| `_izvor/` | Skripte kojima su stranice generirane (nisu potrebne na serveru) |

## Dodavanje vijesti

Na adresi `/admin/` prijava → narančasti gumb **Nova vijest** → naslov, **kada se dogodilo** (unaprijed je današnji datum), **vrsta** (iz izbornika; za fešte, obavijesti, skupštine i slično „Klupski život”, a može se dodati i „+ Nova vrsta…”), tekst, fotografije (povuci ih ili odaberi; same se smanje) → **Objavi**.

Vrsta određuje gdje se vijest prikazuje u filtrima na stranicama Vijesti i Galerija (npr. `vijesti.html?vrsta=eko&godina=2025`).

- Na **Plus Hostingu** vijest se odmah sprema u `data/vijesti.json`, a fotografije u `media/uploads/GODINA/`.
- Na **GitHub Pages** admin sprema **izravno u ovaj repozitorij** (svako spremanje je jedan commit). Za prijavu treba GitHub token:
  1. https://github.com/settings/personal-access-tokens/new
  2. *Repository access*: **Only select repositories** → **kpa3maj-web**
  3. *Permissions → Contents*: **Read and write**
  4. **Generate token** i zalijepi ga u polje „GitHub token” na `/admin/`.
  Drugi urednici trebaju svoj GitHub račun dodan kao *collaborator* repozitorija (Settings → Collaborators) i svoj token.
  Postavke repozitorija su u `data/admin.json`. Gumb „Samo isprobaj” na prijavi otvara demo bez spremanja.

## AI pomoćnik za pisanje (✨ Složi tekst)

U formi za vijest napiši par riječi (tko, što, gdje), dodaj fotografije i klikni **✨ Složi tekst**: Google Gemini složi naslov, 2–4 odlomka i predloži vrstu. Upute modelu zabranjuju izmišljanje imena, brojki i rezultata; tekst uvijek pregledaj prije objave. „Vrati moj tekst” poništava prijedlog.

- Besplatni ključ: https://aistudio.google.com/apikey → Create API key.
- **GitHub / demo:** ključ se upisuje u adminu i sprema samo u preglednik tog urednika.
- **Plus Hosting:** ključ se jednom upiše u adminu i sprema na server (`api/config.local.php`), pa ga urednici ne trebaju. Zahtjevi idu preko `api/ai.php`.
- Upute o stilu kluba šalju se automatski uz svaki zahtjev (urednik ih ne vidi): `data/ai-upute.json`. Uz njih idu i 3 dosadašnje objave iste vrste kao uzor stila.
- Model i rezervni model su u `data/admin.json` (`ai.model`, `ai.rezerva`); ako je glavni preopterećen ili je dnevna kvota potrošena, koristi se rezervni.

## Stanje mora i temperatura ispred kluba

- **Temperatura zraka i mora: DHMZ mjerenja** (meteo.hr – zrak postaja Rijeka, more postaja Opatija). GitHub Action `.github/workflows/dhmz.yml` svakih 30 minuta preuzme `hrvatska_n.xml` i `more_n.xml` i spremi `dhmz.json` u granu **podaci**; stranica ga čita s raw.githubusercontent.com. Ručno pokretanje: Actions → DHMZ podaci → Run workflow.
- **Cloudflare Worker** (`_izvor/cloudflare-worker-dhmz.js`) je glavni izvor DHMZ podataka: dohvaća ih kad netko otvori stranicu (pamti 10 min). Njegova adresa je `DHMZ_WORKER` na vrhu `assets/js/more.js`. GitHub Action je samo rezerva – GitHub zakazane poslove pokreće nepouzdano.
- Vjetar, valovi, prognoza i mjesta bez DHMZ postaje: **Open-Meteo** (besplatno, bez ključa). Ako DHMZ nije dostupan, i temperature dolaze odande.
- Temperatura mora: DHMZ Opatija (najbliža postaja), inače model. Mjerenje ispred kluba prikazuje se zasebno („Klub” / „Ispred kluba”) dok nije starije od 3 dana, i tada se koristi i za profil po dubini.
- Temperatura po dubini uz dubinomjer i na stranici More je **procjena**: površina s interneta + sezonski profil Riječkog zaljeva (`assets/js/more.js`).
- U adminu gumb **Temperatura ispred kluba**: upiše se izmjereno (površina i bilo koje dubine). Uz svako polje vidi se što stranica procjenjuje i razlika. Mjerenja se spremaju u `data/mjerenja.json`.
- Ako postoji mjerenje **mlađe od 3 dana**, stranica ga koristi umjesto procjene (između dubina računa linearno); inače se sama vraća na podatke s interneta.

## Način rada admina

`data/admin.json` → `"nacin"`: `auto` (zadano: PHP ako postoji, inače GitHub), `server`, `github` ili `demo`. Pri prijenosu na Plus Hosting ne treba ništa mijenjati – `auto` sam prepozna PHP i prikaže običnu prijavu korisničkim imenom i lozinkom.

## Sigurnosne kopije – kako vijesti ne možemo izgubiti

1. **Git povijest** (GitHub): svaka objava, izmjena i brisanje je zaseban commit s imenom urednika. Svako ranije stanje može se vratiti (History na `data/vijesti.json` ili `git revert`).
2. **Dnevne kopije** u `data/arhiva/vijesti-GGGG-MM-DD.json`: stanje prije prve promjene u danu. Rade i na GitHubu i na Plus Hostingu.
3. **Zadnja verzija** na Plus Hostingu: `data/vijesti.backup.json` prije svakog spremanja.
4. **Gumb „Preuzmi kopiju”** u adminu: skine sve vijesti i vrste u jednu datoteku na računalo. Preporuka: jednom mjesečno spremiti na Drive.

Za vraćanje iz dnevne kopije: kopiraj željenu datoteku iz `data/arhiva/` preko `data/vijesti.json`.

## Prebacivanje na Plus Hosting (kad dobijete pristup)

1. U Plesku za domenu kpa3maj.hr provjeri da je uključen **PHP 8.x** (Hosting Settings → PHP support).
2. Napravi sigurnosnu kopiju stare stranice (preuzmi `httpdocs` kao ZIP).
3. Prenesi sve datoteke iz ovog repozitorija u `httpdocs` (File Manager → Upload ZIP → Extract, ili FTP). Mapu `_izvor` ne treba.
4. Daj pravo pisanja (Write) korisniku IIS-a / PHP-a na mape **`data`** (vijesti i vrste), **`media/uploads`** i **`api`** (File Manager → Change Permissions).
5. Otvori `https://www.kpa3maj.hr/admin/`. Prvi put stranica traži da **postaviš korisničko ime i lozinku** za urednike (spremaju se u `api/config.local.php`, koja se nikad ne šalje na GitHub). Napravi to odmah nakon prijenosa.
6. **E-mail se ne dira.** Pošta @kpa3maj.hr ostaje kako jest jer se ne mijenjaju DNS ni MX zapisi.

## Promjena teksta na stranicama

Tekstovi stranica su obični HTML i mogu se mijenjati izravno. Skripta `_izvor/gen.py` sve ih može ponovno generirati iz jednog mjesta (`python3 gen.py`).

## Tehnički detalji

- Fontovi: Bricolage Grotesque (naslovi) i Atkinson Hyperlegible (tekst), Google Fonts.
- Tamna tema prati postavku uređaja i može se ručno promijeniti; izbor se pamti.
- Animacije se isključuju ako korisnik u sustavu ima uključeno smanjeno kretanje.
- `web.config` postavlja MIME tipove za `.webp`/`.json`, stranicu 404 i zaštitu `api/config.local.php` na IIS-u.

## Stranice vijesti, Google i dijeljenje
- Svaka vijest ima svoju stranicu `vijesti/<id>.html` s naslovom, opisom, slikom i tekstom (za Facebook/WhatsApp preglede i Google). Stvara ih GitHub Action **Stranice vijesti** (`.github/workflows/vijesti.yml`) nakon svake promjene `data/vijesti.json`, zajedno sa `sitemap.xml` i `robots.txt`. Ne uređivati ručno.
- Isti Action dijeli vijesti po godinama u `data/v/<godina>.json` uz sažetak `data/v/godine.json`; stranice dohvaćaju samo godine koje prikazuju (naslovnica 1–2 godine, popis i galerija po potrebi, pretraga sve). Izvor ostaje `data/vijesti.json` (njega uređuje admin); na Plus Hostingu podjelu radi PHP (`split_news` u `api/_lib.php`).
- Dok nova vijest još nema stranicu (prvu minutu), `404.html` preusmjeri na `vijest.html?id=…`.
- Javna adresa stranice je u `data/admin.json` → `"adresa"`. **Pri prelasku na kpa3maj.hr promijeniti je** (i pokrenuti `python3 _izvor/gen.py` te Action ili `python3 .github/scripts/vijesti.py .`).
- Fontovi (Bricolage Grotesque, Atkinson Hyperlegible, licenca OFL) su u `assets/fonts` – stranica ne učitava ništa s Google servera.
