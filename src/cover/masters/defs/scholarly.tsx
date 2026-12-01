import { img } from '../artworks';
import { AuthorsBlock, AuthorText, B, Fit, FONT, Pic, Pinyin, Plate, Press, rect, StdBack, StdFlapF, StdSpine, TitleText } from '../kit';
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
    const { W, H, S, F, Ff, x } = c.g;
    const caps = [12, 13.4, H - 13.4, H - 12];
    return (
      <>
        {frame(x.front + 14, 14, W - 28, H - 28, c.p.accent)}
        {frame(x.back + 14, 14, W - 28, H - 64, c.p.accent)}
        {caps.map((y) => <line key={y} x1={x.spine + 3} x2={x.spine + S - 3} y1={y} y2={y} stroke={c.p.accent} strokeWidth={0.5 * PT} />)}
        {Ff > 0 && <rect x={x.ff + 8} y={8} width={Ff - 16} height={H - 16} fill="none" stroke={c.p.accent} strokeWidth={0.3 * PT} />}
        {F > 0 && <rect x={x.bf + 8} y={8} width={F - 16} height={H - 16} fill="none" stroke={c.p.accent} strokeWidth={0.3 * PT} />}
      </>
    );
  },
  front: (c) => {
    const { W, H } = c.g;
    return (
      <>
        <Pinyin c={c} x={24} y={24} w={W - 48} h={10} align="center" place="end" color={c.p.mute} max={6.5} />
        <Fit x={24} y={38} w={W - 48} h={54} max={30} min={15} lines={3} align="center" place="end" weight={600} color={c.p.ink} lh={1.3} field="title"><TitleText c={c} /></Fit>
        <div className="cm-b" style={{ left: W / 2 - 8 + 'mm', top: '96mm', width: '16mm', borderTop: `${0.4 * PT}mm solid ${c.p.accent}` }} />
        <Fit x={28} y={101} w={W - 56} h={14} max={12.6} min={8} lines={2} align="center" color={c.p.ink} lh={1.45} field="subtitle">{c.t.subtitle}</Fit>
        <Fit x={24} y={120} w={W - 48} h={12} max={10.8} min={7.5} lines={2} align="center" color={c.p.ink} tracking={0.15} field="authors"><AuthorText c={c} /></Fit>
        <Press c={c} x={24} y={H - 37} w={W - 48} s={7} layout="col" color={c.p.ink} size={7.5} tracking={0.3} />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: c.g.W * 0.2, w: c.g.W * 0.6, y: 30, align: 'center', foot: { x: 20, w: c.g.W - 40 } }} />,
  spine: (c) => <StdSpine c={c} o={{ top: 20, color: c.p.ink, logoColor: c.p.ink }} />,
};

/* ---------- 03 弘文：大書名＋文獻圖框 ---------- */

const WENFU = 45780;
export const hongwen: MasterDef = {
  id: 'pcm-hongwen', no: 3, zh: '弘文', en: 'Humanitas', series: 'scholarly',
  pal: { paper: '#f2efe8', ink: '#161616', accent: '#8c1d18', mute: '#77706a' },
  refs: ['W03', 'W07', 'E03'], art: ['met-45780'],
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
    const im = img(WENFU);
    return (
      <>
        <Pic c={c} id="main" src={im} x={x.front + W - 14 - fw} y={H * 0.5} w={fw} h={H * 0.38} pos="xMaxYMid" />
        <Pic c={c} id="back" src={im} x={x.back + W - 18} y={H * 0.5} w={18 + c.g.S} h={H * 0.38} pos="xMinYMid" />
        {c.g.Ff > 0 && <Pic c={c} id="flap" src={im} x={x.ff} y={-c.g.b} w={c.g.Ff + c.g.b} h={52 + c.g.b} pos="xMidYMid" />}
      </>
    );
  },
  front: (c) => {
    const { W, H } = c.g;
    const fw = W * 0.62;
    return (
      <>
        <Pinyin c={c} x={14} y={12} w={W - 28} h={8} color={c.p.mute} max={6.5} join />
        <Fit x={13} y={22} w={W - 26} h={H * 0.44 - 28} max={64} min={18} lines={3} weight={900} color={c.p.ink} lh={1.12} place="end" field="title"><TitleText c={c} /></Fit>
        <Fit x={14} y={H * 0.44 + 3} w={W - 28} h={12} max={11} min={8} lines={2} color={c.p.ink} field="subtitle">{c.t.subtitle}</Fit>
        <Fit x={14} y={H * 0.5} w={W - 28 - fw - 6} h={H * 0.36} max={10} min={6.5} lines={9} color={c.p.ink} lh={1.5} field="authors"><AuthorsBlock c={c} /></Fit>
        <Press c={c} x={14} y={H * 0.88 + 3} w={W - 28} s={7} color={c.p.ink} size={7} />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 20, w: c.g.W - 50, y: 26 }} />,
  spine: (c) => <StdSpine c={c} o={{ top: 14, bottom: c.g.H * 0.58, authors: false, volY: c.g.H * 0.4 }} />,
  flapF: (c) => <StdFlapF c={c} o={{ top: 60 }} />,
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
        <Pic c={c} id="main" src={im} x={cx - r} y={cy - r} w={2 * r} h={2 * r} clipShape={<circle cx={cx} cy={cy} r={r} />} />
        <Pic c={c} id="back" src={im} x={x.back + W / 2 - br} y={H * 0.26 - br} w={2 * br} h={2 * br} pos="xMidYMax" clipShape={<circle cx={x.back + W / 2} cy={H * 0.26} r={br} />} />
      </>
    );
  },
  front: (c) => {
    const { W, H } = c.g;
    return (
      <>
        <Pinyin c={c} x={24} y={10} w={W - 48} h={10} align="center" place="end" color={c.p.accent} max={6.5} />
        <Fit x={24} y={25} w={W - 48} h={34} max={26} min={13} lines={2} align="center" place="center" weight={600} color={c.p.ink} lh={1.25} field="title"><TitleText c={c} /></Fit>
        <Fit x={28} y={61} w={W - 56} h={14} max={10.5} min={7} lines={2} align="center" place="center" color={c.p.ink} lh={1.4} field="subtitle">{c.t.subtitle}</Fit>
        <Fit x={20} y={82} w={W - 40} h={14} max={9.5} min={6.5} lines={2} align="center" place="center" color={c.p.ink} tracking={0.12} field="authors"><AuthorText c={c} /></Fit>
        <Press c={c} x={20} y={H * 0.66 + W * 0.34 + 2.5} w={W - 40} s={5} layout="col" color={c.p.ink} size={6.2} />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 26, w: c.g.W - 52, y: c.g.H * 0.5 }} />,
  spine: (c) => <StdSpine c={c} o={{ bottom: c.g.H * 0.55 }} />,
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
        {c.g.Ff > 0 && lineField(c, x.ff, x.ff + 10)}
        <rect x={x.front + W / 3 + 1.2} y={-c.g.b} width={W * 0.025} height={H + 2 * c.g.b} fill={c.p.paper} />
      </>
    );
  },
  front: (c) => {
    const { W, H } = c.g;
    // 精裝書殼：靠書脊一側讓出書槽
    const l = 9 + (c.g.hinge ?? 0);
    const cw = W / 3 - 5 - l;
    return (
      <>
        <Pinyin c={c} x={l} y={7} w={cw} h={10} font="sans" color={c.p.ink} max={5.5} min={3.5} lines={4} lh={1.3} tracking={0.04} />
        <Fit x={l} y={18} w={cw} h={H * 0.6 - 22} max={30} min={12} lines={6} font="sans" weight={900} color={c.p.ink} lh={1.08} field="title"><TitleText c={c} /></Fit>
        <Fit x={l} y={H * 0.6} w={cw} h={26} max={8.5} min={6} lines={5} font="sans" color={c.p.ink} lh={1.45} field="subtitle">{c.t.subtitle}</Fit>
        <Fit x={l} y={H * 0.6 + 30} w={cw} h={H * 0.4 - 30 - 26} max={8.5} min={6} lines={8} font="sans" weight={600} color={c.p.ink} lh={1.4} field="authors"><AuthorsBlock c={c} /></Fit>
        <Press c={c} x={l} y={H - 22} w={cw} s={7} color={c.p.ink} size={5.6} font="sans" tracking={0} />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 16, w: c.g.W * 2 / 3 - 26, font: 'sans', size: 8, code: 'bl' }} />,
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
          <text fill={gold} stroke="none" style={{ fontFamily: FONT.serif }} fontSize={r * 0.12} letterSpacing={r * 0.035}>
            <textPath href={'#' + id}>{`${c.t.publisherEn.toUpperCase()} · ${c.t.publisher} · VERITAS ET RATIO ·`}</textPath>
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
        <Pinyin c={c} x={22} y={97.5} w={W - 40} h={7.5} color={c.p.accent} max={5.8} />
        <Fit x={22} y={106} w={W - 40} h={34} max={27} min={14} lines={2} weight={600} color={c.p.ink} lh={1.25} field="title"><TitleText c={c} /></Fit>
        <Fit x={34} y={143} w={W - 50} h={16} max={11} min={7.5} lines={2} color={c.p.accent} lh={1.45} field="subtitle">{c.t.subtitle}</Fit>
        <Fit x={46} y={163} w={W - 62} h={12} max={10} min={7} lines={2} color={c.p.ink} tracking={0.1} field="authors"><AuthorText c={c} /></Fit>
        <Press c={c} x={20} y={H - 30} w={W - 40} s={7} layout="col" color={c.p.accent} red={false} size={7} tracking={0.35} />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 26, w: c.g.W - 52, y: 66, color: c.p.ink }} />,
  spine: (c) => <StdSpine c={c} o={{ top: 36, color: c.p.ink, logoColor: c.p.accent, red: false, volColor: c.p.accent }} />,
};

/* ---------- 07 書院：文徵明《拙政園圖》冊頁＋朱紅書脊 ---------- */

const GARDEN = 39654;
const RED = '#8f2e22';

export const shuyuan: MasterDef = {
  id: 'pcm-shuyuan', no: 7, zh: '書院', en: 'Academia', series: 'scholarly',
  pal: { paper: '#efe7d6', ink: '#2a2622', accent: RED, mute: '#8c7f68' },
  refs: ['D15', 'E12', 'E01'], art: ['met-39654'],
  htmlBase: (c) => {
    const { W, H, S, b, x } = c.g;
    const pw = W - 28;
    const ph = pw / (1600 / 1541);
    return (
      <>
        <B x={x.spine} y={-b} w={S} h={H + 2 * b} style={{ background: RED }} />
        <B x={x.front + 14 - 2.4} y={14 - 2.4} w={pw + 4.8} h={ph + 4.8} style={{ border: `0.35mm solid ${RED}` }} />
        <B x={x.front + 14} y={14} w={pw} h={ph} style={{ background: '#e4d8bf' }} />
        <B x={x.back + 22} y={14} w={W - 44} h={0.6} style={{ background: RED }} />
      </>
    );
  },
  htmlDeco: (c) => {
    const { W, x } = c.g;
    const pw = W - 28;
    return <Plate id="main" src={img(GARDEN)} x={x.front + 14} y={14} w={pw} h={pw / (1600 / 1541)} />;
  },
  front: (c) => {
    const { W, H } = c.g;
    const y0 = 14 + (W - 28) / (1600 / 1541) + 9;
    return (
      <>
        <B x={14} y={y0} w={10} h={0.6} style={{ background: RED }} />
        <Pinyin c={c} x={27} y={y0 - 1.7} w={W - 41} h={4} max={5.8} color={c.p.mute} join />
        <Fit x={14} y={y0 + 5} w={W - 28} h={H - y0 - 42} max={34} min={12} lines={2} font="kai" weight={700} color={c.p.ink} lh={1.2} field="title"><TitleText c={c} /></Fit>
        <Fit x={14} y={H - 35} w={W - 28} h={11} max={10} min={6.5} lines={2} color={c.p.ink} lh={1.4} field="subtitle">{c.t.subtitle}</Fit>
        <Fit x={14} y={H - 21} w={W - 92} h={7} max={9.5} min={6} lines={1} weight={600} color={RED} tracking={0.08} field="authors"><AuthorText c={c} /></Fit>
        <Press c={c} x={W - 76} y={H - 22.5} w={62} s={7} layout="rowR" color={c.p.ink} size={6.2} />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: 22, w: c.g.W - 44, y: 22, size: 7.8 }} />,
  spine: (c) => <StdSpine c={c} o={{ font: 'kai', color: '#f3e6d0', logoColor: '#f3e6d0', red: false, volColor: '#f3e6d0' }} />,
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
        <text x={x.front + W / 2} y={H * 0.52} fontSize={size} style={{ fontFamily: FONT.serif }} fontWeight={900} textAnchor="middle" dominantBaseline="central" fill={c.p.accent} stroke={c.p.ink} strokeWidth={0.25}>{ch}</text>
        <text x={x.back + W * 0.15} y={H * 0.62} fontSize={size * 1.6} style={{ fontFamily: FONT.serif }} fontWeight={900} textAnchor="middle" dominantBaseline="central" fill="none" stroke={c.p.accent} strokeWidth={0.6} clipPath={`url(#${c.uid}bk)`}>{ch}</text>
      </>
    );
  },
  front: (c) => {
    const { W, H } = c.g;
    return (
      <>
        <Fit x={12} y={11} w={W - 24} h={6} max={10} min={6} lines={1} weight={600} color={c.p.ink} tracking={0.3} field="title"><TitleText c={c} /></Fit>
        <Fit x={12} y={18} w={W - 24} h={5} max={7} min={5.5} lines={1} color={c.p.mute} tracking={0.1} field="subtitle">{c.t.subtitle}</Fit>
        <Pinyin c={c} x={W - 10} y={40} w={5} h={H - 80} v join max={6} color={c.p.mute} tracking={0.3} />
        <Fit x={12} y={H - 16} w={W * 0.55 - 14} h={6} max={8} min={5.5} lines={1} color={c.p.ink} tracking={0.15} field="authors"><AuthorText c={c} /></Fit>
        <Press c={c} x={W * 0.55} y={H - 18} w={W * 0.45 - 12} s={6} layout="rowR" color={c.p.ink} size={6.4} tracking={0.2} />
      </>
    );
  },
  back: (c) => <StdBack c={c} o={{ x: c.g.W * 0.42, w: c.g.W * 0.58 - 18, y: 26, size: 8, head: false }} />,
  spine: (c) => <StdSpine c={c} o={{ authors: false, logo: false, top: 20, bottom: c.g.H - 30, weight: 500 }} />,
};
