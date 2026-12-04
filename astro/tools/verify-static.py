"""Probe the generated artifact over HTTP without Astro's preview route rewrites."""
import contextlib
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
import threading
from urllib.error import HTTPError
from urllib.parse import quote, unquote, urlsplit
from urllib.request import urlopen
from xml.etree import ElementTree

DIST = Path('dist').resolve()
SITEMAP = '{http://www.sitemaps.org/schemas/sitemap/0.9}'
ATOM = '{http://www.w3.org/2005/Atom}'
site_url = json.loads(Path('config/site.json').read_text(encoding='utf-8'))['url']
legacy = json.loads(Path('config/legacy-routes.json').read_text(encoding='utf-8'))


class StaticOnly(SimpleHTTPRequestHandler):
    def log_message(self, *_args):
        pass

    def list_directory(self, _path):
        self.send_error(404)
        return None

    def send_error(self, code, message=None, explain=None):
        if code != 404:
            return super().send_error(code, message, explain)
        # Mirror hosts serving a custom error document with an actual 404 status.
        body = (DIST / '404.html').read_bytes()
        self.send_response(404)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        if self.command != 'HEAD':
            self.wfile.write(body)


with ThreadingHTTPServer(('127.0.0.1', 0), partial(StaticOnly, directory=DIST)) as server:
    thread = threading.Thread(target=server.serve_forever)
    thread.start()
    base = f'http://127.0.0.1:{server.server_port}'

    def get(path, expected=200):
        try:
            response = urlopen(base + path, timeout=3)
        except HTTPError as error:
            response = error
        with contextlib.closing(response):
            assert response.status == expected, (path, response.status, expected)
            return response.read()

    try:
        sitemap = ElementTree.fromstring(get('/sitemap.xml'))
        sitemap_urls = {n.text for n in sitemap.findall(f'{SITEMAP}url/{SITEMAP}loc')}
        assert len(sitemap_urls) == len(list(sitemap)), 'Duplicate sitemap URLs'
        for route in ['', 'articles/', 'gallery/', 'about/', 'links/', *legacy]:
            path = '/' + quote(route, safe="/!'()*")
            canonical = '<link rel="canonical" href="' + site_url + path + '">'
            html = get(path).decode()
            assert canonical in html, (path, 'Canonical mismatch')
            assert site_url + path in sitemap_urls, (path, 'Missing sitemap URL')
            assert 'href="/atom.xml"' in html
        # Old generated index.html links and an already percent-escaped article path are real files.
        path = '/2025/12/23/%5BminiVN%5D%20Crackme/'
        assert get(path+'index.html') == get(path)
        assert '<h1' in get('/archives').decode()
        error = get('/not-a-ginka-page/', 404)
        assert b'name="robots" content="noindex"' in error
        assert b'rel="canonical"' not in error
        assert b'action="/search/"' in error
        assert b'href="/archives/"' in error
        for private in ['/__editorial_private__/', '/__editorial_portrait__/', '/site-source/']:
            get(private, 404)

        assert not list(Path('dist/covers').glob('shore-*.webp')), 'Generated art in the build'
        selected_art = {
            'ginka-title.webp', 'ginka-title-small.webp',
            'ginka-island-night.webp', 'ginka-island-night-small.webp',
            'ginka-island-day.webp', 'ginka-island-day-small.webp',
            'ginka-torii-day.webp', 'ginka-torii-day-small.webp',
            'ginka-torii-night.webp', 'ginka-torii-night-small.webp',
            'ginka-system.webp', 'ginka-sound.webp',
            'ginka-portrait-day.webp', 'ginka-portrait-night.webp', 'ginka-backlog.webp',
        }
        assert {p.name for p in Path('dist/covers').glob('ginka-*')} == selected_art
        for filename in selected_art:
            image = get('/covers/' + filename)
            assert image[:4] == b'RIFF' and image[8:12] == b'WEBP'
            assert image == Path('src/art', filename).read_bytes()

        atom = ElementTree.fromstring(get('/atom.xml'))
        atom_entries = atom.findall(f'{ATOM}entry')
        atom_links = {entry.find(f'{ATOM}link').attrib['href'] for entry in atom_entries}
        atom_ids = {entry.find(f'{ATOM}id').text for entry in atom_entries}
        assert site_url + '/2025/12/23/[miniVN]%20Crackme/' in atom_ids, 'Changed historical Atom identity'
        assert all(entry.find(f'{ATOM}published').text and entry.find(f'{ATOM}updated').text for entry in atom_entries)
        rss_links = {entry.find('link').text for entry in ElementTree.fromstring(get('/rss.xml')).findall('./channel/item')}
        baidu = ElementTree.fromstring(get('/baidusitemap.xml'))
        baidu_links = {entry.text for entry in baidu.findall(f'{SITEMAP}url/{SITEMAP}loc')}
        historical_posts = {route for route in legacy if route[:4].isdigit()}
        assert len(atom_links) == len(atom_entries) == len(atom_ids)
        assert atom_links == rss_links == baidu_links <= sitemap_urls
        assert historical_posts <= {unquote(urlsplit(url).path.lstrip('/')) for url in atom_links}
        for path in ('sitemap.xml', 'baidusitemap.xml'):
            assert ('Sitemap: '+site_url+'/'+path).encode() in get('/robots.txt')
        assert get('/CNAME').decode().strip() == urlsplit(site_url).hostname
        assert get('/.nojekyll') == b''
        worker = get('/sw.js')
        assert worker == Path('src/compat/retire-sw.js').read_bytes()
        assert b"addEventListener('fetch'" not in worker
        assert b'serviceWorker.register(' not in get('/')
        print(f'Static HTTP verified {len(legacy)} legacy routes, {len(atom_links)} feed entries, sitemaps, 404 and private route exclusions.')
    finally:
        server.shutdown()
        thread.join()
