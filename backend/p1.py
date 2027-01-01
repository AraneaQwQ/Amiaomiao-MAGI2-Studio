"""Per-execution EntroPack measurements. No buffers, prompts or paths retained."""
import contextvars
import functools
import inspect
import statistics
import threading
from collections import Counter
from time import perf_counter as clock

current = contextvars.ContextVar("magi2_perf", default=None)


def overlap(copies, work):
    edges = []
    for kind, intervals in enumerate((copies, work)):
        for a, b in intervals:
            edges.extend(((a, kind, 1), (b, kind, -1)))
    active = [0, 0]
    last = copy = compute = both = 0
    for t, kind, delta in sorted(edges):
        if active[0]:
            copy += t - last
        if active[1]:
            compute += t - last
        if all(active):
            both += t - last
        active[kind] += delta
        last = t
    return dict(copy_ms=copy, expert_ms=compute, overlap_ms=both,
                overlap_ratio=both / copy if copy else None)


class Events:
    """Bounded pairs. Read only completed events, never fence a stream."""
    def __init__(self):
        self.pool = []
        self.pending = []
        self.spans = [[], []]
        self.anchor = None
        self.lost = 0
        self.failed = False

    def begin(self, device, kind):
        if self.failed:
            return
        try:
            import torch
            stream = torch.cuda.current_stream(device)
            if self.anchor is None:
                self.anchor = torch.cuda.Event(enable_timing=True)
                self.anchor.record(stream)
            if len(self.pending) >= 128:
                self.poll()
            if len(self.pending) >= 128 or sum(map(len, self.spans)) >= 32768:
                self.lost += 1
                return
            a, b = self.pool.pop() if self.pool else (
                torch.cuda.Event(enable_timing=True), torch.cuda.Event(enable_timing=True))
            a.record(stream)
            return kind, stream, a, b
        except Exception:
            self.failed = True

    def end(self, token):
        if token:
            kind, stream, a, b = token
            try:
                b.record(stream)
                self.pending.append((kind, a, b))
            except Exception:
                self.failed = True

    def poll(self):
        if self.failed or self.anchor is None:
            return
        try:
            if not self.anchor.query():
                return
            waiting = []
            for kind, a, b in self.pending:
                if b.query():
                    self.spans[kind].append((self.anchor.elapsed_time(a), self.anchor.elapsed_time(b)))
                    self.pool.append((a, b))
                else:
                    waiting.append((kind, a, b))
            self.pending = waiting
        except Exception:
            self.failed = True

    def result(self):
        self.poll()
        missed = self.lost + len(self.pending)
        if self.failed or not any(self.spans):
            return None
        return dict(**overlap(*self.spans), missed=missed, samples=sum(map(len, self.spans)))


class Trace:
    def __init__(self, send, steps, detail=False):
        self.send = send
        self.steps = steps
        self.start = clock()
        self.begin = None
        self.rows = []
        self.lock = threading.Lock()
        self.io = Counter()
        self.stats = Counter()
        self.events = Events() if detail else None
        self.direct = None

    def prefetch(self, fn, key, submitted):
        started = clock()
        blob = fn(key)
        finished = clock()
        with self.lock:
            self.io.update(returned=blob.nbytes, jobs=1,
                           queue_ms=(started-submitted)*1000, read_ms=(finished-started)*1000)
        return blob

    def hit(self, source, size, wait=0, prefetched=False):
        self.stats[source] += 1
        self.stats[source+"_bytes"] += size
        self.stats["wait_ms"] += wait*1000
        if prefetched:
            self.stats["used"] += size

    def step_start(self):
        self.begin = clock()
        self.before = self.stats.copy()

    def step_end(self, direct):
        if self.begin is None:
            return
        self.direct = direct
        self.rows.append(dict(seconds=clock()-self.begin, **(self.stats-self.before)))
        self.begin = None
        self.publish("sampling")

    def publish(self, state):
        try:
            with self.lock:
                io = self.io.copy()
            if state == "done":
                io["unused"] = io["returned"] - self.stats["used"]
            steady = statistics.median(r["seconds"] for r in self.rows[1:]) if len(self.rows)>1 else None
            self.send(dict(state=state, steps=self.steps, completed=len(self.rows), steady=steady,
                           elapsed=clock()-self.start, direct=self.direct, io=dict(io),
                           totals=dict(self.stats), gpu=self.events.result() if self.events else None,
                           rows=self.rows[:] if state != "sampling" else self.rows[-1:]))
        except Exception:
            pass  # Diagnostics must never mask an inference exception.


def measured(fn):
    signature = inspect.signature(fn)

    @functools.wraps(fn)
    def run(*args, **kwargs):
        options = signature.bind(*args, **kwargs)
        options.apply_defaults()
        opts = options.arguments
        if not opts["live_metrics"]:
            return fn(*args, **kwargs)
        from .monitor import notify
        try:
            from comfy_execution.utils import get_executing_context
            prompt = str(get_executing_context().prompt_id)
        except Exception:
            prompt = None
        node_id = opts["unique_id"]

        def send(data):
            notify(node_id, p1=data, prompt_id=prompt)

        trace = Trace(send, int(opts["steps"]), opts["show_simulations"])
        token = current.set(trace)
        try:
            result = fn(*args, **kwargs)
        except BaseException:
            trace.publish("stopped")
            raise
        else:
            trace.publish("done")
            return result
        finally:
            current.reset(token)
    return run
