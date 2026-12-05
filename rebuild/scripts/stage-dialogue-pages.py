"""Stage checked blog output into a clean Pages checkout without publishing the preview pack."""
import argparse
import json
import re
import shutil
import subprocess
from pathlib import Path

def git(root, *args):
    return subprocess.check_output(['git', '-C', str(root), *args], text=True).strip()

def stage(built, target, revision):
    def copy(relative):
        src = built / relative
        dst = target / (relative[:-4]+'.js' if relative.endswith('.mjs') else relative)
        if not src.is_file() or not src.resolve().is_relative_to(built):
            raise ValueError(f'Missing or invalid build output: {relative}')
        if not dst.resolve().is_relative_to(target):
            raise ValueError(f'Outside Pages checkout: {relative}')
        dst.parent.mkdir(parents=True, exist_ok=True)
        if relative.endswith(('.mjs','.html')):
            text = src.read_text(encoding='utf8')
            # Publish modules with the broadly supported .js MIME type, retaining type=module.
            text = re.sub(r'((?:/ginka/|\./)[a-z-]+)\.mjs(?=[?"\x27])',r'\1.js',text)
            dst.write_text(text, encoding='utf8', newline='\n')
        else:
            shutil.copyfile(src, dst)

    if git(target, 'status', '--porcelain'):
        raise ValueError('Pages staging checkout must be clean')
    if not re.fullmatch(r'[a-f0-9]{40}', revision):
        raise ValueError('Expected the verified source commit')
    if (target / 'CNAME').read_text().strip() != 'www.mm9527.top':
        raise ValueError('Unrecognized Pages target')
    pages = json.loads((target / 'site-source/pages.json').read_text(encoding='utf8'))
    html = {row['output'] for row in pages}
    old_index = json.loads((target / 'article-index.json').read_text(encoding='utf8'))
    new_index = json.loads((built / 'article-index.json').read_text(encoding='utf8'))
    if {row['url'] for row in old_index} != {row['url'] for row in new_index}:
        raise ValueError('Article URL set changed')
    for rel in sorted(html):
        old = (target / rel).read_text(encoding='utf8')
        new = (built / rel).read_text(encoding='utf8')
        pattern = r'<script[^>]*data-name="giscus"[^>]*>(.*?)</script>'
        conf = re.search(pattern, old, re.S), re.search(pattern, new, re.S)
        if conf[0] and (not conf[1] or json.loads(conf[0][1]) != json.loads(conf[1][1])):
            raise ValueError(f'Giscus configuration changed: {rel}')
        if re.search(r'(?:href|src)="/ginka/(?:index\.html)?["#?]', new):
            raise ValueError(f'Unexpected developer-preview link: {rel}')
    widget = {'mascot.css', 'mascot.mjs', 'scene.mjs', 'sidebar-edge.mjs',
              'period.mjs', 'preference.mjs', 'music-surface.mjs'}
    public_dresses = {'child': ('d1', 'd2', 'd3', 'd4'), 'adult': ('d1', 'd2')}
    profiles = {'ginka/mascot.json': ('child', 'd1')}
    profiles.update({f'ginka/portraits/{form}-main-{dress}.json': (form, dress)
                     for form, dresses in public_dresses.items() for dress in dresses})
    voices_by_form = {form: set() for form in public_dresses}
    downloads = set()
    for rel, (form, dress) in profiles.items():
        data = json.loads((built / rel).read_text(encoding='utf8'))
        if data['profile'] != {'form': form, 'period': 'main', 'dress': dress}:
            raise ValueError(f'Profile is not in the public widget wardrobe: {rel}')
        data['wardrobe'] = [item for item in data['wardrobe'] if item['dress'] in public_dresses[form]]
        for shown in [data['idle'], *(line['visual'] for line in data['lines'])]:
            if shown.get('form') != form or shown.get('dress') != dress:
                raise ValueError(f'Mismatched pose in public profile: {rel}')
        for layer in data['layers'].values():
            resource = layer['url']
            if not re.fullmatch(r'art/[a-z0-9-]+\.png', resource):
                raise ValueError('Unexpected layer reference')
            downloads.add(resource)
            layer.pop('blob', None)
        for line in data['lines']:
            resource = line['voice']
            if not re.fullmatch(r'voice/clip-\d+\.ogg', resource):
                raise ValueError('Unexpected audio reference')
            downloads.add(resource)
            voices_by_form[form].add(resource)
        p = target / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')), encoding='utf8', newline='\n')
    if voices_by_form['child'] & voices_by_form['adult']:
        raise ValueError('A published voice clip was assigned to both character forms')
    backdrops = {f'ginka/backdrops/{name}-{width}.webp' for name, large in
                 [('archive-ferry',1600),('category-waterfall',1600),('tag-windchime',1280),
                  ('links-town',1600),('about-summer',1280)] for width in (960,large)}
    for rel in sorted(html | {'js/ginka-music.js', 'article-index.json', 'search.xml',
                      'css/ginka-runtime.css', 'css/ginka-custom.css', 'css/main.css'} |
                      {f'ginka/{name}' for name in widget} | backdrops |
                      {f'ginka-pack/{resource}' for resource in downloads}):
        copy(rel)
    version = json.loads((built / 'site-version.json').read_text(encoding='utf8'))
    version.update(version=revision[:16], source=revision)
    (target / 'site-version.json').write_text(json.dumps(version)+'\n', encoding='utf8', newline='\n')
    print(f'Staged {len(html)} existing pages, {len(downloads)} widget-only media files and {len(backdrops)} backdrop sizes.')
    print('No developer preview, full manifest, private source or new article paths staged.')

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('built',type=Path)
    parser.add_argument('target',type=Path)
    parser.add_argument('revision')
    args=parser.parse_args()
    stage(args.built.resolve(strict=True),args.target.resolve(strict=True),args.revision)
