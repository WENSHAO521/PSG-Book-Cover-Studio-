#!/usr/bin/env python3
"""Local-only experimental ArgyllCMS builder. No automatic download or release."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
import subprocess
import tempfile

ROOT = Path(__file__).resolve().parents[1]
PLAN = ROOT / "src/icc/regeneration-plan.json"
INVENTORY = ROOT / "src/icc/evidence/reference-inventory-48367249973.json"

def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

def make_plan(condition, reference, srgb):
    plan = json.loads(PLAN.read_text(encoding="utf-8"))
    inventory = json.loads(INVENTORY.read_text(encoding="utf-8"))
    p = next((x for x in plan["candidates"] if x["condition"] == condition), None)
    if p is None:
        raise ValueError("Unknown regeneration condition")
    ref = next(x for x in inventory["files"] if x["file"] == condition + ".txt")
    if not reference.is_file() or reference.stat().st_size != ref["size"] or sha(reference) != ref["sha256"]:
        raise ValueError("Reference file differs from pinned source")
    if not srgb.is_file() or srgb.stat().st_size > 16*1024*1024:
        raise ValueError("Missing or oversized sRGB profile")
    rgb = srgb.read_bytes()
    if len(rgb)<132 or rgb[16:20]!=b"RGB " or rgb[36:40]!=b"acsp":
        raise ValueError("Invalid RGB mapping profile")
    if not (0 < p["generationTac"] < p["acceptanceTac"] == p["originalTac"] <= 400):
        raise ValueError("Invalid TAC plan")
    name = condition + "-" + str(p["generationTac"]) + "-psg-local"
    commands = [
        ["txt2ti3", "reference.txt", "reference"],
        ["colprof", "-D", name, "-C", "Experimental local evaluation only; distribution not approved",
         "-r", "2", "-n", "c", "-q", "u", "-b", "h", "-cmt", "-dpp",
         "-K", "p", *map(str,plan["gcr"]), "-L", str(p["maxK"]), "-l", str(p["generationTac"]),
         "-S", "mapping.icc", "-O", "candidate.icc", "reference"],
        ["profcheck", "-k", "reference.ti3", "candidate.icc"],
    ]
    return {"schemaVersion":1,"status":"planned-local-only","condition":condition,"parameters":p,
            "referenceSha256":ref["sha256"],"mappingSha256":sha(srgb),"commands":commands,
            "releaseAllowed":False}

def validate_approval(path, plan):
    a = json.loads(path.read_text(encoding="utf-8"))
    if (a.get("condition")!=plan["condition"] or a.get("referenceSha256")!=plan["referenceSha256"]
        or a.get("mappingSha256")!=plan["mappingSha256"] or a.get("localEvaluationAuthorized") is not True
        or not isinstance(a.get("basis"),str) or not a["basis"].strip()):
        raise ValueError("Specific local evaluation authorization required")
    return a

def run_build(plan, reference, srgb, approval, output):
    # Keep all generated profiles outside the tracked repository.
    output=output.resolve()
    if output==ROOT or ROOT in output.parents:
        raise ValueError("Output must be outside the repository")
    if output.exists():
        raise ValueError("Output directory already exists")
    tools={}
    for name in ("txt2ti3","colprof","profcheck"):
        tool=shutil.which(name)
        if not tool:
            raise ValueError("Missing ArgyllCMS tool: "+name)
        p=Path(tool).resolve()
        tools[name]={"path":str(p),"sha256":sha(p)}
    probe=subprocess.run([tools["colprof"]["path"],"-?"],capture_output=True,text=True,timeout=30)
    version=re.search(r"Version\s+(\d+\.\d+(?:\.\d+)?)",probe.stdout+"\n"+probe.stderr,re.I)
    if not version or tuple(map(int,version.group(1).split("."))) < (3,1,0):
        raise ValueError("ArgyllCMS 3.1.0 or newer required; verify tool version")
    with tempfile.TemporaryDirectory(prefix="psg-color-") as tmp:
        work=Path(tmp)
        shutil.copyfile(reference,work/"reference.txt")
        shutil.copyfile(srgb,work/"mapping.icc")
        if sha(work/"reference.txt")!=plan["referenceSha256"] or sha(work/"mapping.icc")!=plan["mappingSha256"]:
            raise ValueError("Inputs changed during copy")
        logs=[]
        for command in plan["commands"]:
            result=subprocess.run([tools[command[0]]["path"],*command[1:]],cwd=work,capture_output=True,text=True,timeout=1800,check=True)
            logs.append({"tool":command[0],"stdout":result.stdout,"stderr":result.stderr})
        icc=work/"candidate.icc"
        b=icc.read_bytes()
        if len(b)<132 or int.from_bytes(b[:4],"big")!=len(b) or b[12:20]!=b"prtrCMYK" or b[36:40]!=b"acsp":
            raise ValueError("Generated ICC is not a valid CMYK printer profile")
        output.mkdir(parents=True,exist_ok=False)
        shutil.copyfile(icc,output/"candidate.icc")
        report={**plan,"status":"generated-local-unvalidated","generatorVersion":version.group(1),
                "tools":tools,"approvalSha256":sha(approval),"iccSha256":sha(icc),"iccSize":len(b)}
        (output/"manifest.json").write_text(json.dumps(report,indent=2)+"\n",encoding="utf-8")
        (output/"generation-log.json").write_text(json.dumps(logs,indent=2)+"\n",encoding="utf-8")
        return report

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument("condition",choices=["CRPC1","CRPC3","CRPC5"])
    p.add_argument("--reference",type=Path,required=True)
    p.add_argument("--srgb",type=Path,required=True)
    p.add_argument("--execute",action="store_true",help="Generate locally only after rights review")
    p.add_argument("--approval",type=Path)
    p.add_argument("--output",type=Path)
    a=p.parse_args()
    plan=make_plan(a.condition,a.reference,a.srgb)
    if a.execute:
        if not a.approval or not a.output:
            p.error("--execute requires --approval and --output")
        validate_approval(a.approval,plan)
        plan=run_build(plan,a.reference,a.srgb,a.approval,a.output)
    print(json.dumps(plan,indent=2))

if __name__=="__main__":
    main()
