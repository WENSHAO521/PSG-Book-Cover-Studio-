"""CGATS reading/writing, CIEDE2000 and the aim-alignment model (stdlib only)."""
import math
import re

D50 = (96.42, 100.0, 82.49)


def read_cgats(text):
    """Return (header_lines, fields, rows); rows are dicts of floats/strings."""
    lines = text.splitlines()
    header, fields, rows = [], [], []
    i = 0
    while i < len(lines):
        s = lines[i].strip()
        if s == "BEGIN_DATA_FORMAT":
            i += 1
            while lines[i].strip() != "END_DATA_FORMAT":
                fields += lines[i].split()
                i += 1
        elif s == "BEGIN_DATA":
            i += 1
            while lines[i].strip() != "END_DATA":
                parts = lines[i].split()
                if parts:
                    if len(parts) != len(fields):
                        raise ValueError("CGATS row width mismatch at line %d" % (i + 1))
                    row = {}
                    for k, v in zip(fields, parts):
                        try:
                            row[k] = float(v.replace(",", "."))
                        except ValueError:
                            row[k] = v.strip('"')
                    rows.append(row)
                i += 1
        else:
            header.append(lines[i])
        i += 1
    if not fields or not rows:
        raise ValueError("CGATS data section missing")
    return header, fields, rows


def cmyk_lab(rows):
    need = ("CMYK_C", "CMYK_M", "CMYK_Y", "CMYK_K", "LAB_L", "LAB_A", "LAB_B")
    for k in need:
        if k not in rows[0]:
            raise ValueError("CGATS field missing: " + k)
    return [((r["CMYK_C"], r["CMYK_M"], r["CMYK_Y"], r["CMYK_K"]),
             (r["LAB_L"], r["LAB_A"], r["LAB_B"])) for r in rows]


def write_cgats(descriptor, originator, comments, pairs):
    out = ["CGATS.17", 'ORIGINATOR "%s"' % originator, 'DESCRIPTOR "%s"' % descriptor]
    out += ["# " + c for c in comments]
    out += ['MEASUREMENT_GEOMETRY "computed"', "NUMBER_OF_FIELDS 8", "BEGIN_DATA_FORMAT",
            "SAMPLE_ID CMYK_C CMYK_M CMYK_Y CMYK_K LAB_L LAB_A LAB_B", "END_DATA_FORMAT",
            "NUMBER_OF_SETS %d" % len(pairs), "BEGIN_DATA"]
    for n, (cmyk, lab) in enumerate(pairs, 1):
        out.append("%d\t%s\t%s" % (n, "\t".join(_num(v) for v in cmyk),
                                     "\t".join("%.2f" % v for v in lab)))
    out.append("END_DATA")
    return "\n".join(out) + "\n"


def _num(v):
    return ("%.2f" % v).rstrip("0").rstrip(".") if v % 1 else str(int(v))


def de2000(l1, l2):
    L1, a1, b1 = l1
    L2, a2, b2 = l2
    C1, C2 = math.hypot(a1, b1), math.hypot(a2, b2)
    Cb = (C1 + C2) / 2
    G = 0.5 * (1 - math.sqrt(Cb ** 7 / (Cb ** 7 + 25 ** 7)))
    a1p, a2p = (1 + G) * a1, (1 + G) * a2
    C1p, C2p = math.hypot(a1p, b1), math.hypot(a2p, b2)
    h1p = math.degrees(math.atan2(b1, a1p)) % 360
    h2p = math.degrees(math.atan2(b2, a2p)) % 360
    dLp, dCp = L2 - L1, C2p - C1p
    if C1p * C2p == 0:
        dhp = 0.0
    else:
        dhp = h2p - h1p
        if dhp > 180:
            dhp -= 360
        elif dhp < -180:
            dhp += 360
    dHp = 2 * math.sqrt(C1p * C2p) * math.sin(math.radians(dhp / 2))
    Lbp, Cbp = (L1 + L2) / 2, (C1p + C2p) / 2
    if C1p * C2p == 0:
        hbp = h1p + h2p
    elif abs(h1p - h2p) <= 180:
        hbp = (h1p + h2p) / 2
    else:
        hbp = (h1p + h2p + 360) / 2 if h1p + h2p < 360 else (h1p + h2p - 360) / 2
    T = (1 - 0.17 * math.cos(math.radians(hbp - 30)) + 0.24 * math.cos(math.radians(2 * hbp))
         + 0.32 * math.cos(math.radians(3 * hbp + 6)) - 0.20 * math.cos(math.radians(4 * hbp - 63)))
    dtheta = 30 * math.exp(-(((hbp - 275) / 25) ** 2))
    Rc = 2 * math.sqrt(Cbp ** 7 / (Cbp ** 7 + 25 ** 7))
    Sl = 1 + 0.015 * (Lbp - 50) ** 2 / math.sqrt(20 + (Lbp - 50) ** 2)
    Sc = 1 + 0.045 * Cbp
    Sh = 1 + 0.015 * Cbp * T
    Rt = -math.sin(math.radians(2 * dtheta)) * Rc
    return math.sqrt((dLp / Sl) ** 2 + (dCp / Sc) ** 2 + (dHp / Sh) ** 2
                     + Rt * (dCp / Sc) * (dHp / Sh))


def stats(values):
    v = sorted(values)
    n = len(v)
    p95 = v[min(n - 1, int(math.ceil(0.95 * n)) - 1)]
    return {"count": n, "mean": sum(v) / n, "p95": p95, "max": v[-1]}


# ------------------------------------------------------------ tone values

def lab_to_xyz(lab):
    L, a, b = lab
    fy = (L + 16) / 116
    fx, fz = fy + a / 500, fy - b / 200

    def finv(t):
        return t ** 3 if t > 6 / 29 else 3 * (6 / 29) ** 2 * (t - 4 / 29)
    return tuple(n * finv(f) for n, f in zip(D50, (fx, fy, fz)))


def _v(xyz):
    """Linear tristimulus ratios (Murray-Davies style colorimetric tone value)."""
    return [100 * c / n for c, n in zip(xyz, D50)]


def sctv(paper, solid, tint):
    """Colorimetric tone value in percent: distance in linear CIE XYZ from paper,
    relative to the solid (a Murray-Davies style approximation)."""
    vp, vs, vt = _v(lab_to_xyz(paper)), _v(lab_to_xyz(solid)), _v(lab_to_xyz(tint))
    num = math.sqrt(sum((t - p) ** 2 for t, p in zip(vt, vp)))
    den = math.sqrt(sum((s - p) ** 2 for s, p in zip(vs, vp)))
    return 100 * num / den


# Filter band used as a status-density surrogate: cyan ~ X (red), magenta ~ Y,
# yellow ~ Z (blue), black ~ Y.
DENSITY_BAND = (0, 1, 2, 1)


def md_tone(paper, solid, tint, channel):
    """Murray-Davies tone value (percent) from one CIE XYZ band, a densitometric surrogate."""
    band = DENSITY_BAND[channel]
    p, s, t = (lab_to_xyz(x)[band] for x in (paper, solid, tint))
    return 100 * (p - t) / (p - s)


def tone_value(metric, paper, solid, tint, channel):
    if metric == "density":
        return md_tone(paper, solid, tint, channel)
    if metric == "colorimetric":
        return sctv(paper, solid, tint)
    raise ValueError("unknown TVI metric: " + metric)


def invert_monotone(xs, ys, y):
    """xs ascending, ys non-decreasing; return x with f(x)=y by linear interpolation."""
    if y <= ys[0]:
        return xs[0]
    if y >= ys[-1]:
        return xs[-1]
    for i in range(1, len(xs)):
        if ys[i] >= y:
            y0, y1 = ys[i - 1], ys[i]
            t = 0 if y1 == y0 else (y - y0) / (y1 - y0)
            return xs[i - 1] + t * (xs[i] - xs[i - 1])
    return xs[-1]


def tone_map(ramp_values, base_curve, target_tvi50):
    """Build v -> v' so the base tone curve shows the target mid-tone TVI.

    base_curve: tone values (SCTV %) of the base condition at ramp_values.
    The base TVI shape is scaled so that its 50 % value equals target_tvi50.
    """
    base_tvi = [t - v for v, t in zip(ramp_values, base_curve)]
    tvi50 = base_tvi[ramp_values.index(50)]
    if tvi50 <= 0:
        raise ValueError("Base condition has no mid-tone TVI")
    k = target_tvi50 / tvi50
    targets = [v + k * d for v, d in zip(ramp_values, base_tvi)]
    # enforce monotonic base curve for inversion
    mono = []
    for t in base_curve:
        mono.append(max(t, mono[-1]) if mono else t)
    mapped = [invert_monotone(ramp_values, mono, min(100.0, max(0.0, t))) for t in targets]
    mapped[0], mapped[-1] = 0.0, 100.0
    return mapped


def interp(xs, ys, x):
    if x <= xs[0]:
        return ys[0]
    for i in range(1, len(xs)):
        if x <= xs[i]:
            t = (x - xs[i - 1]) / (xs[i] - xs[i - 1])
            return ys[i - 1] + t * (ys[i] - ys[i - 1])
    return ys[-1]


# Neugebauer primaries, keyed by which inks are solid.
PRIMARIES = [(c, m, y, k) for k in (0, 1) for y in (0, 1) for m in (0, 1) for c in (0, 1)]


def primary_delta(key, deltas):
    c, m, y, k = key
    if k:
        return deltas["K"]
    name = {(0, 0, 0): "paper", (1, 0, 0): "C", (0, 1, 0): "M", (0, 0, 1): "Y",
            (0, 1, 1): "R", (1, 0, 1): "G", (1, 1, 0): "B"}.get((c, m, y))
    if name:
        return deltas[name]
    return [sum(deltas[n][i] for n in ("R", "G", "B")) / 3 for i in range(3)]


def demichel_delta(cmyk, deltas):
    f = [v / 100 for v in cmyk]
    out = [0.0, 0.0, 0.0]
    for key in PRIMARIES:
        w = 1.0
        for on, a in zip(key, f):
            w *= a if on else 1 - a
        if w:
            d = primary_delta(key, deltas)
            for i in range(3):
                out[i] += w * d[i]
    return out


def xyz_to_lab(xyz, white=D50):
    def f(t):
        return t ** (1 / 3) if t > (6 / 29) ** 3 else t / (3 * (6 / 29) ** 2) + 4 / 29
    fx, fy, fz = (f(c / n) for c, n in zip(xyz, white))
    return (116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz))
