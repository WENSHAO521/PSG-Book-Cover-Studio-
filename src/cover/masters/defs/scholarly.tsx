import { img } from '../artworks';
import { authorLine, B, Fit, FONT, Logo, Pic, rect, StdBack, StdSpine, Txt } from '../kit';
import type { Ctx, MasterDef } from '../types';

const PT = 25.4 / 72;

/* ---------- 02 雅正：雙層框線 ---------- */

function frame(x: number, y: number, w: number, h: number, color: string) {
  return (
    <g fill="none" stroke={color}>
      <rect x={x} y={y} width={w} height={h} strokeWidth={0.8 * PT} />
      <rect x={x + 2.5} y={y + 2.5} width={w - 5} height={h - 5} strokeWidth={0.25 * PT} />
    </g>
  );
}

export const yazheng: MasterDef = {
  id: 'pcm-yazheng', no: 2, zh: '雅正', en: 'Elegance', series: 'scholarly',
  pal: { paper: '#f6f1e7', ink: '#3b2a1e', accent: '#a8823a', mute: '#7a6a58' },
  refs: ['D11', 'W01', 'E17'],
  base: (c) => {
    const { W, H, S, F, x } = c.g;
    const caps = [12, 13.4, H - 13.4, H - 12];
    return (
      <>
        {frame(x.front + 14, 14, W - 28, H - 28, c.p.accent)}
        {frame(x.back + 14, 14, W - 28, H - 64, c.p.accent)}
        {caps.map((y) => <line key={y} x1={x.spine + 3} x2={x.spine + S - 3} y1={y} y2={y} stroke={c.p.accent} strokeWidth={0.5 * PT} />)}
        {F > 0 && <rect x={x.ff + 8} y={8} width={F - 16} height={H - 16} fill="none" stroke={c.p.accent} strokeWidth={0.3 * PT} />}
        {F > 0 && <rect x={x.bf + 8} y={8} width={F - 16} height={H - 16} fill="none" stroke={c.p.accent} strokeWidth={0.3 * PT} />}
      </>
    );
  },
  front: (c) => {
    const { W, H } = c.g;
    return (
      <>
        <Txt x={24} y={30} w={W - 48} size={7.5} align="center" tracking={0.4} color={c.p.mute}>{c.t.series}</Txt>
        <Fit x={24} y={42} w={W - 48} h={50} max={30} min={15} lines={3} align="center" place="end" weight={600} color={c.p.ink} lh={1.3} field="title">{c.t.title}</Fit>
        <div className="cm-b" style={{ left: W / 2 - 8 + 'mm', top: '96mm', width: '16mm', borderTop: `${0.4 * PT}mm solid ${c.p.accent}` }} />
        <Fit x={28} y={101} w={W - 56} h={14} max={12.6} min={8} lines={2} align="center" color={c.p.ink} lh={1.45}>{c.t.subtitle}</Fit>
        <Fit x={24} y={120} w={W - 48} h={12} max={10.8} min={7.5} lines={2} align="center" color={c.p.ink} tracking={0.15}>{authorLine(c.t)}</Fit>
        <Logo x={W / 2 - 3.5} y={H - 34} s={7} color={c.p.ink} />
        <Txt x={24} y={H - 25} w={W - 48} size={7.5} align="center" tracking={0.3} color={c.p.ink}>{c.t.publisher}</Txt>
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: c.g.W * 0.2, w: c.g.W * 0.6, y: 34, align: 'center', logo: false }} />,
  spine: (c) => <StdSpine c={c} o={{ top: 20, color: c.p.ink, logoColor: c.p.ink }} />,
};

/* ---------- 03 弘文：大書名＋文獻圖框 ---------- */

const SUTRA = 39914;
export const hongwen: MasterDef = {
  id: 'pcm-hongwen', no: 3, zh: '弘文', en: 'Humanitas', series: 'scholarly',
  pal: { paper: '#f2efe8', ink: '#161616', accent: '#8c1d18', mute: '#77706a' },
  refs: ['W03', 'W07', 'E03'], art: ['met-39914'],
  base: (c) => {
    const { W, H, x } = c.g;
    const fw = W * 0.62;
    return (
      <>
        <rect x={x.front + W - 14 - fw} y={H * 0.5} width={fw} height={H * 0.38} fill="#d9d3c6" />
        <rect x={x.back + W - 18} y={H * 0.5} width={18} height={H * 0.38} fill="#d9d3c6" />
        <rect x={x.spine} y={H * 0.62} width={c.g.S} height={H * 0.26} fill="#d9d3c6" />
        <line x1={x.front + 14} x2={x.front + W - 14} y1={H * 0.44} y2={H * 0.44} stroke={c.p.accent} strokeWidth={0.7} />
      </>
    );
  },
  deco: (c) => {
    const { W, H, x } = c.g;
    const fw = W * 0.62;
    const im = img(SUTRA);
    return (
      <>
        <Pic c={c} src={im} x={x.front + W - 14 - fw} y={H * 0.5} w={fw} h={H * 0.38} pos="xMaxYMid" />
        <Pic c={c} src={im} x={x.back + W - 18} y={H * 0.5} w={18 + c.g.S} h={H * 0.38} pos="xMinYMid" />
        {c.g.F > 0 && <Pic c={c} src={im} x={x.ff} y={-c.g.b} w={c.g.F + c.g.b} h={52 + c.g.b} pos="xMidYMid" />}
      </>
    );
  },
  front: (c) => {
    const { W, H } = c.g;
    const fw = W * 0.62;
    return (
      <>
        <Fit x={13} y={16} w={W - 26} h={H * 0.44 - 22} max={64} min={24} lines={2} weight={900} color={c.p.ink} lh={1.12} place="end" field="title">{c.t.title}</Fit>
        <Fit x={14} y={H * 0.44 + 3} w={W - 28} h={12} max={11} min={8} lines={2} color={c.p.ink}>{c.t.subtitle}</Fit>
        <Fit x={14} y={H * 0.5} w={W - 28 - fw - 6} h={H * 0.24} max={10} min={7} lines={7} color={c.p.ink} lh={1.5}>
          {c.t.authors.map((a) => <div key={a}>{a}</div>)}
          <div style={{ color: c.p.mute }}>{c.t.role}</div>
        </Fit>
        <Logo x={14} y={H * 0.88 - 7} s={7} color={c.p.ink} />
        <Txt x={14} y={H - 20} w={W - 28} size={7} color={c.p.mute}>{c.t.publisher}{'\u3000'}｜{'\u3000'}圖：大都會藝術博物館藏《雜阿含經》卷二十五（11 世紀，CC0）</Txt>
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 20, w: c.g.W - 50, y: 26 }} />,
  spine: (c) => <StdSpine c={c} o={{ top: 14, bottom: c.g.H * 0.58, authors: false, volY: c.g.H * 0.4 }} />,
};

/* ---------- 04 博觀：大圓窗 ---------- */

const ALBUM = 36089;
export const boguan: MasterDef = {
  id: 'pcm-boguan', no: 4, zh: '博觀', en: 'Panorama', series: 'scholarly',
  pal: { paper: '#efe9dc', ink: '#23303a', accent: '#8e6c3a', mute: '#b9ad97' },
  refs: ['W06', 'D07', 'E10'], art: ['met-36089'],
  base: (c) => {
    const { W, H, x } = c.g;
    const r = W * 0.34;
    const cx = x.front + W / 2;
    const cy = H * 0.66;
    const br = W * 0.21;
    return (
      <>
        {[1, 0.86, 0.72, 0.58, 0.44, 0.3, 0.16].map((k) => <circle key={k} cx={cx} cy={cy} r={r * k} fill="none" stroke={c.p.mute} strokeWidth={0.12} />)}
        <circle cx={cx} cy={cy} r={r + 1.6} fill="none" stroke={c.p.accent} strokeWidth={0.35} />
        {[1, 0.6, 0.25].map((k) => <circle key={k} cx={x.back + W / 2} cy={H * 0.26} r={br * k} fill="none" stroke={c.p.mute} strokeWidth={0.12} />)}
        <circle cx={x.back + W / 2} cy={H * 0.26} r={br + 1.2} fill="none" stroke={c.p.accent} strokeWidth={0.3} />
        <line x1={x.front + 24} x2={x.front + W - 24} y1={22} y2={22} stroke={c.p.ink} strokeWidth={0.2} />
        <line x1={x.front + 24} x2={x.front + W - 24} y1={78} y2={78} stroke={c.p.ink} strokeWidth={0.2} />
        <circle cx={x.spine + c.g.S / 2} cy={cy} r={2.2} fill={c.p.accent} />
      </>
    );
  },
  deco: (c) => {
    const { W, H, x } = c.g;
    const r = W * 0.34;
    const cx = x.front + W / 2;
    const cy = H * 0.66;
    const br = W * 0.21;
    const im = img(ALBUM);
    return (
      <>
        <clipPath id={c.uid + 'win'}><circle cx={cx} cy={cy} r={r} /></clipPath>
        <image href={im.url} x={cx - r} y={cy - r} width={2 * r} height={2 * r} preserveAspectRatio="xMidYMid slice" clipPath={`url(#${c.uid}win)`} />
        <clipPath id={c.uid + 'win2'}><circle cx={x.back + W / 2} cy={H * 0.26} r={br} /></clipPath>
        <image href={im.url} x={x.back + W / 2 - br} y={H * 0.26 - br} width={2 * br} height={2 * br} preserveAspectRatio="xMidYMax slice" clipPath={`url(#${c.uid}win2)`} />
      </>
    );
  },
  front: (c) => {
    const { W, H } = c.g;
    return (
      <>
        <Txt x={24} y={12} w={W - 48} size={7} align="center" tracking={0.35} color={c.p.accent}>{c.t.series}</Txt>
        <Fit x={24} y={26} w={W - 48} h={33} max={26} min={13} lines={2} align="center" place="center" weight={600} color={c.p.ink} lh={1.25} field="title">{c.t.title}</Fit>
        <Fit x={28} y={61} w={W - 56} h={14} max={10.5} min={7} lines={2} align="center" place="center" color={c.p.ink} lh={1.4}>{c.t.subtitle}</Fit>
        <Fit x={20} y={H - 16} w={W - 40} h={8} max={9.5} min={6.5} lines={1} align="center" color={c.p.ink} tracking={0.12}>{authorLine(c.t)}</Fit>
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 26, w: c.g.W - 52, y: c.g.H * 0.5 }} />,
  spine: (c) => <StdSpine c={c} o={{ bottom: c.g.H * 0.55 }} />,
  flapF: (c) => (
    <B x={11} y={30} w={c.g.F - 22} className="cm-blurb" style={{ fontSize: '7.6pt', lineHeight: 1.7, fontFamily: FONT.serif }}>
      <p className="cm-head">作者簡介</p>
      {c.t.bios.map((b) => <p key={b.name}><b>{b.name}</b>{'\u3000'}{b.bio}</p>)}
      <p className="cm-head" style={{ marginTop: '6mm' }}>封面圖</p>
      <p>項聖謨《秋景》冊頁（1654）局部，大都會藝術博物館藏，公有領域（CC0）。</p>
    </B>
  ),
};

/* ---------- 05 崇理：1:2 分割＋漸密線場 ---------- */

function lineField(c: Ctx, x0: number, x1: number) {
  const { H, b } = c.g;
  const n = 120;
  const ys: number[] = [];
  for (let i = 0; i <= n; i++) ys.push(-b + (H + 2 * b) * Math.pow(i / n, 0.62));
  return ys.map((y, i) => <line key={i} x1={x0} x2={x1} y1={y} y2={y} stroke={c.p.ink} strokeWidth={0.2 * PT} />);
}

export const chongli: MasterDef = {
  id: 'pcm-chongli', no: 5, zh: '崇理', en: 'Ratio', series: 'scholarly',
  pal: { paper: '#f2f0eb', ink: '#111111', accent: '#c8361d', mute: '#8a8a8a' },
  refs: ['D03', 'D04', 'W13'],
  base: (c) => {
    const { W, H, S, x } = c.g;
    const right = rect(c, 'front');
    return (
      <>
        {lineField(c, x.back + W * 2 / 3, right.x + right.w)}
        <rect x={x.spine + 4} y={14} width={S - 8} height={H * 0.62} fill={c.p.paper} />
        <rect x={x.front + W / 3} y={-c.g.b} width={1.2} height={H + 2 * c.g.b} fill={c.p.accent} />
        {c.g.F > 0 && lineField(c, x.ff, x.ff + 10)}
        <rect x={x.front + W / 3 + 1.2} y={-c.g.b} width={W * 0.025} height={H + 2 * c.g.b} fill={c.p.paper} />
      </>
    );
  },
  front: (c) => {
    const { W, H } = c.g;
    const cw = W / 3 - 14;
    return (
      <>
        <Fit x={9} y={18} w={cw} h={H * 0.56} max={30} min={12} lines={6} font="sans" weight={900} color={c.p.ink} lh={1.08} field="title">{c.t.title}</Fit>
        <Fit x={9} y={H * 0.6} w={cw} h={30} max={8.5} min={6} lines={5} font="sans" color={c.p.ink} lh={1.45}>{c.t.subtitle}</Fit>
        <Fit x={9} y={H - 52} w={cw} h={24} max={8.5} min={6} lines={6} font="sans" weight={600} color={c.p.ink} lh={1.4}>
          {c.t.authors.map((a) => <div key={a}>{a}</div>)}
        </Fit>
        <Logo x={9} y={H - 20} s={7} color={c.p.ink} />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 16, w: c.g.W * 2 / 3 - 26, font: 'sans', size: 8, code: 'bl', logo: false }} />,
  spine: (c) => <StdSpine c={c} o={{ font: 'sans', weight: 900, top: 18, bottom: c.g.H * 0.62 - 4, authors: false, volY: c.g.H * 0.7 }} />,
};

/* ---------- 06 明範：深色滿版＋章徽 ---------- */

function emblem(c: Ctx, cx: number, cy: number, r: number, id: string, text = true) {
  const gold = c.p.accent;
  const pts = Array.from({ length: 16 }, (_, i) => {
    const a = (i * Math.PI) / 8 - Math.PI / 2;
    const rr = i % 2 ? r * 0.2 : r * 0.42;
    return `${cx + rr * Math.cos(a)},${cy + rr * Math.sin(a)}`;
  }).join(' ');
  return (
    <g fill="none" stroke={gold}>
      <circle cx={cx} cy={cy} r={r} strokeWidth={r * 0.03} />
      <circle cx={cx} cy={cy} r={r * 0.94} strokeWidth={r * 0.008} />
      <circle cx={cx} cy={cy} r={r * 0.68} strokeWidth={r * 0.015} />
      {text && (
        <>
          <path id={id} d={`M${cx - r * 0.81},${cy} a${r * 0.81},${r * 0.81} 0 1,1 ${r * 1.62},0 a${r * 0.81},${r * 0.81} 0 1,1 ${-r * 1.62},0`} />
          <text fill={gold} stroke="none" fontFamily={FONT.serif} fontSize={r * 0.12} letterSpacing={r * 0.035}>
            <textPath href={'#' + id}>PANORAMA SCHOLARLY GROUP · 全景學術文庫 · VERITAS ET RATIO ·</textPath>
          </text>
        </>
      )}
      <polygon points={pts} strokeWidth={r * 0.015} />
      <circle cx={cx} cy={cy} r={r * 0.12} fill={gold} stroke="none" />
    </g>
  );
}

export const mingfan: MasterDef = {
  id: 'pcm-mingfan', no: 6, zh: '明範', en: 'Canon', series: 'scholarly',
  pal: { paper: '#1f3b33', ink: '#f1ead8', accent: '#c9a45c', mute: '#2c4b42' },
  refs: ['W01', 'D15', 'D06'],
  base: (c) => {
    const { H, S, x } = c.g;
    return (
      <>
        {[10, 11.2, H - 11.2, H - 10].map((y) => <line key={y} x1={x.spine} x2={x.spine + S} y1={y} y2={y} stroke={c.p.accent} strokeWidth={0.25} />)}
      </>
    );
  },
  deco: (c) => {
    const { W, x, S } = c.g;
    return (
      <>
        {emblem(c, x.front + W / 2, 64, 30, c.uid + 'em1')}
        {emblem(c, x.back + W / 2, 40, 16, c.uid + 'em2', false)}
        {emblem(c, x.spine + S / 2, 24, S * 0.28, c.uid + 'em3', false)}
      </>
    );
  },
  front: (c) => {
    const { W, H } = c.g;
    return (
      <>
        <Fit x={22} y={106} w={W - 40} h={34} max={27} min={14} lines={2} weight={600} color={c.p.ink} lh={1.25} field="title">{c.t.title}</Fit>
        <Fit x={34} y={143} w={W - 50} h={16} max={11} min={7.5} lines={2} color={c.p.accent} lh={1.45}>{c.t.subtitle}</Fit>
        <Fit x={46} y={163} w={W - 62} h={10} max={10} min={7} lines={2} color={c.p.ink} tracking={0.1}>{authorLine(c.t)}</Fit>
        <Logo x={W / 2 - 3.5} y={H - 26} s={7} color={c.p.accent} red={false} />
        <Txt x={20} y={H - 17} w={W - 40} size={7} align="center" tracking={0.35} color={c.p.accent}>{c.t.publisher}</Txt>
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 26, w: c.g.W - 52, y: 66, color: c.p.ink, logo: false }} />,
  spine: (c) => <StdSpine c={c} o={{ top: 36, color: c.p.ink, logoColor: c.p.accent, red: false, volColor: c.p.accent }} />,
};

/* ---------- 07 書院：題簽＋建築立面線描 ---------- */

/** 原創傳統建築立面：台基、柱列、斗栱帶、歇山頂。 */
function hall(cx: number, ground: number, w: number, h: number, cols: number, color: string, sw: number) {
  const base = h * 0.1;
  const colH = h * 0.42;
  const top = ground - base - colH;
  const eaveY = top - h * 0.08;
  const ov = w * 0.12;
  const ridge = eaveY - h * 0.36;
  const l = cx - w / 2;
  const r = cx + w / 2;
  const items = [];
  items.push(<rect key="b" x={l - w * 0.04} y={ground - base} width={w * 1.08} height={base} />);
  for (let i = 0; i < 4; i++) items.push(<line key={'s' + i} x1={l - w * 0.04} x2={r + w * 0.04} y1={ground - base + (base / 4) * i} y2={ground - base + (base / 4) * i} />);
  for (let i = 0; i <= cols; i++) {
    const cxi = l + (w / cols) * i;
    items.push(<line key={'c' + i} x1={cxi} x2={cxi} y1={ground - base} y2={top} />);
  }
  items.push(<rect key="lintel" x={l} y={top - h * 0.04} width={w} height={h * 0.04} />);
  for (let i = 0; i < cols * 3; i++) {
    const bx = l + (w / (cols * 3)) * (i + 0.5);
    items.push(<path key={'d' + i} d={`M${bx - 1.2},${top - h * 0.04} v${-h * 0.03} h2.4 v${h * 0.03}`} />);
  }
  items.push(
    <path key="roof" d={`M${l - ov},${eaveY} Q${l - ov * 0.4},${eaveY + h * 0.01} ${l + w * 0.12},${eaveY - h * 0.12} L${l + w * 0.3},${ridge} L${r - w * 0.3},${ridge} L${r - w * 0.12},${eaveY - h * 0.12} Q${r + ov * 0.4},${eaveY + h * 0.01} ${r + ov},${eaveY} Z`} />,
  );
  items.push(<path key="eaveTip" d={`M${l - ov},${eaveY} q${-ov * 0.12},${-h * 0.05} ${-ov * 0.05},${-h * 0.08} M${r + ov},${eaveY} q${ov * 0.12},${-h * 0.05} ${ov * 0.05},${-h * 0.08}`} />);
  for (let i = 1; i < 14; i++) {
    const t = i / 14;
    const xx = l + w * 0.12 + (r - w * 0.12 - (l + w * 0.12)) * t;
    items.push(<line key={'t' + i} x1={xx} x2={xx + (t - 0.5) * w * 0.06} y1={eaveY - h * 0.12 + 0.5} y2={eaveY - 0.5} strokeWidth={sw * 0.5} />);
  }
  items.push(<line key="ridge" x1={l + w * 0.27} x2={r - w * 0.27} y1={ridge - 1} y2={ridge - 1} />);
  items.push(<path key="gable" d={`M${l + w * 0.3},${ridge} L${l + w * 0.22},${eaveY - h * 0.2} M${r - w * 0.3},${ridge} L${r - w * 0.22},${eaveY - h * 0.2}`} />);
  return <g fill="none" stroke={color} strokeWidth={sw} strokeLinejoin="round">{items}</g>;
}

function wall(x0: number, x1: number, ground: number, h: number, color: string, sw: number) {
  const tiles = [];
  for (let xx = x0; xx < x1; xx += 3) tiles.push(<line key={xx} x1={xx} x2={xx} y1={ground - h - 2} y2={ground - h} />);
  return (
    <g fill="none" stroke={color} strokeWidth={sw}>
      <rect x={x0} y={ground - h} width={x1 - x0} height={h} />
      <line x1={x0 - 1} x2={x1 + 1} y1={ground - h - 2} y2={ground - h - 2} />
      {tiles}
    </g>
  );
}

export const shuyuan: MasterDef = {
  id: 'pcm-shuyuan', no: 7, zh: '書院', en: 'Academia', series: 'scholarly',
  pal: { paper: '#ede6d6', ink: '#2a2622', accent: '#8a2b1f', mute: '#8c7f68' },
  refs: ['D15', 'E12', 'E01'],
  base: (c) => {
    const { H, x } = c.g;
    return (
      <>
        <rect x={x.front + 14} y={14} width={20} height={H * 0.44} fill="#f6f0e2" stroke={c.p.accent} strokeWidth={0.45} />
        <rect x={x.front + 15.2} y={15.2} width={17.6} height={H * 0.44 - 2.4} fill="none" stroke={c.p.accent} strokeWidth={0.15} />
        <line x1={-c.g.b} x2={c.g.total + c.g.b} y1={H * 0.93} y2={H * 0.93} stroke={c.p.mute} strokeWidth={0.3} />
      </>
    );
  },
  deco: (c) => {
    const { W, H, S, x } = c.g;
    const g = H * 0.93;
    const col = c.p.mute;
    return (
      <>
        {wall(-c.g.b, c.g.total + c.g.b, g, H * 0.07, col, 0.18)}
        {hall(x.front + W * 0.56, g, W * 0.62, H * 0.42, 5, col, 0.25)}
        {hall(x.back + W * 0.45, g, W * 0.5, H * 0.3, 4, col, 0.22)}
        {hall(x.spine + S / 2, g, S + 16, H * 0.18, 2, col, 0.2)}
      </>
    );
  },
  front: (c) => {
    const { W, H } = c.g;
    return (
      <>
        <Fit x={16} y={20} w={16} h={H * 0.44 - 12} max={22} min={9} lines={2} v place="center" font="kai" weight={700} color={c.p.ink} tracking={0.12} lh={1.1} field="title">{c.t.title}</Fit>
        <Fit x={W * 0.38} y={22} w={W * 0.62 - 14} h={36} max={22} min={11} lines={3} font="sans" weight={700} color={c.p.ink} lh={1.2}>{c.t.title}</Fit>
        <Fit x={W * 0.38} y={60} w={W * 0.62 - 14} h={14} max={9} min={6.5} lines={2} font="sans" color={c.p.ink} lh={1.45}>{c.t.subtitle}</Fit>
        <Fit x={W * 0.38} y={78} w={W * 0.62 - 14} h={10} max={9} min={6.5} lines={2} font="sans" weight={500} color={c.p.accent}>{authorLine(c.t)}</Fit>
        <Txt x={W * 0.38} y={92} w={W * 0.62 - 14} size={7} font="sans" color={c.p.mute} tracking={0.2}>{c.t.publisher}</Txt>
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 22, w: c.g.W - 44, y: 22, code: 'br', logo: false }} />,
  spine: (c) => (
    <>
      <div className="cm-b" style={{ left: '3mm', top: '10mm', width: c.g.S - 6 + 'mm', height: c.g.H * 0.5 + 'mm', background: '#f6f0e2', outline: `0.3mm solid ${c.p.accent}` }} />
      <StdSpine c={c} o={{ font: 'kai', top: 14, bottom: c.g.H * 0.5 + 6, authors: false, logo: false, volY: c.g.H * 0.52 + 12 }} />
    </>
  ),
};

/* ---------- 08 知本：巨大單字 ---------- */

export const zhiben: MasterDef = {
  id: 'pcm-zhiben', no: 8, zh: '知本', en: 'Fundamentum', series: 'scholarly',
  pal: { paper: '#f5f3ee', ink: '#141414', accent: '#dcd6ca', mute: '#6f6f6f' },
  refs: ['E02', 'W04', 'D05', 'E13'],
  base: (c) => {
    const { W, H, x } = c.g;
    const ch = [...c.t.title][0] ?? '';
    const size = H * 0.7;
    return (
      <>
        <clipPath id={c.uid + 'bk'}><rect x={x.back} y={-c.g.b} width={W} height={H + 2 * c.g.b} /></clipPath>
        <text x={x.front + W / 2} y={H * 0.52} fontSize={size} fontFamily={FONT.serif} fontWeight={900} textAnchor="middle" dominantBaseline="central" fill={c.p.accent} stroke={c.p.ink} strokeWidth={0.25}>{ch}</text>
        <text x={x.back + W * 0.15} y={H * 0.62} fontSize={size * 1.6} fontFamily={FONT.serif} fontWeight={900} textAnchor="middle" dominantBaseline="central" fill="none" stroke={c.p.accent} strokeWidth={0.6} clipPath={`url(#${c.uid}bk)`}>{ch}</text>
      </>
    );
  },
  front: (c) => {
    const { W, H } = c.g;
    return (
      <>
        <Fit x={12} y={11} w={W - 24} h={6} max={10} min={6} lines={1} weight={600} color={c.p.ink} tracking={0.3} field="title">{c.t.title}</Fit>
        <Fit x={12} y={18} w={W - 24} h={5} max={7} min={5.5} lines={1} color={c.p.mute} tracking={0.1}>{c.t.subtitle}</Fit>
        <Txt x={W - 9} y={40} h={H - 80} size={7} v color={c.p.mute} tracking={0.5}>{c.t.series}</Txt>
        <Fit x={12} y={H - 16} w={W * 0.6} h={6} max={8} min={6} lines={1} color={c.p.ink} tracking={0.15}>{authorLine(c.t)}</Fit>
        <Txt x={W * 0.6} y={H - 15.5} w={W * 0.4 - 12} size={7} align="right" color={c.p.ink} tracking={0.2}>{c.t.publisher}</Txt>
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: c.g.W * 0.42, w: c.g.W * 0.58 - 18, y: 26, size: 8, head: false }} />,
  spine: (c) => <StdSpine c={c} o={{ authors: false, logo: false, top: 20, bottom: c.g.H - 30, weight: 500 }} />,
};
