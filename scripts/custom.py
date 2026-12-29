"""Run a Map Studio JSON export in SUMO with left-hand traffic and synthetic demand."""
import argparse
import json
import math
from pathlib import Path
import subprocess
import tempfile
import xml.etree.ElementTree as ET

from sumo import SUMO_HOME


def build(plan, folder):
    points, roads = plan['nodes'], plan['roads']
    if not (2 <= len(points) <= 160 and 1 <= len(roads) <= 250):
        raise ValueError('Draw at least one road before exporting.')
    adjacent = [{} for _ in points]
    for a, b, lanes in roads:
        if (not all(type(n) is int for n in (a, b, lanes)) or a == b or
                min(a, b) < 0 or max(a, b) >= len(points) or not 1 <= lanes <= 4 or b in adjacent[a]):
            raise ValueError('Invalid road or lane count.')
        adjacent[a][b] = adjacent[b][a] = lanes

    nodes, edges, trips = map(ET.Element, ['nodes', 'edges', 'routes'])
    ports = {}

    def edge(name, start, end, lanes, **attrs):
        ET.SubElement(edges, 'edge', {'id': name, 'from': start, 'to': end,
                      'numLanes': str(lanes), 'speed': '11.11', **attrs})

    for i, (x, y, *control) in enumerate(points):
        links = adjacent[i]
        if not (0 <= x <= 960 and 0 <= y <= 600 and links):
            raise ValueError('Invalid or isolated point.')
        kind = (control or ['signal'])[0] if len(links) >= 3 else 'priority'
        if len(links) == 2 and control == ['signal']:
            kind = 'signal'
        if kind != 'roundabout':
            ET.SubElement(nodes, 'node', id=str(i), x=str(x), y=str(-y),
                          type='traffic_light' if kind == 'signal' else 'priority')
            for j in links:
                ports[i, j] = str(i)
            continue

        # Positive angles in the editor are clockwise. Reflect Y for SUMO.
        ring = sorted((math.atan2(points[j][1]-y, points[j][0]-x), j) for j in links)
        radius = max(44, 28 + 10 * max(links.values())) - 10

        def position(angle):
            return f'{x+radius*math.cos(angle):.3f}', f'{-y-radius*math.sin(angle):.3f}'

        for angle, j in ring:
            ports[i, j] = f'r{i}_{j}'
            px, py = position(angle)
            ET.SubElement(nodes, 'node', id=ports[i, j], x=px, y=py, type='priority')
        for k, (angle, j) in enumerate(ring):
            end, dest = ring[(k+1) % len(ring)]
            span = (end-angle) % math.tau
            shape = ' '.join(','.join(position(angle+span*t/12)) for t in range(13))
            edge(f'circle{i}_{j}', ports[i, j], ports[i, dest], 1,
                 priority='10', spreadType='center', shape=shape)

    for a, b, lanes in roads:
        for i, j in [(a, b), (b, a)]:
            edge(f'e{i}_{j}', ports[i, j], ports[j, i], lanes, priority=str(lanes))
    # Stagger trips from outer endpoints and rotate destinations within each component.
    ends = [i for i, links in enumerate(adjacent) if len(links) == 1]
    choices = {}
    for start in ends:
        seen, todo = {start}, [start]
        while todo:
            for other in adjacent[todo.pop()]:
                if other not in seen:
                    seen.add(other)
                    todo.append(other)
        choices[start] = [j for j in ends if j in seen and j != start]
    for step in range(60):
        for i, destinations in choices.items():
            if not destinations:
                continue
            j = destinations[(step+i) % len(destinations)]
            ET.SubElement(trips, 'trip', {'id': f'v{i}_{step}', 'depart': str(step*10+i%10),
                          'from': f'e{i}_{next(iter(adjacent[i]))}', 'to': f'e{next(iter(adjacent[j]))}_{j}',
                          'departLane': 'best'})
    if not len(trips):
        raise ValueError('Leave at least two open road ends connected to each other for traffic.')
    trips[:] = sorted(trips, key=lambda trip: int(trip.get('depart')))
    for data, filename in [(nodes, 'map.nod.xml'), (edges, 'map.edg.xml'), (trips, 'map.rou.xml')]:
        ET.ElementTree(data).write(folder / filename)
    subprocess.run([str(Path(SUMO_HOME)/'bin'/'netconvert'), '--lefthand', '--no-turnarounds',
                    '-n', 'map.nod.xml', '-e', 'map.edg.xml', '-o', 'map.net.xml'],
                   cwd=folder, check=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('map', type=Path)
    parser.add_argument('--headless', action='store_true')
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as temp:
        build(json.loads(args.map.read_text(encoding='utf-8')), Path(temp))
        exe = 'sumo' if args.headless else 'sumo-gui'
        subprocess.run([str(Path(SUMO_HOME)/'bin'/exe), '-n', 'map.net.xml', '-r', 'map.rou.xml',
                        '--no-step-log', '--duration-log.statistics', '--end', '800'],
                       cwd=temp, check=True)

