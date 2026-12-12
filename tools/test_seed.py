import unittest
from pathlib import Path
import copy
import contextlib
import csv
import io
import tempfile
import shutil
import dotvibe as dv
import coverage_map as cm
import fixture

class SeedTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data=dv.project(dv.BASE)
    def test_graph(self):
        rows=list(csv.DictReader(io.StringIO(cm.matrix(self.data))))
        self.assertEqual({r['requirement'] for r in rows},set(self.data['requirements']))
        self.assertEqual({r['spec'] for r in rows},set(self.data['specs']))
        self.assertTrue(all(r['related_procedures'] and r['agentic_test'] for r in rows))
        self.assertTrue(all(self.data['tickets'][r['task']]['kind']=='task' for r in rows))
    def test_start(self):
        self.assertEqual(self.data['releases']['VER-001']['tasks'][0],'DV-200')
        self.assertFalse(self.data['tickets']['DV-200']['depends_on'])
        out=io.StringIO()
        with contextlib.redirect_stdout(out):
            cm.brief(self.data,'DV-200')
        for s in ('AG-200','REQ-PROTO-001','SPEC-PROTO-001','DV-026','Ticket: DV-200'):
            self.assertIn(s,out.getvalue())
    def test_no_missing_case(self):
        d=copy.deepcopy(self.data)
        del d['agentic']['AG-226']
        with self.assertRaisesRegex(ValueError,'AG-226'):cm.validate(d)
    def test_stale_spec(self):
        d=copy.deepcopy(self.data)
        d['specs']['SPEC-PROTO-001']['revision']+=1
        with self.assertRaisesRegex(ValueError,'stale spec'):cm.validate(d)
    def test_wrong_owner(self):
        d=copy.deepcopy(self.data)
        d['agentic']['AG-201']['tickets']=['DV-200']
        with self.assertRaisesRegex(ValueError,'wrong case owner'):cm.validate(d)
    def test_broken_parent(self):
        d=copy.deepcopy(self.data)
        d['tickets']['DV-026']['children'].remove('DV-200')
        with self.assertRaisesRegex(ValueError,'child list|parent'):cm.validate(d)
    def test_unlisted_task(self):
        d=copy.deepcopy(self.data)
        d['releases']['VER-002']['tasks'].pop()
        with self.assertRaisesRegex(ValueError,'incorrect tasks'):cm.validate(d)
    def test_release_gate(self):
        d=copy.deepcopy(self.data)
        d['agentic']['AG-R1']['tickets'].pop()
        with self.assertRaisesRegex(ValueError,'wrong gate'):cm.validate(d)
    @unittest.skipUnless(shutil.which('git'),'Git is needed for fixture checks')
    def test_two_branch_fixture(self):
        with tempfile.TemporaryDirectory() as d:
            data=fixture.create(d)
            self.assertNotEqual(data['heads']['main'],data['heads']['trial'])
            self.assertFalse((Path(d)/'button-lab/startup.txt').exists())
            self.assertIsNone(data['remote'])
            with self.assertRaises(FileExistsError):fixture.create(d)
