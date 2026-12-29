"""Record the default emergency run for the static dashboard and standalone demo."""
import gzip
import json
from backend.simulation import simulate
from backend.viewer import package
from .pages import ROOT, encode


def record():
    args = ('office', 100, 27, False, 4, 3)
    frames = list(simulate(*args, emergency=True))
    assert len(frames) == 601
    for mode in (0, 1):
        seen = {v[0] for pair in frames for v in pair[mode]['vehicles']
                if v[2] in ('ambulance', 'fire')}
        assert len(seen) == 3
        assert any(f[mode]['decision'] and f[mode]['decision']['emergency']
                   for f in frames) == (mode == 0)
    payload = gzip.compress(json.dumps(frames, separators=(',', ':')).encode(), mtime=0)
    exports = [encode(package(frames, 'office', 100, 27, 4, 3, mode, emergency=True))
               for mode in (0, 1)]
    target = ROOT / 'scripts' / 'emergency.json'
    target.write_text(json.dumps([encode(payload), *exports]), encoding='ascii')
    print('Saved', target, 'final metrics', [f['metrics'] for f in frames[-1]])


if __name__ == '__main__':
    record()
