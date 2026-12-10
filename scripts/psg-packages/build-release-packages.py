#!/usr/bin/env python3
"""Build the four PSG component release archives in vendor/.

Usage: build-release-packages.py BROTLI_STAGE LCMS_UPSTREAM

BROTLI_STAGE  output of scripts/assemble-brotli-review-package.py (pkg/, LICENSES/, THIRD-PARTY-NOTICES.md, evidence/)
LCMS_UPSTREAM rebuilt mattdesl/lcms-wasm checkout (scripts/psg-packages/rebuild-lcms.sh)

Parsers are compiled here with TypeScript 5.7.3 (TSC env var, or npx).
Every source and output byte is checked against packages/psg-release-manifest.json;
archives are byte-reproducible (sorted entries, mtime 0, fixed modes).
"""
import base64, gzip, hashlib, io, json, os, pathlib, shlex, subprocess, sys, tarfile, tempfile

ROOT = pathlib.Path(__file__).resolve().parents[2]
MANIFEST = json.loads((ROOT / "packages/psg-release-manifest.json").read_text())["components"]
COPYRIGHT = "Copyright © 2026 Panorama Scholarly Group Limited."
sha = lambda b: hashlib.sha256(b).hexdigest()

def need(ok, msg):
    if not ok:
        sys.exit("build-release-packages: " + msg)

def pack(name, files):
    out = ROOT / "vendor" / (name.replace("@psg/", "psg-") + "-" + MANIFEST[name]["version"] + ".tgz")
    buf = io.BytesIO()
    with gzip.GzipFile(fileobj=buf, mode="wb", filename="", mtime=0, compresslevel=9) as gz:
        with tarfile.open(fileobj=gz, mode="w", format=tarfile.PAX_FORMAT) as tar:
            for path, data in sorted(files.items()):
                info = tarfile.TarInfo("package/" + path)
                info.size, info.mode, info.mtime, info.uid, info.gid = len(data), 0o644, 0, 0, 0
                tar.addfile(info, io.BytesIO(data))
    data = buf.getvalue()
    out.write_bytes(data)
    return {"name": name, "version": MANIFEST[name]["version"], "archive": out.relative_to(ROOT).as_posix(),
            "bytes": len(data), "sha256": sha(data),
            "integrity": "sha512-" + base64.b64encode(hashlib.sha512(data).digest()).decode(),
            "files": {p: sha(b) for p, b in sorted(files.items())}}

def checked(files, expected, label):
    for path, want in expected.items():
        need(path in files, f"{label}: missing {path}")
        need(sha(files[path]) == want, f"{label}: digest mismatch for {path} ({sha(files[path])})")

def parser(short):
    name = f"@psg/{short}-parser"
    meta = MANIFEST[name]
    pkgdir = ROOT / "packages" / f"psg-{short}-parser"
    files = {}
    for rel in meta["sources"]:
        files[rel] = (pkgdir / rel).read_bytes()
    checked(files, meta["sources"], name)
    tsc = shlex.split(os.environ.get("TSC", "npx -y -p typescript@5.7.3 tsc"))
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run(tsc + meta["recipe"]["args"] + ["--outDir", tmp, str(pkgdir / meta["recipe"]["entry"])], check=True, cwd=ROOT)
        for js in meta["outputs"]:
            files[js] = (pathlib.Path(tmp) / js).read_bytes()
    checked(files, meta["outputs"], name)
    for f in ("LICENSE", "NOTICE", "README.md"):
        files[f] = (pkgdir / f).read_bytes()
    main = pathlib.Path(meta["recipe"]["entry"]).with_suffix(".js").name
    manifest = {"name": name, "version": meta["version"], "description": f"PSG {short} parser: CSL-JSON {short} parse/format (Citation.js-compatible API)",
                "license": meta["license"], "author": "Panorama Scholarly Group Limited", "homepage": "https://panorama-sg.com/",
                "type": "commonjs", "main": main, "files": sorted(files)}
    files["package.json"] = (json.dumps(manifest, indent=2, ensure_ascii=False) + "\n").encode()
    return pack(name, files)

def brotli(stage):
    name = "@psg/brotli-wasm"
    meta = MANIFEST[name]
    stage = pathlib.Path(stage)
    files = {p.relative_to(stage).as_posix(): p.read_bytes() for p in stage.rglob("*") if p.is_file()}
    files.pop("review-report.json", None)
    checked(files, meta["outputs"], name)
    need(any(p.startswith("LICENSES/crates/") for p in files), "brotli: crate notices missing")
    notices = files["THIRD-PARTY-NOTICES.md"].decode()
    head, sep, rest = notices.partition("\n## ")
    need(sep == "\n## ", "brotli: unexpected THIRD-PARTY-NOTICES.md layout")
    files["THIRD-PARTY-NOTICES.md"] = ("# Third-party notices — @psg/brotli-wasm 1.0.0\n\n"
        "Independent PSG build of brotli-dec-wasm 2.3.2 (MIT OR Apache-2.0). PSG claims no copyright in this code.\n"
        "All original notices below are retained and apply to the code they cover.\n"
        + "\n".join(head.splitlines()[3:]) + "\n" + sep + rest).encode()
    files["README.md"] = (ROOT / "packages/psg-brotli-wasm/README.md").read_bytes()
    manifest = {"name": name, "version": meta["version"], "description": "Brotli stream decoder (WebAssembly), PSG build of brotli-dec-wasm 2.3.2",
                "license": "(MIT OR Apache-2.0) AND BSD-3-Clause AND Unicode-3.0", "type": "module",
                "upstream": meta["upstream"],
                "exports": {"./web": {"types": "./pkg/brotli_dec_wasm.d.ts", "import": "./pkg/brotli_dec_wasm.js", "default": "./pkg/brotli_dec_wasm.js"},
                            "./web/bg.wasm": "./pkg/brotli_dec_wasm_bg.wasm"},
                "files": ["pkg", "LICENSES", "THIRD-PARTY-NOTICES.md", "README.md", "evidence"]}
    files["package.json"] = (json.dumps(manifest, indent=2) + "\n").encode()
    return pack(name, files)

def lcms(upstream):
    name = "@psg/lcms-wasm"
    meta = MANIFEST[name]
    up = pathlib.Path(upstream)
    files = {}
    for rel in meta["outputs"]:
        files[rel] = (up / rel).read_bytes()
    checked(files, meta["outputs"], name)
    for rel in ("LICENSE.md", "Little-CMS/LICENSE", "build.sh", "lib/api.js", "lib/constants.js", "lib/post.js", "lib/export.txt"):
        files[rel] = (up / rel).read_bytes()
    upmeta = json.loads((up / "package.json").read_bytes())
    need(upmeta["name"] == "lcms-wasm" and upmeta["version"] == "1.0.5" and upmeta["license"] == "MIT", "lcms: unexpected upstream package")
    files["UPSTREAM-PACKAGE.json"] = (up / "package.json").read_bytes()
    files["README.md"] = (ROOT / "packages/psg-lcms-wasm/README.md").read_bytes()
    files["THIRD-PARTY-NOTICES.md"] = ("# Third-party notices — @psg/lcms-wasm 1.0.0\n\n"
        "Independent PSG rebuild of lcms-wasm 1.0.5. PSG claims no copyright in this code.\n\n"
        "- lcms-wasm — Copyright (c) Matt DesLauriers — MIT — LICENSE.md\n"
        "- Little CMS — Copyright (c) Marti Maria Saguer — MIT — Little-CMS/LICENSE\n"
        "- Generated with Emscripten 3.1.73 (MIT / University of Illinois NCSA); runtime glue in dist/lcms.js retains its notices.\n").encode()
    files["PSG-BUILD-PROVENANCE.json"] = (json.dumps({"upstream": meta["upstream"], "recipe": meta["recipe"], "acceptance": meta["acceptance"]}, indent=2) + "\n").encode()
    manifest = {"name": name, "version": meta["version"], "description": "Little CMS colour engine (WebAssembly), PSG rebuild of lcms-wasm 1.0.5",
                "license": "MIT", "type": "module", "main": "./dist/lcms.js", "author": upmeta.get("author"), "upstream": meta["upstream"]}
    files["package.json"] = (json.dumps(manifest, indent=2) + "\n").encode()
    return pack(name, files)

def main():
    need(len(sys.argv) == 3, "usage: build-release-packages.py BROTLI_STAGE LCMS_UPSTREAM")
    records = [parser("date"), parser("name"), brotli(sys.argv[1]), lcms(sys.argv[2])]
    out = {"schemaVersion": 1, "copyright": COPYRIGHT, "packages": records}
    (ROOT / "vendor/psg-packages.json").write_text(json.dumps(out, indent=2, ensure_ascii=False) + "\n")
    for r in records:
        print(r["archive"], r["bytes"], r["sha256"])

main()
