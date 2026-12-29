"""Protected turn groups for the single-junction SUMO networks in this project."""
from functools import lru_cache
from xml.etree import ElementTree as ET


def bits(mask):
    while mask:
        bit = mask & -mask
        yield bit
        mask ^= bit


def maximal_sets(allowed):
    """Enumerate maximal compatible movement sets once per layout with pivoting."""
    def visit(chosen, candidates, excluded):
        if not candidates:
            if not excluded:
                yield chosen
            return
        pivot = max(bits(candidates | excluded),
                    key=lambda b: (candidates & allowed[b]).bit_count())
        for bit in bits(candidates & ~allowed[pivot]):
            yield from visit(chosen | bit, candidates & allowed[bit], excluded & allowed[bit])
            candidates ^= bit
            excluded |= bit

    yield from visit(0, sum(allowed), 0)


class Movements:
    def __init__(self, path):
        net = ET.parse(path)
        junction = net.find('junction[@id="J"]')
        links = sorted(net.findall('connection[@tl="J"]'), key=lambda c: int(c.get('linkIndex')))
        # Junction indices and TLS indices coincide for these netconvert files.
        # Verify using the first internal lane (including split internal links).
        requests = {int(r.get('index')): int(r.get('foes'),2) for r in junction.findall('request')}
        if set(requests) != set(range(len(links))):
            raise ValueError('Missing junction requests')
        self.labels = tuple(c.get('from')[0]+c.get('to')[1] for c in links)
        self.codes = {name: 1 << i for i,name in enumerate(sorted(set(self.labels)))}
        self.roads = {}
        for name,bit in self.codes.items():
            self.roads[name[0]] = self.roads.get(name[0],0) | bit
        self.conflicts = {bit:0 for bit in self.codes.values()}
        for i,c in enumerate(links):
            _,start,lane = c.get('via').split('_')
            if int(c.get('linkIndex')) != i or int(start)+int(lane) != i:
                raise ValueError('Unsupported TLS mapping')
            a = self.codes[self.labels[i]]
            for j,d in enumerate(links):
                if i == j:
                    continue
                merge = c.get('to') == d.get('to') and c.get('toLane') == d.get('toLane')
                if (requests[i] & (1 << j)) or merge:
                    b = self.codes[self.labels[j]]
                    if a == b:
                        raise ValueError('Conflicting lanes in the same turn')
                    self.conflicts[a] |= b
                    self.conflicts[b] |= a
        for mask in self.roads.values():
            if any(self.conflicts[b] & mask for b in bits(mask)):
                raise ValueError('Unprotected single-road phase')
        all_moves = sum(self.codes.values())
        allowed = {b:all_moves & ~(b|foes) for b,foes in self.conflicts.items()}
        self.plans = tuple(maximal_sets(allowed))
        self.by_turn = {b:tuple(m for m in self.plans if m & b) for b in allowed}

    def names(self, mask):
        return [name for name,bit in self.codes.items() if mask & bit]


@lru_cache(maxsize=20)
def movements(path):
    return Movements(path)
