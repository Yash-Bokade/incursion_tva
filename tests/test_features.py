"""Unit tests for emergency preemption, corridor coordination, vehicle mixes, and API settings."""
import io
import unittest
from xml.etree import ElementTree as ET

from fastapi.testclient import TestClient

from backend.app import app
from backend.controller import Controller, Reading, AMBER, ALL_RED, EMERGENCY_MIN_GREEN
from backend.demand import EMISSIONS, MIXES, make_demand
from backend.movements import movements
from backend.simulation import network


def queues(*sizes):
    return {d: Reading(n + 1, n, n + 1, n) for d, n in zip('ABCD', sizes)}


class DemandFeatureTests(unittest.TestCase):
    def test_default_demand_backward_compatible_and_deterministic(self):
        a, b = io.BytesIO(), io.BytesIO()
        res_a = make_demand(a, 'market', 100, 27, 7)
        res_b = make_demand(b, 'market', 100, 27, 7)
        self.assertEqual(res_a, res_b)
        self.assertEqual(a.getvalue(), b.getvalue())

    def test_emergency_vehicles_injected_when_enabled(self):
        buf = io.BytesIO()
        _, ids = make_demand(buf, 'office', 100, 27, 4, emergency=True)
        kinds = {kind for _, kind, _ in ids.values()}
        self.assertIn('ambulance', kinds)
        self.assertIn('fire', kinds)
        root = ET.fromstring(buf.getvalue())
        vtypes = {el.get('id'): el for el in root.findall('vType')}
        self.assertEqual(vtypes['ambulance'].get('vClass'), 'emergency')
        self.assertEqual(vtypes['fire'].get('vClass'), 'emergency')

    def test_vehicle_mix_shifts_distribution(self):
        buf_2w, buf_freight = io.BytesIO(), io.BytesIO()
        _, ids_2w = make_demand(buf_2w, 'office', 100, 27, 4, mix='two_wheeler')
        _, ids_freight = make_demand(buf_freight, 'office', 100, 27, 4, mix='freight')
        moto_share = sum(1 for _, k, _ in ids_2w.values() if k == 'motorcycle') / len(ids_2w)
        bus_share_freight = sum(1 for _, k, _ in ids_freight.values() if k == 'bus') / len(ids_freight)
        bus_share_2w = sum(1 for _, k, _ in ids_2w.values() if k == 'bus') / len(ids_2w)
        self.assertGreater(moto_share, 0.45)
        self.assertGreater(bus_share_freight, bus_share_2w * 2)
        self.assertEqual(set(MIXES), {'balanced', 'two_wheeler', 'freight'})

    def test_emissions_table_covers_all_vehicle_classes(self):
        for kind in ('motorcycle', 'auto', 'car', 'bus', 'ambulance', 'fire'):
            idle_ml, move_ml, idle_g, move_g = EMISSIONS[kind]
            self.assertGreater(move_ml, idle_ml)
            self.assertGreater(move_g, idle_g)


class EmergencyAndCorridorTests(unittest.TestCase):
    def test_emergency_preemption_respects_safety_intervals(self):
        g = movements(network(4, 3))
        c = Controller(True, graph=g)
        c.tick(0, queues(2, 2, 2, 2), 0, 0)
        self.assertEqual((c.phase, c.axis), ('green', 'A'))

        # Emergency arrives on C before EMERGENCY_MIN_GREEN: must not cut green prematurely.
        for t in range(1, EMERGENCY_MIN_GREEN):
            c.tick(t, queues(2, 2, 5, 2), 0, 0, emergency=['C'])
            self.assertEqual(c.phase, 'green')

        # At EMERGENCY_MIN_GREEN, transitions safely via amber -> all-red -> C green.
        c.tick(EMERGENCY_MIN_GREEN, queues(2, 2, 5, 2), 0, 0, emergency=['C'])
        self.assertEqual(c.phase, 'amber')
        self.assertEqual(c.until, EMERGENCY_MIN_GREEN + AMBER)

        c.tick(EMERGENCY_MIN_GREEN + AMBER, queues(2, 2, 5, 2), 0, 0, emergency=['C'])
        self.assertEqual(c.phase, 'all-red')

        c.tick(EMERGENCY_MIN_GREEN + AMBER + ALL_RED, queues(2, 2, 5, 2), 0, 0, emergency=['C'])
        self.assertEqual(c.phase, 'green')
        self.assertEqual(c.axis, 'C')
        self.assertEqual(c.decision['emergency'], 'C')
        self.assertEqual(c.mask & g.roads['C'], g.roads['C'])

    def test_emergency_never_breaks_pedestrian_clearance(self):
        g = movements(network(4, 3))
        c = Controller(True, graph=g)
        for t in range(33):
            c.tick(t, queues(1, 1, 1, 1), 10, 30)
        self.assertEqual(c.phase, 'walk')
        for t in range(33, 51):
            c.tick(t, queues(1, 1, 5, 1), 0, 0, emergency=['C'])
            self.assertIn(c.phase, ('walk', 'clearance'))
            self.assertEqual(c.lights(g.labels), 'r' * len(g.labels))
        c.tick(51, queues(1, 1, 5, 1), 0, 0, emergency=['C'])
        self.assertEqual((c.phase, c.axis), ('green', 'C'))

    def test_corridor_wave_marks_arterial_coordination(self):
        g = movements(network(4, 3))
        c = Controller(True, graph=g, corridor=True)
        c.tick(0, queues(5, 2, 4, 2), 0, 0)
        self.assertEqual(c.axis, 'A')
        self.assertTrue(c.decision['corridor'])


class ApiValidationTests(unittest.TestCase):
    def test_settings_endpoint_rejects_invalid_mix(self):
        client = TestClient(app)
        res = client.get('/api/run?mix=invalid_mix')
        self.assertEqual(res.status_code, 422)

    def test_built_frontend_and_live_sumo_api(self):
        client = TestClient(app)
        root = client.get('/')
        self.assertEqual(root.status_code, 200)
        self.assertIn('<!doctype html>', root.text.lower())

        res = client.get('/api/run?profile=office&intensity=110&mix=two_wheeler&emergency=true&corridor=true&ways=4&lanes=3')
        self.assertEqual(res.status_code, 200)
        frames = res.json()
        self.assertEqual(len(frames), 601)
        last_adaptive, last_fixed = frames[-1]
        self.assertEqual(len(last_adaptive['metrics']), 7)
        self.assertGreater(last_adaptive['metrics'][4], 0)
        self.assertGreater(last_adaptive['metrics'][5], 0)
        self.assertLessEqual(last_adaptive['metrics'][6], last_fixed['metrics'][6] + 1)
        self.assertTrue(any(f[0]['decision'] and f[0]['decision'].get('emergency') for f in frames))
        self.assertTrue(any(f[0]['decision'] and f[0]['decision'].get('corridor') for f in frames))
        self.assertTrue(any(f[0]['fleet'].get('ambulance', 0) > 0 for f in frames))

        z = client.get('/api/sumo.zip?profile=office&intensity=110&mix=two_wheeler&emergency=true&corridor=true&ways=4&lanes=3&mode=0')
        self.assertEqual(z.status_code, 200)
        self.assertEqual(z.headers['content-type'], 'application/zip')


if __name__ == '__main__':
    unittest.main()
