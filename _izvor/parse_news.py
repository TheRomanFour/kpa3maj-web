import re,glob,json,os,html
from bs4 import BeautifulSoup
from urllib.parse import unquote
imgmap={r[0].replace('\\','/'):r[1] for r in json.load(open('/home/claude/imgmap.json')) if r[1]}
imgsize={r[1]:(r[2],r[3]) for r in json.load(open('/home/claude/imgmap.json')) if r[1]}
SRC='/home/claude/html'
files=sorted(glob.glob(SRC+'/01_vijesti*.html'))
# datum vijesti: <p><em><strong>…</strong></em></p>, a u 2007./početkom 2008. samo <p><em>dd.mm.gggg.</em></p>
DATE=re.compile(r'<p>\s*<em>\s*(?:<strong>\s*([^<]*?\d{4}\.?)\s*</strong>|(\d{1,2}\.\s*\d{1,2}\.\s*\d{4}\.?))\s*</em>\s*</p>',re.I)
def norm_img(src):
    s=unquote(src.strip().rstrip('>')).lstrip('/')
    s=re.sub(r'^https?://(www\.)?kpa3maj\.hr/','',s)
    return imgmap.get(s) or imgmap.get(s.strip())
def parse_date(d):
    m=re.findall(r'(\d{1,2})\.\s*(\d{1,2})\.\s*(\d{4})',d)
    if m: dd,mm,yy=m[-1]; return f'{yy}-{int(mm):02d}-{int(dd):02d}'
    m=re.search(r'(\d{1,2})\.\s*-\s*\d{1,2}\.\s*(\d{1,2})\.\s*(\d{4})',d)
    return None
MAP=[(r'^01_vijesti','vijesti.html'),(r'^02_','natjecanja.html'),(r'^03_','klub.html'),(r'^04_','clanstvo.html#dezurstva'),(r'^05_','clanstvo.html#pravilnik'),
 (r'^06_','tecajevi.html'),(r'^07_','natjecanja.html'),(r'^08_','natjecanja.html'),(r'^09_','natjecanja.html#fotografija'),(r'^10_','ekologija.html'),
 (r'^11_','tecajevi.html#djeca'),(r'^12_','klub.html#brod'),(r'^13','galerija.html'),(r'^14_','klub.html#povijest'),(r'^15_','kontakt.html'),(r'^16_','klub.html'),(r'^17_','clanstvo.html')]
def maphref(h):
    h=h.strip().replace('\\','/')
    h2=re.sub(r'^https?://(www\.)?kpa3maj\.hr/','',h)
    if h2!=h or not re.match(r'^[a-z]+:',h):
        h2=re.sub(r'^(\.\./)+|^/','',h2)
        h2=re.sub(r'^20\d\d/(?=docs/)','',h2) if False else h2
        for pat,new in MAP:
            if re.search(pat,h2.split('/')[-1]) and h2.endswith('.html'): return new
        return h2
    return h
def fixlinks(txt):
    return re.sub(r'<a href="([^"]+)">',lambda m:'<a href="%s"%s>'%(html.escape(maphref(html.unescape(m.group(1))),quote=True),' target="_blank" rel="noopener"' if re.match(r'^https?:',maphref(html.unescape(m.group(1)))) else ''),txt)
items=[]; seen=set()
for f in files:
    t=open(f,'rb').read().decode('cp1250','replace')
    i=t.find('id="main-text"'); j=t.find('<!-- Here is the footer',i)
    body=t[i:j if j>0 else None]
    parts=DATE.split(body)
    lastd=None
    for k in range(1,len(parts),3):
        dstr=(parts[k] or parts[k+1]).strip(); chunk=parts[k+2]
        # naslov koji završava godinom (npr. "Skupština 2011") nije datum
        if not parse_date(dstr):
            if not lastd: continue
            chunk='<p><strong>'+dstr+'</strong></p>'+chunk; dstr=lastd
        lastd=dstr
        s=BeautifulSoup(chunk,'html.parser')
        imgs=[]
        IMG=re.compile(r'\.(jpe?g|png|gif|bmp)\s*>?$',re.I)
        for tag in s.find_all(['img','a']):
            if tag.name=='img':
                pa=tag.find_parent('a')
                if pa and pa.get('href') and IMG.search(pa['href'].strip()): continue
                src=tag.get('src')
            else: src=tag.get('href')
            if src and IMG.search(src.strip()):
                n=norm_img(src)
                if n and n not in imgs: imgs.append(n)
        for im in s.find_all('img'): im.decompose()
        # title
        title=''
        ps=[p for p in s.find_all('p')]
        for p in ps:
            st=p.find('strong')
            txt=p.get_text(' ',strip=True)
            if st and txt and txt==st.get_text(' ',strip=True):
                title=txt; p.decompose(); break
        # body paragraphs
        out=[]
        for p in s.find_all('p'):
            for a in p.find_all('a'):
                h=(a.get('href') or '').strip()
                if not a.get_text(strip=True) or re.search(r'\.(jpe?g|png|gif|bmp)$',h,re.I): a.unwrap(); continue
            txt=p.decode_contents()
            txt=re.sub(r'</?(span|font|div|br/?)[^>]*>',' ',txt)
            txt=re.sub(r'<a\s+[^>]*href="([^"]+)"[^>]*>',lambda m:'<a href="%s">'%m.group(1).strip(),txt)
            txt=re.sub(r'<(?!/?(a|strong|em|b|i)\b)[^>]+>','',txt)
            txt=re.sub(r'\s+',' ',txt).strip()
            txt=re.sub(r'(</a>)+$','',txt).strip() if txt.count('<a')<txt.count('</a>') else txt
            if txt.count('</a>')>txt.count('<a '): txt=txt.replace('</a>','',txt.count('</a>')-txt.count('<a '))
            txt=fixlinks(txt)
            if BeautifulSoup(txt,'html.parser').get_text(strip=True) and (not out or out[-1]!=txt) and txt not in out: out.append(txt)
        if not title and out:
            title=BeautifulSoup(out[0],'html.parser').get_text(strip=True)[:80]
        iso=parse_date(dstr)
        if not iso: continue
        if not title and not out and not imgs: continue
        if not title: title='Vijest'
        key=(iso,title,tuple(out),tuple(imgs))  # ista vijest samo ako je i sadržaj isti
        if key in seen: continue
        seen.add(key)
        slug=iso+'-'+re.sub(r'[^a-z0-9]+','-',title.lower().translate(str.maketrans('čćžšđ','cczsd')))[:50].strip('-')
        items.append(dict(id=slug,date=iso,dateLabel=dstr,title=title,body=out,images=imgs))
items.sort(key=lambda x:x['date'],reverse=True)
# image sizes
for it in items: it['images']=[[n,*imgsize[n]] for n in it['images']]
os.makedirs('/home/claude/site/data',exist_ok=True)
json.dump(items,open('/home/claude/site/data/vijesti.json','w'),ensure_ascii=False,indent=0)
used={n for it in items for n,*_ in it['images']}
print(len(items),'vijesti;', len(used),'slika iskoristeno od',len(imgmap))
from collections import Counter; print(Counter(i['date'][:4] for i in items))
for it in items[:3]+items[-2:]: print(json.dumps(it,ensure_ascii=False)[:600])
print([i['title'] for i in items if not i['images'] and len(i['body'])==0][:20])
