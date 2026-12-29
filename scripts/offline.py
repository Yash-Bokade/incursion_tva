"""Package all road layouts and native SUMO replays into a double-clickable local demo."""
import gzip
import json
from .records import key, variants, path, prepare
from backend.simulation import ROOT
from backend.viewer import package
from .pages import encode, render


def bundle():
    prepare()
    records = {}
    for args in variants():
        packed = path(*args).read_bytes()
        profile, outage, ways, lanes = args
        data = json.loads(gzip.decompress(packed))
        archives = [encode(package(data,profile,100,27,ways,lanes,m)) for m in (0,1)]
        records[key(*args)] = [encode(packed), *archives]
    target = ROOT / 'TVA Demo.html'
    target.write_text(render(json.dumps(records)), encoding='utf-8')
    print('Saved', target)


if __name__ == '__main__':
    bundle()

