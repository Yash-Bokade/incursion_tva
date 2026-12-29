"""Check the controller against SUMO's own per-connection conflict rows."""
from unittest import TestCase
from xml.etree import ElementTree as ET

from backend.controller import Controller, Reading, dominant, best_plan
from backend.movements import movements
from backend.simulation import network


def queues(*sizes):
    return {d:Reading(n+1,n,n+1,n) for d,n in zip('ABCD',sizes)}


class Priority(TestCase):
    def test_exact_thresholds(self):
        self.assertIsNone(dominant(queues(10,1,0,0)))
        self.assertIsNone(dominant(queues(13,8,2,1)))
        self.assertIsNone(dominant(queues(22,22,3,1)))
        self.assertEqual(dominant(queues(14,8,1,1)),'A')
        self.assertEqual(dominant(queues(0,0,0,11)),'D')
        self.assertEqual(dominant(queues(9,12,21,8)),'C')
        self.assertIsNone(dominant(queues(9,12,21,13)))

    def test_priority_preserves_clearance_then_resumes(self):
        g=movements(network(4,3))
        c=Controller(True,graph=g)
        c.tick(0,queues(0,0,0,0),0,0)
        peak=queues(6,8,14,7)
        for t in range(1,12):
            c.tick(t,peak,0,0)
            self.assertEqual(c.phase,'green')
        c.tick(12,peak,0,0)
        self.assertEqual(c.phase,'amber')
        c.tick(15,peak,0,0)
        self.assertEqual(c.phase,'all-red')
        c.tick(18,peak,0,0,occupied=True)
        self.assertEqual(c.phase,'all-red')
        c.tick(19,peak,0,0)
        self.assertEqual(c.axis,'C')
        self.assertEqual(c.decision['scheduled'],'B')
        self.assertTrue(c.jump)
        self.assertEqual(c.mask & g.roads['C'],g.roads['C'])
        for _ in range(3):
            c.tick(c.until,queues(2,5,30,4),0,0)
        self.assertEqual(c.axis,'B')
        self.assertFalse(c.jump)

    def test_invalid_reading_disables_shared_greens(self):
        c=Controller(True,graph=movements(network(4,3)))
        for t in range(33):
            c.tick(t,dict(queues(1,1,20,3),A=Reading(1,5)),0,0)
        self.assertTrue(c.preset)
        self.assertEqual(c.routes,['BA','BC','BD'])
        self.assertEqual(c.until,58)


class ParallelTurns(TestCase):
    def test_all_precomputed_plans_are_protected(self):
        for ways in range(4,9):
            for lanes in range(1,5):
                path=network(ways,lanes)
                g=movements(path)
                net=ET.parse(path)
                rows={int(r.get('index')):int(r.get('foes'),2)
                      for r in net.findall('junction[@id="J"]/request')}
                links={int(c.get('linkIndex')):c for c in net.findall('connection[@tl="J"]')}
                for mask in g.plans:
                    selected=set(g.names(mask))
                    active=[i for i,c in links.items() if c.get('from')[0]+c.get('to')[1] in selected]
                    signal=sum(1<<i for i in active)
                    self.assertTrue(all(not(rows[i] & signal) for i in active))
                    outputs={(links[i].get('to'),links[i].get('toLane')) for i in active}
                    self.assertEqual(len(outputs),len(active))
                    self.assertTrue(all(mask & b or mask & foes for b,foes in g.conflicts.items()))

    def test_opposing_through_movements(self):
        g=movements(network(4,3))
        lanes={('A',1):[(200,'AC',10,1)],('C',1):[(200,'CA',10,1)]}
        names=g.names(best_plan(g,'A',lanes,False))
        self.assertIn('AC',names)
        self.assertIn('CA',names)
        self.assertNotIn('BD',names)
        self.assertNotIn('AD',names)

    def test_left_and_right_on_multiple_roads(self):
        g=movements(network(4,3))
        lanes={('A',2):[(200,'AD',10,1)],('C',2):[(200,'CB',20,1)],
               ('B',0):[(197,'BC',3,1)]}
        names=g.names(best_plan(g,'A',lanes,False))
        self.assertTrue({'AD','CB','BC'}.issubset(names))

    def test_front_vehicle_blocks_shared_lane(self):
        g=movements(network(4,1))
        # A through vehicle blocks C's right turn. The cars behind C's
        # right-turner must not change the winning plan unless they can pass.
        queues_by_lane={('A',0):[(200,'AC',3,1)],('C',0):[(200,'CB',20,1)],
                        ('D',0):[(199,'DA',1,1)]}
        before=best_plan(g,'A',queues_by_lane,False)
        self.assertNotIn('CB',g.names(before))
        queues_by_lane['C',0].extend((199-i,'CA',200,1) for i in range(15))
        self.assertEqual(best_plan(g,'A',queues_by_lane,False),before)
        queues_by_lane['C',0].pop(0)
        self.assertIn('CA',g.names(best_plan(g,'A',queues_by_lane,False)))
