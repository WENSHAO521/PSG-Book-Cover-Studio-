#!/usr/bin/env python3
"""出版驗收：核對 e2e/publication-acceptance-*.spec.ts 留下的 PDF。

cover    每款封面 × 左翻／右翻：原生 PDF 與 CMYK PDF 用 Poppler 點陣化成 RGB 再轉亮度
         （Poppler 的 -gray 對 CMYK 與 RGB 的換算不同，飽和色會差幾十階，不能直接比），
         逐面板以互相關找出最佳對位位移，量位移（版面幾何）與細節對不上比例。
interior 每款正文母版的長篇書稿：PDF 每頁的文字與列印版面相符；全黑白 PDF 每頁都是中性灰；
         混合 PDF 中轉黑白的頁是中性灰；原色 PDF 列出帶彩色的頁。

用法：python3 -I scripts/publication-acceptance.py DIR
     DIR 是 PSG_ACCEPTANCE_DIR（底下有 cover/、interior/）。
結果寫到 DIR/summary.json；有 GITHUB_STEP_SUMMARY 時另寫表格；有不合格項時以非零碼結束。
在記錄裡印出 [accept-shot] 名稱 base64 JPEG，供 PR 附圖。
"""
import base64
import io
import json
import os
import subprocess
import sys
import tempfile
import unicodedata
from collections import Counter
from pathlib import Path

import numpy as np
from PIL import Image

MAX_SHIFT_MM = 0.25
SEARCH_MM = 1.5
MAX_MISMATCH = 0.03
# 細節比對：先縮到 1/4（約 75 dpi），再取與局部平均差超過 DETAIL_DELTA 階的像素。
# 不能直接比「墨跡遮罩」：大片平坦的中間色（底色、淡入的圖區）在 CMYK 轉換後亮度
# 只要跨過二值化門檻，整片就被算成對不上（實測焚金封面 11%、山居封面在 RGB 亮度下
# 甚至 43–51%，版面其實一模一樣）；照片紋理在原生嵌入圖與 CMYK 點陣快照之間的
# 銳利度也不同，全解析度逐像素比紋理同樣會誤報。縮小後紋理先被平均掉，剩下的
# 局部對比主要是字形與圖形邊緣，字被擠壞、漏字、多字仍會拉高 mismatch。
DETAIL_DOWNSCALE = 4
DETAIL_DELTA = 14
DETAIL_SUPPORT = DETAIL_DELTA / 2  # 只用於確認另一側有同位置的較弱邊緣
DETAIL_TOL_MM = 0.68  # 細節邊緣的容許範圍（縮小後約 2 px）
TEXT_MIN = 0.95
CHROMA = 8  # 0–255；中性灰的 Poppler 點陣 R=G=B，留一點餘裕給反鋸齒


def render(pdf: Path, dpi: int, out: Path, gray=False, first=None, last=None):
    args = ["pdftoppm", "-r", str(dpi), "-png"]
    if gray:
        args.append("-gray")
    if first:
        args += ["-f", str(first), "-l", str(last or first)]
    subprocess.run(args + [str(pdf), str(out)], check=True, timeout=1800)
    return sorted(out.parent.glob(out.name + "*.png"), key=lambda p: int(p.stem.rsplit("-", 1)[1]))


def shot(name: str, im: Image.Image, width=900):
    im = im.convert("RGB")
    if im.width > width:
        im = im.resize((width, round(im.height * width / im.width)), Image.Resampling.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, "JPEG", quality=72)
    print(f"[accept-shot] {name} {base64.b64encode(buf.getvalue()).decode()}", flush=True)


def mask(a: np.ndarray) -> np.ndarray:
    lo, hi = np.percentile(a, 1), np.percentile(a, 99)
    return a < (lo + hi) / 2 if hi - lo > 8 else np.zeros(a.shape, bool)


def iou(m: np.ndarray, n: np.ndarray) -> float | None:
    union = int(np.count_nonzero(m | n))
    return float(np.count_nonzero(m & n) / union) if union else None


def shifted(n: np.ndarray, dy: int, dx: int) -> np.ndarray:
    return np.roll(np.roll(n, dy, 0), dx, 1)


def best_shift(m: np.ndarray, n: np.ndarray, radius: int):
    """以 FFT 互相關找 n 對齊 m 的最佳位移（像素），只在 ±radius 內找。"""
    if not m.any() or not n.any():
        return 0, 0
    a, b = m.astype(np.float32), n.astype(np.float32)
    corr = np.fft.irfft2(np.fft.rfft2(a) * np.conj(np.fft.rfft2(b)), s=a.shape)
    best, at = -1.0, (0, 0)
    for dy in range(-radius, radius + 1):
        for dx in range(-radius, radius + 1):
            v = corr[dy % a.shape[0], dx % a.shape[1]]
            if v > best:
                best, at = v, (dy, dx)
    return at


def dilate(m: np.ndarray, r: int) -> np.ndarray:
    out = m.copy()
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            if dy or dx:
                out |= shifted(m, dy, dx)
    return out


def mismatch(m: np.ndarray, n: np.ndarray, r: int, support=DETAIL_SUPPORT) -> float:
    """一邊有墨、另一邊在 r 像素內都沒有墨的比例（取兩個方向較大者）。字被擠壞、漏字、多字都會拉高。"""
    out = 0.0
    for a, b in ((m, n), (n, m)):
        strong = a > DETAIL_DELTA
        total = int(np.count_nonzero(strong))
        if total:
            out = max(out, float(np.count_nonzero(strong & ~dilate(b > support, r)) / total))
    return out


def box_mean(a: np.ndarray, r: int) -> np.ndarray:
    """積分圖盒式模糊，半徑 r 像素，邊界外不計。"""
    p = np.pad(a.astype(np.float64), ((1, 0), (1, 0))).cumsum(0).cumsum(1)
    h, w = a.shape
    y0, y1 = np.clip(np.arange(h) - r, 0, h), np.clip(np.arange(h) + r + 1, 0, h)
    x0, x1 = np.clip(np.arange(w) - r, 0, w), np.clip(np.arange(w) + r + 1, 0, w)
    s = p[np.ix_(y1, x1)] - p[np.ix_(y0, x1)] - p[np.ix_(y1, x0)] + p[np.ix_(y0, x0)]
    return s / np.outer(y1 - y0, x1 - x0)


def detail(a: np.ndarray, scale: float) -> np.ndarray:
    """縮小後的局部對比強度：與周圍平均差夠大的像素（字形、圖形邊緣）。scale 是縮小後的 px/mm。"""
    f = DETAIL_DOWNSCALE
    h, w = a.shape[0] // f * f, a.shape[1] // f * f
    small = a[:h, :w].reshape(h // f, f, w // f, f).mean(axis=(1, 3))
    return np.abs(small - box_mean(small, max(2, round(0.45 * scale))))


def ink_runs(m: np.ndarray, axis: int) -> int:
    rows = m.any(axis=axis)
    return int(np.count_nonzero(rows[1:] & ~rows[:-1]) + (1 if rows.size and rows[0] else 0))


def check_detail_metric():
    # 灰階對比減半仍能辨識同一條線；消失、新增或超出容差的線仍須報錯。
    line = np.zeros((20, 20))
    line[5:15, 5] = 18
    blank = np.zeros_like(line)
    if (mismatch(line, line / 2, 2) != 0 or mismatch(line, line / 2, 2, DETAIL_DELTA) != 1
            or mismatch(line, blank, 2) != 1 or mismatch(blank, line, 2) != 1
            or mismatch(line, shifted(line, 0, 4), 2) != 1):
        raise AssertionError("封面細節比對自檢失敗")


def cover(root: Path, tmp: Path):
    check_detail_metric()
    results, failures = [], []
    dirs = sorted(p for p in (root / "cover").glob("*") if (p / "geometry.json").exists())
    for d in dirs:
        meta = json.loads((d / "geometry.json").read_text())
        dpi, expected = meta["dpi"], (meta["width"], meta["height"])
        images = {}
        for name in ("native", "cmyk"):
            [png] = render(d / f"{name}.pdf", dpi, tmp / f"{d.name}-{name}")
            with Image.open(png) as src:
                if any(abs(x - y) > 8 for x, y in zip(src.size, expected)):
                    failures.append(f"{d.name}: {name} 點陣尺寸 {src.size} 與預期 {expected} 不符")
                im = src.convert("L")
                images[name] = np.asarray(im if im.size == expected else im.resize(expected, Image.Resampling.BICUBIC))
            png.unlink()
        scale = dpi / 25.4
        radius = round(SEARCH_MM * scale)
        y0 = round(meta["offset"] * scale)
        row = {"case": d.name, "template": meta["template"], "side": meta["side"], "ink": meta["ink"], "panels": {}}
        for panel in meta["panels"]:
            x0 = round((meta["offset"] + panel["x"]) * scale)
            x1 = round((meta["offset"] + panel["x"] + panel["width"]) * scale)
            a = images["native"][y0:expected[1] - y0, x0:x1]
            b = images["cmyk"][y0:expected[1] - y0, x0:x1]
            m, n = mask(a), mask(b)
            dy, dx = best_shift(m, n, radius)
            zero, best = iou(m, n), iou(m, shifted(n, dy, dx))
            mm = float(np.hypot(dx, dy) / scale)
            small_scale = scale / DETAIL_DOWNSCALE
            da, db = detail(a, small_scale), detail(b, small_scale)
            aligned = shifted(db, round(dy / DETAIL_DOWNSCALE), round(dx / DETAIL_DOWNSCALE))
            tolerance = max(1, round(DETAIL_TOL_MM * small_scale))
            info = {"shiftMm": round(mm, 3), "dx": dx, "dy": dy, "iouZero": None if zero is None else round(zero, 4),
                    "iouBest": None if best is None else round(best, 4),
                    "linesNative": ink_runs(m, 1), "linesCmyk": ink_runs(n, 1),
                    "strictMismatch": round(mismatch(da, aligned, tolerance, DETAIL_DELTA), 4),
                    "mismatch": round(mismatch(da, aligned, tolerance), 4)}
            row["panels"][panel["key"]] = info
            if info["mismatch"] > MAX_MISMATCH:
                failures.append(f"{d.name} {panel['key']}：原生與 CMYK 的墨跡有 {info['mismatch']:.1%} 對不上（字形或圖形不同）")
            # 位移超過 0.25 mm，且對齊後重疊明顯變好（不是均勻色塊），才算版面位置不一致
            if mm > MAX_SHIFT_MM and best is not None and zero is not None and best - zero > 0.02:
                failures.append(f"{d.name} {panel['key']}：原生與 CMYK 相差 {mm:.2f} mm（重疊 {zero:.2f}→{best:.2f}）")
        row["maxShiftMm"] = max((p["shiftMm"] for p in row["panels"].values()), default=0)
        row["maxMismatch"] = max((p["mismatch"] for p in row["panels"].values()), default=0)
        row["minIoU"] = min((p["iouBest"] for p in row["panels"].values() if p["iouBest"] is not None), default=None)
        if meta["ink"]["over"]:
            failures.append(f"{d.name}：總墨量超過 300% 的比例 {meta['ink']['over']}")
        results.append(row)
        low = row["minIoU"] is not None and row["minIoU"] < 0.5
        if meta["side"] == "right" or low or row["maxShiftMm"] > MAX_SHIFT_MM or row["maxMismatch"] > MAX_MISMATCH:
            h = 520
            pair = [Image.fromarray(images[k]).resize((round(expected[0] * h / expected[1]), h)) for k in ("native", "cmyk")]
            sheet = Image.new("L", (pair[0].width, h * 2 + 8), 255)
            sheet.paste(pair[0], (0, 0))
            sheet.paste(pair[1], (0, h + 8))
            shot(f"cover-{d.name}", sheet, 1100)
        (d / "native.pdf").unlink()
        (d / "cmyk.pdf").unlink()
        panels = ", ".join(f"{k} {v['mismatch']:.3f}" for k, v in row["panels"].items())
        print(f"cover {d.name}: max shift {row['maxShiftMm']} mm, min IoU {row['minIoU']}, mismatch {panels}", flush=True)
    return results, failures


def norm(s: str) -> Counter:
    s = unicodedata.normalize("NFKC", s)
    return Counter(ch for ch in s if not ch.isspace() and unicodedata.category(ch)[0] in "LN")


def similarity(a: Counter, b: Counter) -> float:
    total = max(sum(a.values()), sum(b.values()))
    return 1.0 if not total else sum((a & b).values()) / total


def chroma_pages(pngs):
    out = []
    for png in pngs:
        with Image.open(png) as im:
            a = np.asarray(im.convert("RGB")).astype(np.int16)
        c = a.max(axis=2) - a.min(axis=2)
        out.append(int(np.count_nonzero(c > CHROMA)))
        png.unlink()
    return out


def interior(root: Path, tmp: Path):
    results, failures = [], []
    for d in sorted(p for p in (root / "interior").glob("*") if (p / "report.json").exists()):
        rep = json.loads((d / "report.json").read_text())
        master = rep["master"]
        row = {"master": master, "pages": rep["pages"], "ink": rep.get("ink"), "previewVsPrint": rep["previewVsPrint"],
               "paragraphs": rep["paragraphs"], "problems": rep["problems"]}
        # PDF 文字：每頁與列印版面的文字（不計空白與標點）比對
        text = subprocess.run(["pdftotext", "-enc", "UTF-8", str(d / "colour.pdf"), "-"], check=True, capture_output=True, timeout=600).stdout.decode()
        pdf_pages = text.split("\f")
        sims = []
        for i, p in enumerate(rep["print"]):
            sims.append(similarity(norm(p["innerText"]), norm(pdf_pages[i] if i < len(pdf_pages) else "")))
        bad = [i + 1 for i, s in enumerate(sims) if s < TEXT_MIN]
        row["pdfText"] = {"min": round(min(sims), 4) if sims else None, "below": bad[:10], "belowCount": len(bad)}
        if bad:
            failures.append(f"{master}：{len(bad)} 頁 PDF 文字和列印版面不符（如第 {bad[:5]} 頁，最低 {min(sims):.2f}）")
            # 診斷：取第一個不符的頁，印出兩邊的開頭；大量不符時再看字型有沒有 ToUnicode
            i = bad[0] - 1
            print(f"pdf-text {master} p{bad[0]} layout: {rep['print'][i]['innerText'][:80]!r}", flush=True)
            print(f"pdf-text {master} p{bad[0]} pdf:    {(pdf_pages[i] if i < len(pdf_pages) else '')[:80]!r}", flush=True)
            if len(bad) * 2 > len(sims):
                fonts = subprocess.run(["pdffonts", "-l", "12", str(d / "colour.pdf")], capture_output=True, timeout=120).stdout.decode()
                print(f"pdf-fonts {master}:\n" + "\n".join(fonts.splitlines()[:16]), flush=True)
        # 色彩
        colour = chroma_pages(render(d / "colour.pdf", 24, tmp / f"{master}-colour"))
        mono = chroma_pages(render(d / "mono.pdf", 24, tmp / f"{master}-mono"))
        mixed = chroma_pages(render(d / "mixed.pdf", 24, tmp / f"{master}-mixed"))
        row["colourPages"] = [i + 1 for i, n in enumerate(colour) if n]
        row["monoColourPages"] = [i + 1 for i, n in enumerate(mono) if n]
        row["mixedKept"] = [i + 1 for i, m in enumerate(rep["mixed"]) if not m]
        row["mixedLeak"] = [i + 1 for i, (m, n) in enumerate(zip(rep["mixed"], mixed)) if m and n]
        if row["monoColourPages"]:
            failures.append(f"{master}：全黑白 PDF 仍有彩色的頁 {row['monoColourPages'][:8]}")
        if row["mixedLeak"]:
            failures.append(f"{master}：混合 PDF 中應轉黑白的頁仍有彩色 {row['mixedLeak'][:8]}")
        if len(colour) != rep["pages"] or len(mono) != rep["pages"] or len(mixed) != rep["pages"]:
            failures.append(f"{master}：PDF 頁數與列印版面 {rep['pages']} 頁不符")
        pv = rep["previewVsPrint"]
        for zoom in ("fit", "small"):
            if pv[zoom]["textCount"] or pv[zoom]["lineCount"]:
                failures.append(f"{master}：預覽（{rep['fitZoom' if zoom == 'fit' else 'smallZoom']}）與列印不一致，文字 {pv[zoom]['textCount']} 頁、斷行 {pv[zoom]['lineCount']} 處，如 {pv[zoom]['lines'][:2]}")
        if rep["problems"]:
            failures.append(f"{master}：列印版面有溢出或出界 {rep['problems'][:3]}")
        p = rep["paragraphs"]
        if p["missing"] or p["duplicated"]:
            failures.append(f"{master}：段落缺 {p['missing']}、重複 {p['duplicated']}")
        if rep["errors"]:
            failures.append(f"{master}：頁面錯誤 {rep['errors'][:2]}")
        # 附圖：一張章首頁與一張正文頁，原色與黑白並排
        kinds = [x["kind"] for x in rep["print"]]
        picks = [kinds.index("kind-opening") + 1 if "kind-opening" in kinds else 1]
        body = [i + 1 for i, k in enumerate(kinds) if k == "kind-body"]
        if body:
            picks.append(body[len(body) // 2])
        tiles = []
        for n in picks:
            for name in ("colour", "mono"):
                [png] = render(d / f"{name}.pdf", 60, tmp / f"{master}-{name}-shot", first=n)
                with Image.open(png) as im:
                    tiles.append(im.convert("RGB").copy())
                png.unlink()
        h = max(t.height for t in tiles)
        sheet = Image.new("RGB", (sum(t.width for t in tiles) + 12 * (len(tiles) - 1), h), "white")
        x = 0
        for t in tiles:
            sheet.paste(t, (x, 0))
            x += t.width + 12
        shot(f"interior-{master}", sheet, 1200)
        # 有溢出或出界的頁：PDF 那一頁也附圖，看字是不是真的被裁掉
        for prob in rep["problems"][:2]:
            [png] = render(d / "colour.pdf", 110, tmp / f"{master}-problem-{prob['page']}", first=prob["page"])
            with Image.open(png) as im:
                shot(f"interior-{master}-p{prob['page']}", im.convert("RGB").copy(), 700)
            png.unlink()
        for name in ("colour", "mono", "mixed"):
            (d / f"{name}.pdf").unlink()
        results.append(row)
        print(f"interior {master}: {rep['pages']} pages, pdf text min {row['pdfText']['min']}, colour pages {len(row['colourPages'])}", flush=True)
    return results, failures


def main():
    root = Path(sys.argv[1])
    with tempfile.TemporaryDirectory() as t:
        tmp = Path(t)
        covers, cover_fail = cover(root, tmp) if (root / "cover").exists() else ([], [])
        interiors, interior_fail = interior(root, tmp) if (root / "interior").exists() else ([], [])
    failures = cover_fail + interior_fail
    summary = {"schemaVersion": 1, "cover": covers, "interior": interiors, "failures": failures}
    (root / "summary.json").write_text(json.dumps(summary, ensure_ascii=False, indent=1) + "\n")
    lines = ["## 出版驗收", "", f"封面 {len(covers)} 組、正文母版 {len(interiors)} 款；不合格 {len(failures)} 項。", ""]
    if covers:
        lines += ["| 封面 | 翻頁 | 最大位移 mm | 最低重疊 | 墨跡對不上 | 最大總墨量 |", "| --- | --- | ---: | ---: | ---: | ---: |"]
        lines += [f"| {r['template']} | {r['side']} | {r['maxShiftMm']} | {r['minIoU']} | {r['maxMismatch']:.1%} | {r['ink']['max']} |" for r in covers]
    if interiors:
        lines += ["", "| 正文母版 | 頁數 | 預覽≠列印 | PDF 文字最低 | 原色彩色頁 | 黑白漏色頁 | 正文黑字 RGB → CMYK |", "| --- | ---: | ---: | ---: | ---: | ---: | --- |"]
        for r in interiors:
            ink = r["ink"] or {}
            pv = r["previewVsPrint"]
            lines.append(f"| {r['master']} | {r['pages']} | {pv['fit']['lineCount'] + pv['small']['lineCount'] + pv['fit']['textCount'] + pv['small']['textCount']} | {r['pdfText']['min']} | {len(r['colourPages'])} | {len(r['monoColourPages'])} | {ink.get('rgb')} → {ink.get('cmyk')} |")
    if failures:
        lines += ["", "### 不合格", ""] + [f"- {f}" for f in failures]
    text = "\n".join(lines) + "\n"
    print(text)
    if os.environ.get("GITHUB_STEP_SUMMARY"):
        with open(os.environ["GITHUB_STEP_SUMMARY"], "a", encoding="utf-8") as f:
            f.write(text)
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
