"""Pedestrian groups. Preserve the same arrivals for both control plans."""
from random import Random


def arrivals(times, ways, seed):
    rng = Random(seed+7001)
    return {t: [t,rng.randrange(ways),rng.choices((1,2,3,4),(45,26,16,13))[0],
                rng.choice((-1,1)),-1] for t in sorted(times)}


class Crossings:
    def __init__(self):
        self.waiting = []
        self.walking = []
        self.total = self.delay = 0

    def count(self):
        return sum(g[2] for g in self.waiting)

    def step(self, now, group, controller, readings, occupied, emergency=None):
        if group:
            self.waiting.append(group.copy())
            self.total += group[2]
        oldest = now-self.waiting[0][0] if self.waiting else 0
        controller.tick(now,readings,self.count(),oldest,occupied,emergency=emergency)
        if controller.phase == 'walk':
            for g in self.waiting:
                g[4] = now
            self.walking.extend(self.waiting)
            self.waiting.clear()
        self.walking = [g for g in self.walking if now-g[4] < controller.clear]
        self.delay += self.count()

    def snapshot(self):
        return [g.copy() for g in self.waiting+self.walking]
