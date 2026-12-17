import { useState, type ReactNode } from 'react';
import { mentionsQjyw, QjywMark } from '../../template/QjywMark';
import { estimateTextHeight, liftTop } from '../../adaptive';
import { BACK_TOP_MIN, B, backCodes, backPrices, BooksLogo, codeBox, OneCode, creditsShown, creditsTop, Flow, isDark, Para, Qr, ScaleCtx, slotFace, Txt } from '../masters/kit';
import type { Ctx } from '../masters/types';
import { isLatinText } from '../../core/worldFonts';

/**
 * 文衡的封底與前後勒口版式，給版式母版（A–E）共用。
 * 尺寸照文衡（設計比例 593 px = 240 mm，這裡換成毫米與 pt），
 * 顏色改取各母版配色：標題與正文用主色、短線與圓點用強調色、次要文字與細線由主色往紙色調淡。
 * 字級與行距仍跟著樣式表（字體與間距面板）按比例調整。
 */

/** 文衡設計比例：1 px = 0.40472 mm */
const PX = 240 / 593;
/** px → pt */
const PT = PX / (25.4 / 72);

export interface WhColors {
  /** 標題、正文 */
  main: string;
  /** 短線、圓點、定價 */
  accent: string;
  /** 以下可另外指定（文衡用書稿配色與原版灰階）；省略時由主色往紙色調淡 */
  body?: string;
  price?: string;
  sub?: string;
  meta?: string;
  hair?: string;
  sep?: string;
}

const mix = (a: string, pct: number, b: string) => `color-mix(in srgb, ${a} ${pct}%, ${b})`;

function tones(c: Ctx, col: WhColors) {
  const paper = c.p.paper;
  return {
    main: col.main,
    accent: col.accent,
    body: col.body ?? col.main,
    price: col.price ?? col.accent,
    sub: col.sub ?? mix(col.main, 58, paper),
    meta: col.meta ?? mix(col.main, 52, paper),
    hair: col.hair ?? mix(col.main, 16, paper),
    sep: col.sep ?? mix(col.main, 25, paper),
  };
}

/** 小標＋強調色短線（文衡 .sec-label）。size 為相對段落字級的倍數。 */
function Head({ field, text, color, accent, size, tracking, weight, rule, gap }: { field: string; text: string; color: string; accent: string; size: number; tracking: number; weight: number; rule: [number, number, number]; gap?: number }) {
  // 西文小標不套中文的寬字距（0.26–0.34 em 會把單字拆散），只留一點點
  const latin = isLatinText(text);
  return (
    <Para field={field} lang={latin ? 'en' : undefined} className="cm-wh-head" style={{ fontSize: size + 'em', letterSpacing: (latin ? Math.min(tracking, 0.06) : tracking) + 'em', fontWeight: weight, color, lineHeight: 1.2, marginTop: gap ? gap + 'em' : 0 }}>
      {text}
      <i aria-hidden="true" style={{ display: 'block', width: rule[0] + 'em', height: rule[1] + 'em', background: accent, marginTop: rule[2] + 'em' }} />
    </Para>
  );
}

/** 封底：內容提要、關鍵詞，細線下方是品牌標誌、出版資訊與定價、條碼（無後勒口時 QR Code 在條碼上方）。 */
/** 封底小字的可讀下限（pt）：內容提要、出版資訊等比縮小時不低於此值 */
const ABS_MIN_PT = 6;
const META_MIN_PT = 5;

export function WhBack({ c, col }: { c: Ctx; col: WhColors }) {
  const { W, H } = c.g;
  // 等比縮放：以 16 開（170×240）為準，整面封底按開本等比縮小（最大放大 1.2 倍），
  // 位置、留白、字級一起縮，比例與 16 開一致；只有條碼（80% 印刷下限）與小字（可讀下限）碰到下限才單獨處理。
  const ks = Math.min(1.2, W / 170, H / 240);
  const PXs = PX * ks;
  const PTs = PT * ks;
  const t = c.t;
  const k = tones(c, col);
  const ty = c.ty;
  const hinge = c.g.hinge ?? 0;
  // 書槽在書脊一側：左翻在封底右緣，右翻在左緣
  const x = 48 * PXs + (c.g.rtl ? hinge : 0);
  const w = W - 2 * 48 * PXs - hinge;
  const top = 74 * PXs * (ty.backTop / 31);
  const bottom0 = H - 40 * PXs;
  const bottom = c.g.F <= 0 && creditsShown(c) ? Math.min(bottom0, creditsTop(c, W - 28 - hinge) - 2) : bottom0;
  // 條碼與 QR Code：本冊與全套兩個條碼時縮小並排（上下疊放太高，小開本會擠掉內容提要）；
  // QR Code 只有一個條碼時放在條碼上方（同文衡），兩個條碼時放在條碼左邊
  const codes = backCodes(t);
  const prices = backPrices(t);
  const scale = Math.max(0.8, (codes.length > 1 ? 0.88 : 1.04) * Math.min(1, ks));
  const cb = codeBox(scale);
  const codeGap = 2;
  const qrOnBack = !!t.qr && c.g.F <= 0;
  const qrS = 54 * PXs;
  const codesW = codes.length ? codes.length * cb.w + (codes.length - 1) * codeGap : 0;
  const codeH = codes.length ? cb.h : 0;
  const qrSide = qrOnBack && codes.length > 1;
  const qrCap = qrOnBack && !!t.qr!.caption;
  const qrSideW = qrSide ? qrS + 3 + (qrCap ? 5 : 0) : 0;
  const colW = qrSide ? codesW + qrSideW : Math.max(codesW, qrOnBack ? qrS : 0);
  const qrH = qrOnBack && !qrSide ? qrS + 8 * PXs : 0;
  // 左側：品牌標誌、出版資訊與定價（文衡 8.5 px、行距 2）
  const bl = c.book?.style.booksLogo ?? true;
  const blW0 = 40 * PXs;
  const gap = 14 * PXs;
  // 標誌與條碼之間放不下出版資訊（小開本、兩個條碼）時，出版資訊移到它們上方，整行寬
  const sideW = w - (bl ? blW0 + gap : 0) - colW - gap;
  // 放不下時分兩排：上排品牌標誌＋出版資訊，下排 QR Code＋條碼靠右
  // 出版資訊最長一行在原字級需要的寬度（含字距、全景印務標記）；並排放不下一整行就改分兩排，不讓公司名斷行
  const metaW = Math.max(0, ...t.meta.map((m) => [...m].length * Math.max(META_MIN_PT, 8.5 * PTs) * (25.4 / 72) * 1.08 + (mentionsQjyw(m) ? 3 : 0)));
  const stack = sideW < Math.max(30 * ks, metaW);
  const metaLh = stack ? 1.6 : 2;
  const metaLines = t.meta.length + (prices.length ? prices.length * 1.2 + 0.3 : 0);
  const mark = c.book?.style.qjywMark ?? true;
  const light = isDark(c.p.paper);
  const base = 9.8 * PTs * (ty.abstractSize / 9.5);
  const absLatin = isLatinText(t.abstract.join(' '));
  const lh = 1.82 * (ty.abstractLeading / 1.8);
  const absParas = [...t.abstract, t.keywords.join('／')];
  const absExtra = t.heads.abstract ? 3 : 0;
  // 底部資訊區的排法；r 為品牌標誌與出版資訊的縮放比例（條碼不縮，維持印刷下限）
  const foot = (r: number) => {
    // 分兩排時出版資訊縮小、行距收緊，讓出內容提要的高度
    const metaPt = Math.max(META_MIN_PT, (stack ? 7 : 8.5) * PTs * r);
    const blH = 56 * PXs * r;
    const blW = blW0 * r;
    const metaH = metaLines * metaPt * (25.4 / 72) * metaLh;
    const mH = Math.min(metaH, 60);
    // 分兩排（小開本）：上排是整行寬的出版資訊與定價，下排左邊品牌標誌、右邊條碼，兩者底邊對齊，
    // 形成清楚的上下兩層；不再把標誌與資訊塞在上排、條碼單獨吊在下排
    const lowH = Math.max(codeH + qrH, bl ? blH : 0);
    const topH = stack ? mH : Math.max(bl ? blH : 0, mH);
    const footH = stack ? mH + 4 * r + lowH : Math.max(codeH + qrH, bl ? blH : 0, mH, 14);
    const footTop = bottom - footH;
    return { metaPt, blH, blW, topH, footH, footTop, ruleY: footTop - 13 * PXs };
  };
  // 版面協調：出版資訊是次要資訊，字級不得大於內容提要（取 0.9 倍為上限）。
  // 小開本上內容提要縮字時，品牌標誌與出版資訊跟著等比縮（最小 70%），讓出高度給提要，層次不倒置。
  const absFit = (h: number) => {
    let lo = base * 0.5, hi = base;
    if (estimateTextHeight(absParas, w, hi, lh, absExtra) <= h) return hi;
    for (let i = 0; i < 12; i++) { const m = (lo + hi) / 2; if (estimateTextHeight(absParas, w, m, lh, absExtra) <= h) lo = m; else hi = m; }
    return lo;
  };
  // 段落流量完回報的實際字級（只取看過的最小值，避免標誌縮放與提要字級互相拉扯而來回跳動）
  // 內容或開本改變時重新量（key 不同就不沿用舊值）
  // 底部資訊區（出版資訊、定價、QR Code、條碼、品牌標誌）改變也要重新量，否則舊的縮字結果會一直壓住提要
  const absKey = [W, H, base, lh, ...absParas, '§', ...t.meta, ...prices, codes.length, codeH, qrH, bl, stack].join('|');
  const [seen, setSeen] = useState<{ key: string; pt: number } | null>(null);
  const measuredAbs = seen?.key === absKey ? seen.pt : null;
  const metaBase = (stack ? 7 : 8.5) * PTs;
  const ratio = (absPt: number) => Math.max(0.7, Math.min(1, (absPt * 0.9) / metaBase));
  let r = 1;
  for (let i = 0; i < 3; i++) {
    const want = ratio(absFit(foot(r).ruleY - 4 - Math.min(top, BACK_TOP_MIN)));
    if (Math.abs(want - r) < 0.01) break;
    r = want;
  }
  if (measuredAbs !== null) r = Math.min(r, ratio(measuredAbs));
  const { metaPt, blH, blW, topH, footH, footTop, ruleY } = foot(r);
  const mx = stack ? x : x + (bl ? blW + gap : 0);
  const mw = stack ? w : sideW;
  const mh = stack ? topH : footH;
  const blY = bottom - blH;
  const codeX = x + w - colW;
  // 小開本：版面上方留白先讓給內容提要（估算最小字級時的高度），再交給段落流縮字
  // 估算偏樂觀時以實測為準：段落流已經縮字，就把上方留白全部讓出（最高到頂端安全距離）
  const need = measuredAbs !== null && measuredAbs < base - 0.05 ? Infinity : estimateTextHeight(absParas, w, Math.max(base * 0.6, ABS_MIN_PT), lh, absExtra);
  const textTop = liftTop(top, ruleY - 4, need, BACK_TOP_MIN);
  return (
    <ScaleCtx.Provider value={1}>
      <Flow x={x} y={textTop} w={w} h={Math.max(8, ruleY - 4 - textTop)} size={base} min={Math.min(base, Math.max(base * 0.6, ABS_MIN_PT))} lh={lh} font="sans" color={k.body} align="justify" className="cm-wh" onSize={(pt) => setSeen((p) => (p?.key === absKey && pt >= p.pt - 0.05 ? p : { key: absKey, pt }))}>
        {t.heads.abstract && <Head field="absHead" text={t.heads.abstract} color={k.main} accent={k.accent} size={9 / 9.8} tracking={0.34} weight={600} rule={[16 / 9, 1 / 9, 1]} />}
        {t.abstract.length > 0 && (
          <Para field="abstract" lang={absLatin ? 'en' : undefined} className={absLatin ? 'cm-wh-abs cm-latin' : 'cm-wh-abs'} style={{ marginTop: t.heads.abstract ? 18 / 9.8 + 'em' : 0, letterSpacing: absLatin ? 0 : '0.02em' }}>
            {t.abstract.map((p, i) => <p key={i} style={{ textIndent: absLatin ? 0 : '2em', margin: i ? 7.5 / 9.8 + 'em 0 0' : 0 }}>{p}</p>)}
          </Para>
        )}
        {t.keywords.length > 0 && (
          <Para field="keywords" className="cm-wh-kw" style={{ fontSize: 9 / 9.8 + 'em', marginTop: 20 / 9 + 'em', letterSpacing: '0.04em', lineHeight: 2, color: k.sub, textAlign: 'left' }}>
            {t.keywords.map((kw, i) => (
              <span key={i}>
                {i > 0 && <i style={{ fontStyle: 'normal', color: k.sep, padding: `0 ${5 / 9}em` }}>／</i>}
                <span style={{ whiteSpace: 'nowrap' }}>{kw}</span>
              </span>
            ))}
          </Para>
        )}
      </Flow>
      <B x={x} y={ruleY} w={w} h={PXs} style={{ background: k.hair }} className="cm-wh-rule" />
      {bl && <BooksLogo x={x} y={blY} h={blH} light={light} />}
      {(t.meta.length > 0 || prices.length > 0) && (
        <Flow x={mx} y={footTop} w={mw} h={mh} size={metaPt} min={Math.min(5, metaPt)} lh={metaLh} font="sans" color={k.meta} place="end" style={{ letterSpacing: '0.05em' }}>
          {t.meta.length > 0 && (
            <Para field="meta" className="cm-meta">
              {t.meta.map((m, i) => (
                <div key={i} className="cm-meta-line">
                  {mark && mentionsQjyw(m) && <QjywMark className="cm-qjyw" decorative />}
                  {m}
                </div>
              ))}
            </Para>
          )}
          {prices.length > 0 && (
            <Para field="price" style={{ marginTop: 5 / 8.5 + 'em', fontSize: 10 / 8.5 + 'em', lineHeight: 1.6, color: k.price, letterSpacing: '0.12em', fontWeight: 500, whiteSpace: 'nowrap' }}>
              {prices.map((p, i) => <div key={i}>{p}</div>)}
            </Para>
          )}
        </Flow>
      )}
      {qrOnBack && <Qr url={t.qr!.url} x={qrSide ? codeX + colW - codesW - 3 - qrS : codeX + colW - qrS} y={qrSide ? bottom - codeH : bottom - codeH - qrH} s={qrS} />}
      {qrCap && (
        <Txt field="qrCaption" x={(qrSide ? codeX + colW - codesW - 3 - qrS : codeX + colW - qrS) - 5} y={qrSide ? bottom - codeH : bottom - codeH - qrH} w={4} h={qrS} size={Math.max(4.5, 6.5 * PTs)} font="sans" color={k.meta} v tracking={0.2} style={{ display: 'flex', justifyContent: 'flex-end' }}>{t.qr!.caption}</Txt>
      )}
      {codes.map((cd, i) => (
        <OneCode key={i} x={codeX + colW - codesW + i * (cb.w + codeGap)} y={bottom - codeH} {...cd} scale={scale} field={i === 0 ? 'isbn' : 'isbnSet'} bare={!light} />
      ))}
    </ScaleCtx.Provider>
  );
}

/** 勒口段落的共用排法（文衡 8.2 px、行高 12.6 px，四周 40 px／22 px 留白）。 */
function flapBox(c: Ctx, F: number) {
  const ty = c.ty;
  return {
    x: 22 * PX,
    w: F - 44 * PX,
    top: 40 * PX,
    bottom: c.g.H - 40 * PX,
    size: 8.2 * PT * (ty.flapSize / 8),
    lh: (12.6 / 8.2) * (ty.flapLeading / 1.65),
  };
}

const LABEL = { size: 10 / 8.2, tracking: 0.26, weight: 700, rule: [1.6, 0.12, 0.6] as [number, number, number] };
const GAP = 17.5 / 10;
const AFTER = 9 / 8.2 + 'em';

function List({ field, items, k, bullet, gap }: { field: string; items: { b: string; text: string }[]; k: ReturnType<typeof tones>; bullet?: boolean; gap: number }) {
  return (
    <Para field={field} style={{ marginTop: AFTER, display: 'flex', flexDirection: 'column', gap: gap + 'em', letterSpacing: '0.01em' }}>
      {items.map((v, i) => {
        // 西文條目（英文作者簡介等）同樣改成靠左斷字、不加字距；西文名字不加中文字距
        const latin = isLatinText(v.text || v.b);
        const latinB = isLatinText(v.b);
        return (
        <p key={i} lang={latin ? 'en' : undefined} className={latin ? 'cm-latin' : undefined} style={{ margin: 0, position: 'relative', paddingLeft: bullet ? 10 / 8.2 + 'em' : 0, letterSpacing: latin ? 0 : undefined }}>
          {bullet && <i aria-hidden="true" style={{ position: 'absolute', left: 0, top: 4.8 / 8.2 + 'em', width: 3 / 8.2 + 'em', height: 3 / 8.2 + 'em', borderRadius: '50%', background: k.accent }} />}
          {/* 西文名字＋中文簡介：名字單獨一行，免得名字後面那一行中文被左右撐開 */}
          {v.b && <b lang={latinB ? 'en' : undefined} style={{ ...(latinB && !latin && v.text ? { display: 'block' } : {}), color: k.main, fontWeight: 700, letterSpacing: latinB ? '0.01em' : bullet ? '0.04em' : '0.05em', marginRight: (bullet ? 5 : 4.5) / 8.2 + 'em', fontSize: bullet ? undefined : 8.5 / 8.2 + 'em' }}>{v.b}</b>}
          {v.text}
        </p>
        );
      })}
    </Para>
  );
}

function Paras({ field, paras, indent }: { field: string; paras: string[]; indent: boolean }) {
  // 西文段落：靠左、自動斷字、不加字距、不首行縮排（窄欄左右對齊會把英文字距拉得很開）
  const latin = isLatinText(paras.join(' '));
  return (
    <Para field={field} lang={latin ? 'en' : undefined} className={latin ? 'cm-latin' : undefined} style={{ marginTop: AFTER, letterSpacing: latin ? 0 : '0.01em' }}>
      {paras.map((p, i) => <p key={i} style={{ margin: i ? 5 / 8.2 + 'em 0 0' : 0, textIndent: indent && !latin ? '2em' : undefined }}>{p}</p>)}
    </Para>
  );
}

/** 勒口內文字體：字體與間距面板選了就用，否則照文衡版式用黑體。 */
const flapFont = (c: Ctx) => slotFace(c.ty?.fonts?.flap, 400)?.font ?? 'sans';
const flapStyle = (c: Ctx) => {
  const f = slotFace(c.ty?.fonts?.flap, 400);
  return f ? { ...f.style, fontWeight: f.weight } : undefined;
};

/** 前勒口：著作簡介、研究價值（強調色圓點）、讀者對象。 */
export function WhFlapF({ c, col }: { c: Ctx; col: WhColors }) {
  const t = c.t;
  const k = tones(c, col);
  const f = flapBox(c, c.g.Ff);
  const head = (field: string, text: string, gap: boolean): ReactNode => <Head field={field} text={text} color={k.main} accent={k.accent} {...LABEL} gap={gap ? GAP : 0} />;
  return (
    <ScaleCtx.Provider value={1}>
      <Flow x={f.x} y={f.top} w={f.w} h={f.bottom - f.top} size={f.size} min={f.size * 0.6} lh={f.lh} font={flapFont(c)} style={flapStyle(c)} color={k.body} align="justify" className="cm-wh">
        {t.intro.length > 0 && t.heads.intro && head('introHead', t.heads.intro, false)}
        {t.intro.length > 0 && <Paras field="intro" paras={t.intro} indent />}
        {t.values.length > 0 && t.heads.values && head('valuesHead', t.heads.values, true)}
        {t.values.length > 0 && <List field="values" items={t.values.map((v) => ({ b: v.title, text: v.text }))} k={k} bullet gap={7 / 8.2} />}
        {t.readers && t.heads.readers && head('readersHead', t.heads.readers, true)}
        {t.readers && <Paras field="readers" paras={[t.readers]} indent={false} />}
      </Flow>
    </ScaleCtx.Provider>
  );
}

/** 後勒口：作者簡介、出版機構，細線下方 QR Code 與說明、官方網站。 */
export function WhFlapB({ c, col }: { c: Ctx; col: WhColors }) {
  const t = c.t;
  const k = tones(c, col);
  const f = flapBox(c, c.g.F);
  const bottom = creditsShown(c) ? Math.min(f.bottom, creditsTop(c, c.g.F - 20) - 3) : f.bottom;
  const urlPt = 8.5 * PT;
  const urlH = t.publisherUrl ? urlPt * (25.4 / 72) * 1.6 : 0;
  const qrS = 52 * PX;
  const urlY = bottom - urlH;
  const qrY = urlY - (t.qr ? 9 * PX + qrS : 0);
  const ruleY = qrY - (t.qr ? 12 : 9) * PX;
  const hasFoot = !!(t.qr || t.publisherUrl);
  const head = (field: string, text: string, gap: boolean): ReactNode => <Head field={field} text={text} color={k.main} accent={k.accent} {...LABEL} gap={gap ? GAP : 0} />;
  return (
    <ScaleCtx.Provider value={1}>
      <Flow x={f.x} y={f.top} w={f.w} h={(hasFoot ? ruleY - 4 : bottom) - f.top} size={f.size} min={f.size * 0.6} lh={f.lh} font={flapFont(c)} style={flapStyle(c)} color={k.body} align="justify" className="cm-wh">
        {t.bios.length > 0 && t.heads.authors && head('biosHead', t.heads.authors, false)}
        {t.bios.length > 0 && <List field="bios" items={t.bios.map((b) => ({ b: b.name, text: b.bio }))} k={k} gap={8.6 / 8.2} />}
        {t.publisherIntro && t.heads.publisher && head('pressHead', t.heads.publisher, true)}
        {t.publisherIntro && <Paras field="publisherIntro" paras={[t.publisherIntro]} indent />}
      </Flow>
      {hasFoot && <B x={f.x} y={ruleY} w={f.w} h={PX} style={{ background: k.hair }} className="cm-wh-rule" />}
      {t.qr && <Qr url={t.qr.url} x={f.x} y={qrY} s={qrS} />}
      {t.qr?.caption && (
        <Txt field="qrCaption" x={f.x + qrS + 9 * PX} y={qrY} w={f.w - qrS - 9 * PX} h={qrS} size={7.5 * PT} font="sans" color={k.sub} lh={1.5} tracking={isLatinText(t.qr.caption) ? 0.02 : 0.16} style={{ display: 'flex', alignItems: 'flex-end' }}>{t.qr.caption}</Txt>
      )}
      {t.publisherUrl && <Txt field="url" x={f.x} y={urlY} w={f.w} size={urlPt} font="serif" color={k.main} tracking={0.04} lh={1.6}>{t.publisherUrl}</Txt>}
    </ScaleCtx.Provider>
  );
}
