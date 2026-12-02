import { LAND_LAT0, LAND_LON0, LAND_ROWS, LAND_STEP } from '../../../interior/masters/worldDots';
import { img } from '../artworks';
import { AuthorsBlock, AuthorText, B, Fit, FONT, Pic, Pinyin, Plate, Press, rect, StdBack, StdFlapB, StdFlapF, StdSpine, TitleText } from '../kit';
import type { Ctx, MasterDef } from '../types';

/* ---------- 30 寰域：三段橫向分割 ---------- */

/** 封底深色段：以紅帶為地平線的透視網格（橫線越近地平線越密，縱線收向中央消失點），止於資訊區上方 */
function horizonGrid(c: Ctx) {
  const { W, H, x } = c.g;
  const top = H * 0.55;
  const bot = H - 46;
  const cx = x.back + W / 2;
  const id = c.uid + 'hz';
  const out = [];
  for (let i = 1; i <= 9; i++) {
    const y = top + (bot - top) * Math.pow(i / 9, 1.8);
    out.push(<line key={'h' + i} x1={x.back} x2={x.back + W} y1={y} y2={y} />);
  }
  for (let i = -8; i <= 8; i++) {
    out.push(<line key={'v' + i} x1={cx + i * 1.6} y1={top} x2={cx + i * W * 0.16} y2={bot} />);
  }
  return (
    <>
      <linearGradient id={id} x1={0} x2={0} y1={0} y2={1}>
        <stop offset={0} stopColor="#e3e7ea" stopOpacity={0.55} />
        <stop offset={1} stopColor="#e3e7ea" stopOpacity={0.08} />
      </linearGradient>
      <clipPath id={id + 'c'}><rect x={x.back} y={top} width={W} height={bot - top} /></clipPath>
      <g stroke={`url(#${id})`} strokeWidth={0.22} clipPath={`url(#${id}c)`}>{out}</g>
      <circle cx={cx} cy={top} r={1.4} fill={c.p.accent} />
    </>
  );
}

export const huanyu: MasterDef = {
  id: 'pcm-huanyu', no: 30, zh: '寰域', en: 'Horizon', series: 'global',
  pal: { paper: '#fbfaf7', ink: '#141414', accent: '#d1432b', mute: '#20303f' },
  refs: ['W06', 'W07', 'W11'],
  base: (c) => {
    const a = rect(c, 'all');
    const { H } = c.g;
    return (
      <>
        <rect x={a.x} y={H * 0.45} width={a.w} height={H * 0.1} fill={c.p.accent} />
        <rect x={a.x} y={H * 0.55} width={a.w} height={H * 0.45 + c.g.b} fill={c.p.mute} />
        {horizonGrid(c)}
      </>
    );
  },
  front: (c) => {
    const { W, H } = c.g;
    return (
      <>
        <Pinyin c={c} x={16} y={14} w={W - 32} h={10} font="sans" color={c.p.ink} tracking={0.02} max={9} min={5} />
        <Fit x={16} y={26} w={W - 32} h={H * 0.45 - 34} max={40} min={14} lines={4} font="sans" weight={700} color={c.p.ink} lh={1.1} place="end" field="title"><TitleText c={c} /></Fit>
        <Fit x={16} y={H * 0.45 + 3} w={W - 32} h={H * 0.1 - 6} max={9.5} min={6} lines={2} font="sans" color="#fff" lh={1.3} place="center" field="subtitle">{c.t.subtitle}</Fit>
        <Fit x={16} y={H * 0.55 + 10} w={W - 32} h={H * 0.45 - 40} max={12} min={7} lines={6} font="sans" weight={600} color="#f2f2ee" lh={1.4} field="authors"><AuthorsBlock c={c} /></Fit>
        <Press c={c} x={16} y={H - 22} w={W - 32} s={8} color="#e3e7ea" size={7.2} font="sans" />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 18, y: 18, w: c.g.W - 36, font: 'sans', size: 9, quote: true, textBottom: c.g.H * 0.45 - 6, info: '#f2f2ee', dark: true }} />,
  flapF: (c) => <StdFlapF c={c} o={{ font: 'sans', top: 16, box: { background: c.p.paper, padding: '2mm' } }} />,
  flapB: (c) => <StdFlapB c={c} o={{ font: 'sans', top: 16, box: { background: c.p.paper, padding: '2mm' } }} />,
  spine: (c) => <StdSpine c={c} o={{ font: 'sans', weight: 700 }} />,
};

/* ---------- 31 經界：經緯網＋右緣標題區 ---------- */

export const jingjie: MasterDef = {
  id: 'pcm-jingjie', no: 31, zh: '經界', en: 'Meridian', series: 'global',
  pal: { paper: '#efeee8', ink: '#1b2733', accent: '#b8442f', mute: '#9aa6b2' },
  refs: ['E11', 'D13', 'W13'],
  base: (c) => {
    const { H, b, total, x, W } = c.g;
    const k = (total + 2 * b) / 360;
    const cx = x.spine + c.g.S / 2;
    const cy = H / 2;
    const lon = (d: number) => cx + d * k;
    const lat = (d: number) => cy - d * k;
    const out = [];
    for (let d = -180; d <= 180; d += 15) out.push(<line key={'m' + d} x1={lon(d)} x2={lon(d)} y1={-b} y2={H + b} stroke={c.p.mute} strokeWidth={d === 0 ? 0.35 : 0.15} />);
    for (let d = -75; d <= 75; d += 15) out.push(<line key={'p' + d} x1={-b} x2={total + b} y1={lat(d)} y2={lat(d)} stroke={c.p.mute} strokeWidth={d === 0 ? 0.35 : 0.15} />);
    for (let d = -180; d <= 180; d += 5) {
      const big = d % 15 === 0;
      out.push(<line key={'t' + d} x1={lon(d)} x2={lon(d)} y1={cy - (big ? 1.6 : 0.8)} y2={cy + (big ? 1.6 : 0.8)} stroke={c.p.ink} strokeWidth={0.12} />);
    }
    for (let d = -75; d <= 75; d += 5) out.push(<line key={'u' + d} x1={cx - 0.8} x2={cx + 0.8} y1={lat(d)} y2={lat(d)} stroke={c.p.ink} strokeWidth={0.12} />);
    for (let d = -165; d <= 165; d += 30) out.push(<text key={'l' + d} x={lon(d) + 0.8} y={cy - 1.6} fontSize={2.1} fill={c.p.ink} fontFamily={FONT.mono}>{Math.abs(d)}°{d < 0 ? 'W' : d > 0 ? 'E' : ''}</text>);
    for (let d = -60; d <= 60; d += 30) if (d) out.push(<text key={'a' + d} x={x.front + 4} y={lat(d) - 0.8} fontSize={2.1} fill={c.p.ink} fontFamily={FONT.mono}>{Math.abs(d)}°{d < 0 ? 'S' : 'N'}</text>);
    out.push(<rect key="strip" x={x.front + W - 34} y={-b} width={34} height={H + 2 * b} fill={c.p.paper} opacity={0.94} />);
    out.push(<line key="sl" x1={x.front + W - 34} x2={x.front + W - 34} y1={-b} y2={H + b} stroke={c.p.accent} strokeWidth={0.5} />);
    return out;
  },
  front: (c) => {
    const { W, H } = c.g;
    return (
      <>
        <Fit x={W - 20} y={16} w={12} h={H * 0.62} max={30} min={9} lines={2} oneFirst v place="center" weight={700} color={c.p.ink} tracking={0.08} lh={1.05} field="title"><TitleText c={c} /></Fit>
        <Pinyin c={c} x={W - 31} y={16} w={9} h={H * 0.62} v place="center" font="sans" color={c.p.accent} lh={1.1} max={11} min={4.5} lines={2} oneFirst join />
        <Fit x={W - 31} y={H * 0.62 + 20} w={22} h={H * 0.38 - 47} max={8.5} min={6} lines={3} oneFirst v font="sans" color={c.p.ink} lh={1.35} field="authors"><AuthorText c={c} max={3} /></Fit>
        <Press c={c} x={W - 33} y={H - 25} w={29} s={6} layout="col" color={c.p.ink} size={5.6} font="sans" />
        <Fit x={14} y={H - 26} w={W - 54} h={12} max={8.5} min={6} lines={2} font="sans" color={c.p.ink} lh={1.4} place="end" field="subtitle">{c.t.subtitle}</Fit>
      </>
    );
  },
  back: (c) => (
    <>
      <StdBack c={c} o={{ clear: true, x: 14, w: c.g.W - 28, y: 20, font: 'sans', size: 7.6, box: { background: 'rgba(239,238,232,.94)', padding: '5mm 6mm' }, infoBox: { background: 'rgba(239,238,232,.94)' } }} />
    </>
  ),
  spine: (c) => (
    <>
      <StdSpine c={c} />
    </>
  ),
};

/* ---------- 32 匯流：四邊射入、匯於一點 ---------- */

export const huiliu: MasterDef = {
  id: 'pcm-huiliu', no: 32, zh: '匯流', en: 'Nexus', series: 'global',
  pal: { paper: '#f2f0ea', ink: '#1a1a1a', accent: '#1d4e89', mute: '#d0582c' },
  refs: ['W13', 'D04', 'D13'],
  deco: (c) => {
    const { W, H, b, total, x } = c.g;
    const px = x.front + W * 0.72;
    const py = H * 0.28;
    const src: [number, number][] = [];
    for (let i = 0; i < 7; i++) src.push([x.back + (W * (i + 0.5)) / 7, -b]);
    for (let i = 0; i < 6; i++) src.push([x.front + (W * (i + 0.5)) / 6, H + b]);
    for (let i = 0; i < 5; i++) src.push([x.back + (W * (i + 0.5)) / 5, H + b]);
    for (let i = 0; i < 5; i++) src.push([total + b, (H * (i + 0.5)) / 5]);
    for (let i = 0; i < 4; i++) src.push([-b, (H * (i + 0.5)) / 4]);
    const cols = [c.p.ink, c.p.accent, c.p.mute];
    return (
      <g>
        {src.map(([sx, sy], i) => <line key={i} x1={sx} y1={sy} x2={px} y2={py} stroke={cols[i % 3]} strokeWidth={i % 3 === 0 ? 0.35 : 0.6} />)}
        <circle cx={px} cy={py} r={2.4} fill={c.p.paper} stroke={c.p.ink} strokeWidth={0.4} />
      </g>
    );
  },
  front: (c) => {
    const { W, H } = c.g;
    return (
      <>
        <div className="cm-b" style={{ left: '10mm', top: H * 0.6 + 'mm', width: W * 0.66 + 'mm', height: H * 0.4 - 10 + 'mm', background: c.p.paper }} />
        <Pinyin c={c} x={14} y={H * 0.6 + 3} w={W * 0.62} h={7} font="sans" color={c.p.accent} max={5.5} />
        <Fit x={14} y={H * 0.6 + 11} w={W * 0.62} h={H * 0.4 - 55} max={28} min={11} lines={4} font="sans" weight={700} color={c.p.ink} lh={1.15} place="end" field="title"><TitleText c={c} /></Fit>
        <Fit x={14} y={H - 43} w={W * 0.62} h={10} max={8.5} min={6} lines={2} font="sans" color={c.p.ink} lh={1.4} field="subtitle">{c.t.subtitle}</Fit>
        <Fit x={14} y={H - 32} w={W * 0.62} h={8} max={8.5} min={6} lines={2} font="sans" weight={600} color={c.p.accent} field="authors"><AuthorText c={c} /></Fit>
        <Press c={c} x={14} y={H - 21.5} w={W * 0.62} s={6} color={c.p.ink} size={6.2} font="sans" />
      </>
    );
  },
  back: (c) => (
    <>
      <StdBack c={c} o={{ clear: true, x: 16, w: c.g.W - 32, y: 22, font: 'sans', size: 7.6, box: { background: c.p.paper, padding: '4mm' }, infoBox: { background: c.p.paper } }} />
    </>
  ),
  spine: (c) => (
    <>
      <StdSpine c={c} o={{ font: 'sans', weight: 700 }} />
    </>
  ),
};

/* ---------- 33 寰圖：2×3 模組＋點陣世界地圖 ---------- */

const LAND: [number, number][] = (() => {
  const out: [number, number][] = [];
  LAND_ROWS.forEach((row, r) => {
    const bits = [...row].map((h) => parseInt(h, 16).toString(2).padStart(4, '0')).join('');
    for (let i = 0; i < bits.length; i++) if (bits[i] === '1') out.push([LAND_LON0 + i * LAND_STEP, LAND_LAT0 - r * LAND_STEP]);
  });
  return out;
})();

/** 以經緯度取樣的陸地點陣，lon0/lat0 為視窗左上角，k 為每度毫米數。 */
function dots(c: Ctx, x: number, y: number, w: number, h: number, lon0: number, lat0: number, k: number, hi?: [number, number, number, number]) {
  const id = `${c.uid}-d${Math.round(x)}-${Math.round(y)}`;
  return (
    <g>
      <clipPath id={id}><rect x={x} y={y} width={w} height={h} /></clipPath>
      <g clipPath={`url(#${id})`}>
        {LAND.map(([lo, la], i) => {
          const px = x + (lo - lon0) * k;
          const py = y + (lat0 - la) * k;
          if (px < x - 2 || px > x + w + 2 || py < y - 2 || py > y + h + 2) return null;
          const on = hi && lo >= hi[0] && lo <= hi[1] && la >= hi[2] && la <= hi[3];
          return <circle key={i} cx={px} cy={py} r={LAND_STEP * k * 0.36} fill={on ? c.p.accent : c.p.ink} />;
        })}
      </g>
    </g>
  );
}

export const huantu: MasterDef = {
  id: 'pcm-huantu', no: 33, zh: '寰圖', en: 'Atlas', series: 'global',
  pal: { paper: '#f1efe9', ink: '#1b2a3a', accent: '#c2452d', mute: '#dfe3e6' },
  refs: ['E11', 'D13', 'W13'], art: ['data-natural-earth-land'],
  base: (c) => {
    const { W, H, x } = c.g;
    const m = 12;
    const gw = (W - 2 * m - 4) / 2;
    const gh = (H - 2 * m - 8) / 3;
    const cell = (i: number, j: number) => ({ x: x.front + m + i * (gw + 4), y: m + j * (gh + 4) });
    return (
      <>
        {[[1, 0], [0, 1], [1, 2]].map(([i, j]) => <rect key={`${i}${j}`} {...cell(i!, j!)} width={gw} height={gh} fill={c.p.mute} />)}
        {[[0, 0], [1, 1], [0, 2]].map(([i, j]) => <rect key={'o' + i + j} {...cell(i!, j!)} width={gw} height={gh} fill="none" stroke={c.p.ink} strokeWidth={0.2} />)}
        <rect x={x.back + 20} y={20} width={W - 40} height={(W - 40) / 2} fill={c.p.mute} />
      </>
    );
  },
  deco: (c) => {
    const { W, H, S, x } = c.g;
    const m = 12;
    const gw = (W - 2 * m - 4) / 2;
    const gh = (H - 2 * m - 8) / 3;
    const k = gw / 70;
    return (
      <>
        {dots(c, x.front + m + gw + 4, m, gw, gh, 70, 55, k, [98, 124, 20, 42])}
        {dots(c, x.front + m, m + gh + 4, gw, gh, -20, 40, k)}
        {dots(c, x.front + m + gw + 4, m + 2 * (gh + 4), gw, gh, -120, 20, k)}
        {dots(c, x.back + 20, 20, W - 40, (W - 40) / 2, -180, 90, (W - 40) / 360, [73, 135, 18, 54])}
        {dots(c, x.spine + 4, 14, S - 8, H - 50, 95, 82, (S - 8) / 22)}
      </>
    );
  },
  front: (c) => {
    const { W, H } = c.g;
    const m = 12;
    const gw = (W - 2 * m - 4) / 2;
    const gh = (H - 2 * m - 8) / 3;
    return (
      <>
        <Fit x={m + 4} y={m + 4} w={gw - 8} h={gh - 20} max={22} min={9} lines={5} font="sans" weight={700} color={c.p.ink} lh={1.15} field="title"><TitleText c={c} /></Fit>
        <Fit x={m + 4} y={m + gh - 15} w={gw - 8} h={11} max={7.5} min={5.5} lines={3} font="sans" color={c.p.ink} lh={1.35} field="subtitle">{c.t.subtitle}</Fit>
        <Pinyin c={c} x={m + gw + 8} y={m + gh + 8} w={gw - 8} h={gh - 8} font="sans" color={c.p.ink} place="end" max={6.5} lines={6} />
        <Fit x={m + 4} y={m + 2 * (gh + 4) + 4} w={gw - 8} h={gh - 24} max={9} min={6} lines={7} font="sans" weight={600} color={c.p.ink} lh={1.45} field="authors"><AuthorsBlock c={c} /></Fit>
        <Press c={c} x={m + 4} y={H - m - 14} w={gw - 8} s={6} color={c.p.ink} size={6} font="sans" />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ clear: true, x: 20, w: c.g.W - 40, y: 20 + (c.g.W - 40) / 2 + 10, font: 'sans', size: 7.6 }} />,
  spine: (c) => <StdSpine c={c} o={{ font: 'sans', weight: 700 }} />,
};

/* ---------- 34 遠見：上 62% 攝影視窗 ---------- */

const PHOTO = 288555;
export const yuanjian: MasterDef = {
  id: 'pcm-yuanjian', no: 34, zh: '遠見', en: 'Insight', series: 'global',
  pal: { paper: '#fbfaf6', ink: '#151515', accent: '#2e5c8a', mute: '#8b8b8b' },
  refs: ['W07', 'W06', 'W11'], art: ['met-288555'],
  spineBg: (c) => c.p.accent,
  spineBand: (c) => c.p.ink,
  base: (c) => {
    const { W, H, x, b } = c.g;
    const fr = rect(c, 'front');
    return (
      <>
        <rect x={fr.x} y={-b} width={fr.w} height={H * 0.62 + b} fill="#cbbfa8" />
        <rect x={x.back} y={-b} width={W} height={H * 0.3 + b} fill="#cbbfa8" />
        <rect x={x.spine} y={-b} width={c.g.S} height={H * 0.62 + b} fill={c.p.accent} />
      </>
    );
  },
  deco: (c) => {
    const { W, H, x, b } = c.g;
    const fr = rect(c, 'front');
    const im = img(PHOTO);
    return (
      <>
        <Pic c={c} id="main" src={im} x={fr.x} y={-b} w={fr.w} h={H * 0.62 + b} pos="xMidYMid" />
        <Pic c={c} id="back" src={im} x={x.back} y={-b} w={W} h={H * 0.3 + b} pos="xMidYMid" />
      </>
    );
  },
  front: (c) => {
    const { W, H } = c.g;
    const y = H * 0.62;
    return (
      <>
        <Fit x={16} y={y + 6} w={W - 32} h={26} max={26} min={11} lines={4} font="sans" weight={600} color={c.p.ink} lh={1.12} field="title"><TitleText c={c} /></Fit>
        <Fit x={16} y={y + 33} w={W - 32} h={9} max={9} min={6.5} lines={2} font="sans" color={c.p.ink} lh={1.3} field="subtitle">{c.t.subtitle}</Fit>
        <Pinyin c={c} x={16} y={y + 43} w={W - 32} h={8} font="sans" color={c.p.mute} max={6.5} lh={1.3} />
        <Fit x={16} y={H - 24} w={W * 0.5 - 18} h={9} max={9.5} min={6} lines={2} font="sans" weight={600} color={c.p.ink} place="end" field="authors"><AuthorText c={c} sep=" · " /></Fit>
        <Press c={c} x={W * 0.5} y={H - 23.5} w={W * 0.5 - 16} s={8} layout="rowR" color={c.p.ink} size={6} font="sans" />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 18, w: c.g.W - 36, y: c.g.H * 0.3 + 10, font: 'sans', size: 7.8 }} />,
  spine: (c) => <StdSpine c={c} o={{ font: 'sans', weight: 600, color: '#ffffff', logoColor: '#ffffff', red: false, volColor: '#ffffff' }} />,
};

/* ---------- 35 同道：深藍書名框＋沃爾帕托《雅典學院》版畫 ---------- */

const ATHENS = 716834;

function athensBox(c: Ctx) {
  const { W, H } = c.g;
  const m = 12;
  const iw = W - 2 * m;
  const th = H * 0.34;
  const ph = iw / (2000 / 1395);
  return { m, iw, th, py: m + th + 4, ph };
}

export const tongdao: MasterDef = {
  id: 'pcm-tongdao', no: 35, zh: '同道', en: 'Forum', series: 'global',
  pal: { paper: '#ece8e0', ink: '#1f2a44', accent: '#e3b23c', mute: '#c8c1b3' },
  refs: ['W04', 'D04', 'W15'], art: ['met-716834'],
  spineBg: (c) => c.p.ink,
  htmlBase: (c) => {
    const { m, iw, py, ph } = athensBox(c);
    const { x, S, H, b } = c.g;
    const sy = m + H * 0.24 + 4;
    return (
      <>
        <B x={x.spine} y={-b} w={S} h={H + 2 * b} style={{ background: c.p.ink }} />
        <B x={x.front + m - 0.2} y={py - 0.2} w={iw + 0.4} h={ph + 0.4} style={{ border: `0.2mm solid ${c.p.ink}` }} />
        <B x={x.back + m - 0.2} y={sy - 0.2} w={iw + 0.4} h={26.4} style={{ border: `0.2mm solid ${c.p.ink}` }} />
      </>
    );
  },
  htmlDeco: (c) => {
    const { m, iw, py, ph } = athensBox(c);
    const sy = m + c.g.H * 0.24 + 4;
    return (
      <>
        <Plate id="main" src={img(ATHENS)} x={c.g.x.front + m} y={py} w={iw} h={ph} style={{ mixBlendMode: 'multiply' }} />
        <Plate id="back" src={img(ATHENS)} x={c.g.x.back + m} y={sy} w={iw} h={26} pos="50% 58%" style={{ mixBlendMode: 'multiply', backgroundSize: '210% auto' }} />
      </>
    );
  },
  front: (c) => {
    const { H } = c.g;
    const { m, iw, th, py, ph } = athensBox(c);
    const ay = py + ph + 5;
    return (
      <>
        <B x={m} y={m} w={iw} h={th} style={{ background: c.p.ink }} />
        <B x={m} y={m + th - 1.6} w={iw} h={1.6} style={{ background: c.p.accent }} />
        <Fit x={m + 7} y={m + 7} w={iw - 14} h={th - 30} max={32} min={12} lines={4} font="sans" weight={700} color="#f4f1ea" lh={1.12} field="title"><TitleText c={c} /></Fit>
        <Fit x={m + 7} y={m + th - 21} w={iw - 14} h={10} max={9} min={6.5} lines={2} font="sans" color={c.p.accent} lh={1.35} field="subtitle">{c.t.subtitle}</Fit>
        <Pinyin c={c} x={m + 7} y={m + th - 10} w={iw - 14} h={7} font="sans" color={c.p.mute} max={5.5} join />
        <B x={m} y={ay + 1} w={4} h={4} style={{ background: c.p.accent }} />
        <Fit x={m + 7} y={ay} w={iw - 7} h={H - m - 12 - ay} max={10} min={6} lines={3} font="sans" weight={600} color={c.p.ink} lh={1.35} field="authors"><AuthorText c={c} /></Fit>
        <Press c={c} x={m} y={H - m - 8} w={iw} s={7} color={c.p.ink} size={6.6} font="sans" />
      </>
    );
  },
  back: (c) => {
    const { m, iw } = athensBox(c);
    const bh = c.g.H * 0.24;
    return (
      <>
        <B x={m} y={m} w={iw} h={bh} style={{ background: c.p.ink }} />
        <B x={m} y={m + bh - 1.6} w={iw} h={1.6} style={{ background: c.p.accent }} />
        {c.t.quote && <Fit x={m + 7} y={m + 7} w={iw - 14} h={bh - 15} max={16} min={7} lines={5} weight={600} color="#f4f1ea" lh={1.5} field="quote">「{c.t.quote}」</Fit>}
        <StdBack c={{ ...c, t: { ...c.t, quote: '' } }} o={{ x: m, w: iw, y: m + bh + 4 + 26 + 6, font: 'sans', size: 7.6, logo: true, bottom: c.g.H - m }} />
      </>
    );
  },
  spine: (c) => {
    const { S } = c.g;
    return (
      <>
        <B x={(S - 6) / 2} y={12} w={6} h={1.6} style={{ background: c.p.accent }} />
        <StdSpine c={c} o={{ font: 'sans', weight: 700, color: '#f4f1ea', logoColor: '#f4f1ea', red: false, volColor: c.p.accent }} />
      </>
    );
  },
};

/* ---------- 36 向度：瑞士網格＋粗斜條 ---------- */

function bar(c: Ctx) {
  const { W, H, x, total, b } = c.g;
  const a = (25 * Math.PI) / 180;
  const ox = x.front - W * 0.1;
  const oy = H * 1.02;
  const dx = Math.cos(a);
  const dy = -Math.sin(a);
  const L = total * 1.6;
  const w = 34;
  const nx = -dy * (w / 2);
  const ny = dx * (w / 2);
  const p1 = [ox - dx * L, oy - dy * L];
  const p2 = [ox + dx * L, oy + dy * L];
  void b;
  return `M${p1[0]! + nx},${p1[1]! + ny} L${p2[0]! + nx},${p2[1]! + ny} L${p2[0]! - nx},${p2[1]! - ny} L${p1[0]! - nx},${p1[1]! - ny} Z`;
}

export const xiangdu: MasterDef = {
  id: 'pcm-xiangdu', no: 36, zh: '向度', en: 'Vector', series: 'global',
  pal: { paper: '#f1f1ee', ink: '#111111', accent: '#e03c31', mute: '#c9c9c4' },
  refs: ['D04', 'D03', 'W04', 'W09'],
  base: (c) => {
    const { W, H, x } = c.g;
    const lines = [];
    for (let i = 1; i < 6; i++) lines.push(<line key={i} x1={x.front + (W * i) / 6} x2={x.front + (W * i) / 6} y1={0} y2={H} stroke={c.p.mute} strokeWidth={0.1} />);
    return <>{lines}</>;
  },
  deco: (c) => <path d={bar(c)} fill={c.p.accent} style={{ mixBlendMode: 'multiply' }} />,
  front: (c) => {
    const { W, H } = c.g;
    return (
      <>
        <Fit x={W / 6} y={20} w={(W * 3) / 6 - 4} h={22} max={9} min={6.5} lines={4} font="sans" color={c.p.ink} lh={1.35} field="subtitle">{c.t.subtitle}</Fit>
        <Fit x={(W * 4) / 6} y={20} w={W / 3 - 8} h={H * 0.34 - 24} max={9} min={6} lines={8} font="sans" weight={700} color={c.p.ink} lh={1.35} field="authors"><AuthorsBlock c={c} /></Fit>
        <Fit x={Math.max(W / 6 - 14, 4 + (c.g.hinge ?? 0))} y={H * 0.34} w={W - Math.max(W / 6 - 14, 4 + (c.g.hinge ?? 0)) - 10} h={H * 0.46} max={66} min={18} lines={4} font="sans" weight={900} color={c.p.ink} lh={1.0} place="end" field="title" style={{ mixBlendMode: 'multiply' }}><TitleText c={c} /></Fit>
        <Pinyin c={c} x={W / 6} y={H * 0.8 + 5} w={(W * 4) / 6} h={9} font="sans" color={c.p.ink} max={6} />
        <Press c={c} x={W / 6} y={H - 19} w={(W * 4) / 6 + 7} s={7} layout="rowR" color={c.p.ink} size={6.4} font="sans" />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: c.g.W / 6, w: (c.g.W * 4) / 6, y: 22, font: 'sans', size: 7.8, code: 'bl' }} />,
  spine: (c) => <StdSpine c={c} o={{ font: 'sans', weight: 900 }} />,
};
