import unittest
from types import SimpleNamespace
from backend.p1 import Trace, current, overlap, measured, clock, Events


class PerfTest(unittest.TestCase):
    def test_intervals(self):
        self.assertEqual(overlap([(0,40),(5,30)],[(20,80),(30,50)])["overlap_ratio"], .5)
        self.assertEqual(overlap([(0,40)],[(40,80)])["overlap_ratio"], 0)
        self.assertIsNone(overlap([],[(0,1)])["overlap_ratio"])
        self.assertIsNone(Events().result())

    def test_scope(self):
        @measured
        def sample(live_metrics=True, steps=3, unique_id=7, show_simulations=False):
            self.assertEqual(current.get() is not None, live_metrics)
            if live_metrics:
                raise RuntimeError("cancel")
            return 8
        self.assertEqual(sample(False),8)
        with self.assertRaises(RuntimeError):
            sample()
        self.assertIsNone(current.get())

    def test_prefetch(self):
        out=[]
        t=Trace(out.append,3)
        for i in range(3):
            t.step_start()
            t.prefetch(lambda k:SimpleNamespace(nbytes=20),"secret",clock())
            t.hit("ram",5)
            if i:
                t.hit("ssd",20,.01,True)
            t.step_end(True)
        t.publish("done")
        self.assertEqual(out[-1]["io"]["unused"],20)
        self.assertNotIn("secret",str(out))
        self.assertEqual(out[-1]["totals"]["ram_bytes"],15)
        self.assertIsNone(out[0]["steady"])
        self.assertIsNotNone(out[-1]["steady"])

    def test_no_device_or_optional_runtime(self):
        import sys
        from unittest.mock import patch
        with patch.dict(sys.modules, {"torch":None, "sageattention":None}):
            ev=Events()
            self.assertIsNone(ev.begin("cuda",0))
            self.assertIsNone(ev.result())
            self.assertIsNone(current.get())

    def test_no_weights_or_incomplete_index(self):
        from pathlib import Path
        from tempfile import TemporaryDirectory
        from backend.paths import _indexed_weights
        with TemporaryDirectory() as tmp:
            folder=Path(tmp)
            self.assertFalse(_indexed_weights(folder,"model"))
            index=folder/"model.safetensors.index.json"
            index.write_text('{"weight_map":{"block.layers.0.x":"absent.safetensors"}}')
            self.assertFalse(_indexed_weights(folder,"model"))

    def test_failed_gpu_measurements_are_missing(self):
        ev=Events()
        ev.failed=True
        self.assertIsNone(ev.result())
        self.assertIsNone(ev.begin(None,0))

    def test_prefetched_future_consumed_once(self):
        import ast
        from pathlib import Path
        from concurrent.futures import Future
        from threading import Lock
        source=ast.parse(Path("backend/entropack_ops.py").read_text(encoding="utf8"))
        cls=next(n for n in source.body if isinstance(n,ast.ClassDef) and n.name=="EntroPackSlabReader")
        method=next(n for n in cls.body if getattr(n,"name","")=="_read_slab_cpu")
        import time
        namespace={"Tensor":object,"time":time}
        exec(compile(ast.Module([method],type_ignores=[]),"reader","exec"),namespace)
        read=namespace["_read_slab_cpu"]
        val=SimpleNamespace(nbytes=123)
        future=Future()
        future.set_result(val)
        trace=Trace(lambda _:None,2)
        fake=SimpleNamespace(_lock=Lock(),_inflight={"k":future},_ram_cache={"k":val},_p1=trace,
                             _telemetry_cb=None,ram_hits=0,ssd_reads=0)
        self.assertIs(read(fake,"k"),val)
        self.assertEqual(trace.stats["ram"],0)
        self.assertIs(read(fake,"k"),val)
        self.assertEqual(trace.stats["used"],123)
        self.assertEqual(trace.stats["ssd_bytes"],123)
        self.assertEqual(trace.stats["ram_bytes"],123)


if __name__=="__main__":
    unittest.main()
