from contextvars import ContextVar
from collections import Counter

HYBRID = "Sage + SOL"
active = ContextVar("studio_phase", default=None)


class Phase:
    def __init__(self, video, prefix, valid):
        self.video, self.prefix, self.valid = video, prefix, valid
        self.calls = Counter()
        self.reason = ""

    def select(self, step, steps):
        self.calls.clear()
        return "Sol Sparse" if not self.reason and 0 < step < steps-1 else "SageAttention"

    def ranges(self):
        start = (self.video-self.prefix)//64
        return [start, self.valid//64+1], [start, (self.valid+63)//64]


class Window:
    def __init__(self):
        self.depth = 8
        self.limit = 512 << 20
        self.start = None
        self.wait = self.n = 0

    def memory(self, free, reserve):
        self.limit = min(1 << 30, max(0, free-reserve)//4)
        if self.limit < 128 << 20:
            self.depth = 2

    def observe(self, now, wait):
        if self.start is None:
            self.start = now-wait
        self.wait += wait
        self.n += 1
        if self.n >= 128:
            ratio = self.wait/max(now-self.start, 1e-6)
            if self.limit >= 128 << 20:
                self.depth = min(16, self.depth+2) if ratio > .15 else max(2,self.depth-int(ratio < .03))
            self.wait = self.n = 0
            self.start = now


def budget(total, free, future, resident, requested):
    import math
    if any(not isinstance(x,(int,float)) or not math.isfinite(x) or x<0
           for x in (total,free,future,resident,requested)) or free+resident>total:
        return None
    return max(0,min(requested,resident+math.floor(4*(free-future-max(2,.12*total)))/4))
