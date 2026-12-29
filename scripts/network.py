"""Generate the radial left-hand networks used by SUMO and the 3D view."""
from math import cos, sin, tau
from pathlib import Path
from subprocess import run
from tempfile import TemporaryDirectory
from xml.etree import ElementTree as ET
from sumo import SUMO_HOME

ROOT = Path(__file__).resolve().parents[1] / 'network'


def connections(ways, lanes, offset):
    """Map turns monotonically across lanes, from the kerb to the centre."""
    if offset * 2 == ways:
        return range(lanes)
    if offset == 1:
        return [0]
    if offset == ways - 1:
        return [lanes - 1]
    if offset * 2 < ways:
        return range(max(1, lanes // 2)) if ways % 2 and offset == ways // 2 else [0]
    return range(max(0, lanes // 2), lanes) if ways % 2 and offset == ways // 2 + 1 else [lanes-1]


def build(ways, lanes):
    names = 'ABCDEFGH'[:ways]
    nodes, edges, links = map(ET.Element, ('nodes','edges','connections'))
    ET.SubElement(nodes, 'node', id='J', x='0', y='0', type='traffic_light')
    for i, d in enumerate(names):
        a = i * tau / ways
        ET.SubElement(nodes, 'node', id=d, x=f'{220*sin(a):.5f}', y=f'{220*cos(a):.5f}')
        for start, end in [(d,'J'), ('J',d)]:
            ET.SubElement(edges, 'edge', {'id':start+end, 'from':start, 'to':end,
                          'numLanes':str(lanes), 'width':'3.5', 'speed':'11.11'})
        for offset in range(1,ways):
            dest = names[(i+offset)%ways]
            for lane in connections(ways, lanes, offset):
                ET.SubElement(links, 'connection', {'from':d+'J','to':'J'+dest,
                              'fromLane':str(lane),'toLane':str(lane)})
    with TemporaryDirectory() as tmp:
        for doc, name in [(nodes,'n.xml'),(edges,'e.xml'),(links,'c.xml')]:
            ET.ElementTree(doc).write(Path(tmp)/name)
        run([str(Path(SUMO_HOME)/'bin'/'netconvert'),'--lefthand','-n','n.xml','-e','e.xml',
             '-x','c.xml','--no-turnarounds','--junctions.corner-detail','10',
             '--junctions.internal-link-detail','16','--no-warnings',
             '-o','junction.net.xml'],cwd=tmp,check=True,capture_output=True)
        net = ET.parse(Path(tmp)/'junction.net.xml')
        assert len({(e.get('from'),e.get('to')) for e in net.findall('connection[@tl="J"]')}) == ways*(ways-1)
        net.write(ROOT / f'{ways}x{lanes}.net.xml', encoding='utf-8', xml_declaration=True)


if __name__ == '__main__':
    for ways in range(4,9):
        for lanes in range(1,5):
            build(ways,lanes)
