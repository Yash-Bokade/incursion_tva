"""Package all road layouts and native SUMO replays into a double-clickable local demo."""
import base64
import gzip

import json
import re


from .records import key, variants, path, prepare
from backend.simulation import ROOT
from backend.viewer import package


def encode(data):
    return base64.b64encode(data).decode('ascii')


def bundle():
    dist = ROOT / 'frontend' / 'dist'
    index = (dist / 'index.html').read_text(encoding='utf-8')
    js = next((dist / 'assets').glob('index-*.js')).read_text(encoding='utf-8')
    css = next((dist / 'assets').glob('index-*.css')).read_text(encoding='utf-8')
    logo = 'data:image/svg+xml;base64,' + encode((dist / 'logo.svg').read_bytes())
    css = re.sub(r'/assets/[\w.-]+\.woff2', lambda m: 'data:font/woff2;base64,' +
                 encode((dist / m.group()[1:]).read_bytes()), css)
    prepare()
    records = {}
    for args in variants():
        packed = path(*args).read_bytes()
        profile, outage, ways, lanes = args
        data = json.loads(gzip.decompress(packed))
        archives = [encode(package(data,profile,100,27,ways,lanes,m)) for m in (0,1)]
        records[key(*args)] = [encode(packed), *archives]
    index = re.sub(r'<script [^>]+></script>', '', index)
    index = re.sub(r'<link rel="stylesheet" [^>]+>', lambda _: '<style>'+css+'</style>', index)
    index = index.replace('/logo.svg', logo)
    js = js.replace('/logo.svg', logo).replace('</script', r'<\/script')
    scripts = '<script>window.tvaReplays=' + json.dumps(records) + '</script><script type="module">' + js + '</script>'
    target = ROOT / 'TVA Demo.html'
    target.write_text(index.replace('</body>', scripts+'</body>'), encoding='utf-8')
    print('Saved', target)


if __name__ == '__main__':
    bundle()

