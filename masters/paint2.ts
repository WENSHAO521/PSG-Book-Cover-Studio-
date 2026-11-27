/**
 * PSG 原創程序插畫（第二批，供 37 款常規母版）：
 * 傳統紋樣帶、拓片紋理、殿堂立面（中式／韓式／學院）、鳥居、墨竹、葉叢、
 * 點陣、線框立方體、流線、同心弧、世界點陣地圖、線描地球、幾何網格塊。
 */
import { svg, nid, f, rng, fractal, inkFilter, leafShape } from './paint';
import { LAND_ROWS, LAND_STEP, LAND_LAT0, LAND_LON0 } from './worldDots';

/* ---------------- 傳統紋樣帶（直向） ---------------- */

export function patternBand(w: number, h: number, kind: 'meander' | 'cloud' | 'vine' | 'coin', color: string, bg: string): string {
  const out: string[] = [`<rect width="${w}" height="${h}" fill="${bg}"/>`];
  const u = w * 0.62; // 單元大小
  const x0 = (w - u) / 2;
  const sw = f(Math.max(0.35, u * 0.06));
  if (kind === 'meander') {
    // 回紋：連續方螺旋
    for (let y = 2; y < h - u; y += u) {
      const s = u;
      const d = `M${f(x0)} ${f(y + s)} V${f(y)} H${f(x0 + s)} V${f(y + s * 0.8)} H${f(x0 + s * 0.2)} V${f(y + s * 0.2)} H${f(x0 + s * 0.6)} V${f(y + s * 0.6)} H${f(x0 + s * 0.4)}`;
      out.push(`<path d="${d}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linejoin="miter"/>`);
    }
    out.push(`<path d="M${f(x0 - u * 0.12)} 0V${h}M${f(x0 + u * 1.12)} 0V${h}" stroke="${color}" stroke-width="${f(sw * 0.6)}"/>`);
  } else if (kind === 'cloud') {
    for (let y = u * 0.7, k = 0; y < h; y += u * 1.15, k++) {
      const cx = w / 2 + (k % 2 ? u * 0.12 : -u * 0.12);
      let d = '';
      for (let i = 0; i <= 50; i++) {
        const t = i / 50;
        const a = t * Math.PI * 3.2 * (k % 2 ? 1 : -1);
        const rr = u * 0.42 * (1 - t * 0.8);
        d += `${i ? 'L' : 'M'}${f(cx + Math.cos(a) * rr)} ${f(y + Math.sin(a) * rr)}`;
      }
      out.push(`<path d="${d}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round"/>`);
      out.push(`<path d="M${f(cx - u * 0.42)} ${f(y)} q ${f(-u * 0.2)} ${f(u * 0.45)} ${f(u * 0.2)} ${f(u * 0.72)}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round"/>`);
    }
  } else if (kind === 'vine') {
    // 卷草：正弦主莖＋交替卷鬚與葉
    let d = '';
    for (let y = 0; y <= h; y += 0.8) d += `${y ? 'L' : 'M'}${f(w / 2 + Math.sin(y / (u * 0.55)) * u * 0.32)} ${f(y)}`;
    out.push(`<path d="${d}" fill="none" stroke="${color}" stroke-width="${sw}"/>`);
    for (let y = u * 0.4, k = 0; y < h; y += u * 0.86, k++) {
      const sx = w / 2 + Math.sin(y / (u * 0.55)) * u * 0.32;
      const dir = k % 2 ? 1 : -1;
      let c = '';
      for (let i = 0; i <= 30; i++) {
        const t = i / 30;
        const a = t * Math.PI * 2.4;
        const rr = u * 0.3 * (1 - t * 0.85);
        c += `${i ? 'L' : 'M'}${f(sx + dir * (u * 0.3 - Math.cos(a) * rr))} ${f(y - Math.sin(a) * rr)}`;
      }
      out.push(`<path d="${c}" fill="none" stroke="${color}" stroke-width="${f(sw * 0.8)}" stroke-linecap="round"/>`);
      out.push(`<path d="M${f(sx)} ${f(y + u * 0.2)} q ${f(-dir * u * 0.35)} ${f(u * 0.05)} ${f(-dir * u * 0.42)} ${f(u * 0.38)} q ${f(dir * u * 0.3)} ${f(-u * 0.05)} ${f(dir * u * 0.42)} ${f(-u * 0.38)}Z" fill="${color}" fill-opacity=".85"/>`);
    }
  } else {
    // 錢紋：相交圓
    const r = u * 0.5;
    for (let y = 0; y < h + r; y += r) out.push(`<circle cx="${f(w / 2)}" cy="${f(y)}" r="${f(r)}" fill="none" stroke="${color}" stroke-width="${sw}"/>`);
    out.push(`<path d="M${f(w / 2 - r)} 0V${h}M${f(w / 2 + r)} 0V${h}" stroke="${color}" stroke-width="${sw}"/>`);
  }
  return svg(w, h, out.join(''));
}

/* ---------------- 拓片紋理（金石） ---------------- */

export function rubbing(w: number, h: number, seed = 4): string {
  const id = nid('rub');
  const r = rng(seed);
  const cracks: string[] = [];
  for (let i = 0; i < 9; i++) {
    let x = r() * w;
    let y = r() * h;
    let d = `M${f(x)} ${f(y)}`;
    for (let k = 0; k < 8; k++) { x += (r() - 0.5) * 6; y += r() * 8; d += `L${f(x)} ${f(y)}`; }
    cracks.push(d);
  }
  // 界格：碑刻的直行界線
  let grid = '';
  for (let x = w * 0.18; x < w; x += w * 0.22) grid += `M${f(x)} 0V${h}`;
  return svg(w, h, `<defs><filter id="${id}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".55" numOctaves="4" seed="${seed}"/>
      <feColorMatrix type="matrix" values="0 0 0 0 .85  0 0 0 0 .85  0 0 0 0 .83  1.6 0 0 0 -.78"/></filter></defs>
    <rect width="${w}" height="${h}" fill="#2b2c2e"/>
    <rect width="${w}" height="${h}" filter="url(#${id})"/>
    <path d="${grid}" stroke="#d9d7d0" stroke-opacity=".28" stroke-width=".25"/>
    <path d="${cracks.join('')}" stroke="#d9d7d0" stroke-opacity=".35" stroke-width=".18" fill="none"/>`);
}

/* ---------------- 殿堂立面線圖 ---------------- */

export interface HallOpt { ink?: string; style?: 'cn' | 'kr' | 'academy'; wash?: boolean; accent?: string; bays?: number }

export function hall(w: number, h: number, o: HallOpt = {}): string {
  const ink = o.ink ?? '#1f2328';
  const style = o.style ?? 'cn';
  const bays = o.bays ?? 5;
  const cx = w / 2;
  const base = h * 0.96;
  const bw = w * (style === 'academy' ? 0.78 : 0.7);
  const platH = h * 0.08;
  const colH = h * (style === 'kr' ? 0.26 : 0.28);
  const eaveY = base - platH - colH - h * 0.05;
  const ridgeY = eaveY - h * (style === 'kr' ? 0.3 : 0.34);
  const over = w * (style === 'kr' ? 0.14 : 0.11); // 出簷
  const L = cx - bw / 2 - over;
  const R = cx + bw / 2 + over;
  const rw = bw * (style === 'academy' ? 0.36 : 0.3);
  const lift = h * (style === 'kr' ? 0.07 : 0.045); // 起翹
  const sag = h * (style === 'kr' ? 0.03 : 0.02);
  const clip = nid('roof');
  const roof = `M${f(cx - rw)} ${f(ridgeY)} H${f(cx + rw)} Q ${f(cx + rw + bw * 0.12)} ${f(eaveY - h * 0.02)} ${f(R)} ${f(eaveY - lift)} Q ${f(cx)} ${f(eaveY + sag * 2)} ${f(L)} ${f(eaveY - lift)} Q ${f(cx - rw - bw * 0.12)} ${f(eaveY - h * 0.02)} ${f(cx - rw)} ${f(ridgeY)} Z`;
  const parts: string[] = [];
  const defs: string[] = [`<clipPath id="${clip}"><path d="${roof}"/></clipPath>`];
  const fid = nid('hw');
  if (o.wash) {
    defs.push(inkFilter(fid, 1.2, 0.08, 5));
    const g = nid('rg');
    defs.push(`<linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${ink}" stop-opacity=".9"/><stop offset="1" stop-color="${ink}" stop-opacity=".55"/></linearGradient>`);
    parts.push(`<path d="${roof}" fill="url(#${g})" filter="url(#${fid})"/>`);
  } else parts.push(`<path d="${roof}" fill="#fff" stroke="${ink}" stroke-width=".35"/>`);
  // 瓦壟
  let tiles = '';
  for (let x = L; x <= R; x += 1.1) tiles += `M${f(x)} ${f(ridgeY)}V${f(eaveY + sag * 2)}`;
  parts.push(`<g clip-path="url(#${clip})"><path d="${tiles}" stroke="${o.wash ? '#fff' : ink}" stroke-opacity="${o.wash ? 0.18 : 0.55}" stroke-width=".16"/></g>`);
  // 正脊與鴟吻
  parts.push(`<path d="M${f(cx - rw - 2)} ${f(ridgeY - 1.6)} H${f(cx + rw + 2)} V${f(ridgeY + 0.6)} H${f(cx - rw - 2)}Z" fill="${ink}"/>`);
  parts.push(`<path d="M${f(cx - rw - 2)} ${f(ridgeY - 1.6)} q -1.6 -2.6 0.4 -4.6 q 0.4 2.2 1.8 3.2Z M${f(cx + rw + 2)} ${f(ridgeY - 1.6)} q 1.6 -2.6 -0.4 -4.6 q -0.4 2.2 -1.8 3.2Z" fill="${ink}"/>`);
  // 簷口雙線
  parts.push(`<path d="M${f(L)} ${f(eaveY - lift)} Q ${f(cx)} ${f(eaveY + sag * 2)} ${f(R)} ${f(eaveY - lift)}" fill="none" stroke="${ink}" stroke-width=".7"/>`);
  // 斗栱帶與額枋
  const beamY = eaveY + h * 0.03;
  const x0 = cx - bw / 2;
  const x1 = cx + bw / 2;
  let brackets = '';
  for (let x = x0 + 1.2; x < x1 - 1; x += 2.6) brackets += `M${f(x)} ${f(beamY - 2.2)}h1.6v1h-0.4v1.2h-0.8v-1.2h-0.4z`;
  parts.push(`<path d="${brackets}" fill="${ink}" fill-opacity=".8"/>`);
  if (style === 'kr') {
    // 丹青：綠、朱兩道
    parts.push(`<rect x="${f(x0)}" y="${f(beamY)}" width="${f(bw)}" height="1.6" fill="#3f8a6e"/><rect x="${f(x0)}" y="${f(beamY + 1.6)}" width="${f(bw)}" height="1" fill="${o.accent ?? '#b8432f'}"/>`);
  } else parts.push(`<rect x="${f(x0)}" y="${f(beamY)}" width="${f(bw)}" height="2.2" fill="none" stroke="${ink}" stroke-width=".3"/>`);
  // 柱與門窗格
  const colTop = beamY + 2.6;
  const colBot = base - platH;
  for (let k = 0; k <= bays; k++) {
    const x = x0 + (bw / bays) * k;
    parts.push(`<path d="M${f(x)} ${f(colTop)}V${f(colBot)}" stroke="${ink}" stroke-width="${style === 'academy' ? 0.9 : 0.6}"/>`);
    if (k < bays) {
      const bx = x + 1.2;
      const bwid = bw / bays - 2.4;
      let lat = '';
      for (let gx = bx; gx <= bx + bwid + 0.01; gx += bwid / 6) lat += `M${f(gx)} ${f(colTop + 3)}V${f(colBot - 2)}`;
      for (let gy = colTop + 3; gy <= colBot - 2; gy += (colBot - colTop - 5) / 8) lat += `M${f(bx)} ${f(gy)}H${f(bx + bwid)}`;
      parts.push(`<path d="${lat}" stroke="${ink}" stroke-opacity=".45" stroke-width=".15"/>`);
    }
  }
  // 台基與踏跺
  parts.push(`<rect x="${f(x0 - 4)}" y="${f(colBot)}" width="${f(bw + 8)}" height="${f(platH)}" fill="${o.wash ? 'none' : '#fff'}" stroke="${ink}" stroke-width=".4"/>`);
  for (let k = 0; k < 4; k++) parts.push(`<path d="M${f(cx - 10 - k * 1.5)} ${f(colBot + (platH / 4) * (k + 1))}H${f(cx + 10 + k * 1.5)}" stroke="${ink}" stroke-width=".25"/>`);
  parts.push(`<path d="M0 ${f(base)}H${w}" stroke="${ink}" stroke-width=".5"/>`);
  return svg(w, h, `<defs>${defs.join('')}</defs>${parts.join('')}`);
}

/** 鳥居式門（和序）：朱色兩柱、笠木、貫 */
export function gate(w: number, h: number, color = '#b8322a', ink = '#1f1f1f'): string {
  const base = h * 0.96;
  const cx = w / 2;
  const span = w * 0.46;
  const top = h * 0.22;
  const kasagi = `M${f(cx - span * 0.82)} ${f(top + 2)} Q ${f(cx)} ${f(top + 6)} ${f(cx + span * 0.82)} ${f(top + 2)} L${f(cx + span * 0.78)} ${f(top + 6)} Q ${f(cx)} ${f(top + 9)} ${f(cx - span * 0.78)} ${f(top + 6)} Z`;
  return svg(w, h, `<path d="${kasagi}" fill="${ink}"/>
    <rect x="${f(cx - span * 0.7)}" y="${f(top + 7)}" width="${f(span * 1.4)}" height="3" fill="${color}"/>
    <rect x="${f(cx - span * 0.62)}" y="${f(top + 18)}" width="${f(span * 1.24)}" height="2.6" fill="${color}"/>
    <rect x="${f(cx - 1)}" y="${f(top + 10)}" width="2" height="8" fill="${color}"/>
    <path d="M${f(cx - span * 0.45)} ${f(top + 10)} L${f(cx - span * 0.5)} ${f(base)} h3.6 L${f(cx - span * 0.45 + 3)} ${f(top + 10)}Z M${f(cx + span * 0.45)} ${f(top + 10)} L${f(cx + span * 0.5)} ${f(base)} h-3.6 L${f(cx + span * 0.45 - 3)} ${f(top + 10)}Z" fill="${color}"/>
    <path d="M0 ${f(base)}H${w}" stroke="${ink}" stroke-width=".4"/>`);
}

/* ---------------- 墨竹 ---------------- */

export function bamboo(w: number, h: number, seed = 9, ink = '#26302a'): string {
  const r = rng(seed);
  const fid = nid('bb');
  const out: string[] = [];
  const stalks = [
    { x: w * 0.18, wd: 2.6, lean: 0.06, op: 0.85 },
    { x: w * 0.32, wd: 1.8, lean: -0.04, op: 0.55 },
    { x: w * 0.08, wd: 1.3, lean: 0.12, op: 0.35 },
  ];
  for (const s of stalks) {
    let y = h + 2;
    let x = s.x;
    while (y > -4) {
      const seg = 12 + r() * 8;
      const nx = x + s.lean * seg;
      out.push(`<path d="M${f(x - s.wd / 2)} ${f(y - 0.6)} L${f(nx - s.wd / 2 * 0.96)} ${f(y - seg + 0.6)} L${f(nx + s.wd / 2 * 0.96)} ${f(y - seg + 0.6)} L${f(x + s.wd / 2)} ${f(y - 0.6)}Z" fill="${ink}" fill-opacity="${s.op}"/>`);
      out.push(`<path d="M${f(nx - s.wd * 0.7)} ${f(y - seg + 0.2)} q ${f(s.wd * 0.7)} 0.9 ${f(s.wd * 1.4)} 0" stroke="${ink}" stroke-opacity="${s.op}" stroke-width=".5" fill="none"/>`);
      // 竹枝與葉（个字、介字組）
      if (r() > 0.45 && y < h * 0.8) {
        const dir = r() > 0.5 ? 1 : -1;
        const bx = nx + dir * 10;
        const by = y - seg - 6;
        out.push(`<path d="M${f(nx)} ${f(y - seg)} Q ${f(nx + dir * 5)} ${f(by + 3)} ${f(bx)} ${f(by)}" stroke="${ink}" stroke-opacity="${s.op}" stroke-width=".35" fill="none"/>`);
        const n = 3 + Math.floor(r() * 3);
        for (let k = 0; k < n; k++) {
          const a = (dir > 0 ? 10 : 170) + (k - n / 2) * 26 + (r() - 0.5) * 12;
          const L = 9 + r() * 7;
          const wd = 1.1 + r() * 0.6;
          const ca = Math.cos((a * Math.PI) / 180);
          const sa = Math.sin((a * Math.PI) / 180);
          const tx = bx + ca * L;
          const ty = by + sa * L + L * 0.25;
          const mx = bx + ca * L * 0.4;
          const my = by + sa * L * 0.4;
          out.push(`<path d="M${f(bx)} ${f(by)} Q ${f(mx - sa * wd)} ${f(my + ca * wd)} ${f(tx)} ${f(ty)} Q ${f(mx + sa * wd)} ${f(my - ca * wd)} ${f(bx)} ${f(by)}Z" fill="${ink}" fill-opacity="${f(s.op * (0.7 + r() * 0.3))}"/>`);
        }
      }
      y -= seg;
      x = nx;
    }
  }
  return svg(w, h, `<defs>${inkFilter(fid, 0.9, 0.15, 21)}</defs><g filter="url(#${fid})">${out.join('')}</g>`);
}

/* ---------------- 葉叢（淡彩） ---------------- */

export function leafCluster(w: number, h: number, colors: string[], seed = 12, vein = '#ffffff'): string {
  const r = rng(seed);
  const out: string[] = [];
  for (let i = 0; i < 9; i++) {
    const L = 34 + r() * 26;
    const a = 0.15 + r() * 1.0;
    const x = -10 + r() * w * 0.3;
    const y = -10 + r() * h * 0.3;
    const s = leafShape(x, y, L, a, { seed: Math.floor(r() * 99), ratio: 0.42 + r() * 0.12 });
    out.push(`<path d="${s.outline}" fill="${colors[i % colors.length]}" fill-opacity="${f(0.45 + r() * 0.35)}" style="mix-blend-mode:multiply"/>`);
    const [mx, my] = s.mid(0);
    const [ex, ey] = s.mid(0.95);
    out.push(`<path d="M${f(mx)} ${f(my)}L${f(ex)} ${f(ey)}" stroke="${vein}" stroke-opacity=".6" stroke-width=".35"/>`);
  }
  return svg(w, h, out.join(''));
}

/* ---------------- 點陣、立方體、流線、同心弧、網格塊 ---------------- */

export function dotMatrix(w: number, h: number, color: string, seed = 3): string {
  const r = rng(seed);
  const out: string[] = [];
  for (let x = 2; x < w; x += 2.4) for (let y = 2; y < h; y += 2.4) {
    const d = Math.hypot(x / w, y / h * 0.7);
    const p = 1 - d * 1.25;
    if (p <= 0 || r() > p + 0.15) continue;
    out.push(`<circle cx="${f(x)}" cy="${f(y)}" r="${f(0.18 + p * 0.55)}" fill="${color}" fill-opacity="${f(0.25 + p * 0.7)}"/>`);
  }
  return svg(w, h, out.join(''));
}

export function isoCube(w: number, h: number, color: string): string {
  const s = Math.min(w, h) * 0.32;
  const cx = w / 2;
  const cy = h / 2;
  const c30 = Math.cos(Math.PI / 6) * s;
  const P = {
    t: [cx, cy - s], tr: [cx + c30, cy - s / 2], br: [cx + c30, cy + s / 2], b: [cx, cy + s], bl: [cx - c30, cy + s / 2], tl: [cx - c30, cy - s / 2], c: [cx, cy],
  } as const;
  const p = (k: keyof typeof P) => `${f(P[k][0])} ${f(P[k][1])}`;
  return svg(w, h, `<path d="M${p('t')}L${p('tr')}L${p('br')}L${p('b')}L${p('bl')}L${p('tl')}Z M${p('c')}L${p('t')} M${p('c')}L${p('br')} M${p('c')}L${p('bl')}" fill="none" stroke="${color}" stroke-width=".45" stroke-linejoin="round"/>
    <path d="M${p('tl')}L${p('br')} M${p('tr')}L${p('bl')} M${p('t')}L${p('b')}" stroke="${color}" stroke-width=".18" stroke-dasharray="1 1.2"/>
    ${Object.values(P).map(([x, y]) => `<circle cx="${f(x)}" cy="${f(y)}" r=".7" fill="#fff" stroke="${color}" stroke-width=".3"/>`).join('')}`);
}

export function flowLines(w: number, h: number, color: string, o: { seed?: number; count?: number; amp?: number; bg?: string; dots?: string } = {}): string {
  const r = rng(o.seed ?? 5);
  const n = o.count ?? 34;
  const amp = o.amp ?? 10;
  const ph = [r() * 6, r() * 6, r() * 6];
  const out: string[] = o.bg ? [`<rect width="${w}" height="${h}" fill="${o.bg}"/>`] : [];
  for (let j = 0; j < n; j++) {
    const t = j / n;
    const pts: string[] = [];
    for (let x = -2; x <= w + 2; x += 1) {
      const u = x / w;
      const y = h * (0.2 + t * 0.75) + Math.sin(u * 5 + ph[0]! + t * 2.2) * amp * (0.6 + t) + Math.sin(u * 11 + ph[1]! - t * 3) * amp * 0.25 - Math.sin(u * Math.PI) * amp * 1.2 * (1 - t);
      pts.push(`${f(x)} ${f(y)}`);
      if (o.dots && r() > 0.985) out.push(`<circle cx="${f(x)}" cy="${f(y)}" r="${f(0.3 + r() * 0.5)}" fill="${o.dots}"/>`);
    }
    out.push(`<polyline points="${pts.join(' ')}" fill="none" stroke="${color}" stroke-width="${f(0.15 + t * 0.2)}" stroke-opacity="${f(0.3 + t * 0.55)}"/>`);
  }
  return svg(w, h, out.join(''));
}

export function arcs(w: number, h: number, colors: string[], o: { cx?: number; cy?: number; band?: number } = {}): string {
  const cx = w * (o.cx ?? 1.05);
  const cy = h * (o.cy ?? 1.1);
  const band = o.band ?? 7;
  const out: string[] = [];
  for (let k = 0; k < colors.length; k++) {
    const R = Math.max(w, h) * 0.45 + k * band;
    out.push(`<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(R)}" fill="none" stroke="${colors[k]}" stroke-width="${f(band * 0.82)}"/>`);
  }
  return svg(w, h, out.join(''));
}

export function gridBlock(w: number, h: number, color: string, ink = '#1f2a37'): string {
  let g = '';
  for (let x = 0; x <= w; x += 6) g += `M${x} 0V${h}`;
  for (let y = 0; y <= h; y += 6) g += `M0 ${y}H${w}`;
  return svg(w, h, `<path d="${g}" stroke="${ink}" stroke-opacity=".18" stroke-width=".15"/>
    <path d="M${f(w * 0.45)} ${h} L${w} ${f(h * 0.35)} V${h}Z" fill="${color}" fill-opacity=".85"/>
    <path d="M${f(w * 0.6)} ${h} L${w} ${f(h * 0.55)}" stroke="#fff" stroke-width=".6"/>
    <rect x="${f(w * 0.12)}" y="${f(h * 0.3)}" width="${f(w * 0.18)}" height="${f(h * 0.18)}" fill="none" stroke="${ink}" stroke-width=".35"/>
    <rect x="${f(w * 0.3)}" y="${f(h * 0.48)}" width="${f(w * 0.18)}" height="${f(h * 0.18)}" fill="none" stroke="${ink}" stroke-width=".35"/>
    <path d="M${f(w * 0.3)} ${f(h * 0.39)}H${f(w * 0.39)}V${f(h * 0.48)}" stroke="${ink}" stroke-width=".35" fill="none"/>`);
}

/* ---------------- 世界點陣地圖、線描地球 ---------------- */

function landAt(lon: number, lat: number): boolean {
  const row = Math.round((LAND_LAT0 - lat) / LAND_STEP);
  const col = Math.round((lon - LAND_LON0) / LAND_STEP);
  const hex = LAND_ROWS[row];
  if (!hex || col < 0) return false;
  const nib = parseInt(hex[Math.floor(col / 4)] ?? '0', 16);
  return ((nib >> (3 - (col % 4))) & 1) === 1;
}

export function worldDots(w: number, h: number, color: string): string {
  const out: string[] = [];
  const lat0 = LAND_LAT0;
  const latSpan = LAND_ROWS.length * LAND_STEP;
  for (let row = 0; row < LAND_ROWS.length; row++) {
    for (let col = 0; col < 180; col++) {
      const lat = lat0 - row * LAND_STEP;
      const lon = LAND_LON0 + col * LAND_STEP;
      if (!landAt(lon, lat)) continue;
      const x = ((lon + 180) / 360) * w;
      const y = (row / (latSpan / LAND_STEP)) * h;
      out.push(`<circle cx="${f(x)}" cy="${f(y)}" r="${f((w / 180) * 0.36)}"/>`);
    }
  }
  return svg(w, h, `<g fill="${color}">${out.join('')}</g>`, 'deco paint map');
}

export function globe(w: number, h: number, ink: string, lon0 = 105, lat0 = 22): string {
  const R = Math.min(w, h) * 0.46;
  const cx = w / 2;
  const cy = h / 2;
  const l0 = (lon0 * Math.PI) / 180;
  const p0 = (lat0 * Math.PI) / 180;
  const proj = (lon: number, lat: number): [number, number, boolean] => {
    const l = (lon * Math.PI) / 180;
    const p = (lat * Math.PI) / 180;
    const cosc = Math.sin(p0) * Math.sin(p) + Math.cos(p0) * Math.cos(p) * Math.cos(l - l0);
    const x = R * Math.cos(p) * Math.sin(l - l0);
    const y = R * (Math.cos(p0) * Math.sin(p) - Math.sin(p0) * Math.cos(p) * Math.cos(l - l0));
    return [cx + x, cy - y, cosc > 0];
  };
  const lines: string[] = [];
  for (let lon = -180; lon < 180; lon += 20) {
    let d = '';
    let pen = false;
    for (let lat = -88; lat <= 88; lat += 2) {
      const [x, y, v] = proj(lon, lat);
      if (v) { d += `${pen ? 'L' : 'M'}${f(x)} ${f(y)}`; pen = true; } else pen = false;
    }
    lines.push(d);
  }
  for (let lat = -60; lat <= 60; lat += 20) {
    let d = '';
    let pen = false;
    for (let lon = -180; lon <= 180; lon += 2) {
      const [x, y, v] = proj(lon, lat);
      if (v) { d += `${pen ? 'L' : 'M'}${f(x)} ${f(y)}`; pen = true; } else pen = false;
    }
    lines.push(d);
  }
  const dots: string[] = [];
  for (let lat = 82; lat >= -56; lat -= LAND_STEP) for (let lon = -179; lon < 181; lon += LAND_STEP) {
    if (!landAt(lon, lat)) continue;
    const [x, y, v] = proj(lon, lat);
    if (v) dots.push(`<circle cx="${f(x)}" cy="${f(y)}" r=".55"/>`);
  }
  const g = nid('gl');
  return svg(w, h, `<defs><radialGradient id="${g}" cx=".38" cy=".35" r=".7"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#e6e8ea"/></radialGradient></defs>
    <circle cx="${f(cx)}" cy="${f(cy)}" r="${f(R)}" fill="url(#${g})" stroke="${ink}" stroke-width=".4"/>
    <path d="${lines.join('')}" fill="none" stroke="${ink}" stroke-opacity=".35" stroke-width=".18"/>
    <g fill="${ink}" fill-opacity=".75">${dots.join('')}</g>`);
}

/** 低飽和山形（綜合、英式人文等的下緣） */
export function softRidges(w: number, h: number, colors: string[], seed = 7): string {
  const r = rng(seed);
  const out: string[] = [];
  colors.forEach((c, i) => {
    const pts = fractal(7, 0.5, r);
    const N = pts.length - 1;
    const base = h * (0.35 + i * (0.5 / colors.length));
    const d = `M0 ${h} L${pts.map((v, k) => `${f((k / N) * w)} ${f(base + v * h * 0.12 - Math.sin((k / N) * Math.PI * (1 + i * 0.3) + i) * h * 0.08)}`).join(' L')} L${w} ${h}Z`;
    out.push(`<path d="${d}" fill="${c}"/>`);
  });
  return svg(w, h, out.join(''));
}
