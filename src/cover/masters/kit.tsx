import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { ean13Modules, humanReadable } from '../../core/isbn';
import logoRaw from '../../template/psg-logo.svg?raw';
import { VOL_LABELS } from './content';
import type { Ctx, CoverText } from './types';
import { EDITOR_FIELD, type ElemEdit, type ElemEdits } from '../engine/edits';

/* ---------------- 字體 ---------------- */

/**
 * 字族堆疊：繁體書以 TC 字型優先，簡體書（Ctx.book.style.script = 'sc'）由 Flat 設定 --cm-* 變數換成 SC 優先。
 * HTML 與 SVG 都經 style 套用（SVG 的 font-family 屬性不能用 var()）。mono 只排拉丁字母與數字，不分繁簡。
 */
export const FONT_STACKS = {
  tc: {
    serif: "'QJ Latin Serif', 'Noto Serif TC', 'Noto Serif SC', serif",
    sans: "'QJ Latin Sans', 'Noto Sans TC', 'Noto Sans SC', sans-serif",
    kai: "'QJ Latin Serif', 'LXGW WenKai TC', 'Noto Serif TC', serif",
  },
  sc: {
    serif: "'QJ Latin Serif', 'Noto Serif SC', 'Noto Serif TC', serif",
    sans: "'QJ Latin Sans', 'Noto Sans SC', 'Noto Sans TC', sans-serif",
    kai: "'QJ Latin Serif', 'LXGW WenKai TC', 'Noto Serif SC', serif",
  },
} as const;

export const FONT = {
  serif: `var(--cm-serif, ${FONT_STACKS.tc.serif})`,
  sans: `var(--cm-sans, ${FONT_STACKS.tc.sans})`,
  kai: `var(--cm-kai, ${FONT_STACKS.tc.kai})`,
  mono: "'IBM Plex Mono', 'Noto Sans TC', monospace",
} as const;
export type FontKey = keyof typeof FONT;

/** 1 pt 在 CSS 中的像素數（不受縮放影響的版面尺寸） */
const PT_PX = 96 / 72;

let fontsVersion = 0;
const fontSubs = new Set<() => void>();
if (typeof document !== 'undefined' && document.fonts) {
  const bump = () => {
    fontsVersion++;
    fontSubs.forEach((f) => f());
  };
  document.fonts.ready.then(bump);
  document.fonts.addEventListener?.('loadingdone', bump);
}
/** 字型載入後重新量測自動縮字的文字。 */
export function useFontsVersion() {
  const [v, setV] = useState(fontsVersion);
  useEffect(() => {
    const f = () => setV(fontsVersion);
    fontSubs.add(f);
    return () => void fontSubs.delete(f);
  }, []);
  return v;
}

/* ---------------- 逐元素調整（專業編輯） ---------------- */

/** 書稿文字與這一款母版的逐元素調整；只在正式編輯器提供，樣張庫沒有。 */
export const EditCtx = createContext<{ t: CoverText; edits: ElemEdits } | null>(null);
/** 目前所在的面板（front、back、spine、frontFlap、backFlap）；圖像層不在面板裡，不可個別調整。 */
export const PanelCtx = createContext<string | null>(null);

/** 取出 React 節點裡的文字。 */
export function textOf(n: ReactNode): string {
  if (n === null || n === undefined || typeof n === 'boolean') return '';
  if (typeof n === 'string' || typeof n === 'number') return String(n);
  if (Array.isArray(n)) return n.map(textOf).join('');
  if (typeof n === 'object' && 'props' in n) return textOf((n.props as { children?: ReactNode }).children);
  return '';
}

const norm = (s: string) => s.replace(/\s+/g, '');

/** 依文字判斷元素顯示的是哪個書稿欄位；對不上的固定文字回傳 label:文字。 */
export function inferField(text: string, t: CoverText): string {
  const x = norm(text);
  if (!x) return 'label:';
  const has = (v: string | undefined, n = 12) => !!v && norm(v).length > 0 && x.includes(norm(v).slice(0, n));
  const is = (v: string | undefined) => !!v && norm(v) === x;
  if (is(t.quote) && t.quote) return 'quote';
  if (is(t.title)) return 'title';
  if (t.spineTitle && is(t.spineTitle)) return 'spineTitle';
  if (is(t.subtitle)) return 'subtitle';
  if (t.titleEn && x.toLowerCase() === norm(t.titleEn).toLowerCase()) return 'titleEn';
  if (t.bios.some((b) => has(b.bio))) return 'bios';
  if (t.abstract.some((a) => has(a))) return 'abstract';
  if (has(t.title, 6) && x.length <= norm(t.title).length + 6) return 'title';
  if (has(t.publisher, 6)) return 'publisher';
  if (t.authors.some((a) => has(a, 8))) return 'authors';
  if (has(t.isbnLabel, 8) || has(t.isbn, 8)) return 'isbn';
  if (has(t.price, 6)) return 'price';
  if (t.volLabel && is(t.volLabel)) return 'volume';
  if (t.series && has(t.series)) return 'series';
  return 'label:' + x.slice(0, 12).replace(/[.\s]/g, '');
}

/** 一個可個別調整的元素：鍵、欄位與調整值；不在編輯器或不在面板裡時回傳 null。 */
export function useElem(children: ReactNode, field?: string): { key: string; field: string; e?: ElemEdit } | null {
  const ed = useContext(EditCtx);
  const panel = useContext(PanelCtx);
  if (!ed || !panel) return null;
  const f = field ?? inferField(textOf(children), ed.t);
  const key = `${panel}.${f}`;
  return { key, field: f, e: ed.edits[key] };
}

/** 元素的 DOM 屬性與疊加樣式（位移、顏色、隱藏）。字級與字體由各元件自行套用。 */
export function elemProps(el: ReturnType<typeof useElem>, color?: string) {
  if (!el) return { attrs: {}, style: {} as CSSProperties };
  const { e } = el;
  const attrs: Record<string, string | undefined> = {
    'data-el': el.key,
    'data-field': EDITOR_FIELD[el.field],
    'data-hidden': e?.hidden ? '' : undefined,
    // 位移、字級或字體經過專業編輯，印前檢查據此提示重疊與還原
    'data-edited': e && (e.dx || e.dy || e.size || e.font) ? '' : undefined,
  };
  const style: CSSProperties = {};
  if (e?.dx || e?.dy) style.translate = `${e.dx ?? 0}mm ${e.dy ?? 0}mm`;
  if (e?.color) style.color = e.color;
  else if (color) style.color = color;
  if (e?.hidden) style.visibility = 'hidden';
  return { attrs, style };
}

/* ---------------- 定位 ---------------- */

interface BoxProps {
  x: number;
  y: number;
  w?: number;
  h?: number;
  children?: ReactNode;
  style?: CSSProperties;
  className?: string;
}

/** 以毫米定位的方塊（相對所在版面）。 */
export function B({ x, y, w, h, children, style, className }: BoxProps) {
  if (className?.split(' ').includes('cm-blurb')) return <Blurb x={x} y={y} w={w} h={h} style={style} className={className}>{children}</Blurb>;
  return (
    <div className={'cm-b' + (className ? ' ' + className : '')} style={{ left: x + 'mm', top: y + 'mm', width: w === undefined ? undefined : w + 'mm', height: h === undefined ? undefined : h + 'mm', ...style }}>
      {children}
    </div>
  );
}

/** 內容提要、作者簡介等段落框：可個別調整。 */
function Blurb({ x, y, w, h, children, style, className }: BoxProps) {
  const el = useElem(children);
  const { attrs, style: es } = elemProps(el);
  const e = el?.e;
  const size = e?.size && style?.fontSize ? `calc(${style.fontSize} * ${e.size / 100})` : style?.fontSize;
  return (
    <div {...attrs} className={'cm-b ' + className} style={{ left: x + 'mm', top: y + 'mm', width: w === undefined ? undefined : w + 'mm', height: h === undefined ? undefined : h + 'mm', ...style, fontSize: size, ...(e?.font ? { fontFamily: FONT[e.font] } : {}), ...es }}>
      {children}
    </div>
  );
}

/** HTML 圖版：以背景圖填滿毫米方框（cover 裁切，pos 為 CSS background-position）。 */
export function Plate({ src, x, y, w, h, pos = 'center', style }: { src: { url: string }; x: number; y: number; w: number; h: number; pos?: string; style?: CSSProperties }) {
  return <B x={x} y={y} w={w} h={h} className="cm-plate" style={{ backgroundImage: `url(${src.url})`, backgroundSize: 'cover', backgroundPosition: pos, backgroundRepeat: 'no-repeat', ...style }} />;
}

/* ---------------- 自動縮字文字欄 ---------------- */

/** 開本字級適配係數（見 engine/geometry.ts designScale），由 Flat 提供。 */
export const ScaleCtx = createContext(1);

interface FitProps extends BoxProps {
  /** 最大／最小字級（pt） */
  max: number;
  min?: number;
  /** 最多行數（直排為最多列數） */
  lines?: number;
  lh?: number;
  /** 直排 */
  v?: boolean;
  font?: FontKey;
  weight?: number;
  color?: string;
  align?: 'left' | 'center' | 'right' | 'justify';
  /** 橫排時在框內的垂直位置；直排時的水平位置 */
  place?: 'start' | 'center' | 'end';
  tracking?: number;
  /** 書名欄：超出容量時顯示「書名過長」 */
  field?: string;
  /** 先以單行排到最小字級，仍放不下才換行 */
  oneFirst?: boolean;
}

/**
 * 書名欄：依序縮小字級、換行，仍放不下時標示「書名過長」，不讓文字溢出。
 * 量測用 offset 尺寸，不受畫面縮放影響。
 */
export function Fit({ x, y, w, h, max: max0, min: min0, lines = 3, lh = 1.2, v = false, font = 'serif', weight = 400, color, align, place = 'start', tracking = 0, field, oneFirst = false, children, style, className }: FitProps) {
  const el0 = useElem(children, field);
  const ek = (el0?.e?.size ?? 100) / 100;
  const k = useContext(ScaleCtx) * ek;
  const max = max0 * k;
  // 最小字級跟著縮，但不低於 6 pt（原本就更小的保留原值）
  const min = min0 === undefined ? undefined : Math.max(min0 * k, Math.min(min0, 6));
  if (el0?.e?.font) font = el0.e.font;
  const { attrs, style: es } = elemProps(el0, color);
  const box = useRef<HTMLDivElement>(null);
  const el = useRef<HTMLDivElement>(null);
  // 字型載入後重新渲染，觸發下方量測
  useFontsVersion();
  const [over, setOver] = useState(false);
  // 每次渲染都重新量測（文字、字型或尺寸任一改變都會影響結果）；setOver 值不變時不會再觸發渲染
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => {
    const b = box.current;
    const e = el.current;
    if (!b || !e) return;
    let limit = lines;
    const test = (s: number) => {
      e.style.fontSize = s + 'pt';
      const line = s * PT_PX * lh;
      const ext = v ? e.offsetWidth : e.offsetHeight;
      if (Math.round(ext / line) > limit) return false;
      if (v) return e.scrollHeight <= b.clientHeight + 1 && (w === undefined || e.offsetWidth <= b.clientWidth + 1);
      return e.scrollWidth <= b.clientWidth + 1 && (h === undefined || e.offsetHeight <= b.clientHeight + 1);
    };
    const floor = min ?? Math.max(6, max * 0.45);
    // 書脊等窄欄：先試單行（單列），放不下才允許換行
    if (oneFirst && lines > 1) {
      limit = 1;
      if (test(max)) return setOver(false);
      if (test(floor)) {
        let lo1 = floor;
        let hi1 = max;
        while (hi1 - lo1 > 0.25) {
          const m = (lo1 + hi1) / 2;
          if (test(m)) lo1 = m;
          else hi1 = m;
        }
        test(lo1);
        return setOver(false);
      }
      limit = lines;
    }
    if (test(max)) return setOver(false);
    let lo = floor;
    let hi = max;
    if (!test(lo)) return setOver(true);
    while (hi - lo > 0.25) {
      const m = (lo + hi) / 2;
      if (test(m)) lo = m;
      else hi = m;
    }
    test(lo);
    setOver(false);
  });
  const justify = { start: 'flex-start', center: 'center', end: 'flex-end' }[place];
  return (
    <div
      ref={box}
      className={'cm-b cm-fit' + (v ? ' cm-v' : '') + (className ? ' ' + className : '')}
      data-over={over ? '' : undefined}
      data-field={el0 ? undefined : field}
      {...attrs}
      style={{
        left: x + 'mm', top: y + 'mm', width: w === undefined ? undefined : w + 'mm', height: h === undefined ? undefined : h + 'mm',
        display: 'flex', flexDirection: 'column', justifyContent: justify,
        color, ...style, ...es,
      }}
    >
      <div ref={el} className="cm-fit-in" style={{ fontFamily: FONT[font], fontWeight: weight, lineHeight: lh, textAlign: align, letterSpacing: tracking ? tracking + 'em' : undefined, fontSize: max + 'pt' }}>
        {children}
      </div>
      {over && <span className="cm-over">書名過長</span>}
    </div>
  );
}

/* ---------------- 文字片段 ---------------- */

/** 作者分行；超過四人改用頓號連排，避免撐破文字框。 */
export const authorsBlock = (t: CoverText) => (t.authors.length > 4 ? t.authors.join('、') : t.authors.join('\n'));

export const authorLine = (t: CoverText, max = 4) => {
  const names = t.authors.length > max ? [...t.authors.slice(0, max - 1), '等'] : t.authors;
  return `${names.join('\u3000')}\u3000${t.role}`;
};

/** 單行小字 */
export function Txt({ x, y, w, h, size = 8, font = 'serif', weight = 400, color, align, tracking = 0, lh = 1.35, v = false, children, style, className }: BoxProps & { size?: number; font?: FontKey; weight?: number; color?: string; align?: CSSProperties['textAlign']; tracking?: number; lh?: number; v?: boolean }) {
  const el = useElem(children);
  const { attrs, style: es } = elemProps(el, color);
  const e = el?.e;
  return (
    <div {...attrs} className={'cm-b cm-txt' + (v ? ' cm-v' : '') + (className ? ' ' + className : '')}
      style={{ left: x + 'mm', top: y + 'mm', width: w === undefined ? undefined : w + 'mm', height: h === undefined ? undefined : h + 'mm', fontSize: size * ((e?.size ?? 100) / 100) + 'pt', fontFamily: FONT[e?.font ?? font], fontWeight: weight, color, textAlign: align, letterSpacing: tracking ? tracking + 'em' : undefined, lineHeight: lh, ...style, ...es }}>
      {children}
    </div>
  );
}

/* ---------------- 條碼、標誌 ---------------- */

/** EAN-13 書號條碼（ISO/IEC 15420，預設 80% 尺寸），白底。 */
function OneCode({ x, y, isbn, isbnLabel, tag, price, scale }: { x: number; y: number; isbn: string; isbnLabel: string; tag?: string; price: string[]; scale: number }) {
  const mods = ean13Modules(isbn);
  if (!mods) return null;
  const m = 0.33 * scale;
  const w = mods.length * m;
  const bar = 22.85 * scale;
  const rects: ReactNode[] = [];
  for (let i = 0; i < mods.length; ) {
    if (!mods[i]!.bar) {
      i++;
      continue;
    }
    let j = i;
    while (j < mods.length && mods[j]!.bar) j++;
    rects.push(<rect key={i} x={i * m} y={0} width={(j - i) * m} height={mods[i]!.guard ? bar + 1.65 * scale : bar} />);
    i = j;
  }
  return (
    <B x={x} y={y} w={w} className="cm-barcode">
      <div className="cm-isbn" style={{ fontSize: 7.2 * scale + 'pt' }}>{tag ? `${tag} ` : ''}ISBN {isbnLabel}</div>
      <svg width={w + 'mm'} height={bar + 1.65 * scale + 'mm'} viewBox={`0 0 ${w} ${bar + 1.65 * scale}`} fill="#000">
        {rects}
      </svg>
      <div className="cm-hr" style={{ fontSize: 8 * scale + 'pt' }}>{humanReadable(isbn)}</div>
      {price.map((p, i) => <div key={i} className="cm-price" style={{ fontSize: 8 * scale + 'pt' }}>{p}</div>)}
    </B>
  );
}

/**
 * 封底條碼與定價。書稿有全套設定時依 t.codes／t.prices 印本冊、全套或兩者；
 * 兩個條碼時第二個排在旁邊（grow 為 left 時往左長，用於右下角的條碼）。
 */
export function Barcode({ x, y, t, scale = 0.8, price = true, grow = 'left' }: { x: number; y: number; t: CoverText; scale?: number; price?: boolean; grow?: 'left' | 'right' }) {
  const codes = t.codes ?? [{ isbn: t.isbn, isbnLabel: t.isbnLabel }];
  const prices = price ? (t.prices ?? (t.price ? [t.price] : [])) : [];
  const step = 113 * 0.33 * scale + 4;
  // 定價印在最靠版心外側（原位置）的條碼下方
  return (
    <>
      {codes.map((c, i) => {
        const k = codes.length - 1 - i;
        const cx = grow === 'left' ? x - k * step : x + i * step;
        const last = grow === 'left' ? i === codes.length - 1 : i === 0;
        return <OneCode key={i} x={cx} y={y} {...c} price={last ? prices : []} scale={scale} />;
      })}
    </>
  );
}

const LOGO = logoRaw
  .replace(/viewBox="[^"]*"/, 'viewBox="88 88 190 198"')
  .replace(/#000000/gi, 'currentColor')
  .replace(/<g fill="(?:currentColor|#e30613)" fill-opacity="1"><g transform="translate\([^"]*337[^]*$/, '</svg>');

/** 出版社標誌（黑色部分隨文字色，紅色保留）。 */
export function Logo({ x, y, s = 7, color, red = true }: { x: number; y: number; s?: number; color?: string; red?: boolean }) {
  const svg = red ? LOGO : LOGO.replace(/#e30613/gi, 'currentColor');
  return <B x={x} y={y} w={s} h={s} className="cm-logo" style={{ color }}><span dangerouslySetInnerHTML={{ __html: svg }} /></B>;
}

/* ---------------- 預設的封底、書脊、勒口 ---------------- */

export interface BackOpts {
  x?: number;
  y?: number;
  w?: number;
  color?: string;
  head?: string | false;
  font?: FontKey;
  size?: number;
  align?: CSSProperties['textAlign'];
  /** 條碼位置：右下（預設）、左下、置中 */
  code?: 'br' | 'bl' | 'bc' | false;
  quote?: boolean;
  logo?: boolean;
}

export function StdBack({ c, o = {} }: { c: Ctx; o?: BackOpts }) {
  const { W, H } = c.g;
  const { x = 20, y = 28, w = W - 40, color = c.p.ink, head = '內容提要', font = 'serif', size = 8.4, align = 'justify', code = 'br', quote = false, logo = true } = o;
  const codeW = 113 * 0.33 * 0.8;
  const codeX = code === 'bl' ? 20 : code === 'bc' ? (W - codeW) / 2 : W - 20 - codeW;
  return (
    <>
      <B x={x} y={y} w={w} style={{ color, fontFamily: FONT[font], fontSize: size + 'pt', lineHeight: 1.75, textAlign: align }} className="cm-blurb">
        {quote && <p className="cm-quote" style={{ fontSize: size * 1.45 + 'pt' }}>{c.t.quote}</p>}
        {head && <p className="cm-head">{head}</p>}
        {c.t.abstract.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </B>
      {code && <Barcode x={code === 'bc' && (c.t.codes?.length ?? 1) > 1 ? codeX + (codeW + 4) / 2 : codeX} y={H - 46} t={c.t} grow={code === 'bl' ? 'right' : 'left'} />}
      {logo && code !== 'bl' && (
        <>
          <Logo x={20} y={H - 30} s={7} color={color} />
          <Txt x={29} y={H - 29.2} size={7} color={color} font={font} lh={1.3}>
            {c.t.publisher}
            <br />
            <span style={{ fontSize: '0.86em', letterSpacing: '0.04em' }}>{c.t.publisherEn}</span>
          </Txt>
        </>
      )}
    </>
  );
}

export interface SpineOpts {
  color?: string;
  font?: FontKey;
  weight?: number;
  /** 書名區上下界（mm） */
  top?: number;
  bottom?: number;
  max?: number;
  authors?: boolean;
  logo?: boolean;
  logoColor?: string;
  red?: boolean;
  /** 冊次標記的固定高度 */
  volY?: number;
  volColor?: string;
}

export function StdSpine({ c, o = {} }: { c: Ctx; o?: SpineOpts }) {
  const { S, H } = c.g;
  const { color = c.p.ink, font = 'serif', weight = 600, top = 16, bottom = H * 0.6, max = Math.min(22, (S - 3) / (PT_MM * 1.36)), authors = true, logo = true, logoColor = color, red = true, volY = H - 46, volColor = color } = o;
  const names = c.t.authors.length > 3 ? c.t.authors[0] + ' 等' : c.t.authors.join(' ');
  return (
    <>
      <Fit x={2} y={top} w={S - 4} h={bottom - top} max={max} min={S < 16 ? 7 : 9} lines={S >= 24 ? 2 : 1} oneFirst v place="center" font={font} weight={weight} color={color} lh={1.1} tracking={0.08} field="spineTitle">
        {c.t.spineTitle || c.t.title}
      </Fit>
      {authors && (
        <Fit x={2} y={bottom + 6} w={S - 4} h={(hasVolMark(c) ? volY : H - 24) - bottom - 10} max={9.5} min={6} lines={S >= 24 ? 2 : 1} oneFirst v place="center" font={font} color={color} lh={1.1} tracking={0.1}>
          {names}
        </Fit>
      )}
      <VolMark c={c} y={volY} color={volColor} font={font} />
      {logo && <Logo x={(S - 8) / 2} y={H - 22} s={8} color={logoColor} red={red} />}
    </>
  );
}

const PT_MM = 25.4 / 72;

/** 多冊時書脊上的冊次，所有冊位置固定。 */
/** 書脊要不要印冊次：多冊，或單冊書稿另填了分冊名稱（例如單獨出版的「上册」）。 */
export const hasVolMark = (c: Ctx) => c.vols > 1 || (!!c.book && !!c.t.volLabel);

export function VolMark({ c, y, color, font = 'serif' }: { c: Ctx; y: number; color?: string; font?: FontKey }) {
  if (!hasVolMark(c)) return null;
  return (
    <Txt x={0} y={y} w={c.g.S} size={Math.min(10, c.g.S * 0.32 / PT_MM)} font={font} weight={600} color={color} align="center" v style={{ display: 'flex', justifyContent: 'center', height: '14mm' }}>
      {c.t.volLabel || (VOL_LABELS[c.vol] ?? String(c.vol + 1))}
    </Txt>
  );
}

export function StdFlapF({ c, color = c.p.ink, font = 'serif' as FontKey }: { c: Ctx; color?: string; font?: FontKey }) {
  const { Ff: F } = c.g;
  return (
    <B x={11} y={30} w={F - 22} className="cm-blurb" style={{ color, fontFamily: FONT[font], fontSize: '7.6pt', lineHeight: 1.7 }}>
      <p className="cm-head">作者簡介</p>
      {c.t.bios.map((b) => (
        <p key={b.name}>
          <b>{b.name}</b>{'\u3000'}{b.bio}
        </p>
      ))}
    </B>
  );
}

export function StdFlapB({ c, color = c.p.ink, font = 'serif' as FontKey, name }: { c: Ctx; color?: string; font?: FontKey; name: string }) {
  const { F, H } = c.g;
  return (
    <>
      <B x={11} y={30} w={F - 22} className="cm-blurb" style={{ color, fontFamily: FONT[font], fontSize: '7.6pt', lineHeight: 1.7 }}>
        <p className="cm-head">{c.t.series}</p>
        <p>本文庫收錄經同行評審的學術專著，以統一的書系設計出版。</p>
      </B>
      <Txt x={11} y={H - 40} w={F - 22} size={6.8} font={font} color={color} lh={1.6}>
        封面設計{'\u3000'}全景印務
        <br />
        封面母版{'\u3000'}{name}
        <br />
        {c.t.publisher}{'\u3000'}{c.t.publisherEn}
      </Txt>
    </>
  );
}

/* ---------------- SVG 輔助 ---------------- */

/** 展開面各區在 SVG 座標中的矩形；外緣自動含出血。 */
export function rect(c: Ctx, key: 'all' | 'front' | 'back' | 'spine' | 'ff' | 'bf' | 'cover') {
  const { g } = c;
  const b = g.b;
  const top = -b;
  const h = g.H + 2 * b;
  const L = (x: number) => (x <= 0 ? -b : x);
  const R = (x: number) => (x >= g.total ? g.total + b : x);
  switch (key) {
    case 'all':
      return { x: -b, y: top, w: g.total + 2 * b, h };
    case 'cover': {
      const x0 = L(g.x.back);
      const x1 = R(g.x.front + g.W);
      return { x: x0, y: top, w: x1 - x0, h };
    }
    case 'front': {
      const x1 = R(g.x.front + g.W);
      return { x: g.x.front, y: top, w: x1 - g.x.front, h };
    }
    case 'back': {
      const x0 = L(g.x.back);
      return { x: x0, y: top, w: g.x.back + g.W - x0, h };
    }
    case 'spine':
      return { x: g.x.spine, y: top, w: g.S, h };
    case 'ff':
      return { x: g.x.ff, y: top, w: g.Ff + b, h };
    case 'bf':
      return { x: -b, y: top, w: g.F + b, h };
  }
}

export function Rect({ r, fill, ...rest }: { r: { x: number; y: number; w: number; h: number }; fill: string } & React.SVGProps<SVGRectElement>) {
  return <rect x={r.x} y={r.y} width={r.w} height={r.h} fill={fill} {...rest} />;
}

/** 館藏圖片放入矩形（裁切填滿）。 */
export function Pic({ c, src, x, y, w, h, pos = 'xMidYMid', fit = 'slice', clip = true, opacity, filter }: { c: Ctx; src: { url: string; w: number; h: number }; x: number; y: number; w: number; h: number; pos?: string; fit?: 'slice' | 'meet'; clip?: boolean; opacity?: number; filter?: string }) {
  const id = `${c.uid}-clip-${Math.round(x * 10)}-${Math.round(y * 10)}`;
  return (
    <g>
      {clip && (
        <clipPath id={id}>
          <rect x={x} y={y} width={w} height={h} />
        </clipPath>
      )}
      <image href={src.url} x={x} y={y} width={w} height={h} preserveAspectRatio={`${pos} ${fit}`} clipPath={clip ? `url(#${id})` : undefined} opacity={opacity} filter={filter} />
    </g>
  );
}

/** 原創方印：以字型排出印文，不是仿製任何既有印章。 */
export function Seal({ x, y, s, text = '全景', color = '#b3261e' }: { x: number; y: number; s: number; text?: string; color?: string }) {
  const chars = [...text];
  const two = chars.length <= 2;
  return (
    <g>
      <rect x={x} y={y} width={s} height={s} rx={s * 0.06} fill={color} />
      <rect x={x + s * 0.07} y={y + s * 0.07} width={s * 0.86} height={s * 0.86} fill="none" stroke="#fff" strokeWidth={s * 0.025} />
      {two ? (
        chars.map((ch, i) => (
          <text key={i} x={x + s / 2} y={y + s * (chars.length === 1 ? 0.5 : i ? 0.71 : 0.3)} fill="#fff" style={{ fontFamily: FONT.kai }} fontWeight={700} fontSize={s * (chars.length === 1 ? 0.62 : 0.4)} textAnchor="middle" dominantBaseline="central">
            {ch}
          </text>
        ))
      ) : (
        chars.slice(0, 4).map((ch, i) => (
          <text key={i} x={x + s * (i < 2 ? 0.72 : 0.28)} y={y + s * (i % 2 ? 0.75 : 0.33)} fill="#fff" style={{ fontFamily: FONT.kai }} fontWeight={700} fontSize={s * 0.36} textAnchor="middle" dominantBaseline="central">
            {ch}
          </text>
        ))
      )}
    </g>
  );
}

/** 依種子產生可重現的偽隨機數（圖形排佈用）。 */
export function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}
