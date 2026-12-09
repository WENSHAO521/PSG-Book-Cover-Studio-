import hashlib
import importlib.util
from pathlib import Path
import tempfile
import unittest

import pikepdf

spec = importlib.util.spec_from_file_location("audit", Path(__file__).with_name("audit-pdf-icc.py"))
audit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audit)


def icc(mark):
    data = bytearray(132)
    data[:4] = len(data).to_bytes(4, "big")
    data[12:20] = b"prtrCMYK"
    data[36:40] = b"acsp"
    data[-1] = mark
    return bytes(data)


class PdfTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.path = Path(tmp.name) / "proof.pdf"
        sha = lambda n: hashlib.sha256(icc(n)).hexdigest()
        self.manifest = {"profiles": [{"sha256": sha(1), "condition": "A", "disposition": "trial"},
                                      {"sha256": sha(2), "condition": "B", "disposition": "isolated"}],
                         "retired": [{"sha256": sha(3)}]}

    def make(self, data, both=True):
        with pikepdf.Pdf.new() as pdf:
            page = pdf.add_blank_page()
            stream = pdf.make_stream(data)
            stream["/N"] = 4
            intent = pikepdf.Dictionary(Type=pikepdf.Name("/OutputIntent"),
                                        S=pikepdf.Name("/GTS_PDFX"),
                                        OutputConditionIdentifier="Synthetic",
                                        DestOutputProfile=stream)
            pdf.Root["/OutputIntents"] = pikepdf.Array([intent])
            if both:
                page.obj["/Resources"] = pikepdf.Dictionary(
                    ColorSpace=pikepdf.Dictionary(CS0=pikepdf.Array([pikepdf.Name("/ICCBased"), stream])))
            pdf.save(self.path, compress_streams=True)

    def test_trial_shared_profile(self):
        self.make(icc(1))
        result = audit.inspect(self.path, self.manifest)
        self.assertTrue(result["passed"])
        self.assertEqual(len(result["profiles"]), 1)
        self.assertEqual(set(result["profiles"][0]["roles"]), {"ICCBased", "DestOutputProfile"})

    def test_retired(self):
        self.make(icc(3))
        self.assertIn("retired-profile", {x["code"] for x in audit.inspect(self.path, self.manifest)["issues"]})

    def test_isolated(self):
        self.make(icc(2), both=False)
        self.assertIn("isolated-profile", {x["code"] for x in audit.inspect(self.path, self.manifest)["issues"]})

    def test_malformed(self):
        self.make(b"invalid")
        self.assertIn("malformed-profile", {x["code"] for x in audit.inspect(self.path, self.manifest)["issues"]})

    def test_unknown(self):
        self.make(icc(4))
        self.assertIn("unknown-profile", {x["code"] for x in audit.inspect(self.path, self.manifest)["issues"]})


if __name__ == "__main__":
    unittest.main()
