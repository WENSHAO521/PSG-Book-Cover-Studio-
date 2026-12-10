"""Small ICC binary helpers for the PSG Open Color Profiles build.

Only the pieces the build needs: read the tag table, drop tags, normalise the
header for byte-reproducible output, and write a compact v4 CMYK profile
(lutAtoB / lutBtoA) for the Micro profile.  No third-party dependencies.
"""
import hashlib
import struct

HEADER = 128


def u32(b, o):
    return int.from_bytes(b[o:o + 4], "big")


def tags(b):
    """Return [(signature, offset, size)] in table order."""
    n = u32(b, HEADER)
    out = []
    for i in range(n):
        o = HEADER + 4 + 12 * i
        out.append((b[o:o + 4].decode("latin-1"), u32(b, o + 4), u32(b, o + 8)))
    return out


def tag_data(b, sig):
    for s, off, size in tags(b):
        if s == sig:
            return b[off:off + size]
    return None


def _pad4(data):
    return data + b"\0" * (-len(data) % 4)


def assemble(header, items):
    """items = [(signature, bytes)]; identical payloads are stored once."""
    count = len(items)
    pos = HEADER + 4 + 12 * count
    blobs, table, seen = [], [], {}
    for sig, data in items:
        key = bytes(data)
        if key not in seen:
            seen[key] = pos
            blobs.append(_pad4(key))
            pos += len(blobs[-1])
        table.append((sig, seen[key], len(key)))
    body = b"".join(blobs)
    out = bytearray(header[:HEADER])
    out += count.to_bytes(4, "big")
    for sig, off, size in table:
        out += sig.encode("latin-1") + off.to_bytes(4, "big") + size.to_bytes(4, "big")
    out += body
    out[0:4] = len(out).to_bytes(4, "big")
    return bytes(out)


def drop_tags(b, drop):
    items = [(s, b[o:o + n]) for s, o, n in tags(b) if s not in drop]
    return assemble(b[:HEADER], items)


def profile_id(b):
    """ICC v4 Profile ID: MD5 with flags, intent and ID fields zeroed."""
    t = bytearray(b)
    t[44:48] = b"\0" * 4
    t[64:68] = b"\0" * 4
    t[84:100] = b"\0" * 16
    return hashlib.md5(bytes(t)).digest()


def normalise(b, date, creator=b"PSG "):
    """Fix the creation date and creator so a rebuild gives identical bytes."""
    t = bytearray(b)
    y, mo, d = (int(x) for x in date.split("-"))
    t[24:36] = struct.pack(">6H", y, mo, d, 0, 0, 0)
    t[80:84] = creator
    t[84:100] = b"\0" * 16
    if t[8] >= 4:
        t[84:100] = profile_id(bytes(t))
    return bytes(t)


def header_ok(b):
    return (len(b) >= HEADER + 4 and u32(b, 0) == len(b) and b[36:40] == b"acsp"
            and b[12:20] == b"prtrCMYK" and b[20:24] == b"Lab ")


# ---------------------------------------------------------------- v4 writer

def s15(v):
    return int(round(v * 65536)).to_bytes(4, "big", signed=True)


def xyz_tag(x, y, z):
    return b"XYZ " + b"\0" * 4 + s15(x) + s15(y) + s15(z)


def mluc(text):
    s = text.encode("utf-16-be")
    return (b"mluc" + b"\0" * 4 + (1).to_bytes(4, "big") + (12).to_bytes(4, "big")
            + b"enUS" + len(s).to_bytes(4, "big") + (28).to_bytes(4, "big") + s)


def para_identity():
    return b"para" + b"\0" * 4 + b"\0\0\0\0" + s15(1.0)


def curv(values):
    """values in 0..1, at least 2 entries."""
    out = b"curv" + b"\0" * 4 + len(values).to_bytes(4, "big")
    for v in values:
        out += int(round(max(0.0, min(1.0, v)) * 65535)).to_bytes(2, "big")
    return out


def _clut(grid, outputs, values, precision):
    head = bytes(grid) + b"\0" * (16 - len(grid)) + bytes([precision, 0, 0, 0])
    if precision == 1:
        data = bytes(int(round(max(0.0, min(1.0, v)) * 255)) for v in values)
    else:
        data = b"".join(int(round(max(0.0, min(1.0, v)) * 65535)).to_bytes(2, "big")
                        for v in values)
    return head + data


def lut_ab(sig, nin, nout, a_curves, b_curves, grid, values, precision):
    """mAB (A->CLUT->B) or mBA (B->CLUT->A) with no matrix / M curves.

    a_curves: curves on the device side, b_curves on the PCS side.
    """
    clut = _pad4(_clut(grid, nout, values, precision))
    bc = b"".join(_pad4(c) for c in b_curves)
    ac = b"".join(_pad4(c) for c in a_curves)
    base = 32
    if sig == "mAB ":
        off_b = base
        off_clut = off_b + len(bc)
        off_a = off_clut + len(clut)
        body = bc + clut + ac
    else:
        off_b = base
        off_clut = off_b + len(bc)
        off_a = off_clut + len(clut)
        body = bc + clut + ac
    head = (sig.encode() + b"\0" * 4 + bytes([nin, nout, 0, 0])
            + off_b.to_bytes(4, "big") + (0).to_bytes(4, "big") + (0).to_bytes(4, "big")
            + off_clut.to_bytes(4, "big") + off_a.to_bytes(4, "big"))
    return head + body


def v4_cmyk_header(date):
    h = bytearray(HEADER)
    h[4:8] = b"\0\0\0\0"
    h[8:12] = bytes([4, 0x30, 0, 0])
    h[12:16] = b"prtr"
    h[16:20] = b"CMYK"
    h[20:24] = b"Lab "
    h[36:40] = b"acsp"
    h[64:68] = (0).to_bytes(4, "big")  # perceptual
    h[68:80] = s15(0.9642) + s15(1.0) + s15(0.8249)
    return normalise(bytes(h), date)


# ------------------------------------------------- v4 evaluator (verification)

def _s15f(b, o):
    return int.from_bytes(b[o:o + 4], "big", signed=True) / 65536


def _curve(b, o):
    sig = b[o:o + 4]
    if sig == b"para":
        if int.from_bytes(b[o + 8:o + 10], "big") != 0:
            raise ValueError("only parametric type 0 supported")
        g = _s15f(b, o + 12)
        return (lambda x: max(0.0, x) ** g), 16
    if sig == b"curv":
        n = u32(b, o + 8)
        vals = [int.from_bytes(b[o + 12 + 2 * i:o + 14 + 2 * i], "big") / 65535 for i in range(n)]

        def f(x):
            p = max(0.0, min(1.0, x)) * (n - 1)
            i = min(int(p), n - 2)
            return vals[i] + (p - i) * (vals[i + 1] - vals[i])
        return f, 12 + 2 * n
    raise ValueError("unsupported curve type")


def _curves(b, o, n):
    out = []
    for _ in range(n):
        f, size = _curve(b, o)
        out.append(f)
        o += size + (-size % 4)
    return out


class Lut:
    """Evaluate a lutAtoBType / lutBtoAType written by lut_ab (no matrix, no M curves)."""

    def __init__(self, data):
        self.sig = data[:4].decode()
        self.nin, self.nout = data[8], data[9]
        off_b, off_clut, off_a = u32(data, 12), u32(data, 24), u32(data, 28)
        self.grid = list(data[off_clut:off_clut + self.nin])
        prec = data[off_clut + 16]
        n = 1
        for g in self.grid:
            n *= g
        n *= self.nout
        base = off_clut + 20
        if prec == 1:
            self.table = [v / 255 for v in data[base:base + n]]
        else:
            self.table = [int.from_bytes(data[base + 2 * i:base + 2 * i + 2], "big") / 65535 for i in range(n)]
        if self.sig == "mAB ":
            self.cin = _curves(data, off_a, self.nin)
            self.cout = _curves(data, off_b, self.nout)
        else:
            self.cin = _curves(data, off_b, self.nin)
            self.cout = _curves(data, off_a, self.nout)

    def __call__(self, x):
        x = [c(max(0.0, min(1.0, v))) for c, v in zip(self.cin, x)]
        pos, frac = [], []
        for v, g in zip(x, self.grid):
            p = max(0.0, min(1.0, v)) * (g - 1)
            i = min(int(p), g - 2)
            pos.append(i)
            frac.append(p - i)
        strides = []
        s = self.nout
        for g in reversed(self.grid):
            strides.append(s)
            s *= g
        strides.reverse()
        out = [0.0] * self.nout
        for corner in range(1 << self.nin):
            w, idx = 1.0, 0
            for d in range(self.nin):
                bit = (corner >> (self.nin - 1 - d)) & 1
                w *= frac[d] if bit else 1 - frac[d]
                idx += (pos[d] + bit) * strides[d]
            if w:
                for k in range(self.nout):
                    out[k] += w * self.table[idx + k]
        return [c(v) for c, v in zip(self.cout, out)]
