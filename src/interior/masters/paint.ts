/**
 * PSG 原創程序插畫（v1）。
 *
 * 以可重現的亂數、分形地形、SVG 濾鏡（紙紋、筆觸滲化）生成繪畫性插畫：
 * 水墨山水、梅枝、浪紋、星雲、城市天際線、葉脈、植物線圖、敦煌紋樣圖版、抽象作品。
 * 全部為 PSG 原創，不描摹任何既有作品；同一 seed 每次輸出相同。
 * 每幅都可替換、關閉、調整透明度與裁切（第二階段由 DecorativeLayer 組件接管）。
 */

let uid = 0;
export const nid = (p: string) => `${p}${++uid}`;
export const f = (n: number) => +n.toFixed(2);

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** 一維中點位移分形：回傳 2^n+1 個點，值約在 -1..1 */
export function fractal(n: number, rough: number, r: () => number): number[] {
  const N = 2 ** n;
  const a = new Array<number>(N + 1).fill(0);
  a[0] = r() * 2 - 1;
  a[N] = r() * 2 - 1;
  let step = N;
  let amp = 1;
  while (step > 1) {
    const h = step / 2;
    for (let i = h; i < N; i += step) a[i] = (a[i - h]! + a[i + h]!) / 2 + (r() * 2 - 1) * amp;
    step = h;
    amp *= rough;
  }
  return a;
}

export const svg = (w: number, h: number, body: string, cls = 'deco paint') =>
  `<svg class="${cls}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" style="width:100%;height:100%;display:block" aria-hidden="true">${body}</svg>`;

/** 紙上墨色：邊緣滲化＋濃淡不均 */
export function inkFilter(id: string, disp = 1.6, freq = 0.05, seed = 3) {
  return `<filter id="${id}" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB">
    <feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="4" seed="${seed}" result="n"/>
    <feDisplacementMap in="SourceGraphic" in2="n" scale="${disp}" xChannelSelector="R" yChannelSelector="G" result="d"/>
    <feTurbulence type="fractalNoise" baseFrequency="0.45" numOctaves="3" seed="${seed + 7}" result="g"/>
    <feColorMatrix in="g" type="matrix" values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 -0.55 1.12" result="ga"/>
    <feComposite in="d" in2="ga" operator="in" result="tex"/>
    <feGaussianBlur in="tex" stdDeviation="0.22"/>
  </filter>`;
}

/* ================= 水墨山水 ================= */

export interface MountainOpt {
  seed?: number;
  /** 由遠至近的山層數 */
  layers?: number;
  /** 墨色（近）與遠色 */
  ink?: string;
  far?: string;
  /** 朱墨雙色：指定一層用朱色 */
  vermilion?: string;
  /** 山體在畫面中的高度範圍（0 頂 1 底） */
  top?: number;
  base?: number;
  /** 主峰偏左或偏右（0..1） */
  peak?: number;
  /** 上緣是否漸隱入紙白 */
  fadeTop?: boolean;
  /** 是否加點苔與遠樹 */
  trees?: boolean;
}

export function inkLandscape(w: number, h: number, o: MountainOpt = {}): string {
  const r = rng(o.seed ?? 11);
  const layers = o.layers ?? 5;
  const ink = o.ink ?? '#1d1d1f';
  const far = o.far ?? '#9aa0a6';
  const top = o.top ?? 0.18;
  const base = o.base ?? 0.95;
  const peak = o.peak ?? 0.68;
  const fid = nid('ink');
  const defs: string[] = [inkFilter(fid, 2.2, 0.035, Math.floor(r() * 90))];
  const body: string[] = [];
  const mix = (t: number) => {
    // 遠色到墨色的插值
    const p = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
    const A = p(far);
    const B = p(ink);
    return `rgb(${A.map((v, i) => Math.round(v + (B[i]! - v) * t)).join(',')})`;
  };
  for (let L = 0; L < layers; L++) {
    const t = L / Math.max(1, layers - 1); // 0 遠 → 1 近
    const pts = fractal(8, 0.55 - t * 0.08, r);
    const N = pts.length - 1;
    // 主峰包絡：遠層峰高、近層平緩，並讓峰位依層錯開
    const pk = (peak + (r() - 0.5) * 0.5 + (L % 2 ? -0.25 : 0.2)) % 1;
    const yTop = h * (top + t * (base - top) * 0.62);
    const amp = h * (0.2 - t * 0.09);
    const ridge: [number, number][] = [];
    for (let i = 0; i <= N; i++) {
      const x = (i / N) * w;
      const u = i / N;
      const env = Math.exp(-((u - pk) ** 2) / (0.05 + t * 0.08)) * 0.9 + Math.exp(-((u - (pk + 0.45) % 1) ** 2) / 0.03) * 0.35;
      const y = yTop + amp * (1 - env) + pts[i]! * h * (0.035 + t * 0.012);
      ridge.push([x, y]);
    }
    const color = o.vermilion && L === Math.floor(layers / 2) - 0 && layers > 2 ? o.vermilion : mix(0.15 + t * 0.85);
    const gid = nid('mg');
    const depth = h * (0.16 + t * 0.06);
    const minY = Math.min(...ridge.map((p) => p[1]));
    defs.push(`<linearGradient id="${gid}" gradientUnits="userSpaceOnUse" x1="0" y1="${f(minY)}" x2="0" y2="${f(minY + depth + amp)}">
      <stop offset="0" stop-color="${color}" stop-opacity="${f(0.55 + t * 0.4)}"/>
      <stop offset="0.35" stop-color="${color}" stop-opacity="${f(0.32 + t * 0.3)}"/>
      <stop offset="1" stop-color="${color}" stop-opacity="0"/></linearGradient>`);
    const d = `M0 ${f(h)} L${ridge.map(([x, y]) => `${f(x)} ${f(y)}`).join(' L')} L${w} ${f(h)} Z`;
    body.push(`<path d="${d}" fill="url(#${gid})" filter="url(#${fid})"/>`);
    // 山脊勾線（乾筆）：只在近兩層與中層
    if (t > 0.3) {
      const seg: string[] = [];
      for (let i = 0; i < N; i += 2) if (r() > 0.25) seg.push(`M${f(ridge[i]![0])} ${f(ridge[i]![1])} L${f(ridge[i + 2]![0])} ${f(ridge[i + 2]![1])}`);
      body.push(`<path d="${seg.join('')}" stroke="${color}" stroke-width="${f(0.25 + t * 0.35)}" stroke-opacity="${f(0.5 + t * 0.4)}" fill="none" stroke-linecap="round" filter="url(#${fid})"/>`);
      // 皴法：沿坡面的短斜筆
      const cun: string[] = [];
      for (let k = 0; k < 90 * t; k++) {
        const i = Math.floor(r() * (N - 4)) + 2;
        const [x, y] = ridge[i]!;
        const slope = (ridge[i + 2]![1] - ridge[i - 2]![1]) / (ridge[i + 2]![0] - ridge[i - 2]![0]);
        const dy = 2 + r() * depth * 0.35;
        const len = 2 + r() * 4;
        const dir = slope > 0 ? -1 : 1;
        cun.push(`M${f(x + r() * 2)} ${f(y + dy)} q ${f(dir * len * 0.4)} ${f(len * 0.3)} ${f(dir * len * 0.2)} ${f(len)}`);
      }
      body.push(`<path d="${cun.join('')}" stroke="${color}" stroke-width="0.22" stroke-opacity="${f(0.25 + t * 0.3)}" fill="none" stroke-linecap="round" filter="url(#${fid})"/>`);
    }
    // 苔點與遠樹
    if ((o.trees ?? true) && t > 0.55) {
      const dots: string[] = [];
      for (let k = 0; k < 40 * t; k++) {
        const i = Math.floor(r() * N);
        const [x, y] = ridge[i]!;
        const s = 0.35 + r() * 0.7;
        dots.push(`<ellipse cx="${f(x)}" cy="${f(y + r() * 1.5)}" rx="${f(s)}" ry="${f(s * 0.7)}" />`);
      }
      body.push(`<g fill="${color}" fill-opacity="${f(0.6 + t * 0.3)}" filter="url(#${fid})">${dots.join('')}</g>`);
    }
    // 層間雲霧
    if (L < layers - 1) {
      const cg = nid('mist');
      const my = yTop + amp * 0.9 + depth * 0.5;
      defs.push(`<linearGradient id="${cg}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".85"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>`);
      body.push(`<rect x="0" y="${f(my - depth * 0.35)}" width="${w}" height="${f(depth * 0.7)}" fill="url(#${cg})"/>`);
    }
  }
  if (o.fadeTop !== false) {
    const fg = nid('fade');
    defs.push(`<linearGradient id="${fg}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="1"/><stop offset="${f(top * 0.9)}" stop-color="#fff" stop-opacity="0"/></linearGradient>`);
    body.push(`<rect width="${w}" height="${h}" fill="url(#${fg})"/>`);
  }
  return svg(w, h, `<defs>${defs.join('')}</defs>${body.join('')}`);
}

/* ================= 梅枝 ================= */

export function plumBranch(w: number, h: number, o: { seed?: number; ink?: string; blossom?: string; scale?: number } = {}): string {
  const r = rng(o.seed ?? 5);
  const ink = o.ink ?? '#2b2421';
  const bl = o.blossom ?? '#c0383a';
  const sc = o.scale ?? 1;
  const fid = nid('dry');
  const defs = [inkFilter(fid, 1.4, 0.22, 17)];
  const branches: string[] = [];
  const twigs: string[] = [];
  const tips: [number, number][] = [];
  const nodes: [number, number][] = [];
  const stroke = (pts: [number, number, number][], op: number) => {
    const L: string[] = [];
    const R: string[] = [];
    for (let i = 0; i < pts.length; i++) {
      const [px, py, pw] = pts[i]!;
      const [qx, qy] = pts[Math.min(i + 1, pts.length - 1)]!;
      const [ox, oy] = pts[Math.max(i - 1, 0)]!;
      const dx = qx - ox;
      const dy = qy - oy;
      const n = Math.hypot(dx, dy) || 1;
      const j = 1 + (r() - 0.5) * 0.35;
      L.push(`${f(px - (dy / n) * pw * j)} ${f(py + (dx / n) * pw * j)}`);
      R.unshift(`${f(px + (dy / n) * pw)} ${f(py - (dx / n) * pw)}`);
    }
    branches.push(`<path d="M${L.join(' L')} L${R.join(' L')} Z" fill="${ink}" fill-opacity="${f(op)}"/>`);
  };
  const grow = (x: number, y: number, ang: number, len: number, wid: number, depth: number) => {
    const parts = 2 + Math.floor(r() * 2);
    let cx = x;
    let cy = y;
    let a = ang;
    const pts: [number, number, number][] = [[cx, cy, wid]];
    for (let k = 0; k < parts; k++) {
      a += (r() - 0.5) * 52;
      const l = (len / parts) * (0.8 + r() * 0.4);
      cx += Math.cos((a * Math.PI) / 180) * l;
      cy += Math.sin((a * Math.PI) / 180) * l;
      const prev = pts[pts.length - 1]!;
      pts.push([cx, cy, Math.max(0.25, wid * (1 - ((k + 1) / parts) * 0.42))]);
      for (const u of [0.3, 0.65, 1]) nodes.push([prev[0] + (cx - prev[0]) * u, prev[1] + (cy - prev[1]) * u]);
    }
    stroke(pts, 0.6 + Math.min(wid, 3) * 0.12);
    const endW = pts[pts.length - 1]![2];
    // 梅的新條：細而直，向上斜出
    if (depth <= 3 && depth >= 1 && r() > 0.6) {
      const [sx, sy] = pts[1]!;
      const ta = -55 + (r() - 0.5) * 30;
      const tl = (6 + r() * 8) * sc;
      const ex = sx + Math.cos((ta * Math.PI) / 180) * tl;
      const ey = sy + Math.sin((ta * Math.PI) / 180) * tl;
      twigs.push(`<path d="M${f(sx)} ${f(sy)}L${f(ex)} ${f(ey)}" stroke="${ink}" stroke-opacity=".75" stroke-width="${f(0.32 * sc)}" stroke-linecap="round"/>`);
      tips.push([ex, ey]);
      nodes.push([sx + (ex - sx) * 0.55, sy + (ey - sy) * 0.55]);
    }
    if (depth === 0 || len < 7 || cx > w * 0.9 || cy > h * 0.92) {
      tips.push([cx, cy]);
      return;
    }
    const n = 1 + (r() > 0.4 ? 1 : 0);
    for (let k = 0; k < n; k++) {
      const da = (k === 0 ? 1 : -1) * (16 + r() * 30);
      grow(cx, cy, a + da, len * (0.6 + r() * 0.18), endW * 0.85, depth - 1);
    }
  };
  grow(-6, -3, 30, 66 * sc, 4.2 * sc, 4);
  const pg = nid('petal');
  defs.push(`<radialGradient id="${pg}"><stop offset="0" stop-color="#fdeee9"/><stop offset=".55" stop-color="#df6a6c"/><stop offset="1" stop-color="${bl}"/></radialGradient>`);
  const flower = (x: number, y: number, s: number, rot: number, open: boolean) => {
    const pet: string[] = [];
    const count = open ? 5 : 3;
    for (let k = 0; k < count; k++) {
      const a = rot + (360 / 5) * k;
      const px = x + Math.cos((a * Math.PI) / 180) * s * 0.5;
      const py = y + Math.sin((a * Math.PI) / 180) * s * 0.5 * (open ? 1 : 0.6);
      pet.push(`<circle cx="${f(px)}" cy="${f(py)}" r="${f(s * 0.48)}" fill="url(#${pg})" fill-opacity=".9" stroke="${bl}" stroke-opacity=".35" stroke-width=".12"/>`);
    }
    const st: string[] = [];
    if (open) for (let k = 0; k < 8; k++) {
      const a = (k / 8) * 360 + r() * 25;
      const l = s * (0.38 + r() * 0.2);
      const ex = x + Math.cos((a * Math.PI) / 180) * l;
      const ey = y + Math.sin((a * Math.PI) / 180) * l;
      st.push(`<path d="M${f(x)} ${f(y)}L${f(ex)} ${f(ey)}" stroke="#6b1f1b" stroke-width=".1"/><circle cx="${f(ex)}" cy="${f(ey)}" r=".2" fill="#d9a441"/>`);
    }
    return `${pet.join('')}<circle cx="${f(x)}" cy="${f(y)}" r="${f(s * 0.14)}" fill="#8a2a25"/>${st.join('')}`;
  };
  const used: [number, number][] = [];
  const free = (x: number, y: number, d: number) => used.every(([ux, uy]) => Math.hypot(ux - x, uy - y) > d);
  const flowers: string[] = [];
  for (const [x, y] of tips) {
    if (x > w || y > h) continue;
    if (r() > 0.3) {
      const sz = (4 + r() * 1.4) * sc;
      if (free(x, y, sz * 1.4)) { used.push([x, y]); flowers.push(flower(x, y, sz, r() * 72, r() > 0.3)); }
    } else flowers.push(`<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(0.9 * sc)}" ry="${f(1.2 * sc)}" fill="${bl}"/>`);
  }
  for (const [x, y] of nodes) {
    if (x > w || y > h) continue;
    const q = r();
    if (q > 0.72) {
      const sz = (3.4 + r() * 1.4) * sc;
      const px = x + (r() - 0.5) * 2;
      const py = y + (r() - 0.5) * 2;
      if (free(px, py, sz * 1.4)) { used.push([px, py]); flowers.push(flower(px, py, sz, r() * 72, r() > 0.35)); }
    } else if (q > 0.55) flowers.push(`<circle cx="${f(x + 1.2)}" cy="${f(y - 0.8)}" r="${f(0.75 * sc)}" fill="${bl}"/>`);
  }
  return svg(w, h, `<defs>${defs.join('')}</defs><g filter="url(#${fid})">${branches.join('')}</g>${twigs.join('')}${flowers.join('')}`);
}

/* ================= 浪紋（雕版線） ================= */

export function waveEngraving(w: number, h: number, o: { seed?: number; ink?: string; bg?: string } = {}): string {
  const r = rng(o.seed ?? 21);
  const ink = o.ink ?? '#1d3557';
  const bg = o.bg ?? '#f3eee2';
  const lines: string[] = [];
  const horizon = h * 0.3;
  const ph = Array.from({ length: 6 }, () => r() * Math.PI * 2);
  const crest: string[] = [];
  for (let j = 0; ; j++) {
    const t = j / 70;
    const y0 = horizon + Math.pow(t, 1.45) * (h - horizon) * 1.08;
    if (y0 > h + 6) break;
    const persp = 0.25 + t * 1.4; // 近大遠小
    const pts: string[] = [];
    let prev = 0;
    for (let x = -2; x <= w + 2; x += 0.8) {
      const u = x / w;
      const y = y0
        + Math.sin(u * 9 / persp + ph[0]! + j * 0.21) * 2.2 * persp
        + Math.sin(u * 23 / persp + ph[1]! - j * 0.13) * 0.9 * persp
        + Math.sin(u * 3.1 + ph[2]! + t * 4) * 7 * persp
        + Math.pow(Math.max(0, Math.sin(u * 5.3 + ph[3]! + t * 9)), 3) * -13 * persp;
      pts.push(`${f(x)} ${f(y)}`);
      // 浪峰處的白沫短線
      const dy = y - prev;
      if (j > 8 && prev && dy > 0.35 * persp && r() > 0.82) crest.push(`<path d="M${f(x)} ${f(y - 0.5)} q ${f(1.2 * persp)} ${f(-1.1 * persp)} ${f(2.6 * persp)} ${f(-0.3 * persp)}" stroke="${bg}" stroke-width="${f(0.35 * persp)}" fill="none" stroke-linecap="round"/>`);
      prev = y;
    }
    lines.push(`<polyline points="${pts.join(' ')}" fill="none" stroke="${ink}" stroke-width="${f(0.12 + t * 0.55)}" stroke-opacity="${f(0.35 + t * 0.6)}" stroke-linecap="round"/>`);
  }
  const gid = nid('sea');
  return svg(w, h, `<defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${bg}"/><stop offset="${f(horizon / h)}" stop-color="${bg}"/><stop offset="1" stop-color="#c9d3df"/></linearGradient></defs>
    <rect width="${w}" height="${h}" fill="url(#${gid})"/>
    <circle cx="${f(w * 0.74)}" cy="${f(horizon * 0.52)}" r="${f(w * 0.07)}" fill="#b5483a"/>
    <path d="M0 ${f(horizon)}H${w}" stroke="${ink}" stroke-width=".2" stroke-opacity=".6"/>
    ${lines.join('')}${crest.join('')}`);
}

/* ================= 星雲 ================= */

export function nebula(w: number, h: number, o: { seed?: number; ridge?: boolean } = {}): string {
  const r = rng(o.seed ?? 31);
  const t1 = nid('neb');
  const t2 = nid('neb');
  const m1 = nid('nm');
  const m2 = nid('nm');
  const glow = nid('glow');
  const stars: string[] = [];
  for (let i = 0; i < 520; i++) {
    const m = Math.pow(r(), 4);
    stars.push(`<circle cx="${f(r() * w)}" cy="${f(r() * h)}" r="${f(0.08 + m * 0.6)}" fill="#fff" fill-opacity="${f(0.35 + m * 0.65)}"/>`);
  }
  const bright: string[] = [];
  for (let i = 0; i < 9; i++) bright.push(`<circle cx="${f(r() * w)}" cy="${f(r() * h * 0.8)}" r="${f(2 + r() * 2.5)}" fill="url(#${glow})"/>`);
  let ridge = '';
  if (o.ridge !== false) {
    const pts = fractal(7, 0.55, r);
    const N = pts.length - 1;
    const rp = pts.map((v, i) => `${f((i / N) * w)} ${f(h * 0.86 + v * h * 0.07 - Math.pow(Math.sin((i / N) * Math.PI * 0.9 + 0.2), 3) * h * 0.1)}`);
    const rg = nid('rim');
    ridge = `<defs><linearGradient id="${rg}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9a6be0" stop-opacity=".9"/><stop offset=".08" stop-color="#2a1d4d"/><stop offset="1" stop-color="#070b18"/></linearGradient></defs>
      <path d="M0 ${h} L${rp.join(' L')} L${w} ${h} Z" fill="url(#${rg})"/>`;
  }
  return svg(w, h, `<defs>
      <filter id="${t1}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="6" seed="${Math.floor(r() * 99)}"/>
        <feColorMatrix type="matrix" values="0 0 0 0 0.48  0 0 0 0 0.30  0 0 0 0 0.86  1.6 0 0 0 -0.62"/></filter>
      <filter id="${t2}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.02" numOctaves="5" seed="${Math.floor(r() * 99)}"/>
        <feColorMatrix type="matrix" values="0 0 0 0 0.25  0 0 0 0 0.55  0 0 0 0 0.95  0 1.7 0 0 -0.75"/></filter>
      <radialGradient id="${m1}-g" cx=".62" cy=".42" r=".55"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#000"/></radialGradient>
      <mask id="${m1}"><rect width="${w}" height="${h}" fill="url(#${m1}-g)"/></mask>
      <radialGradient id="${m2}-g" cx=".3" cy=".65" r=".5"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#000"/></radialGradient>
      <mask id="${m2}"><rect width="${w}" height="${h}" fill="url(#${m2}-g)"/></mask>
      <radialGradient id="${glow}"><stop offset="0" stop-color="#fff"/><stop offset=".12" stop-color="#dfe8ff" stop-opacity=".9"/><stop offset=".4" stop-color="#9fb8ff" stop-opacity=".15"/><stop offset="1" stop-color="#9fb8ff" stop-opacity="0"/></radialGradient>
    </defs>
    <rect width="${w}" height="${h}" fill="#070d1f"/>
    <rect width="${w}" height="${h}" filter="url(#${t2})" mask="url(#${m2})" opacity=".85"/>
    <rect width="${w}" height="${h}" filter="url(#${t1})" mask="url(#${m1})"/>
    ${stars.join('')}${bright.join('')}${ridge}`, 'deco paint');
}

/* ================= 城市天際線 ================= */

export function skyline(w: number, h: number, o: { seed?: number; near?: boolean } = {}): string {
  const r = rng(o.seed ?? 41);
  const out: string[] = [];
  const defs: string[] = [];
  const layers = [
    { c: '#cfd3d7', hMin: 0.25, hMax: 0.55, wMin: 7, wMax: 16, floor: 0, base: 0.92 },
    { c: '#aab0b6', hMin: 0.2, hMax: 0.72, wMin: 8, wMax: 20, floor: 2.4, base: 0.96 },
    { c: '#7b828a', hMin: 0.15, hMax: o.near ? 0.9 : 0.62, wMin: 10, wMax: o.near ? 34 : 24, floor: 1.8, base: 1.0 },
  ];
  layers.forEach((L, li) => {
    let x = -r() * 10;
    const g = nid('bld');
    defs.push(`<linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${L.c}"/><stop offset=".75" stop-color="${L.c}"/><stop offset="1" stop-color="${L.c}" stop-opacity=".15"/></linearGradient>`);
    while (x < w) {
      const bw = L.wMin + r() * (L.wMax - L.wMin);
      const center = 1 - Math.abs(x / w - 0.55) * 1.1;
      const bh = h * (L.hMin + (L.hMax - L.hMin) * Math.max(0.15, center) * (0.45 + r() * 0.75));
      const top = h * L.base - bh;
      const kind = r();
      let d = '';
      if (kind < 0.18) {
        // 退台
        const s = bw * 0.2;
        d = `M${f(x)} ${f(h)}V${f(top + 10)}H${f(x + s)}V${f(top + 4)}H${f(x + s * 2)}V${f(top)}H${f(x + bw - s * 2)}V${f(top + 4)}H${f(x + bw - s)}V${f(top + 10)}H${f(x + bw)}V${f(h)}Z`;
      } else if (kind < 0.3) {
        // 尖塔
        d = `M${f(x)} ${f(h)}V${f(top + 6)}L${f(x + bw / 2)} ${f(top - 6)}L${f(x + bw)} ${f(top + 6)}V${f(h)}Z`;
        out.push(`<path d="M${f(x + bw / 2)} ${f(top - 6)}V${f(top - 16)}" stroke="${L.c}" stroke-width=".35"/>`);
      } else if (kind < 0.42) {
        // 斜頂
        d = `M${f(x)} ${f(h)}V${f(top + 7)}L${f(x + bw)} ${f(top)}V${f(h)}Z`;
      } else {
        d = `M${f(x)} ${f(h)}V${f(top)}H${f(x + bw)}V${f(h)}Z`;
        if (r() > 0.6) out.push(`<rect x="${f(x + bw * 0.3)}" y="${f(top - 3)}" width="${f(bw * 0.35)}" height="3" fill="${L.c}"/>`);
      }
      out.push(`<path d="${d}" fill="url(#${g})"/>`);
      // 樓層線與窗格
      if (L.floor) {
        const lines: string[] = [];
        for (let y = top + 3; y < h * 0.98; y += L.floor) lines.push(`M${f(x + 0.6)} ${f(y)}H${f(x + bw - 0.6)}`);
        const cols = Math.max(2, Math.round(bw / (li === 2 ? 2.2 : 3)));
        for (let k = 1; k < cols; k++) lines.push(`M${f(x + (bw / cols) * k)} ${f(top + 3)}V${f(h * 0.98)}`);
        out.push(`<path d="${lines.join('')}" stroke="#ffffff" stroke-opacity="${li === 2 ? 0.32 : 0.25}" stroke-width=".14"/>`);
        out.push(`<path d="M${f(x)} ${f(top)}V${f(h)}" stroke="#000" stroke-opacity=".12" stroke-width=".2"/>`);
      }
      x += bw + (r() > 0.7 ? r() * 4 : 0.4);
    }
    // 層後霧
    const mg = nid('fog');
    defs.push(`<linearGradient id="${mg}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff" stop-opacity=".9"/></linearGradient>`);
    out.push(`<rect x="0" y="${f(h * 0.55)}" width="${w}" height="${f(h * 0.45)}" fill="url(#${mg})" opacity="${li === 2 ? 0.6 : 0.9}"/>`);
  });
  const sky = nid('sky');
  defs.push(`<linearGradient id="${sky}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#eef0f2"/></linearGradient>`);
  return svg(w, h, `<defs>${defs.join('')}</defs><rect width="${w}" height="${h}" fill="url(#${sky})"/>${out.join('')}`);
}

/* ================= 葉片（葉脈） ================= */

interface LeafOpt { seed?: number; fill?: boolean; color?: string; dark?: string; vein?: string; ratio?: number; lobes?: number }

export function leafShape(cx: number, cy: number, L: number, ang: number, o: LeafOpt) {
  const r = rng(o.seed ?? 51);
  const ratio = o.ratio ?? 0.42;
  const ca = Math.cos(ang);
  const sa = Math.sin(ang);
  const P = (u: number, v: number): [number, number] => [cx + u * ca - v * sa, cy + u * sa + v * ca];
  const half = (t: number) => {
    // 卵形、漸尖：t 0 基部 → 1 葉尖
    const base = Math.pow(Math.sin(Math.PI * Math.pow(t, 0.72)), 0.95);
    const ser = o.lobes ? 1 + 0.06 * Math.sin(t * Math.PI * o.lobes) : 1;
    return L * ratio * 0.5 * base * ser * (1 - Math.pow(t, 6) * 0.2);
  };
  const N = 120;
  const up: string[] = [];
  const dn: string[] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const bend = Math.sin(t * Math.PI) * L * 0.04; // 中肋微彎
    const [x1, y1] = P(t * L, bend - half(t));
    const [x2, y2] = P(t * L, bend + half(t));
    up.push(`${f(x1)} ${f(y1)}`);
    dn.unshift(`${f(x2)} ${f(y2)}`);
  }
  const outline = `M${up.join(' L')} L${dn.join(' L')} Z`;
  const mid = (t: number): [number, number] => P(t * L, Math.sin(t * Math.PI) * L * 0.04);
  return { outline, P, half, mid, r, L };
}

export function leafVeins(s: ReturnType<typeof leafShape>, vein: string, scale: number) {
  const { P, half, r, L } = s;
  const out: string[] = [];
  // 中肋（漸細）
  const ml: string[] = [];
  const mr: string[] = [];
  for (let i = 0; i <= 40; i++) {
    const t = i / 40;
    const wd = (1 - t) * 0.9 * scale + 0.1;
    const bend = Math.sin(t * Math.PI) * L * 0.04;
    const [a, b] = P(t * L, bend - wd);
    const [c, d] = P(t * L, bend + wd);
    ml.push(`${f(a)} ${f(b)}`);
    mr.unshift(`${f(c)} ${f(d)}`);
  }
  out.push(`<path d="M${ml.join(' L')} L${mr.join(' L')} Z" fill="${vein}"/>`);
  // 側脈：羽狀、向葉尖彎
  const n = 11;
  const sec: [number, number][][] = [];
  for (const side of [-1, 1]) {
    for (let k = 0; k < n; k++) {
      const t0 = 0.06 + (k / n) * 0.86 + (r() - 0.5) * 0.02;
      const pts: [number, number][] = [];
      for (let q = 0; q <= 14; q++) {
        const u = q / 14;
        const tt = t0 + u * 0.22 * (1 - t0 * 0.5);
        const bend = Math.sin(tt * Math.PI) * L * 0.04;
        const v = side * half(Math.min(tt, 0.999)) * Math.pow(u, 0.8) * 0.93;
        pts.push(P(tt * L, bend + v));
      }
      sec.push(pts);
      out.push(`<polyline points="${pts.map((p) => p.map(f).join(',')).join(' ')}" fill="none" stroke="${vein}" stroke-width="${f(0.45 * scale * (1 - t0 * 0.6))}" stroke-linecap="round"/>`);
    }
  }
  // 細脈：相鄰側脈之間的橫向連線
  const ter: string[] = [];
  for (let s2 = 0; s2 < 2; s2++) {
    for (let k = 0; k < n - 1; k++) {
      const A = sec[s2 * n + k]!;
      const B = sec[s2 * n + k + 1]!;
      for (let q = 2; q < 14; q += 1) {
        const a = A[q]!;
        const b = B[Math.min(13, q + (r() > 0.5 ? 1 : 0))]!;
        const mx = (a[0] + b[0]) / 2 + (r() - 0.5) * 1.2;
        const my = (a[1] + b[1]) / 2 + (r() - 0.5) * 1.2;
        ter.push(`M${f(a[0])} ${f(a[1])}Q${f(mx)} ${f(my)} ${f(b[0])} ${f(b[1])}`);
      }
    }
  }
  out.push(`<path d="${ter.join('')}" fill="none" stroke="${vein}" stroke-width="${f(0.14 * scale)}" stroke-opacity=".75"/>`);
  return out.join('');
}

export function leafPlate(w: number, h: number, o: LeafOpt = {}): string {
  const color = o.color ?? '#9db58f';
  const dark = o.dark ?? '#3f6b4e';
  const vein = o.vein ?? '#e9f0dc';
  const s = leafShape(w * -0.08, h * 1.02, Math.hypot(w, h) * 1.02, -Math.atan2(h, w) * 0.92, { ...o, ratio: o.ratio ?? 0.5 });
  const g = nid('lg');
  const tx = nid('lt');
  const clip = nid('lc');
  return svg(w, h, `<defs>
      <linearGradient id="${g}" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="${dark}"/><stop offset=".55" stop-color="${color}"/><stop offset="1" stop-color="#cfdcb8"/></linearGradient>
      <filter id="${tx}"><feTurbulence type="fractalNoise" baseFrequency=".25" numOctaves="3" seed="4"/><feColorMatrix type="matrix" values="0 0 0 0 0.1  0 0 0 0 0.2  0 0 0 0 0.1  0 0 0 .35 -.05"/><feComposite in2="SourceGraphic" operator="in"/></filter>
      <clipPath id="${clip}"><path d="${s.outline}"/></clipPath>
    </defs>
    <rect width="${w}" height="${h}" fill="#f4f1e8"/>
    <path d="${s.outline}" fill="url(#${g})"/>
    <path d="${s.outline}" fill="#000" filter="url(#${tx})"/>
    <g clip-path="url(#${clip})" opacity=".85">${leafVeins(s, vein, 3.2)}</g>
    <path d="${s.outline}" fill="none" stroke="${dark}" stroke-width=".5" stroke-opacity=".6"/>`);
}

/** 標本線圖：三種葉形並列，帶編號與比例尺（墨線＋淡彩） */
export function specimenPlate(w: number, h: number, ink = '#1b241e', wash = '#c7d6bd'): string {
  const parts: string[] = [];
  const specs = [
    { x: w * 0.2, y: h * 0.86, L: h * 0.72, a: -Math.PI / 2 + 0.08, ratio: 0.36, seed: 3, lobes: 0, lab: 'a' },
    { x: w * 0.5, y: h * 0.86, L: h * 0.62, a: -Math.PI / 2 - 0.05, ratio: 0.62, seed: 9, lobes: 14, lab: 'b' },
    { x: w * 0.8, y: h * 0.86, L: h * 0.68, a: -Math.PI / 2 + 0.03, ratio: 0.28, seed: 15, lobes: 0, lab: 'c' },
  ];
  for (const sp of specs) {
    const s = leafShape(sp.x, sp.y, sp.L, sp.a, { seed: sp.seed, ratio: sp.ratio, lobes: sp.lobes });
    const clip = nid('sc');
    parts.push(`<defs><clipPath id="${clip}"><path d="${s.outline}"/></clipPath></defs>
      <path d="${s.outline}" fill="${wash}" fill-opacity=".55"/>
      <g clip-path="url(#${clip})" opacity=".9">${leafVeins(s, ink, 0.9)}</g>
      <path d="${s.outline}" fill="none" stroke="${ink}" stroke-width=".3"/>
      <path d="M${f(sp.x)} ${f(sp.y)}v${f(h * 0.06)}" stroke="${ink}" stroke-width=".5"/>
      <text x="${f(sp.x)}" y="${f(h * 0.985)}" font-size="3.2" text-anchor="middle" fill="${ink}" font-family="QJ Latin Serif, Noto Serif" font-style="italic">${sp.lab}</text>`);
  }
  return svg(w, h, `<rect width="${w}" height="${h}" fill="#fff"/>${parts.join('')}`, 'deco paint');
}

/* ================= 敦煌紋樣圖版 ================= */

export function dunhuangPlate(w: number, h: number, seed = 61): string {
  const r = rng(seed);
  const c = { ground: '#8e3f27', deep: '#5a2219', azurite: '#2e5b78', malachite: '#4d8770', gold: '#d2ad62', cream: '#efe2c4', ink: '#2a1610' };
  const age = nid('age');
  const out: string[] = [];
  // 卷雲：螺旋＋雲尾
  const cloud = (x: number, y: number, s: number, flip: number, col: string) => {
    let d = '';
    const turns = 2.2;
    for (let i = 0; i <= 60; i++) {
      const t = i / 60;
      const a = t * turns * Math.PI * 2;
      const rr = s * (1 - t * 0.85);
      d += `${i ? 'L' : 'M'}${f(x + Math.cos(a) * rr * flip)} ${f(y + Math.sin(a) * rr)}`;
    }
    return `<path d="M${f(x - s * 3 * flip)} ${f(y + s * 1.2)} Q ${f(x - s * 1.5 * flip)} ${f(y + s * 1.6)} ${f(x + s * flip)} ${f(y)}" fill="none" stroke="${col}" stroke-width="${f(s * 0.32)}" stroke-linecap="round"/>
      <path d="${d}" fill="none" stroke="${col}" stroke-width="${f(s * 0.3)}" stroke-linecap="round"/>`;
  };
  // 飄帶：寬窄變化的長帶
  const ribbon = (pts: [number, number][], wd: number, col: string, edge: string) => {
    const L: string[] = [];
    const R: string[] = [];
    for (let i = 0; i < pts.length; i++) {
      const [x, y] = pts[i]!;
      const [x2, y2] = pts[Math.min(i + 1, pts.length - 1)]!;
      const [x0, y0] = pts[Math.max(i - 1, 0)]!;
      const dx = x2 - x0;
      const dy = y2 - y0;
      const n = Math.hypot(dx, dy) || 1;
      const ww = wd * (0.35 + 0.65 * Math.sin((i / (pts.length - 1)) * Math.PI)) * (0.8 + 0.4 * Math.sin(i * 0.7));
      L.push(`${f(x - (dy / n) * ww)} ${f(y + (dx / n) * ww)}`);
      R.unshift(`${f(x + (dy / n) * ww)} ${f(y - (dx / n) * ww)}`);
    }
    return `<path d="M${L.join(' L')} L${R.join(' L')} Z" fill="${col}" stroke="${edge}" stroke-width=".35"/>`;
  };
  const curve = (x0: number, y0: number, len: number, a0: number, curl: number): [number, number][] => {
    const pts: [number, number][] = [];
    let x = x0;
    let y = y0;
    let a = a0;
    for (let i = 0; i < 70; i++) {
      pts.push([x, y]);
      a += Math.sin(i / 9 + curl) * 0.09;
      x += Math.cos(a) * (len / 70);
      y += Math.sin(a) * (len / 70);
    }
    return pts;
  };
  out.push(`<rect width="${w}" height="${h}" fill="${c.ground}"/>`);
  // 中央蓮座光背：同心圈＋火焰紋
  const cx = w * 0.5;
  const cy = h * 0.47;
  const R0 = Math.min(w, h) * 0.36;
  out.push(`<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(R0 * 1.12)}" fill="${c.deep}"/>`);
  for (let k = 0; k < 28; k++) {
    const a = (k / 28) * Math.PI * 2;
    const x1 = cx + Math.cos(a) * R0;
    const y1 = cy + Math.sin(a) * R0;
    const x2 = cx + Math.cos(a + 0.06) * R0 * 1.22;
    const y2 = cy + Math.sin(a + 0.06) * R0 * 1.22;
    out.push(`<path d="M${f(cx + Math.cos(a - 0.08) * R0)} ${f(cy + Math.sin(a - 0.08) * R0)} Q ${f(x2)} ${f(y2)} ${f(x2 + Math.cos(a + 0.5) * 2)} ${f(y2 + Math.sin(a + 0.5) * 2)} Q ${f(x1)} ${f(y1)} ${f(cx + Math.cos(a + 0.12) * R0)} ${f(cy + Math.sin(a + 0.12) * R0)} Z" fill="${k % 2 ? c.gold : c.cream}" fill-opacity="${k % 2 ? 0.9 : 0.55}"/>`);
  }
  for (const [rr, col] of [[1, c.malachite], [0.86, c.cream], [0.8, c.azurite], [0.62, c.cream], [0.58, c.ground]] as const) out.push(`<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(R0 * rr)}" fill="${col}"/>`);
  // 蓮花三層
  const petals = (n: number, r0: number, r1: number, wd: number, fill: string, edge: string, off = 0) => Array.from({ length: n }, (_, i) => {
    const a = (360 / n) * i + off;
    return `<path d="M0 ${f(-r0)} C ${f(wd)} ${f(-(r0 + r1) / 2)}, ${f(wd * 0.5)} ${f(-r1 + 2)}, 0 ${f(-r1)} C ${f(-wd * 0.5)} ${f(-r1 + 2)}, ${f(-wd)} ${f(-(r0 + r1) / 2)}, 0 ${f(-r0)} Z" transform="rotate(${f(a)})" fill="${fill}" stroke="${edge}" stroke-width=".4"/>`;
  }).join('');
  out.push(`<g transform="translate(${f(cx)} ${f(cy)})">${petals(16, R0 * 0.18, R0 * 0.56, R0 * 0.13, c.malachite, c.ink, 11.25)}${petals(8, R0 * 0.12, R0 * 0.46, R0 * 0.17, c.cream, c.ink)}${petals(8, R0 * 0.08, R0 * 0.3, R0 * 0.09, c.ground, c.ink, 22.5)}<circle r="${f(R0 * 0.13)}" fill="${c.gold}" stroke="${c.ink}" stroke-width=".4"/></g>`);
  // 飄帶與卷雲（左右呼應但不對稱）
  out.push(ribbon(curve(w * 0.02, h * 0.82, w * 0.95, -0.55, 0.3), 4.2, c.azurite, c.ink));
  out.push(ribbon(curve(w * 0.98, h * 0.12, w * 0.85, 2.55, 1.7), 3.4, c.malachite, c.ink));
  out.push(ribbon(curve(w * 0.05, h * 0.2, w * 0.6, 0.35, 2.4), 2.6, c.cream, c.ink));
  out.push(ribbon(curve(w * 0.9, h * 0.95, w * 0.7, -2.4, 0.9), 3, c.gold, c.ink));
  out.push(ribbon(curve(w * 0.15, h * 0.97, w * 0.5, -1.2, 3.1), 2.2, c.malachite, c.ink));
  for (let i = 0; i < 9; i++) out.push(cloud(w * (0.1 + r() * 0.8), h * (0.06 + r() * 0.88), 2.6 + r() * 3, r() > 0.5 ? 1 : -1, [c.cream, c.gold, c.malachite][i % 3]!));
  // 邊框：聯珠＋卷草帶
  const bd: string[] = [];
  for (let x = 6; x < w - 4; x += 4.2) bd.push(`<circle cx="${f(x)}" cy="5" r="1.3"/><circle cx="${f(x)}" cy="${f(h - 5)}" r="1.3"/>`);
  for (let y = 9; y < h - 6; y += 4.2) bd.push(`<circle cx="5" cy="${f(y)}" r="1.3"/><circle cx="${f(w - 5)}" cy="${f(y)}" r="1.3"/>`);
  out.push(`<rect x="2" y="2" width="${w - 4}" height="${h - 4}" fill="none" stroke="${c.deep}" stroke-width="6"/><g fill="${c.cream}">${bd.join('')}</g><rect x="9" y="9" width="${w - 18}" height="${h - 18}" fill="none" stroke="${c.gold}" stroke-width=".6"/>`);
  return svg(w, h, `<defs><filter id="${age}"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="8"/><feColorMatrix type="matrix" values="0 0 0 0 .2  0 0 0 0 .1  0 0 0 0 .05  0 0 0 .5 -.12"/><feComposite in2="SourceGraphic" operator="in"/></filter></defs>
    ${out.join('')}<rect width="${w}" height="${h}" fill="#000" filter="url(#${age})"/>`);
}

/* ================= 抽象作品（第二構成） ================= */

export function abstractWork(w: number, h: number): string {
  const grain = nid('grain');
  return svg(w, h, `<defs><filter id="${grain}"><feTurbulence type="fractalNoise" baseFrequency="1.2" numOctaves="2" seed="2"/><feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .18 0"/><feComposite in2="SourceGraphic" operator="in"/></filter></defs>
    <rect width="${w}" height="${h}" fill="#e9e2d4"/>
    <g style="isolation:isolate">
      <rect x="${f(w * 0.08)}" y="${f(h * 0.1)}" width="${f(w * 0.46)}" height="${f(h * 0.62)}" fill="#2f3e5c"/>
      <circle cx="${f(w * 0.6)}" cy="${f(h * 0.42)}" r="${f(w * 0.26)}" fill="#e0783a" style="mix-blend-mode:multiply"/>
      <path d="M${f(w * 0.3)} ${f(h * 0.92)} A ${f(w * 0.36)} ${f(w * 0.36)} 0 0 1 ${f(w * 0.98)} ${f(h * 0.92)} Z" fill="#c9b8e0" style="mix-blend-mode:multiply"/>
      <rect x="${f(w * 0.72)}" y="${f(h * 0.08)}" width="${f(w * 0.12)}" height="${f(h * 0.12)}" fill="#e8b84a"/>
    </g>
    <path d="M${f(w * 0.08)} ${f(h * 0.78)}H${f(w * 0.62)}" stroke="#1c1c1c" stroke-width=".6"/>
    <rect width="${w}" height="${h}" fill="#000" filter="url(#${grain})"/>`);
}

/** 給定位置與大小的插畫容器（可替換、關閉、調透明度與位置；第二階段由 DecorativeLayer 接管） */
export function artLayer(content: string, style: string, label: string): string {
  return `<div class="art deco" style="${style}" data-art="${label}">${content}</div>`;
}
