"""Every page in pages/ can be reached by following links from the supply desk (index.html).

Templates are inputs to generated pages and dot files are local leftovers, so
neither counts. A few pages are written by report scripts in src/ and are not
kept in the repository; a link to one of those is allowed, because running its
report creates it. A page nobody can reach from the site is easy to miss, as the
eight scan-allocation experiments and the observation replay pages were.
"""
from pathlib import Path
import re

root = Path(__file__).resolve().parent.parent
pages = root / 'pages'
names = {p.name for p in pages.glob('*.html') if not p.name.startswith('.') and '.template.' not in p.name}
# Large report pages that .gitignore keeps out of the download are not part of the site,
# even when a local run has written one.
ignored = {line.strip()[len('/pages/'):] for line in (root / '.gitignore').read_text(encoding='utf8').splitlines()
           if line.strip().startswith('/pages/') and line.strip().endswith('.html')}
names -= ignored
written = {name for script in [*root.glob('src/*.py'), *root.glob('src/*.js')]
           for line in script.read_text(encoding='utf8').splitlines()
           if 'write_text' in line or 'writeFileSync' in line
           for name in re.findall(r'[A-Za-z0-9_]+\.html', line) if not name.endswith('template.html')}
links = {name: set(re.findall(r'href="([A-Za-z0-9_]+\.html)', (pages / name).read_text(encoding='utf8'))) for name in names}

broken = sorted(f'{name} -> {target}' for name, targets in links.items()
                for target in targets if target not in names | written)
assert not broken, f'links to pages that neither exist nor are written by a report: {broken}'

seen, todo = {'index.html'}, ['index.html']
while todo:
    for target in links[todo.pop()] & names - seen:
        seen.add(target)
        todo.append(target)
unreached = sorted(names - seen)
assert not unreached, f'pages not reachable from index.html: {unreached}'
print(f'PASS all {len(names)} pages are reachable from index.html; {len(written - names)} more come from reports')
