"""Build the Pages entry from the Vite bundle and the tracked offline replay archive."""
import base64
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]


def encode(data):
    return base64.b64encode(data).decode('ascii')


def render(config):
    dist = ROOT / 'frontend' / 'dist'
    index = (dist / 'index.html').read_text(encoding='utf-8')
    js = next((dist / 'assets').glob('index-*.js')).read_text(encoding='utf-8')
    css = next((dist / 'assets').glob('index-*.css')).read_text(encoding='utf-8')
    logo = 'data:image/svg+xml;base64,' + encode((dist / 'logo.svg').read_bytes())
    css = re.sub(r'/assets/[\w.-]+\.woff2', lambda m: 'data:font/woff2;base64,' +
                 encode((dist / m.group()[1:]).read_bytes()), css)
    index = re.sub(r'<script [^>]+></script>', '', index)
    index = re.sub(r'<link rel="stylesheet" [^>]+>', lambda _: '<style>'+css+'</style>', index)
    license_text = (dist / 'font-licenses.txt').read_text(encoding='utf-8')
    index = index.replace('</head>', '<script type="text/plain" id="font-license">' +
                          license_text + '</script></head>')
    index = index.replace('/logo.svg', logo)
    js = js.replace('/logo.svg', logo).replace('</script', r'<\/script')
    emergency = (ROOT / 'scripts' / 'emergency.json').read_text(encoding='ascii')
    scripts = '<script>window.tvaEmergency=' + emergency + '</script>'
    scripts += '<script>window.tvaReplays=' + config + '</script><script type="module">' + js + '</script>'
    return index.replace('</body>', scripts+'</body>')


def archive():
    # Pages serves Git blobs with LF line endings, even on Windows checkouts.
    raw = (ROOT / 'TVA Demo.html').read_bytes().replace(b'\r\n', b'\n')
    marker = b'<script>window.tvaReplays='
    start = raw.index(marker) + len(marker)
    end = raw.index(b'</script>', start)
    records = json.loads(raw[start:end])
    ranges = {}
    cursor = start
    for key, record in records.items():
        cursor = raw.index(b'[', cursor, end)
        stop = raw.index(b']', cursor, end)
        assert len(record) == 3 and json.loads(raw[cursor:stop+1]) == record
        ranges[key] = [cursor, stop]
        cursor = stop + 1
    assert len(ranges) == 160
    return records, ranges


if __name__ == '__main__':
    _, ranges = archive()
    page = render('{};window.tvaRanges=' + json.dumps(ranges))
    (ROOT / 'index.html').write_bytes(page.encode('utf-8'))
