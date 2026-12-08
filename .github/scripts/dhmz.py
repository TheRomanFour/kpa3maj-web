"""Preuzima DHMZ mjerenja (zrak i more) i sprema ih kao dhmz.json.
Izvori: https://vrijeme.hr/hrvatska_n.xml i https://vrijeme.hr/more_n.xml (DHMZ – meteo.hr)."""
import json, sys, urllib.request, xml.etree.ElementTree as ET
from datetime import datetime, timezone

UA = {'User-Agent': 'kpa3maj-web (Klub podvodnih aktivnosti 3. maj Rijeka; https://github.com/TheRomanFour/kpa3maj-web)'}

def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=30) as r:
        return ET.fromstring(r.read())

def num(s):
    try: return float(str(s).strip().replace(',', '.'))
    except (TypeError, ValueError): return None

def txt(el, tag):
    x = el.find(tag)
    return x.text.strip() if x is not None and x.text else None

def zrak():
    root = get('https://vrijeme.hr/hrvatska_n.xml')
    dt = root.find('DatumTermin')
    out = {'datum': txt(dt, 'Datum'), 'termin': txt(dt, 'Termin'), 'postaje': {}}
    for g in root.findall('Grad'):
        ime = txt(g, 'GradIme'); p = g.find('Podatci')
        if not ime or p is None: continue
        out['postaje'][ime] = {
            'lat': num(txt(g, 'Lat')), 'lon': num(txt(g, 'Lon')),
            't': num(txt(p, 'Temp')), 'vlaga': num(txt(p, 'Vlaga')), 'tlak': num(txt(p, 'Tlak')),
            'vjetar_smjer': txt(p, 'VjetarSmjer'), 'vjetar_ms': num(txt(p, 'VjetarBrzina')), 'vrijeme': txt(p, 'Vrijeme'),
        }
    return out

def more():
    root = get('https://vrijeme.hr/more_n.xml')
    out = {'datum': txt(root, 'Datum'), 'termini': [], 'postaje': {}}
    for i, pod in enumerate(root.findall('Podatci')):
        post = pod.find('Postaja'); vals = [t.text.strip() if t.text else '' for t in pod.findall('Termin')]
        if i == 0: out['termini'] = vals; continue
        ime = (post.text or '').strip().rstrip('*').strip()
        mj = [{'h': h, 't': num(v)} for h, v in zip(out['termini'], vals) if num(v) is not None]
        out['postaje'][ime] = {'autom': post.get('autom') == '1', 'mjerenja': mj}
    return out

data = {'dohvaceno': datetime.now(timezone.utc).isoformat(timespec='seconds'), 'izvor': 'DHMZ – meteo.hr'}
for k, fn in (('zrak', zrak), ('more', more)):
    try: data[k] = fn()
    except Exception as e: print(f'{k}: {e}', file=sys.stderr); data[k] = None
if not data['zrak'] and not data['more']: sys.exit('DHMZ nije dostupan')
json.dump(data, open(sys.argv[1] if len(sys.argv) > 1 else 'dhmz.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('ok', data['zrak'] and data['zrak']['termin'], data['more'] and len(data['more']['postaje']))
