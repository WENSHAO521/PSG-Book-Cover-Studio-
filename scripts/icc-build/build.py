#!/usr/bin/env python3
"""PSG Open Color Profiles 2.0 builder.

Builds every profile in recipes.json with ArgyllCMS (txt2ti3 + colprof -qh),
normalises the bytes, then verifies each one:
  * CIEDE2000 of the profile's A2B (absolute) against the characterization
    data it was built from (mean must stay below recipes.deltaE00MeanMax),
  * ink limits: B2A lookups over a 33^3 Lab grid for perceptual, relative and
    saturation intents (max TAC and max K against the recipe caps).
Writes profiles, PSG's own aimed datasets, manifest.json and
verification-report.json into --out.  Nothing is uploaded.

    python3 -I scripts/icc-build/build.py --out .icc-build/out [--only id ...] [--jobs 4]
"""
import argparse
import concurrent.futures as cf
import hashlib
import io
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import urllib.request
import zipfile

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(HERE))
import colormath as cm  # noqa: E402
import iccbin  # noqa: E402

RAMP = [0, 5, 10, 20, 30, 40, 50, 60, 70, 80, 90, 95, 100]
JOBS = 1
DROP_TAGS = {"targ", "DevD", "CIED"}  # Argyll embeds the source data; never ship it.


def sha(data):
    return hashlib.sha256(data).hexdigest()


def canonical(obj):
    return json.dumps(obj, sort_keys=True, ensure_ascii=False, separators=(",", ":")).encode()


def load(name):
    return json.loads((HERE / name).read_text(encoding="utf-8"))


# ---------------------------------------------------------------- tools

def check_tools():
    if a.only:
        manifest, report = merge_previous(out, manifest, report, [r["id"] for r in recipes["profiles"]])
    pins = load("toolchain.json")
    found = {}
    for name, expected in pins["tools"].items():
        exe = shutil.which(name)
        if not exe:
            raise SystemExit("ArgyllCMS tool missing: %s (install argyll %s)" % (name, pins["version"]))
        real = Path(exe).resolve()
        digest = sha(real.read_bytes())
        if digest != expected:
            raise SystemExit("Toolchain fingerprint mismatch for %s: %s" % (name, digest))
        found[name] = str(real)
    mapping = Path(load("sources.json")["mapping"]["path"])
    if not mapping.is_file() or sha(mapping.read_bytes()) != load("sources.json")["mapping"]["sha256"]:
        raise SystemExit("Mapping profile missing or changed: %s" % mapping)
    return found, mapping


def run(tools, args, cwd, stdin=None):
    env = dict(os.environ)
    # colprof sizes its reverse-lookup cache from free RAM; share it between parallel jobs.
    env.setdefault("ARGYLL_REV_CACHE_MULT", "%.2f" % (0.8 / JOBS))
    r = subprocess.run([tools.get(args[0], args[0]), *args[1:]], cwd=cwd, input=stdin,
                       stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, timeout=3600, env=env)
    if r.returncode:
        raise RuntimeError("%s failed (%d):\n%s" % (args[0], r.returncode, r.stdout[-3000:]))
    return r.stdout


def xicclu(tools, profile, func, intent, values, cwd):
    """Batch lookup. func 'f' = CMYK->Lab, 'b' = Lab->CMYK; device scale 0..100."""
    text = "\n".join(" ".join("%.6f" % x for x in v) for v in values) + "\n"
    out = run(tools, ["xicclu", "-v0", "-f" + func, "-i" + intent, "-pl", "-s", "100", str(profile)],
              cwd, stdin=text)
    rows = [list(map(float, ln.split())) for ln in out.splitlines() if ln.strip()]
    if len(rows) != len(values):
        raise RuntimeError("xicclu returned %d rows for %d inputs" % (len(rows), len(values)))
    return rows


# ---------------------------------------------------------------- data

def fogra_text(name, cache):
    src = load("sources.json")["data"]["fogra-archive"]
    member = src["members"][name]
    local = ROOT / member["local"]
    if local.is_file():
        data = local.read_bytes()
    else:
        archive = cache / "FOGRA39_to_FOGRA60_v2.zip"
        if not archive.is_file():
            cache.mkdir(parents=True, exist_ok=True)
            with urllib.request.urlopen(src["url"], timeout=120) as r:
                archive.write_bytes(r.read())
        blob = archive.read_bytes()
        if sha(blob) != src["sha256"]:
            raise SystemExit("Fogra archive fingerprint mismatch")
        with zipfile.ZipFile(io.BytesIO(blob)) as z:
            data = z.read(member["member"])
    if sha(data) != member["sha256"]:
        raise SystemExit("%s fingerprint mismatch" % name)
    return data


# ---------------------------------------------------------------- profiles

def colprof(tools, recipes, recipe, ref_text, mapping, work):
    (work / "reference.txt").write_text(ref_text, encoding="latin-1")
    run(tools, ["txt2ti3", "reference.txt", "reference"], work)
    shutil.copyfile(mapping, work / "mapping.icm")
    credit = recipe.get("credit", "")
    cprt = recipes["copyright"].format(data=recipe["dataLabel"], credit=credit).replace("  ", " ")
    kp = recipes["blackGeneration"][recipe["black"]]
    quality = ["-ql", "-bl", "-cmt", "-dpp"] if os.environ.get("PSG_ICC_DRAFT") else recipes["colprof"]
    run(tools, ["colprof", "-v0", *quality, "-kp", *map(str, kp),
                "-L", str(recipe["maxK"]), "-l", str(recipe["generationTac"]),
                "-S", "mapping.icm", "-D", recipe["description"], "-C", cprt,
                "-O", "profile.icc", "reference"], work)
    raw = (work / "profile.icc").read_bytes()
    out = iccbin.normalise(iccbin.drop_tags(raw, DROP_TAGS), recipes["date"])
    if not iccbin.header_ok(out):
        raise RuntimeError("Generated ICC header invalid")
    return out


def aimed_dataset(tools, recipe, base_pairs, base_profile, work):
    """PSG's own characterization data: base condition aligned to published aims."""
    t = recipe["target"]
    # 1. tone curves of the base condition (absolute colorimetry from the model)
    ramps = []
    for ch in range(4):
        for v in RAMP:
            c = [0.0] * 4
            c[ch] = v
            ramps.append(c)
    lab = xicclu(tools, base_profile, "f", "a", ramps, work)
    paper = lab[0]
    maps = []
    for ch in range(4):
        seg = lab[ch * len(RAMP):(ch + 1) * len(RAMP)]
        curve = [cm.tone_value(t["tviMetric"], paper, seg[-1], x, ch) for x in seg]
        maps.append(cm.tone_map(RAMP, curve, t["tvi50"][ch]))
    # 2. look the tone-mapped CMYK of every patch up in the base model
    mapped = [[cm.interp(RAMP, maps[i], v) for i, v in enumerate(cmyk)] for cmyk, _ in base_pairs]
    anchors = {"paper": [0, 0, 0, 0], "C": [100, 0, 0, 0], "M": [0, 100, 0, 0],
               "Y": [0, 0, 100, 0], "K": [0, 0, 0, 100], "R": [0, 100, 100, 0],
               "G": [100, 0, 100, 0], "B": [100, 100, 0, 0]}
    names = list(anchors)
    model = xicclu(tools, base_profile, "f", "a", mapped + [anchors[n] for n in names], work)
    base_anchor = dict(zip(names, model[len(mapped):]))
    deltas = {n: [t[n][i] - base_anchor[n][i] for i in range(3)] for n in names}
    pairs = []
    for (cmyk, _), labm in zip(base_pairs, model[:len(mapped)]):
        d = cm.demichel_delta(cmyk, deltas)
        lab_new = [labm[0] + d[0], labm[1] + d[1], labm[2] + d[2]]
        lab_new[0] = max(0.0, min(100.0, lab_new[0]))
        pairs.append((cmyk, lab_new))
    info = {"anchorDelta": {n: [round(x, 2) for x in deltas[n]] for n in names},
            "tviMetric": t["tviMetric"],
            "baseTvi50": [round(cm.tone_value(t["tviMetric"], paper, lab[ch * len(RAMP) + len(RAMP) - 1],
                                              lab[ch * len(RAMP) + RAMP.index(50)], ch) - 50, 2)
                          for ch in range(4)],
            "targetTvi50": t["tvi50"]}
    return pairs, info


def verify_micro(recipes, recipe, blob, pairs):
    """Argyll cannot read ICC v4 lutAtoB tables, so evaluate the Micro profile directly."""
    a2b = iccbin.Lut(iccbin.tag_data(blob, "A2B0"))
    b2a = iccbin.Lut(iccbin.tag_data(blob, "B2A0"))
    w = iccbin.tag_data(blob, "wtpt")
    white = [iccbin._s15f(w, 8 + 4 * i) * 100 for i in range(3)]
    errs = []
    for cmyk, ref in pairs:
        L, a, b = a2b([v / 100 for v in cmyk])
        rel = cm.lab_to_xyz((L * 100, a * 255 - 128, b * 255 - 128))
        absolute = [c * wt / d for c, wt, d in zip(rel, white, cm.D50)]
        errs.append(cm.de2000(ref, cm.xyz_to_lab(absolute)))
    fit = cm.stats(errs)
    fit["worstSample"] = max(range(len(errs)), key=errs.__getitem__) + 1
    max_tac = max_k = 0.0
    for Li in range(33):
        for ai in range(33):
            for bi in range(33):
                c = b2a([Li / 32, (ai * 8) / 255, (bi * 8) / 255])
                max_tac = max(max_tac, sum(c) * 100)
                max_k = max(max_k, c[3] * 100)
    q = recipes["tacQuantisation"]
    ink = {"perceptual": {"maxTac": round(max_tac, 3), "maxK": round(max_k, 3)}}
    ink["relative"] = ink["saturation"] = ink["perceptual"]
    tac_ok = max_tac <= recipe["tac"] + q and max_k <= recipe["maxK"] + q
    fit_ok = fit["mean"] < recipes["deltaE00MeanMax"]
    return {"fit": {k: (round(v, 4) if isinstance(v, float) else v) for k, v in fit.items()},
            "ink": ink, "tacLimit": recipe["tac"], "maxKLimit": recipe["maxK"],
            "fitPass": fit_ok, "inkPass": tac_ok, "pass": fit_ok and tac_ok,
            "evaluator": "scripts/icc-build/iccbin.py Lut (multilinear), single B2A0 table for all intents"}


def verify(tools, recipes, recipe, profile_path, pairs, work, aims=None):
    lab = xicclu(tools, profile_path, "f", "a", [c for c, _ in pairs], work)
    errs = [cm.de2000(ref, got) for (_, ref), got in zip(pairs, lab)]
    fit = cm.stats(errs)
    worst = max(range(len(errs)), key=errs.__getitem__)
    fit["worstSample"] = worst + 1
    grid = [(L * 100 / 32, -128 + a * 8, -128 + b * 8)
            for L in range(33) for a in range(33) for b in range(33)]
    ink = {}
    for intent in ("p", "r", "s"):
        out = xicclu(tools, profile_path, "b", intent, grid, work)
        ink[{"p": "perceptual", "r": "relative", "s": "saturation"}[intent]] = {
            "maxTac": round(max(sum(o[:4]) for o in out), 3),
            "maxK": round(max(o[3] for o in out), 3)}
    q = recipes["tacQuantisation"]
    tac_ok = all(v["maxTac"] <= recipe["tac"] + q and v["maxK"] <= recipe["maxK"] + q
                 for v in ink.values())
    fit_ok = fit["mean"] < recipes["deltaE00MeanMax"]
    result = {"fit": {k: (round(v, 4) if isinstance(v, float) else v) for k, v in fit.items()},
              "ink": ink, "tacLimit": recipe["tac"], "maxKLimit": recipe["maxK"],
              "fitPass": fit_ok, "inkPass": tac_ok}
    if aims:
        got = xicclu(tools, profile_path, "f", "a", [aims[n][0] for n in aims], work)
        result["aimCheck"] = {n: round(cm.de2000(aims[n][1], g), 3) for n, g in zip(aims, got)}
    result["pass"] = fit_ok and tac_ok
    return result


# ---------------------------------------------------------------- micro

def micro(tools, recipes, recipe, source_path, work, a_gamma=0.6, ga=7, gb=10):
    a_nodes = [(i / (ga - 1)) ** (1 / a_gamma) * 100 for i in range(ga)]
    grid_in = [[a_nodes[c], a_nodes[m], a_nodes[y], a_nodes[k]]
               for c in range(ga) for m in range(ga) for y in range(ga) for k in range(ga)]
    labs = xicclu(tools, source_path, "f", "r", grid_in, work)
    a2b_vals = []
    for L, a, b in labs:
        a2b_vals += [L / 100, (a + 128) / 255, (b + 128) / 255]
    nodes = [i / (gb - 1) for i in range(gb)]
    lab_in = [[nL * 100, na * 255 - 128, nb * 255 - 128] for nL in nodes for na in nodes for nb in nodes]
    cmyks = xicclu(tools, source_path, "b", "p", lab_in, work)
    b2a_vals = [v / 100 for row in cmyks for v in row[:4]]
    src = source_path.read_bytes()
    wtpt = iccbin.tag_data(src, "wtpt")
    a_curve = b"para" + b"\0" * 4 + b"\0\0\0\0" + iccbin.s15(a_gamma)
    ident = iccbin.para_identity()
    a2b = iccbin.lut_ab("mAB ", 4, 3, [a_curve] * 4, [ident] * 3, [ga] * 4, a2b_vals, 2)
    # mBA input (PCS) side are B curves; output (device) side are A curves.
    b2a = iccbin.lut_ab("mBA ", 3, 4, [ident] * 4, [ident] * 3, [gb] * 3, b2a_vals, 1)
    cprt = recipes["copyright"].format(data=recipe["dataLabel"], credit=recipe.get("credit", ""))
    items = [("desc", iccbin.mluc(recipe["description"])), ("cprt", iccbin.mluc(cprt.replace("  ", " "))),
             ("wtpt", wtpt), ("A2B0", a2b), ("B2A0", b2a)]
    out = iccbin.assemble(iccbin.v4_cmyk_header(recipes["date"]), items)
    out = iccbin.normalise(out, recipes["date"])
    if not iccbin.header_ok(out) or len(out) > recipe["maxBytes"]:
        raise RuntimeError("Micro profile invalid or too large: %d bytes" % len(out))
    return out


# ---------------------------------------------------------------- driver

def build_one(recipe, ctx):
    tools, mapping, recipes, out = ctx["tools"], ctx["mapping"], ctx["recipes"], ctx["out"]
    with tempfile.TemporaryDirectory(prefix="psg-icc-") as tmp:
        work = Path(tmp)
        entry = {"id": recipe["id"], "file": recipe["file"], "description": recipe["description"],
                 "kind": recipe["kind"], "paper": recipe["paper"], "tac": recipe["tac"],
                 "generationTac": recipe["generationTac"], "maxK": recipe["maxK"],
                 "recipeSha256": sha(canonical(recipe))}
        aims = None
        if recipe["kind"] == "measured":
            data = fogra_text(recipe["data"], ctx["cache"])
            text = data.decode("latin-1")
            pairs = cm.cmyk_lab(cm.read_cgats(text)[2])
            recipe = {**recipe, "dataLabel": "%s characterization data" % recipe["data"],
                      "credit": "Data source: Fogra (www.fogra.org)."}
            blob = colprof(tools, recipes, recipe, text, mapping, work)
            entry["input"] = {"name": recipe["data"], "sha256": sha(data), "publisher": "Fogra"}
        elif recipe["kind"] == "aimed":
            data = fogra_text(recipe["base"], ctx["cache"])
            base_pairs = cm.cmyk_lab(cm.read_cgats(data.decode("latin-1"))[2])
            base_profile = out / ctx["base_of"][recipe["base"]]
            pairs, info = aimed_dataset(tools, recipe, base_pairs, base_profile, work)
            src = load("sources.json")["aims"][recipe["aims"]]
            name = recipe["file"].replace(".icc", ".txt")
            text = cm.write_cgats(recipe["description"], "Panorama Scholarly Group (PSG)",
                                  ["PSG characterization data, CC0 1.0. Computed from %s (Fogra) "
                                   "aligned to published aim values: %s" % (recipe["base"], src["title"]),
                                   "Aim row: %s. Not a measurement of any standard's reference print." % recipe["aimsRow"]],
                                  pairs)
            # Derived from Fogra data, so it is not published on its own (Fogra's terms cover
            # unmodified redistribution); keep it only in the private work directory.
            # The recipe rebuilds it exactly and the manifest records its SHA-256.
            if os.environ.get("PSG_ICC_KEEP_DATASETS"):
                (out / name).write_text(text, encoding="utf-8")
            recipe = {**recipe, "dataLabel": "PSG characterization data (%s base, %s aims)"
                      % (recipe["base"], recipe["aimsRow"]),
                      "credit": "Base data source: Fogra (www.fogra.org)."}
            blob = colprof(tools, recipes, recipe, text, mapping, work)
            entry["input"] = {"name": name, "sha256": sha(text.encode()), "publisher": "PSG",
                              "base": recipe["base"], "baseSha256": sha(data),
                              "aims": src["url"], "aimsRow": recipe["aimsRow"]}
            entry["alignment"] = info
            aims = {n: (a, recipe["target"][n]) for n, a in (
                ("paper", [0, 0, 0, 0]), ("C", [100, 0, 0, 0]), ("M", [0, 100, 0, 0]),
                ("Y", [0, 0, 100, 0]), ("K", [0, 0, 0, 100]), ("R", [0, 100, 100, 0]),
                ("G", [100, 0, 100, 0]), ("B", [100, 100, 0, 0]))}
        else:
            data = fogra_text(recipe["data"], ctx["cache"])
            pairs = cm.cmyk_lab(cm.read_cgats(data.decode("latin-1"))[2])
            recipe = {**recipe, "dataLabel": "%s characterization data" % recipe["data"],
                      "credit": "Data source: Fogra (www.fogra.org)."}
            blob = micro(tools, recipes, recipe, out / ctx["file_of"][recipe["from"]], work)
            entry["input"] = {"name": recipe["data"], "sha256": sha(data), "publisher": "Fogra",
                              "resampledFrom": recipe["from"]}
        target = out / recipe["file"]
        target.write_bytes(blob)
        entry.update({"sha256": sha(blob), "size": len(blob)})
        if recipe["kind"] == "micro":
            report = verify_micro(recipes, recipe, blob, pairs)
        else:
            report = verify(tools, recipes, recipe, target, pairs, work, aims)
        return entry, report


def merge_previous(out, manifest, report, order):
    """部分重建（--only）時保留未選中設定檔的既有記錄，避免 manifest／報告只剩被重建的條目。"""
    stores = []
    for name, fresh in (("manifest.json", manifest), ("verification-report.json", report)):
        merged = {}
        prev = out / name
        if prev.exists():
            merged.update(json.loads(prev.read_text()).get("profiles", {}))
        merged.update(fresh)
        stores.append({k: merged[k] for k in order if k in merged})
    return stores[0], stores[1]


def main():
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--out", type=Path, required=True)
    p.add_argument("--only", nargs="*")
    p.add_argument("--jobs", type=int, default=os.cpu_count() or 1)
    a = p.parse_args()
    global JOBS
    JOBS = max(1, a.jobs)
    tools, mapping = check_tools()
    recipes = load("recipes.json")
    out = a.out.resolve()
    out.mkdir(parents=True, exist_ok=True)
    ctx = {"tools": tools, "mapping": mapping, "recipes": recipes, "out": out,
           "cache": ROOT / ".icc-build" / "cache",
           "base_of": {r["data"]: r["file"] for r in recipes["profiles"] if r["kind"] == "measured"},
           "file_of": {r["id"]: r["file"] for r in recipes["profiles"]}}
    wanted = [r for r in recipes["profiles"] if not a.only or r["id"] in a.only]
    manifest, report = {}, {}
    for stage in ("measured", "aimed", "micro"):
        batch = [r for r in wanted if r["kind"] == stage]
        with cf.ThreadPoolExecutor(max_workers=max(1, a.jobs)) as ex:
            for entry, rep in ex.map(lambda r: build_one(r, ctx), batch):
                manifest[entry["id"]] = entry
                report[entry["id"]] = rep
                print("%-28s %s  dE00 mean %.3f p95 %.3f max %.3f  TAC %s  %s" % (
                    entry["id"], entry["sha256"][:12], rep["fit"]["mean"], rep["fit"]["p95"],
                    rep["fit"]["max"], max(v["maxTac"] for v in rep["ink"].values()),
                    "PASS" if rep["pass"] else "FAIL"), flush=True)
    pins = load("toolchain.json")
    meta = {"schemaVersion": 1, "draft": bool(os.environ.get("PSG_ICC_DRAFT")), "date": recipes["date"], "toolchain": pins,
            "deltaE00MeanMax": recipes["deltaE00MeanMax"], "tacQuantisation": recipes["tacQuantisation"],
            "recipesSha256": sha((HERE / "recipes.json").read_bytes()),
            "sourcesSha256": sha((HERE / "sources.json").read_bytes())}
    (out / "manifest.json").write_text(json.dumps({**meta, "profiles": manifest}, indent=2, ensure_ascii=False) + "\n")
    (out / "verification-report.json").write_text(json.dumps({**meta, "profiles": report}, indent=2, ensure_ascii=False) + "\n")
    return 0 if all(r["pass"] for r in report.values()) else 1


if __name__ == "__main__":
    sys.exit(main())
