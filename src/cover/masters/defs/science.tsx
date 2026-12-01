import { AuthorsBlock, AuthorText, B, Deco, Fit, FONT, Logo, Pinyin, Press, rect, rng, StdBack, StdSpine, TitleText, zh } from '../kit';
import { BRIGHT_STARS } from '../brightStars';
import type { Ctx, MasterDef } from '../types';

/* ---------- 37 星圖：真實亮星 ---------- */

export const xingtu: MasterDef = {
  id: 'pcm-xingtu', no: 37, zh: '星圖', en: 'Celestial Atlas', series: 'science',
  pal: { paper: '#0b1424', ink: '#ece6d6', accent: '#d8b26a', mute: '#3a4c70' },
  refs: ['E10', 'D13', 'D17'], art: ['data-bright-stars'],
  deco: (c) => {
    const { W, H, b, total, x } = c.g;
    const k = (total + 2 * b) / 360;
    const cx = x.front + W / 2;
    const ra0 = 84; // 獵戶座位於封面中央
    const cy = H / 2;
    const out = [];
    for (let d = -60; d <= 60; d += 30) out.push(<line key={'d' + d} x1={-b} x2={total + b} y1={cy - d * k} y2={cy - d * k} stroke={c.p.mute} strokeWidth={0.12} strokeDasharray={d ? '0.8 0.8' : undefined} />);
    for (let r = 0; r < 360; r += 30) {
      const px = cx - ((((r - ra0 + 540) % 360) - 180) * k);
      out.push(<line key={'r' + r} x1={px} x2={px} y1={-b} y2={H + b} stroke={c.p.mute} strokeWidth={0.12} strokeDasharray="0.8 0.8" />);
    }
    BRIGHT_STARS.forEach(([ra, dec, mag], i) => {
      const px = cx - ((((ra - ra0 + 540) % 360) - 180) * k);
      const py = cy - dec * k;
      if (py < -b || py > H + b) return;
      const r = Math.max(0.18, 1.5 - mag * 0.3);
      out.push(<circle key={i} cx={px} cy={py} r={r} fill={c.p.ink} />);
    });
    [52, 78, 108].forEach((r, i) => out.push(<ellipse key={'o' + i} cx={cx + 8} cy={H * 0.42} rx={r} ry={r * 0.42} transform={`rotate(-18 ${cx + 8} ${H * 0.42})`} fill="none" stroke={c.p.accent} strokeWidth={0.25} />));
    return <>{out}</>;
  },
  front: (c) => {
    const { W, H } = c.g;
    return (
      <>
        <Pinyin c={c} x={W * 0.3} y={H * 0.62 - 9} w={W * 0.7 - 14} h={8} font="sans" align="right" place="end" color={c.p.accent} max={5.5} />
        <Fit x={W * 0.3} y={H * 0.62} w={W * 0.7 - 14} h={34} max={22} min={9} lines={4} font="sans" weight={300} color={c.p.ink} align="right" lh={1.2} tracking={0.06} place="end" field="title"><TitleText c={c} /></Fit>
        <Fit x={W * 0.3} y={H * 0.62 + 35} w={W * 0.7 - 14} h={9} max={8} min={6} lines={2} font="sans" color={c.p.accent} align="right" lh={1.4} field="subtitle">{c.t.subtitle}</Fit>
        <Fit x={W * 0.3} y={H * 0.62 + 45} w={W * 0.7 - 14} h={8} max={8} min={6} lines={2} font="sans" color={c.p.ink} align="right" tracking={0.12} field="authors"><AuthorText c={c} /></Fit>
        <Press c={c} x={14} y={H - 20} w={W - 28} s={6} color={c.p.ink} red={false} size={6.2} font="sans" />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 20, w: c.g.W - 40, y: 30, color: c.p.ink, font: 'sans', size: 7.6 }} />,
  spine: (c) => <StdSpine c={c} o={{ color: c.p.ink, font: 'sans', weight: 300, logoColor: c.p.ink, red: false }} />,
};

/* ---------- 38 智源：分層網路 ---------- */

function network(c: Ctx, x0: number, y0: number, w: number, h: number, layers: number, per: number, seed: number, density: number) {
  const r = rng(seed);
  const nodes: [number, number][][] = [];
  for (let l = 0; l < layers; l++) {
    const row: [number, number][] = [];
    for (let i = 0; i < per; i++) row.push([x0 + (w * (i + 0.5 + (r() - 0.5) * 0.4)) / per, y0 + (h * (l + 0.5)) / layers]);
    nodes.push(row);
  }
  const edges = [];
  for (let l = 0; l < layers - 1; l++)
    for (let i = 0; i < per; i++)
      for (let j = 0; j < per; j++) if (r() < density) edges.push(<line key={`${l}-${i}-${j}`} x1={nodes[l]![i]![0]} y1={nodes[l]![i]![1]} x2={nodes[l + 1]![j]![0]} y2={nodes[l + 1]![j]![1]} stroke={c.p.mute} strokeWidth={0.12} />);
  const hi = [Math.floor(layers / 2), Math.floor(per * 0.6)];
  return (
    <g>
      {edges}
      {nodes.flatMap((row, l) => row.map(([px, py], i) => <circle key={`n${l}-${i}`} cx={px} cy={py} r={l === hi[0] && i === hi[1] ? 2.4 : 1.1} fill={l === hi[0] && i === hi[1] ? c.p.accent : c.p.ink} />))}
    </g>
  );
}

export const zhiyuan: MasterDef = {
  id: 'pcm-zhiyuan', no: 38, zh: '智源', en: 'Cognition', series: 'science',
  pal: { paper: '#f2f1ec', ink: '#1c1c1c', accent: '#e0482f', mute: '#9a9a9a' },
  refs: ['D13', 'W13', 'E10'],
  base: (c) => <line x1={c.g.x.front + 14} x2={c.g.x.front + c.g.W - 14} y1={c.g.H * 0.55} y2={c.g.H * 0.55} stroke={c.p.ink} strokeWidth={0.25} />,
  deco: (c) => {
    const { W, H, S, x } = c.g;
    return (
      <>
        {network(c, x.front + 10, 6, W - 20, H * 0.55 - 10, 5, 8, 38, 0.32)}
        {network(c, x.back + 14, 10, W - 28, H * 0.3, 3, 6, 7, 0.16)}
        {Array.from({ length: 6 }, (_, i) => <circle key={i} cx={x.spine + S / 2} cy={H * 0.62 + i * 8} r={1.1} fill={i === 2 ? c.p.accent : c.p.ink} />)}
      </>
    );
  },
  front: (c) => {
    const { W, H } = c.g;
    const y = H * 0.55 + 8;
    return (
      <>
        <Fit x={14} y={y} w={W - 28} h={34} max={28} min={11} lines={4} font="sans" weight={700} color={c.p.ink} lh={1.12} field="title"><TitleText c={c} /></Fit>
        <Fit x={14} y={y + 36} w={W - 28} h={10} max={9} min={6.5} lines={2} font="sans" color={c.p.ink} lh={1.4} field="subtitle">{c.t.subtitle}</Fit>
        <Pinyin c={c} x={14} y={y + 47} w={W - 28} h={7} font="sans" color={c.p.mute} max={5.5} />
        <Fit x={14} y={H - 30} w={W - 28} h={8} max={9} min={6} lines={2} font="sans" weight={600} color={c.p.accent} place="end" field="authors"><AuthorText c={c} /></Fit>
        <Press c={c} x={14} y={H - 20} w={W - 28} s={6} layout="rowR" color={c.p.ink} size={6.2} font="sans" />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 18, w: c.g.W - 36, y: c.g.H * 0.36, font: 'sans', size: 7.8 }} />,
  spine: (c) => <StdSpine c={c} o={{ font: 'sans', weight: 700, bottom: c.g.H * 0.56, authors: false, volY: c.g.H * 0.78 }} />,
};

/* ---------- 39 數域：資料點陣＋統計表格 ---------- */

export const shuyu: MasterDef = {
  id: 'pcm-shuyu', no: 39, zh: '數域', en: 'Data Field', series: 'science',
  pal: { paper: '#f3f1ea', ink: '#1d2b3a', accent: '#d9532c', mute: '#b8c2cc' },
  refs: ['D13', 'W13', 'D09'],
  deco: (c) => {
    const { H, b, total, x, W } = c.g;
    const step = 4.2;
    const hubs: [number, number, number][] = [[x.front + W * 0.65, H * 0.25, 46], [x.back + W * 0.3, H * 0.6, 60], [x.front + W * 0.2, H * 0.8, 30]];
    const out = [];
    for (let px = -b; px < total + b; px += step)
      for (let py = -b; py < H + b; py += step) {
        let v = 0;
        for (const [hx, hy, s] of hubs) v += Math.exp(-((px - hx) ** 2 + (py - hy) ** 2) / (2 * s * s));
        const r = Math.min(1.9, 0.18 + v * 1.7);
        out.push(<circle key={`${px}-${py}`} cx={px} cy={py} r={r} fill={v > 0.82 ? c.p.accent : c.p.ink} opacity={v > 0.82 ? 1 : 0.85} />);
      }
    return <g>{out}</g>;
  },
  front: (c) => {
    const { W, H } = c.g;
    const tx = 14;
    const ty = H * 0.5;
    const tw = W - 28;
    return (
      <>
        <B x={tx} y={ty} w={tw} h={H * 0.4} style={{ background: c.p.paper, borderTop: `0.7mm solid ${c.p.ink}`, borderBottom: `0.7mm solid ${c.p.ink}` }} />
        <Deco name="table" x={tx + 3} y={ty + 2.5} w={tw - 6} size={6.5} font="mono" color={c.p.ink} style={{ display: 'flex', justifyContent: 'space-between' }}><span>{zh(c.t, '表 1', '表 1')}</span><span>{zh(c.t, '書名／作者', '书名／作者')}</span><span>{c.t.isbnLabel}</span></Deco>
        <B x={tx} y={ty + 8} w={tw} style={{ borderTop: `0.2mm solid ${c.p.ink}` }} />
        <Fit x={tx + 3} y={ty + 11} w={tw - 6} h={H * 0.4 - 44} max={26} min={10} lines={4} font="sans" weight={700} color={c.p.ink} lh={1.15} field="title"><TitleText c={c} /></Fit>
        <Pinyin c={c} x={tx + 3} y={ty + H * 0.4 - 32} w={tw - 6} h={9} font="sans" color={c.p.ink} place="end" max={5.5} />
        <B x={tx} y={ty + H * 0.4 - 22} w={tw} style={{ borderTop: `0.2mm solid ${c.p.ink}` }} />
        <Fit x={tx + 3} y={ty + H * 0.4 - 20} w={tw * 0.62} h={17} max={8} min={6} lines={3} font="sans" color={c.p.ink} lh={1.4} field="subtitle">{c.t.subtitle}</Fit>
        <Fit x={tx + tw * 0.66} y={ty + H * 0.4 - 20} w={tw * 0.34 - 3} h={17} max={8} min={5.5} lines={5} font="sans" weight={600} align="right" color={c.p.ink} lh={1.3} field="authors"><AuthorsBlock c={c} /></Fit>
        <Press c={c} x={tx} y={H - 16} w={tw} s={6} color={c.p.ink} size={6} font="sans" />
      </>
    );
  },
  back: (c) => (
    <>
      <StdBack c={c} o={{ x: 14, w: c.g.W - 28, y: 18, font: 'sans', size: 7.6, box: { background: c.p.paper, borderTop: `0.7mm solid ${c.p.ink}`, borderBottom: `0.7mm solid ${c.p.ink}`, padding: '4mm' }, infoBox: { background: c.p.paper } }} />
    </>
  ),
  spine: (c) => (
    <>
      <div className="cm-b" style={{ left: '3mm', top: '12mm', width: c.g.S - 6 + 'mm', height: c.g.H * 0.55 + 'mm', background: c.p.paper }} />
      <StdSpine c={c} o={{ font: 'sans', weight: 700, top: 14, bottom: c.g.H * 0.55 + 10, authors: false }} />
    </>
  ),
};

/* ---------- 40 光譜：可見光譜與夫朗和斐譜線 ---------- */

/** 波長（nm）轉近似 sRGB，依 Dan Bruton 的分段近似。 */
function wl(n: number) {
  let r = 0, g = 0, b = 0;
  if (n < 440) [r, g, b] = [-(n - 440) / 60, 0, 1];
  else if (n < 490) [r, g, b] = [0, (n - 440) / 50, 1];
  else if (n < 510) [r, g, b] = [0, 1, -(n - 510) / 20];
  else if (n < 580) [r, g, b] = [(n - 510) / 70, 1, 0];
  else if (n < 645) [r, g, b] = [1, -(n - 645) / 65, 0];
  else [r, g, b] = [1, 0, 0];
  const f = n < 420 ? 0.3 + (0.7 * (n - 380)) / 40 : n > 700 ? 0.3 + (0.7 * (780 - n)) / 80 : 1;
  const to = (v: number) => Math.round(255 * Math.pow(v * f, 0.8));
  return `rgb(${to(r)},${to(g)},${to(b)})`;
}

/** 夫朗和斐譜線（nm，空氣中波長，常用教科書數值）。 */
const FRAUNHOFER: [string, number, number][] = [
  ['K', 393.37, 0.9], ['H', 396.85, 0.9], ['h', 410.17, 0.35], ['G', 430.79, 0.6], ['F', 486.13, 0.6], ['b', 517.27, 0.4], ['b', 518.36, 0.4], ['E', 527.04, 0.4], ['D', 588.99, 0.5], ['D', 589.59, 0.5], ['C', 656.28, 0.6], ['B', 686.72, 0.5], ['A', 759.37, 0.6],
];

export const guangpu: MasterDef = {
  id: 'pcm-guangpu', no: 40, zh: '光譜', en: 'Spectrum', series: 'science',
  pal: { paper: '#f6f4ef', ink: '#151515', accent: '#2a2a2a', mute: '#8a8a8a' },
  refs: ['D13', 'E10', 'W13'],
  base: (c) => {
    const { W, H, x } = c.g;
    const y0 = 20;
    const h = H * 0.18;
    const x0 = x.front + 12;
    const w = W - 24;
    const L0 = 380;
    const L1 = 780;
    const X = (n: number) => x0 + ((n - L0) / (L1 - L0)) * w;
    const ticks = [];
    for (let n = L0; n <= L1; n += 10) {
      const big = n % 50 === 0;
      ticks.push(<line key={n} x1={X(n)} x2={X(n)} y1={y0 + h + 1} y2={y0 + h + (big ? 4 : 2)} stroke={c.p.ink} strokeWidth={0.15} />);
      if (big) ticks.push(<text key={'t' + n} x={X(n)} y={y0 + h + 7.5} fontSize={2.3} textAnchor="middle" fill={c.p.ink} fontFamily={FONT.mono}>{n}</text>);
    }
    const bx0 = x.back + 12;
    for (let i = 0; i <= 40; i++) ticks.push(<line key={'bk' + i} x1={bx0 + (i * (W - 24)) / 40} x2={bx0 + (i * (W - 24)) / 40} y1={y0 + h + 1} y2={y0 + h + (i % 5 ? 2 : 4)} stroke={c.p.ink} strokeWidth={0.15} />);
    return (
      <>
        <line x1={x0} x2={x0 + w} y1={y0 + h + 1} y2={y0 + h + 1} stroke={c.p.ink} strokeWidth={0.2} />
        <line x1={bx0} x2={bx0 + W - 24} y1={y0 + h + 1} y2={y0 + h + 1} stroke={c.p.ink} strokeWidth={0.2} />
        {ticks}
        <text x={x0 + w} y={y0 + h + 11} fontSize={2.3} textAnchor="end" fill={c.p.mute} fontFamily={FONT.mono}>λ / nm</text>
      </>
    );
  },
  deco: (c) => {
    const { W, H, S, x } = c.g;
    const y0 = 20;
    const h = H * 0.18;
    const x0 = x.front + 12;
    const w = W - 24;
    const L0 = 380;
    const L1 = 780;
    const X = (n: number) => x0 + ((n - L0) / (L1 - L0)) * w;
    const id = c.uid + 'spec';
    const stops = [];
    for (let n = L0; n <= L1; n += 10) stops.push(<stop key={n} offset={(n - L0) / (L1 - L0)} stopColor={wl(n)} />);
    return (
      <>
        <linearGradient id={id} x1="0" x2="1" y1="0" y2="0">{stops}</linearGradient>
        <rect x={x0} y={y0} width={w} height={h} fill={`url(#${id})`} />
        {FRAUNHOFER.map(([lab, n, wd], i) => (
          <g key={i}>
            <line x1={X(n)} x2={X(n)} y1={y0} y2={y0 + h} stroke="#000" strokeWidth={wd} opacity={0.85} />
            {(i === 0 || FRAUNHOFER[i - 1]![0] !== lab) && <text x={X(n)} y={y0 - 1.6} fontSize={2.6} textAnchor="middle" fill={c.p.ink} style={{ fontFamily: FONT.serif }} fontStyle="italic">{lab}</text>}
          </g>
        ))}
        <rect x={x.spine} y={y0} width={S} height={h} fill={`url(#${id})`} />
      </>
    );
  },
  front: (c) => {
    const { W, H } = c.g;
    return (
      <>
        <Fit x={14} y={H * 0.42} w={W - 28} h={H * 0.24} max={34} min={12} lines={4} font="sans" weight={300} color={c.p.ink} lh={1.12} field="title"><TitleText c={c} /></Fit>
        <Fit x={14} y={H * 0.67} w={W - 28} h={12} max={9.5} min={6.5} lines={2} font="sans" color={c.p.ink} lh={1.4} field="subtitle">{c.t.subtitle}</Fit>
        <Pinyin c={c} x={14} y={H * 0.67 + 13} w={W - 28} h={8} font="sans" color={c.p.mute} max={6} />
        <Fit x={14} y={H - 30} w={W - 28} h={8} max={9} min={6} lines={2} font="sans" weight={600} color={c.p.ink} place="end" field="authors"><AuthorText c={c} /></Fit>
        <Press c={c} x={14} y={H - 20} w={W - 28} s={7} layout="rowR" color={c.p.ink} size={6.4} font="sans" />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 18, w: c.g.W - 36, y: c.g.H * 0.36, font: 'sans', size: 7.8 }} />,
  spine: (c) => <StdSpine c={c} o={{ font: 'sans', weight: 400, top: c.g.H * 0.18 + 30, bottom: c.g.H * 0.68 }} />,
};

/* ---------- 41 雲矩：等角 4×4×4 線框 ---------- */

function iso(c: Ctx, ox: number, oy: number, u: number, n: number, fills: [number, number, number][]) {
  const c30 = Math.cos(Math.PI / 6);
  const P = (i: number, j: number, k: number) => [ox + (i - j) * c30 * u, oy + (i + j) * 0.5 * u - k * u] as const;
  const L = (a: readonly [number, number], b: readonly [number, number], key: string) => <line key={key} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />;
  const out = [];
  for (let a = 0; a <= n; a++)
    for (let b = 0; b <= n; b++) {
      out.push(L(P(0, a, b), P(n, a, b), `x${a}${b}`));
      out.push(L(P(a, 0, b), P(a, n, b), `y${a}${b}`));
      out.push(L(P(a, b, 0), P(a, b, n), `z${a}${b}`));
    }
  const faces = fills.map(([i, j, k], q) => {
    const top = [P(i, j, k + 1), P(i + 1, j, k + 1), P(i + 1, j + 1, k + 1), P(i, j + 1, k + 1)];
    const left = [P(i, j + 1, k), P(i + 1, j + 1, k), P(i + 1, j + 1, k + 1), P(i, j + 1, k + 1)];
    const right = [P(i + 1, j, k), P(i + 1, j + 1, k), P(i + 1, j + 1, k + 1), P(i + 1, j, k + 1)];
    const pts = (a: (readonly [number, number])[]) => a.map((p) => p.join(',')).join(' ');
    return (
      <g key={q} stroke="none">
        <polygon points={pts(top)} fill={c.p.accent} opacity={0.95} />
        <polygon points={pts(left)} fill={c.p.accent} opacity={0.7} />
        <polygon points={pts(right)} fill={c.p.accent} opacity={0.45} />
      </g>
    );
  });
  return (
    <g>
      {faces}
      <g stroke={c.p.ink} strokeWidth={0.18} fill="none">{out}</g>
    </g>
  );
}

export const yunju: MasterDef = {
  id: 'pcm-yunju', no: 41, zh: '雲矩', en: 'Matrix', series: 'science',
  pal: { paper: '#eef0f2', ink: '#1c2633', accent: '#3a7bd5', mute: '#9aa8b8' },
  refs: ['D03', 'D04', 'W13'],
  deco: (c) => {
    const { W, H, S, x } = c.g;
    return (
      <>
        {iso(c, x.front + W / 2, H * 0.4, 15.5, 4, [[3, 3, 0], [2, 3, 0], [3, 2, 0], [3, 3, 1], [1, 3, 0], [3, 3, 2]])}
        {iso(c, x.back + W / 2, 18, 7, 4, [[3, 3, 0]])}
        {[0, 1, 2, 3, 4, 5].map((i) => <g key={i}>{iso(c, x.spine + S / 2, H * 0.62 + i * 9.5, 7, 1, i === 2 ? [[0, 0, 0]] : [])}</g>)}
      </>
    );
  },
  front: (c) => {
    const { W, H } = c.g;
    return (
      <>
        <Fit x={14} y={14} w={W - 28} h={26} max={28} min={10} lines={4} font="sans" weight={600} color={c.p.ink} lh={1.12} field="title"><TitleText c={c} /></Fit>
        <Fit x={14} y={41} w={W - 28} h={10} max={9} min={6.5} lines={2} font="sans" color={c.p.ink} lh={1.4} field="subtitle">{c.t.subtitle}</Fit>
        <Pinyin c={c} x={14} y={52} w={W - 28} h={7} font="sans" color={c.p.mute} max={5.5} />
        <Fit x={14} y={H - 30} w={W - 28} h={8} max={9} min={6} lines={2} font="sans" weight={600} color={c.p.accent} place="end" field="authors"><AuthorText c={c} /></Fit>
        <Press c={c} x={14} y={H - 20} w={W - 28} s={7} layout="rowR" color={c.p.ink} size={6.4} font="sans" />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 18, w: c.g.W - 36, y: 84, font: 'sans', size: 7.8 }} />,
  spine: (c) => <StdSpine c={c} o={{ font: 'sans', weight: 600, bottom: c.g.H * 0.56, authors: false, volY: c.g.H * 0.56 + 2 }} />,
};

/* ---------- 42 算衡：工程圖式尺規作圖＋標題欄 ---------- */

function construction(c: Ctx, ox: number, oy: number, s: number) {
  const phi = (1 + Math.sqrt(5)) / 2;
  const items = [];
  let x = ox;
  let y = oy;
  let w = s * phi;
  let h = s;
  items.push(<rect key="gr" x={x} y={y} width={w} height={h} />);
  let dir = 0;
  let arc = '';
  for (let i = 0; i < 7; i++) {
    const q = Math.min(w, h);
    let sx = x, sy = y;
    if (dir === 0) { sx = x; sy = y; arc += `M${x},${y + q} A${q},${q} 0 0 1 ${x + q},${y}`; x += q; w -= q; }
    else if (dir === 1) { sx = x + w - q; sy = y; arc += `M${x + w - q},${y} A${q},${q} 0 0 1 ${x + w},${y + q}`; y += q; h -= q; }
    else if (dir === 2) { sx = x + w - q; sy = y + h - q; arc += `M${x + w},${y + h - q} A${q},${q} 0 0 1 ${x + w - q},${y + h}`; w -= q; }
    else { sx = x; sy = y + h - q; arc += `M${x + q},${y + h} A${q},${q} 0 0 1 ${x},${y + h - q}`; h -= q; }
    items.push(<rect key={'sq' + i} x={sx} y={sy} width={q} height={q} strokeWidth={0.15} />);
    dir = (dir + 1) % 4;
  }
  items.push(<path key="spiral" d={arc} stroke={c.p.accent} strokeWidth={0.45} />);
  const cr = s * 0.42;
  const ccx = ox + s * phi * 0.3;
  const ccy = oy + s + cr + 16;
  items.push(<circle key="c" cx={ccx} cy={ccy} r={cr} />);
  items.push(<circle key="c0" cx={ccx} cy={ccy} r={0.6} fill={c.p.ink} />);
  const tx = ccx + cr * 2.2;
  const d = Math.hypot(tx - ccx, 0);
  const ang = Math.acos(cr / d);
  for (const sg of [1, -1]) {
    const px = ccx + cr * Math.cos(ang);
    const py = ccy + sg * cr * Math.sin(ang);
    items.push(<line key={'tan' + sg} x1={tx} y1={ccy} x2={px - (tx - px) * 0.3} y2={py - (ccy - py) * 0.3} strokeWidth={0.2} />);
    items.push(<line key={'rad' + sg} x1={ccx} y1={ccy} x2={px} y2={py} strokeWidth={0.12} strokeDasharray="1 0.6" />);
  }
  items.push(<line key="axis" x1={ccx - cr - 6} x2={tx + 6} y1={ccy} y2={ccy} strokeWidth={0.12} strokeDasharray="4 1 0.6 1" />);
  const dim = (x1: number, y1: number, x2: number, y2: number, label: string, key: string, off: number) => (
    <g key={key} strokeWidth={0.15}>
      <line x1={x1} y1={y1 - off} x2={x2} y2={y2 - off} markerStart={`url(#${c.uid}ar)`} markerEnd={`url(#${c.uid}ar)`} />
      <line x1={x1} y1={y1 - 1} x2={x1} y2={y1 - off - 2} />
      <line x1={x2} y1={y2 - 1} x2={x2} y2={y2 - off - 2} />
      <text x={(x1 + x2) / 2} y={y1 - off - 1.2} fontSize={2.6} textAnchor="middle" fill={c.p.ink} stroke="none" fontFamily={FONT.mono}>{label}</text>
    </g>
  );
  items.push(dim(ox, oy, ox + s * phi, oy, `${(s * phi).toFixed(1)}  (= φ·${s})`, 'd1', 6));
  items.push(dim(ox, oy, ox + s, oy, `${s}`, 'd2', 12));
  items.push(<text key="r" x={ccx + 2} y={ccy - cr * 0.5} fontSize={2.6} fill={c.p.ink} stroke="none" fontFamily={FONT.mono}>R {cr.toFixed(1)}</text>);
  items.push(<text key="phi" x={ox + s * phi - 2} y={oy + s + 4} fontSize={2.6} textAnchor="end" fill={c.p.accent} stroke="none" fontFamily={FONT.mono}>φ = (1 + √5) / 2 ≈ 1.618</text>);
  return items;
}

export const suanheng: MasterDef = {
  id: 'pcm-suanheng', no: 42, zh: '算衡', en: 'Algorithm', series: 'science',
  pal: { paper: '#f4f1e8', ink: '#1b2a3a', accent: '#c23b22', mute: '#8fa3b5' },
  refs: ['D04', 'D17', 'W13'],
  base: (c) => {
    const { W, H, x } = c.g;
    return (
      <>
        <rect x={x.front + 8} y={8} width={W - 16} height={H - 16} fill="none" stroke={c.p.ink} strokeWidth={0.5} />
        <rect x={x.back + 8} y={8} width={W - 16} height={H - 16} fill="none" stroke={c.p.ink} strokeWidth={0.5} />
      </>
    );
  },
  deco: (c) => {
    const { H, S, x } = c.g;
    return (
      <>
        <marker id={c.uid + 'ar'} viewBox="0 0 6 6" refX="3" refY="3" markerWidth="2.4" markerHeight="2.4" orient="auto-start-reverse"><path d="M0,0 L6,3 L0,6 Z" fill={c.p.ink} /></marker>
        <g fill="none" stroke={c.p.ink} strokeWidth={0.25}>{construction(c, x.front + 22, 36, 74)}</g>
        <g fill="none" stroke={c.p.mute} strokeWidth={0.2}>{construction(c, x.back + 20, H * 0.56, 40)}</g>
        <g stroke={c.p.ink} strokeWidth={0.15}>
          <line x1={x.spine + S / 2} x2={x.spine + S / 2} y1={H * 0.6} y2={H - 30} markerStart={`url(#${c.uid}ar)`} markerEnd={`url(#${c.uid}ar)`} />
          <text x={x.spine + S / 2 + 1.2} y={H * 0.78} fontSize={2.4} fill={c.p.ink} stroke="none" fontFamily={FONT.mono} transform={`rotate(-90 ${x.spine + S / 2 + 1.2} ${H * 0.78})`}>{Math.round(c.g.H)} mm</text>
        </g>
      </>
    );
  },
  front: (c) => {
    const { W, H } = c.g;
    const bw = W * 0.7;
    const bx = W - 8 - bw;
    const by = H - 8 - 48;
    const cell = { border: `0.25mm solid ${c.p.ink}` };
    return (
      <>
        <B x={bx} y={by} w={bw} h={48} style={{ ...cell, borderWidth: '0.5mm', background: c.p.paper }} />
        <B x={bx} y={by} w={bw} h={30} style={cell} />
        <Deco name="titleLabel" x={bx + 2} y={by + 1.2} size={5.5} font="mono" color={c.p.mute}>{zh(c.t, 'TITLE 書名', 'TITLE 书名')}</Deco>
        <Fit x={bx + 2} y={by + 5} w={bw - 4} h={24} max={18} min={8} lines={4} font="sans" weight={700} color={c.p.ink} lh={1.12} field="title"><TitleText c={c} /></Fit>
        <B x={bx} y={by + 30} w={bw * 0.6} h={9} style={cell} />
        <Deco name="authorLabel" x={bx + 2} y={by + 30.6} size={5} font="mono" color={c.p.mute}>AUTHOR</Deco>
        <Fit x={bx + 2} y={by + 33.4} w={bw * 0.6 - 4} h={5} max={7.5} min={4.5} lines={1} font="sans" color={c.p.ink} field="authors"><AuthorText c={c} /></Fit>
        <B x={bx + bw * 0.6} y={by + 30} w={bw * 0.4} h={9} style={cell} />
        <Deco name="scaleLabel" x={bx + bw * 0.6 + 2} y={by + 30.6} size={5} font="mono" color={c.p.mute}>SCALE</Deco>
        <Deco name="scale" x={bx + bw * 0.6 + 2} y={by + 33.4} size={7} font="mono" color={c.p.ink}>1 : 1</Deco>
        <B x={bx} y={by + 39} w={bw * 0.6} h={9} style={cell} />
        <Deco name="pressLabel" x={bx + 2} y={by + 39.6} size={5} font="mono" color={c.p.mute}>PUBLISHER</Deco>
        {c.t.publisher && <Fit field="publisher" x={bx + 2} y={by + 41.9} w={bw * 0.6 - 4} h={3.3} max={6.5} min={4.5} lines={1} font="sans" color={c.p.ink}>{c.t.publisher}</Fit>}
        {c.t.publisherEn && <Fit field="publisherEn" x={bx + 2} y={by + 45.1} w={bw * 0.6 - 4} h={2.5} max={4.6} min={3.5} lines={1} font="sans" color={c.p.ink}>{c.t.publisherEn}</Fit>}
        <B x={bx + bw * 0.6} y={by + 39} w={bw * 0.4} h={9} style={cell} />
        <Deco name="sheetLabel" x={bx + bw * 0.6 + 2} y={by + 39.6} size={5} font="mono" color={c.p.mute}>SHEET</Deco>
        <Deco name="sheet" x={bx + bw * 0.6 + 2} y={by + 42.4} size={7} font="mono" color={c.p.ink}>{String(c.vol + 1).padStart(2, '0')} / {String(c.vols).padStart(2, '0')}</Deco>
        <Logo x={14} y={by + 41} s={7} color={c.p.ink} />
        <Pinyin c={c} x={14} y={by - 27} w={W - 28} h={10} font="sans" color={c.p.mute} place="end" max={5.5} />
        <Fit x={14} y={by - 16} w={W - 28} h={12} max={8.5} min={6} lines={2} font="sans" color={c.p.ink} lh={1.4} field="subtitle">{c.t.subtitle}</Fit>
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 16, w: c.g.W - 32, y: 18, font: 'sans', size: 7.6 }} />,
  spine: (c) => <StdSpine c={c} o={{ font: 'sans', weight: 700, bottom: c.g.H * 0.56, authors: false, volY: c.g.H * 0.56 + 4 }} />,
};

/* ---------- 43 前沿：對角切割＋粒子軌跡 ---------- */

function tracks(c: Ctx, cx: number, cy: number, seed: number, n: number) {
  const r = rng(seed);
  const out = [];
  for (let i = 0; i < n; i++) {
    const a0 = r() * Math.PI * 2;
    const R0 = 20 + r() * 90;
    const turns = 0.6 + r() * 2.2;
    const sgn = r() < 0.5 ? 1 : -1;
    let d = `M${cx},${cy}`;
    const steps = 80;
    let px = cx;
    let py = cy;
    let ang = a0;
    for (let s = 1; s <= steps; s++) {
      const t = s / steps;
      const rad = R0 * Math.pow(1 - t, 1.4) + 1.5;
      ang += sgn * ((turns * Math.PI * 2) / steps) * (0.4 + t);
      px += (Math.cos(ang) * rad) / 10;
      py += (Math.sin(ang) * rad) / 10;
      d += ` L${px.toFixed(2)},${py.toFixed(2)}`;
    }
    out.push(<path key={i} d={d} fill="none" stroke={i % 5 === 0 ? c.p.accent : '#c9d3e8'} strokeWidth={i % 5 === 0 ? 0.35 : 0.15} opacity={0.9} />);
  }
  return out;
}

export const qianyan: MasterDef = {
  id: 'pcm-qianyan', no: 43, zh: '前沿', en: 'Frontier', series: 'science',
  pal: { paper: '#f3f2ee', ink: '#171717', accent: '#4d8dff', mute: '#0f1a2e' },
  refs: ['W14', 'D13', 'D04'],
  base: (c) => {
    const { W, H, b, x } = c.g;
    const top = H * 0.12;
    const fr = rect(c, 'front');
    const bk = rect(c, 'back');
    return (
      <path
        d={`M${bk.x},${-b} H${fr.x + fr.w} V${H * 0.88} L${x.front + W},${H * 0.88} L${x.front},${top} L${x.spine},${top} L${x.back},${H * 0.88} L${bk.x},${H * 0.88} Z`}
        fill={c.p.mute}
      />
    );
  },
  deco: (c) => {
    const { W, H, x } = c.g;
    const id = c.uid + 'qy';
    return (
      <>
        <clipPath id={id}><path d={`M${x.front},${-c.g.b} H${x.front + W + c.g.b} V${H * 0.88} L${x.front},${H * 0.12} Z`} /></clipPath>
        <g clipPath={`url(#${id})`}>{tracks(c, x.front + W * 0.66, H * 0.3, 43, 46)}</g>
      </>
    );
  },
  front: (c) => {
    const { W, H } = c.g;
    return (
      <>
        <Fit x={14} y={H * 0.56} w={W * 0.62} h={H * 0.22} max={28} min={11} lines={4} font="sans" weight={700} color={c.p.ink} lh={1.12} place="end" field="title"><TitleText c={c} /></Fit>
        <Fit x={14} y={H * 0.79} w={W * 0.62} h={11} max={8.5} min={6} lines={2} font="sans" color={c.p.ink} lh={1.4} field="subtitle">{c.t.subtitle}</Fit>
        <Pinyin c={c} x={14} y={H * 0.79 + 12} w={W * 0.62} h={7} font="sans" color={c.p.ink} max={5.5} />
        <Fit x={14} y={H - 24} w={W * 0.62} h={8} max={8.5} min={6} lines={2} font="sans" weight={600} color={c.p.ink} place="end" field="authors"><AuthorText c={c} /></Fit>
        <Press c={c} x={W - 42} y={H - 27} w={32} s={6} layout="col" color={c.p.ink} size={5.6} font="sans" />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 18, w: c.g.W * 0.56, y: c.g.H * 0.5, font: 'sans', size: 7.4, head: false, code: 'br', foot: { x: 18, w: c.g.W - 36 } }} />,
  spine: (c) => <StdSpine c={c} o={{ font: 'sans', weight: 700, top: c.g.H * 0.12 + 8, bottom: c.g.H * 0.62, authors: false }} />,
};
