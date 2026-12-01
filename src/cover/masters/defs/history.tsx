import { img, type Img } from '../artworks';
import { AuthorText, Fit, FONT, Pic, Pinyin, Press, rect, rng, StdBack, StdFlapB, StdFlapF, StdSpine, Txt, TitleText, zh } from '../kit';
import type { Ctx, MasterDef } from '../types';

/** 多冊時書脊上的連續圖：所有冊的書脊並排時拼成同一幅圖。 */
function spinePanorama(c: Ctx, im: Img, y: number, h: number) {
  const { S, x } = c.g;
  const natural = (h * im.w) / im.h;
  const x0 = x.spine - c.vol * S - (natural - c.vols * S) / 2;
  return <Pic c={c} id="spine" src={im} x={x.spine} y={y} w={S} h={h} place={{ x: x0, y, w: natural, h }} />;
}

/* ---------- 16 春秋：古籍題簽＋年代軸 ---------- */

function fibers(c: Ctx, seed: number) {
  const a = rect(c, 'all');
  const r = rng(seed);
  const out = [];
  for (let i = 0; i < 900; i++) {
    const x = a.x + r() * a.w;
    const y = a.y + r() * a.h;
    const l = 1.5 + r() * 5;
    const ang = r() * Math.PI;
    out.push(<path key={i} d={`M${x.toFixed(1)},${y.toFixed(1)} q${(Math.cos(ang) * l * 0.5).toFixed(1)},${(Math.sin(ang) * l * 0.5 + 0.6).toFixed(1)} ${(Math.cos(ang) * l).toFixed(1)},${(Math.sin(ang) * l).toFixed(1)}`} />);
  }
  return <g fill="none" stroke={c.p.mute} strokeWidth={0.08} opacity={0.55}>{out}</g>;
}

export const chunqiu: MasterDef = {
  id: 'pcm-chunqiu', no: 16, zh: '春秋', en: 'Annals', series: 'history',
  pal: { paper: '#e8dcc4', ink: '#2b2118', accent: '#8b2b20', mute: '#a8926c' },
  refs: ['E01', 'E16', 'D11'],
  base: (c) => {
    const { W, H, x } = c.g;
    const sx = x.front + 18;
    const sh = H * 0.55;
    return (
      <>
        <rect x={sx} y={18} width={28} height={sh} fill="#f5edd9" stroke={c.p.ink} strokeWidth={0.5} />
        <rect x={sx + 1.6} y={19.6} width={24.8} height={sh - 3.2} fill="none" stroke={c.p.ink} strokeWidth={0.15} />
        <line x1={x.front + W - 30} x2={x.front + W - 30} y1={18} y2={H - 30} stroke={c.p.ink} strokeWidth={0.25} />
        <line x1={x.back + 30} x2={x.back + 30} y1={18} y2={H - 60} stroke={c.p.ink} strokeWidth={0.25} />
        <rect x={x.spine + 4} y={12} width={c.g.S - 8} height={H * 0.42} fill="#f5edd9" stroke={c.p.ink} strokeWidth={0.35} />
      </>
    );
  },
  deco: (c) => fibers(c, 16),
  front: (c) => {
    const { W, H } = c.g;
    const ys = c.t.years;
    const step = (H - 60) / Math.max(1, ys.length - 1);
    return (
      <>
        <Fit x={21} y={24} w={22} h={H * 0.55 - 12} max={30} min={9} lines={3} oneFirst v place="center" font="kai" weight={700} color={c.p.ink} tracking={0.1} lh={1.1} field="title"><TitleText c={c} /></Fit>
        <Fit x={50} y={24} w={12} h={H * 0.55 - 6} max={10} min={6.5} lines={3} oneFirst v font="kai" color={c.p.accent} lh={1.3} field="subtitle">{c.t.subtitle}</Fit>
        {ys.map((y, i) => (
          <div key={y}>
            <div className="cm-b" style={{ left: W - 32 + 'mm', top: 18 + i * step + 'mm', width: '4mm', borderTop: `0.3mm solid ${c.p.ink}` }} />
            <Txt field={"deco:year" + i} x={W - 26} y={16.4 + i * step} size={8} font="mono" color={c.p.ink}>{y}</Txt>
          </div>
        ))}
        <Pinyin c={c} x={18} y={H * 0.55 + 22} w={W - 54} h={8} color={c.p.mute} max={6} />
        <Fit x={18} y={H * 0.55 + 31} w={W - 54} h={H * 0.45 - 60} max={9.5} min={6.5} lines={3} font="kai" color={c.p.ink} lh={1.5} field="authors"><AuthorText c={c} /></Fit>
        <Press c={c} x={18} y={H - 25} w={W - 54} s={7} color={c.p.ink} size={7} font="kai" />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 40, w: c.g.W - 58, y: 26, font: 'kai', foot: { x: 36, w: c.g.W - 54 } }} />,
  spine: (c) => <StdSpine c={c} o={{ font: 'kai', top: 16, bottom: c.g.H * 0.42 + 8, max: 17 }} />,
};

/* ---------- 17 史鑑：原創銅鏡 ---------- */

function mirror(c: Ctx, cx: number, cy: number, r: number, idp: string) {
  const col = c.p.accent;
  const arcs = [];
  for (let i = 0; i < 8; i++) {
    const a0 = (i / 8) * Math.PI * 2;
    const a1 = ((i + 1) / 8) * Math.PI * 2;
    const rr = r * 0.5;
    const p0 = [cx + rr * Math.cos(a0), cy + rr * Math.sin(a0)];
    const p1 = [cx + rr * Math.cos(a1), cy + rr * Math.sin(a1)];
    arcs.push(<path key={i} d={`M${p0[0]},${p0[1]} A${rr * 0.42},${rr * 0.42} 0 0 1 ${p1[0]},${p1[1]}`} />);
  }
  const ticks = [];
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    ticks.push(<line key={i} x1={cx + r * 0.88 * Math.cos(a)} y1={cy + r * 0.88 * Math.sin(a)} x2={cx + r * 0.92 * Math.cos(a)} y2={cy + r * 0.92 * Math.sin(a)} />);
  }
  const petals = [0, 1, 2, 3].map((i) => {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const px = cx + r * 0.17 * Math.cos(a);
    const py = cy + r * 0.17 * Math.sin(a);
    return <ellipse key={i} cx={px} cy={py} rx={r * 0.09} ry={r * 0.045} transform={`rotate(${(a * 180) / Math.PI} ${px} ${py})`} />;
  });
  return (
    <g fill="none" stroke={col}>
      <circle cx={cx} cy={cy} r={r} strokeWidth={r * 0.03} />
      <circle cx={cx} cy={cy} r={r * 0.95} strokeWidth={r * 0.004} />
      {ticks.map((t) => ({ ...t, props: { ...t.props, strokeWidth: r * 0.004 } }))}
      <circle cx={cx} cy={cy} r={r * 0.86} strokeWidth={r * 0.006} />
      <circle cx={cx} cy={cy} r={r * 0.7} strokeWidth={r * 0.006} />
      <path id={idp} d={`M${cx - r * 0.75},${cy} a${r * 0.75},${r * 0.75} 0 1,1 ${r * 1.5},0 a${r * 0.75},${r * 0.75} 0 1,1 ${-r * 1.5},0`} stroke="none" />
      <text fill={col} stroke="none" style={{ fontFamily: FONT.serif }} fontSize={r * 0.085} letterSpacing={r * 0.06}>
        <textPath href={'#' + idp}>{zh(c.t, '鑑往知來　以史為鏡　明德慎行　與時偕行　鑑往知來　以史為鏡　明德慎行', '鉴往知来　以史为镜　明德慎行　与时偕行　鉴往知来　以史为镜　明德慎行')}</textPath>
      </text>
      <g strokeWidth={r * 0.008}>{arcs}</g>
      <circle cx={cx} cy={cy} r={r * 0.5} strokeWidth={r * 0.006} />
      <circle cx={cx} cy={cy} r={r * 0.3} strokeWidth={r * 0.006} />
      <g strokeWidth={r * 0.006}>{petals}</g>
      <circle cx={cx} cy={cy} r={r * 0.08} fill={col} stroke="none" />
    </g>
  );
}

export const shijian: MasterDef = {
  id: 'pcm-shijian', no: 17, zh: '史鑑', en: 'Historical Mirror', series: 'history',
  pal: { paper: '#ece6da', ink: '#2a2522', accent: '#6f5a3c', mute: '#a8977a' },
  refs: ['D07', 'E05', 'W01', 'E14'],
  deco: (c) => {
    const { W, H, S, x } = c.g;
    const r = W * 0.43;
    return (
      <>
        {mirror(c, x.front + W / 2, H * 0.5, r, c.uid + 'm1')}
        <clipPath id={c.uid + 'mb'}><rect x={x.back} y={-c.g.b} width={W} height={H + 2 * c.g.b} /></clipPath>
        <g clipPath={`url(#${c.uid}mb)`}>{mirror(c, x.back + W, H * 0.5, r, c.uid + 'm2')}</g>
        {[0.3, 0.5, 0.7, 0.86, 0.95].map((k) => (
          <g key={k} stroke={c.p.accent} strokeWidth={0.2}>
            <line x1={x.spine} x2={x.spine + S} y1={H * 0.5 - r * k} y2={H * 0.5 - r * k} />
            <line x1={x.spine} x2={x.spine + S} y1={H * 0.5 + r * k} y2={H * 0.5 + r * k} />
          </g>
        ))}
      </>
    );
  },
  front: (c) => {
    const { W, H } = c.g;
    return (
      <>
        <Fit x={18} y={11} w={W - 36} h={H * 0.5 - W * 0.43 - 20} max={24} min={11} lines={3} align="center" place="center" weight={700} color={c.p.ink} lh={1.2} field="title"><TitleText c={c} /></Fit>
        <Pinyin c={c} x={18} y={H * 0.5 - W * 0.43 - 9} w={W - 36} h={7} align="center" color={c.p.mute} max={6} />
        <Fit x={22} y={H * 0.5 + W * 0.43 + 3} w={W - 44} h={10} max={9.5} min={6.5} lines={2} align="center" color={c.p.ink} lh={1.4} field="subtitle">{c.t.subtitle}</Fit>
        <Fit x={22} y={H * 0.5 + W * 0.43 + 14} w={W - 44} h={H * 0.5 - W * 0.43 - 34} max={9} min={6} lines={2} align="center" color={c.p.accent} tracking={0.15} field="authors"><AuthorText c={c} /></Fit>
        <Press c={c} x={W / 2 - 34} y={H - 18} w={68} s={6} color={c.p.ink} size={6.6} />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 18, w: c.g.W * 0.42, y: c.g.H * 0.26, size: 7.6, code: 'bl', foot: { x: 18, w: c.g.W - 36 } }} />,
  spine: (c) => (
    <>
      <div className="cm-b" style={{ left: '3mm', top: c.g.H * 0.5 - 36 + 'mm', width: c.g.S - 6 + 'mm', height: '72mm', background: c.p.paper }} />
      <StdSpine c={c} o={{ top: c.g.H * 0.5 - 34, bottom: c.g.H * 0.5 + 34, authors: false }} />
    </>
  ),
};

/* ---------- 18 山河：跨展開的山水長圖 ---------- */

const MI_FU = 36070;
export const shanhe: MasterDef = {
  id: 'pcm-shanhe', no: 18, zh: '山河', en: 'Lands & Rivers', series: 'history',
  pal: { paper: '#f1ece1', ink: '#2b2b2b', accent: '#9b2d20', mute: '#8a8170' },
  refs: ['W05', 'E12', 'E15', 'D07'], art: ['met-36070'],
  base: (c) => {
    const { H } = c.g;
    const cv = rect(c, 'cover');
    return <rect x={cv.x} y={H * 0.32} width={cv.w} height={H * 0.65} fill="#ddd5c4" />;
  },
  deco: (c) => {
    const { H } = c.g;
    const cv = rect(c, 'cover');
    const im = img(MI_FU);
    return (
      <>
        <Pic c={c} id="pano" src={im} x={cv.x} y={H * 0.32} w={cv.w} h={H * 0.65} />
        {c.vols > 1 && spinePanorama(c, im, H * 0.32, H * 0.65)}
      </>
    );
  },
  front: (c) => {
    const { W, H } = c.g;
    return (
      <>
        <Pinyin c={c} x={18} y={9} w={W - 36} h={6} color={c.p.mute} max={6} join />
        <Fit x={18} y={16} w={W - 36} h={H * 0.32 - 38} max={34} min={13} lines={3} weight={700} color={c.p.ink} lh={1.15} place="end" field="title"><TitleText c={c} /></Fit>
        <Fit x={18} y={H * 0.32 - 21} w={W - 36} h={10} max={9.5} min={6.5} lines={2} color={c.p.ink} lh={1.4} field="subtitle">{c.t.subtitle}</Fit>
        <Fit x={18} y={H * 0.32 - 10} w={W * 0.55} h={7} max={8.5} min={6} lines={2} color={c.p.accent} tracking={0.12} field="authors"><AuthorText c={c} /></Fit>
        <Press c={c} x={W * 0.55 + 22} y={H * 0.32 - 10.5} w={W * 0.45 - 40} s={6} layout="rowR" color={c.p.ink} size={6.2} />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 20, w: c.g.W - 40, y: 14, size: 7.4, head: false, box: { background: 'rgba(241,236,225,.9)', padding: '3mm' } }} />,
  spine: (c) => (
    <>
      <div className="cm-b" style={{ left: '4mm', top: '10mm', width: c.g.S - 8 + 'mm', height: c.g.H * 0.52 + 'mm', background: c.p.paper }} />
      <StdSpine c={c} o={{ top: 14, authors: false, foot: c.g.H * 0.52 + 8 }} />
    </>
  ),
  flapF: (c) => <StdFlapF c={c} o={{ top: 22, bottom: c.g.H * 0.32 - 4 }} />,
  flapB: (c) => <StdFlapB c={c} o={{ top: 22, box: { background: 'rgba(241,236,225,.9)', padding: '2mm' } }} />,
};

/* ---------- 19 文脈：縱向紋樣序列 ---------- */

function unit(kind: number, x: number, y: number, s: number, col: string) {
  const sw = s * 0.045;
  const p = s * 0.12;
  const a = x + p;
  const b = y + p;
  const w = s - 2 * p;
  switch (kind % 4) {
    case 0: {
      // 雷紋：方形迴旋
      let d = `M${a},${b + w}`;
      const st = w / 7;
      const pts: [number, number][] = [[a, b], [a + w, b], [a + w, b + w - st], [a + st, b + w - st], [a + st, b + st], [a + w - st, b + st], [a + w - st, b + w - 2 * st], [a + 2 * st, b + w - 2 * st], [a + 2 * st, b + 2 * st], [a + w - 2 * st, b + 2 * st], [a + w - 2 * st, b + w - 3 * st], [a + 3 * st, b + w - 3 * st], [a + 3 * st, b + 3 * st]];
      for (const [px, py] of pts) d += ` L${px},${py}`;
      return <path d={d} fill="none" stroke={col} strokeWidth={sw} />;
    }
    case 1: {
      // 雲紋：一對相反的渦卷
      const r = w / 4;
      return (
        <g fill="none" stroke={col} strokeWidth={sw}>
          <path d={`M${a},${b + w / 2} C${a},${b} ${a + w / 2},${b} ${a + w / 2},${b + w / 4} S${a + r},${b + w / 2} ${a + r * 1.3},${b + w / 4}`} />
          <path d={`M${a + w},${b + w / 2} C${a + w},${b + w} ${a + w / 2},${b + w} ${a + w / 2},${b + (3 * w) / 4} S${a + w - r},${b + w / 2} ${a + w - r * 1.3},${b + (3 * w) / 4}`} />
          <path d={`M${a},${b + w / 2} L${a + w},${b + w / 2}`} strokeWidth={sw * 0.5} />
        </g>
      );
    }
    case 2: {
      // 回紋：T 形鑰紋
      const q = w / 5;
      return <path d={`M${a},${b + w} V${b} H${a + w} V${b + 3 * q} H${a + q * 2} V${b + 2 * q} H${a + 3 * q} V${b + q} H${a + q} V${b + 4 * q} H${a + w}`} fill="none" stroke={col} strokeWidth={sw} />;
    }
    default:
      // 菱格點紋
      return (
        <g fill="none" stroke={col} strokeWidth={sw}>
          <path d={`M${a + w / 2},${b} L${a + w},${b + w / 2} L${a + w / 2},${b + w} L${a},${b + w / 2} Z`} />
          <path d={`M${a + w / 2},${b + w * 0.22} L${a + w * 0.78},${b + w / 2} L${a + w / 2},${b + w * 0.78} L${a + w * 0.22},${b + w / 2} Z`} />
          <circle cx={a + w / 2} cy={b + w / 2} r={w * 0.07} fill={col} />
        </g>
      );
  }
}

function patternColumn(c: Ctx, x0: number, w: number) {
  const { H, b } = c.g;
  const out = [];
  let i = 0;
  for (let y = -b; y < H + b; y += w, i++) out.push(<g key={i}>{unit(i, x0, y, w, c.p.accent)}</g>);
  return out;
}

export const wenmai: MasterDef = {
  id: 'pcm-wenmai', no: 19, zh: '文脈', en: 'Cultural Lineage', series: 'history',
  pal: { paper: '#f2ede2', ink: '#2a2a2a', accent: '#7b2f26', mute: '#c9bba0' },
  refs: ['D06', 'W10', 'E18'],
  base: (c) => {
    const { W, H, b, x } = c.g;
    const cw = W * 0.22;
    return (
      <>
        <rect x={x.front} y={-b} width={cw} height={H + 2 * b} fill="#e7dcc6" />
        <rect x={x.back + W - cw} y={-b} width={cw} height={H + 2 * b} fill="#e7dcc6" />
      </>
    );
  },
  deco: (c) => {
    const { W, x } = c.g;
    const cw = W * 0.22;
    return (
      <>
        {patternColumn(c, x.front, cw)}
        {patternColumn(c, x.back + W - cw, cw)}
      </>
    );
  },
  front: (c) => {
    const { W, H } = c.g;
    const l = W * 0.3;
    return (
      <>
        <Pinyin c={c} x={l} y={H * 0.3 - 14} w={W - l - 16} h={12} align="right" place="end" color={c.p.accent} max={6} />
        <Fit x={l} y={H * 0.3} w={W - l - 16} h={H * 0.26} max={30} min={12} lines={4} weight={700} color={c.p.ink} align="right" lh={1.2} field="title"><TitleText c={c} /></Fit>
        <Fit x={l} y={H * 0.58} w={W - l - 16} h={14} max={9.5} min={6.5} lines={3} color={c.p.ink} align="right" lh={1.45} field="subtitle">{c.t.subtitle}</Fit>
        <Fit x={l} y={H * 0.65} w={W - l - 16} h={12} max={9} min={6} lines={3} color={c.p.accent} align="right" tracking={0.1} field="authors"><AuthorText c={c} /></Fit>
        <Press c={c} x={l} y={H - 24} w={W - l - 16} s={7} layout="rowR" color={c.p.ink} size={6.6} />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 18, w: c.g.W * 0.78 - 30, y: 26 }} />,
  spine: (c) => <StdSpine c={c} />,
};

/* ---------- 20 金石：拓片上 60%，書名跨黑白分界 ---------- */

const STELE = 64022;
export const jinshi: MasterDef = {
  id: 'pcm-jinshi', no: 20, zh: '金石', en: 'Epigraphy', series: 'history',
  pal: { paper: '#f4f2ee', ink: '#121212', accent: '#8f1d1d', mute: '#777' },
  refs: ['E02', 'D07', 'E13'], art: ['met-64022'],
  base: (c) => {
    const { W, H, b, x } = c.g;
    const fr = rect(c, 'front');
    return (
      <>
        <rect x={fr.x} y={-b} width={fr.w} height={H * 0.6 + b} fill="#161616" />
        <rect x={x.spine} y={-b} width={c.g.S} height={H * 0.6 + b} fill="#161616" />
        <rect x={x.back + W - 22} y={-b} width={22} height={H * 0.6 + b} fill="#161616" />
      </>
    );
  },
  deco: (c) => {
    const { W, H, b, x } = c.g;
    const fr = rect(c, 'front');
    const im = img(STELE);
    return (
      <>
        <Pic c={c} id="main" src={im} x={fr.x} y={-b} w={fr.w} h={H * 0.6 + b} pos="xMidYMin" />
        <Pic c={c} id="back" src={im} x={x.back + W - 22} y={-b} w={22 + c.g.S} h={H * 0.6 + b} pos="xMinYMid" opacity={0.85} />
        <rect x={x.back + W - 22} y={-b} width={fr.x + fr.w - (x.back + W - 22)} height={H * 0.6 + b} fill="#0b0b0b" opacity={0.5} />
      </>
    );
  },
  front: (c) => {
    const { W, H } = c.g;
    const y = H * 0.6 - 24;
    const cut = H * 0.6 - y;
    // 書名跨黑白分界：上半淺色、下半深色（上半是同一元素的疊印副本）
    const title = (color: string, clip: string, ghost: boolean) => (
      <Fit x={12} y={y} w={W - 24} h={48} max={64} min={20} lines={3} weight={900} color={color} align="center" place="center" lh={1.05} field="title" ghost={ghost} style={{ clipPath: clip, padding: '0 2mm' }}><TitleText c={c} /></Fit>
    );
    return (
      <>
        {title(c.p.ink, `inset(${cut}mm 0 0 0)`, false)}
        {title('#f6f3ec', `inset(0 0 calc(100% - ${cut}mm) 0)`, true)}
        <Pinyin c={c} x={18} y={H * 0.6 + 25} w={W - 36} h={5} align="center" color={c.p.mute} max={6} join />
        <Fit x={18} y={H * 0.6 + 31} w={W - 36} h={11} max={10} min={7} lines={2} align="center" color={c.p.ink} lh={1.4} field="subtitle">{c.t.subtitle}</Fit>
        <Fit x={18} y={H * 0.6 + 43} w={W - 36} h={H * 0.4 - 70} max={9} min={6} lines={2} align="center" color={c.p.accent} tracking={0.2} field="authors"><AuthorText c={c} /></Fit>
        <Press c={c} x={18} y={H - 25} w={W - 36} s={6} layout="col" color={c.p.ink} size={6.4} />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 20, w: c.g.W - 54, y: 26 }} />,
  spine: (c) => <StdSpine c={c} o={{ color: '#f6f3ec', top: 14, bottom: c.g.H * 0.6 - 6, logoColor: c.p.ink, volColor: c.p.ink }} />,
};

/* ---------- 21 長卷：貫穿勒口的圖卷帶 ---------- */

const SCROLL = 36019;
export const changjuan: MasterDef = {
  id: 'pcm-changjuan', no: 21, zh: '長卷', en: 'Chronicle', series: 'history',
  pal: { paper: '#efe9dd', ink: '#2a2622', accent: '#7d2a1f', mute: '#a99c86' },
  refs: ['E15', 'W05', 'E12', 'D16'], art: ['met-36019'],
  base: (c) => {
    const a = rect(c, 'all');
    return (
      <>
        <rect x={a.x} y={c.g.H * 0.33} width={a.w} height={c.g.H * 0.4} fill="#cfc4ae" />
        <line x1={a.x} x2={a.x + a.w} y1={c.g.H * 0.33 - 1.2} y2={c.g.H * 0.33 - 1.2} stroke={c.p.accent} strokeWidth={0.3} />
        <line x1={a.x} x2={a.x + a.w} y1={c.g.H * 0.73 + 1.2} y2={c.g.H * 0.73 + 1.2} stroke={c.p.accent} strokeWidth={0.3} />
      </>
    );
  },
  deco: (c) => {
    const a = rect(c, 'all');
    const im = img(SCROLL);
    return (
      <>
        <Pic c={c} id="pano" src={im} x={a.x} y={c.g.H * 0.33} w={a.w} h={c.g.H * 0.4} />
        {c.vols > 1 && spinePanorama(c, im, c.g.H * 0.33, c.g.H * 0.4)}
      </>
    );
  },
  front: (c) => {
    const { W, H } = c.g;
    return (
      <>
        <Pinyin c={c} x={18} y={12} w={W - 36} h={8} color={c.p.accent} max={6} />
        <Fit x={18} y={21} w={W - 36} h={H * 0.33 - 34} max={30} min={12} lines={3} weight={700} color={c.p.ink} lh={1.18} place="end" field="title"><TitleText c={c} /></Fit>
        <Fit x={18} y={H * 0.33 - 12} w={W - 36} h={9} max={9} min={6} lines={2} color={c.p.ink} lh={1.3} field="subtitle">{c.t.subtitle}</Fit>
        <Fit x={18} y={H * 0.73 + 6} w={W - 36} h={H * 0.27 - 34} max={10} min={6.5} lines={3} color={c.p.ink} tracking={0.12} field="authors"><AuthorText c={c} /></Fit>
        <Press c={c} x={18} y={H - 24} w={W - 36} s={7} color={c.p.ink} size={7} />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 20, w: c.g.W - 40, y: 14, size: 7.2, head: false, box: { background: 'rgba(239,233,221,.9)', padding: '3mm' } }} />,
  spine: (c) => <StdSpine c={c} o={{ top: 14, bottom: c.g.H * 0.33 - 4, authors: false, volY: c.g.H * 0.75 }} />,
  flapF: (c) => <StdFlapF c={c} o={{ top: 16, bottom: c.g.H - 14, split: [c.g.H * 0.33 - 4, c.g.H * 0.73 + 5] }} />,
  flapB: (c) => <StdFlapB c={c} o={{ top: 16, split: [c.g.H * 0.33 - 4, c.g.H * 0.73 + 5] }} />,
};

/* ---------- 22 遺韻：博物館圖錄式文物框 ---------- */

const DING = 61239;
const DING2 = 49393;
export const yiyun: MasterDef = {
  id: 'pcm-yiyun', no: 22, zh: '遺韻', en: 'Heritage', series: 'history',
  pal: { paper: '#e9e6df', ink: '#1e1e1e', accent: '#7a6a55', mute: '#8a8a8a' },
  refs: ['D07', 'E05', 'E14'], art: ['met-61239', 'met-49393'],
  base: (c) => {
    const { W, H, S, x } = c.g;
    const fw = W * 0.55;
    return (
      <>
        <rect x={x.front + (W - fw) / 2} y={H * 0.15} width={fw} height={fw * 1.33} fill="#d9d6cf" />
        <rect x={x.back + (W - 64) / 2} y={22} width={64} height={48} fill="#d9d6cf" />
        <line x1={x.spine + S / 2} x2={x.spine + S / 2} y1={14} y2={H * 0.2} stroke={c.p.mute} strokeWidth={0.15} />
      </>
    );
  },
  deco: (c) => {
    const { W, H, x } = c.g;
    const fw = W * 0.55;
    return (
      <>
        <Pic c={c} id="main" src={img(DING)} x={x.front + (W - fw) / 2} y={H * 0.15} w={fw} h={fw * 1.33} />
        <Pic c={c} id="back" src={img(DING2)} x={x.back + (W - 64) / 2} y={22} w={64} h={48} />
      </>
    );
  },
  front: (c) => {
    const { W, H } = c.g;
    const fw = W * 0.55;
    const y = H * 0.15 + fw * 1.33 + 9;
    return (
      <>
        <Pinyin c={c} x={(W - fw) / 2 - 6} y={H * 0.15 - 10} w={fw + 12} h={8} align="center" place="end" color={c.p.mute} max={5.5} />
        <Fit x={(W - fw) / 2 - 6} y={y - 3} w={fw + 12} h={15} max={13} min={8} lines={3} align="center" weight={600} color={c.p.ink} lh={1.25} field="title"><TitleText c={c} /></Fit>
        <Fit x={(W - fw) / 2 - 8} y={y + 13} w={fw + 16} h={9} max={7.5} min={6} lines={2} align="center" color={c.p.ink} lh={1.4} field="subtitle">{c.t.subtitle}</Fit>
        <Fit x={(W - fw) / 2 - 8} y={y + 23} w={fw + 16} h={7} max={7.5} min={5.5} lines={2} align="center" color={c.p.accent} tracking={0.15} field="authors"><AuthorText c={c} /></Fit>
        <Press c={c} x={20} y={H - 25} w={W - 40} s={5} layout="col" color={c.p.ink} size={6.2} tracking={0.3} />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 30, w: c.g.W - 60, y: 82, size: 7.6, align: 'center' }} />,
  spine: (c) => <StdSpine c={c} o={{ top: c.g.H * 0.22, weight: 500 }} />,
};
