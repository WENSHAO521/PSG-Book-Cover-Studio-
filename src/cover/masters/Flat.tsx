import { useCallback, useMemo, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { watermarkStyle } from '../../core/project';
import type { Book } from '../../core/types';
import { spinePanorama as panoCss, spineSlice, textureCss } from '../../template/art';
import { designScale, geoFromSpec, sampleSpec } from '../engine/geometry';
import { resolveType } from '../engine/coverType';
import { img } from './artworks';
import { creditLines } from './credits';
import { Credits, EditCtx, elemProps, FONT, FONT_STACKS, PanelCtx, Plate, ScaleCtx, StdBack, StdFlapB, StdFlapF, StdSpine, useArt, useElem, ZCtx, type ZSlots } from './kit';
import type { ElemEdits } from '../engine/edits';
import type { Ctx, CoverText, Geo, MasterDef, Pal, Part } from './types';

/**
 * 樣張庫的展開面幾何：基準 170×240 mm、書脊 28 mm、勒口 80 mm，
 * 精裝走正式的 effectiveSpec（一般精裝預設：2.5 mm 灰板、3 mm 飄口、8 mm 書槽、15 mm 包邊、3 mm 退讓）。
 */
export function geo(part: Part, W = 170, H = 240, S = 28, F = 80): Geo {
  return geoFromSpec(sampleSpec(part, W, H, S, F), part);
}

export function ctxOf(def: MasterDef, g: Geo, t: CoverText, o: { noArt?: boolean; vol?: number; vols?: number; uid: string; book?: Book; pal?: Pal; edits?: ElemEdits; showAll?: boolean }): Ctx {
  return {
    g, t, p: o.pal ?? def.pal, noArt: !!o.noArt, vol: o.vol ?? 0, vols: o.vols ?? 1, uid: o.uid,
    ...(o.book ? { book: o.book } : {}), ...(o.edits ? { edits: o.edits } : {}),
    credits: creditLines(def.art, t.sc),
    ty: resolveType(def.type, o.book?.style.coverType),
    ...(o.showAll ? { showAll: true } : {}),
  };
}

const NO_EDITS: ElemEdits = {};

/** 圖層元素（art.base 版面裝飾、art.illus 母版插畫）：整層的顯示、透明度與位移。 */
function SvgLayer({ id, className, children }: { id: string; className: string; children: ReactNode }) {
  const a = useArt(id);
  const { attrs, style } = elemProps(a, { svg: true });
  return <g {...attrs} data-layer="" className={className} style={style}>{children}</g>;
}
function HtmlLayer({ id, className, children }: { id: string; className: string; children: ReactNode }) {
  const a = useArt(id);
  const { attrs, style } = elemProps(a);
  // 與圖層同大小的框，子元素照原座標排；整層的位移、透明度、隱藏套在這個框上
  return <div {...attrs} data-layer="" className={className + ' cm-hlayer'} style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: '100%', ...style }}>{children}</div>;
}

/** 書法水印（front.watermark）：依書稿的水印字體、位置、大小與濃淡，壓在封面文字之下。 */
function Watermark({ c, def }: { c: Ctx; def: MasterDef }) {
  const st = c.book?.style;
  const text = c.t.watermark;
  const wm = st ? watermarkStyle(st.watermark) : null;
  const el = useElem('watermark');
  if (!st || !wm?.family || !st.wm.show || !text) return null;
  const { W, H } = c.g;
  const chars = [...text];
  // 文衡以 593 px = 240 mm 的設計比例訂水印字號，這裡換成毫米並隨開本高度縮放
  const k = H / 240;
  const pos = st.wm.position;
  const auto = def.wm?.(c) ?? { x: W - 26, y: 14, w: 22, h: H * 0.7, v: true };
  const box = pos === 'left' ? { x: 4, y: 14, w: 22, h: H * 0.7, v: true } : pos === 'center' ? { x: W / 2 - 13, y: H * 0.15, w: 26, h: H * 0.7, v: true } : pos === 'bottom' ? { x: 8, y: H - 46, w: W - 16, h: 26, v: false } : auto;
  let size = ((wm.size * st.wm.size) / 100) * (240 / 593) * k;
  size = Math.min(size, box.v ? box.w * 1.2 : (box.w - 4) / chars.length, box.v ? (box.h / chars.length) / wm.lineHeight : box.h);
  const { attrs, style: es } = elemProps(el, { color: c.p.ink });
  const sz = size * ((el?.e?.size ?? 100) / 100);
  return (
    <div {...attrs} className={'cm-b cm-wm' + (box.v ? ' cm-v' : '')} style={{
      left: box.x + 'mm', top: box.y + 'mm', width: box.w + 'mm', height: box.h + 'mm', display: 'flex', alignItems: 'center', justifyContent: 'center',
      fontFamily: `"${wm.family}", ${FONT.serif}`, fontSize: sz + 'mm', lineHeight: wm.lineHeight, fontWeight: wm.weight, whiteSpace: 'nowrap', overflow: 'hidden',
      color: c.p.ink, ...es, opacity: Math.min(0.4, (wm.opacity * st.wm.strength) / 100) * ((el?.e?.opacity ?? 100) / 100),
    }}>
      {text}
    </div>
  );
}

/**
 * 書稿自己的封面圖片（art.user）、底紋（art.texture）與套書書脊連圖（art.spinePano）：與文衡相同的書稿設定，
 * 疊在母版圖像之上、文字之下。圖片位置依書稿的「封面圖片位置」（封面、封面上半、封面下半、跨封面封底）。
 */
/** 書脊色帶高度（mm），同文衡的 40 px 色帶。 */
export const SPINE_BAND = 16;

/** 書脊底板：文字區單一底色，底部色帶（館藏圖母版放主圖局部）。見 MasterDef.spineBg。 */
function SpinePlate({ c, def }: { c: Ctx; def: MasterDef }) {
  const { g } = c;
  const b = g.b;
  const top = def.spineCap?.(c) ?? -b;
  const bandY = g.H - SPINE_BAND;
  const met = def.art?.find((a) => a.startsWith('met-'));
  const art = !c.noArt && met ? img(Number(met.slice(4))) : null;
  return (
    <>
      <div className="cm-b cm-spine-plate" style={{ left: g.x.spine + 'mm', top: top + 'mm', width: g.S + 'mm', height: bandY - top + 'mm', background: def.spineBg?.(c) ?? c.p.paper }} />
      <div className="cm-b cm-spine-band" style={{ left: g.x.spine + 'mm', top: bandY + 'mm', width: g.S + 'mm', height: SPINE_BAND + b + 'mm', background: def.spineBand?.(c) ?? c.p.accent }} />
      {art && <Plate id="spineBand" src={art} x={g.x.spine} y={bandY} w={g.S} h={SPINE_BAND + b} />}
    </>
  );
}

function BookArt({ c }: { c: Ctx }) {
  const st = c.book?.style;
  const tex = st ? textureCss(st.art.texture, c.p.ink) : null;
  const texEl = useArt('texture');
  const pano = useArt('spinePano');
  if (!st || !c.book) return null;
  const { g } = c;
  const b = g.b;
  const img = st.art.image;
  let box: { x: number; y: number; w: number; h: number } | null = null;
  if (img) {
    const fx = g.x.front;
    const fw = g.W + (g.Ff > 0 ? 0 : b);
    if (st.art.placement === 'spread') box = { x: -b, y: -b, w: g.total + 2 * b, h: g.H + 2 * b };
    else if (st.art.placement === 'frontTop') box = { x: fx, y: -b, w: fw, h: g.H / 2 + b };
    else if (st.art.placement === 'frontBottom') box = { x: fx, y: g.H * 0.55, w: fw, h: g.H * 0.45 + b };
    else box = { x: fx, y: -b, w: fw, h: g.H + 2 * b };
  }
  // 套書書脊連圖：一張長圖依各冊書脊寬度切開
  const sa = st.spineArt;
  let spine: CSSProperties | null = null;
  if (sa.source !== 'none') {
    const pxmm = 1;
    const total = Math.max(g.S, c.book.spineTotal) * pxmm;
    const off = c.book.spineOffset * pxmm;
    const h = g.H + 2 * b;
    if (sa.source === 'image' && sa.image) {
      const sl = spineSlice(sa.image.width, sa.image.height, total, h, off);
      spine = { backgroundImage: `url("${sa.image.src}")`, backgroundSize: sl.size.replace(/px/g, 'mm'), backgroundPosition: sl.position.replace(/px/g, 'mm') };
    } else {
      const p = panoCss(sa.source, st.palette, total * 10, h * 10);
      if (p) spine = { backgroundImage: p, backgroundSize: `${total}mm ${h}mm`, backgroundPosition: `${-off}mm 0` };
    }
  }
  const texProps = elemProps(texEl);
  const panoProps = elemProps(pano);
  return (
    <>
      {tex && (
        <div {...texProps.attrs} className="cm-b cm-texture" style={{ left: -b + 'mm', top: -b + 'mm', width: g.total + 2 * b + 'mm', height: g.H + 2 * b + 'mm', backgroundImage: tex.image, backgroundSize: tex.size, ...texProps.style, opacity: (st.art.textureStrength / 100) * 0.4 * ((texEl?.e?.opacity ?? 100) / 100) }} />
      )}
      {img && box && (
        <Plate id="user" src={{ url: img.src, w: img.width, h: img.height }} {...box} pos={`50% ${st.art.focusY}%`} style={{ opacity: st.art.opacity / 100 }} />
      )}
      {spine && (
        <div {...panoProps.attrs} className="cm-b cm-spine-pano" style={{ left: g.x.spine + 'mm', top: -b + 'mm', width: g.S + 'mm', height: g.H + 2 * b + 'mm', ...spine, ...panoProps.style, opacity: (sa.opacity / 100) * ((pano?.e?.opacity ?? 100) / 100) }} />
      )}
    </>
  );
}

/**
 * 一張完整展開面：結構層（版面裝飾）、圖像層（母版插畫與館藏圖像）、書稿圖片與底紋，
 * 再疊五個面板的出版元素。所有出版元素都帶永久 ID（data-el），樣張庫與正式編輯器相同。
 */
export function Flat({ def, c }: { def: MasterDef; c: Ctx }) {
  const { g } = c;
  const b = g.b;
  const W = g.total + 2 * b;
  const H = g.H + 2 * b;
  const [slots, setSlots] = useState<ZSlots>({ svgBottom: null, svgTop: null, htmlBottom: null, htmlTop: null });
  const slot = useCallback(<K extends keyof ZSlots>(k: K) => (n: ZSlots[K]) => setSlots((s) => (s[k] === n ? s : { ...s, [k]: n })), []);
  const refs = useMemo(() => ({ svgBottom: slot('svgBottom'), svgTop: slot('svgTop'), htmlBottom: slot('htmlBottom'), htmlTop: slot('htmlTop') }), [slot]);
  // 面板兩側是裁切線還是折線，供安全區檢查使用
  const edge = (key: string, side: 'l' | 'r') => {
    const first = g.F > 0 ? 'backFlap' : 'back';
    const last = g.Ff > 0 ? 'frontFlap' : 'front';
    return (side === 'l' && key === first) || (side === 'r' && key === last) ? 'trim' : 'fold';
  };
  const credit = g.F > 0 ? 'backFlap' : 'back';
  const panel = (key: string, x: number, w: number, node: ReactNode) =>
    w > 0 ? (
      <div className="cm-panel" data-panel={key} data-w={w} data-left={edge(key, 'l')} data-right={edge(key, 'r')} data-hinge={g.hinge || undefined}
        style={{ left: x + b + 'mm', top: b + 'mm', width: w + 'mm', height: g.H + 'mm' }}>
        {def.whole ? null : (
          <PanelCtx.Provider value={key}>
            {key === 'front' && <Watermark c={c} def={def} />}
            {node}
            {key === credit && <Credits c={c} x={key === 'back' ? 14 + (g.hinge ?? 0) : 10} y={g.H - 11.2} w={w - (key === 'back' ? 28 : 20) - (g.hinge ?? 0)} />}
          </PanelCtx.Provider>
        )}
      </div>
    ) : null;
  // 簡體書稿換成 SC 字型優先（繁體書稿用預設的 TC 堆疊）
  const sc = c.book ? c.book.style.script === 'sc' : c.t.sc;
  const fonts = sc ? { '--cm-serif': FONT_STACKS.sc.serif, '--cm-sans': FONT_STACKS.sc.sans, '--cm-kai': FONT_STACKS.sc.kai } : {};
  const edits = c.edits ?? NO_EDITS;
  const edit = useMemo(() => ({ t: c.t, edits, showAll: !!c.showAll }), [edits, c.t, c.showAll]);
  return (
    <EditCtx.Provider value={edit}>
    <ScaleCtx.Provider value={designScale(g)}>
    <ZCtx.Provider value={slots}>
    <div className="cm-flat" data-master={def.id} data-script={sc ? 'sc' : 'tc'} lang={sc ? 'zh-Hans' : 'zh-Hant'} style={{ ...fonts, width: W + 'mm', height: H + 'mm', background: def.whole && c.book ? c.book.style.palette.paper : c.p.paper, color: c.p.ink }}>
      <svg className="cm-svg" width={W + 'mm'} height={H + 'mm'} viewBox={`${-b} ${-b} ${W} ${H}`}>
        <g className="cm-z-bottom" ref={refs.svgBottom} />
        {def.base && <SvgLayer id="base" className="cm-base">{def.base(c)}</SvgLayer>}
        {!c.noArt && def.deco && <SvgLayer id="illus" className="cm-deco">{def.deco(c)}</SvgLayer>}
        <g className="cm-z-top" ref={refs.svgTop} />
      </svg>
      <div className="cm-layer" style={{ left: b + 'mm', top: b + 'mm', width: g.total + 'mm', height: g.H + 'mm' }}>
        <div className="cm-zh-bottom" ref={refs.htmlBottom} style={{ display: 'contents' }} />
        {def.htmlBase && <HtmlLayer id={def.base ? 'base2' : 'base'} className="cm-base">{def.htmlBase(c)}</HtmlLayer>}
        {!c.noArt && def.htmlDeco && <HtmlLayer id={def.deco ? 'illus2' : 'illus'} className="cm-deco">{def.htmlDeco(c)}</HtmlLayer>}
        {!def.whole && <SpinePlate c={c} def={def} />}
        {!def.whole && <BookArt c={c} />}
        <div className="cm-zh-top" ref={refs.htmlTop} style={{ display: 'contents' }} />
      </div>
      {panel('backFlap', g.x.bf, g.F, def.flapB ? def.flapB(c) : <StdFlapB c={c} />)}
      {panel('back', g.x.back, g.W, def.back ? def.back(c) : <StdBack c={c} />)}
      {panel('spine', g.x.spine, g.S, def.spine ? def.spine(c) : <StdSpine c={c} />)}
      {panel('front', g.x.front, g.W, def.front(c))}
      {panel('frontFlap', g.x.ff, g.Ff, def.flapF ? def.flapF(c) : <StdFlapF c={c} />)}
    </div>
    </ZCtx.Provider>
    </ScaleCtx.Provider>
    </EditCtx.Provider>
  );
}

/** 摺線、裁切線、精裝書槽與包邊的檢視輔助線（不屬於印刷內容）。 */
export function Guides({ g }: { g: Geo }) {
  const b = g.b;
  const W = g.total + 2 * b;
  const H = g.H + 2 * b;
  const xs = [g.x.back, g.x.spine, g.x.front, g.x.ff].filter((x) => x > 0 && x < g.total);
  if (g.F > 0) xs.push(g.x.back);
  if (g.Ff > 0) xs.push(g.x.ff);
  const hinge = g.hinge ? [g.x.spine - g.hinge, g.x.front + g.hinge] : [];
  return (
    <svg className="cm-guides" width={W + 'mm'} height={H + 'mm'} viewBox={`${-b} ${-b} ${W} ${H}`}>
      <rect x={0} y={0} width={g.total} height={g.H} fill="none" stroke="#e0218a" strokeWidth={0.2} />
      {[...new Set(xs)].map((x) => (
        <line key={x} x1={x} x2={x} y1={-b} y2={g.H + b} stroke="#00a0e0" strokeWidth={0.2} strokeDasharray="1.5 1" />
      ))}
      {hinge.map((x) => (
        <line key={'h' + x} x1={x} x2={x} y1={-b} y2={g.H + b} stroke="#00a0e0" strokeWidth={0.15} strokeDasharray="0.6 0.6" />
      ))}
      {g.part === 'case' && <path d={`M${-b} ${-b}H${g.total + b}V${g.H + b}H${-b}Z M0 0V${g.H}H${g.total}V0Z`} fill="rgba(0,0,0,.16)" fillRule="evenodd" />}
    </svg>
  );
}
