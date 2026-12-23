"""Generate a single arrival schedule shared by both simulations."""
import random
from xml.etree import ElementTree as ET

# Directional demand samples at north, east, south and west, and pedestrian requests/hour.
PROFILES = {
    'office': ((1050, 520, 870, 480), 160),
    'school': ((450, 800, 730, 390), 520),
    'market': ((400, 950, 490, 1030), 300),
    'weekend': ((525, 540, 580, 610), 200),
}
# Length, width, demand weight and illustrative load factor.
TYPES = {
    'motorcycle': (2.1, 0.8, 34, 0.5),
    'auto': (2.9, 1.45, 18, 0.8),
    'car': (4.3, 1.8, 42, 1.0),
    'bus': (10.5, 2.5, 6, 2.5)
}
DURATION = 600
ROADS = 'ABCDEFGH'


def make_demand(path, profile, intensity, seed, ways=4):
    rng = random.Random(seed)
    rates, walkers = PROFILES[profile]
    names = ROADS[:ways]
    root = ET.Element('routes')
    for kind, (length, width, _, _) in TYPES.items():
        ET.SubElement(root, 'vType', id=kind, length=str(length), width=str(width),
                      vClass='passenger' if kind in ('auto', 'car') else kind,
                      minGap='1.2', minGapLat='0.3', maxSpeed='11.11',
                      latAlignment='left' if kind == 'motorcycle' else 'center',
                      color={'car':'0.1,0.5,0.95','bus':'0.94,0.26,0.1','auto':'1,0.78,0',
                             'motorcycle':'0.22,0.8,0.54'}[kind])
    for d in names:
        for dest in names:
            if d != dest:
                ET.SubElement(root,'route',id=d+dest,edges=f'{d}J J{dest}')
    weights = [4 if abs(2*k-ways)<=1 else 2 for k in range(1,ways)]
    flows = []
    for i in range(ways):
        quadrant, f = divmod(4*i/ways, 1)
        flows.append((rates[int(quadrant)]*(1-f)+rates[(int(quadrant)+1)%4]*f)*4/ways)
    people, ids = set(), {}
    for t in range(DURATION):
        if rng.random() < walkers / 3600:
            people.add(t)
        for i, rate in enumerate(flows):
            if rng.random() < rate * intensity / 360000:
                kind = rng.choices(list(TYPES), [v[2] for v in TYPES.values()])[0]
                offset = rng.choices(range(1,ways),weights)[0]
                d, dest = names[i], names[(i+offset)%ways]
                key = str(len(ids))
                ids[key] = (d, kind, dest)
                ET.SubElement(root, 'vehicle', id=key, type=kind, route=d+dest,
                              depart=str(t), departLane='best', departSpeed='max')
    ET.ElementTree(root).write(path)
    return people, ids
