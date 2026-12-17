import { PT_MM } from '../../adaptive/units';
import { createContext, useContext, useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { watermarkStyle } from '../../core/project';
import { titleWeightOf } from '../engine/coverType';
import { sideFontOf } from '../engine/titleFonts';
import { designScale } from '../engine/geometry';
import { img } from '../masters/artworks';
import { Fit, FONT, fontCss, slotFace, hasVolMark, isDark, Plate, Press, SecondaryCredits, Span, StdSpine, TitleText, useElem, elemProps, useFontsVersion, volText, EditCtx, type ElemRef } from '../masters/kit';
import type { Ctx, MasterDef } from '../masters/types';
import { WhBack, WhFlapB, WhFlapF } from './wenhengPanels';
import { glyphLayout, hiIndex } from './glyph';
import type { ArtSpec, BigSpec, Bleed, Block, Box, DecoProps, LayoutSpec, Mapper, MasterSpec, Mineral, PatternKind, ShapeSpec, Tone } from './spec';

/**
 * 版式引擎：把版式描述（spec.ts）畫成封面。
 * 所有版式共用這裡的換算、文字堆疊、自動縮字、圖區與色塊；封底、書脊、勒口用 kit.tsx 的標準件，
 * 字體、字級、字距、行距與間距一律取自樣式表（Ctx.ty），所以「字體與間距」面板對每一款都有效。
 */

/** 版式的設計基準開本：B5。 */
export const BASE = { W: 176, H: 250 } as const;

const kx = (c: Ctx) => c.g.W / BASE.W;
const ky = (c: Ctx) => c.g.H / BASE.H;
/** Fit 會再乘 designScale；先除掉，讓字級在 B5 等於樣式表的值、其他開本按比例。 */
const pt = (c: Ctx, v: number) => (v * Math.min(kx(c), ky(c))) / designScale(c.g);

export function toneOf(c: Ctx, t: Tone): string {
  return t === 'paper' || t === 'ink' || t === 'accent' || t === 'mute' ? c.p[t] : t;
}

/** 半透明版本（#rrggbb → #rrggbbaa） */
const alpha = (hex: string, a: number) => (/^#[0-9a-f]{6}$/i.test(hex) ? hex + Math.round(a * 255).toString(16).padStart(2, '0') : hex);

/**
 * 裝飾外框（Mapper.Deco）：裝飾畫在圖像層，不在面板裡，所以鍵就是 deco:<名稱>，直接查編輯設定。
 * 使用者的隱藏設定優先；沒設定時照母版的 hide（預設隱藏，打開「顯示全部」時照常畫出）。
 */
function DecoBox({ el, hide, className, style, children }: DecoProps) {
  const ed = useContext(EditCtx);
  const e = el && ed ? ed.edits[el] : undefined;
  const ref: ElemRef | null = el && ed ? { key: el, field: el, e, hidden: e?.hidden ?? (!!hide && !ed.showAll), defHidden: !!hide } : null;
  const p = elemProps(ref);
  const hidden = ref ? ref.hidden : !!hide;
  return (
    <div {...p.attrs} className={className} data-el={el} data-hidden={hidden ? '' : undefined} data-default-hidden={hide ? '' : undefined}
      style={{ ...style, ...p.style, ...(hidden ? { visibility: 'hidden' as const } : {}) }}>{children}</div>
  );
}

export function mapper(c: Ctx): Mapper {
  const X = kx(c);
  const Y = ky(c);
  const { W, H, b, Ff, rtl } = c.g;
  const fx = c.g.x.front;
  // 封面外緣（無前勒口時是裁切線）要延伸到出血；版式的 l（書脊側）、r（外緣）指左翻時的左右，
  // 右翻時版面不鏡像，左緣成了外緣、右緣貼著書脊
  const outer = Ff > 0 ? 0 : b;
  return {
    X, Y, fx, Deco: DecoBox,
    x: (v) => fx + v * X,
    y: (v) => v * Y,
    box: (r: Box, bl: Bleed = {}) => {
      let x0 = fx + r.x * X;
      let x1 = fx + (r.x + r.w) * X;
      let y0 = r.y * Y;
      let y1 = (r.y + r.h) * Y;
      if (bl.l) x0 = fx - (rtl ? outer : 0);
      if (bl.r) x1 = fx + W + (rtl ? 0 : outer);
      if (bl.t) y0 = -b;
      if (bl.b) y1 = H + b;
      return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    },
    tone: (t) => toneOf(c, t),
  };
}

/** 文字顏色：依底色深淺自動選深字或淺字。 */
function inks(c: Ctx, on: Tone = 'paper') {
  const bg = toneOf(c, on);
  const { ink, paper, accent, mute } = c.p;
  if (!isDark(bg)) {
    // 淺底：用母版裡較深的那個顏色（深底母版的 ink 是淺色，這時改用 paper）
    const dark = isDark(ink) || !isDark(paper) ? (isDark(ink) ? ink : '#1a1a1a') : paper;
    return { main: dark, mute: dark === ink ? mute : alpha(dark, 0.72), accent: isDark(accent) ? accent : dark };
  }
  const light = !isDark(ink) ? ink : !isDark(paper) ? paper : '#ffffff';
  return { main: light, mute: light === ink && !isDark(mute) ? mute : alpha(light, 0.78), accent: isDark(accent) ? light : accent };
}

/** 橫排書名：第一行、連接字（圈）、第二行（可用強調色）、冊次。 */
function HTitle({ c, accent }: { c: Ctx; accent: string }) {
  const { title1, connector, title2, title } = c.t;
  const col = c.ty.titleAccent2 ? accent : undefined;
  const split = title1 || title2 || connector;
  return (
    <>
      {split ? (
        <>
          {title1 && <Span field="title1">{title1}</Span>}
          {title1 && (title2 || connector) ? <br /> : null}
          {connector && (
            <Span field="connector" className="cm-conn" style={{ color: accent, fontWeight: 500, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '0.86em', height: '0.86em', fontSize: '0.62em', lineHeight: 1, letterSpacing: 0, border: `0.05em solid ${accent}`, borderRadius: '50%', verticalAlign: '0.3em', marginRight: '0.2em', padding: '0.18em', boxSizing: 'content-box' }}>{connector}</Span>
          )}
          {title2 && <Span field="title2" style={{ color: col }}>{title2}</Span>}
        </>
      ) : title}
      {hasVolMark(c) && <Span field="volume" extra className="cm-vol-line" style={{ color: accent }}>{volText(c)}</Span>}
    </>
  );
}

const DEFAULT_ORDER: Block[] = ['pinyin', 'title', 'subtitle', 'authors'];

/**
 * 直排文字區是否超出：量各塊實際排出的位置（含塊內往左溢出的列），不量外層 flex 的寬。
 * 直排塊放在橫排 flex 裡時，瀏覽器算外層寬度會用另一個假設的列高，常比各塊實際寬很多，量它會誤報溢出。
 */
function colsOver(b: HTMLElement, i: HTMLElement) {
  return colsNeed(b, i) > 0;
}

const PX_MM = 25.4 / 96;

/** 直排文字區超出框的寬度（毫米，未超出為 0）。 */
function colsNeed(b: HTMLElement, i: HTMLElement): number {
  const kids = [...i.children].filter((e): e is HTMLElement => e instanceof HTMLElement && !e.classList.contains('cm-l-slipbg'));
  if (!kids.length) return Math.max(0, Math.max(i.offsetWidth, i.scrollWidth) - b.clientWidth - 1) * PX_MM;
  const br = b.getBoundingClientRect();
  const s = b.clientWidth ? br.width / b.clientWidth : 1;
  let lo = Infinity;
  let hi = -Infinity;
  for (const e of kids) {
    const r = e.getBoundingClientRect();
    lo = Math.min(lo, r.left - Math.max(0, e.scrollWidth - e.clientWidth) * s);
    hi = Math.max(hi, r.right);
  }
  const over = Math.max(br.left - s - lo, hi - br.right - s, 0);
  return over > 0 ? (over / s + 1) * PX_MM : 0;
}

/**
 * 書名造型（F、J 系列）另外定位在文字區旁；文字區（副書名、作者）內容變長時不得壓到書名造型。
 * 只檢查起點在書名造型之前（橫排在上方、直排在右方）的文字區，量各塊的實際範圍。
 */
function hitsGlyph(b: HTMLElement, i: HTMLElement, v: boolean): boolean {
  return glyphClash(b, i, v) > 0.1;
}

/** 文字區壓到書名造型的深度（毫米，含 1.5 mm 間隙）：橫排在上方時是往下要讓出的距離，直排在左方時是往左要讓出的距離。 */
function glyphClash(b: HTMLElement, i: HTMLElement, v: boolean): number {
  const glyph = b.closest('.cm-panel')?.querySelector<HTMLElement>(':scope > .cm-l-glyph, .cm-l-glyph');
  if (!glyph || b.contains(glyph)) return 0;
  const g = glyph.getBoundingClientRect();
  const br = b.getBoundingClientRect();
  if (!g.width || !g.height) return 0;
  const s = b.clientWidth ? br.width / b.clientWidth : 1;
  const gap = 1.5 / PX_MM * s;
  let need = 0;
  for (const e of i.children) {
    const r = e.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const xo = Math.min(r.right, g.right) - Math.max(r.left, g.left);
    const yo = Math.min(r.bottom, g.bottom) - Math.max(r.top, g.top);
    if (v && yo > 0) {
      // 直排：在書名造型右方（先讀）時不得伸進它右緣；在左方（後讀）時不得伸進它左緣
      if (br.right > g.right && r.left < g.right + gap) need = Math.max(need, g.right + gap - r.left);
      else if (br.right <= g.right && br.left < g.left && r.right > g.left - gap) need = Math.max(need, r.right + gap - g.left);
    } else if (!v && br.top < g.top && xo > 0 && r.bottom > g.top - gap) need = Math.max(need, r.bottom + gap - g.top);
  }
  return need > 0 ? (need / s) * PX_MM : 0;
}

/**
 * 文字區與書名造型之間的讓位：橫排文字區在書名造型上方、縮到下限仍壓到書名時，
 * 書名造型整組往下讓出這段距離（毫米），在自己的框裡重新排字。
 */
export const GlyphPushCtx = createContext<{ push: number; set: (mm: number) => void } | null>(null);

function FrontText({ children }: { children: ReactNode }) {
  const [push, set] = useState(0);
  return <GlyphPushCtx.Provider value={{ push, set }}>{children}</GlyphPushCtx.Provider>;
}

/** 封面文字區：依版式順序排出版元素，塊與塊之間用樣式表的間距；放不下時逐步縮小書名。 */
function TextStack({ c, L, by }: { c: Ctx; L: LayoutSpec; by?: boolean }) {
  const T0 = L.text;
  // by：另成一組的作者區（byline）
  // byline 不沿用書名區的底色（on）與直排，未指定時視為橫排、在紙色上
  const T = by && T0.byline ? { ...T0, on: undefined, dir: 'h' as const, ...T0.byline, order: ['authors'] as Block[], slip: undefined } : T0;
  const ty = c.ty;
  const X = kx(c);
  const Y = ky(c);
  const v = T.dir === 'v';
  const align = T.align ?? 'left';
  const valign = T.valign ?? 'top';
  const col = inks(c, T.slip?.bg ?? T.on);
  const hinge = c.g.hinge ?? 0;
  // 樣式表的「書名區起點」：top 對齊時是文字起點（下緣不動），其他對齊時整區平移
  const d = by ? 0 : ty.top - T.box.y;
  const y0 = (valign === 'top' && !by ? ty.top : T.box.y + d) * Y;
  const y1 = (T.box.y + T.box.h + (valign === 'top' ? 0 : d)) * Y;
  // 精裝書殼：版面往外緣讓出書槽寬；貼著書脊側的文字區改成縮窄（右翻時書槽在封面右緣）
  const atSpine = c.g.rtl ? T.box.x + T.box.w > BASE.W - 1 : T.box.x < 1;
  const x0 = T.box.x * X + (c.g.rtl ? (atSpine ? 0 : -hinge) : hinge);
  const w = Math.max(10, T.box.w * X - (atSpine ? hinge : 0));
  const h = Math.max(12, y1 - y0);
  const [k, setK] = useState(1);
  // 縮到下限仍放不下：直排往空白一側加寬、橫排往下加高（毫米），不再只靠縮字或被裁掉
  const [grow, setGrow] = useState(0);
  const [shift, setShift] = useState(0);
  const gp = useContext(GlyphPushCtx);
  const [stackOver, setStackOver] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  // 字型載入後從原尺寸重量：後備字型量到的溢出會把 k 永久縮小，正式輸出（重新掛載、字型已就緒）卻是 k=1，兩條輸出路徑書名大小不同（#162）
  const fontsV = useFontsVersion();
  const sig = JSON.stringify([
    fontsV, L.id, by, T, c.g.W, c.g.H, hinge,
    c.t.title, c.t.subtitle, c.t.titleEn, c.t.authors, c.t.role, c.t.roleFirst,
    c.t.credits, c.t.credits2, c.t.creditLang, c.t.creditLatin, hasVolMark(c) ? volText(c) : '',
    ty.fonts, ty.titleFont, ty.titleWeight, ty.titleSize, ty.titleLeading, ty.titleTracking,
    ty.top, ty.gapTitle, ty.gapSub, ty.gapPinyin,
    ty.subSize, ty.subTracking, ty.authorSize, ty.authorTracking,
    ty.pinyinSize, ty.pinyinTracking, ty.pinyinUpper,
  ]);
  const last = useRef(sig);
  // 讓出空間：直排靠右（或靠左）時往另一側的空白加寬，不越過書名造型與版心邊（10 mm）；
  // 橫排在書名造型上方時往下加高，書名造型往下讓位（最多讓出自身框高的四成）。回傳是否還有調整。
  const makeRoom = (b: HTMLElement, i: HTMLElement): boolean => {
    if (v) {
      if (align === 'center') return false;
      const glyph = b.closest('.cm-panel')?.querySelector<HTMLElement>('.cm-l-glyph');
      const br = b.getBoundingClientRect();
      const s = b.clientWidth ? br.width / b.clientWidth : 1;
      const g = glyph?.getBoundingClientRect();
      const left = align === 'right';
      const clash = glyphClash(b, i, true);
      // 在書名造型左方、靠右對齊：整區往左讓開（書名造型排成多欄時會伸到文字區上）
      if (clash > 0 && left && g && br.right <= g.right) {
        const add = Math.min(clash + 0.2, x0 - grow - shift - 10);
        if (add < 0.2) return false;
        setShift((x) => Math.round((x + add) * 100) / 100);
        return true;
      }
      const need = colsNeed(b, i) + clash;
      // 這一側若有書名造型，最多長到它旁邊 1.5 mm
      const gRoom = g && g.width ? (left ? (br.left - g.right) : (g.left - br.right)) / s * PX_MM - 1.5 : Infinity;
      const edge = left ? x0 - grow - shift - 10 : c.g.W - 10 - (x0 + w + grow);
      const room = Math.min(edge, gRoom < -1 ? Infinity : gRoom);
      const add = Math.min(need, room);
      if (add < 0.2) return false;
      setGrow((x) => Math.round((x + add) * 100) / 100);
      return true;
    }
    if (by || !gp || !L.glyph || valign !== 'top') return false;
    const need = Math.max(0, i.offsetHeight - b.clientHeight) * PX_MM;
    const clash = glyphClash(b, i, false);
    const maxPush = L.glyph.box.h * Y * 0.4;
    const push = Math.min(maxPush, gp.push + clash);
    const changed = (need > 0.2 && grow + need <= maxPush + 0.01) || push - gp.push > 0.2;
    if (!changed) return false;
    if (need > 0.2) setGrow((x) => Math.round((x + need) * 100) / 100);
    if (push - gp.push > 0.2) gp.set(Math.round(push * 100) / 100);
    return true;
  };
  // 每次渲染都量（字型載入、Fit 縮字都會改尺寸）；只在溢出時縮小，k 有下限，不會無限迴圈
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    if (last.current !== sig) {
      last.current = sig;
      if (!by && gp?.push) gp.set(0);
      if (grow) setGrow(0);
      if (shift) setShift(0);
      if (k !== 1 || grow || shift) return setK(1);
    }
    const b = box.current;
    const i = inner.current;
    if (!b || !i || b.getClientRects().length === 0) return;
    const over = (v ? (T.slip ? Math.max(i.offsetWidth, i.scrollWidth) > b.clientWidth + 1 : colsOver(b, i)) : i.offsetHeight > b.clientHeight + 1) || hitsGlyph(b, i, v);
    // Fit measures each block separately; the stack must also fit their combined width.
    if (over && k > 0.56) {
      setStackOver(false);
      setK((x) => Math.round(x * 0.93 * 1000) / 1000);
      return;
    }
    if (over && !T.slip && makeRoom(b, i)) return;
    setStackOver(v && over);
  });
  // 裡面的 Fit 自己縮字後不會讓這一層重新渲染；尺寸一變就重量一次，免得留下過時的溢出標記
  const [, remeasure] = useReducer((x: number) => x + 1, 0);
  useEffect(() => {
    const b = box.current;
    const i = inner.current;
    if (!b || !i || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => remeasure());
    ro.observe(b);
    ro.observe(i);
    return () => ro.disconnect();
  }, []);
  // 書名造型（F 系列）另外排書名；冊次改成文字區的第一塊
  const order0 = (T.order ?? DEFAULT_ORDER).filter((b) => (by || !T0.byline || b !== 'authors') && !(L.glyph && b === 'title'));
  const order = L.glyph && !by && !order0.includes('volume') ? (['volume', ...order0] as Block[]) : order0;
  const tMax = pt(c, ty.titleSize) * (T.titleScale ?? 1) * k;
  // 副書名與作者跟書名同字體；書名用毛筆、裝飾字時改用宋體或黑體，小字才讀得清楚
  const sideFont = sideFontOf(ty.titleFont);
  // 各元素獨立選的字體（字體與間距面板）；沒選就照母版
  const tf = titleFace(c);
  const subF = slotFace(ty.fonts?.subtitle, 400);
  const authF = slotFace(ty.fonts?.author, 500);
  const names = c.t.authors.length > (T.authorsMax ?? 8) ? [...c.t.authors.slice(0, (T.authorsMax ?? 8) - 1), '等'] : c.t.authors;
  // 各塊與上一塊的間距（毫米）
  const gapBefore = (blk: Block, prev: Block | undefined) => {
    if (!prev) return 0;
    if (blk === 'title') return prev === 'pinyin' ? ty.gapPinyin : ty.gapTitle;
    if (blk === 'subtitle') return ty.gapTitle;
    if (blk === 'authors') return prev === 'subtitle' ? ty.gapSub : ty.gapTitle;
    if (blk === 'rule') return ty.gapTitle * 0.6;
    if (blk === 'pinyin') return ty.gapPinyin;
    if (blk === 'volume') return ty.gapSub;
    return ty.gapSub;
  };
  // 整區縮放 k 也套用到橫排的副書名、作者等（放不下時整組一起縮，不再只縮書名），不低於各自的下限
  const fitted = (size: number, floor: number) => pt(c, Math.max(Math.min(size, floor), size * k));
  const present = order.filter((b) => (b === 'pinyin' ? !!c.t.titleEn : b === 'subtitle' ? !!c.t.subtitle : b === 'authors' ? !!(c.t.authors.length || c.t.credits?.length || c.t.credits2?.length) : b === 'volume' ? hasVolMark(c) : true));
  const sp = (mm: number): CSSProperties => (v
    ? { position: 'relative', left: 0, top: 0, marginRight: mm + 'mm', flex: 'none' }
    : { position: 'relative', left: 0, top: 0, marginTop: mm + 'mm', flex: 'none' });
  // 直排時 text-align 管的是每列的上下位置：一律從列頂排起
  const ta = v ? undefined : align;
  const node = (blk: Block, i: number) => {
    const gap = gapBefore(blk, present[i - 1]) * (v ? X * k : Y);
    const s = sp(gap);
    const fw = v ? undefined : w - (T.slip ? 6 * X : 0);
    const fh = v ? h - (T.slip ? 6 * X : 0) : undefined;
    switch (blk) {
      case 'pinyin':
        return (
          <Fit key={blk} field="pinyin" x={0} y={0} w={fw} h={fh} v={v} max={fitted(ty.pinyinSize, 4.5)} min={4.5} lines={v ? 2 : 3} extraLines={1} oneFirst lh={1.45} color={col.mute} align={ta} tracking={ty.pinyinTracking} style={{ ...s, textTransform: ty.pinyinUpper ? 'uppercase' : undefined }}>
            {c.t.titleEn}
          </Fit>
        );
      case 'title':
        return (
          <Fit key={blk} field="title" x={0} y={0} w={fw} h={fh} v={v} max={tMax} min={Math.min(14, tMax)} lines={T.titleLines ?? (v ? 2 : 3)} extraLines={1} lh={ty.titleLeading} font={tf.font} weight={tf.weight} tracking={ty.titleTracking} color={T.titleTone ? toneOf(c, T.titleTone) : col.main} align={ta} style={{ ...s, ...tf.style }}>
            {v ? <TitleText c={c} accent2={ty.titleAccent2 ? col.accent : undefined} /> : <HTitle c={c} accent={col.accent} />}
          </Fit>
        );
      case 'subtitle':
        return (
          <Fit key={blk} field="subtitle" x={0} y={0} w={fw} h={fh} v={v} max={fitted(ty.subSize, 6.5)} min={6.5} lines={2} extraLines={1} oneFirst={v} lh={1.45} font={subF?.font ?? (v ? sideFont : 'serif')} weight={subF?.weight} color={col.mute} align={ta} tracking={ty.subTracking} style={{ ...s, ...subF?.style }}>
            {c.t.subtitle}
          </Fit>
        );
      case 'authors':
        return (
          <Fit key={blk} field="authors" x={0} y={0} w={fw} h={fh} v={v} max={fitted(ty.authorSize, 6.5)} min={6.5} lines={2 + (c.t.credits?.length ?? 0) + (c.t.credits2?.length ?? 0)} oneFirst={v} lh={1.4} weight={authF?.weight ?? 500} font={authF?.font ?? (v ? sideFont : 'serif')} color={col.main} align={ta} tracking={c.t.creditLatin ? 0.02 : ty.authorTracking} style={{ ...s, ...authF?.style }}>
            <Byline c={c} names={v ? (c.t.authors.length > 3 ? [...c.t.authors.slice(0, 2), '等'] : c.t.authors) : names} mute={col.mute} v={v} />
          </Fit>
        );
      case 'volume':
        return (
          <Fit key={blk} field="volume" x={0} y={0} w={fw} h={fh} v={v} max={fitted(ty.subSize * 1.15, 6.5)} min={6.5} lines={1} lh={1.3} weight={600} font={ty.titleFont} color={col.accent} align={ta} tracking={0.2} style={s}>
            {volText(c)}
          </Fit>
        );
      case 'rule':
        return <div key={blk} className="cm-u-rule" style={{ ...s, alignSelf: v ? undefined : align === 'center' ? 'center' : align === 'right' ? 'flex-end' : 'flex-start', width: v ? '0.5mm' : 16 * X + 'mm', height: v ? 16 * Y + 'mm' : '0.5mm', background: col.accent }} />;
    }
  };
  const justify = { top: 'flex-start', center: 'center', bottom: 'flex-end' }[valign];
  const innerStyle: CSSProperties = v
    ? { position: 'absolute', top: 0, height: '100%', display: 'flex', flexDirection: 'row-reverse', alignItems: 'flex-start', ...(align === 'left' ? { left: 0 } : align === 'center' ? { left: '50%', transform: 'translateX(-50%)' } : { right: 0 }) }
    : { position: 'absolute', left: 0, width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'stretch', ...(valign === 'top' ? { top: 0 } : valign === 'bottom' ? { bottom: 0 } : { top: '50%', transform: 'translateY(-50%)' }) };
  const pad = 3 * X;
  // 題簽的底色與框線另成一個元素（front.slip），可以單獨加工，不連帶簽內的書名與作者
  const slip: CSSProperties = T.slip ? { padding: pad + 'mm', isolation: 'isolate', boxSizing: 'border-box', ...(v ? {} : { height: 'auto' }) } : {};
  const slipBg: CSSProperties | null = T.slip ? { position: 'absolute', inset: 0, zIndex: -1, pointerEvents: 'none', background: T.slip.bg ? toneOf(c, T.slip.bg) : undefined, outline: T.slip.line ? `0.3mm solid ${toneOf(c, T.slip.line)}` : undefined, outlineOffset: T.slip.line ? -1.3 * X + 'mm' : undefined } : null;
  return (
    <div ref={box} className={'cm-b cm-u-stack' + (by ? ' cm-u-byline' : '')} data-layout={L.id} data-over={stackOver ? '' : undefined} style={{ left: (v && align === 'right' ? x0 - grow - shift : x0) + 'mm', top: y0 + 'mm', width: (v ? w + grow : w) + 'mm', height: (v ? h : h + grow) + 'mm', overflow: 'hidden', display: 'flex', flexDirection: 'column', justifyContent: justify }}>
      <div ref={inner} className={T.slip ? 'cm-l-slip' : undefined} style={{ ...innerStyle, ...slip }}>{slipBg && <i className="cm-l-slipbg" data-fx={by ? undefined : 'front.slip'} aria-hidden="true" style={slipBg} />}{present.map(node)}</div>
    </div>
  );
}

/**
 * 作者列：姓名之間空出約一字寬，責任方式（著、編著、主編）縮小、改淡色、與姓名隔半字，
 * 讓「作者」與「著」在視覺上分成兩層，不再黏成一串。橫排、直排共用（用邏輯方向的 margin）。
 */
function Byline({ c, names, mute, v }: { c: Ctx; names: string[]; mute: string; v?: boolean }) {
  const t = c.t;
  const role = t.role;
  const rf = slotFace(c.ty.fonts?.role, 400);
  const roleEl = role ? <Span field="role" style={{ color: mute, fontWeight: rf?.weight ?? 400, ...(rf ? { fontFamily: fontCss(rf.font), ...rf.style } : {}), fontSize: '0.82em', letterSpacing: t.creditLatin ? '0.02em' : '0.12em', ...(t.roleFirst ? { marginInlineEnd: '0.3em' } : { marginInlineStart: '0.3em' }) }}>{role}</Span> : null;
  // 西文姓名直排時整行側轉（不逐字母直排）；RTL 署名保留書寫方向
  return (
    <>
      <span dir={t.creditDir} style={v && t.creditLatin ? { textOrientation: 'mixed' } : undefined}>
        {t.roleFirst && roleEl}
        {names.map((n, i) => (
          <span key={i} style={i ? { marginInlineStart: t.creditLatin ? '0.4em' : '0.8em' } : undefined}>{i && t.creditLatin ? ', ' : ''}<span dir="auto">{n}</span></span>
        ))}
        {!t.roleFirst && role && <span> </span>}
        {!t.roleFirst && roleEl}
      </span>
      <SecondaryCredits c={c} style={{ color: mute }} />
    </>
  );
}

/** 出版社標誌＋社名。 */
function PressBlock({ c, L }: { c: Ctx; L: LayoutSpec }) {
  const P = L.press;
  if (P.w <= 0) return null;
  const X = kx(c);
  const Y = ky(c);
  const col = inks(c, P.on);
  const s = (P.s ?? 8) * X;
  // Press 會再乘開本係數 designScale；先除掉，避免字級被開本比例縮兩次（窄開本社名曾縮到 4 pt）
  const size = pt(c, P.pt ?? 9);
  const design = P.pt ?? 9;
  // 貼著書脊側的出版社字樣讓出書槽寬（右翻時書槽在封面右緣）
  const x = P.x * X + (c.g.hinge ?? 0) * (c.g.rtl ? (P.x + P.w > BASE.W - 1 ? -1 : 0) : P.x < 1 ? 1 : 0);
  const w = P.w * X;
  if (P.stack) return <Press c={c} x={x} y={P.y * Y} w={w} s={s} layout="col" color={col.main} size={size} design={design} />;
  if (P.align === 'right') return <Press c={c} x={x} y={P.y * Y} w={w} s={s} layout="rowR" color={col.main} size={size} design={design} />;
  if (P.align === 'left') return <Press c={c} x={x} y={P.y * Y} w={w} s={s} layout="row" color={col.main} size={size} design={design} />;
  return <Press c={c} x={x} y={P.y * Y} w={w} s={s} layout="rowC" color={col.main} size={size} design={design} />;
}

const enc = (svg: string) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;

/** 底紋：一個重複單元（SVG），回傳 CSS 背景與單元大小（毫米）。 */
export function patternCss(kind: PatternKind, color: string, cell?: number): { image: string; size: number } {
  const st = `fill="none" stroke="${color}"`;
  switch (kind) {
    case 'huiwen': {
      // 回紋：方形螺旋，四方連續
      const n = cell ?? 9;
      return { size: n, image: enc(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 12"><path d="M1 11V1h10v8H3V3h6v4H5" ${st} stroke-width="0.9" stroke-linecap="square"/></svg>`) };
    }
    case 'lattice': {
      // 窗櫺：方格加斜十字
      const n = cell ?? 10;
      return { size: n, image: enc(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><path d="M0 0H10V10H0Z M5 0V10 M0 5H10" ${st} stroke-width="0.35"/><path d="M5 1.5L8.5 5L5 8.5L1.5 5Z" ${st} stroke-width="0.35"/></svg>`) };
    }
    case 'slips': {
      // 竹簡：寬窄不一的直條
      const n = cell ?? 24;
      const bars = [[0, 2.4], [3.2, 1.6], [5.6, 2.8], [9.4, 1.2], [11.4, 2.2], [14.4, 3], [18.2, 1.4], [20.4, 2.6]];
      return { size: n, image: enc(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" preserveAspectRatio="none">${bars.map(([x, w]) => `<rect x="${x}" y="0" width="${w}" height="24" fill="${color}"/>`).join('')}</svg>`) };
    }
    case 'dots': {
      const n = cell ?? 4;
      return { size: n, image: enc(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 4"><circle cx="2" cy="2" r="0.7" fill="${color}"/></svg>`) };
    }
    case 'waves': {
      // 海水紋：同心半圓（青海波）
      const n = cell ?? 12;
      const arcs = (cx: number, cy: number) => [6, 4.4, 2.8, 1.2].map((r) => `<path d="M${cx - r} ${cy}A${r} ${r} 0 0 1 ${cx + r} ${cy}" ${st} stroke-width="0.45"/>`).join('');
      return { size: n, image: enc(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 12 6" preserveAspectRatio="none">${arcs(0, 6)}${arcs(12, 6)}${arcs(6, 3)}${arcs(6, 9)}</svg>`) };
    }
    case 'hatch': {
      const n = cell ?? 3;
      return { size: n, image: enc(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 3 3"><path d="M-0.5 3.5L3.5 -0.5" ${st} stroke-width="0.25"/></svg>`) };
    }
  }
}

/** 色塊、線條（結構層）。 */
function structure(c: Ctx, L: LayoutSpec, M?: MasterSpec) {
  const m = mapper(c);
  return (
    <>
      {L.panels?.map((p, i) => {
        const r = m.box(p.box, p.bleed);
        return <div key={'p' + i} data-fx={'base.panel' + (i + 1)} className="cm-b cm-l-panel" style={{ left: r.x + 'mm', top: r.y + 'mm', width: r.w + 'mm', height: r.h + 'mm', background: m.tone(p.tone), opacity: p.opacity }} />;
      })}
      {L.rules?.map((l, i) => {
        const wv = (l.w ?? 0.35);
        const vert = Math.abs(l.x1 - l.x2) < 0.01;
        const r = m.box({ x: Math.min(l.x1, l.x2), y: Math.min(l.y1, l.y2), w: Math.abs(l.x2 - l.x1), h: Math.abs(l.y2 - l.y1) }, l.bleed);
        return <div key={'r' + i} data-fx={'base.rule' + (i + 1)} className="cm-b cm-l-rule" style={vert
          ? { left: r.x - wv / 2 + 'mm', top: r.y + 'mm', width: wv + 'mm', height: r.h + 'mm', background: m.tone(l.tone) }
          : { left: r.x + 'mm', top: r.y - wv / 2 + 'mm', width: r.w + 'mm', height: wv + 'mm', background: m.tone(l.tone) }} />;
      })}
      {L.pattern?.map((p, i) => {
        const r = m.box(p.box, p.bleed);
        const pc = patternCss(i === 0 && M?.pattern ? M.pattern : p.kind, m.tone(p.tone), p.cell);
        const ratio = (i === 0 && M?.pattern ? M.pattern : p.kind) === 'waves' ? 0.5 : 1;
        return <div key={'pt' + i} data-fx={'base.pattern' + (i + 1)} className="cm-b cm-l-pattern" data-pattern={p.kind} style={{ left: r.x + 'mm', top: r.y + 'mm', width: r.w + 'mm', height: r.h + 'mm', backgroundColor: p.bg ? m.tone(p.bg) : undefined, backgroundImage: pc.image, backgroundSize: `${pc.size}mm ${pc.size * ratio}mm`, opacity: p.opacity }} />;
      })}
      {L.frame && (() => {
        const f = L.frame;
        const r = m.box({ x: f.inset, y: f.inset, w: BASE.W - 2 * f.inset, h: BASE.H - 2 * f.inset });
        return <div data-fx="base.frame" className="cm-b cm-l-frame" style={{ left: r.x + 'mm', top: r.y + 'mm', width: r.w + 'mm', height: r.h + 'mm', border: `${f.w * m.X}mm solid ${m.tone(f.tone)}`, boxSizing: 'border-box' }} />;
      })()}
      {L.structure?.(c, m)}
    </>
  );
}

/** 書法字體：書稿選的水印字體（選「不用水印」或宋體時用志莽行書）。 */
/** 書名字體：元素字體（fonts.title，字體庫或自訂字體）優先，否則用書名字體鍵。 */
function titleFace(c: Ctx): { font: string; weight: number; style: CSSProperties } {
  return slotFace(c.ty.fonts?.title, titleWeightOf(c.ty)) ?? { font: c.ty.titleFont, weight: titleWeightOf(c.ty), style: {} };
}

function calliFont(c: Ctx): string {
  const id = c.book?.style.watermark;
  const fam = id && id !== 'serif' ? watermarkStyle(id).family : null;
  return `"${fam ?? 'Zhi Mang Xing'}", ${FONT.kai}`;
}

/** 巨大字樣（首字、英文首字母、作者書法底紋）：依框大小定字級，可在逐元素編輯調整或隱藏。 */
function Big({ c, b, i }: { c: Ctx; b: BigSpec; i: number }) {
  const el = useElem(i ? 'big' + (i + 1) : 'big');
  const { attrs, style: es } = elemProps(el, { color: toneOf(c, b.tone) });
  const X = kx(c);
  const Y = ky(c);
  const t = c.t;
  const text = b.source === 'initial' ? (t.titleEn.trim()[0] ?? '').toUpperCase()
    : b.source === 'title' ? t.title.replace(/\s+/g, '')
      : b.source === 'titleChar' ? ([...(t.title1 || t.title)].find((ch) => /[\u3400-\u9fff]/.test(ch)) ?? '')
        : (t.authors[0] ?? '');
  if (!text) return null;
  const n = [...text].length;
  const w = b.box.w * X;
  const h = b.box.h * Y;
  // 字級（毫米）：直排依高度分配，橫排依寬度分配，不超過框高
  const mm = b.v ? Math.min(w, h / n) : Math.min(h * 0.95, (w / n) * (b.font === 'sans' ? 1.55 : 1.25));
  const k = (el?.e?.size ?? 100) / 100;
  return (
    <div {...attrs} className={'cm-b cm-l-big' + (b.v ? ' cm-v' : '')} style={{
      left: b.box.x * X + 'mm', top: b.box.y * Y + 'mm', width: w + 'mm', height: h + 'mm',
      display: 'flex', alignItems: b.v ? 'flex-start' : 'flex-end', justifyContent: b.align === 'center' ? 'center' : b.align === 'right' ? 'flex-end' : 'flex-start',
      fontFamily: b.font === 'calli' ? calliFont(c) : b.font === 'title' ? titleFace(c).font : FONT[b.font ?? 'sans'], fontWeight: b.weight ?? 900, fontSize: mm * k + 'mm', lineHeight: 0.86, letterSpacing: '-0.02em',
      color: toneOf(c, b.tone), opacity: b.opacity, whiteSpace: 'nowrap', overflow: 'hidden', ...es,
    }}>
      {text}
    </div>
  );
}

/**
 * 幾何圖形（圓、色條、斜塊）：封面上的個別元素（front.shape1…），專業編輯可逐個移動、縮放、改色、調透明度或隱藏。
 * 縮放以圖形中心為準；顏色取代母版配色。
 */
function Shape({ c, sh, i }: { c: Ctx; sh: ShapeSpec; i: number }) {
  const el = useElem('shape' + (i + 1));
  const { attrs, style: es } = elemProps(el);
  const X = kx(c);
  const Y = ky(c);
  const k = (el?.e?.size ?? 100) / 100;
  const w = sh.box.w * X * k;
  const h = sh.box.h * Y * k;
  const x = (sh.box.x + sh.box.w / 2) * X - w / 2;
  const y = (sh.box.y + sh.box.h / 2) * Y - h / 2;
  const col = el?.e?.color ?? toneOf(c, sh.tone);
  const fill: CSSProperties = sh.kind === 'diag' ? { background: col, clipPath: 'polygon(0 100%, 100% 0, 100% 38%, 0 100%)' }
    : sh.stroke ? { border: `${sh.stroke}mm solid ${col}`, boxSizing: 'border-box' } : { background: col };
  return (
    <div {...attrs} data-shape="" className="cm-b cm-l-shape" style={{
      left: x + 'mm', top: y + 'mm', width: w + 'mm', height: h + 'mm', opacity: sh.opacity, mixBlendMode: sh.multiply ? 'multiply' : undefined,
      borderRadius: sh.kind === 'circle' ? '50%' : undefined, ...fill, ...es,
    }} />
  );
}

const PT2MM = PT_MM;
/** 書名拆成字格：漢字與標點一字一格，西文與數字連續最多四個一格（LLM、2026） */
export const glyphTokens = (t: string) => t.replace(/\s+/g, '').match(/[A-Za-z0-9]{1,4}|./gu) ?? [];

/**
 * 書名造型（F 系列）：書名一字一格，照版式的造型擺放（階梯、錯落、對角、分欄），可加一個點題字。
 * 整組是一個元素（front.title）：專業編輯可移動、縮放、改色、改字體或隱藏；字級跟樣式表的書名字級走。
 */
function Glyphs({ c, L }: { c: Ctx; L: LayoutSpec }) {
  const G = L.glyph!;
  const el = useElem('title');
  const pushMm = useContext(GlyphPushCtx)?.push ?? 0;
  const col = inks(c, G.on ?? L.text.on);
  const main = G.tone ? toneOf(c, G.tone) : col.main;
  const { attrs, style: es } = elemProps(el, { color: main });
  // 書名分段（第一行、連接字、第二行各自是元素），每段拆成單字
  const { title1, connector, title2, title } = c.t;
  const segs = (title1 || connector || title2 ? [['title1', title1], ['connector', connector], ['title2', title2]] : [['', title]])
    .map(([f, t]) => ({ f: f!, chars: glyphTokens(t!) })).filter((g) => g.chars.length);
  const n = segs.reduce((k, g) => k + g.chars.length, 0);
  if (!n) return null;
  const X = kx(c);
  const Y = ky(c);
  const K = Math.min(X, Y);
  const ek = (el?.e?.size ?? 100) / 100;
  // 字格上限：樣式表書名字級（B5 基準，pt→mm）× 版式倍數；在 B5 座標排好，再按開本比例換算
  // 上方文字區放不下時，書名造型在自己的框裡往下讓位（框頂下移、框高減少）
  const push = pushMm / Y;
  const shift = (bx: Box): Box => ({ ...bx, y: bx.y + push, h: Math.max(bx.h * 0.5, bx.h - push) });
  const G2 = push ? { ...G, box: shift(G.box), fallback: G.fallback && shift(G.fallback) } : G;
  const lay = glyphLayout(n, G2, c.ty.titleSize * PT2MM * (G.scale ?? 1) * ek);
  const s = lay.s * K;
  const pts = lay.cells.map((p) => ({ x: p.x * X, y: p.y * Y }));
  const bbox = (ps: { x: number; y: number }[]) => {
    const x0 = Math.min(...ps.map((p) => p.x));
    const y0 = Math.min(...ps.map((p) => p.y));
    return { x0, y0, w: Math.max(...ps.map((p) => p.x)) + s - x0, h: Math.max(...ps.map((p) => p.y)) + s - y0 };
  };
  const all = bbox(pts);
  const hi = G.hi ? hiIndex(n, G.hi.at) : -1;
  const hiCol = G.hi ? toneOf(c, G.hi.tone ?? 'accent') : '';
  const line = Math.max(0.2, s * 0.018);
  let i0 = 0;
  return (
    <div {...attrs} data-field="title" className="cm-b cm-l-glyph" data-mode={lay.mode} style={{
      left: all.x0 + 'mm', top: all.y0 + 'mm', width: all.w + 'mm', height: all.h + 'mm',
      fontFamily: fontCss(titleFace(c).font), fontWeight: titleFace(c).weight, fontVariationSettings: titleFace(c).style.fontVariationSettings, fontSynthesis: 'none', lineHeight: 1, letterSpacing: 0, color: main, ...es,
    }}>
      {segs.map((g) => {
        const start = i0;
        i0 += g.chars.length;
        const ps = pts.slice(start, start + g.chars.length);
        const b = bbox(ps);
        const cells = g.chars.map((ch, j) => {
          const i = start + j;
          const p = ps[j]!;
          const h = i === hi ? G.hi!.kind : null;
          const fill = h === 'block' || h === 'disc';
          const deco: CSSProperties = h === 'block' ? { background: hiCol }
            : h === 'disc' ? { background: hiCol, borderRadius: '50%', boxShadow: `0 0 0 ${s * 0.08}mm ${hiCol}` }
              : h === 'ring' ? { border: `${line}mm solid ${hiCol}`, borderRadius: '50%', boxSizing: 'border-box' }
                : h === 'box' ? { border: `${line}mm solid ${hiCol}`, boxSizing: 'border-box' } : {};
          const color = fill ? (isDark(hiCol) ? (isDark(c.p.paper) ? c.p.ink : c.p.paper) : '#1a1a1a') : h === 'color' ? hiCol : undefined;
          // 西文與數字（最多四個一格）橫著放進一格，字級依字數縮小
          const latin = /^[A-Za-z0-9]/.test(ch);
          const fs = latin && ch.length > 1 ? Math.min(0.94, 1.4 / ch.length) : 0.94;
          // 字格用 <i>（不是 span/div），段落元素的文字才完整、不被字格切斷
          return (
            <i key={j} className="cm-b cm-l-gch" data-fx={h ? 'front.title.hi' : undefined} style={{
              left: p.x - b.x0 + 'mm', top: p.y - b.y0 + 'mm', width: s + 'mm', height: s + 'mm', fontSize: s * fs + 'mm', fontStyle: 'normal', pointerEvents: 'auto', whiteSpace: 'nowrap',
              display: 'flex', alignItems: 'center', justifyContent: 'center', writingMode: lay.v && !latin ? 'vertical-rl' : undefined, color, ...deco,
            }}>{ch}</i>
          );
        });
        // 段落框會互相重疊（錯落、分欄），只讓字格接收點選，點到哪個字就選到它所屬的那段
        const box: CSSProperties = { position: 'absolute', pointerEvents: 'none', left: b.x0 - all.x0 + 'mm', top: b.y0 - all.y0 + 'mm', width: b.w + 'mm', height: b.h + 'mm' };
        return g.f ? <GlyphSeg key={g.f} field={g.f} style={box}>{cells}</GlyphSeg> : <div key="t" style={box}>{cells}</div>;
      })}
    </div>
  );
}

/** 書名造型的一段（front.title1／connector／title2）：可單獨改色、移動或隱藏。 */
function GlyphSeg({ field, style, children }: { field: string; style: CSSProperties; children: ReactNode }) {
  const el = useElem(field);
  const { attrs, style: es } = elemProps(el);
  // 這一段的字級調整：整段以中心縮放（字格位置跟著放大縮小，不會和別段的字格錯位成重疊的格線）
  const k = (el?.e?.size ?? 100) / 100;
  return <div {...attrs} className="cm-l-gseg" style={{ ...style, ...(k !== 1 ? { scale: String(k) } : {}), ...es }}>{children}</div>;
}

/** 書系標記：一塊強調色色塊。 */
function SeriesMark({ c, L }: { c: Ctx; L: LayoutSpec }) {
  const mk = L.mark!;
  const el = useElem('seriesMark');
  const { attrs, style: es } = elemProps(el);
  const k = (el?.e?.size ?? 100) / 100;
  const X = kx(c);
  const Y = ky(c);
  const bg = el?.e?.color ?? c.p.accent;
  const w = mk.box.w * X * k;
  const h = mk.box.h * Y * k;
  // 有叢書名時反白印在色塊裡（直的色塊直排）；字級依色塊短邊，太長時按字數縮小
  const label = [c.t.series, c.t.seriesNo].filter(Boolean).join('　');
  const vert = h > w;
  const long = vert ? h : w;
  const short = vert ? w : h;
  const size = label ? Math.min(short * 0.46, (long - 4) / Math.max(1, [...label].length * 1.12)) : 0;
  // 色塊裡的叢書名是另一個元素（front.series）：圖層清單會列出它，隱藏、移動、透明度與顏色照使用者的設定
  const sel = useElem('series');
  const sp = elemProps(sel, { color: mk.text ? mapper(c).tone(mk.text) : isDark(bg) ? c.p.paper : c.p.ink });
  return (
    <div {...attrs} className="cm-b cm-l-mark" style={{
      left: mk.box.x * X + 'mm', top: mk.box.y * Y + 'mm', width: w + 'mm', height: h + 'mm', ...es, background: bg,
      ...(label ? { display: 'flex', alignItems: 'center', justifyContent: 'flex-start', padding: vert ? '2mm 0' : '0 2mm', boxSizing: 'border-box', overflow: 'hidden' } : {}),
    }} data-shape="">
      {label && (
        <span {...sp.attrs} style={{ font: `500 ${size}mm/1 ${FONT.serif}`, letterSpacing: '0.12em', whiteSpace: 'nowrap', writingMode: vert ? 'vertical-rl' : undefined, margin: vert ? '0 auto' : undefined, ...sp.style }}>
          {c.t.series}
          {c.t.seriesNo && <>{c.t.series && '　'}<span style={vert && c.t.seriesNo.length <= 3 ? { textCombineUpright: 'all' } : undefined}>{c.t.seriesNo}</span></>}
        </span>
      )}
    </div>
  );
}

/** 敦煌礦物色：灰階 → 棕褐 → 轉色相、調飽和與明度，暗部仍是墨色，亮部是礦物色的淺調。 */
const MINERAL: Record<Mineral, string> = {
  qing: 'grayscale(1) sepia(1) hue-rotate(170deg) saturate(1.5) brightness(0.85)',
  lu: 'grayscale(1) sepia(1) hue-rotate(110deg) saturate(1.2) brightness(0.85)',
  zhu: 'grayscale(1) sepia(1) hue-rotate(-25deg) saturate(1.9) brightness(0.85)',
  zhe: 'grayscale(1) sepia(1) hue-rotate(-10deg) saturate(1.3) brightness(0.9)',
  jin: 'grayscale(1) sepia(1) hue-rotate(2deg) saturate(1.6) brightness(0.95)',
};

function ArtZone({ c, a, src, focus, i }: { c: Ctx; a: ArtSpec; src: ReturnType<typeof img>; focus?: string; i: number }) {
  const m = mapper(c);
  const r = m.box(a.box, a.bleed);
  const id = i === 0 ? 'main' : 'art' + (i + 1);
  return (
    <>
      {a.frame && <div data-fx={`art.${id}.frame`} className="cm-b cm-l-frame" style={{ left: r.x - 1.5 + 'mm', top: r.y - 1.5 + 'mm', width: r.w + 3 + 'mm', height: r.h + 3 + 'mm', border: `0.25mm solid ${m.tone(a.frame)}`, boxSizing: 'border-box' }} />}
      <Plate id={id} src={src} x={r.x} y={r.y} w={r.w} h={r.h} pos={focus ?? 'center'} fade={a.fade} cut={a.cut ?? (a.multiply ? 'ink' : a.fit === 'contain' ? 'object' : undefined)} style={{
        ...(a.multiply ? { mixBlendMode: 'multiply' } : {}), ...(a.fit === 'contain' ? { backgroundSize: 'contain' } : {}),
        ...(a.round ? { borderRadius: '50%' } : {}), ...(a.mineral ? { filter: MINERAL[a.mineral], '--fx-pre': MINERAL[a.mineral] } as CSSProperties : a.gray ? { filter: 'grayscale(1)', '--fx-pre': 'grayscale(1)' } as CSSProperties : {}), ...(a.opacity !== undefined ? { opacity: a.opacity } : {}),
      }} />
    </>
  );
}

function artLayer(c: Ctx, L: LayoutSpec, M: MasterSpec) {
  const m = mapper(c);
  return (
    <>
      {L.art?.map((a, i) => {
        const ref = M.art?.[a.n ?? 0];
        return ref ? <ArtZone key={i} c={c} a={a} i={i} src={img(ref.met)} focus={ref.focus} /> : null;
      })}
      {L.decor?.(c, m)}
    </>
  );
}

const opt = <T,>(o: T | ((c: Ctx) => T) | undefined, c: Ctx): T | undefined => (typeof o === 'function' ? (o as (c: Ctx) => T)(c) : o);

/** 版式＋母版設定 → 母版定義（MasterDef）。 */
export function fromSpec(M: MasterSpec): MasterDef {
  const L0 = M.layout;
  const L: LayoutSpec = { ...L0, text: { ...L0.text, ...M.text }, press: { ...L0.press, ...M.press } };
  return {
    id: M.id, no: M.no, zh: M.zh, en: M.en, series: M.series, pal: M.pal, refs: M.refs ?? [],
    art: M.art?.length ? M.art.map((a) => `met-${a.met}`) : undefined,
    type: { top: L.text.box.y, ...L.type, ...M.type },
    unified: true,
    layout: L.id,
    htmlBase: (c0) => structure(c0, L, M),
    htmlDeco: (c0) => artLayer(c0, L, M),
    spineBand: (c0) => toneOf(c0, L.spineBand ?? 'accent'),
    spineBg: (c0) => toneOf(c0, L.spineBg ?? 'paper'),
    front: (c) => {
      return (
        <FrontText>
          {L.shapes?.map((sh, i) => <Shape key={i} c={c} sh={sh} i={i} />)}
          {L.big?.map((b, i) => <Big key={i} c={c} b={b} i={i} />)}
          {L.mark && <SeriesMark c={c} L={L} />}
          {L.glyph && <Glyphs c={c} L={L} />}
          <TextStack c={c} L={L} />
          {L.text.byline && <TextStack c={c} L={L} by />}
          <PressBlock c={c} L={L} />
        </FrontText>
      );
    },
    // 封底與前後勒口一律用文衡的版式，顏色取各母版配色
    back: (c) => <WhBack c={c} col={inks(c, 'paper')} />,
    spine: (c0) => {
      const sf = slotFace(c0.ty.fonts?.spine, 700);
      return <StdSpine c={c0} o={{ font: c0.ty.titleFont === 'sans' ? 'serif' : c0.ty.titleFont, ...opt(L.spine, c0), ...(sf ? { font: sf.font, weight: sf.weight } : {}) }} />;
    },
    flapF: (c) => <WhFlapF c={c} col={inks(c, 'paper')} />,
    flapB: (c) => <WhFlapB c={c} col={inks(c, 'paper')} />,
  };
}

