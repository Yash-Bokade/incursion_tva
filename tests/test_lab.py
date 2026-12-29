import io
import subprocess
import tempfile
import unittest
from pathlib import Path
from xml.etree import ElementTree as ET
from zipfile import ZipFile

from backend.controller import Controller, Reading, MIN_GREEN, MAX_GREEN, FIXED_GREEN
from backend.demand import make_demand, DURATION, ROADS
from backend.simulation import BIN, network, simulate
from backend.viewer import package
from backend.walkers import Crossings, arrivals


class SignalTests(unittest.TestCase):
    def setUp(self):
        self.readings = {d:Reading(5,3,4.5,6) for d in 'ABCD'}

    def test_fixed_cycle_and_occupancy_hold(self):
        c = Controller(False)
        for t, phase, duration, lamp in [
            (0,'green',26,'Grrr'),(26,'amber',3,'yrrr'),(29,'all-red',3,'rrrr'),
            (32,'all-red',1,'rrrr'),(33,'green',26,'rGrr'),(59,'amber',3,'ryrr'),
            (62,'all-red',3,'rrrr'),(65,'green',26,'rrGr'),(91,'amber',3,'rryr'),
            (94,'all-red',3,'rrrr'),(97,'walk',5,'rrrr'),(102,'clearance',14,'rrrr'),
            (116,'green',26,'rrrG')]:
            c.tick(t,self.readings,0,0,occupied=t==32)
            self.assertEqual((c.phase,c.until-t,c.lights('ABCD')),(phase,duration,lamp))

    def test_demand_changes_green(self):
        def split(east):
            c = Controller(True)
            # Keep the first green identical and vary demand at selection time.
            for t in range(32):
                c.tick(t,self.readings,0,0)
            c.tick(32,dict(self.readings,B=east),0,0)
            self.assertEqual((c.axis,c.phase,c.started),('B','green',32))
            return c.until-32
        self.assertGreater(split(Reading(30,25,32,37)),split(Reading(count=1)))

    def test_bad_data_never_interrupts_clearance(self):
        c = Controller(True)
        for t in range(33):
            c.tick(t,self.readings,10,30)
        bad = dict(self.readings,B=Reading(1,3))
        for t in range(33,51):
            c.tick(t,bad if t==35 else self.readings,0,0)
            self.assertEqual(c.phase,'walk' if t<37 else 'clearance')
            self.assertEqual(c.lights('ABCD'),'rrrr')
        c.tick(51,self.readings,0,0)
        self.assertTrue(c.preset)
        self.assertEqual(c.until,51+FIXED_GREEN)

    def test_person_counts_and_slowest_family(self):
        c=Controller(True,lanes=4)
        walkers=Crossings()
        first=None
        for t in range(66):
            group=[t,1,4,1,-1] if t in (0,1,2,36) else None
            walkers.step(t,group,c,self.readings,False)
            if t==0:
                first=walkers.snapshot()
            if t==31:
                self.assertEqual(walkers.count(),12)
            if 32<=t<65:
                self.assertEqual(c.lights('ABCD'),'rrrr')
            if walkers.walking:
                self.assertIn(c.phase,('walk','clearance'))
            if t==63:
                self.assertEqual(walkers.walking[0][0],36)
        self.assertEqual(first[0][-1],-1)
        self.assertEqual(walkers.total,16)
        self.assertEqual(walkers.delay,4*(32+31+30))
        self.assertFalse(walkers.walking)

    def test_seed_and_group_sizes(self):
        a,b=io.BytesIO(),io.BytesIO()
        self.assertEqual(make_demand(a,'market',100,27,7),make_demand(b,'market',100,27,7))
        self.assertEqual(a.getvalue(),b.getvalue())
        self.assertEqual({g[2] for g in arrivals(range(100),7,27).values()},{1,2,3,4})

    def test_every_route_and_lane_connected(self):
        for ways in range(4,9):
            for lanes in range(1,5):
                net=ET.parse(network(ways,lanes))
                roads=ROADS[:ways]
                for d in roads:
                    links=net.findall(f'connection[@from="{d}J"]')
                    self.assertEqual({link.get('to')[1:] for link in links}, set(roads)-{d})
                    self.assertEqual({int(link.get('fromLane')) for link in links},set(range(lanes)))


class SumoIntegration(unittest.TestCase):
    def test_matched_run_and_native_replay(self):
        frames = list(simulate(outage=True,ways=5,lanes=3))
        self.assertEqual(len(frames),DURATION+1)
        for t,(adaptive,fixed) in enumerate(frames):
            self.assertFalse(fixed['fallback'])
            if 120<=t<240:
                self.assertTrue(adaptive['fallback'])
            if t<120 or t>350:
                self.assertFalse(adaptive['fallback'])
            for i,r in enumerate((adaptive,fixed)):
                self.assertGreater(r['left'],0)
                self.assertEqual(sum(r['turns']),r['passed'])
                self.assertEqual(sum(g[2] for g in r['groups'] if g[4]<0),r['pedestrians'])
                if r['phase']=='green' and (not t or frames[t-1][i]['phase']!='green'):
                    self.assertTrue(MIN_GREEN<=r['left']<=MAX_GREEN)
                    if i or r['fallback']:
                        self.assertEqual(r['left'],FIXED_GREEN)
                if t:
                    self.assertGreaterEqual(r['passed'],frames[t-1][i]['passed'])
        for run in frames[-1]:
            self.assertGreater(min(run['turns'][0],run['turns'][2]),0)
            self.assertEqual(run['metrics'][3],run['passed']*6)
        with tempfile.TemporaryDirectory() as folder:
            packed=package(frames,'office',100,27,5,3,0)
            with ZipFile(io.BytesIO(packed)) as archive:
                archive.extractall(folder)
            subprocess.run([str(BIN/'sumo'),'-c','TVA.sumocfg','--no-step-log','--no-warnings',
                            '--end','80'],cwd=folder,check=True,timeout=30)


if __name__=='__main__':
    unittest.main()

