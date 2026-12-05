from collections import Counter
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit, unquote
import json, re, sys

class Page(HTMLParser):
    def __init__(self, body):
        super().__init__()
        self.ids=[]; self.refs=[]; self.styles=[]
        self.feed(body)
    def handle_starttag(self, tag, attrs):
        a=dict(attrs)
        if a.get('id'): self.ids.append(a['id'])
        if tag=='a' and a.get('name'): self.ids.append(a['name'])
        if tag=='link' and 'stylesheet' in (a.get('rel') or '').split(): self.styles.append(a.get('href',''))
        for k in ('src','href','data-src','poster'):
            if a.get(k): self.refs.append((tag,k,a[k]))
        for v in (a.get('srcset') or a.get('imagesrcset') or a.get('data-srcset') or '').split(','):
            if v.strip(): self.refs.append((tag,'srcset',v.strip().split()[0]))

root=Path(sys.argv[1]).resolve()
source=Path(__file__).resolve().parents[2] / 'site-source/pages.json'
names=[x['output'] for x in json.loads(source.read_text(encoding='utf8'))]
pages={name:Page((root/name).read_text(encoding='utf8')) for name in names}
broken=Counter(); anchors=Counter(); duplicate=Counter(); styles=Counter(); refs=set()
for name,page in pages.items():
    for k,n in Counter(page.ids).items():
        if n>1: duplicate[(k,n)]+=1
    for k,n in Counter(page.styles).items():
        if n>1: styles[(k,n)]+=1
    route='/'+name.removesuffix('index.html')
    for tag,k,ref in page.refs:
        try: url=urlsplit(urljoin('https://www.mm9527.top'+route,ref))
        except ValueError: continue
        if url.scheme not in ('http','https') or url.hostname not in ('www.mm9527.top','mm9527.top'): continue
        path=unquote(url.path).lstrip('/')
        if not path or path.endswith('/'): path+='index.html'
        if (root/path).is_dir(): path=path.rstrip('/')+'/index.html'
        refs.add(path)
        if not (root/path).is_file(): broken[(name,ref)]+=1
        elif url.fragment and path in pages and unquote(url.fragment) not in pages[path].ids and not url.fragment.startswith(':~:'): anchors[(name,ref)]+=1
print('pages',len(names),'distinct local paths',len(refs))
for name,group in [('missing',broken),('fragment',anchors),('duplicate id',duplicate),('duplicate css',styles)]:
 print(name,len(group))
 for k,n in group.most_common(30): print(' ',*k,n)

if any([broken,anchors,duplicate,styles]): sys.exit(1)
