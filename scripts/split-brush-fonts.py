"""
把兩款繁體毛筆字（src/fonts/brush/source/ 的原檔）切成依 unicode-range 載入的小檔，並產生 @font-face CSS。

為什麼要切：原檔每個約 6 MB，Cloudflare 部署時上傳大檔失敗；切片後瀏覽器也只下載書名用到的那幾片。
授權：兩款都是 SIL OFL 1.1，且有保留字型名稱（Reserved Font Name）。切片屬於改作，依 OFL 改作版必須換名，
所以切出來的字族改名為 QJ Xingshu（正風毛筆改作）與 QJ Maobi（莫大毛筆改作），保留原版權與授權聲明。

用法：python3 scripts/split-brush-fonts.py   （需要 fonttools 與 brotli）
"""
import os, sys, io
from fontTools.ttLib import TTFont
from fontTools import subset

ROOT = os.path.join(os.path.dirname(__file__), '..', 'src', 'fonts', 'brush')
FONTS = [
    ('source/MasaFont-Regular.woff2', 'QJ Xingshu', 'qj-xingshu', '正風毛筆（行書）改作'),
    ('source/Bakudai-Regular.woff2', 'QJ Maobi', 'qj-maobi', '莫大毛筆改作'),
]

def big5_common():
    out = []
    for hi in range(0xA4, 0xC7):
        for lo in list(range(0x40, 0x7F)) + list(range(0xA1, 0xFF)):
            b = bytes([hi, lo])
            if b >= b'\xc6\x7f':
                continue
            try:
                out.append(ord(b.decode('big5')))
            except UnicodeDecodeError:
                pass
    return out

def ranges(cps):
    cps = sorted(cps)
    out, a, b = [], cps[0], cps[0]
    for c in cps[1:]:
        if c == b + 1:
            b = c
            continue
        out.append((a, b)); a = b = c
    out.append((a, b))
    return ', '.join(f'U+{x:X}' if x == y else f'U+{x:X}-{y:X}' for x, y in out)

def rename(font, family, note):
    name = font['name']
    copyright_ = name.getDebugName(0) or ''
    for rec in list(name.names):
        if rec.nameID in (1, 3, 4, 6, 16, 17, 18, 21, 22):
            name.removeNames(nameID=rec.nameID)
    ps = family.replace(' ', '') + '-Regular'
    for nid, val in ((1, family), (2, 'Regular'), (3, f'{ps};split'), (4, f'{family} Regular'), (6, ps)):
        name.setName(val, nid, 3, 1, 0x409)
    name.setName(copyright_ + f'\nModified Version ({note}): subset for web by 全景印務, renamed per SIL OFL 1.1.', 0, 3, 1, 0x409)

def main():
    common = big5_common()
    css = ['/* 由 scripts/split-brush-fonts.py 產生，請勿手改。SIL OFL 1.1，見 src/fonts/brush/README.md */']
    for src, family, slug, note in FONTS:
        base = TTFont(os.path.join(ROOT, src))
        base.flavor = None
        raw = io.BytesIO(); base.save(raw); raw = raw.getvalue()  # 先解一次 woff2，之後每片從 TTF 讀，快很多
        cmap = set(base.getBestCmap())
        ascii_ = [c for c in sorted(cmap) if c < 0x3000]
        com = [c for c in common if c in cmap]
        comset = set(com) | set(ascii_)
        rest = [c for c in sorted(cmap) if c not in comset]
        chunks = [ascii_] + [com[i:i + 400] for i in range(0, len(com), 400)] + [rest[i:i + 1500] for i in range(0, len(rest), 1500)]
        chunks = [c for c in chunks if c]
        outdir = os.path.join(ROOT, slug)
        os.makedirs(outdir, exist_ok=True)
        for f in os.listdir(outdir):
            os.remove(os.path.join(outdir, f))
        for i, cps in enumerate(chunks):
            font = TTFont(io.BytesIO(raw), lazy=True)
            opts = subset.Options()
            opts.layout_features = ['*']
            opts.name_IDs = ['*']
            opts.name_languages = ['*']
            opts.notdef_outline = True
            opts.flavor = 'woff2'
            opts.hinting = False
            sub = subset.Subsetter(opts)
            sub.populate(unicodes=cps)
            sub.subset(font)
            rename(font, family, note)
            font.flavor = 'woff2'
            fn = f'{slug}-{i:03d}.woff2'
            font.save(os.path.join(outdir, fn))
            css.append(f"@font-face {{\n  font-family: '{family}';\n  font-style: normal;\n  font-weight: 400;\n  font-display: swap;\n  src: url('./{slug}/{fn}') format('woff2');\n  unicode-range: {ranges(cps)};\n}}")
        print(family, len(chunks), 'chunks', file=sys.stderr)
    with open(os.path.join(ROOT, 'brush.css'), 'w', encoding='utf-8') as f:
        f.write('\n'.join(css) + '\n')

main()
