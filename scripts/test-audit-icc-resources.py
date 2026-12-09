"""Synthetic fixtures only; no third-party ICC bytes required."""
import hashlib
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

spec = importlib.util.spec_from_file_location("audit", Path(__file__).with_name("audit-icc-resources.py"))
audit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audit)


def profile(marker):
    data = bytearray(132)
    data[:4] = len(data).to_bytes(4, "big")
    data[12:20] = b"prtrCMYK"
    data[36:40] = b"acsp"
    data[-1] = marker
    return bytes(data)


def record(path, data, condition, disposition):
    return {"path": path, "sha256": hashlib.sha256(data).hexdigest(), "size": len(data),
            "condition": condition, "disposition": disposition, "license": "CC0-1.0",
            "source": "https://example.invalid/profile"}


class AuditTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.trial, self.isolated, self.old = (profile(n) for n in (1, 2, 3))
        self.manifest = {"schemaVersion": 1, "licenseDocument": "icc/LICENSE",
                         "profiles": [record("icc/a.icc", self.trial, "A", "trial"),
                                      record("icc/b.icc", self.isolated, "B", "isolated")],
                         "retired": [record("icc/old.icc", self.old, "OLD", "retired")]}
        self.write("asset-hashed.icc", self.trial)

    def write(self, name, data):
        p = self.root / name
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(data)

    def codes(self, mode="dist"):
        return {r["code"] for r in audit.audit(self.root, self.manifest, mode)["issues"]}

    def test_dist_clean(self):
        self.assertEqual(self.codes(), set())

    def test_retired_renamed(self):
        self.write("renamed.bin", self.old)
        self.assertIn("retired-profile", self.codes())

    def test_unknown_renamed(self):
        self.write("unknown.dat", profile(4))
        self.assertIn("unknown-profile", self.codes())

    def test_isolated_renamed(self):
        self.write("isolated.bin", self.isolated)
        self.assertIn("isolated-profile-distributed", self.codes())

    def test_duplicate(self):
        self.write("duplicate.icm", self.trial)
        self.assertIn("duplicate-profile", self.codes())

    def test_missing_and_tampered(self):
        self.write("asset-hashed.icc", profile(5))
        self.assertEqual(self.codes(), {"missing-profile", "unknown-profile"})

    def test_source_paths_and_license(self):
        (self.root / "asset-hashed.icc").unlink()
        self.write("icc/a.icc", self.trial)
        self.write("icc/b.icc", self.isolated)
        for p in ("LICENSE", "NOTICE", "icc/LICENSE"):
            self.write(p, b"notice")
        self.assertEqual(self.codes("source"), set())
        (self.root / "icc/a.icc").rename(self.root / "icc/moved.icc")
        self.assertIn("unexpected-source-path", self.codes("source"))
        (self.root / "NOTICE").unlink()
        self.assertIn("missing-license-document", self.codes("source"))

    def test_manifest_conflict(self):
        self.manifest["retired"][0]["sha256"] = self.manifest["profiles"][0]["sha256"]
        p = self.root / "manifest.json"
        p.write_text(json.dumps(self.manifest), encoding="utf-8")
        with self.assertRaises(ValueError):
            audit.load_manifest(p)

    def test_symlink(self):
        try:
            (self.root / "link").symlink_to(self.root / "asset-hashed.icc")
        except (OSError, NotImplementedError):
            self.skipTest("Symlinks unsupported")
        self.assertIn("non-regular-file", self.codes())


if __name__ == "__main__":
    unittest.main()
