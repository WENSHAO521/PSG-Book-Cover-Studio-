#!/usr/bin/env python3
"""Small independent fixtures for read-only delivery inventory."""
import importlib.util
import json
from pathlib import Path
import subprocess
import tempfile
import unittest

spec=importlib.util.spec_from_file_location("delivery",Path(__file__).with_name("audit-built-delivery.py"))
delivery=importlib.util.module_from_spec(spec)
spec.loader.exec_module(delivery)

class DeliveryTest(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root=Path(self.temp.name).resolve()
        def write(name,data):
            p=self.root/name
            p.parent.mkdir(parents=True,exist_ok=True)
            p.write_bytes(data)
        write("LICENSE",b"Fixture license text\n")
        write("NOTICE",b"Fixture notice text\n")
        write("package-lock.json",b"{}\n")
        write("worker/fontsource.mjs",b"export default {};\n")
        write("wrangler.jsonc",json.dumps({"assets":{"directory":"./dist"},"main":"worker/fontsource.mjs"}).encode())
        write("src/asset.bin",b"fixture asset")
        source=delivery.fingerprints(self.root/"src/asset.bin")
        write("config/resource-license-inventory.json",json.dumps({"schemaVersion":1,"assets":[{"path":"src/asset.bin","size":source["bytes"],"gitBlob":source["gitBlob"],"license":None,"status":"review-required"}]}).encode())
        write("dist/index.html",b"<html>fixture</html>")
        write("dist/asset-hash.bin",b"fixture asset")
        write("dist/legal/LICENSE.txt",b"Fixture license text\n")
        write(".gitignore",b"dist/\n")
        for cmd in (["git","init","-q"],["git","add","."],["git","-c","user.email=test@example.invalid","-c","user.name=Test","commit","-qm","fixture"]):
            subprocess.run(cmd,cwd=self.root,check=True)

    def test_exact_bytes_and_notice_gap(self):
        r=delivery.inspect(self.root,self.root/"dist")
        self.assertFalse(r["releaseReady"])
        self.assertEqual(r["fileCount"],3)
        self.assertEqual(r["exactManagedAssetMatches"],1)
        self.assertEqual(r["rootDocuments"][0]["exactDistPaths"],["legal/LICENSE.txt"])
        self.assertEqual(r["findings"],[{"code":"exact-root-document-not-found-in-dist","document":"NOTICE"}])
        self.assertEqual(r["wrangler"]["workerSourceEntry"]["path"],"worker/fontsource.mjs")

    def test_symlink_rejected(self):
        (self.root/"dist/unsafe").symlink_to(self.root/"NOTICE")
        with self.assertRaises(ValueError):
            delivery.inspect(self.root,self.root/"dist")

    def test_dirty_tracked_checkout_rejected(self):
        (self.root/"NOTICE").write_text("changed")
        with self.assertRaisesRegex(ValueError,"Tracked checkout changed"):
            delivery.inspect(self.root,self.root/"dist")

if __name__=="__main__":
    unittest.main()
