"""
把「一點明體」（I.Ming 8.10，IPA 字型授權 v1.0）切成依 unicode-range 載入的小檔，並產生 @font-face CSS。

為什麼要切：原檔 25 MB，部署上傳大檔會失敗；切片後瀏覽器只下載用到的字所在的那幾片，每片小於 1 MB。
授權：IPA Font License v1.0。切片屬於「派生程式」（第 1 條第 3 項），依第 3 條第 1 項再散布時必須：
  (4) 不得沿用原字型名稱 → 改名為 QJ Chuanming（傳承明體），檔名、name 表都不含原名；
  (3) 以同一授權（IPA v1.0）授權 → src/fonts/chuanming/IPA_Font_License_Agreement_v1.0.txt；
  (1)(2) 提供派生程式本身與換回原版的方法 → README 註明原檔網址與本腳本（重新切片即可得到同樣的檔案）。
原檔不放進版本庫，執行時下載到 src/fonts/chuanming/source/（已列入 .gitignore）。

用法：python3 scripts/split-chuanming.py   （需要 fonttools 與 brotli）
"""
import os, sys, io, urllib.request
from fontTools.ttLib import TTFont
from fontTools import subset

ROOT = os.path.join(os.path.dirname(__file__), '..', 'src', 'fonts', 'chuanming')
URL = 'https://raw.githubusercontent.com/ichitenfont/I.Ming/master/8.10/I.Ming-8.10.ttf'
SRC = os.path.join(ROOT, 'source', 'I.Ming-8.10.ttf')
FAMILY, SLUG = 'QJ Chuanming', 'qj-chuanming'
MAX = 950_000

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

def rename(font):
    name = font['name']
    for rec in list(name.names):
        if rec.nameID in (1, 3, 4, 6, 16, 17, 18, 21, 22):
            name.removeNames(nameID=rec.nameID)
    ps = FAMILY.replace(' ', '') + '-Regular'
    for nid, val in ((1, FAMILY), (2, 'Regular'), (3, f'{ps};split'), (4, f'{FAMILY} Regular'), (6, ps)):
        name.setName(val, nid, 3, 1, 0x409)
    c = name.getDebugName(0) or ''
    name.setName(c + '\nDerived Program under the IPA Font License v1.0: web subset by 全景印務 (renamed; original: ' + URL + ').', 0, 3, 1, 0x409)

def cut(raw, cps):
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
    rename(font)
    font.flavor = 'woff2'
    out = io.BytesIO(); font.save(out)
    return out.getvalue()

def main():
    if not os.path.exists(SRC):
        os.makedirs(os.path.dirname(SRC), exist_ok=True)
        print('downloading', URL, file=sys.stderr)
        urllib.request.urlretrieve(URL, SRC)
    raw = open(SRC, 'rb').read()
    cmap = set(TTFont(io.BytesIO(raw), lazy=True).getBestCmap())
    head = [c for c in sorted(cmap) if c < 0x3040 or 0xFF00 <= c <= 0xFFEF]
    com = [c for c in big5_common() if c in cmap]
    done = set(head) | set(com)
    rest = [c for c in sorted(cmap) if c not in done]
    plan = [head] + [com[i:i + 350] for i in range(0, len(com), 350)] + [rest[i:i + 900] for i in range(0, len(rest), 900)]
    outdir = os.path.join(ROOT, SLUG)
    os.makedirs(outdir, exist_ok=True)
    for f in os.listdir(outdir):
        os.remove(os.path.join(outdir, f))
    css = ['/* 由 scripts/split-chuanming.py 產生，請勿手改。IPA Font License v1.0 派生程式，見 src/fonts/chuanming/README.md */']
    n = 0
    queue = [c for c in plan if c]
    while queue:
        cps = queue.pop(0)
        data = cut(raw, cps)
        if len(data) > MAX and len(cps) > 1:  # 太大就對半再切
            h = len(cps) // 2
            queue[0:0] = [cps[:h], cps[h:]]
            continue
        fn = f'{SLUG}-{n:03d}.woff2'
        open(os.path.join(outdir, fn), 'wb').write(data)
        css.append(f"@font-face {{\n  font-family: '{FAMILY}';\n  font-style: normal;\n  font-weight: 400;\n  font-display: swap;\n  src: url('./{SLUG}/{fn}') format('woff2');\n  unicode-range: {ranges(cps)};\n}}")
        n += 1
        print(fn, len(cps), len(data), file=sys.stderr)
    with open(os.path.join(ROOT, 'chuanming.css'), 'w', encoding='utf-8') as f:
        f.write('\n'.join(css) + '\n')
    print(FAMILY, n, 'chunks', file=sys.stderr)

main()
