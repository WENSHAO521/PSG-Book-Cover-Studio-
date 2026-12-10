import hashlib
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

spec=importlib.util.spec_from_file_location("selection",Path(__file__).with_name("validate-notice-delivery-selection.py"))
m=importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

class SelectionTest(unittest.TestCase):
    def setUp(self):
        temp=tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root=Path(temp.name)
        (self.root/"documents").mkdir()
        data=b"fixture notice"
        self.digest=hashlib.sha256(data).hexdigest()
        (self.root/"documents"/self.digest).write_bytes(data)
        self.report={"lockfileSha256":"fixture","documents":[{"sha256":self.digest,"bytes":len(data),"file":"documents/"+self.digest}],
            "packages":[{"path":"node_modules/example","version":"1","installedVersion":"1","declaredLicense":"MIT",
                         "status":"review-required","notices":[{"sha256":self.digest}]}],"findings":[]}
        self.plan={"schemaVersion":1,"mode":"review-only","releaseReady":False,"distributionApproved":False,"lockfileSha256":"fixture",
            "selections":[{"resolutionPath":"node_modules/example","version":"1","noticeDigests":[self.digest],
                           "disposition":"candidate-only","selectedLicense":None}]}

    def run_selection(self):
        (self.root/"index.json").write_text(json.dumps(self.report))
        return m.validate(self.root,self.plan,"fixture")

    def test_valid_candidate(self):
        r=self.run_selection()
        self.assertFalse(r["releaseReady"])
        self.assertFalse(r["selectedPackages"][0]["deliveryApproved"])
        self.assertEqual(r["selectedUniqueDocuments"],1)

    def test_release_claim_rejected(self):
        self.plan["distributionApproved"]=True
        with self.assertRaises(ValueError): self.run_selection()

    def test_license_election_rejected(self):
        self.plan["selections"][0]["selectedLicense"]="MIT"
        with self.assertRaises(ValueError): self.run_selection()

    def test_foreign_notice_rejected(self):
        self.plan["selections"][0]["noticeDigests"]=["0"*64]
        with self.assertRaises(ValueError): self.run_selection()

    def test_tamper_rejected(self):
        (self.root/"documents"/self.digest).write_bytes(b"tampered")
        with self.assertRaises(ValueError): self.run_selection()

    def test_missing_notice_rejected(self):
        self.plan["selections"][0]["noticeDigests"]=[]
        with self.assertRaises(ValueError): self.run_selection()

    def test_finding_rejected(self):
        self.report["findings"]=[{"path":"node_modules/example","code":"unavailable"}]
        with self.assertRaises(ValueError): self.run_selection()

    def test_stale_lock_rejected(self):
        self.plan["lockfileSha256"]="stale"
        with self.assertRaises(ValueError): self.run_selection()

if __name__=="__main__": unittest.main()
