"""Protected turns with lane-aware adaptive timing and a cyclic fixed baseline."""
from dataclasses import dataclass
from .movements import bits

MIN_GREEN, MAX_GREEN, FIXED_GREEN = 12, 42, 26
EMERGENCY_MIN_GREEN = 6
AMBER, ALL_RED, WALK, CLEAR = 3, 3, 5, 14
PED_LIMIT = 75


@dataclass(frozen=True)
class Reading:
    count: int = 0
    queued: int = 0
    load: float = 0
    oldest: int = 0

    def valid(self):
        return 0 <= self.queued <= self.count and self.load >= 0 and self.oldest >= 0


def dominant(readings):
    """Strictly over ten stopped vehicles and at least 7/4 of the runner-up."""
    leader, first, second = None, 0, 0
    for arm, reading in readings.items():
        n = reading.queued
        if n > first:
            leader, second, first = arm, first, n
        elif n > second:
            second = n
    return leader if first > 10 and 4*first >= 7*second else None


def best_plan(graph, primary, lanes, priority):
    """Count only a lane's consecutive vehicles whose turns can all proceed."""
    required = graph.roads[primary] if priority else 0
    weights = {}
    for (arm,_),vehicles in lanes.items():
        prefix = 0
        for i,(_,route,wait,load) in enumerate(sorted(vehicles, reverse=True)):
            prefix |= graph.codes[route]
            if arm == primary and i == 0:
                required |= prefix
            # Give stopped vehicles more weight and use wait time to break ties.
            # Traffic further back is less likely to reach this phase.
            value = (1 + load + 3*(wait>0) + min(wait,120)/15) / (1 + .12*i)
            weights[prefix] = weights.get(prefix,0) + value
    if not required:
        required = graph.roads[primary]
    candidates = graph.by_turn[required & -required]
    best, score = required, -1
    for mask in candidates:
        if mask & required != required:
            continue
        value = sum(v for need,v in weights.items() if mask & need == need)
        if value > score or (value == score and mask.bit_count() > best.bit_count()):
            best, score = mask, value
    return best


class Controller:
    def __init__(self, adaptive: bool, roads='ABCD', lanes=2, graph=None, corridor=False):
        self.adaptive = adaptive
        self.roads = roads
        self.index = -1
        self.axis = roads[-1]
        self.phase = 'start'
        self.until = self.started = 0
        self.clear = max(CLEAR, 7*lanes)
        self.preset = self.fallback = False
        self.graph = graph
        self.corridor = corridor
        ways = len(roads)
        self.arterials = {roads[0], roads[ways // 2]} if ways % 2 == 0 else {roads[0], roads[min(1, ways - 1)]}
        self.lanes = {}
        self.mask = 0
        self.routes = []
        self.jump = False
        self.since_walk = 0
        self.decision = None

    def tick(self, now, readings, waiting, oldest, occupied=False, emergency=None):
        if self.adaptive and (set(readings) != set(self.roads) or
                              any(not r.valid() for r in readings.values())):
            self.fallback = True
        fixed = not self.adaptive or self.fallback
        emg_arms = [emergency] if isinstance(emergency, str) else list(emergency or ())
        emg_arms = [d for d in emg_arms if d in self.roads]
        emg_arm = None
        if not fixed and emg_arms:
            emg_arm = max(emg_arms, key=lambda d: readings[d].oldest if d in readings else 0)
        if now < self.until:
            if self.phase != 'green' or fixed or self.preset:
                return
            if emg_arm and now - self.started >= EMERGENCY_MIN_GREEN:
                served = (self.graph.roads[emg_arm] & self.mask == self.graph.roads[emg_arm]
                          if self.graph else emg_arm == self.axis)
                if not served:
                    return self.set_phase(now, 'amber', AMBER)
                return
            # A surge can shorten a green only after its guaranteed minimum.
            if self.jump or now - self.started < MIN_GREEN:
                return
            busy = dominant(readings)
            if not busy or busy == self.axis:
                return
            if self.graph and self.graph.roads[busy] & self.mask == self.graph.roads[busy]:
                return
        if self.phase == 'green':
            return self.set_phase(now,'amber',AMBER)
        if self.phase == 'amber':
            return self.set_phase(now,'all-red',ALL_RED)
        if self.phase == 'walk':
            return self.set_phase(now,'clearance',self.clear)
        if occupied:
            return self.set_phase(now,'all-red',1)
        scheduled = (self.index+1) % 3 == 0 or self.index == len(self.roads)-1
        due = scheduled if fixed else waiting and (
            oldest >= PED_LIMIT or (not emg_arm and (waiting >= 10 or self.since_walk >= 3)))
        if self.phase == 'all-red' and due:
            self.since_walk = 0
            return self.set_phase(now,'walk',WALK)

        # Resume the pending cyclic turn after a jump. Never allow back-to-back jumps.
        next_index = (self.index+1) % len(self.roads)
        if not fixed and any(r.count for r in readings.values()):
            while not readings[self.roads[next_index]].count:
                next_index = (next_index+1) % len(self.roads)
        scheduled_arm = self.roads[next_index]
        if emg_arm:
            self.jump = emg_arm != scheduled_arm
            if not self.jump:
                self.index = next_index
            self.axis = emg_arm
        else:
            busy = None if fixed or self.jump else dominant(readings)
            self.jump = bool(busy and busy != scheduled_arm)
            if not self.jump:
                self.index = next_index
            self.axis = busy or scheduled_arm
        self.since_walk += 1
        in_wave = bool(self.corridor and not fixed and self.axis in self.arterials and (now % 60) < 28)
        self.decision = dict(scheduled=scheduled_arm, jump=self.jump, emergency=emg_arm,
                             corridor=in_wave,
                             queues={d:r.queued for d,r in readings.items()} if not fixed else {})
        if self.graph:
            self.mask = (self.graph.roads[self.axis] if fixed else
                         best_plan(self.graph,self.axis,self.lanes,self.jump or bool(emg_arm)))
            self.routes = self.graph.names(self.mask)

        duration = FIXED_GREEN
        if not fixed and now:
            def score(r):
                return .4*r.count + 1.2*r.queued + r.load + .3*r.oldest
            own = score(readings[self.axis])
            other = max(score(r) for d,r in readings.items() if d != self.axis)
            share = own / (own + other + 12)
            duration = MIN_GREEN + round(min((MAX_GREEN-MIN_GREEN)*share, .25*own))
            if in_wave and readings[self.axis].count:
                duration = min(MAX_GREEN, duration + 6)
            if emg_arm:
                duration = max(duration, min(MAX_GREEN, 16 + 2*readings[emg_arm].queued))
            elif waiting:
                duration = min(duration,max(MIN_GREEN,PED_LIMIT-oldest-AMBER-ALL_RED))
        self.started = now
        self.preset = fixed and self.adaptive
        self.fallback = False
        self.set_phase(now,'green',duration)

    def set_phase(self, now, phase, duration):
        self.phase, self.until = phase, now + duration

    def lights(self, approach_order):
        color = {'green':'G','amber':'y'}.get(self.phase,'r')
        if self.graph:
            return ''.join(color if self.mask & self.graph.codes[d] else 'r' for d in approach_order)
        return ''.join(color if d == self.axis else 'r' for d in approach_order)
