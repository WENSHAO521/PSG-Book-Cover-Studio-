import { isolateNames } from '../cover/engine/names';
import { mentionsQjyw, QjywMark } from './QjywMark';
import { createContext, memo, useContext, useMemo, useRef } from 'react';
import { coverFontVars, elemProps, FONT, fontCss, PRESS_FONTS, slotStack, slotFace, SpineRender, useElem } from '../cover/masters/kit';
import { computeSpineLayout } from '../cover/engine/spineLayout';
import { spineInputOfBook } from '../cover/engine/spineInput';
import { isFontId } from '../core/fontLibrary';
import {isOnlineFontId} from '../core/onlineFontIdentity';
import {parsePinnedBookFamily} from '../core/onlineFontReference';
import type {CoverSlot} from '../cover/engine/coverType';
import { useClassicFit } from './classicFit';
import type { CSSProperties, ReactNode } from 'react';
import { flaps, mmToPx, PRINT_SCALE } from '../core/geometry';
import { ean13Modules, humanReadable, validateIsbn } from '../core/isbn';
import { coverPriceItems } from '../core/bookset';
import { fullTitle, watermarkStyle } from '../core/project';
import { coverTextFromBook } from '../cover/engine/text';
import qrcode from 'qrcode-generator';
import type { Book } from '../core/types';
import { logoVars, spinePanorama, spineSlice, textureCss } from './art';
import logoRaw from './psg-logo.svg?raw';

// 出版社標誌只留圖形，拿掉標誌下方的「PSG」與英文小字（與 A–E 版式母版一致）
// 拿掉文字後視框只框住圖形本身，標誌高度才能和兩行社名對齊（固定組合，新母版同此）
const logoSvg = logoRaw
  .replace(/viewBox="[^"]*"/, 'viewBox="93.75 93.75 178.125 187.5"')
  .replace(/<g fill="(?:#000000|#e30613)" fill-opacity="1"><g transform="translate\([^"]*337[^]*$/i, '</svg>');
import { templateDef, volumeMarkDef, volumeNumber } from './templates';

/**
 * 展開封面。所有模板共用同一份結構，版式差異由 tpl-<id> 樣式決定；
 * 經典學術（classic）即原版《中国发展战略与政策实践》展開印張。
 * 以 593 px = 240 mm 的設計比例排版；所有文字與尺寸由書稿資料決定。
 * data-field 標出可編輯的元素，data-panel 標出五個版面，data-fit 標出不可換行的單行文字。
 */
export function Jacket({ book, screen = false }: { book: Book; screen?: boolean }) {
  const { content: c, spec, style } = book;
  const tpl = templateDef(style.template);
  const root = useRef<HTMLDivElement>(null);
  useClassicFit(root, tpl.id === 'classic');
  const f = flaps(spec);
  const height = mmToPx(spec.trimHeight);
  const panelWidth = mmToPx(spec.trimWidth);
  const vars = jacketVars(book);

  // QR Code：有後勒口時放在出版機構下方，平裝無勒口時才留在封底條碼旁
  const qrUrl = c.qr.show ? c.qr.url.trim() : '';
  const qrOnFlap = Boolean(qrUrl) && f.back > 0;

  // ---------- 封底定價與條碼：多卷本可印本冊、全套或兩者 ----------
  const set = book.set;
  const prices = coverPriceItems(book);
  const setOnlyIsbn = !!set?.usesSetIsbn;
  const volBarcode = !setOnlyIsbn && (!set || set.backBarcode !== 'set');
  const setBarcode = !!set && (set.backBarcode !== 'volume' || setOnlyIsbn);
  const barcodes =
    volBarcode && setBarcode ? (
      <div className="code-pair">
        <Barcode isbn={book.isbn} tag={book.volumeLabel || (style.script === 'tc' ? '本冊' : '本册')} />
        <Barcode isbn={set!.isbn} tag="全套" field="set.isbn" />
      </div>
    ) : setBarcode ? (
      <Barcode isbn={set!.isbn} tag="全套" field="set.isbn" />
    ) : (
      <Barcode isbn={book.isbn} />
    );

  // ---------- 圖片、底紋與書脊連圖 ----------
  const { art, spineArt } = style;
  const tex = textureCss(art.texture, style.palette.ink);
  const spinePx = mmToPx(spec.spine);
  const panelX = { backFlap: 0, back: mmToPx(f.back), spine: mmToPx(f.back) + panelWidth, front: mmToPx(f.back) + panelWidth + spinePx, frontFlap: mmToPx(f.back) + panelWidth * 2 + spinePx };
  const totalPx = panelX.frontFlap + mmToPx(f.front);
  const img = art.image;
  const imgOpacity = art.opacity / 100;
  const spreadBg = (key: keyof typeof panelX): CSSProperties | undefined => {
    if (!img || art.placement !== 'spread') return undefined;
    const sl = spineSlice(img.width, img.height, totalPx, height, panelX[key]);
    return { backgroundImage: `url("${img.src}")`, backgroundSize: sl.size, backgroundPosition: sl.position, opacity: imgOpacity };
  };
  const panelArt = (key: keyof typeof panelX) => (
    <>
      {tex && <i className="panel-tex" aria-hidden="true" style={{ backgroundImage: tex.image, backgroundSize: tex.size, opacity: (art.textureStrength / 100) * 0.4 }} />}
      {spreadBg(key) && <i className="panel-art" aria-hidden="true" style={spreadBg(key)} />}
    </>
  );
  let spineArtStyle: CSSProperties | undefined;
  if (spineArt.source !== 'none') {
    const totalSpine = mmToPx(Math.max(spec.spine, book.spineTotal));
    const offset = mmToPx(book.spineOffset);
    if (spineArt.source === 'image' && spineArt.image) {
      const sl = spineSlice(spineArt.image.width, spineArt.image.height, totalSpine, height, offset);
      spineArtStyle = { backgroundImage: `url("${spineArt.image.src}")`, backgroundSize: sl.size, backgroundPosition: sl.position };
    } else {
      const pano = spinePanorama(spineArt.source, style.palette, totalSpine, height);
      if (pano) spineArtStyle = { backgroundImage: pano, backgroundSize: `${totalSpine}px ${height}px`, backgroundPosition: `${-offset}px 0` };
    }
    if (spineArtStyle) spineArtStyle.opacity = spineArt.opacity / 100;
  }

  const pal = style.palette;
  const { front: pressVars, spine: spinePressVars } = pressVarsOf(book);
  const backDark = logoVars(style.logoTone, img && art.placement === 'spread' && art.opacity >= 60 && img.bottomLuma !== undefined ? (img.bottomLuma < 0.35 ? '#000000' : '#ffffff') : pal.paper)['--psg-logo-mark'] === '#ffffff';

  const mark = volumeMarkDef(style.volumeMark);
  return (
    <div ref={root} className={`psg-jacket tpl-${tpl.id}`} style={vars} data-template={tpl.id} data-script={style.script} lang={style.script === 'tc' ? 'zh-Hant' : 'zh-Hans'} data-vol={mark.id} data-binding={spec.binding} data-screen={screen ? '' : undefined}>
      {f.back > 0 && (
        <aside className="flap back-flap" data-panel="backFlap" style={{ width: mmToPx(f.back), flexBasis: mmToPx(f.back) }}>
          {panelArt('backFlap')}
          <Label field="headings.authors">{c.headings.authors}</Label>
          <ul className="bio-list" data-field="authors">
            {coverTextFromBook(book).bios.map((a, i) => (
              <li key={i}>
                <b>{a.name}</b>
                {a.bio}
              </li>
            ))}
          </ul>
          <Label field="headings.publisher" gap>
            {c.headings.publisher}
          </Label>
          <p className="flap-text indent" data-field="publisherIntro">
            {c.publisherIntro}
          </p>
          {qrOnFlap ? (
            // QR Code 放在出版機構簡介下方，與網址並排成一組，連結通常就是出版社網站
            <div className="flap-foot flap-qr">
              <div className="flap-qr-row">
                <QrCode url={qrUrl} caption="" />
                {c.qr.caption.trim() && (
                  <div className="qr-caption" data-field="qr.caption">
                    {c.qr.caption.trim()}
                  </div>
                )}
              </div>
              <div className="press-url" data-field="publisherUrl">
                {c.publisherUrl}
              </div>
            </div>
          ) : (
            <div className="flap-foot">
              <div className="press-url" data-field="publisherUrl">
                {c.publisherUrl}
              </div>
            </div>
          )}
        </aside>
      )}

      <section className="back" data-panel="back" style={{ width: panelWidth, flexBasis: panelWidth }}>
        {panelArt('back')}
        <Label field="headings.abstract">{c.headings.abstract}</Label>
        {c.abstract.map((para, i) => (
          <p key={i} className="abstract" data-field="abstract">
            {para}
          </p>
        ))}
        {c.keywords.length > 0 && (
          <p className="kw" data-field="keywords">
            {c.keywords.map((k, i) => (
              <span key={i}>
                {i > 0 && <i>／</i>}
                <span className="kw-item">{k}</span>
              </span>
            ))}
          </p>
        )}
        <div className="bfoot">
          {style.booksLogo && <BooksLogo light={backDark} />}
          <div className="meta" data-field="meta">
            {c.meta.map((m, i) => (
              <div key={i} className={style.qjywMark && mentionsQjyw(m) ? 'meta-qjyw' : undefined}>
                {style.qjywMark && mentionsQjyw(m) && <QjywMark className="qjyw-inline" />}
                {m}
              </div>
            ))}
            {prices.map((price) => (
              <div key={price.field} className={price.field === 'set.price' ? 'price price-set' : 'price'} data-field={price.field}>
                {price.text}
              </div>
            ))}
          </div>
          {qrUrl && !qrOnFlap ? (
            <div className="codes">
              <QrCode url={qrUrl} caption={c.qr.caption} />
              {barcodes}
            </div>
          ) : (
            barcodes
          )}
        </div>
      </section>

      <JacketSpine book={book} width={mmToPx(spec.spine)} art={<>{panelArt('spine')}{spineArtStyle && <i className="spine-art" aria-hidden="true" style={spineArtStyle} />}</>} band={tpl.spineBand} pressVars={spinePressVars} />

      <JacketFace book={book} width={panelWidth} pressVars={pressVars} art={<>
        {panelArt('front')}
        {img && art.placement !== 'spread' && (
          <i className="cover-img" data-place={art.placement} aria-hidden="true"
            style={{ backgroundImage: `url("${img.src}")`, backgroundPosition: `50% ${art.focusY}%`, opacity: imgOpacity }} />
        )}
      </>} />

      {f.front > 0 && (
        <aside className="flap front-flap" data-panel="frontFlap" style={{ width: mmToPx(f.front), flexBasis: mmToPx(f.front) }}>
          {panelArt('frontFlap')}
          <Label field="headings.intro">{c.headings.intro}</Label>
          {c.intro.map((para, i) => (
            <p key={i} className="flap-text indent" data-field="intro">
              {para}
            </p>
          ))}
          {c.values.length > 0 && (
            <>
              <Label field="headings.values" gap>
                {c.headings.values}
              </Label>
              <ul className="value-list" data-field="values">
                {c.values.map((v) => (
                  <li key={v.id}>
                    <b>{v.title}</b>
                    {v.text}
                  </li>
                ))}
              </ul>
            </>
          )}
          {c.readers.trim() && (
            <>
              <Label field="headings.readers" gap>
                {c.headings.readers}
              </Label>
              <p className="flap-text" data-field="readers">
                {c.readers}
              </p>
            </>
          )}
        </aside>
      )}
    </div>
  );
}

/**
 * 專業編輯的逐元素調整（文衡）：Jacket 以設計比例（px）排版、外層再縮放成毫米，
 * 位移換回設計比例，字級以 scale 縮放（不改版面）。不在母版引擎裡時（舊模板、輸出）不加任何屬性。
 */
/** 版面的配色變數（設計比例 px 的高度）。 */
export function jacketVars(book: Book): CSSProperties {
  const p = book.style.palette;
  return {
    '--psg-paper': p.paper, '--psg-body': p.text, '--psg-ink': p.ink, '--psg-accent': p.accent, '--psg-band': p.band, '--psg-price': p.price,
    '--psg-h': `${mmToPx(book.spec.trimHeight)}px`,
    ...langFontVars(book),
  } as CSSProperties;
}

/** 書籍語言不是中文、或正文另選了字體時，文衡的宋體與黑體也跟著換（與版式母版的 --cm-* 同一份堆疊）。 */
function langFontVars(book: Book): Record<string, string> {
  const l = book.lang;
  const zh = !l?.language || l.language === 'zh-Hant' || l.language === 'zh-Hans';
  if (!l || (zh && !l.fontFaces)) return {};
  const sc = book.style.script === 'sc';
  const v = coverFontVars({ ...l, script: sc ? 'sc' : 'tc', language: l.language ?? (sc ? 'zh-Hans' : 'zh-Hant') });
  return { '--psg-serif': v['--cm-serif'], '--psg-sans': v['--cm-sans'] };
}

/** 出版社標誌依底色自動換深色版或淺色版；封面圖片滿版時以圖片為底，預設改用淺色版。 */
export function pressVarsOf(book: Book): { front: CSSProperties; spine: CSSProperties } {
  const { style } = book;
  const { image: img, placement, opacity } = style.art;
  const pal = style.palette;
  const imageUnderPress = img && placement !== 'frontTop' && opacity >= 60 && img.bottomLuma !== undefined;
  const frontBg = imageUnderPress ? (img.bottomLuma! < 0.35 ? '#000000' : '#ffffff') : pal.paper;
  const spineBg = pal.paper;
  return { front: logoVars(style.logoTone, frontBg) as CSSProperties, spine: logoVars(style.logoTone, spineBg) as CSSProperties };
}

/** 封面整體等比縮放的倍數（文衡母版小開本按 16 開縮小時提供）；拖移位移以實際毫米記錄，換算時要除掉。 */
export const JacketScaleCtx = createContext(1);

function useJacketElem(field: string, dataField: string, origin = 'left top') {
  const el = useElem(field);
  const k = useContext(JacketScaleCtx);
  const { attrs, style } = elemProps(el);
  const e = el?.e;
  if (e?.dx || e?.dy) style.translate = `${((e.dx ?? 0) * 96) / 25.4 / PRINT_SCALE / k}px ${((e.dy ?? 0) * 96) / 25.4 / PRINT_SCALE / k}px`;
  if (e?.size) Object.assign(style, { scale: String(e.size / 100), transformOrigin: origin });
  if (e?.font) style.fontFamily = e.font === 'sans' ? 'var(--psg-sans)' : e.font === 'kai' ? FONT.kai : e.font === 'serif' ? 'var(--psg-serif)' : fontCss(slotStack(e.font));
  if (e?.font && (isFontId(e.font)||parsePinnedBookFamily(e.font))) style.fontSynthesis = 'none';
  return { ...attrs, 'data-field': attrs['data-field'] ?? dataField, style };
}

/** Keep the classic layout and existing non-online defaults unchanged. */
function classicPinnedFace(book:Book,key:CoverSlot,weight:number){
  const slot=book.style.coverType?.fonts?.[key];
  return slot&&isOnlineFontId(slot.font)?slotFace(slot,weight):undefined;
}
function classicPinnedStyle(book:Book,key:CoverSlot,weight:number):CSSProperties{
  const face=classicPinnedFace(book,key,weight);
  return face?{fontFamily:fontCss(face.font),fontWeight:face.weight,...face.style}:{};
}
function volParts(book: Book) {
  const mark = volumeMarkDef(book.style.volumeMark);
  const volNum = book.volumeCount > 1 ? volumeNumber(mark, book.volumeIndex) : '';
  const show = Boolean(book.volumeLabel || volNum);
  const inner = (
    <>
      {volNum && <span className="vol-num">{volNum}</span>}
      {book.volumeLabel && <span className="vol-text">{book.volumeLabel}</span>}
    </>
  );
  return { mark, show, inner };
}

/**
 * 書脊（設計比例 px）。art 為底紋、連圖等底層；band 為底部色帶。
 * 版面由自動書脊排版引擎計算（與 A–F 版式母版同一套），這裡只套文衡的顏色與字體；文字層以毫米排，外層縮回設計比例。
 */
export function JacketSpine({ book, width, art, band, pressVars }: { book: Book; width: number; art?: ReactNode; band?: boolean; pressVars: CSSProperties }) {
  const input = spineInputOfBook(book, { band: !!band });
  const key = JSON.stringify(input);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const L = useMemo(() => computeSpineLayout(input), [key]);
  const sf=classicPinnedFace(book,'spine',700);
  return (
    <aside className="spine" data-panel="spine" style={{ width, flexBasis: width }}>
      {art}
      <div className="s-auto" style={{ position: 'absolute', left: 0, top: 0, width: book.spec.spine + 'mm', height: book.spec.trimHeight + 'mm', transform: `scale(${1 / PRINT_SCALE})`, transformOrigin: '0 0', ...pressVars }}>
        <SpineRender L={L} look={{
          color: 'var(--psg-spine-title)', font: sf?.font??'var(--psg-serif)', weight: sf?.weight??700,
          authorColor: 'var(--psg-spine-author)', volColor: 'var(--psg-accent)',
          logoColor: 'var(--psg-logo-mark)', pressColor: 'var(--psg-logo-black)', red: true,
        }} />
      </div>
      {band && <div className="band" style={{ marginTop: 'auto' }} />}
    </aside>
  );
}

/** 封面（設計比例 px）。art 為底紋、封面圖片等底層。 */
export function JacketFace({ book, width, art, pressVars }: { book: Book; width: number; art?: ReactNode; pressVars: CSSProperties }) {
  const { content: c, style } = book;
  const wm = watermarkStyle(style.wm.show ? style.watermark : 'none');
  const firstChar = [...fullTitle(c)][0] ?? '';
  // 底部橫排時整行要放得進封面寬度
  const wmChars = Math.max(1, [...c.watermark.trim()].length);
  const wmFontSize = Math.round(Math.min((wm.size * style.wm.size) / 100, style.wm.position === 'bottom' ? (width - 48) / wmChars : Infinity));
  const credit = coverTextFromBook(book);
  const names = credit.authors;
  const vol = volParts(book);
  const pWm = useJacketElem('watermark', 'watermark', 'center top');
  const pVolEdge = useJacketElem('volume', 'volumeLabel');
  const pPinyin = useJacketElem('pinyin', 'pinyin');
  const pLine1 = useJacketElem('title1', 'titleLine1');
  const pLine2 = useJacketElem('title2', 'titleLine2');
  const pConn = useJacketElem('connector', 'titleConnector', 'center');
  const pVol = useJacketElem('volume', 'volumeLabel');
  const pSub = useJacketElem('subtitle', 'subtitle');
  const pAuthor = useJacketElem('authors', 'authors');
  const pCredits = useJacketElem('byline2', 'authors');
  const pPress = useJacketElem('publisher', 'publisher', 'center');
  const pPressEn = useJacketElem('publisherEn', 'publisherEn', 'center');
  return (
    <main className="face" data-panel="front" style={{ width, flexBasis: width }}>
      {art}
      <div className="fold" />
      <div className="fold-right" />
      <div className="orn orn-a" data-fx="front.orn1" aria-hidden="true" />
      <div className="orn orn-b" data-fx="front.orn2" aria-hidden="true" />
      <div className="orn orn-c" data-fx="front.orn3" aria-hidden="true" />
      <div className="big-char" data-fx="front.bigChar" aria-hidden="true">
        {firstChar}
      </div>
      <div className="seal" data-fx="front.seal" aria-hidden="true">
        {[...c.publisherZh.trim()].slice(0, 2).join('')}
      </div>
      {wm.family && c.watermark.trim() && (
        <div className="wm" data-pos={style.wm.position} {...pWm}
          style={{ fontFamily: `"${wm.family}", var(--psg-serif)`, fontSize: wmFontSize, lineHeight: wm.lineHeight, fontWeight: wm.weight, opacity: Math.min(0.4, (wm.opacity * style.wm.strength) / 100), ...pWm.style }}>
          {spread(c.watermark)}
        </div>
      )}
      {vol.show && vol.mark.placement === 'edge' && (
        <div className="vol-edge" {...pVolEdge}>
          {vol.inner}
        </div>
      )}
      <div className="content">
        <div className="pinyin" {...pPinyin}>
          {lines(c.pinyin)}
        </div>
        <h2 className="title">
          <span className="line line1" data-fit="" {...pLine1} style={{...classicPinnedStyle(book,'title',900),...pLine1.style}}>
            {c.titleLine1}
          </span>
          <span className="line line2" data-fit="" {...pLine2} style={{...classicPinnedStyle(book,'title',900),...pLine2.style}}>
            {c.titleConnector.trim() && (
              <span className="circ" {...pConn}>
                <b>{c.titleConnector.trim()}</b>
              </span>
            )}
            {c.titleLine2}
          </span>
        </h2>
        {vol.show && vol.mark.placement === 'inline' && (
          <p className="vol" {...pVol}>
            {vol.inner}
          </p>
        )}
        {c.subtitle.trim() && (
          <p className="subline" {...pSub} style={{...classicPinnedStyle(book,'subtitle',400),...pSub.style}}>
            {c.subtitle}
          </p>
        )}
        <p className="author" data-fit="" {...pAuthor} dir={credit.creditDir} style={{...classicPinnedStyle(book,'author',500),...pAuthor.style}}>
          {credit.roleFirst && credit.role && <em style={classicPinnedStyle(book,'role',400)}>{credit.role} </em>}
          {isolateNames(names, credit.creditLatin ? ', ' : ' ')}
          {!credit.roleFirst && credit.role && <em style={classicPinnedStyle(book,'role',400)}> /{credit.role}</em>}
        </p>
        {/* 次要署名（整理者、導讀……）：與主要署名分開，可在逐元素編輯單獨調整 */}
        {(credit.credits?.length ?? 0) + (credit.credits2?.length ?? 0) > 0 && (
          <p className="author author-2" {...pCredits} dir={credit.creditDir} style={{...classicPinnedStyle(book,'author2',400),...pCredits.style}}>
            {[...(credit.credits ?? []).map(x=>({text:x.text,role:x.role,roleFirst:x.roleFirst})),...(credit.credits2??[]).map(text=>({text,role:'',roleFirst:false}))].map((line,i)=>{
              const rs=classicPinnedStyle(book,'role2',400);
              const at=line.role&&rs.fontFamily?(line.roleFirst&&line.text.startsWith(line.role)?0:!line.roleFirst&&line.text.endsWith(line.role)?line.text.length-line.role.length:-1):-1;
              return <span key={i} className="author-2-line">{at<0?line.text:<>{line.text.slice(0,at)}<span style={rs}>{line.role}</span>{line.text.slice(at+line.role.length)}</>}</span>;
            })}
          </p>
        )}
      </div>
      <div className="press-wrap" {...pPress} style={{ ...pressVars, ...pPress.style }}>
        <div className="press">
          <div className="press-logo" dangerouslySetInnerHTML={{ __html: logoSvg }} />
          <div className="press-names">
            <div className="press-names-inner">
              <div className="name-zh" style={{ fontFamily: pPress.style.fontFamily ?? PRESS_FONTS.zh, fontWeight: pPress.style.fontWeight ?? 700, color: pPress.style.color }}>{spread(c.publisherZh)}</div>
              <svg className="name-en" width="220" height="13" viewBox="0 0 220 13" aria-label={c.publisherEn} {...pPressEn}>
                <text x="0" y="10.4" textLength="220" lengthAdjust="spacingAndGlyphs" style={{ fontFamily: pPressEn.style.fontFamily ?? PRESS_FONTS.en, fontWeight: pPressEn.style.fontWeight ?? 600, fill: pPressEn.style.color }}>
                  {c.publisherEn}
                </text>
              </svg>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
}

function Label({ field, gap, children }: { field: string; gap?: boolean; children: ReactNode }) {
  return (
    <div className={gap ? 'sec-label flap-sec-gap' : 'sec-label'} data-field={field}>
      {children}
    </div>
  );
}

/**
 * Panorama Scholarly Books 品牌標誌（依官方 books-logo-light.svg 重繪）。
 * 深色底用淺色版（白、灰），淺色底用深色版。
 */
function BooksLogo({ light }: { light: boolean }) {
  const [a, b, c] = light ? ['#FFFFFF', '#AAAAAA', '#777777'] : ['#141414', '#555555', '#888888'];
  return (
    <svg className="books-logo" viewBox="90 70 220 310" role="img" aria-label="Panorama Scholarly Books">
      <rect x="100" y="80" width="120" height="160" fill={a} />
      <rect x="130" y="110" width="120" height="160" fill={b} opacity="0.8" />
      <rect x="160" y="140" width="120" height="160" fill={c} opacity="0.6" />
      <line x1="100" y1="310" x2="300" y2="310" stroke={a} strokeWidth="2" />
      <text x="200" y="340" fontFamily="'Noto Sans SC', sans-serif" fontWeight="900" fontSize="28" fill={a} textAnchor="middle" letterSpacing="2">PANORAMA</text>
      <text x="200" y="370" fontFamily="'Noto Sans SC', sans-serif" fontWeight="300" fontSize="16" fill={b} textAnchor="middle" letterSpacing="4">SCHOLARLY BOOKS</text>
    </svg>
  );
}

/** 封底 QR Code，以 SVG 繪製，列印時保持向量。 */
const QrCode = memo(function QrCode({ url, caption }: { url: string; caption: string }) {
  const qr = qrcode(0, 'M');
  qr.addData(url, 'Byte');
  qr.make();
  const n = qr.getModuleCount();
  let d = '';
  for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c} ${r}h1v1h-1z`;
  return (
    <div className="qr" data-field="qr">
      <svg className="qr-code" viewBox={`-2 -2 ${n + 4} ${n + 4}`} shapeRendering="crispEdges" role="img" aria-label={`QR Code：${url}`}>
        <rect x="-2" y="-2" width={n + 4} height={n + 4} className="qr-bg" />
        <path d={d} className="qr-dots" />
      </svg>
      {caption.trim() && <span className="qr-caption">{caption.trim()}</span>}
    </div>
  );
});

const Barcode = memo(function Barcode({ isbn, tag, field = 'isbn' }: { isbn: string; tag?: string; field?: string }) {
  const v = validateIsbn(isbn);
  const modules = v.status === 'valid' ? ean13Modules(v.digits) : null;
  // 本冊與全套並列時，在書號前標出「上册」「全套」
  const label = tag ? <span className="code-tag">{tag}</span> : null;
  if (!modules) {
    return (
      <div className="code code-empty" data-field={field}>
        {v.status === 'empty' ? '' : <span className="isbn-t">{label}ISBN {isbn.trim()}</span>}
      </div>
    );
  }
  return (
    <div className="code" data-field={field}>
      <div className="isbn-t">{label}ISBN {isbn.trim()}</div>
      <svg
        className="bars"
        viewBox={`0 0 ${modules.length} 62`}
        preserveAspectRatio="none"
        shapeRendering="crispEdges"
        role="img"
        aria-label={`EAN-13 ${v.digits}`}
      >
        {modules.map((m, i) => (m.bar ? <rect key={i} x={i} y={0} width={1} height={m.guard ? 62 : 55} /> : null))}
      </svg>
      <div className="isbn-b">{humanReadable(v.digits)}</div>
    </div>
  );
});

const spread = (text: string) => [...text.trim()].map((ch, i) => <span key={i}>{ch}</span>);

function lines(text: string) {
  const parts = text.split('\n');
  return parts.map((line, i) => (
    <span key={i}>
      {line}
      {i < parts.length - 1 && <br />}
    </span>
  ));
}

