import { img } from '../artworks';
import { AuthorText, B, Fit, hasVolMark, Pic, Pinyin, Press, rect, rng, Seal, StdBack, StdSpine, Txt, TitleText } from '../kit';
import type { Ctx, MasterDef } from '../types';

/* ---------- 44 墨韻：水墨占 70%，直排小書名＋朱印 ---------- */

const INK = 49134;
export const moyun: MasterDef = {
  id: 'pcm-moyun', no: 44, zh: '墨韻', en: 'Ink Resonance', series: 'arts',
  pal: { paper: '#f2ede2', ink: '#1e1e1e', accent: '#b3261e', mute: '#7a746a' },
  refs: ['E15', 'E17', 'W14'], art: ['met-49134'],
  deco: (c) => {
    const { W, H, b, x } = c.g;
    const x0 = x.back + W * 0.55;
    const x1 = x.front + W * 0.78;
    return (
      <>
        <g style={{ mixBlendMode: 'multiply' }}><Pic c={c} id="main" src={img(INK)} x={x0} y={-b} w={x1 - x0} h={H * 0.86 + b} pos="xMaxYMid" /></g>
        {/* 朱印刻第一作者的中文姓名（沒有中文姓名時不排），不刻母版名稱或社名 */}
        {/^[\u3400-\u9fff]{2,4}$/.test(c.t.authors[0] ?? '') && <Seal x={x.front + W - 22} y={H * 0.5 + 2} s={9} text={c.t.authors[0]!} color={c.p.accent} />}
      </>
    );
  },
  front: (c) => {
    const { W, H } = c.g;
    return (
      <>
        <Fit x={W - 24} y={16} w={12} h={H * 0.36} max={15} min={7.5} lines={3} oneFirst v font="kai" weight={700} color={c.p.ink} tracking={0.15} lh={1.1} field="title"><TitleText c={c} /></Fit>
        <Fit x={W - 32} y={22} w={7.5} h={H * 0.3} max={8} min={5.5} lines={2} oneFirst v font="kai" color={c.p.mute} lh={1.1} field="subtitle">{c.t.subtitle}</Fit>
        <Pinyin c={c} x={W - 39} y={22} w={6.5} h={H * 0.3} v color={c.p.mute} max={5} lines={2} oneFirst />
        <Fit x={W - 22} y={H * 0.5 + 14} w={10} h={H * 0.3} max={8.5} min={6} lines={2} oneFirst v font="kai" color={c.p.ink} tracking={0.15} lh={1.1} field="authors"><AuthorText c={c} max={3} /></Fit>
        <Press c={c} x={14} y={H - 18} w={W - 28} s={6} color={c.p.ink} size={7} font="kai" tracking={0.3} logo="hide" />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 18, w: c.g.W * 0.44, y: 28, font: 'kai', size: 8 }} />,
  spine: (c) => (
    <>
      <div className="cm-b" style={{ left: '4mm', top: '10mm', width: c.g.S - 8 + 'mm', height: c.g.H * 0.6 + 'mm', background: 'rgba(242,237,226,.88)' }} />
      <StdSpine c={c} o={{ font: 'kai', top: 14, bottom: c.g.H * 0.6 + 6, authors: false, volY: c.g.H * 0.6 + 12 }} />
    </>
  ),
};

/* ---------- 45 清歌：五線貫穿展開面 ---------- */

export const qingge: MasterDef = {
  id: 'pcm-qingge', no: 45, zh: '清歌', en: 'Cantabile', series: 'arts',
  pal: { paper: '#f2ede4', ink: '#2a2420', accent: '#b04a2f', mute: '#8e8577' },
  refs: ['D10', 'D11', 'W13'],
  base: (c) => {
    const a = rect(c, 'all');
    const top = c.g.H * 0.42;
    return <>{[0, 1, 2, 3, 4].map((i) => <line key={i} x1={a.x} x2={a.x + a.w} y1={top + i * 11} y2={top + i * 11} stroke={c.p.ink} strokeWidth={0.3} />)}</>;
  },
  deco: (c) => {
    const a = rect(c, 'all');
    const top = c.g.H * 0.42;
    const r = rng(45);
    const out = [];
    for (let px = a.x + 6; px < a.x + a.w - 4; px += 5 + r() * 9) {
      const pos = Math.floor(r() * 13) - 2;
      const py = top + pos * 5.5;
      const big = r();
      const fill = r() < 0.7;
      const col = r() < 0.12 ? c.p.accent : c.p.ink;
      out.push(<ellipse key={px} cx={px} cy={py} rx={big < 0.2 ? 3.2 : 2.3} ry={big < 0.2 ? 2.4 : 1.7} transform={`rotate(-18 ${px} ${py})`} fill={fill ? col : 'none'} stroke={col} strokeWidth={0.4} />);
      if (r() < 0.55) out.push(<line key={'s' + px} x1={px + 2.1} x2={px + 2.1} y1={py} y2={py - 15} stroke={col} strokeWidth={0.35} />);
    }
    return <g>{out}</g>;
  },
  front: (c) => {
    const { W, H } = c.g;
    const top = H * 0.42;
    return (
      <>
        <B x={14} y={top + 11.6} w={W - 28} h={20.8} style={{ background: c.p.paper }} />
        <Fit x={17} y={top + 12} w={W - 34} h={20} max={22} min={7.5} lines={3} weight={600} color={c.p.ink} lh={1.15} place="center" field="title"><TitleText c={c} /></Fit>
        <Fit x={18} y={top + 50} w={W - 36} h={12} max={9} min={6.5} lines={2} color={c.p.ink} lh={1.45} field="subtitle">{c.t.subtitle}</Fit>
        <Pinyin c={c} x={18} y={top + 63} w={W - 36} h={8} color={c.p.mute} max={6} />
        <Fit x={18} y={22} w={W - 36} h={9} max={9.5} min={6.5} lines={2} color={c.p.accent} tracking={0.2} field="authors"><AuthorText c={c} /></Fit>
        <Press c={c} x={18} y={H - 22} w={W - 36} s={7} color={c.p.ink} size={7} />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 20, w: c.g.W - 40, y: 18, size: 7.4, head: false, box: { background: 'rgba(242,237,228,.86)', padding: '2mm' } }} />,
  spine: (c) => (
    <>
      <StdSpine c={c} o={{ top: 14, bottom: c.g.H * 0.42 - 6, authors: false, volY: c.g.H * 0.42 + 52 }} />
    </>
  ),
};

/* ---------- 46 流光：半透明縱向漸層帶 ---------- */

const BANDS46: [number, number, string][] = [
  [0.04, 0.16, '#f2b84b'], [0.17, 0.08, '#e8674a'], [0.27, 0.22, '#7b5cd6'], [0.46, 0.1, '#3aa0c8'], [0.55, 0.18, '#f0e6d2'], [0.7, 0.07, '#e8674a'], [0.8, 0.14, '#f2b84b'],
];

export const liuguang: MasterDef = {
  id: 'pcm-liuguang', no: 46, zh: '流光', en: 'Luminous Time', series: 'arts',
  pal: { paper: '#15141b', ink: '#efe9dc', accent: '#f2b84b', mute: '#8f8aa0' },
  refs: ['W14', 'D06', 'W06'],
  deco: (c) => {
    const { W, H, b, S, x } = c.g;
    const defs = BANDS46.map(([, , col], i) => (
      <linearGradient key={i} id={`${c.uid}lg${i}`} x1="0" x2="0" y1="0" y2="1">
        <stop offset="0" stopColor={col} stopOpacity={0.05} />
        <stop offset={0.35 + (i % 3) * 0.12} stopColor={col} stopOpacity={0.75} />
        <stop offset="1" stopColor={col} stopOpacity={0} />
      </linearGradient>
    ));
    const band = (x0: number, i: number) => {
      const [p, w] = BANDS46[i]!;
      return <rect key={x0 + '-' + i} x={x0 + p * W} y={-b} width={w * W} height={H * 0.78 + b} fill={`url(#${c.uid}lg${i})`} style={{ mixBlendMode: 'screen' }} />;
    };
    return (
      <>
        <defs>{defs}</defs>
        {BANDS46.map((_, i) => band(x.front, i))}
        {BANDS46.map((_, i) => band(x.back, (i + 3) % BANDS46.length))}
        <rect x={x.spine + S * 0.3} y={-b} width={S * 0.4} height={H * 0.78 + b} fill={`url(#${c.uid}lg0)`} />
      </>
    );
  },
  front: (c) => {
    const { W, H } = c.g;
    return (
      <>
        <Pinyin c={c} x={16} y={9} w={W - 32} h={7} font="sans" color={c.p.ink} max={5.5} join />
        <Fit x={16} y={H * 0.79} w={W - 32} h={H * 0.21 - 33} max={22} min={9} lines={3} font="sans" weight={300} color={c.p.ink} lh={1.2} tracking={0.04} place="end" field="title"><TitleText c={c} /></Fit>
        <Fit x={16} y={H - 32} w={W - 32} h={9} max={8} min={6} lines={2} font="sans" color={c.p.mute} lh={1.4} field="subtitle">{c.t.subtitle}</Fit>
        <Fit x={16} y={H - 21.5} w={W * 0.55 - 18} h={8} max={8} min={6} lines={2} font="sans" color={c.p.accent} tracking={0.12} place="end" field="authors"><AuthorText c={c} /></Fit>
        <Press c={c} x={W * 0.55} y={H - 21} w={W * 0.45 - 16} s={7} layout="rowR" color={c.p.ink} red={false} size={6} font="sans" />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 20, w: c.g.W - 40, y: c.g.H * 0.42, color: c.p.ink, font: 'sans', size: 7.4, head: false }} />,
  spine: (c) => <StdSpine c={c} o={{ color: c.p.ink, font: 'sans', weight: 300, logoColor: c.p.ink, red: false }} />,
};

/* ---------- 47 雅集：3×3 編輯網格 ---------- */

const SALON = [36089, 45797, 36090, 53597, 36445, 36091, 62500];
function cells(c: Ctx, ox: number, cols: number, rows: number) {
  const { W, H } = c.g;
  const m = 12;
  const g = 4;
  const cw = (W - 2 * m - (cols - 1) * g) / cols;
  const ch = (H - 2 * m - (rows - 1) * g) / rows;
  return (i: number, j: number) => ({ x: ox + m + i * (cw + g), y: m + j * (ch + g), w: cw, h: ch });
}

export const yaji: MasterDef = {
  id: 'pcm-yaji', no: 47, zh: '雅集', en: 'Salon', series: 'arts',
  pal: { paper: '#f1ede5', ink: '#2a2622', accent: '#8a3b2a', mute: '#d8d1c3' },
  refs: ['D07', 'E10', 'W06'], art: SALON.map((n) => 'met-' + n),
  base: (c) => {
    const f = cells(c, c.g.x.front, 3, 3);
    const bk = cells(c, c.g.x.back, 2, 2);
    const pics: [number, number][] = [[0, 0], [1, 0], [0, 1], [1, 1], [2, 1], [1, 2], [2, 2]];
    return (
      <>
        {pics.map(([i, j]) => { const r = f(i, j); return <rect key={`${i}${j}`} x={r.x} y={r.y} width={r.w} height={r.h} fill={c.p.mute} />; })}
        {[[0, 0], [1, 0]].map(([i, j]) => { const r = bk(i!, j!); return <rect key={'b' + i} x={r.x} y={r.y} width={r.w} height={r.h} fill={c.p.mute} />; })}
        <rect x={c.g.x.spine + 4} y={12} width={c.g.S - 8} height={50} fill={c.p.mute} />
      </>
    );
  },
  deco: (c) => {
    const f = cells(c, c.g.x.front, 3, 3);
    const bk = cells(c, c.g.x.back, 2, 2);
    const pics: [number, number][] = [[0, 0], [1, 0], [0, 1], [1, 1], [2, 1], [1, 2], [2, 2]];
    return (
      <>
        {pics.map(([i, j], k) => { const r = f(i, j); return <Pic key={k} c={c} id={'cell' + (k + 1)} src={img(SALON[k]!)} {...r} />; })}
        <Pic c={c} id="back" src={img(SALON[1]!)} {...bk(0, 0)} />
        <Pic c={c} id="back2" src={img(SALON[5]!)} {...bk(1, 0)} />
        <Pic c={c} id="spine" src={img(SALON[3]!)} x={c.g.x.spine + 4} y={12} w={c.g.S - 8} h={50} />
      </>
    );
  },
  front: (c) => {
    const r = cells({ ...c, g: { ...c.g } }, 0, 3, 3)(2, 0);
    const e = cells(c, 0, 3, 3)(0, 2);
    return (
      <>
        <B x={r.x} y={r.y} w={r.w} h={r.h} style={{ background: c.p.accent }} />
        <Fit x={r.x + 3} y={r.y + 3} w={r.w - 6} h={r.h - 22} max={16} min={7} lines={6} weight={700} color="#f6efe4" lh={1.25} field="title"><TitleText c={c} /></Fit>
        <Fit x={r.x + 3} y={r.y + r.h - 18} w={r.w - 6} h={15} max={7} min={5.5} lines={4} color="#efe2d2" lh={1.4} field="authors"><AuthorText c={c} max={3} /></Fit>
        <Pinyin c={c} x={e.x} y={e.y} w={e.w} h={e.h - 38} color={c.p.mute === '#d8d1c3' ? '#8a8173' : c.p.mute} place="end" max={5.5} lines={6} />
        <Fit x={e.x} y={e.y + e.h - 36} w={e.w} h={20} max={7.5} min={5.5} lines={5} color={c.p.ink} lh={1.45} place="end" field="subtitle">{c.t.subtitle}</Fit>
        <Press c={c} x={e.x} y={e.y + e.h - 13} w={e.w} s={6} color={c.p.ink} size={5.6} />
      </>
    );
  },
  back: (c) => {
    const r = cells(c, 0, 2, 2)(0, 1);
    return <StdBack c={c} o={{ x: r.x, w: c.g.W - 24, y: r.y + 2, size: 7.4, head: false }} />;
  },
  spine: (c) => <StdSpine c={c} o={{ top: 70, bottom: c.g.H * 0.72, authors: false }} />,
};

/* ---------- 48 霽月：月相 ---------- */

/** 月相：f 為照亮比例 0（新月）到 1（滿月），右側先亮（北半球上弦）。 */
function moon(cx: number, cy: number, r: number, f: number, lit: string, dark: string, key: string | number) {
  const k = 1 - 2 * f; // 明暗界線橢圓的水平半軸比
  const sweep = k > 0 ? 1 : 0;
  const d = f <= 0.001 ? '' : f >= 0.999 ? `M${cx},${cy - r} A${r},${r} 0 1 1 ${cx},${cy + r} A${r},${r} 0 1 1 ${cx},${cy - r}` : `M${cx},${cy - r} A${r},${r} 0 0 1 ${cx},${cy + r} A${Math.abs(k) * r},${r} 0 0 ${sweep} ${cx},${cy - r} Z`;
  return (
    <g key={key}>
      <circle cx={cx} cy={cy} r={r} fill={dark} stroke={lit} strokeWidth={0.15} strokeOpacity={0.5} />
      {d && <path d={d} fill={lit} />}
    </g>
  );
}

export const jiyue: MasterDef = {
  id: 'pcm-jiyue', no: 48, zh: '霽月', en: 'Moonlight', series: 'arts',
  pal: { paper: '#101a2e', ink: '#e8e4d8', accent: '#f2e6c2', mute: '#2a3654' },
  refs: ['D13', 'E17', 'W14'],
  deco: (c) => {
    const { W, H, S, x } = c.g;
    const n = 8;
    const d = (W - 28) / n;
    const out = [];
    for (let i = 0; i < n; i++) out.push(moon(x.front + 14 + d * (i + 0.5), 36, d * 0.4, i / (n - 1), c.p.accent, c.p.mute, 'f' + i));
    out.push(moon(x.back + W / 2, 54, 26, 1, c.p.accent, c.p.mute, 'full'));
    for (let i = 0; i < n; i++) out.push(moon(x.spine + S / 2, H * 0.55 + i * 9, 3.4, i / (n - 1), c.p.accent, c.p.mute, 's' + i));
    return <>{out}</>;
  },
  front: (c) => {
    const { W, H } = c.g;
    return (
      <>
        <Fit x={16} y={H * 0.62} w={W * 0.6} h={H * 0.38 - 46} max={15} min={8} lines={4} weight={500} color={c.p.ink} lh={1.35} tracking={0.06} place="end" field="title"><TitleText c={c} /></Fit>
        <Pinyin c={c} x={16} y={H - 45} w={W * 0.6} h={8} color="#9aa4bd" max={5.5} />
        <Fit x={16} y={H - 36} w={W * 0.6} h={10} max={7.5} min={6} lines={2} color="#9aa4bd" lh={1.45} field="subtitle">{c.t.subtitle}</Fit>
        <Fit x={16} y={H - 25} w={W * 0.6} h={8} max={7.5} min={6} lines={2} color={c.p.accent} tracking={0.15} field="authors"><AuthorText c={c} /></Fit>
        <Press c={c} x={W - 46} y={H - 27} w={32} s={5} layout="col" color={c.p.ink} red={false} size={5.6} />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 24, w: c.g.W - 48, y: 90, color: c.p.ink, size: 7.6, align: 'center', foot: { x: 20, w: c.g.W - 40 } }} />,
  spine: (c) => <StdSpine c={c} o={{ color: c.p.ink, top: 14, bottom: c.g.H * 0.55 - 8, authors: false, logo: false, volY: c.g.H - 30 }} />,
};

/* ---------- 49 錦書：四方連續織錦＋題簽框 ---------- */

function brocade(c: Ctx) {
  const t = 22;
  const id = c.uid + 'brc';
  const gold = c.p.accent;
  const a = rect(c, 'all');
  return (
    <>
      <pattern id={id} x={0} y={0} width={t} height={t} patternUnits="userSpaceOnUse">
        <rect width={t} height={t} fill={c.p.paper} />
        <path d={`M${t / 2},0 L${t},${t / 2} L${t / 2},${t} L0,${t / 2} Z`} fill="none" stroke={c.p.mute} strokeWidth={0.6} />
        {[0, 1, 2, 3].map((i) => {
          const ang = (i * Math.PI) / 2;
          return <circle key={i} cx={t / 2 + Math.cos(ang) * t * 0.12} cy={t / 2 + Math.sin(ang) * t * 0.12} r={t * 0.12} fill="none" stroke={gold} strokeWidth={0.45} />;
        })}
        <circle cx={t / 2} cy={t / 2} r={t * 0.05} fill={gold} />
        {[[0, 0], [t, 0], [0, t], [t, t]].map(([px, py], i) => (
          <g key={i}>
            <rect x={px! - t * 0.07} y={py! - t * 0.07} width={t * 0.14} height={t * 0.14} transform={`rotate(45 ${px} ${py})`} fill={gold} />
          </g>
        ))}
        <path d={`M${t / 2},${t * 0.06} v${t * 0.1} M${t / 2},${t * 0.84} v${t * 0.1} M${t * 0.06},${t / 2} h${t * 0.1} M${t * 0.84},${t / 2} h${t * 0.1}`} stroke={gold} strokeWidth={0.45} />
      </pattern>
      <rect x={a.x} y={a.y} width={a.w} height={a.h} fill={`url(#${id})`} />
    </>
  );
}

function cartouche(x: number, y: number, w: number, h: number, fill: string, line: string) {
  const r = Math.min(w, h) * 0.12;
  const d = `M${x + r},${y} H${x + w - r} A${r},${r} 0 0 0 ${x + w},${y + r} V${y + h - r} A${r},${r} 0 0 0 ${x + w - r},${y + h} H${x + r} A${r},${r} 0 0 0 ${x},${y + h - r} V${y + r} A${r},${r} 0 0 0 ${x + r},${y} Z`;
  const i = 2;
  const ri = r - i * 0.3;
  const d2 = `M${x + i + ri},${y + i} H${x + w - i - ri} A${ri},${ri} 0 0 0 ${x + w - i},${y + i + ri} V${y + h - i - ri} A${ri},${ri} 0 0 0 ${x + w - i - ri},${y + h - i} H${x + i + ri} A${ri},${ri} 0 0 0 ${x + i},${y + h - i - ri} V${y + i + ri} A${ri},${ri} 0 0 0 ${x + i + ri},${y + i} Z`;
  return (
    <g>
      <path d={d} fill={fill} stroke={line} strokeWidth={0.8} />
      <path d={d2} fill="none" stroke={line} strokeWidth={0.25} />
    </g>
  );
}

export const jinshu: MasterDef = {
  id: 'pcm-jinshu', no: 49, zh: '錦書', en: 'Brocade', series: 'arts',
  pal: { paper: '#5a1f24', ink: '#3a1c16', accent: '#c9a45c', mute: '#7a3a36' },
  refs: ['D06', 'W15', 'D07', 'W10'],
  base: (c) => {
    const { W, H, S, x } = c.g;
    return (
      <>
        {brocade(c)}
        {cartouche(x.front + W * 0.18, H * 0.3, W * 0.64, H * 0.34, '#f3ead6', c.p.accent)}
        {cartouche(x.back + 20, 26, W - 40, H * 0.46, '#f3ead6', c.p.accent)}
        {cartouche(x.spine + 3, 14, S - 6, H * 0.58, '#f3ead6', c.p.accent)}
      </>
    );
  },
  front: (c) => {
    const { W, H } = c.g;
    const x0 = W * 0.18 + 8;
    const w = W * 0.64 - 16;
    return (
      <>
        <Pinyin c={c} x={x0 - 8} y={H * 0.3 - 11} w={w + 16} h={9} align="center" place="end" color="#f3ead6" max={6} />
        <Fit x={x0} y={H * 0.3 + 8} w={w} h={H * 0.34 * 0.56} max={26} min={9} lines={4} weight={700} align="center" place="center" color={c.p.ink} lh={1.25} field="title"><TitleText c={c} /></Fit>
        <div className="cm-b" style={{ left: W / 2 - 8 + 'mm', top: H * 0.3 + 8 + H * 0.34 * 0.56 + 1 + 'mm', width: '16mm', borderTop: `0.3mm solid ${c.p.accent}` }} />
        <Fit x={x0} y={H * 0.3 + 12 + H * 0.34 * 0.56} w={w} h={H * 0.34 * 0.44 - 23} max={8.5} min={6} lines={2} align="center" color={c.p.ink} lh={1.4} field="subtitle">{c.t.subtitle}</Fit>
        <Fit x={x0} y={H * 0.64 - 12} w={w} h={8} max={8.5} min={5.5} lines={2} align="center" color={c.p.mute} tracking={0.15} place="end" field="authors"><AuthorText c={c} /></Fit>
        <Press c={c} x={20} y={H - 27} w={W - 40} s={7} layout="col" color="#f3ead6" red={false} size={6.4} />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 28, w: c.g.W - 56, y: 34, size: 7.4, head: false, align: 'center', textBottom: 26 + c.g.H * 0.46 - 6, foot: { x: 20, w: c.g.W - 40 }, info: c.p.ink, infoBox: { background: '#f3ead6' }, dark: false }} />,
  spine: (c) => <StdSpine c={c} o={{ top: 22, bottom: c.g.H * 0.58 + 6, authors: false, logoColor: '#f3ead6', red: false, volColor: '#f3ead6', volY: c.g.H * 0.62 + 4 }} />,
};

/* ---------- 50 藏真：布面精裝＋燙金小書名 ---------- */

function cloth(c: Ctx) {
  const id = c.uid + 'cl';
  const a = rect(c, 'all');
  return (
    <>
      <pattern id={id} width={0.9} height={0.9} patternUnits="userSpaceOnUse">
        <rect width={0.9} height={0.9} fill={c.p.paper} />
        <line x1={0} x2={0.9} y1={0.22} y2={0.22} stroke="#000" strokeOpacity={0.14} strokeWidth={0.18} />
        <line x1={0.22} x2={0.22} y1={0} y2={0.9} stroke="#fff" strokeOpacity={0.06} strokeWidth={0.18} />
        <line x1={0} x2={0.9} y1={0.67} y2={0.67} stroke="#fff" strokeOpacity={0.05} strokeWidth={0.12} />
      </pattern>
      <rect x={a.x} y={a.y} width={a.w} height={a.h} fill={`url(#${id})`} />
    </>
  );
}

function blind(x: number, y: number, w: number, h: number) {
  return (
    <g fill="none">
      <rect x={x + 0.3} y={y + 0.3} width={w} height={h} stroke="#fff" strokeOpacity={0.14} strokeWidth={0.5} />
      <rect x={x} y={y} width={w} height={h} stroke="#000" strokeOpacity={0.35} strokeWidth={0.5} />
      <rect x={x + 3.3} y={y + 3.3} width={w - 6} height={h - 6} stroke="#fff" strokeOpacity={0.12} strokeWidth={0.25} />
      <rect x={x + 3} y={y + 3} width={w - 6} height={h - 6} stroke="#000" strokeOpacity={0.3} strokeWidth={0.25} />
    </g>
  );
}

const VOL_SYMBOLS = ['Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ', 'Ⅵ'];

export const cangzhen: MasterDef = {
  id: 'pcm-cangzhen', no: 50, zh: '藏真', en: 'Collectanea', series: 'arts',
  pal: { paper: '#2b3a35', ink: '#c9a65a', accent: '#c9a65a', mute: '#1f2b27' },
  refs: ['D06', 'D15', 'W01', 'D16'],
  base: (c) => {
    const { W, H, x } = c.g;
    return (
      <>
        {cloth(c)}
        {blind(x.front + 12, 12, W - 24, H - 24)}
        {blind(x.back + 12, 12, W - 24, H - 24)}
      </>
    );
  },
  front: (c) => {
    const { W, H } = c.g;
    return (
      <>
        <Pinyin c={c} x={26} y={H * 0.36 - 9} w={W - 52} h={8} align="center" place="end" color={c.p.ink} max={5} hide />
        <Fit x={26} y={H * 0.36} w={W - 52} h={18} max={14} min={8} lines={3} weight={600} align="center" place="center" color={c.p.ink} lh={1.35} tracking={0.12} field="title" style={{ textShadow: '0 0.15mm 0 rgba(0,0,0,.35)' }}><TitleText c={c} /></Fit>
        <div className="cm-b" style={{ left: W / 2 - 4 + 'mm', top: H * 0.36 + 21 + 'mm', width: '8mm', borderTop: `0.25mm solid ${c.p.ink}` }} />
        <Fit x={30} y={H * 0.36 + 24} w={W - 60} h={7} max={7.5} min={5.5} lines={2} align="center" color={c.p.ink} tracking={0.25} field="authors"><AuthorText c={c} max={3} /></Fit>
        <Fit x={30} y={H * 0.36 + 32} w={W - 60} h={8} max={6.5} min={5.5} lines={2} align="center" color={c.p.ink} lh={1.4} field="subtitle">{c.t.subtitle}</Fit>
        <Press c={c} x={30} y={H - 30} w={W - 60} s={6} layout="col" color={c.p.ink} red={false} size={6} en={false} />
      </>
    );
  },
  // 布面書殼：慣例不印條碼與發行資訊（預設隱藏，可打開）；內容提要以燙金小字排在框內
  back: (c) => <StdBack c={c} o={{ x: 28, w: c.g.W - 56, y: 34, size: 7.2, align: 'center', bottom: c.g.H - 18, code: false, infoHide: true }} />,
  spine: (c) => (
    <>
      <StdSpine c={c} o={{ color: c.p.ink, top: 30, bottom: c.g.H * 0.6, weight: 600, authors: false, red: false, max: 13, foot: c.g.H - 13, vol: false }} />
      {hasVolMark(c) && <Txt field="volume" x={0} y={c.g.H * 0.62} w={c.g.S} size={14} align="center" color={c.p.ink}>{VOL_SYMBOLS[c.vol] ?? c.vol + 1}</Txt>}
      <div className="cm-b" style={{ left: '4mm', top: '18mm', width: c.g.S - 8 + 'mm', borderTop: `0.3mm solid ${c.p.ink}` }} />
      <div className="cm-b" style={{ left: '4mm', top: c.g.H - 22 + 'mm', width: c.g.S - 8 + 'mm', borderTop: `0.3mm solid ${c.p.ink}` }} />
    </>
  ),
};
