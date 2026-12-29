"""Matched SUMO runs controlled via independent TraCI connections."""
import math
import os
import subprocess
import time
from contextlib import contextmanager, ExitStack
from pathlib import Path
from tempfile import TemporaryDirectory

try:
    import sumo
    import traci
    import traci.constants as tc
    from sumolib.miscutils import getFreeSocketPort
except ImportError:  # Allow non-SUMO unit tests and static inspection without SUMO installed.
    sumo = traci = tc = getFreeSocketPort = None

from .controller import Reading, Controller
from .movements import movements
from .walkers import Crossings, arrivals
from .demand import make_demand, DURATION, TYPES, EMISSIONS, REGULAR_TYPES, EMERGENCY_TYPES, ROADS

ROOT = Path(__file__).resolve().parents[1]
BIN = Path(sumo.SUMO_HOME) / 'bin' if sumo else None


def network(ways, lanes):
    return ROOT / 'network' / f'{ways}x{lanes}.net.xml'


@contextmanager
def connection(net, routes, seed):
    if sumo is None or traci is None:
        raise RuntimeError('Eclipse SUMO and TraCI are not installed in this Python environment.')
    port = getFreeSocketPort()
    executable = BIN / ('sumo.exe' if os.name == 'nt' else 'sumo')
    args = [str(executable), '-n', str(net), '-r', str(routes), '--seed', str(seed),
            '--remote-port', str(port), '--step-length', '0.5', '--lateral-resolution', '0.5',
            '--no-step-log', '--no-warnings', '--time-to-teleport', '-1']
    process = subprocess.Popen(args, creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
    con = None
    try:
        time.sleep(0.55 if os.name == 'nt' else 0.08)
        con = traci.connect(port, host='127.0.0.1', numRetries=40, waitBetweenRetries=0.2, proc=process)
        yield con
    finally:
        try:
            if con:
                con.close(wait=False)
        finally:
            if process.poll() is None:
                process.terminate()
            process.wait(timeout=5)


class Run:
    def __init__(self, con, ids, adaptive, ways, lanes, corridor=False):
        self.con, self.ids = con, ids
        self.roads = ROADS[:ways]
        graph = movements(network(ways,lanes))
        self.controller = Controller(adaptive,self.roads,lanes,graph,corridor=corridor)
        self.order = [link[0][0][0]+link[0][1][1] for link in con.trafficlight.getControlledLinks('J')]
        if tuple(self.order) != graph.labels:
            raise ValueError('Unexpected TraCI signal order')
        self.center = con.junction.getPosition('J')
        self.stop = lanes*3.5/math.tan(math.pi/ways)+4
        self.radius = max(75,self.stop*2.7)
        self.vectors = {d:(math.sin(math.tau*i/ways), math.cos(math.tau*i/ways))
                        for i,d in enumerate(self.roads)}
        con.junction.subscribeContext('J', tc.CMD_GET_VEHICLE_VARIABLE, 330,
                                      [tc.VAR_POSITION, tc.VAR_SPEED, tc.VAR_ROAD_ID,tc.VAR_ANGLE,tc.VAR_LANE_INDEX,tc.VAR_LANEPOSITION])
        self.crossings = Crossings()
        self.stops = {}
        self.crossed = set()
        self.seen = set()
        self.emg_seen = set()
        self.total_stop = self.queue_sum = self.emg_stop = 0
        self.fuel_ml = self.co2_g = 0.0
        self.previous = None
        self.turns = [0,0,0]

    def frame(self, t, arrival, fault):
        if t:
            self.con.simulationStep(t)
        count = {d:[0,0,0,0] for d in self.roads}
        lanes = {}
        visible, occupied = [], False
        emergency_arms = []
        fleet = {k: 0 for k in REGULAR_TYPES + EMERGENCY_TYPES}
        results = self.con.junction.getContextSubscriptionResults('J') or {}
        for key, values in results.items():
            d, kind, dest = self.ids[key]
            self.seen.add(key)
            fleet[kind] = fleet.get(kind, 0) + 1
            road = values[tc.VAR_ROAD_ID]
            stopped = values[tc.VAR_SPEED] < 0.1
            idle_ml, move_ml, idle_g, move_g = EMISSIONS[kind]
            self.fuel_ml += idle_ml if stopped else move_ml
            self.co2_g += idle_g if stopped else move_g
            x, y = values[tc.VAR_POSITION]
            x -= self.center[0]
            y -= self.center[1]
            if road == d+'J':
                self.total_stop += int(stopped)
                self.stops[key] = self.stops.get(key,0)+1 if stopped else 0
                if kind in EMERGENCY_TYPES:
                    self.emg_seen.add(key)
                    self.emg_stop += int(stopped)
                    if d not in emergency_arms:
                        emergency_arms.append(d)
                lane = (d,values[tc.VAR_LANE_INDEX])
                lanes.setdefault(lane,[]).append((values[tc.VAR_LANEPOSITION],d+dest,
                                                   self.stops[key],TYPES[kind][3]))
                row = count[d]
                row[0] += 1
                row[1] += int(stopped)
                row[2] += TYPES[kind][3]
                row[3] = max(row[3],self.stops[key])
            elif road.startswith('J'):
                if key not in self.crossed:
                    self.crossed.add(key)
                    offset = (ord(dest)-ord(d)) % len(self.roads)
                    self.turns[0 if 2*offset<len(self.roads) else 2 if 2*offset>len(self.roads) else 1] += 1
                vx,vy = self.vectors[dest]
                if x*vx+y*vy < self.stop+TYPES[kind][0]:
                    occupied = True
            elif road.startswith(':'):
                occupied = True
            if x*x+y*y < self.radius**2:
                visible.append([int(key),d,kind,round(x,2),round(y,2),round(values[tc.VAR_ANGLE],1),dest])
        queued = {d:v[1] for d,v in count.items()}
        self.queue_sum += sum(queued.values())
        readings = {d:Reading(*v) for d,v in count.items()}
        if fault:
            readings.pop('A')
        ctl = self.controller
        ctl.lanes = lanes
        self.crossings.step(t,arrival,ctl,readings,occupied,emergency=emergency_arms)
        lights = ctl.lights(self.order)
        if self.previous != lights:
            self.con.trafficlight.setRedYellowGreenState('J',lights)
            self.previous = lights
        return dict(vehicles=visible,queues=queued,pedestrians=self.crossings.count(),groups=self.crossings.snapshot(),
                    phase=ctl.phase,axis=ctl.axis,left=ctl.until-t,
                    routes=ctl.routes if ctl.phase in ('green','amber') else [],
                    decision=ctl.decision if ctl.phase in ('green','amber') else None,
                    signals=lights,
                    fallback=ctl.fallback or ctl.preset or (fault and ctl.adaptive),
                    fleet=fleet,
                    metrics=[round(self.total_stop/max(1,len(self.seen)),1),
                             round(self.queue_sum/max(t,1),1),
                             round(self.crossings.delay/max(1,self.crossings.total),1),
                             round(len(self.crossed)*3600/max(1,t)),
                             round(self.fuel_ml/1000,2),
                             round(self.co2_g/1000,2),
                             round(self.emg_stop/max(1,len(self.emg_seen)),1)],
                    passed=len(self.crossed),turns=self.turns.copy())


def simulate(profile='office', intensity=100, seed=27, outage=False, ways=4, lanes=2,
             mix='balanced', emergency=False, corridor=False):
    with TemporaryDirectory() as directory, ExitStack() as stack:
        route_file = Path(directory) / 'demand.rou.xml'
        people,ids = make_demand(route_file,profile,intensity,seed,ways,mix=mix,
                                 emergency=emergency,corridor=corridor)
        groups = arrivals(people,ways,seed)
        runs = [Run(stack.enter_context(connection(network(ways,lanes),route_file,seed)),
                    ids,adaptive,ways,lanes,corridor=corridor) for adaptive in (True,False)]
        for t in range(DURATION+1):
            yield [run.frame(t,groups.get(t),outage and 120<=t<240) for run in runs]


