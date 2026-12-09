import importlib.util
from pathlib import Path
import subprocess
import tempfile
import unittest

spec = importlib.util.spec_from_file_location("history", Path(__file__).with_name("audit-legacy-icc-history.py"))
history = importlib.util.module_from_spec(spec)
spec.loader.exec_module(history)


class HistoryTests(unittest.TestCase):
    def test_deleted_and_renamed_blob_still_reachable(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            def git(*args):
                return subprocess.check_output(["git", "-C", tmp, *args], stderr=subprocess.STDOUT).decode().strip()
            git("init")
            git("config", "user.email", "test@example.invalid")
            git("config", "user.name", "Synthetic test")
            (root / "old.icc").write_bytes(b"synthetic retired profile")
            blob = git("hash-object", "old.icc")
            git("add", ".")
            git("commit", "-m", "old")
            git("mv", "old.icc", "renamed.bin")
            git("commit", "-m", "rename")
            retired = [{"gitBlob": blob, "path": "old.icc"}]
            self.assertTrue(history.audit(root, retired)["reachableRetired"][0]["atHead"])
            git("rm", "renamed.bin")
            git("commit", "-m", "delete")
            result = history.audit(root, retired)
            self.assertEqual(result["headRetiredCount"], 0)
            self.assertEqual(result["reachableRetired"][0]["gitBlob"], blob)
            self.assertFalse(result["shallow"])
            self.assertEqual(result["status"], "historical-matches")


if __name__ == "__main__":
    unittest.main()
