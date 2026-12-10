#!/usr/bin/env python3
"""Unit tests for the ICC build helpers (no ArgyllCMS needed).

    python3 -I scripts/icc-build/test_icc_build.py
"""
import hashlib
import json
from pathlib import Path
import sys
import unittest

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(HERE))
import colormath as cm  # noqa: E402
import iccbin  # noqa: E402


class DeltaE2000(unittest.TestCase):
    # Sharma, Wu & Dalal (2005) reference pairs.
    PAIRS = [
        ((50.0000, 2.6772, -79.7751), (50.0000, 0.0000, -82.7485), 2.0425),
        ((50.0000, -1.3802, -84.2814), (50.0000, 0.0000, -82.7485), 1.0000),
        ((50.0000, 2.4900, -0.0010), (50.0000, -2.4900, 0.0009), 7.1792),
        ((60.2574, -34.0099, 36.2677), (60.4626, -34.1751, 39.4387), 1.2644),
        ((2.0776, 0.0795, -1.1350), (0.9033, -0.0636, -0.5514), 0.9082),
    ]

    def test_reference_pairs(self):
        for a, b, expected in self.PAIRS:
            self.assertAlmostEqual(cm.de2000(a, b), expected, places=4)


class Cgats(unittest.TestCase):
    def test_round_trip(self):
        pairs = [((0, 0, 0, 0), (95.0, 1.0, -4.0)), ((100, 0, 0, 12.5), (55.12, -37.0, -50.0))]
        text = cm.write_cgats("T", "PSG", ["note"], pairs)
        back = cm.cmyk_lab(cm.read_cgats(text)[2])
        self.assertEqual(back[0][0], (0, 0, 0, 0))
        self.assertEqual(back[1][0], (100, 0, 0, 12.5))
        self.assertEqual(back[1][1], (55.12, -37.0, -50.0))

    def test_fogra_files_are_unmodified(self):
        src = json.loads((HERE / "sources.json").read_text())["data"]["fogra-archive"]["members"]
        for name, m in src.items():
            data = (ROOT / m["local"]).read_bytes()
            self.assertEqual(hashlib.sha256(data).hexdigest(), m["sha256"], name)
            self.assertEqual(len(cm.cmyk_lab(cm.read_cgats(data.decode("latin-1"))[2])), 1617)

    def test_rejects_ragged_rows(self):
        bad = "BEGIN_DATA_FORMAT\nA B\nEND_DATA_FORMAT\nBEGIN_DATA\n1 2 3\nEND_DATA\n"
        with self.assertRaises(ValueError):
            cm.read_cgats(bad)


class ToneMapping(unittest.TestCase):
    RAMP = [0, 5, 10, 20, 30, 40, 50, 60, 70, 80, 90, 95, 100]

    def test_scaling_reaches_target_mid_tone(self):
        base = [v + 15 * (1 - ((v - 50) / 50) ** 2) for v in self.RAMP]  # 15 % TVI at 50 %
        mapped = cm.tone_map(self.RAMP, base, 20)
        self.assertEqual(mapped[0], 0)
        self.assertEqual(mapped[-1], 100)
        self.assertTrue(all(b >= a for a, b in zip(mapped, mapped[1:])))
        # looking the mapped value up in the base curve gives 50 + 20
        self.assertAlmostEqual(cm.interp(self.RAMP, base, mapped[self.RAMP.index(50)]), 70, places=0)

    def test_demichel_weights_hit_anchor_corrections(self):
        deltas = {n: [i, 0, 0] for i, n in enumerate(["paper", "C", "M", "Y", "K", "R", "G", "B"])}
        self.assertEqual(cm.demichel_delta((0, 0, 0, 0), deltas), [0, 0, 0])
        self.assertEqual(cm.demichel_delta((100, 0, 0, 0), deltas)[0], 1)
        self.assertEqual(cm.demichel_delta((0, 100, 100, 0), deltas)[0], 5)
        self.assertEqual(cm.demichel_delta((30, 20, 10, 100), deltas)[0], 4)

    def test_tone_value_metrics(self):
        paper, solid = (95, 0, -2), (16, 0, 0)
        self.assertAlmostEqual(cm.tone_value("density", paper, solid, paper, 3), 0)
        self.assertAlmostEqual(cm.tone_value("colorimetric", paper, solid, solid, 0), 100)


class IccBinary(unittest.TestCase):
    def test_micro_writer_round_trips_through_the_evaluator(self):
        grid = 3
        vals = []
        for c in range(grid):
            for m in range(grid):
                for y in range(grid):
                    for k in range(grid):
                        vals += [1 - (c + m + y + k) / 8, 0.5, 0.5]
        ident = iccbin.para_identity()
        a2b = iccbin.lut_ab("mAB ", 4, 3, [ident] * 4, [ident] * 3, [grid] * 4, vals, 2)
        lut = iccbin.Lut(a2b)
        self.assertAlmostEqual(lut([0, 0, 0, 0])[0], 1, places=4)
        self.assertAlmostEqual(lut([0.5, 0.5, 0.5, 0.5])[0], 0.5, places=4)
        b2a = iccbin.lut_ab("mBA ", 3, 4, [ident] * 4, [ident] * 3, [2] * 3, [0.25] * 32, 1)
        self.assertAlmostEqual(iccbin.Lut(b2a)([0.3, 0.6, 0.9])[2], 64 / 255, places=6)

    def test_assemble_drop_and_normalise_are_deterministic(self):
        head = iccbin.v4_cmyk_header("2026-12-10")
        items = [("desc", iccbin.mluc("PSG Test")), ("cprt", iccbin.mluc("CC0")),
                 ("targ", b"text" + b"\0" * 8), ("wtpt", iccbin.xyz_tag(0.9642, 1, 0.8249))]
        one = iccbin.normalise(iccbin.assemble(head, items), "2026-12-10")
        two = iccbin.normalise(iccbin.drop_tags(iccbin.assemble(head, items), set()), "2026-12-10")
        self.assertEqual(one, two)
        self.assertTrue(iccbin.header_ok(one))
        dropped = iccbin.drop_tags(one, {"targ"})
        self.assertNotIn("targ", [t[0] for t in iccbin.tags(dropped)])
        self.assertEqual(iccbin.u32(dropped, 0), len(dropped))
        self.assertEqual(one[84:100], iccbin.profile_id(one))

    def test_shared_tags_are_stored_once(self):
        head = iccbin.v4_cmyk_header("2026-12-10")
        blob = iccbin.mluc("same")
        out = iccbin.assemble(head, [("desc", blob), ("cprt", blob)])
        t = dict((s, o) for s, o, _ in iccbin.tags(out))
        self.assertEqual(t["desc"], t["cprt"])


class Recipes(unittest.TestCase):
    def test_recipe_matrix(self):
        r = json.loads((HERE / "recipes.json").read_text())
        ids = [p["id"] for p in r["profiles"]]
        self.assertEqual(len(ids), len(set(ids)))
        self.assertEqual(r["deltaE00MeanMax"], 1.0)
        brands = ("GRACoL", "SWOP", "Idealliance", "Japan Color", "ECI", "PSO ", "Compat")
        for p in r["profiles"]:
            self.assertTrue(p["description"].startswith("PSG "))
            self.assertFalse(any(b in p["description"] for b in brands), p["id"])
            self.assertLess(p["generationTac"], p["tac"])
            self.assertIn(p["black"], r["blackGeneration"])
            if p["kind"] == "aimed":
                t = p["target"]
                self.assertEqual(set(t) - {"tvi50", "tviMetric"}, {"paper", "C", "M", "Y", "K", "R", "G", "B"})
                self.assertIn(t["tviMetric"], ("density", "colorimetric"))
        caps = {p["id"]: p["tac"] for p in r["profiles"]}
        self.assertEqual(caps["psg-v2-eu-uncoated"], 270)
        self.assertEqual(caps["psg-v2-na-uncoated"], 260)
        self.assertEqual(caps["psg-v2-na-publication"], 280)
        self.assertEqual(caps["psg-v2-jp-uncoated"], 260)

    def test_manifest_matches_committed_profiles(self):
        out = ROOT / "src/icc/open-v2"
        m = json.loads((out / "manifest.json").read_text())
        rep = json.loads((out / "verification-report.json").read_text())
        self.assertFalse(m["draft"])
        self.assertEqual(m["recipesSha256"], hashlib.sha256((HERE / "recipes.json").read_bytes()).hexdigest())
        for pid, e in m["profiles"].items():
            data = (out / e["file"]).read_bytes()
            self.assertEqual(hashlib.sha256(data).hexdigest(), e["sha256"])
            self.assertTrue(rep["profiles"][pid]["pass"], pid)


class PartialRebuild(unittest.TestCase):
    def test_merge_keeps_unselected_entries(self):
        import tempfile
        import build
        with tempfile.TemporaryDirectory() as d:
            out = Path(d)
            (out / "manifest.json").write_text(json.dumps({"profiles": {"a": {"v": 1}, "b": {"v": 1}}}))
            (out / "verification-report.json").write_text(json.dumps({"profiles": {"a": {"pass": True}, "b": {"pass": True}}}))
            m, r = build.merge_previous(out, {"b": {"v": 2}}, {"b": {"pass": False}}, ["a", "b", "c"])
            self.assertEqual(list(m), ["a", "b"])
            self.assertEqual(m["b"], {"v": 2})
            self.assertEqual(r["a"], {"pass": True})
            self.assertEqual(r["b"], {"pass": False})


if __name__ == "__main__":
    unittest.main()
