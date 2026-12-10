import hashlib
import importlib.util
import io
from pathlib import Path
import tarfile
import unittest
import zipfile

spec = importlib.util.spec_from_file_location("audit", Path(__file__).with_name("audit-icc-archives.py"))
audit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audit)


def icc(mark):
    data = bytearray(132)
    data[:4] = len(data).to_bytes(4, "big")
    data[12:20] = b"prtrCMYK"
    data[36:40] = b"acsp"
    data[-1] = mark
    return bytes(data)


def zipped(name, data):
    out = io.BytesIO()
    with zipfile.ZipFile(out, "w", compression=zipfile.ZIP_DEFLATED) as z:
        z.writestr(name, data)
    return out.getvalue()


class ArchiveTests(unittest.TestCase):
    def setUp(self):
        sha = lambda n: hashlib.sha256(icc(n)).hexdigest()
        self.inspector = audit.Inspector({"profiles": [
            {"sha256": sha(1), "condition": "A", "disposition": "trial"},
            {"sha256": sha(2), "condition": "B", "disposition": "isolated"}],
            "retired": [{"sha256": sha(3)}]})

    def codes(self):
        return {x["code"] for x in self.inspector.report()["issues"]}

    def test_trial(self):
        self.inspector.inspect(zipped("a.bin", icc(1)), "proof.zip")
        self.assertTrue(self.inspector.report()["passed"])
        self.assertEqual(len(self.inspector.profiles), 1)

    def test_nested_retired(self):
        self.inspector.inspect(zipped("inner.zip", zipped("renamed.dat", icc(3))), "outer.zip")
        self.assertIn("retired-profile", self.codes())

    def test_embedded_isolated(self):
        self.inspector.inspect(b"prefix" + icc(2) + b"suffix", "asset.bin")
        self.assertIn("isolated-profile", self.codes())
        self.assertEqual(self.inspector.profiles[0]["offset"], 6)

    def test_unknown(self):
        self.inspector.inspect(icc(4), "asset.bin")
        self.assertIn("unknown-profile", self.codes())

    def test_invalid_archive(self):
        self.inspector.inspect(b"garbage", "bad.zip")
        self.assertIn("unsupported-or-invalid-archive", self.codes())

    def test_invalid_profile(self):
        self.inspector.inspect(b"garbage", "bad.icc")
        self.assertIn("malformed-icc-file", self.codes())

    def test_tar(self):
        out = io.BytesIO()
        with tarfile.open(fileobj=out, mode="w:gz") as t:
            info = tarfile.TarInfo("old.dat")
            info.size = len(icc(3))
            t.addfile(info, io.BytesIO(icc(3)))
        self.inspector.inspect(out.getvalue(), "old.tgz")
        self.assertIn("retired-profile", self.codes())

    def test_limit(self):
        data = zipped("file.bin", icc(1))
        self.inspector.inspect(data, "nested.zip", depth=audit.MAX_DEPTH)
        self.assertIn("archive-depth-limit", self.codes())

    def test_size_limit(self):
        self.assertIsNone(self.inspector.read(io.BytesIO(b""), audit.MAX_FILE + 1, "large"))
        self.assertIn("inspection-limit", self.codes())


if __name__ == "__main__":
    unittest.main()
