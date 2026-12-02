import { mentionsQjyw, QjywMark } from './QjywMark';
import { memo, useRef } from 'react';
import { useClassicFit } from './classicFit';
import type { CSSProperties, ReactNode } from 'react';
import { flaps, mmToPx } from '../core/geometry';
import { ean13Modules, humanReadable, validateIsbn } from '../core/isbn';
import { authorNames, fullTitle, spineTitle, watermarkStyle } from '../core/project';
import qrcode from 'qrcode-generator';
import type { Book } from '../core/types';
import { logoVars, spinePanorama, spineSlice, textureCss } from './art';
import logoRaw from './psg-logo.svg?raw';

// 出版社標誌只留圖形，拿掉標誌下方的「PSG」與英文小字（與 A–E 版式母版一致）
// 拿掉文字後視框只框住圖形本身，標誌高度才能和兩行社名對齊（固定組合，新母版同此）
const logoSvg = logoRaw
  .replace(/viewBox="[^"]*"/, 'viewBox="93.75 93.75 178.125 187.5"')
  .replace(/<g fill="(?:#000000|#e30613)" fill-opacity="1"><g transform="translate\([^"]*337[^]*$/i, '</svg>');
import { PRESS_ON_BAND, SPINE_SOLID, templateDef, volumeMarkDef, volumeNumber } from './templates';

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
  const wm = watermarkStyle(style.wm.show ? style.watermark : 'none');
  const firstChar = [...fullTitle(c)][0] ?? '';
  // 底部橫排時整行要放得進封面寬度
  const wmChars = Math.max(1, [...c.watermark.trim()].length);
  const wmFontSize = Math.round(
    Math.min((wm.size * style.wm.size) / 100, style.wm.position === 'bottom' ? (panelWidth - 48) / wmChars : Infinity),
  );
  const names = authorNames(c);
  const vars = {
    '--psg-paper': style.palette.paper,
    '--psg-body': style.palette.text,
    '--psg-ink': style.palette.ink,
    '--psg-accent': style.palette.accent,
    '--psg-band': style.palette.band,
    '--psg-price': style.palette.price,
    '--psg-h': `${height}px`,
  } as CSSProperties;

  // QR Code：有後勒口時放在出版機構下方，平裝無勒口時才留在封底條碼旁
  const qrUrl = c.qr.show ? c.qr.url.trim() : '';
  const qrOnFlap = Boolean(qrUrl) && f.back > 0;

  // ---------- 封底定價與條碼：多卷本可印本冊、全套或兩者 ----------
  const set = book.set;
  const showVolPrice = !set || set.backPrice !== 'set';
  const showSetPrice = !!set && set.backPrice !== 'volume';
  const setOnlyIsbn = !book.isbn.trim() && !!set && validateIsbn(set.isbn).status === 'valid';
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

  // 出版社標誌依底色自動換深色版或淺色版；封面圖片滿版時以圖片為底，預設改用淺色版
  const pal = style.palette;
  const imageUnderPress = img && art.placement !== 'frontTop' && art.opacity >= 60 && img.bottomLuma !== undefined;
  const frontBg = imageUnderPress ? (img.bottomLuma! < 0.35 ? '#000000' : '#ffffff') : PRESS_ON_BAND.has(tpl.id) ? pal.band : pal.paper;
  const spineBg = SPINE_SOLID.has(tpl.id) ? pal.band : pal.paper;
  const pressVars = logoVars(style.logoTone, frontBg) as CSSProperties;
  const spinePressVars = logoVars(style.logoTone, spineBg) as CSSProperties;
  const backDark = logoVars(style.logoTone, img && art.placement === 'spread' && art.opacity >= 60 && img.bottomLuma !== undefined ? (img.bottomLuma < 0.35 ? '#000000' : '#ffffff') : pal.paper)['--psg-logo-mark'] === '#ffffff';

  const spineScale = spec.spine < 20 ? Math.max(0.55, spec.spine / 22) : 1;
  const spineAuthors = chunk(names, 3);
  const mark = volumeMarkDef(style.volumeMark);
  const volNum = book.volumeCount > 1 ? volumeNumber(mark, book.volumeIndex) : '';
  const showVol = Boolean(book.volumeLabel || volNum);
  const volInner = (
    <>
      {volNum && <span className="vol-num">{volNum}</span>}
      {book.volumeLabel && <span className="vol-text">{book.volumeLabel}</span>}
    </>
  );

  return (
    <div ref={root} className={`psg-jacket tpl-${tpl.id}`} style={vars} data-template={tpl.id} data-script={style.script} lang={style.script === 'tc' ? 'zh-Hant' : 'zh-Hans'} data-vol={mark.id} data-binding={spec.binding} data-screen={screen ? '' : undefined}>
      {f.back > 0 && (
        <aside className="flap back-flap" data-panel="backFlap" style={{ width: mmToPx(f.back), flexBasis: mmToPx(f.back) }}>
          {panelArt('backFlap')}
          <Label field="headings.authors">{c.headings.authors}</Label>
          <ul className="bio-list" data-field="authors">
            {c.authors
              .filter((a) => a.name.trim() || a.bio.trim())
              .map((a) => (
                <li key={a.id}>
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
            {showVolPrice && book.price.trim() && (
              <div className="price" data-field="price">
                {book.price}
              </div>
            )}
            {showSetPrice && set.price.trim() && (
              <div className="price price-set" data-field="set.price">
                {set.price}
              </div>
            )}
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

      <aside className="spine" data-panel="spine" style={{ width: mmToPx(spec.spine), flexBasis: mmToPx(spec.spine) }}>
        {panelArt('spine')}
        {spineArtStyle && <i className="spine-art" aria-hidden="true" style={spineArtStyle} />}
        <div className="mid" style={spineScale < 1 ? { transform: `scale(${spineScale.toFixed(3)})` } : undefined}>
          <div className="s-title vd" data-field="spineTitle" data-fit="">
            {spineTitle(c)}
          </div>
          {spineAuthors.length > 0 && (
            <div className="s-author vd" data-field="authors">
              {spineAuthors.map((row, i) => (
                <span key={i} className="s-author-row">
                  {row.join(' ')}
                </span>
              ))}
            </div>
          )}
          {showVol && (
            <div className="s-vol" data-field="volumeLabel">
              {volInner}
            </div>
          )}
          <div className="spine-press" data-field="publisher" style={spinePressVars}>
            <div className="sp-logo" dangerouslySetInnerHTML={{ __html: logoSvg }} />
            <div className="sp-names">
              <div className="sp-names-inner">
                <svg className="sp-en" width="11" height="190" viewBox="0 0 11 190" aria-label={c.publisherEn}>
                  <text transform="translate(2.4 0) rotate(90)" x="0" y="0" textLength="190" lengthAdjust="spacingAndGlyphs">
                    {c.publisherEn}
                  </text>
                </svg>
                <div className="sp-zh">{spread(c.publisherZh)}</div>
              </div>
            </div>
          </div>
        </div>
        {tpl.spineBand && <div className="band" />}
      </aside>

      <main className="face" data-panel="front" style={{ width: panelWidth, flexBasis: panelWidth }}>
        {panelArt('front')}
        {img && art.placement !== 'spread' && (
          <i className="cover-img" data-place={art.placement} aria-hidden="true"
            style={{ backgroundImage: `url("${img.src}")`, backgroundPosition: `50% ${art.focusY}%`, opacity: imgOpacity }} />
        )}
        <div className="fold" />
        <div className="fold-right" />
        <div className="orn orn-a" aria-hidden="true" />
        <div className="orn orn-b" aria-hidden="true" />
        <div className="orn orn-c" aria-hidden="true" />
        <div className="big-char" aria-hidden="true">
          {firstChar}
        </div>
        <div className="seal" aria-hidden="true">
          {[...c.publisherZh.trim()].slice(0, 2).join('')}
        </div>
        {wm.family && c.watermark.trim() && (
          <div
            className="wm"
            data-pos={style.wm.position}
            data-field="watermark"
            style={{ fontFamily: `"${wm.family}", var(--psg-serif)`, fontSize: wmFontSize, lineHeight: wm.lineHeight, fontWeight: wm.weight, opacity: Math.min(0.4, (wm.opacity * style.wm.strength) / 100) }}
          >
            {spread(c.watermark)}
          </div>
        )}
        {showVol && mark.placement === 'edge' && (
          <div className="vol-edge" data-field="volumeLabel">
            {volInner}
          </div>
        )}
        <div className="content">
          <div className="pinyin" data-field="pinyin">
            {lines(c.pinyin)}
          </div>
          <h2 className="title">
            <span className="line line1" data-field="titleLine1" data-fit="">
              {c.titleLine1}
            </span>
            <span className="line line2" data-field="titleLine2" data-fit="">
              {c.titleConnector.trim() && (
                <span className="circ" data-field="titleConnector">
                  <b>{c.titleConnector.trim()}</b>
                </span>
              )}
              {c.titleLine2}
            </span>
          </h2>
          {showVol && mark.placement === 'inline' && (
            <p className="vol" data-field="volumeLabel">
              {volInner}
            </p>
          )}
          {c.subtitle.trim() && (
            <p className="subline" data-field="subtitle">
              {c.subtitle}
            </p>
          )}
          <p className="author" data-field="authors" data-fit="">
            {names.join(' ')}
            {c.authorRole.trim() && <em> /{c.authorRole.trim()}</em>}
          </p>
        </div>
        <div className="press-wrap" data-field="publisher" style={pressVars}>
          <div className="press">
            <div className="press-logo" dangerouslySetInnerHTML={{ __html: logoSvg }} />
            <div className="press-names">
              <div className="press-names-inner">
                <div className="name-zh">{spread(c.publisherZh)}</div>
                <svg className="name-en" width="220" height="13" viewBox="0 0 220 13" aria-label={c.publisherEn}>
                  <text x="0" y="10.4" textLength="220" lengthAdjust="spacingAndGlyphs">
                    {c.publisherEn}
                  </text>
                </svg>
              </div>
            </div>
          </div>
        </div>
      </main>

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

function chunk<T>(list: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}
