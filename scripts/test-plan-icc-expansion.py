import importlib.util
from pathlib import Path
import tempfile
import unittest
import zipfile

spec = importlib.util.spec_from_file_location("plan", Path(__file__).with_name("plan-icc-expansion.py"))
plan = importlib.util.module_from_spec(spec)
spec.loader.exec_module(plan)


class PlanTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = Path(tmp.name)
        self.archive = root / "ref.zip"
        self.mapping = root / "mapping.icc"
        data = b"synthetic reference"
        with zipfile.ZipFile(self.archive, "w") as z:
            z.writestr("FOGRA56.txt", data)
        rgb = bytearray(128)
        rgb[:4] = len(rgb).to_bytes(4, "big")
        rgb[16:20] = b"RGB "
        rgb[36:40] = b"acsp"
        self.mapping.write_bytes(rgb)
        self.config = {"source":{"archiveSha256":plan.digest(self.archive.read_bytes())},
                       "candidates":[{"condition":"FOGRA56","reference":{"member":"FOGRA56.txt",
                       "size":len(data),"sha256":plan.digest(data),"descriptor":"FOGRA56","count":1617},
                       "parameters":{"generationTac":290,"acceptanceTac":300,"maxK":100,
                       "gcr":[0,0.2,1,1,0.7]}}]}

    def make(self):
        return plan.make_plan(self.config,"FOGRA56",self.archive,self.mapping)

    def test_valid(self):
        r = self.make()
        self.assertFalse(r["releaseAllowed"])
        self.assertIn("290",r["commands"][1])
        self.assertEqual(r["referenceCount"],1617)

    def test_archive_changed(self):
        self.archive.write_bytes(b"bad")
        with self.assertRaises(ValueError):
            self.make()

    def test_member_changed(self):
        self.config["candidates"][0]["reference"]["sha256"] = "0"*64
        with self.assertRaises(ValueError):
            self.make()

    def test_invalid_limits(self):
        self.config["candidates"][0]["parameters"]["generationTac"] = 301
        with self.assertRaises(ValueError):
            self.make()

    def test_invalid_mapping(self):
        self.mapping.write_bytes(b"not an ICC")
        with self.assertRaises(ValueError):
            self.make()


if __name__ == "__main__":
    unittest.main()
