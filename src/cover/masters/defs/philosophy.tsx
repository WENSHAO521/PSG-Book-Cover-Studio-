import { img } from '../artworks';
import { authorLine, Fit, Logo, Pic, rect, StdBack, StdSpine, Txt } from '../kit';
import type { Ctx, MasterDef } from '../types';

const PT = 25.4 / 72;

/* ---------- 23 玄思：透視細線＋微光 ---------- */

function perspective(c: Ctx, x0: number, w: number, vx: number, vy: number) {
  const { H } = c.g;
  const out = [];
  const sw = 0.15 * PT;
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    out.push(<line key={'t' + i} x1={x0 + w * t} y1={0} x2={vx} y2={vy} />);
    out.push(<line key={'b' + i} x1={x0 + w * t} y1={H} x2={vx} y2={vy} />);
  }
  for (let i = 1; i < 12; i++) {
    const t = i / 12;
    out.push(<line key={'l' + i} x1={x0} y1={H * t} x2={vx} y2={vy} />);
    out.push(<line key={'r' + i} x1={x0 + w} y1={H * t} x2={vx} y2={vy} />);
  }
  for (let k = 1; k <= 9; k++) {
    const f = Math.pow(0.72, k);
    out.push(<rect key={'f' + k} x={vx + (x0 - vx) * f} y={vy + (0 - vy) * f} width={w * f} height={H * f} />);
  }
  return <g fill="none" stroke={c.p.ink} strokeWidth={sw} opacity={0.75}>{out}</g>;
}

export const xuansi: MasterDef = {
  id: 'pcm-xuansi', no: 23, zh: '玄思', en: 'Metaphysics', series: 'philosophy',
  pal: { paper: '#0f1218', ink: '#c9ccd4', accent: '#e9e2cc', mute: '#5d6578' },
  refs: ['W14', 'D05', 'W06'],
  deco: (c) => {
    const { W, H, x } = c.g;
    const fv = [x.front + W * 0.56, H * 0.46];
    const bv = [x.back + W * 0.4, H * 0.38];
    return (
      <>
        <radialGradient id={c.uid + 'glow'}>
          <stop offset="0" stopColor="#f3ead2" stopOpacity={0.55} />
          <stop offset="0.35" stopColor="#8d8fa8" stopOpacity={0.14} />
          <stop offset="1" stopColor="#0f1218" stopOpacity={0} />
        </radialGradient>
        <circle cx={fv[0]} cy={fv[1]} r={70} fill={`url(#${c.uid}glow)`} />
        {perspective(c, x.front, W, fv[0]!, fv[1]!)}
        {perspective(c, x.back, W, bv[0]!, bv[1]!)}
      </>
    );
  },
  front: (c) => {
    const { W, H } = c.g;
    return (
      <>
        <Fit x={14} y={14} w={W * 0.48} h={22} max={13} min={8} lines={3} weight={600} color={c.p.accent} lh={1.35} field="title">{c.t.title}</Fit>
        <Fit x={14} y={37} w={W * 0.48} h={10} max={7.5} min={6} lines={2} color={c.p.ink} lh={1.4}>{c.t.subtitle}</Fit>
        <Fit x={14} y={48} w={W * 0.48} h={5} max={7.5} min={5.5} lines={1} color={c.p.ink} tracking={0.15}>{authorLine(c.t)}</Fit>
        <Logo x={W - 20} y={H - 20} s={6} color={c.p.ink} red={false} />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 18, w: c.g.W * 0.5, y: c.g.H * 0.55, color: c.p.ink, size: 7.4, head: false, logo: false }} />,
  spine: (c) => <StdSpine c={c} o={{ color: c.p.accent, authors: false, weight: 500, logoColor: c.p.ink, red: false }} />,
};

/* ---------- 24 問道：一條路 ---------- */

function road(c: Ctx) {
  const { W, H, S, x, b } = c.g;
  const p = (px: number, py: number) => `${px.toFixed(2)},${py.toFixed(2)}`;
  return `M${p(x.back + W * 0.18, H * 0.82)} C${p(x.back + W * 0.45, H * 0.95)} ${p(x.back + W * 0.6, H * 0.5)} ${p(x.back + W * 0.85, H * 0.62)} S${p(x.spine + S * 0.5, H * 0.9)} ${p(x.front + W * 0.12, H * 0.78)} S${p(x.front + W * 0.2, H * 0.5)} ${p(x.front + W * 0.42, H * 0.46)} S${p(x.front + W * 0.7, H * 0.3)} ${p(x.front + W * 0.62, H * 0.18)} S${p(x.front + W * 0.85, -b * 2)} ${p(x.front + W + b + 6, -b - 6)}`;
}

export const wendao: MasterDef = {
  id: 'pcm-wendao', no: 24, zh: '問道', en: 'Inquiry', series: 'philosophy',
  pal: { paper: '#f3efe6', ink: '#1d1d1d', accent: '#b0412e', mute: '#8a8a8a' },
  refs: ['W06', 'D05', 'W08'],
  base: (c) => <path d={road(c)} fill="none" stroke={c.p.ink} strokeWidth={2 * PT} strokeLinecap="round" />,
  deco: (c) => <circle cx={c.g.x.front + c.g.W * 0.42} cy={c.g.H * 0.46} r={2.6} fill={c.p.accent} />,
  front: (c) => {
    const { W, H } = c.g;
    return (
      <>
        <Fit x={W * 0.38} y={H * 0.56} w={W * 0.62 - 16} h={H * 0.2} max={26} min={12} lines={3} weight={700} color={c.p.ink} align="right" lh={1.2} place="end" field="title">{c.t.title}</Fit>
        <Fit x={W * 0.3} y={H * 0.77} w={W * 0.7 - 16} h={12} max={9} min={6.5} lines={2} color={c.p.ink} align="right" lh={1.45}>{c.t.subtitle}</Fit>
        <Fit x={W * 0.3} y={H * 0.83 + 2} w={W * 0.7 - 16} h={6} max={9} min={6} lines={1} color={c.p.accent} align="right" tracking={0.12}>{authorLine(c.t)}</Fit>
        <Logo x={W - 23} y={H - 20} s={7} color={c.p.ink} />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 22, w: c.g.W - 44, y: 26, size: 8, logo: false, code: 'bc' }} />,
};

/* ---------- 25 澄懷：留白＋右下小幅花卉 ---------- */

const ORCHID = 48932;
export const chenghuai: MasterDef = {
  id: 'pcm-chenghuai', no: 25, zh: '澄懷', en: 'Clarity', series: 'philosophy',
  pal: { paper: '#f1ede4', ink: '#3a3631', accent: '#6e7d5c', mute: '#9a948a' },
  refs: ['E17', 'D05', 'W06'], art: ['met-48932'],
  deco: (c) => {
    const { W, H, x } = c.g;
    return <g style={{ mixBlendMode: 'multiply' }}><Pic c={c} src={img(ORCHID)} x={x.front + W - 16 - 38} y={H - 18 - 52} w={38} h={52} /></g>;
  },
  front: (c) => {
    const { W } = c.g;
    return (
      <>
        <Fit x={18} y={22} w={W * 0.56} h={22} max={15} min={9} lines={3} weight={600} color={c.p.ink} lh={1.4} field="title">{c.t.title}</Fit>
        <Fit x={18} y={46} w={W * 0.56} h={10} max={8} min={6} lines={2} color={c.p.mute} lh={1.5}>{c.t.subtitle}</Fit>
        <Fit x={18} y={58} w={W * 0.56} h={5} max={8} min={6} lines={1} color={c.p.ink} tracking={0.15}>{authorLine(c.t)}</Fit>
        <Txt x={18} y={c.g.H - 22} size={6.8} color={c.p.mute} tracking={0.3}>{c.t.publisher}</Txt>
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 26, w: c.g.W - 52, y: 34, size: 8, head: false }} />,
  spine: (c) => <StdSpine c={c} o={{ authors: false, logo: false, weight: 500, max: 13 }} />,
};

/* ---------- 26 靜觀：水平線與兩個色域 ---------- */

export const jingguan: MasterDef = {
  id: 'pcm-jingguan', no: 26, zh: '靜觀', en: 'Contemplation', series: 'philosophy',
  pal: { paper: '#dfe3df', ink: '#22302b', accent: '#b9c3bd', mute: '#58665f' },
  refs: ['W14', 'D05', 'E17'],
  base: (c) => {
    const a = rect(c, 'all');
    const y = c.g.H * 0.58;
    return (
      <>
        <rect x={a.x} y={y} width={a.w} height={a.y + a.h - y} fill={c.p.accent} />
        <line x1={a.x} x2={a.x + a.w} y1={y} y2={y} stroke={c.p.ink} strokeWidth={0.35} />
      </>
    );
  },
  front: (c) => {
    const { W, H } = c.g;
    const y = H * 0.58;
    return (
      <>
        <Fit x={20} y={y + 4} w={W - 40} h={22} max={22} min={11} lines={2} weight={600} color={c.p.ink} lh={1.25} field="title">{c.t.title}</Fit>
        <Fit x={20} y={y + 28} w={W - 40} h={10} max={9} min={6.5} lines={2} color={c.p.mute} lh={1.45}>{c.t.subtitle}</Fit>
        <Fit x={20} y={H - 22} w={W - 50} h={6} max={8.5} min={6} lines={1} color={c.p.ink} tracking={0.15}>{authorLine(c.t)}</Fit>
        <Logo x={W - 26} y={H - 23} s={7} color={c.p.ink} />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 22, w: c.g.W - 44, y: c.g.H * 0.58 + 6, size: 7.4, head: false, logo: false }} />,
  spine: (c) => <StdSpine c={c} o={{ top: 18, bottom: c.g.H * 0.58 - 6, authors: false }} />,
};

/* ---------- 27 明心：層疊透光同心圓 ---------- */

export const mingxin: MasterDef = {
  id: 'pcm-mingxin', no: 27, zh: '明心', en: 'Illumination', series: 'philosophy',
  pal: { paper: '#f4efe4', ink: '#2b2a28', accent: '#e2a33c', mute: '#d0663a' },
  refs: ['W06', 'D13', 'W14'],
  deco: (c) => {
    const { W, H, S, x } = c.g;
    const cx = x.front + W / 2;
    const cy = H * 0.32;
    const cols = ['#f3d27a', '#eeb455', '#e7923f', '#dc6d34', '#c9472e'];
    return (
      <>
        <g style={{ mixBlendMode: 'multiply' }}>
          {[62, 50, 38, 26, 14].map((r, i) => <circle key={r} cx={cx + (i - 2) * 2.2} cy={cy - (i - 2) * 1.4} r={r} fill={cols[i]} opacity={0.42 - i * 0.03} />)}
        </g>
        <circle cx={x.back + W / 2} cy={H * 0.24} r={16} fill="none" stroke={c.p.accent} strokeWidth={1.4} opacity={0.8} />
        <circle cx={x.spine + S / 2} cy={H * 0.32} r={2.4} fill={c.p.mute} />
      </>
    );
  },
  front: (c) => {
    const { W, H } = c.g;
    return (
      <>
        <Fit x={20} y={H * 0.7} w={W - 40} h={22} max={24} min={11} lines={2} weight={600} align="center" color={c.p.ink} lh={1.25} place="end" field="title">{c.t.title}</Fit>
        <Fit x={24} y={H * 0.7 + 25} w={W - 48} h={10} max={9} min={6.5} lines={2} align="center" color={c.p.ink} lh={1.45}>{c.t.subtitle}</Fit>
        <Fit x={20} y={H * 0.7 + 37} w={W - 40} h={6} max={8.5} min={6} lines={1} align="center" color={c.p.mute} tracking={0.15}>{authorLine(c.t)}</Fit>
        <Logo x={W / 2 - 3} y={H - 13} s={6} color={c.p.ink} />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 26, w: c.g.W - 52, y: c.g.H * 0.4, size: 8, align: 'center' }} />,
};

/* ---------- 28 宗源：尺規作圖八角星紋章 ---------- */

/** 以圓與正方形的尺規作圖構成八角星：兩個 45° 錯開的正方形、{8/3} 星形、內外圓。 */
function rosette(cx: number, cy: number, r: number, col: string, gold: string) {
  const P = (k: number, rr: number, off = 0) => {
    const a = ((k + off) * Math.PI) / 4 - Math.PI / 2;
    return [cx + rr * Math.cos(a), cy + rr * Math.sin(a)] as const;
  };
  const poly = (step: number, rr: number, off = 0) => {
    const pts: string[] = [];
    for (let i = 0; i < 8; i++) {
      const [px, py] = P((i * step) % 8, rr, off);
      pts.push(`${px.toFixed(2)},${py.toFixed(2)}`);
    }
    return pts.join(' ');
  };
  const sq = (off: number) => [0, 2, 4, 6].map((k) => P(k, r, off).map((v) => v.toFixed(2)).join(',')).join(' ');
  return (
    <g fill="none" stroke={col} strokeLinejoin="round">
      <circle cx={cx} cy={cy} r={r * 1.08} strokeWidth={0.25} />
      <circle cx={cx} cy={cy} r={r} strokeWidth={0.12} />
      <polygon points={sq(0)} strokeWidth={0.45} />
      <polygon points={sq(1)} strokeWidth={0.45} />
      <polygon points={poly(3, r * 0.92, 0.5)} strokeWidth={0.3} stroke={gold} />
      <circle cx={cx} cy={cy} r={r * 0.54} strokeWidth={0.2} />
      <polygon points={sq(0).split(' ').map((p) => p.split(',').map(Number)).map(([px, py]) => `${(cx + (px! - cx) * 0.54).toFixed(2)},${(cy + (py! - cy) * 0.54).toFixed(2)}`).join(' ')} strokeWidth={0.3} />
      <polygon points={sq(1).split(' ').map((p) => p.split(',').map(Number)).map(([px, py]) => `${(cx + (px! - cx) * 0.54).toFixed(2)},${(cy + (py! - cy) * 0.54).toFixed(2)}`).join(' ')} strokeWidth={0.3} />
      <polygon points={poly(3, r * 0.5, 0.5)} strokeWidth={0.25} stroke={gold} />
      {Array.from({ length: 8 }, (_, k) => {
        const [x1, y1] = P(k, r * 0.27);
        const [x2, y2] = P(k, r * 1.08);
        return <line key={k} x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth={0.12} />;
      })}
      <circle cx={cx} cy={cy} r={r * 0.27} strokeWidth={0.3} stroke={gold} />
      <circle cx={cx} cy={cy} r={r * 0.06} fill={gold} stroke="none" />
    </g>
  );
}

export const zongyuan: MasterDef = {
  id: 'pcm-zongyuan', no: 28, zh: '宗源', en: 'Origins', series: 'philosophy',
  pal: { paper: '#f0ebe0', ink: '#2a2420', accent: '#2f4f6f', mute: '#b08f4f' },
  refs: ['D17', 'E10', 'W10'],
  deco: (c) => {
    const { W, H, S, x } = c.g;
    return (
      <>
        {rosette(x.front + W / 2, H * 0.52, W * 0.3, c.p.accent, c.p.mute)}
        <clipPath id={c.uid + 'q'}><rect x={x.back} y={0} width={W} height={H} /></clipPath>
        <g clipPath={`url(#${c.uid}q)`}>{rosette(x.back + W, H, W * 0.42, c.p.accent, c.p.mute)}</g>
        {Array.from({ length: 9 }, (_, i) => <g key={i}>{rosette(x.spine + S / 2, 20 + i * ((H - 40) / 8), S * 0.32, c.p.accent, c.p.mute)}</g>).filter((_, i) => i % 2 === 0 || i === 8)}
      </>
    );
  },
  front: (c) => {
    const { W, H } = c.g;
    return (
      <>
        <Txt x={20} y={16} w={W - 40} size={7} align="center" tracking={0.45} color={c.p.mute}>{c.t.series}</Txt>
        <Fit x={20} y={24} w={W - 40} h={28} max={24} min={11} lines={3} align="center" weight={600} color={c.p.ink} lh={1.25} place="center" field="title">{c.t.title}</Fit>
        <Fit x={24} y={53} w={W - 48} h={10} max={9} min={6.5} lines={2} align="center" color={c.p.ink} lh={1.4}>{c.t.subtitle}</Fit>
        <Fit x={20} y={H * 0.85} w={W - 40} h={7} max={10} min={6.5} lines={1} align="center" color={c.p.ink} tracking={0.2}>{authorLine(c.t)}</Fit>
        <Logo x={W / 2 - 3} y={H - 17} s={6} color={c.p.ink} />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 24, w: c.g.W * 0.56, y: 26, size: 7.8, logo: false, code: 'bl' }} />,
  spine: (c) => (
    <>
      <div className="cm-b" style={{ left: '3mm', top: '30mm', width: c.g.S - 6 + 'mm', height: c.g.H * 0.5 + 'mm', background: c.p.paper }} />
      <StdSpine c={c} o={{ top: 32, bottom: c.g.H * 0.5 + 28, authors: false, logo: false, volY: c.g.H * 0.75 }} />
    </>
  ),
};

/* ---------- 29 空谷：大面積空白 ---------- */

const VALLEY = 45070;
export const konggu: MasterDef = {
  id: 'pcm-konggu', no: 29, zh: '空谷', en: 'Emptiness', series: 'philosophy',
  pal: { paper: '#f3f1ec', ink: '#2a2a2a', accent: '#9b2d20', mute: '#8b8780' },
  refs: ['E13', 'E17', 'D05', 'W14'], art: ['met-45070'],
  deco: (c) => {
    const { H, x } = c.g;
    return (
      <>
        <g style={{ mixBlendMode: 'multiply' }}><Pic c={c} src={img(VALLEY)} x={x.front + 14} y={H - 14 - 44} w={72} h={44} pos="xMidYMax" /></g>
      </>
    );
  },
  front: (c) => {
    const { W } = c.g;
    return (
      <>
        <Fit x={W - 26} y={18} w={10} h={64} max={12} min={7} lines={2} oneFirst v font="kai" weight={700} color={c.p.ink} tracking={0.15} lh={1.1} field="title">{c.t.title}</Fit>
        <Fit x={W - 33} y={22} w={8} h={58} max={7.5} min={5.5} lines={1} v font="kai" color={c.p.mute} tracking={0.1} lh={1.1}>{authorLine(c.t, 2)}</Fit>
      </>
    );
  },
  back: (c) => <StdBack c={{ ...c, t: { ...c.t, abstract: [] } }} o={{ head: false, logo: false }} />,
  spine: (c) => <StdSpine c={c} o={{ font: 'kai', authors: false, weight: 500, max: 14, red: false, logoColor: c.p.mute }} />,
};
