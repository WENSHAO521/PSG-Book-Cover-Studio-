/**
 * 母版樣張用的向量美術。
 *
 * 只收「本來就該是向量」的圖形：印章、建築立面測繪線圖、藻井幾何紋樣、
 * 海圖羅盤與恆向線網、星圖坐標網、幾何抽象構成。
 * 水墨山水、梅枝、壁畫、浪濤、星雲、城市攝影式插畫、植物標本畫等繪畫性素材
 * 不以 SVG 冒充，改用 assetSlot() 明確標記「美術素材待補」，規格見 docs/masters/assets.md。
 */

/** 可重現的亂數（同一張圖每次渲染都一樣） */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const f = (n: number) => +n.toFixed(2);

export interface AssetSpec {
  id: string;
  name: string;
  /** 用途與構圖要求 */
  brief: string;
  /** 成品尺寸（毫米）；出血另加 3 mm */
  w: number;
  h: number;
  kind: '連續調插畫' | '線稿' | '攝影式插畫';
  bleed?: boolean;
}

/** 本批樣張用到、尚待美術提供的繪畫性素材 */
export const PENDING_ASSETS: Record<string, AssetSpec> = {};

/** 待補素材框：標明編號、用途、成品尺寸與所需像素，絕不以粗糙圖形冒充成品 */
export function assetSlot(a: AssetSpec, style = ''): string {
  PENDING_ASSETS[a.id] = a;
  const ppi = a.kind === '線稿' ? 600 : 300;
  const pad = a.bleed ? 3 : 0;
  const px = (mm: number) => Math.round(((mm + pad * 2) / 25.4) * ppi);
  return `<div class="asset deco" data-asset="${a.id}" style="${style}">
    <div class="asset-tag">
      <b>美術素材待補</b>
      <span>${a.id}</span>
      <span>${a.name}</span>
      <span>${a.w}×${a.h} mm${a.bleed ? '＋出血 3 mm' : ''} · ${a.kind} · ≥${px(a.w)}×${px(a.h)} px（${ppi} PPI）</span>
    </div>
  </div>`;
}

/** 方形朱印（陽文反白）。字為示意，正式印文由出版方提供 */
export function seal(text: string, size = 7, color = 'var(--accent)'): string {
  const chars = [...text];
  const two = chars.length === 4;
  const cells = two ? [chars[0], chars[1], chars[2], chars[3]] : chars;
  const s = 100;
  const glyphs = two
    ? // 四字印：右上起直讀（右列上下、左列上下）
      [
        [74, 30, cells[0]],
        [74, 76, cells[1]],
        [26, 30, cells[2]],
        [26, 76, cells[3]],
      ]
    : cells.map((c, i) => [50, (100 / (cells.length + 1)) * (i + 1) + 10, c]);
  const fs = two ? 40 : 46;
  return `<svg class="seal deco" viewBox="0 0 ${s} ${s}" style="width:${size}mm;height:${size}mm" aria-hidden="true">
    <rect x="3" y="3" width="94" height="94" rx="5" fill="${color}"/>
    <rect x="8.5" y="8.5" width="83" height="83" rx="2" fill="none" stroke="#fff" stroke-width="1.6"/>
    ${glyphs.map(([x, y, c]) => `<text x="${x}" y="${y}" font-size="${fs}" text-anchor="middle" dominant-baseline="central" fill="#fff" font-family="Noto Serif TC" font-weight="900">${c}</text>`).join('')}
  </svg>`;
}

/* ---------------- 徽派：馬頭牆正立面測繪線圖 ---------------- */

/** 一段階梯式山牆頂（座頭＋瓦簷），x0..x1 寬，頂面高 y */
function gableCap(x0: number, x1: number, y: number, ink: string): string {
  const parts: string[] = [];
  // 屋脊：兩端微翹的座頭
  parts.push(`<path d="M${f(x0 - 1.6)} ${f(y - 1.6)} Q${f(x0 - 0.6)} ${f(y - 0.4)} ${f(x0 + 0.8)} ${f(y - 0.6)} L${f(x1 - 0.8)} ${f(y - 0.6)} Q${f(x1 + 0.6)} ${f(y - 0.4)} ${f(x1 + 1.6)} ${f(y - 1.6)} L${f(x1 + 1.2)} ${f(y + 0.3)} L${f(x0 - 1.2)} ${f(y + 0.3)} Z" fill="${ink}"/>`);
  // 瓦當：一排細短豎線
  const step = 0.7;
  let d = '';
  for (let x = x0 - 0.8; x <= x1 + 0.8; x += step) d += `M${f(x)} ${f(y + 0.4)}v1.3`;
  parts.push(`<path d="${d}" stroke="${ink}" stroke-width="0.22"/>`);
  // 簷下線（疊澀）
  parts.push(`<path d="M${f(x0 - 0.9)} ${f(y + 1.9)}H${f(x1 + 0.9)}M${f(x0 - 0.4)} ${f(y + 2.6)}H${f(x1 + 0.4)}" stroke="${ink}" stroke-width="0.25"/>`);
  return parts.join('');
}

/** 五疊式馬頭牆正立面（左右對稱），帶尺寸線與比例尺 */
export function huizhouElevation(w = 128, h = 70, ink = '#1f2328', tint = '#a7865c'): string {
  const base = h - 14; // 地坪線
  const wallL = 8;
  const wallR = w - 8;
  const steps = 5;
  const topY = 10;
  const stepH = (base - 26 - topY) / ((steps - 1) / 2 + 1);
  const mid = (wallL + wallR) / 2;
  const sw = (wallR - wallL) / steps;
  const levels = [0, 1, 2, 1, 0];
  // 階梯輪廓（牆面）
  const caps: string[] = [];
  let outline = `M${wallL} ${base}`;
  for (let i = 0; i < steps; i++) {
    const y = base - 26 - levels[i]! * stepH;
    const cx0 = wallL + i * sw;
    const cx1 = cx0 + sw;
    outline += ` L${f(cx0)} ${f(y)} L${f(cx1)} ${f(y)}`;
    caps.push(gableCap(cx0 + (i > 0 && levels[i]! < levels[i - 1]! ? 1.4 : 0), cx1 - (i < steps - 1 && levels[i]! < levels[i + 1]! ? 1.4 : 0), y, ink));
  }
  outline += ` L${wallR} ${base} Z`;
  // 門罩與漏窗
  const doorW = 14;
  const doorH = 20;
  const door = `<rect x="${f(mid - doorW / 2)}" y="${f(base - doorH)}" width="${doorW}" height="${doorH}" fill="none" stroke="${ink}" stroke-width="0.3"/>
    <path d="M${f(mid - doorW / 2 - 4)} ${f(base - doorH - 3.2)}H${f(mid + doorW / 2 + 4)}" stroke="${ink}" stroke-width="0.9"/>
    ${(() => { let d = ''; for (let x = mid - doorW / 2 - 3.6; x <= mid + doorW / 2 + 3.6; x += 0.7) d += `M${f(x)} ${f(base - doorH - 2.6)}v1.1`; return `<path d="${d}" stroke="${ink}" stroke-width="0.2"/>`; })()}
    <path d="M${f(mid - doorW / 2 - 2.6)} ${f(base - doorH - 1.2)}H${f(mid + doorW / 2 + 2.6)}M${f(mid - doorW / 2 - 1.4)} ${f(base - doorH - 0.4)}H${f(mid + doorW / 2 + 1.4)}" stroke="${ink}" stroke-width="0.25"/>
    <path d="M${f(mid)} ${f(base - doorH)}V${base}" stroke="${ink}" stroke-width="0.2"/>`;
  const win = (cx: number, cy: number) => `<g stroke="${ink}" stroke-width="0.22" fill="none"><rect x="${f(cx - 3)}" y="${f(cy - 3)}" width="6" height="6"/><path d="M${f(cx - 3)} ${f(cy)}H${f(cx + 3)}M${f(cx)} ${f(cy - 3)}V${f(cy + 3)}M${f(cx - 3)} ${f(cy - 3)}L${f(cx + 3)} ${f(cy + 3)}M${f(cx + 3)} ${f(cy - 3)}L${f(cx - 3)} ${f(cy + 3)}"/></g>`;
  // 牆基石（勒腳）
  let plinth = '';
  for (let x = wallL; x < wallR; x += 6) plinth += `<rect x="${f(x)}" y="${f(base - 3)}" width="6" height="3" fill="none" stroke="${ink}" stroke-width="0.15"/>`;
  // 尺寸線
  const dimY = base + 6;
  const dims = `<g stroke="${ink}" stroke-width="0.15" fill="none">
      <path d="M${wallL} ${f(base + 1.5)}V${f(dimY + 1.5)}M${wallR} ${f(base + 1.5)}V${f(dimY + 1.5)}M${wallL} ${dimY}H${wallR}"/>
      <path d="M${f(wallL - 0.9)} ${f(dimY + 0.9)}L${f(wallL + 0.9)} ${f(dimY - 0.9)}M${f(wallR - 0.9)} ${f(dimY + 0.9)}L${f(wallR + 0.9)} ${f(dimY - 0.9)}"/>
      <path d="M${f(wallR + 2)} ${base}H${f(wallR + 5)}M${f(wallR + 2)} ${f(base - 26 - 2 * stepH)}H${f(wallR + 5)}M${f(wallR + 3.5)} ${base}V${f(base - 26 - 2 * stepH)}"/>
    </g>
    <text x="${mid}" y="${f(dimY - 1)}" font-size="2.2" text-anchor="middle" fill="${ink}" font-family="Noto Sans TC">12 600</text>
    <text x="${f(wallR + 4.6)}" y="${f((base + base - 26 - 2 * stepH) / 2)}" font-size="2.2" fill="${ink}" font-family="Noto Sans TC" transform="rotate(-90 ${f(wallR + 4.6)} ${f((base + base - 26 - 2 * stepH) / 2)})" text-anchor="middle">8 400</text>`;
  // 比例尺
  const sb = `<g transform="translate(${wallL} ${f(h - 3)})"><rect width="4" height="0.9" fill="${ink}"/><rect x="4" width="4" height="0.9" fill="none" stroke="${ink}" stroke-width="0.15"/><rect x="8" width="8" height="0.9" fill="${ink}"/>
    <text y="-0.8" font-size="1.9" fill="${ink}" font-family="Noto Sans TC">0</text><text x="8" y="-0.8" font-size="1.9" fill="${ink}" font-family="Noto Sans TC" text-anchor="middle">2</text><text x="16" y="-0.8" font-size="1.9" fill="${ink}" font-family="Noto Sans TC" text-anchor="middle">4 m</text></g>`;
  return `<svg class="deco vec" viewBox="0 0 ${w} ${h}" style="width:${w}mm;height:${h}mm" aria-hidden="true">
    <path d="${outline}" fill="#fff" stroke="${ink}" stroke-width="0.3"/>
    <path d="M${f(wallL + 4)} ${f(base - 3)}V${f(base - 23)}M${f(wallR - 4)} ${f(base - 3)}V${f(base - 23)}" stroke="${tint}" stroke-width="0.15" stroke-dasharray="0.6 0.8"/>
    ${caps.join('')}
    ${door}${win(mid - 38, base - 13)}${win(mid + 38, base - 13)}
    ${plinth}
    <path d="M0 ${base}H${w}" stroke="${ink}" stroke-width="0.45"/>
    ${dims}${sb}
  </svg>`;
}

/* ---------------- 敦煌：斗四套疊藻井（幾何紋樣） ---------------- */

export function caisson(size = 120, c = { ground: '#5a2219', ochre: '#a4472f', azurite: '#2e5b78', malachite: '#4d8770', gold: '#c9a45c', cream: '#efe4cc' }): string {
  const s = 200;
  const ctr = s / 2;
  const out: string[] = [];
  // 外框兩道：聯珠紋＋菱格
  out.push(`<rect x="2" y="2" width="196" height="196" fill="${c.ochre}"/>`);
  out.push(`<rect x="4.5" y="4.5" width="191" height="191" fill="none" stroke="${c.gold}" stroke-width="0.6"/>`);
  for (let i = 0; i < 48; i++) {
    const t = 8 + (184 / 47) * i;
    for (const [x, y] of [[t, 8.5], [t, 191.5], [8.5, t], [191.5, t]] as const) out.push(`<circle cx="${f(x)}" cy="${f(y)}" r="1.5" fill="${c.cream}"/>`);
  }
  out.push(`<rect x="13" y="13" width="174" height="174" fill="${c.azurite}"/>`);
  // 菱格帶
  let lat = '';
  for (let i = 0; i <= 29; i++) {
    const t = 13 + i * 6;
    lat += `M${t} 13l6 6M${t} 25l6-6M${t} 175l6 6M${t} 187l6-6M13 ${t}l6 6M25 ${t}l-6 6M175 ${t}l6 6M187 ${t}l-6 6`;
  }
  out.push(`<path d="${lat}" stroke="${c.gold}" stroke-width="0.5" fill="none"/>`);
  out.push(`<rect x="25" y="25" width="150" height="150" fill="${c.malachite}"/>`);
  out.push(`<rect x="27" y="27" width="146" height="146" fill="none" stroke="${c.cream}" stroke-width="0.6"/>`);
  // 斗四：內接旋轉方形兩層
  out.push(`<path d="M${ctr} 27 L173 ${ctr} L${ctr} 173 L27 ${ctr} Z" fill="${c.ground}" stroke="${c.gold}" stroke-width="0.8"/>`);
  out.push(`<rect x="63.5" y="63.5" width="73" height="73" fill="${c.azurite}" stroke="${c.gold}" stroke-width="0.8"/>`);
  // 四角三瓣花
  const corner = (x: number, y: number, rot: number) => `<g transform="translate(${x} ${y}) rotate(${rot})">
      ${[-35, 0, 35].map((a) => `<path d="M0 0 C 3 -6, 4 -14, 0 -20 C -4 -14, -3 -6, 0 0 Z" transform="rotate(${a})" fill="${c.cream}" opacity=".92"/>`).join('')}
      <circle r="2.4" fill="${c.gold}"/></g>`;
  out.push(corner(33, 33, 135), corner(167, 33, 225), corner(167, 167, 315), corner(33, 167, 45));
  // 四個三角區內的半團花
  for (const [x, y, r] of [[ctr, 46, 180], [154, ctr, 270], [ctr, 154, 0], [46, ctr, 90]] as const) {
    out.push(`<g transform="translate(${x} ${y}) rotate(${r})">${[-50, -25, 0, 25, 50].map((a) => `<path d="M0 6 C 2.5 1, 2.5 -5, 0 -9 C -2.5 -5, -2.5 1, 0 6 Z" transform="rotate(${a} 0 6)" fill="${c.gold}" opacity=".9"/>`).join('')}</g>`);
  }
  // 中心蓮花：雙層八瓣＋蓮蓬
  const petals = (n: number, r0: number, r1: number, wdt: number, fill: string, off = 0) => Array.from({ length: n }, (_, i) => {
    const a = (360 / n) * i + off;
    return `<path d="M0 ${-r0} C ${wdt} ${-(r0 + r1) / 2}, ${wdt * 0.6} ${-r1 + 2}, 0 ${-r1} C ${-wdt * 0.6} ${-r1 + 2}, ${-wdt} ${-(r0 + r1) / 2}, 0 ${-r0} Z" transform="rotate(${f(a)})" fill="${fill}"/>`;
  }).join('');
  out.push(`<g transform="translate(${ctr} ${ctr})">
      <circle r="34" fill="${c.ground}"/>
      <circle r="33" fill="none" stroke="${c.gold}" stroke-width="0.6"/>
      ${petals(16, 14, 31, 5.5, c.ochre, 11.25)}
      ${petals(8, 10, 27, 7.5, c.cream)}
      ${petals(8, 8, 18, 4, c.malachite)}
      <circle r="9" fill="${c.gold}"/>
      ${Array.from({ length: 7 }, (_, i) => { const a = (i / 7) * Math.PI * 2; return `<circle cx="${f(Math.cos(a) * 5)}" cy="${f(Math.sin(a) * 5)}" r="1.3" fill="${c.ground}"/>`; }).join('')}
      <circle r="1.3" fill="${c.ground}"/>
    </g>`);
  return `<svg class="deco vec" viewBox="0 0 ${s} ${s}" style="width:${size}mm;height:${size}mm" aria-hidden="true">${out.join('')}</svg>`;
}

/* ---------------- 海洋：羅盤玫瑰＋恆向線網＋經緯網 ---------------- */

export function chartRose(w = 185, h = 150, ink = '#1d3557', paper = 'none', accent = '#b5483a'): string {
  const cx = w * 0.56;
  const cy = h * 0.52;
  const R = Math.min(w, h) * 0.3;
  const o: string[] = [];
  // 恆向線網：中心與外圈 16 點互連
  const nodes = Array.from({ length: 16 }, (_, i) => {
    const a = (Math.PI * 2 * i) / 16;
    return [cx + Math.cos(a) * R * 2.2, cy + Math.sin(a) * R * 2.2] as const;
  });
  let rh = '';
  for (let i = 0; i < 32; i++) {
    const a = (Math.PI * 2 * i) / 32;
    rh += `M${f(cx)} ${f(cy)}L${f(cx + Math.cos(a) * w * 1.5)} ${f(cy + Math.sin(a) * w * 1.5)}`;
  }
  for (const [nx, ny] of nodes) for (let i = 0; i < 16; i += 2) {
    const a = (Math.PI * 2 * i) / 16;
    rh += `M${f(nx)} ${f(ny)}L${f(nx + Math.cos(a) * w * 1.4)} ${f(ny + Math.sin(a) * w * 1.4)}`;
  }
  o.push(`<path d="${rh}" stroke="${ink}" stroke-width="0.12" opacity=".35"/>`);
  // 經緯網
  let gr = '';
  for (let x = 12; x < w; x += 24) gr += `M${x} 0V${h}`;
  for (let y = 10; y < h; y += 24) gr += `M0 ${y}H${w}`;
  o.push(`<path d="${gr}" stroke="${ink}" stroke-width="0.18" opacity=".55"/>`);
  // 羅盤刻度圈
  let ticks = '';
  for (let d = 0; d < 360; d += 2) {
    const a = (d * Math.PI) / 180;
    const l = d % 10 === 0 ? 3 : 1.4;
    ticks += `M${f(cx + Math.cos(a) * R)} ${f(cy + Math.sin(a) * R)}L${f(cx + Math.cos(a) * (R - l))} ${f(cy + Math.sin(a) * (R - l))}`;
  }
  o.push(`<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(R)}" fill="#fbf8f1" stroke="${ink}" stroke-width="0.35"/>`);
  o.push(`<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(R - 5)}" fill="none" stroke="${ink}" stroke-width="0.2"/>`);
  o.push(`<path d="${ticks}" stroke="${ink}" stroke-width="0.18"/>`);
  for (let d = 0; d < 360; d += 30) {
    const a = ((d - 90) * Math.PI) / 180;
    o.push(`<text x="${f(cx + Math.cos(a) * (R - 7.5))}" y="${f(cy + Math.sin(a) * (R - 7.5))}" font-size="2.2" text-anchor="middle" dominant-baseline="central" fill="${ink}" font-family="QJ Latin Serif, Noto Serif">${d}</text>`);
  }
  // 32 方位尖角：8 主、8 次、16 細
  const point = (deg: number, len: number, wid: number, dark: string) => {
    const a = ((deg - 90) * Math.PI) / 180;
    const tip = [cx + Math.cos(a) * len, cy + Math.sin(a) * len];
    const l = [cx + Math.cos(a - Math.PI / 2) * wid, cy + Math.sin(a - Math.PI / 2) * wid];
    const r = [cx + Math.cos(a + Math.PI / 2) * wid, cy + Math.sin(a + Math.PI / 2) * wid];
    return `<path d="M${f(cx)} ${f(cy)}L${f(l[0]!)} ${f(l[1]!)}L${f(tip[0]!)} ${f(tip[1]!)}Z" fill="#fbf8f1" stroke="${ink}" stroke-width="0.2"/><path d="M${f(cx)} ${f(cy)}L${f(r[0]!)} ${f(r[1]!)}L${f(tip[0]!)} ${f(tip[1]!)}Z" fill="${dark}" stroke="${ink}" stroke-width="0.2"/>`;
  };
  for (let i = 0; i < 16; i++) o.push(point(11.25 + i * 22.5, R * 0.55, 1.6, ink));
  for (let i = 0; i < 4; i++) o.push(point(45 + i * 90, R * 0.72, 3.2, ink));
  for (let i = 0; i < 4; i++) o.push(point(i * 90, R - 6, 4.2, i === 0 ? accent : ink));
  o.push(`<circle cx="${f(cx)}" cy="${f(cy)}" r="2.2" fill="#fbf8f1" stroke="${ink}" stroke-width="0.3"/><circle cx="${f(cx)}" cy="${f(cy)}" r="0.8" fill="${accent}"/>`);
  // 北方百合（以字母 N 代替繁複花飾）
  o.push(`<text x="${f(cx)}" y="${f(cy - R - 4)}" font-size="5" text-anchor="middle" fill="${accent}" font-family="QJ Latin Serif, Noto Serif" font-weight="700">N</text>`);
  // 圖廓：黑白相間的經緯度分劃
  let nl = '';
  for (let x = 0, k = 0; x < w; x += 3, k++) if (k % 2 === 0) nl += `M${x} 1.2H${f(Math.min(x + 3, w))}M${x} ${f(h - 1.2)}H${f(Math.min(x + 3, w))}`;
  for (let y = 0, k = 0; y < h; y += 3, k++) if (k % 2 === 0) nl += `M1.2 ${y}V${f(Math.min(y + 3, h))}M${f(w - 1.2)} ${y}V${f(Math.min(y + 3, h))}`;
  o.push(`<rect x="0.3" y="0.3" width="${f(w - 0.6)}" height="${f(h - 0.6)}" fill="none" stroke="${ink}" stroke-width="0.3"/><rect x="2.4" y="2.4" width="${f(w - 4.8)}" height="${f(h - 4.8)}" fill="none" stroke="${ink}" stroke-width="0.2"/>`);
  o.push(`<path d="${nl}" stroke="${ink}" stroke-width="1.6"/>`);
  return `<svg class="deco vec" viewBox="0 0 ${w} ${h}" style="width:${w}mm;height:${h}mm;background:${paper}" aria-hidden="true">${o.join('')}</svg>`;
}

/* ---------------- 星空：赤道坐標網＋星點＋軌道 ---------------- */

export function starChart(w = 185, h = 170, seed = 7): string {
  const r = rng(seed);
  const o: string[] = [];
  const px = w * 0.3;
  const py = -h * 0.55; // 天極在頁外上方
  let g = '';
  for (let k = 1; k <= 9; k++) {
    const rad = h * 0.32 * k;
    g += `<circle cx="${f(px)}" cy="${f(py)}" r="${f(rad)}" />`;
  }
  let rays = '';
  for (let k = -8; k <= 8; k++) {
    const a = Math.PI / 2 + k * 0.12;
    rays += `M${f(px)} ${f(py)}L${f(px + Math.cos(a) * h * 4)} ${f(py + Math.sin(a) * h * 4)}`;
  }
  o.push(`<g fill="none" stroke="#8fb3e0" stroke-width="0.14" opacity=".45">${g}<path d="${rays}"/></g>`);
  // 坐標標記
  for (let k = 2; k <= 5; k++) {
    o.push(`<text x="${f(px + 1.2)}" y="${f(py + h * 0.32 * k - 1)}" font-size="2" fill="#8fb3e0" opacity=".8" font-family="IBM Plex Mono">${90 - k * 10}°</text>`);
  }
  // 星點：亮度分佈偏暗
  for (let i = 0; i < 260; i++) {
    const x = r() * w;
    const y = r() * h;
    const m = Math.pow(r(), 3.2);
    const rad = 0.12 + m * 0.75;
    o.push(`<circle cx="${f(x)}" cy="${f(y)}" r="${f(rad)}" fill="#fff" opacity="${f(0.45 + m * 0.55)}"/>`);
  }
  // 原創星組連線（非真實星座，僅示意天球圖語彙）
  const groups = [
    [[34, 58], [46, 50], [58, 54], [66, 44], [80, 40], [92, 46]],
    [[120, 96], [132, 86], [146, 90], [150, 104], [138, 112], [120, 96]],
  ];
  for (const gp of groups) {
    o.push(`<polyline points="${gp.map((p) => p.join(',')).join(' ')}" fill="none" stroke="#cfe0ff" stroke-width="0.18" opacity=".8"/>`);
    for (const [x, y] of gp) o.push(`<circle cx="${x}" cy="${y}" r="0.9" fill="#fff"/><circle cx="${x}" cy="${y}" r="1.8" fill="none" stroke="#cfe0ff" stroke-width="0.12" opacity=".6"/>`);
  }
  // 軌道橢圓與刻度
  const ox = w * 0.62;
  const oy = h * 0.72;
  for (const [a, b, rot] of [[70, 18, -14], [52, 12, -14], [34, 8, -14]] as const) {
    o.push(`<ellipse cx="${f(ox)}" cy="${f(oy)}" rx="${a}" ry="${b}" transform="rotate(${rot} ${f(ox)} ${f(oy)})" fill="none" stroke="#e8d7a8" stroke-width="0.2" opacity=".75"/>`);
  }
  o.push(`<circle cx="${f(ox)}" cy="${f(oy)}" r="2.2" fill="#e8d7a8"/>`);
  o.push(`<circle cx="${f(ox + 50)}" cy="${f(oy - 16)}" r="1.2" fill="#e8d7a8"/><circle cx="${f(ox - 33)}" cy="${f(oy + 5)}" r="0.9" fill="#e8d7a8"/>`);
  return `<svg class="deco vec" viewBox="0 0 ${w} ${h}" style="width:${w}mm;height:${h}mm" aria-hidden="true">${o.join('')}</svg>`;
}

/* ---------------- 藝術文創：幾何抽象構成 ---------------- */

export function abstractComposition(w = 200, h = 250): string {
  return `<svg class="deco vec" viewBox="0 0 ${w} ${h}" style="width:${w}mm;height:${h}mm" aria-hidden="true">
    <rect width="${w}" height="${h}" fill="#efe9df"/>
    <g class="blend">
      <circle cx="${f(w * 0.68)}" cy="${f(h * 0.28)}" r="${f(w * 0.42)}" fill="#e0783a"/>
      <path d="M0 ${f(h * 0.36)} A ${f(w * 0.62)} ${f(w * 0.62)} 0 0 1 ${f(w * 0.62)} ${f(h * 0.36 + w * 0.62)} L0 ${f(h * 0.36 + w * 0.62)} Z" fill="#5d4b8c"/>
      <rect x="${f(w * 0.34)}" y="${f(h * 0.5)}" width="${f(w * 0.5)}" height="${f(h * 0.34)}" fill="#b8b1a7"/>
      <circle cx="${f(w * 0.3)}" cy="${f(h * 0.2)}" r="${f(w * 0.11)}" fill="#e8b84a"/>
    </g>
    <circle cx="${f(w * 0.79)}" cy="${f(h * 0.74)}" r="${f(w * 0.035)}" fill="#1c1c1c"/>
    <path d="M${f(w * 0.08)} ${f(h * 0.94)}H${f(w * 0.92)}M${f(w * 0.92)} ${f(h * 0.06)}V${f(h * 0.94)}" stroke="#1c1c1c" stroke-width="0.35"/>
  </svg>`;
}

/** 樣張示意統計圖（資料純屬示意，圖說須標明） */
export function sampleChart(w: number, h: number, color: string, lineColor = '#222', ink = '#222'): string {
  const vals = [42, 47, 51, 49, 58, 63, 61, 70];
  const line = [30, 34, 33, 39, 44, 43, 50, 55];
  const pad = { l: 10, r: 4, t: 4, b: 9 };
  const iw = w - pad.l - pad.r;
  const ih = h - pad.t - pad.b;
  const bw = iw / vals.length;
  const y = (v: number) => pad.t + ih - (v / 80) * ih;
  const bars = vals.map((v, i) => `<rect x="${f(pad.l + i * bw + bw * 0.22)}" y="${f(y(v))}" width="${f(bw * 0.56)}" height="${f(pad.t + ih - y(v))}" fill="${color}"/>`).join('');
  const pl = line.map((v, i) => `${f(pad.l + i * bw + bw / 2)},${f(y(v))}`).join(' ');
  const grid = [0, 20, 40, 60, 80].map((v) => `<path d="M${pad.l} ${f(y(v))}H${w - pad.r}" stroke="${ink}" stroke-width="${v === 0 ? 0.3 : 0.1}" opacity="${v === 0 ? 1 : 0.5}"/><text x="${pad.l - 1.5}" y="${f(y(v))}" font-size="2.3" text-anchor="end" dominant-baseline="central" fill="${ink}" font-family="QJ Latin Sans, Noto Sans TC">${v}</text>`).join('');
  const xl = vals.map((_, i) => `<text x="${f(pad.l + i * bw + bw / 2)}" y="${h - 4}" font-size="2.3" text-anchor="middle" fill="${ink}" font-family="QJ Latin Sans, Noto Sans TC">${2016 + i}</text>`).join('');
  return `<svg class="vec chart" viewBox="0 0 ${w} ${h}" style="width:${w}mm;height:${h}mm" role="img" aria-label="樣張示意圖表">${grid}${bars}<polyline points="${pl}" fill="none" stroke="${lineColor}" stroke-width="0.45"/>${line.map((v, i) => `<circle cx="${f(pad.l + i * bw + bw / 2)}" cy="${f(y(v))}" r="0.7" fill="#fff" stroke="${lineColor}" stroke-width="0.35"/>`).join('')}${xl}</svg>`;
}
