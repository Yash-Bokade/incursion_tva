"""Export a self-contained SUMO replay with the recorded signal program."""
import os
import subprocess
import time
from io import BytesIO
from itertools import groupby
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Thread, Lock
from xml.etree import ElementTree as ET
from zipfile import ZipFile, ZIP_DEFLATED

from .simulation import BIN, network
from .demand import make_demand, DURATION

launch_lock = Lock()
active = None


def package(data, profile, intensity, seed, ways, lanes, mode,
            mix='balanced', emergency=False, corridor=False):
    net = ET.parse(network(ways,lanes))
    logic = net.find('tlLogic')
    for phase in list(logic):
        logic.remove(phase)
    order = {int(c.get('linkIndex')):c.get('from')[0] for c in net.findall('connection[@tl="J"]')}

    def lights(frame):
        return frame['signals']

    for state, frames in groupby((pair[mode] for pair in data), key=lights):
        ET.SubElement(logic, 'phase', duration=str(len(list(frames))),state=state)
    # SUMO validates the last-to-first transition even though playback ends at 600 s.
    if 'G' in state:
        ET.SubElement(logic,'phase',duration='3',state=state.replace('G','y'))
    ET.SubElement(logic,'phase',duration='3',state='r'*len(order))
    routes = BytesIO()
    make_demand(routes,profile,intensity,seed,ways,mix=mix,emergency=emergency,corridor=corridor)
    config = f"""<configuration>
    <input><net-file value="junction.net.xml"/><route-files value="traffic.rou.xml"/></input>
    <time><begin value="0"/><end value="{DURATION}"/><step-length value="0.5"/></time>
    <processing><lateral-resolution value="0.5"/><time-to-teleport value="-1"/></processing>
    <random_number><seed value="{seed}"/></random_number>
    <gui_only><gui-settings-file value="view.xml"/></gui_only>
</configuration>"""
    center = net.find('junction[@id="J"]')
    view = (f'<viewsettings><viewport x="{center.get("x")}" y="{center.get("y")}" '
            f'zoom="{260 if ways>=7 and lanes>=3 else 420}"/><delay value="80"/></viewsettings>')
    buf = BytesIO()
    with ZipFile(buf,'w',ZIP_DEFLATED) as archive:
        archive.writestr('junction.net.xml',ET.tostring(net.getroot()))
        archive.writestr('traffic.rou.xml',routes.getvalue())
        archive.writestr('view.xml',view)
        archive.writestr('TVA.sumocfg',config)
    return buf.getvalue()


def launch(packed):
    global active
    with launch_lock:
        if active and active.poll() is None:
            raise RuntimeError('Close the previous SUMO window before opening a new run.')
        if os.name != 'nt' and not os.environ.get('DISPLAY'):
            raise RuntimeError('No desktop display. Download the SUMO files and open TVA.sumocfg on a desktop.')
        folder = TemporaryDirectory()
        try:
            with ZipFile(BytesIO(packed)) as archive:
                archive.extractall(folder.name)
            exe = BIN / ('sumo-gui.exe' if os.name == 'nt' else 'sumo-gui')
            active = subprocess.Popen([str(exe),'-c','TVA.sumocfg','--start'],cwd=folder.name)
            time.sleep(0.65)
            if active.poll() is not None:
                raise RuntimeError('SUMO GUI could not open. Download the files and open TVA.sumocfg manually.')
        except Exception:
            folder.cleanup()
            raise

        def cleanup(process, temp):
            process.wait()
            temp.cleanup()
        Thread(target=cleanup,args=(active,folder),daemon=True).start()


