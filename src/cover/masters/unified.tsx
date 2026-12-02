import { useLayoutEffect, useRef, useState } from 'react';
import { designScale } from '../engine/geometry';
import type { CoverType } from '../engine/coverType';
import { img } from './artworks';
import { Fit, hasVolMark, Plate, Press, Span, StdBack, StdFlapB, StdFlapF, StdSpine, volText } from './kit';
import type { Ctx, MasterDef, Pal, SeriesId } from './types';

/**
 * 統一封面骨架（B5 基準）。
 *
 * 所有母版共用同一套網格：書名、副書名、作者、出版社、封底提要、條碼資訊、書脊、勒口位置固定，
 * 各款只換「圖」（館藏圖與圖區樣式）、「色」（四色色票）與「書名字體」。
 * 字體、字級、字距、行距與間距來自樣式表（Ctx.ty：母版預設＋書稿「字體與間距」覆寫）。
 * 網格以 B5 176×250 mm 訂定，其他開本依寬高比例換算（文字欄寬隨寬、縱向位置隨高）。
 * 規格說明見 docs/cover-masters/unified-grid.md。
 */

/** 設計基準開本：B5。 */
export const U_TRIM = { W: 176, H: 250 } as const;

/** 封面網格（B5 毫米，相對封面左上裁切線）。文字區由樣式表的 top 起依序往下排，到圖區上緣為止。 */
export const U_FRONT = {
  /** 文字欄左右邊距（左＝靠書脊一側） */
  left: 23,
  right: 23,
  /** 圖區（橫跨封面或內縮窗格）；文字區永遠只有底色 */
  art: { y: 140, h: 76 },
  /** 出版社標誌＋社名，置中 */
  press: { y: 225, s: 9, pt: 11 },
} as const;

/** 封底網格（B5 毫米，相對封底）。 */
export const U_BACK = { x: 20, bottom: 236 } as const;

/** 圖區樣式：band 滿版圖帶、window 內縮窗格、none 無圖（純字與色）。 */
export type ArtZone = 'band' | 'window' | 'none';

export interface UniSpec {
  id: string;
  no: number;
  zh: string;
  en: string;
  series: SeriesId;
  pal: Pal;
  /** 館藏圖（Met CC0 物件號）；none 圖區可省略 */
  met?: number;
  zone: ArtZone;
  /** 圖的裁切焦點（CSS background-position） */
  focus?: string;
  /** 樣式表預設（書名字體、字重、強調色等） */
  type?: Partial<CoverType>;
  /** 書脊底部色帶（預設強調色；有館藏圖時放主圖局部） */
  spineBand?: (c: Ctx) => string;
}

const kx = (c: Ctx) => c.g.W / U_TRIM.W;
const ky = (c: Ctx) => c.g.H / U_TRIM.H;
/** Fit 會再乘上 designScale；先除掉，讓字級在 B5 等於樣式表的值、其他開本依比例。 */
const pt = (c: Ctx, v: number) => (v * Math.min(kx(c), ky(c))) / designScale(c.g);
/** 不經 Fit 的字級（樣式表值依開本比例） */
const ptRaw = (c: Ctx, v: number) => v * Math.min(kx(c), ky(c));

function UTitle({ c }: { c: Ctx }) {
  const { title1, connector, title2, title } = c.t;
  const col = c.ty.titleAccent2 ? c.p.accent : undefined;
  const split = title1 || title2 || connector;
  return (
    <>
      {split ? (
        <>
          {title1 && <Span field="title1">{title1}</Span>}
          {title1 && (title2 || connector) ? <br /> : null}
          {connector && (
            <Span field="connector" className="cm-conn" style={{ color: col ?? c.p.accent, fontWeight: 500, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '0.86em', height: '0.86em', fontSize: '0.62em', lineHeight: 1, letterSpacing: 0, border: `0.05em solid ${col ?? c.p.accent}`, borderRadius: '50%', verticalAlign: '0.3em', marginRight: '0.2em', padding: '0.18em', boxSizing: 'content-box' }}>{connector}</Span>
          )}
          {title2 && <Span field="title2" style={{ color: col }}>{title2}</Span>}
        </>
      ) : title}
      {hasVolMark(c) && <Span field="volume" extra className="cm-vol-line" style={{ color: c.p.accent }}>{volText(c)}</Span>}
    </>
  );
}

/** 流式排列：拿掉 Fit 的絕對定位，改為依序往下排。 */
const flow = (mt: number) => ({ position: 'relative' as const, left: 0, top: 0, marginTop: mt + 'mm', flex: 'none' });

function UFront({ c }: { c: Ctx }) {
  const { W } = c.g;
  const ty = c.ty;
  const X = kx(c);
  const Y = ky(c);
  const F = U_FRONT;
  const l = F.left * X + (c.g.hinge ?? 0);
  const w = W - l - F.right * X;
  const top = ty.top * Y;
  const bottom = (F.art.y - 4) * Y;
  // 文字區超出圖區上緣時，逐步縮小書名字級（每次 7%，最多到 55%）
  const [k, setK] = useState(1);
  const box = useRef<HTMLDivElement>(null);
  const sig = [c.t.title, c.t.subtitle, c.t.titleEn, c.t.authors.join(), ty.titleSize, ty.top, ty.gapTitle, ty.gapSub, ty.gapPinyin, ty.subSize, ty.authorSize, ty.titleLeading, W, c.g.H].join('|');
  const last = useRef(sig);
  // 每次渲染都量（字型載入、Fit 縮字都會改高度）；只在溢出時縮小，k 有下限，不會無限迴圈
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    if (last.current !== sig) {
      last.current = sig;
      if (k !== 1) return setK(1);
    }
    const b = box.current;
    if (b && b.scrollHeight > b.clientHeight + 1 && k > 0.56) setK((v) => Math.round(v * 0.93 * 1000) / 1000);
  });
  // 出版社標誌＋社名整組置中：寬度依中文社名字數估算（英文社名在 Fit 內自動縮字）
  const pw = Math.min(w, F.press.s * X + 2 + Math.max(30, [...c.t.publisher].length * F.press.pt * 0.3528 * 1.1));
  const role = c.t.role && <><span> </span><Span field="role" style={{ color: c.p.mute, fontWeight: 400 }}>{c.t.role}</Span></>;
  const names = c.t.authors.length > 8 ? [...c.t.authors.slice(0, 7), '等'] : c.t.authors;
  const tMax = pt(c, ty.titleSize) * k;
  return (
    <>
      <div ref={box} className="cm-b cm-u-stack" style={{ left: l + 'mm', top: top + 'mm', width: w + 'mm', height: Math.max(20, bottom - top) + 'mm', overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
        {c.t.titleEn && (
          <Fit field="pinyin" x={0} y={0} w={w} max={pt(c, ty.pinyinSize)} min={4.5} lines={3} oneFirst lh={1.45} color={c.p.mute} tracking={ty.pinyinTracking} style={{ ...flow(0), textTransform: ty.pinyinUpper ? 'uppercase' : undefined }}>
            {c.t.titleEn}
          </Fit>
        )}
        <Fit x={0} y={0} w={w} max={tMax} min={Math.min(18, tMax)} lines={3} lh={ty.titleLeading} font={ty.titleFont} weight={ty.titleWeight} tracking={ty.titleTracking} color={c.p.ink} field="title" style={flow(c.t.titleEn ? ty.gapPinyin * Y : 0)}>
          <UTitle c={c} />
        </Fit>
        <Fit x={0} y={0} w={w} max={pt(c, ty.subSize)} min={7} lines={2} lh={1.45} color={c.p.mute} tracking={ty.subTracking} field="subtitle" style={flow(ty.gapTitle * Y)}>{c.t.subtitle}</Fit>
        <Fit x={0} y={0} w={w} max={pt(c, ty.authorSize)} min={7} lines={2} lh={1.4} weight={500} color={c.p.ink} tracking={ty.authorTracking} field="authors" style={flow((c.t.subtitle ? ty.gapSub : ty.gapTitle) * Y)}>
          {names.join(' ')}{role}
        </Fit>
      </div>
      <Press c={c} x={W / 2 - pw / 2} y={F.press.y * Y} w={pw} s={F.press.s * X} layout="row" color={c.p.ink} size={ptRaw(c, F.press.pt)} />
    </>
  );
}

/** 圖區（展開面座標）：書名區之外的固定位置。 */
function artZone(c: Ctx, u: UniSpec) {
  if (u.zone === 'none' || !u.met) return null;
  const { W, b, x, Ff } = c.g;
  const X = kx(c);
  const Y = ky(c);
  const y = U_FRONT.art.y * Y;
  const h = U_FRONT.art.h * Y;
  const src = img(u.met);
  if (u.zone === 'band') {
    const rb = Ff > 0 ? 0 : b;
    return <Plate id="main" src={src} x={x.front} y={y} w={W + rb} h={h} pos={u.focus ?? 'center'} />;
  }
  const l = U_FRONT.left * X;
  return <Plate id="main" src={src} x={x.front + l} y={y} w={W - l - U_FRONT.right * X} h={h} pos={u.focus ?? 'center'} />;
}

/** 無圖款：文字區下方一條強調色短線（同文衡小標）。 */
function plainMark(c: Ctx) {
  const X = kx(c);
  const Y = ky(c);
  return <div className="cm-b" style={{ left: c.g.x.front + U_FRONT.left * X + 'mm', top: (U_FRONT.art.y + 4) * Y + 'mm', width: 16 * X + 'mm', borderTop: `0.5mm solid ${c.p.accent}` }} />;
}

/** 以統一骨架產生一款母版。 */
export function uni(u: UniSpec): MasterDef {
  return {
    id: u.id, no: u.no, zh: u.zh, en: u.en, series: u.series, pal: u.pal, refs: [],
    art: u.met ? [`met-${u.met}`] : undefined,
    type: u.type,
    unified: true,
    htmlBase: (c) => (u.zone === 'none' ? plainMark(c) : null),
    htmlDeco: (c) => artZone(c, u),
    spineBand: u.spineBand ?? ((c) => c.p.accent),
    front: (c) => <UFront c={c} />,
    back: (c) => {
      const X = kx(c);
      const Y = ky(c);
      return <StdBack c={c} o={{ x: U_BACK.x * X, w: c.g.W - 2 * U_BACK.x * X, y: c.ty.backTop * Y, bottom: U_BACK.bottom * Y, size: ptRaw(c, c.ty.abstractSize), lh: c.ty.abstractLeading, code: 'br' }} />;
    },
    spine: (c) => <StdSpine c={c} o={{ max: c.ty.spineTitleSize, authorSize: c.ty.spineAuthorSize, tracking: c.ty.spineTracking, font: c.ty.titleFont === 'kai' ? 'kai' : 'serif' }} />,
    flapF: (c) => <StdFlapF c={c} o={{ size: ptRaw(c, c.ty.flapSize), lh: c.ty.flapLeading }} />,
    flapB: (c) => <StdFlapB c={c} o={{ size: ptRaw(c, c.ty.flapSize), lh: c.ty.flapLeading }} />,
  };
}

/* ---------- 第一階段樣張（3 款） ---------- */

export const uSamples: MasterDef[] = [
  uni({
    id: 'pcm-u-hongwen', no: 101, zh: '弘文（統一骨架）', en: 'Humanitas · Unified', series: 'unified',
    pal: { paper: '#f4f1ea', ink: '#1c1a17', accent: '#8c1d18', mute: '#7d756c' },
    met: 45780, zone: 'window', focus: '85% 50%', type: { titleFont: 'serif', titleWeight: 800 },
  }),
  uni({
    id: 'pcm-u-shuyuan', no: 102, zh: '書院（統一骨架）', en: 'Academy · Unified', series: 'unified',
    pal: { paper: '#ffffff', ink: '#2c3a2e', accent: '#5a7a4a', mute: '#8a8f86' },
    met: 39654, zone: 'band', focus: '50% 60%', type: { titleFont: 'sans', titleWeight: 900 },
  }),
  uni({
    id: 'pcm-u-zhidao', no: 103, zh: '治道（統一骨架）', en: 'Governance · Unified', series: 'unified',
    pal: { paper: '#f1f2f4', ink: '#1b2433', accent: '#2f4f7a', mute: '#7a828e' },
    met: 348799, zone: 'band', focus: '50% 45%', type: { titleFont: 'serif', titleWeight: 700, titleAccent2: false },
  }),
];
