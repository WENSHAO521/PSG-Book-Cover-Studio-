import { authorLine, B, Fit, Logo, rect, rng, StdBack, StdSpine, Txt } from '../kit';
import type { Ctx, MasterDef } from '../types';

/* ---------- 09 經世：12 欄可見網格＋制度方塊 ---------- */

function grid12(c: Ctx, x0: number, w: number) {
  const { H } = c.g;
  const m = 12;
  const cw = (w - 2 * m) / 12;
  const rh = (H - 2 * m) / 16;
  const out = [];
  for (let i = 0; i <= 12; i++) out.push(<line key={'v' + i} x1={x0 + m + i * cw} x2={x0 + m + i * cw} y1={m} y2={H - m} stroke={c.p.mute} strokeWidth={0.12} />);
  for (let j = 0; j <= 16; j++) out.push(<line key={'h' + j} x1={x0 + m} x2={x0 + w - m} y1={m + j * rh} y2={m + j * rh} stroke={c.p.mute} strokeWidth={0.12} />);
  return { out, cw, rh, m };
}

const BLOCKS: [number, number, number, number, 'ink' | 'accent'][] = [
  [7, 8, 2, 2, 'ink'], [9, 8, 1, 1, 'accent'], [9, 9, 3, 1, 'ink'], [6, 10, 3, 2, 'accent'], [9, 11, 2, 3, 'ink'], [7, 12, 2, 1, 'ink'], [11, 12, 1, 2, 'accent'], [4, 13, 3, 1, 'ink'], [7, 14, 1, 1, 'accent'],
];

export const jingshi: MasterDef = {
  id: 'pcm-jingshi', no: 9, zh: '經世', en: 'Statecraft', series: 'governance',
  pal: { paper: '#eeece6', ink: '#1c2430', accent: '#b33a2b', mute: '#bdb7aa' },
  refs: ['D09', 'W03', 'D03'],
  base: (c) => {
    const { W, H, S, x } = c.g;
    const f = grid12(c, x.front, W);
    const bk = grid12(c, x.back, W);
    const rh = (H - 24) / 16;
    return (
      <>
        {f.out}
        {bk.out}
        {Array.from({ length: 17 }, (_, j) => <line key={j} x1={x.spine} x2={x.spine + S} y1={12 + j * rh} y2={12 + j * rh} stroke={c.p.mute} strokeWidth={0.12} />)}
        {BLOCKS.map(([i, j, w, h, col], k) => <rect key={k} x={x.front + f.m + i * f.cw} y={f.m + j * f.rh} width={w * f.cw} height={h * f.rh} fill={c.p[col]} />)}
        {BLOCKS.slice(0, 4).map(([i, j, w, h, col], k) => <rect key={'b' + k} x={x.back + bk.m + (11 - i - w + 1) * bk.cw} y={bk.m + (j + 4) * bk.rh} width={w * bk.cw} height={h * bk.rh} fill={c.p[col]} opacity={0.35} />)}
      </>
    );
  },
  front: (c) => {
    const { W, H } = c.g;
    const cw = (W - 24) / 12;
    const rh = (H - 24) / 16;
    return (
      <>
        <Fit x={12 + 1.5} y={12 + 1.5} w={6 * cw - 3} h={3 * rh - 2} max={28} min={12} lines={3} font="sans" weight={900} color={c.p.ink} lh={1.12} field="title">{c.t.title}</Fit>
        <Fit x={12 + 1.5} y={12 + 3 * rh + 1} w={6 * cw - 3} h={rh * 1 - 1} max={8.5} min={6} lines={2} font="sans" color={c.p.ink} lh={1.35}>{c.t.subtitle}</Fit>
        <Fit x={12 + 1.5} y={12 + 15 * rh + 1.5} w={7 * cw} h={rh - 2} max={8.5} min={6} lines={1} font="sans" weight={600} color={c.p.ink}>{authorLine(c.t)}</Fit>
        <Logo x={W - 12 - cw + (cw - 6) / 2} y={12 + 15 * rh + (rh - 6) / 2} s={6} color={c.p.ink} />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 12 + 1.5, w: (c.g.W - 24) / 2 - 3, y: 12 + 1.5, font: 'sans', size: 7.8, logo: false }} />,
  spine: (c) => <StdSpine c={c} o={{ font: 'sans', weight: 900 }} />,
};

/* ---------- 10 治道：資訊帶＋公共建築線稿 ---------- */

function civic(c: Ctx, x0: number, w: number, ground: number, scale: number) {
  const col = c.p.mute;
  const r = rng(Math.round(x0 * 7) + 3);
  const items = [];
  // 天際線
  let xx = x0;
  while (xx < x0 + w) {
    const bw = (6 + r() * 12) * scale;
    const bh = (14 + r() * 38) * scale;
    items.push(<rect key={'s' + xx} x={xx} y={ground - bh} width={bw} height={bh} />);
    for (let k = 1; k < bh / (5 * scale); k++) items.push(<line key={'w' + xx + k} x1={xx + 1.5 * scale} x2={xx + bw - 1.5 * scale} y1={ground - k * 5 * scale} y2={ground - k * 5 * scale} strokeWidth={0.08} />);
    xx += bw + (1 + r() * 4) * scale;
  }
  return <g fill="none" stroke={col} strokeWidth={0.18}>{items}</g>;
}

function capitol(cx: number, ground: number, s: number, col: string, paper: string) {
  const cols = 10;
  const w = 90 * s;
  const l = cx - w / 2;
  const colH = 34 * s;
  const items = [];
  items.push(<rect key="plinth" x={l - 4 * s} y={ground - 6 * s} width={w + 8 * s} height={6 * s} />);
  for (let i = 0; i < 3; i++) items.push(<line key={'st' + i} x1={l - 4 * s - i * 3 * s} x2={l + w + 4 * s + i * 3 * s} y1={ground - i * 2 * s} y2={ground - i * 2 * s} />);
  for (let i = 0; i <= cols; i++) {
    const xi = l + (w / cols) * i;
    items.push(<line key={'c' + i} x1={xi} x2={xi} y1={ground - 6 * s} y2={ground - 6 * s - colH} />);
    items.push(<line key={'c2' + i} x1={xi + 1.2 * s} x2={xi + 1.2 * s} y1={ground - 6 * s} y2={ground - 6 * s - colH} />);
  }
  const top = ground - 6 * s - colH;
  items.push(<rect key="ent" x={l - 2 * s} y={top - 6 * s} width={w + 4 * s} height={6 * s} />);
  items.push(<path key="ped" d={`M${l - 2 * s},${top - 6 * s} L${cx},${top - 22 * s} L${l + w + 2 * s},${top - 6 * s}`} />);
  const dt = top - 24 * s;
  items.push(<rect key="drum" x={cx - 18 * s} y={dt - 14 * s} width={36 * s} height={14 * s} fill={paper} />);
  for (let i = 0; i <= 8; i++) items.push(<line key={'d' + i} x1={cx - 18 * s + i * 4.5 * s} x2={cx - 18 * s + i * 4.5 * s} y1={dt - 14 * s} y2={dt} />);
  items.push(<path key="dome" d={`M${cx - 20 * s},${dt - 14 * s} A${20 * s},${18 * s} 0 0 1 ${cx + 20 * s},${dt - 14 * s} Z`} fill={paper} />);
  items.push(<path key="ribs" d={`M${cx},${dt - 32 * s} Q${cx - 9 * s},${dt - 28 * s} ${cx - 12 * s},${dt - 14 * s} M${cx},${dt - 32 * s} Q${cx + 9 * s},${dt - 28 * s} ${cx + 12 * s},${dt - 14 * s} M${cx},${dt - 32 * s} V${dt - 14 * s}`} />);
  items.push(<rect key="lantern" x={cx - 2.5 * s} y={dt - 40 * s} width={5 * s} height={8 * s} fill={paper} />);
  return <g fill="none" stroke={col} strokeWidth={0.25}>{items}</g>;
}

export const zhidao: MasterDef = {
  id: 'pcm-zhidao', no: 10, zh: '治道', en: 'Governance', series: 'governance',
  pal: { paper: '#f1efe9', ink: '#1b2a3a', accent: '#efe6cf', mute: '#7d8995' },
  refs: ['W03', 'D15', 'E10'],
  base: (c) => {
    const a = rect(c, 'all');
    return <rect x={a.x} y={a.y} width={a.w} height={c.g.b + c.g.H * 0.3} fill={c.p.ink} />;
  },
  deco: (c) => {
    const { W, H, x } = c.g;
    const g = H * 0.93;
    return (
      <>
        <line x1={-c.g.b} x2={c.g.total + c.g.b} y1={g} y2={g} stroke={c.p.mute} strokeWidth={0.3} />
        {civic(c, x.back + 4, W * 2 + c.g.S - 8, g, 0.7)}
        <rect x={x.front + W * 0.06} y={H * 0.42} width={W * 0.88} height={g - H * 0.42} fill={c.p.paper} />
        {capitol(x.front + W / 2, g, 1.45, c.p.ink, c.p.paper)}
      </>
    );
  },
  front: (c) => {
    const { W, H } = c.g;
    return (
      <>
        <Txt x={16} y={12} size={7} font="sans" tracking={0.4} color={c.p.accent}>{c.t.series}</Txt>
        <Fit x={16} y={20} w={W - 32} h={H * 0.3 - 36} max={30} min={13} lines={2} font="sans" weight={700} color={c.p.accent} lh={1.15} place="end" field="title">{c.t.title}</Fit>
        <Fit x={16} y={H * 0.3 - 14} w={W - 32} h={10} max={9} min={6.5} lines={2} font="sans" color={c.p.accent} lh={1.4}>{c.t.subtitle}</Fit>
        <Fit x={16} y={H * 0.3 + 5} w={W - 32} h={7} max={9.5} min={6.5} lines={1} font="sans" weight={600} color={c.p.ink}>{authorLine(c.t)}</Fit>
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 20, w: c.g.W - 40, y: c.g.H * 0.36, font: 'sans', size: 8, logo: false }} />,
  spine: (c) => <StdSpine c={c} o={{ font: 'sans', top: c.g.H * 0.3 + 8, bottom: c.g.H * 0.72, authors: false, logoColor: c.p.ink }} />,
  flapF: (c) => (
    <B x={11} y={c.g.H * 0.34} w={c.g.F - 22} className="cm-blurb" style={{ fontSize: '7.6pt', lineHeight: 1.7 }}>
      <p className="cm-head">作者簡介</p>
      {c.t.bios.map((b) => <p key={b.name}><b>{b.name}</b>{'\u3000'}{b.bio}</p>)}
    </B>
  ),
};

/* ---------- 11 衡策：38% 縱切＋幾何天平 ---------- */

export const hengce: MasterDef = {
  id: 'pcm-hengce', no: 11, zh: '衡策', en: 'Policy Balance', series: 'governance',
  pal: { paper: '#efe8dc', ink: '#4a1f24', accent: '#c9a45c', mute: '#d9cdb8' },
  refs: ['D03', 'W06', 'D13'],
  base: (c) => {
    const { W, x } = c.g;
    const a = rect(c, 'all');
    return <rect x={x.back + W * 0.62} y={a.y} width={W * 0.38 * 2 + c.g.S} height={a.h} fill={c.p.ink} />;
  },
  deco: (c) => {
    const { W, H, x } = c.g;
    const px = x.front + W * 0.38 + (W * 0.62) / 2;
    const py = H * 0.4;
    const L = W * 0.25;
    const a = (-6 * Math.PI) / 180;
    const ax = px - L * Math.cos(a);
    const ay = py - L * Math.sin(a);
    const bx = px + L * Math.cos(a);
    const by = py + L * Math.sin(a);
    return (
      <g stroke={c.p.ink} strokeWidth={0.5} fill="none">
        <line x1={px} x2={px} y1={py} y2={H * 0.74} />
        <path d={`M${px - 14},${H * 0.74} L${px + 14},${H * 0.74} L${px},${H * 0.68} Z`} fill={c.p.ink} />
        <line x1={ax} y1={ay} x2={bx} y2={by} strokeWidth={0.9} />
        <circle cx={px} cy={py} r={1.6} fill={c.p.paper} />
        <line x1={ax} x2={ax} y1={ay} y2={ay + 30} strokeWidth={0.25} />
        <line x1={bx} x2={bx} y1={by} y2={by + 22} strokeWidth={0.25} />
        <circle cx={ax} cy={ay + 30 + 13} r={13} fill={c.p.ink} stroke="none" />
        <circle cx={bx} cy={by + 22 + 7} r={7} fill="none" strokeWidth={0.9} stroke={c.p.accent} />
      </g>
    );
  },
  front: (c) => {
    const { W, H } = c.g;
    const lw = W * 0.38;
    return (
      <>
        <Txt x={10} y={14} w={lw - 18} size={7} font="sans" tracking={0.3} color={c.p.accent}>{c.t.series}</Txt>
        <Fit x={10} y={H * 0.4} w={lw - 16} h={H * 0.34} max={26} min={11} lines={5} font="sans" weight={700} color={c.p.paper} lh={1.15} place="end" field="title">{c.t.title}</Fit>
        <Fit x={10} y={H * 0.76} w={lw - 16} h={22} max={8} min={6} lines={4} font="sans" color={c.p.mute} lh={1.4}>{c.t.subtitle}</Fit>
        <Fit x={10} y={H - 20} w={lw - 16} h={8} max={8} min={5.5} lines={2} font="sans" weight={600} color={c.p.accent}>{authorLine(c.t, 3)}</Fit>
        <Logo x={W - 20} y={H - 20} s={7} color={c.p.ink} />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 16, w: c.g.W * 0.62 - 26, font: 'sans', size: 7.8, code: 'bl', logo: false }} />,
  spine: (c) => <StdSpine c={c} o={{ font: 'sans', color: c.p.paper, logoColor: c.p.paper, red: false }} />,
};

/* ---------- 12 鼎新：遞增旋轉的方塊 ---------- */

export const dingxin: MasterDef = {
  id: 'pcm-dingxin', no: 12, zh: '鼎新', en: 'Transformation', series: 'governance',
  pal: { paper: '#f3f0ea', ink: '#121212', accent: '#1f5fbf', mute: '#c7d3e6' },
  refs: ['D03', 'W13', 'D04'],
  deco: (c) => {
    const { W, H, S, x } = c.g;
    // 起點在封底右上，經書脊下段進入封面左下，再往封面右上展開
    const pts: [number, number][] = [
      [x.back + W * 0.55, H * 0.2], [x.back + W * 0.8, H * 0.45], [x.spine + S / 2, H * 0.72],
      [x.front + W * 0.16, H * 0.74], [x.front + W * 0.36, H * 0.54], [x.front + W * 0.62, H * 0.3], [x.front + W * 0.86, H * 0.08],
    ];
    const n = 15;
    const items = [];
    for (let i = 0; i < n; i++) {
      const t = (i / (n - 1)) * (pts.length - 1);
      const k = Math.min(pts.length - 2, Math.floor(t));
      const f = t - k;
      const px = pts[k]![0] + (pts[k + 1]![0] - pts[k]![0]) * f;
      const py = pts[k]![1] + (pts[k + 1]![1] - pts[k]![1]) * f;
      const s = 3 + Math.pow(i / (n - 1), 1.9) * 62;
      const fill = i % 3 === 2 ? c.p.accent : i % 3 === 1 ? c.p.mute : 'none';
      items.push(<rect key={i} x={px - s / 2} y={py - s / 2} width={s} height={s} transform={`rotate(${i * 4} ${px} ${py})`} fill={fill} stroke={c.p.ink} strokeWidth={0.3} fillOpacity={0.9} />);
    }
    return <g>{items}</g>;
  },
  front: (c) => {
    const { W, H } = c.g;
    return (
      <>
        <Fit x={W * 0.35} y={H * 0.62} w={W * 0.65 - 14} h={H * 0.22} max={30} min={12} lines={3} font="sans" weight={800} color={c.p.ink} lh={1.12} align="right" place="end" field="title">{c.t.title}</Fit>
        <Fit x={W * 0.3} y={H * 0.85} w={W * 0.7 - 14} h={10} max={8.5} min={6} lines={2} font="sans" color={c.p.ink} align="right" lh={1.35}>{c.t.subtitle}</Fit>
        <Fit x={W * 0.3} y={H - 17} w={W * 0.7 - 14} h={6} max={8.5} min={6} lines={1} font="sans" weight={600} color={c.p.accent} align="right">{authorLine(c.t)}</Fit>
        <Logo x={14} y={H - 21} s={7} color={c.p.ink} />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 18, w: c.g.W * 0.5, y: c.g.H * 0.48, font: 'sans', size: 7.6, head: false, logo: false }} />,
  spine: (c) => <StdSpine c={c} o={{ font: 'sans', weight: 800, bottom: c.g.H * 0.55 }} />,
};

/* ---------- 13 宏規：規劃圖＋實色模組 ---------- */

function planMap(c: Ctx) {
  const { H, b, total } = c.g;
  const items = [];
  const centers: [number, number, number][] = [
    [c.g.x.front + c.g.W * 0.3, H * 0.62, 1], [c.g.x.back + c.g.W * 0.35, H * 0.35, 2], [c.g.x.spine, H * 0.85, 3], [c.g.x.front + c.g.W * 0.9, H * 0.2, 4],
  ];
  for (const [cx, cy, seed] of centers) {
    const r = rng(seed * 97);
    const ph = [r() * 6, r() * 6, r() * 6];
    for (let k = 1; k <= 14; k++) {
      const R = k * 6.5;
      let d = '';
      for (let i = 0; i <= 72; i++) {
        const a = (i / 72) * Math.PI * 2;
        const rr = R * (1 + 0.12 * Math.sin(3 * a + ph[0]!) + 0.07 * Math.sin(5 * a + ph[1]!) + 0.05 * Math.sin(2 * a + ph[2]! + k * 0.2));
        d += (i ? 'L' : 'M') + (cx + rr * Math.cos(a)).toFixed(2) + ',' + (cy + rr * 0.8 * Math.sin(a)).toFixed(2);
      }
      items.push(<path key={seed + '-' + k} d={d} fill="none" stroke={c.p.mute} strokeWidth={k % 5 === 0 ? 0.3 : 0.12} />);
    }
  }
  const roads = [
    `M${-b},${H * 0.55} C${total * 0.2},${H * 0.45} ${total * 0.35},${H * 0.8} ${total * 0.55},${H * 0.7} S${total * 0.85},${H * 0.4} ${total + b},${H * 0.5}`,
    `M${total * 0.62},${-b} L${total * 0.58},${H * 0.4} L${total * 0.66},${H + b}`,
    `M${total * 0.25},${-b} C${total * 0.3},${H * 0.3} ${total * 0.2},${H * 0.6} ${total * 0.28},${H + b}`,
  ];
  roads.forEach((d, i) => {
    items.push(<path key={'r' + i} d={d} fill="none" stroke={c.p.paper} strokeWidth={2.4} />);
    items.push(<path key={'rr' + i} d={d} fill="none" stroke={c.p.ink} strokeWidth={0.25} />);
  });
  const fx = c.g.x.front;
  items.push(
    <g key="scale" stroke={c.p.ink} strokeWidth={0.25} fill={c.p.ink}>
      {[0, 1, 2, 3, 4].map((i) => <rect key={i} x={fx + 14 + i * 8} y={H - 30} width={8} height={1.4} fill={i % 2 ? c.p.paper : c.p.ink} />)}
      <text x={fx + 14} y={H - 32} fontSize={2.3} stroke="none" fontFamily="'IBM Plex Mono', monospace">0{'\u3000'}{'\u3000'}{'\u3000'}{'\u3000'}{'\u3000'}{'\u3000'}{'\u3000'}{'\u3000'} 2 km</text>
      <path d={`M${fx + 66},${H - 26} l3,-9 l3,9 l-3,-2.5 z`} />
      <text x={fx + 69} y={H - 37} fontSize={2.6} stroke="none" textAnchor="middle" fontFamily="'IBM Plex Mono', monospace">N</text>
    </g>,
  );
  return items;
}

export const honggui: MasterDef = {
  id: 'pcm-honggui', no: 13, zh: '宏規', en: 'Grand Design', series: 'governance',
  pal: { paper: '#e9ede6', ink: '#20302a', accent: '#2b4c3f', mute: '#8fa89a' },
  refs: ['D09', 'D13', 'E10'],
  base: (c) => <rect x={c.g.x.spine + 3} y={-c.g.b} width={c.g.S - 6} height={c.g.H + 2 * c.g.b} fill={c.p.accent} />,
  deco: (c) => <g>{planMap(c)}</g>,
  front: (c) => {
    const { W } = c.g;
    return (
      <B x={W * 0.38} y={22} w={W * 0.62 - 12} style={{ background: c.p.accent, padding: '6mm 6mm 7mm' }}>
        <div style={{ position: 'relative', height: '0' }} />
        <Txt x={0} y={0} size={6.8} font="sans" tracking={0.3} color={c.p.mute} style={{ position: 'relative' }}>{c.t.series}</Txt>
        <Fit x={0} y={0} w={W * 0.62 - 24} max={22} min={11} lines={3} font="sans" weight={700} color="#f2f4ef" lh={1.18} field="title" style={{ position: 'relative', marginTop: '3mm' }}>{c.t.title}</Fit>
        <Txt x={0} y={0} size={8} font="sans" color="#d6dfd8" lh={1.45} style={{ position: 'relative', marginTop: '3mm' }}>{c.t.subtitle}</Txt>
        <Txt x={0} y={0} size={8.5} font="sans" weight={600} color="#f2f4ef" style={{ position: 'relative', marginTop: '5mm' }}>{authorLine(c.t)}</Txt>
      </B>
    );
  },
  back: (c) => (
    <>
      <B x={16} y={22} w={c.g.W * 0.62} style={{ background: c.p.accent, padding: '6mm', color: '#eef2ec', fontSize: '7.8pt', lineHeight: 1.7 }} className="cm-blurb">
        <p className="cm-head">內容提要</p>
        {c.t.abstract.map((p, i) => <p key={i}>{p}</p>)}
      </B>
      <StdBack c={{ ...c, t: { ...c.t, abstract: [] } }} o={{ head: false, logo: false }} />
    </>
  ),
  spine: (c) => <StdSpine c={c} o={{ font: 'sans', color: '#f2f4ef', logoColor: '#f2f4ef', red: false }} />,
};

/* ---------- 14 守正：四條全寬細線 ---------- */

const LINES14 = [0.2, 0.42, 0.64, 0.82];
export const shouzheng: MasterDef = {
  id: 'pcm-shouzheng', no: 14, zh: '守正', en: 'Principles', series: 'governance',
  pal: { paper: '#1b2440', ink: '#eef0f3', accent: '#c8a964', mute: '#8d97ad' },
  refs: ['D11', 'W01', 'D05'],
  base: (c) => (
    <>
      {LINES14.map((k) => <line key={k} x1={-c.g.b} x2={c.g.total + c.g.b} y1={c.g.H * k} y2={c.g.H * k} stroke={c.p.accent} strokeWidth={0.3} />)}
    </>
  ),
  front: (c) => {
    const { W, H } = c.g;
    const y0 = H * 0.42;
    const y1 = H * 0.64;
    return (
      <>
        <Fit x={18} y={y0 + 4} w={W - 36} h={(y1 - y0) * 0.66} max={24} min={11} lines={3} weight={600} color={c.p.ink} lh={1.2} place="center" field="title">{c.t.title}</Fit>
        <Fit x={18} y={y0 + 4 + (y1 - y0) * 0.66} w={W - 36} h={(y1 - y0) * 0.34 - 6} max={10} min={7} lines={2} color={c.p.mute} lh={1.4}>{c.t.subtitle}</Fit>
        <Fit x={18} y={H * 0.82 + 6} w={W - 36} h={7} max={9} min={6.5} lines={1} color={c.p.ink} tracking={0.1}>{authorLine(c.t)}</Fit>
        <Logo x={18} y={H - 18} s={6} color={c.p.accent} red={false} />
        <Txt x={27} y={H - 16.5} size={7} color={c.p.accent} tracking={0.3}>{c.t.publisher}</Txt>
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 20, w: c.g.W - 40, y: c.g.H * 0.42 + 5, color: c.p.ink, head: false, size: 7.8, logo: false }} />,
  spine: (c) => <StdSpine c={c} o={{ color: c.p.ink, top: c.g.H * 0.2 + 5, bottom: c.g.H * 0.64 - 4, logoColor: c.p.accent, red: false, volY: c.g.H * 0.64 + 6 }} />,
};

/* ---------- 15 鴻策：四段模組＋箭頭 ---------- */

const BANDS15 = [0.2, 0.35, 0.15, 0.2, 0.1];
export const hongce: MasterDef = {
  id: 'pcm-hongce', no: 15, zh: '鴻策', en: 'Strategy', series: 'governance',
  pal: { paper: '#e6e1d6', ink: '#141414', accent: '#c4552e', mute: '#213b5c' },
  refs: ['W03', 'D04', 'W13'],
  base: (c) => {
    const { H, b, total } = c.g;
    const fills = [c.p.paper, c.p.mute, c.p.accent, '#d6cfbf', c.p.ink];
    let y = 0;
    return (
      <>
        {BANDS15.map((k, i) => {
          const top = i === 0 ? -b : y;
          const h = k * H + (i === 0 || i === 4 ? b : 0);
          y += k * H;
          return <rect key={i} x={-b} y={top} width={total + 2 * b} height={h} fill={fills[i]} />;
        })}
      </>
    );
  },
  deco: (c) => {
    const { H, x, W } = c.g;
    const arrows = [];
    const marks = [0.2, 0.55, 0.7, 0.9];
    for (const fx of [x.front, x.back]) {
      for (let i = 0; i < marks.length; i++) {
        const y = H * marks[i]!;
        const ax = fx + W * (0.2 + 0.18 * i);
        arrows.push(
          <g key={fx + '-' + i} stroke={i === 1 ? c.p.paper : c.p.ink} strokeWidth={0.4} fill="none">
            <line x1={ax} y1={y + 9} x2={ax + 16} y2={y - 9} />
            <path d={`M${ax + 16},${y - 9} l-4.2,0.8 M${ax + 16},${y - 9} l-0.8,4.2`} />
          </g>,
        );
      }
    }
    return <>{arrows}</>;
  },
  front: (c) => {
    const { W, H } = c.g;
    return (
      <>
        <Txt x={16} y={H * 0.2 - 12} size={7.5} font="sans" tracking={0.35} color={c.p.ink}>{c.t.series}</Txt>
        <Fit x={16} y={H * 0.2 + 7} w={W - 32} h={H * 0.35 - 24} max={30} min={12} lines={3} font="sans" weight={800} color="#f3efe6" lh={1.12} field="title">{c.t.title}</Fit>
        <Fit x={16} y={H * 0.55 - 15} w={W - 32} h={11} max={9} min={6.5} lines={2} font="sans" color="#d3d9e2" lh={1.35}>{c.t.subtitle}</Fit>
        <Fit x={16} y={H * 0.9 + 6} w={W - 46} h={8} max={9} min={6} lines={1} font="sans" weight={600} color="#f3efe6">{authorLine(c.t)}</Fit>
        <Logo x={W - 24} y={H * 0.9 + 4.5} s={7} color="#f3efe6" />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 18, w: c.g.W - 36, y: c.g.H * 0.2 + 6, color: '#eef0f3', size: 7.4, head: false, logo: false, code: 'br' }} />,
  spine: (c) => <StdSpine c={c} o={{ font: 'sans', weight: 800, color: '#f3efe6', top: c.g.H * 0.2 + 4, bottom: c.g.H * 0.55 - 4, authors: false, logoColor: '#f3efe6', volY: c.g.H * 0.58 }} />,
};
