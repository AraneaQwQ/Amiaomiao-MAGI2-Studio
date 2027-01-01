import unittest
from backend.studio_policy import Phase, Window, budget


class PolicyTests(unittest.TestCase):
    def test_phase(self):
        p = Phase(1280, 128, 1408)
        self.assertEqual([p.select(i,8) for i in range(8)],
                         ['SageAttention']+['Sol Sparse']*6+['SageAttention'])
        self.assertEqual(p.ranges()[1], [18,22])
        p.reason = 'local'
        self.assertEqual(p.select(3,8), 'SageAttention')

    def test_window(self):
        w = Window()
        self.assertEqual(w.depth, 8)
        for i in range(1024):
            w.observe(i+1, .5)
        self.assertEqual(w.depth, 16)
        for i in range(2048):
            w.observe(1025+i, 0)
        self.assertEqual(w.depth, 2)
        w.memory(8<<30, 2<<30)
        self.assertEqual(w.limit, 1<<30)
        w.memory(1<<30, 2<<30)
        self.assertEqual(w.limit, 0)
        for i in range(128):
            w.observe(3073+i, .8)
        self.assertEqual(w.depth, 2)

    def test_simulation(self):
        self.assertIsNone(budget(12,None,2,0,5))
        self.assertEqual(budget(8,2,3,1,4),0)
        self.assertEqual(budget(32,10,4,7,12),9)
        self.assertEqual(budget(24,12,1,0,4),4)
