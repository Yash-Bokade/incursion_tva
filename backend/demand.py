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
    'bus': (10.5, 2.5, 6, 2.5),
    'ambulance': (5.6, 2.1, 0, 3.0),
    'fire': (8.8, 2.45, 0, 4.0),
}
REGULAR_TYPES = ('motorcycle', 'auto', 'car', 'bus')
EMERGENCY_TYPES = ('ambulance', 'fire')
MIXES = {
    'balanced': (34, 18, 42, 6),
    'two_wheeler': (55, 22, 19, 4),
    'freight': (22, 16, 42, 20),
}
# Per-second (idle_ml, move_ml, idle_co2_g, move_co2_g) estimates by vehicle class.
EMISSIONS = {
    'motorcycle': (0.14, 0.38, 0.32, 0.88),
    'auto': (0.24, 0.62, 0.56, 1.45),
    'car': (0.35, 1.15, 0.82, 2.68),
    'bus': (0.95, 3.40, 2.50, 8.90),
    'ambulance': (0.45, 1.45, 1.08, 3.48),
    'fire': (1.05, 3.60, 2.75, 9.45),
}
DURATION = 600
ROADS = 'ABCDEFGH'
COLORS = {
    'car': '0.1,0.5,0.95',
    'bus': '0.94,0.26,0.1',
    'auto': '1,0.78,0',
    'motorcycle': '0.22,0.8,0.54',
    'ambulance': '1,1,1',
    'fire': '0.9,0.12,0.12',
}


def make_demand(path, profile, intensity, seed, ways=4, mix='balanced', emergency=False, corridor=False):
    rng = random.Random(seed)
    rates, walkers = PROFILES[profile]
    names = ROADS[:ways]
    mix_weights = MIXES[mix]
    root = ET.Element('routes')
    active_types = REGULAR_TYPES + (EMERGENCY_TYPES if emergency else ())
    for kind in active_types:
        length, width, _, _ = TYPES[kind]
        is_emg = kind in EMERGENCY_TYPES
        vclass = 'emergency' if is_emg else ('passenger' if kind in ('auto', 'car') else kind)
        attrs = dict(
            id=kind, length=str(length), width=str(width), vClass=vclass,
            minGap='1.2', minGapLat='0.3', maxSpeed='15.0' if is_emg else '11.11',
            latAlignment='left' if kind == 'motorcycle' else 'center',
            color=COLORS[kind],
        )
        if is_emg:
            attrs['speedFactor'] = '1.25'
            attrs['guiShape'] = 'emergency'
        ET.SubElement(root, 'vType', **attrs)
    for d in names:
        for dest in names:
            if d != dest:
                ET.SubElement(root, 'route', id=d+dest, edges=f'{d}J J{dest}')
    weights = [4 if abs(2*k-ways) <= 1 else 2 for k in range(1, ways)]
    flows = []
    for i in range(ways):
        quadrant, f = divmod(4*i/ways, 1)
        flows.append((rates[int(quadrant)]*(1-f)+rates[(int(quadrant)+1)%4]*f)*4/ways)
    arterials = {0, ways // 2} if ways % 2 == 0 else {0, 1}
    emergency_schedule = {}
    if emergency:
        # Deterministic ambulance & fire truck dispatches across approaches.
        emergency_schedule = {
            132: (min(1, ways - 1), 'ambulance'),
            278: (min(2, ways - 1), 'fire'),
            438: (0, 'ambulance'),
        }
    people, ids = set(), {}
    for t in range(DURATION):
        if rng.random() < walkers / 3600:
            people.add(t)
        if t in emergency_schedule:
            arm_idx, ekind = emergency_schedule[t]
            d = names[arm_idx]
            offset = ways // 2 if ways % 2 == 0 else 1
            dest = names[(arm_idx + offset) % ways]
            key = str(len(ids))
            ids[key] = (d, ekind, dest)
            ET.SubElement(root, 'vehicle', id=key, type=ekind, route=d+dest,
                          depart=str(t), departLane='best', departSpeed='max')
        for i, rate in enumerate(flows):
            wave = 1.0
            if corridor and i in arterials:
                # Model upstream signal platoons arriving on a 60s corridor cycle.
                wave = 1.65 if (t % 60) < 24 else 0.56
            if rng.random() < rate * wave * intensity / 360000:
                kind = rng.choices(REGULAR_TYPES, mix_weights)[0]
                offset = rng.choices(range(1, ways), weights)[0]
                d, dest = names[i], names[(i+offset) % ways]
                key = str(len(ids))
                ids[key] = (d, kind, dest)
                ET.SubElement(root, 'vehicle', id=key, type=kind, route=d+dest,
                              depart=str(t), departLane='best', departSpeed='max')
    ET.ElementTree(root).write(path)
    return people, ids
