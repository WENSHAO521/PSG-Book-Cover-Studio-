"""產生 src/interior/strokeorder.ts：CNS11643 全字庫筆順排序表（U+3400–U+9FFF）。

用法：python3 scripts/build-stroke-order.py <資料夾>
資料夾裡要有全字庫開放資料的 CNS_strokes_sequence.txt、
「CNS2UNICODE_Unicode BMP.txt」（https://data.gov.tw/dataset/5961，
或 GitHub 鏡像 yintzuyuan/CNS11643-OpenData 的 Tables/）。

每個字依（筆畫數、筆順數字序列、碼位）排出名次，名次以 3 個 64 進位字元記錄，
000 表示全字庫沒有這個字。筆畫數由名次落在哪一段推回。
"""
import sys, os

ALPHA = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_'
FROM, TO = 0x3400, 0x9FFF

def load(path, key=0, val=1):
    out = {}
    for line in open(path, encoding='utf-8-sig'):
        a = line.rstrip('\r\n').split('\t')
        if len(a) > max(key, val):
            out[a[key]] = a[val]
    return out

d = sys.argv[1]
seq = load(os.path.join(d, 'CNS_strokes_sequence.txt'))
uni = {}
for cns, hexcp in load(os.path.join(d, 'CNS2UNICODE_Unicode BMP.txt')).items():
    cp = int(hexcp, 16)
    if FROM <= cp <= TO and cns in seq and seq[cns].isdigit():
        # 同一個碼位對到多個 CNS 字碼時取第一個
        uni.setdefault(cp, seq[cns])

order = sorted(uni, key=lambda cp: (len(uni[cp]), uni[cp], cp))
rank = {cp: i + 1 for i, cp in enumerate(order)}
bounds = []  # bounds[n] = 第一個 n+1 畫字的名次
for cp in order:
    n = len(uni[cp])
    while len(bounds) < n:
        bounds.append(rank[cp])
enc = lambda r: ALPHA[r >> 12] + ALPHA[(r >> 6) & 63] + ALPHA[r & 63]
data = ''.join(enc(rank.get(cp, 0)) for cp in range(FROM, TO + 1))
chunks = [data[i:i + 3000] for i in range(0, len(data), 3000)]
with open(os.path.join(os.path.dirname(__file__), '..', 'src', 'interior', 'strokeorder.ts'), 'w', encoding='utf-8') as f:
    f.write('/**\n')
    f.write(' * 漢字筆順排序表（U+3400–U+9FFF），由 scripts/build-stroke-order.py 從 CNS11643 中文標準交換碼全字庫的\n')
    f.write(' * 筆順資料（CNS_strokes_sequence.txt）產生。資料來源：全字庫，政府資料開放授權條款第 1 版。\n')
    f.write(' * 每字 3 個 64 進位字元：依（筆畫數、筆順 1橫 2豎 3撇 4點 5折、碼位）排序後的名次，000 表示沒有資料。\n')
    f.write(f' * 收錄 {len(uni)} 字。\n */\n')
    f.write(f"export const ORDER_FROM = 0x{FROM:X};\n")
    f.write(f"export const ORDER_ALPHABET = '{ALPHA}';\n")
    f.write('/** STROKE_BOUNDS[n] 是第一個 n+1 畫字的名次 */\n')
    f.write(f"export const STROKE_BOUNDS = [{', '.join(map(str, bounds))}];\n")
    f.write('export const ORDER_DATA =\n')
    f.write(' +\n'.join(f"  '{c}'" for c in chunks) + ';\n')
print(len(uni), 'chars,', len(data), 'bytes, max strokes', len(bounds))
