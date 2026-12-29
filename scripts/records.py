"""Prepare the matched runs for an offline build. Reuse completed pairs."""
import gzip
import hashlib
import json
import os
from pathlib import Path
from time import monotonic
from concurrent.futures import ProcessPoolExecutor, as_completed
from backend.simulation import ROOT, simulate, network
from backend.demand import PROFILES

CACHE = Path(os.environ.get('TVA_CACHE', ROOT / '.tools' / 'replays'))


def key(profile,outage,ways,lanes):
    return f'{profile}-{int(outage)}-{ways}-{lanes}'


def path(profile,outage,ways,lanes):
    files = [network(ways, lanes), ROOT/'requirements.txt'] + [
        ROOT/'backend'/f'{name}.py' for name in ('controller','movements','simulation','demand','walkers')]
    tag = hashlib.sha256(b''.join(p.read_bytes() for p in files)).hexdigest()[:14]
    return CACHE / (key(profile,outage,ways,lanes)+'-'+tag+'.gz')


def variants():
    for outage in (False,True):
        for profile in PROFILES:
            for ways in range(4,9):
                for lanes in (3,2,4,1):
                    yield profile,outage,ways,lanes


def record(args):
    file = path(*args)
    if file.exists():
        return file.name
    profile,outage,ways,lanes = args
    data = list(simulate(profile,100,27,outage,ways,lanes))
    assert len(data)==601
    for f in data[-1]:
        assert f['turns'][0] and f['turns'][2] and sum(f['turns']) == f['passed']
    raw = json.dumps(data,separators=(',',':')).encode()
    temp = file.with_suffix('.tmp')
    temp.write_bytes(gzip.compress(raw,compresslevel=5))
    temp.replace(file)
    return file.name


def prepare():
    CACHE.mkdir(parents=True,exist_ok=True)
    start = monotonic()
    jobs = [args for args in variants() if not path(*args).exists()]
    if not jobs:
        return
    with ProcessPoolExecutor(max_workers=min(5,os.cpu_count() or 2)) as pool:
        for i,future in enumerate(as_completed([pool.submit(record,args) for args in jobs])):
            print(i+1,len(jobs),round(monotonic()-start),future.result(),flush=True)


if __name__ == '__main__':
    prepare()

