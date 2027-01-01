import unittest
from types import SimpleNamespace
from unittest.mock import patch

from backend import handoff, kept_ram
from backend.entropack_ops import EntroPackSlabReader


class BatchOne(unittest.TestCase):
    def test_window(self):
        reader=SimpleNamespace(_lap=0, long_video=False, prefetch_ahead=16)
        depth=EntroPackSlabReader._look_ahead
        self.assertEqual(depth(reader),16)
        reader._lap=1
        self.assertEqual(depth(reader),48)
        for n in (1,4,8,16):
            reader.prefetch_ahead=reader._fixed_window=n
            for lap in (0,1):
                for long_video in (False,True):
                    reader._lap,reader.long_video=lap,long_video
                    self.assertEqual(depth(reader),n)

    def test_retained_only(self):
        import torch
        block=torch.zeros(8,dtype=torch.uint8)
        cpu=torch.device("cpu")
        ep={"ep:test":({"x":block},{},{})}
        other={("q",1):{"x":block}}
        with patch.object(kept_ram,"_ep_state",ep),patch.object(kept_ram,"_packs",other),patch.object(kept_ram,"KEEP",True):
            for limit in [(0,0),(96,12),(96,50)]:
                with patch.object(handoff.advisor,"_detect_ram",return_value=limit):
                    self.assertEqual(handoff.check_handoff(cpu,"test"),0)
                    self.assertIn("ep:test",ep)
            with patch.object(handoff.advisor,"_detect_ram",return_value=(96,8)):
                self.assertEqual(handoff.check_handoff(cpu,"test"),8)
                self.assertEqual(handoff.check_handoff(cpu,"test"),0)
            self.assertTrue(kept_ram.KEEP)
            self.assertTrue(other)
            self.assertFalse(ep)

    def test_callback(self):
        import ast
        from pathlib import Path
        tree=ast.parse(Path("nodes.py").read_text(encoding="utf8"))
        sampler=next(n for n in tree.body if getattr(n,"name",None)=="MAGI2Sampler")
        callback=next(n.value for n in ast.walk(sampler) if isinstance(n,ast.keyword) and n.arg=="film_cb")
        gate=compile(ast.Expression(callback),"preview","eval")
        for metrics in (True,False):
            for film in (True,False):
                for uid in (None,"4"):
                    result=eval(gate,dict(emit=metrics,film_preview=film,unique_id=uid,_on_film=object()))
                    self.assertEqual(result is not None,film and uid is not None)
