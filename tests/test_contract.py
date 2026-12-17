"""Offline state transitions. The VM and network are exercised separately on Studionet."""
import json
import unittest
from types import SimpleNamespace
from pathlib import Path

class Return:
    def __init__(self, value):
        self.calldata = value


def consensus(observe, validator):
    value = observe()
    assert not validator(Return('[]'))
    assert validator(Return(value))
    return value


def load(name):
    public = SimpleNamespace(view=lambda f:f, write=lambda f:f)
    gl = SimpleNamespace(Contract=object, public=public, message=SimpleNamespace(sender_address='A'),
                         vm=SimpleNamespace(Return=Return, run_nondet_unsafe=consensus))
    scope = dict(gl=gl, TreeMap=dict, u256=int)
    src = Path('contracts',name+'.py').read_text().replace('from genlayer import *','')
    exec(src,scope)
    return gl,scope


class Sheet(unittest.TestCase):
    def setUp(self):
        self.gl, self.env = load('versefold')
        self.rows = json.loads(Path('sonnet.json').read_text())
        self.env['fetch'] = lambda url: self.rows
        self.c = self.env['VerseFold']()
        self.c.sheets = {}
        self.c.begin(18, 0, [0, 2])

    def test_seats_and_finality(self):
        with self.assertRaisesRegex(ValueError,'PASS_THE_PAGE'):
            self.c.fold('1',1,1,[0,1])
        self.gl.message.sender_address='B'
        self.c.fold('1',1,1,[0,1])
        self.gl.message.sender_address='C'
        with self.assertRaisesRegex(ValueError,'RESERVED_SEAT'):
            self.c.fold('1',2,2,[0,1])
        for i,who in enumerate('AB',2):
            self.gl.message.sender_address=who
            self.c.fold('1',i,i,[0,1])
        self.assertEqual(json.loads(self.c.inspect('1'))['status'],'BOUND')
        with self.assertRaisesRegex(ValueError,'CLOSED'):
            self.c.fold('1',4,4,[0,1])

    def test_text_drift(self):
        self.gl.message.sender_address='B'
        self.rows[0]['lines'][2]='A new third line'
        with self.assertRaisesRegex(ValueError,'EDITION_CHANGED'):
            self.c.fold('1',1,1,[0,2])
        self.assertEqual(json.loads(self.c.inspect('1'))['status'],'OPEN')

    def test_indices(self):
        for pos in [[1,1],[2,1],[-1,1],[0,88],[1]]:
            with self.assertRaises(ValueError):
                self.env['cut']('one two three four',pos)
        with self.assertRaisesRegex(ValueError,'BAD_START'):
            self.c.begin(18,11,[0,1])
