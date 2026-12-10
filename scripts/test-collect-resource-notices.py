import hashlib
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

spec = importlib.util.spec_from_file_location("notices", Path(__file__).with_name("collect-resource-notices.py"))
notices = importlib.util.module_from_spec(spec)
spec.loader.exec_module(notices)


class NoticeTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name) / "repo"
        self.root.mkdir()
        self.output = Path(self.tmp.name) / "out"
        self.lock = {"packages": {"": {}, "node_modules/example": {"version": "1", "license": "MIT"},
                                  "node_modules/dev": {"version": "2", "dev": True},
                                  "node_modules/optional": {"version": "3", "optional": True}}}
        self.put("package-lock.json", json.dumps(self.lock).encode())
        self.put("node_modules/example/package.json", b'{"version":"1","license":"MIT"}')
        self.put("node_modules/example/LICENSE", b"original notice\n")
        for path in notices.LOCAL:
            self.put(path, b"local notice\n")

    def put(self, rel, data):
        p = self.root / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(data)

    def test_collection(self):
        report = notices.collect(self.root, self.output)
        self.assertEqual(report["findings"], [])
        self.assertEqual(len(report["packages"]), 2)
        row = report["packages"][0]
        self.assertEqual((self.output / row["notices"][0]["file"]).read_bytes(), b"original notice\n")
        self.assertEqual(report["packages"][1]["status"], "optional-not-installed")

    def test_missing_notice(self):
        (self.root / "node_modules/example/LICENSE").unlink()
        report = notices.collect(self.root, self.output)
        self.assertIn("no-root-notice-document", {x["code"] for x in report["findings"]})

    def test_metadata_mismatch(self):
        self.put("node_modules/example/package.json", b'{"version":"2","license":"MIT"}')
        report = notices.collect(self.root, self.output)
        self.assertIn("package-metadata-mismatch", {x["code"] for x in report["findings"]})

    def upstream_fixture(self):
        (self.root / "node_modules/example/LICENSE").unlink()
        self.lock["packages"]["node_modules/example"]["integrity"] = "sha512-synthetic-fixture"
        self.put("package-lock.json", json.dumps(self.lock).encode())
        data = b"exact upstream notice\n"
        local = "docs/third-party-notices/example-LICENSE"
        self.put(local, data)
        row = {"package": "example", "version": "1", "declaredLicense": "MIT",
               "lockIntegrity": "sha512-synthetic-fixture", "commit": "1"*40,
               "gitBlob": hashlib.sha1(b"blob " + str(len(data)).encode() + b"\0" + data).hexdigest(),
               "localPath": local}
        self.put(notices.UPSTREAM_PROVENANCE, json.dumps({"schemaVersion": 1, "noticeEvidence": [row]}).encode())
        return row, local, data

    def test_exact_upstream_notice_candidate(self):
        _, _, data = self.upstream_fixture()
        report = notices.collect(self.root, self.output)
        row = report["packages"][0]
        self.assertEqual(row["status"], "upstream-notice-candidate-review-required")
        self.assertEqual(row["noticeOrigin"], "exact-upstream-candidate-not-package-root")
        self.assertEqual(report["findings"], [])
        self.assertEqual((self.output / row["notices"][0]["file"]).read_bytes(), data)

    def test_upstream_notice_tampering_rejected(self):
        _, local, _ = self.upstream_fixture()
        self.put(local, b"altered notice")
        report = notices.collect(self.root, self.output)
        self.assertEqual(report["packages"][0]["notices"], [])
        self.assertIn("package-notice-unavailable", {x["code"] for x in report["findings"]})

    def test_upstream_notice_wrong_version_rejected(self):
        row, _, _ = self.upstream_fixture()
        row["version"] = "2"
        self.put(notices.UPSTREAM_PROVENANCE, json.dumps({"schemaVersion": 1, "noticeEvidence": [row]}).encode())
        report = notices.collect(self.root, self.output)
        self.assertEqual(report["packages"][0]["notices"], [])
        self.assertIn("package-notice-unavailable", {x["code"] for x in report["findings"]})

    def test_upstream_notice_wrong_integrity_rejected(self):
        row, _, _ = self.upstream_fixture()
        row["lockIntegrity"] = "sha512-wrong"
        self.put(notices.UPSTREAM_PROVENANCE, json.dumps({"schemaVersion": 1, "noticeEvidence": [row]}).encode())
        report = notices.collect(self.root, self.output)
        self.assertEqual(report["packages"][0]["notices"], [])
        self.assertIn("package-notice-unavailable", {x["code"] for x in report["findings"]})

    def lcms_fixture(self):
        from unittest.mock import patch
        core = b"exact core notice"
        wrapper = b"exact wrapper notice"
        wasm = b"fixture wasm"
        pins = {
            "lockIntegrity": "sha512-lcms-fixture",
            "wasmSha256": hashlib.sha256(wasm).hexdigest(),
            "wrapperNoticeSha256": hashlib.sha256(wrapper).hexdigest(),
            "sha256": hashlib.sha256(core).hexdigest(),
            "bytes": len(core),
        }
        patcher = patch.dict(notices.LCMS_CORE, pins)
        patcher.start()
        self.addCleanup(patcher.stop)
        self.lock["packages"]["node_modules/lcms-wasm"] = {"version":"1.0.5","license":"MIT","integrity":pins["lockIntegrity"]}
        self.put("package-lock.json", json.dumps(self.lock).encode())
        self.put("node_modules/lcms-wasm/package.json", b'{"name":"lcms-wasm","version":"1.0.5","license":"MIT"}')
        self.put("node_modules/lcms-wasm/LICENSE.md", wrapper)
        self.put("node_modules/lcms-wasm/dist/lcms.wasm", wasm)
        self.put(notices.LCMS_CORE["localPath"], core)
        return core

    def test_lcms_core_notice_bound_to_installed_release(self):
        core = self.lcms_fixture()
        report = notices.collect(self.root, self.output)
        row = next(r for r in report["packages"] if r["path"]=="node_modules/lcms-wasm")
        self.assertEqual(report["findings"], [])
        self.assertEqual(row["status"], "core-notice-scope-review-required")
        self.assertEqual(len(row["notices"]), 2)
        self.assertEqual((self.output / row["notices"][1]["file"]).read_bytes(), core)

    def test_lcms_core_notice_tampering_rejected(self):
        self.lcms_fixture()
        self.put(notices.LCMS_CORE["localPath"], b"altered")
        report = notices.collect(self.root, self.output)
        self.assertIn("package-notice-unavailable", {x["code"] for x in report["findings"]})

    def test_lcms_core_wrong_wasm_rejected(self):
        self.lcms_fixture()
        self.put("node_modules/lcms-wasm/dist/lcms.wasm", b"altered")
        report = notices.collect(self.root, self.output)
        self.assertIn("package-notice-unavailable", {x["code"] for x in report["findings"]})

    def composite_fixture(self, name):
        from unittest.mock import patch
        slot = "node_modules/" + name
        license = "MIT AND Apache-2.0" if name == "opencc-js" else "(MIT AND Zlib)"
        files = {"LICENSE": b"original MIT notice"}
        sources = {}
        pin = {"version":"1", "license":license, "integrity":"sha512-fixture"}
        if name == "opencc-js":
            files.update({"LICENSES/Apache-2.0.txt":b"Apache text", "THIRD_PARTY_LICENSES.md":b"attribution"})
        else:
            header = b"// (C) Original author\n// This notice may not be removed\n"
            for source in ("inflate.js","deflate.js"):
                data = b"'use strict';\n" + header + b"var x = 1;\n"
                self.put(slot + "/lib/zlib/" + source, data)
                sources[source] = hashlib.sha256(data).hexdigest()
            pin.update({"sources":sources,"header":(len(header),hashlib.sha256(header).hexdigest())})
        pin["notices"] = {p:(len(v),hashlib.sha256(v).hexdigest()) for p,v in files.items()}
        for path,data in files.items():
            self.put(slot+"/"+path,data)
        patcher=patch.dict(notices.COMPOSITE_PINS,{slot:pin})
        patcher.start()
        self.addCleanup(patcher.stop)
        self.lock["packages"][slot] = {"version":"1","license":license,"integrity":pin["integrity"]}
        self.put("package-lock.json",json.dumps(self.lock).encode())
        self.put(slot+"/package.json",json.dumps({"name":name,"version":"1","license":license}).encode())
        return slot

    def test_opencc_all_three_original_notices(self):
        slot=self.composite_fixture("opencc-js")
        r=notices.collect(self.root,self.output)
        row=next(p for p in r["packages"] if p["path"]==slot)
        self.assertEqual(r["findings"],[])
        self.assertEqual(len(row["notices"]),3)
        self.assertEqual(row["status"],"composite-notice-scope-review-required")

    def test_opencc_missing_nested_notice_rejected_atomically(self):
        slot=self.composite_fixture("opencc-js")
        (self.root/slot/"LICENSES/Apache-2.0.txt").unlink()
        r=notices.collect(self.root,self.output)
        self.assertEqual(next(p for p in r["packages"] if p["path"]==slot)["notices"],[])
        self.assertIn("package-notice-unavailable",{f["code"] for f in r["findings"]})

    def test_opencc_wrong_integrity_rejected(self):
        slot=self.composite_fixture("opencc-js")
        self.lock["packages"][slot]["integrity"]="wrong"
        self.put("package-lock.json",json.dumps(self.lock).encode())
        r=notices.collect(self.root,self.output)
        self.assertEqual(next(p for p in r["packages"] if p["path"]==slot)["notices"],[])
        self.assertIn("package-notice-unavailable",{f["code"] for f in r["findings"]})

    def test_pako_source_headers_preserved_and_deduplicated(self):
        slot=self.composite_fixture("pako")
        r=notices.collect(self.root,self.output)
        row=next(p for p in r["packages"] if p["path"]==slot)
        self.assertEqual(r["findings"],[])
        self.assertEqual(len(row["notices"]),3)
        headers=[n for n in row["notices"] if n["evidence"]["kind"]=="original-source-notice-excerpt"]
        self.assertEqual(len(headers),2)
        self.assertEqual(len({n["sha256"] for n in headers}),1)
        self.assertEqual((self.output/headers[0]["file"]).read_bytes(),b"// (C) Original author\n// This notice may not be removed\n")
        self.assertEqual(headers[0]["evidence"]["startLine"],2)

    def test_pako_changed_source_rejected_atomically(self):
        slot=self.composite_fixture("pako")
        path=self.root/slot/"lib/zlib/inflate.js"
        path.write_bytes(path.read_bytes()+b"// altered")
        r=notices.collect(self.root,self.output)
        self.assertEqual(next(p for p in r["packages"] if p["path"]==slot)["notices"],[])
        self.assertIn("package-notice-unavailable",{f["code"] for f in r["findings"]})

    def test_opencc_nested_symlink_rejected(self):
        slot=self.composite_fixture("opencc-js")
        path=self.root/slot/"LICENSES/Apache-2.0.txt"
        path.unlink()
        path.symlink_to(self.root/slot/"LICENSE")
        r=notices.collect(self.root,self.output)
        self.assertEqual(next(p for p in r["packages"] if p["path"]==slot)["notices"],[])
        self.assertIn("package-notice-unavailable",{f["code"] for f in r["findings"]})

    def katex_fixture(self):
        from unittest.mock import patch
        import katex_review_notices as k
        slot=k.SLOT
        mit=b"MIT code notice"
        ofl=b"compiled font notice"
        font=b"test font bytes"
        path=slot+"/dist/fonts/KaTeX_Main-Regular.ttf"
        self.put(slot+"/LICENSE",mit)
        self.put(k.PIN["notice"],ofl)
        self.put(path,font)
        pin={"version":"1","integrity":"sha512-fixture","mitSha":k.sha(mit),
             "noticeSha":k.sha(ofl),"noticeBytes":len(ofl),"fonts":1,"families":1}
        manifest={"schemaVersion":1,"releaseReady":False,"distributionApproved":False,
            "version":"1","lockIntegrity":pin["integrity"],"upstreamCommit":k.PIN["commit"],
            "upstreamTree":k.PIN["tree"],"fontLicenseEvidence":"OFL-1.1",
            "programLicenseSha256":pin["mitSha"],"notice":{"sha256":pin["noticeSha"],"bytes":len(ofl)},
            "reservedFontNames":["KaTeX_Main"],"files":[{"path":path,"sha256":k.sha(font),
                "gitBlob":k.blob(font),"family":"KaTeX_Main"}]}
        raw=json.dumps(manifest).encode()
        self.put(k.PIN["manifest"],raw)
        pin["manifestBlob"]=k.blob(raw)
        patcher=patch.dict(k.PIN,pin)
        patcher.start()
        self.addCleanup(patcher.stop)
        self.lock["packages"][slot]={"version":"1","license":"MIT","integrity":pin["integrity"]}
        self.put("package-lock.json",json.dumps(self.lock).encode())
        self.put(slot+"/package.json",b'{"name":"katex","version":"1","license":"MIT"}')
        return k,slot,path

    def test_katex_separate_program_and_font_notices(self):
        k,slot,path=self.katex_fixture()
        r=notices.collect(self.root,self.output)
        row=next(p for p in r["packages"] if p["path"]==slot)
        self.assertEqual(r["findings"],[])
        self.assertEqual(row["status"],"font-notice-scope-review-required")
        self.assertEqual(len(row["notices"]),2)
        self.assertEqual(row["notices"][1]["evidence"]["fontLicense"],"OFL-1.1")

    def test_katex_changed_font_rejected_atomically(self):
        k,slot,path=self.katex_fixture()
        self.put(path,b"tampered font")
        r=notices.collect(self.root,self.output)
        self.assertEqual(next(p for p in r["packages"] if p["path"]==slot)["notices"],[])
        self.assertIn("package-notice-unavailable",{f["code"] for f in r["findings"]})

    def test_katex_changed_notice_rejected(self):
        k,slot,path=self.katex_fixture()
        self.put(k.PIN["notice"],b"tampered notice")
        r=notices.collect(self.root,self.output)
        self.assertEqual(next(p for p in r["packages"] if p["path"]==slot)["notices"],[])
        self.assertIn("package-notice-unavailable",{f["code"] for f in r["findings"]})

    def test_katex_changed_manifest_rejected(self):
        k,slot,path=self.katex_fixture()
        self.put(k.PIN["manifest"],b"{}")
        r=notices.collect(self.root,self.output)
        self.assertEqual(next(p for p in r["packages"] if p["path"]==slot)["notices"],[])
        self.assertIn("package-notice-unavailable",{f["code"] for f in r["findings"]})

    def test_inside_checkout_rejected(self):
        with self.assertRaises(ValueError):
            notices.collect(self.root, self.root / "out")

    def test_existing_output_rejected(self):
        self.output.mkdir()
        with self.assertRaises(ValueError):
            notices.collect(self.root, self.output)


if __name__ == "__main__":
    unittest.main()
