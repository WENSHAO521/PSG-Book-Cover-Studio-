import hashlib
import importlib.util
from pathlib import Path
import struct
import sys
import unittest
import zlib

sys.path.insert(0, str(Path(__file__).parent))
import icc_image_extract as images

spec = importlib.util.spec_from_file_location("audit", Path(__file__).with_name("audit-icc-archives.py"))
audit = importlib.util.module_from_spec(spec)
spec.loader.exec_module(audit)


def profile(mark):
    data = bytearray(132)
    data[:4] = len(data).to_bytes(4, "big")
    data[12:20] = b"prtrCMYK"
    data[36:40] = b"acsp"
    data[-1] = mark
    return bytes(data)


def chunk(kind, payload):
    return struct.pack(">I", len(payload)) + kind + payload + struct.pack(">I", zlib.crc32(kind + payload))


def png(data):
    return images.PNG + chunk(b"iCCP", b"test\0\0" + zlib.compress(data)) + chunk(b"IEND", b"")


def app2(seq, count, data):
    payload = images.APP2 + bytes([seq, count]) + data
    return b"\xff\xe2" + struct.pack(">H", len(payload) + 2) + payload


class ImageTests(unittest.TestCase):
    def test_png(self):
        self.assertEqual(images.extract(png(profile(1)), 1024), [("PNG-iCCP", profile(1))])

    def test_png_limit(self):
        with self.assertRaises(ValueError):
            images.extract(png(b"x" * 1000), 100)

    def test_png_crc(self):
        data = bytearray(png(profile(1)))
        data[-13] ^= 1
        with self.assertRaises(ValueError):
            images.extract(bytes(data), 1024)

    def test_jpeg_out_of_order(self):
        p = profile(1)
        data = images.JPEG + app2(2, 2, p[60:]) + app2(1, 2, p[:60]) + b"\xff\xd9"
        self.assertEqual(images.extract(data, 1024), [("JPEG-APP2", p)])

    def test_jpeg_missing(self):
        with self.assertRaises(ValueError):
            images.extract(images.JPEG + app2(2, 2, b"abc") + b"\xff\xd9", 1024)

    def test_jpeg_duplicate(self):
        with self.assertRaises(ValueError):
            images.extract(images.JPEG + app2(1, 2, b"a") + app2(1, 2, b"b") + b"\xff\xd9", 1024)

    def test_archive_integration(self):
        sha = lambda p: hashlib.sha256(p).hexdigest()
        i = audit.Inspector({"profiles": [{"sha256": sha(profile(1)), "condition": "A", "disposition": "trial"}],
                             "retired": [{"sha256": sha(profile(2))}]})
        i.inspect(png(profile(2)), "renamed.bin")
        self.assertIn("retired-profile", {x["code"] for x in i.findings})


if __name__ == "__main__":
    unittest.main()
