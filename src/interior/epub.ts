/**
 * EPUB 3 電子書（流式版面）：一冊一個檔，章節、注釋、圖表、目錄、封面與書目資料。
 * 稿件處理與排版相同（交叉引用、引文與參考文獻、標點整理、圖表編號），
 * 但不分頁：頁下注改成章末注並互相連結，書末索引因為沒有頁碼而不收。
 * 以 JSZip（MIT）打包；建議再用 W3C EPUBCheck 驗證後上架。
 */
import { formalOutputErrors } from '../core/compliance';
import {onlineFontOutputErrors} from '../core/fontChecks';
import {epubFontPlan} from './epubFontPlan';
import { mathToMathML } from './math';
import { expectedEpubChapter, sourceNoteOrder, type EpubAuditChapter } from './epubAudit';
import { epubIsbnError, validateIsbn } from '../core/isbn';
import { linkedRights, linkedRightsErrors } from '../core/publishingRules';
import { colophonText, type ColophonText } from '../core/colophon';
import { colophonMasterClass, colophonMasterEpubCss } from '../core/colophonMasters';
import { justifyColophonText, colophonNoticeParagraphs } from '../core/colophonAlignment';
import { findImage } from '../core/interior';
import { bookLanguageOf, bookOf, creditLang, fullTitle } from '../core/project';
import { creditLines, displayName, rolesAt } from '../core/contributors';
import { LANGUAGES } from '../core/languages';
import { ROLES } from '../core/roles';
import type { Interior, InteriorLayout, Project } from '../core/types';
import { applyCitations } from './cite';
import { masterBodyWeight } from './masters';
import { epubThemeCss } from './design';
import { collectAnchors, fontStack, isEnglishLayout, isVertical, leadingOf, prepareChapter, resolveRefs } from './engine';
import { bookLanguage } from './language';
import { scriptTypography } from './scriptTypography';
import type { PreparedChapter } from './engine';
import type { LanguageTag } from '../core/languages';
import { openingImageOf } from './openingRule';
import { runsText, type Block } from './markdown';
import { blockHTML, esc, rightsCreditHTML, runsHTML, plateRecordHTML, mixedBoxHTML } from './render';
import type { RenderCtx } from './render';
import { chapterNumbers, volumeChapters } from './useTypeset';
import { paletteAccent } from './palettes';
import { PRESENTATION_LABELS, presentationActive, presentationBody, presentationFontAttrs, presentationFontFamilies, presentationLang } from './presentation';
import { jpegSize } from './epubAssets';
import type { EpubFontCollector, EpubFontBundle } from './epubFonts';
import { MASTER, pageTypeOf, renderLayout, resolveSlot, styleClasses } from './styles';
import { verticalEpubEditorialCss } from './styles/verticalEpub';

export interface EpubOptions {
  project: Project;
  interior: Interior;
  volume: number;
  /** 封面 JPEG（可省略） */
  cover?: Uint8Array;
  /** Browser font resources and license notices; optional for non-browser callers. */
  collectFonts?: EpubFontCollector;
  /**
   * Browser rasterizer for SVG and WebP images. Many reading systems show SVG
   * or WebP in <img> as a broken image (web readers serve archive entries
   * without a type, and Chromium sniffs PNG/JPEG but never SVG; WebP is not
   * core in EPUB 3.2). With it, those images are packaged as PNG. Without it
   * (headless tests), they are packaged as they are.
   */
  toPng?: (dataUrl: string) => Promise<Uint8Array>;
  /** 測試用：固定修改時間與識別碼 */
  now?: Date;
  uuid?: string;
}

export interface EpubResult {
  bytes: Uint8Array;
  chapters: number;
  images: number;
  notes: number;
  fontWarnings: string[];
  /** 可重排版本無法照紙本呈現的內容（例如頁面圖片） */
  layoutWarnings: string[];
  audit: EpubAuditChapter[];
}

interface Doc {
  region?: 'frontmatter' | 'bodymatter' | 'backmatter';
  file: string;
  id: string;
  title: string;
  html: string;
  /** 目錄：章名與二、三級標題 */
  toc: { level: number; text: string; href: string }[];
}

const FN = '\u0001';
const labelsFor = (lang: string) => {
  if (lang === 'zh-Hant') return { title: '書名頁', copyright: '版權頁', contents: '目錄', notes: '注釋', cover: '封面', start: '正文' };
  if (lang.startsWith('zh')) return { title: '书名页', copyright: '版权页', contents: '目录', notes: '注释', cover: '封面', start: '正文' };
  if (lang.startsWith('ja')) return { title: '扉', copyright: '奥付', contents: '目次', notes: '注', cover: '表紙', start: '本文' };
  if (lang.startsWith('ko')) return { title: '표제지', copyright: '판권', contents: '목차', notes: '주석', cover: '표지', start: '본문' };
  if (lang.startsWith('ar')) return { title: 'صفحة العنوان', copyright: 'حقوق النشر', contents: 'المحتويات', notes: 'ملاحظات', cover: 'الغلاف', start: 'النص' };
  return { title: 'Title Page', copyright: 'Copyright', contents: 'Contents', notes: 'Notes', cover: 'Cover', start: 'Start' };
};

export async function buildEpub(opt: EpubOptions): Promise<EpubResult> {
  const { project: p, volume } = opt;
  const book = bookOf(p, volume);
  const coverSize = opt.cover ? jpegSize(opt.cover) : null;
  if (opt.cover && !coverSize) throw new Error('EPUB 封面不是有效的 JPEG 圖片');
  const errors = [...new Set([...formalOutputErrors(p, 'epub', book.volumeIndex), ...onlineFontOutputErrors({...p,interior:opt.interior}), ...linkedRightsErrors(p.content.colophon, opt.interior, 'epub', book.volumeIndex, book.volumeId)])];
  const epubValue = p.volumes[book.volumeIndex]?.epubIsbn ?? '';
  const isbnError = epubIsbnError(p, book.volumeIndex);
  if (isbnError) errors.push(isbnError);
  if (errors.length) throw new Error(errors.join(' '));
  const epubIsbn = validateIsbn(epubValue);
  const source = opt.interior;
  const layout = renderLayout(source);
  const fontPlan=epubFontPlan(layout);
  const vertical = isVertical(layout);
  // 阿拉伯、波斯、希伯來文：整本書由右至左（段落基準方向、導覽、翻頁方向）
  const rtl = !vertical && scriptTypography(bookLanguage(layout)).dir === 'rtl';
  // 書籍內容語言（不是版權頁語言）
  const lang = layout.language ? LANGUAGES[layout.language].epub : isEnglishLayout(layout) ? 'en' : layout.script === 'tc' ? 'zh-Hant' : 'zh-Hans';
  const labels = labelsFor(lang);
  const en = isEnglishLayout(layout);
  const numbers = chapterNumbers(source, p.volumes.length, p.volumes.map((v) => v.id));
  const anchors = source.chapters.some((c) => c.md.includes('[@'))
    ? collectAnchors(p.volumes.flatMap((_, v) => volumeChapters(source, v)), numbers, layout, p.volumes.map((v) => v.id))
    : new Map<string, string>();
  const { interior } = await applyCitations(source, p.volumes.length, layout.script, new Set(anchors.keys()), volumeChapters);
  const rights = linkedRights(p.content.colophon, 'epub');
  const prepared: PreparedChapter[] = volumeChapters(interior, volume).map((ch) => {
    const md = resolveRefs(ch.md, anchors, [], false);
    return prepareChapter(md === ch.md ? ch : { ...ch, md }, numbers.get(ch.id) ?? 0, layout, interior.images, null, rights, { volumeId: p.volumes[volume]?.id });
  });

  // ---------- 圖片 ----------
  const files = new Map<string, { name: string; type: string; bytes: Uint8Array }>();
  /** SVG/WebP images whose PNG is made after all chapters are rendered. */
  const toRaster: { id: string; src: string }[] = [];
  const missingImages = new Set<string>();
  const imageFile = (src: string, byId = false): string | null => {
    const img = byId ? interior.images.find(i => i.id === src) : findImage(interior.images, src);
    if (!img) { missingImages.add(src); return null; }
    const hit = files.get(img.id);
    if (hit) return hit.name;
    const m = /^data:(image\/(png|jpeg|jpg|gif|webp|svg\+xml));base64,(.*)$/s.exec(img.src);
    if (!m) { missingImages.add(src); return null; }
    const raster = !!opt.toPng && (m[2] === 'svg+xml' || m[2] === 'webp');
    const ext = raster ? 'png' : m[2] === 'jpeg' || m[2] === 'jpg' ? 'jpg' : m[2] === 'svg+xml' ? 'svg' : m[2]!;
    const name = `images/img-${String(files.size + 1).padStart(3, '0')}.${ext}`;
    files.set(img.id, raster ? { name, type: 'image/png', bytes: new Uint8Array() } : { name, type: m[1]!.replace('jpg', 'jpeg'), bytes: base64(m[3]!) });
    if (raster) toRaster.push({ id: img.id, src: img.src });
    return name;
  };

  // ---------- 章節 ----------
  let noteTotal = 0;
  const docs: Doc[] = [];
  const audit: EpubAuditChapter[] = [];
  prepared.forEach((c, k) => {
    const file = `text/ch${String(k + 1).padStart(3, '0')}.xhtml`;
    const scope = { chapterId: c.id, volumeId: p.volumes[volume]?.id, pageType: pageTypeOf(c.kind, c.specialRole === 'appendix') };
    const editorialClasses = styleClasses({ paragraph: resolveSlot(source, 'paragraph', scope), character: resolveSlot(source, 'character', scope), object: resolveSlot(source, 'object', scope) }, source.styles);
    const chapterSlot = resolveSlot(source, 'chapter', scope);
    // Horizontal print openings with legacy equivalents omit the CSS class in
    // PreparedChapter; the reflow renderer still needs their resolved identity.
    const ordinary = !c.part && (c.kind === 'body' && !c.specialRole || layout.chapterStyle?.matter);
    const legacyHead = !vertical && ordinary && chapterSlot.preset !== MASTER ? 'es-ch ' + styleClasses({ chapter: chapterSlot }, source.styles).replace('es-chapter-', 'es-') : '';
    const headClass = c.es?.head || legacyHead;
    const order = sourceNoteOrder(c);
    const label = (id: string) => {
      if (!order.includes(id)) order.push(id);
      return `${FN}${id}${FN}`;
    };
    const ctx: RenderCtx = { images: interior.images, script: layout.script, en, label, vertical, deco: { paren: false, space: layout.autospace }, ...(c.es ? { headCls: { 2: c.es.section, 3: c.es.subhead, 4: c.es.subhead } } : {}) };
    const toc: Doc['toc'] = [{ level: 1, text: c.sourceTitle ? runsText(c.sourceTitle) : [c.label, c.title].filter(Boolean).join(en ? ' ' : '　'), href: file }];
    const titleRuns = c.sourceTitle ?? c.titleRuns;
    const titleHtml = titleRuns.length ? runsHTML(titleRuns, label, vertical) : esc(c.title);
    // Reserve authored anchors before allocating generated heading IDs, including
    // anchors on later headings and other block types in this XHTML document.
    const usedIds = new Set(c.blocks.flatMap((b) => 'id' in b && b.id ? [b.id] : []));
    if (c.titleId) usedIds.add(c.titleId);
    let h = 0;
    const nextHeadingId = () => {
      let id: string;
      do { id = `h${++h}`; } while (usedIds.has(id));
      usedIds.add(id);
      return id;
    };
    const body = c.blocks.map((b) => {
      if (b.type === 'heading') {
        const id = b.id || nextHeadingId();
        // Let the shared renderer emit the ID exactly once.
        const html = blockHTML({ ...b, id }, ctx);
        if (b.level <= 3) toc.push({ level: b.level, text: `${b.num ? `${b.num.replace(/[、.]$/, '')} ` : ''}${plain(b)}`, href: `${file}#${encodeURIComponent(id)}` });
        return html;
      }
      if (b.type === 'figure') return mixedBoxHTML(b,plateRecordHTML(b,ctx,figureHTML(b,ctx,imageFile)));
      if (b.type === 'pagebreak') return '';
      const html = blockHTML(b, ctx);
      // The print renderer tracks equation anchors outside its HTML fragments.
      return b.type === 'math' && b.id ? html.replace(/<div class="ip-math(?=[" ])/, '<div id="' + esc(b.id) + '" class="ip-math') : html;
    }).join('\n');
    // 注釋：依第一次出現的順序編號，放在章末，雙向連結
    const noteNo = new Map(order.map((id, i) => [id, i + 1]));
    const notes = order.map((id) => {
      const runs = c.notes.get(id) ?? [];
      const n = noteNo.get(id)!;
      return `<aside epub:type="footnote" role="doc-footnote" id="fn-${n}"><p><a href="#fnref-${n}" role="doc-backlink">${n}</a>\u2002${blockHTML({ type: 'para', runs }, ctx).replace(/^<p[^>]*>|<\/p>$/g, '')}</p></aside>`;
    });
    noteTotal += notes.length;
    audit.push(expectedEpubChapter(c, 'OEBPS/' + file));
    const seen = new Set<number>();
    const link = (s: string) => s.replace(new RegExp(`<sup class="ip-fnref">${FN}([^${FN}]+)${FN}</sup>`, 'g'), (_, id: string) => {
      const n = noteNo.get(id) ?? 0;
      const first = !seen.has(n);
      seen.add(n);
      return `<a epub:type="noteref" role="doc-noteref" href="#fn-${n}"${first ? ` id="fnref-${n}"` : ''}><sup>${n}</sup></a>`;
    });
    // 章首圖：直排章首圖、橫排通用章首樣式的圖、母版章首的自訂插畫，都跟紙本一樣放進章首
    const opening = openingImageOf(layout, { kind: c.kind, part: c.part, specialRole: c.specialRole, art: c.artImage, verticalImage: vertical ? c.es?.verticalImage : undefined, chapterStyle: c.es?.chapterStyle }, (id) => interior.images.some((i) => i.id === id));
    // 章首圖遺失時紙本只留警告、不留缺圖框，電子書也一樣略過
    const openingFile = opening && interior.images.some((i) => i.id === opening.id) ? imageFile(opening.id, true) : null;
    const openingPic = openingFile ? `<figure class="${vertical ? 'vimage-flow' : 'opening-art'}"><img src="../${esc(openingFile)}" alt=""/></figure>` : '';
    const imageAfter = opening?.after === true;
    const head = `<header class="ch-head${c.specialRole ? ' matter-'+c.specialRole : ''}${headClass ? ' ' + esc(headClass) : ''}"${c.titleId ? ` id="${esc(c.titleId)}"` : ''}>${c.label && !c.sourceTitle ? `<p class="ch-num">${esc(c.label)}</p>` : ''}<h1>${titleHtml}</h1>${rightsCreditHTML(c.credits)}</header>`;
    const region = c.kind === 'front' ? 'frontmatter' : c.kind === 'back' ? 'backmatter' : 'bodymatter';
    // EPUB 3 結構語意只用規範裡有的詞；出版說明、整理說明等沒有對應詞的不加
    const EPUB_SEMANTIC: Partial<Record<string, string>> = { acknowledgements: 'acknowledgments', preface: 'preface', foreword: 'foreword', introduction: 'introduction', conclusion: 'conclusion', afterword: 'afterword', dedication: 'dedication', bibliography: 'bibliography', appendix: 'appendix', index: 'index', notes: 'notes', glossary: 'glossary', epigraph: 'epigraph', errata: 'errata', 'part-intro': 'part-intro', 'editor-afterword': 'afterword' };
    const semantic = c.specialRole ? EPUB_SEMANTIC[c.specialRole] ?? '' : '';
    const sec = region+(semantic?' '+semantic:c.kind==='body'?' chapter':'');
    const role = c.specialRole === 'bibliography' ? ' role="doc-bibliography"' : sec.includes('chapter') ? ' role="doc-chapter"' : '';
    const html = `<section epub:type="${sec}"${role} class="chapter-flow${editorialClasses ? ` ${esc(editorialClasses)}` : ''}${fontPlan.rules.length?' psg-epub-content':''}">${imageAfter ? '' : openingPic}${link(head)}${imageAfter ? openingPic : ''}\n${link(body)}${notes.length ? `\n<section class="notes" epub:type="footnotes" role="doc-endnotes"><h2 class="notes-title">${labels.notes}</h2>\n${link(notes.join('\n'))}</section>` : ''}</section>`;
    docs.push({ file, id: `ch${k + 1}`, title: c.title || c.label, region, html: xhtmlFix(mathToMathML(html), rtl, layout.origPages === true), toc });
  });
  if (missingImages.size) throw new Error('EPUB 圖片遺失或格式無法識別：' + [...missingImages].join('、'));
  for (const { id, src } of toRaster) {
    const file = files.get(id)!;
    try { file.bytes = await opt.toPng!(src); }
    catch (error) { throw new Error('EPUB 圖片轉換 PNG 失敗：' + (interior.images.find((i) => i.id === id)?.name ?? id), { cause: error }); }
  }

  // ---------- 書名頁與版權頁 ----------
  const title = fullTitle(p.content) || p.name;
  const fullName = book.volumeLabel ? `${title}${en ? ' ' : '．'}${book.volumeLabel}` : title;
  const creditLanguage = creditLang(p.content, bookLanguageOf(p), 'titlePage');
  const titleCredits = creditLines(p.content.contributors, { placement: 'titlePage', lang: creditLanguage, volumeId: book.volumeId, settings: p.content.credits });
  const titleDoc: Doc = {
    file: 'text/title.xhtml', id: 'titlepage', title: fullName, toc: [],
    html: `<section epub:type="titlepage" class="titlepage"><h1 class="tp-title">${esc(title)}</h1>${p.content.subtitle ? `<p class="tp-sub">${esc(p.content.subtitle)}</p>` : ''}${book.volumeLabel ? `<p class="tp-vol">${esc(book.volumeLabel)}</p>` : ''}${titleCredits.map((l) => `<p class="tp-author"${l.dir === 'rtl' ? ' dir="rtl"' : ''}>${esc(l.text)}</p>`).join('')}<p class="tp-press">${esc(p.content.publisherZh)}</p></section>`,
  };
  const col = colophonText(p, volume, 'epub');
  const colSection = (part: ColophonText) => {
    const prose = (value: string, kind: 'rights' | 'catalog' | 'value', fieldKey?: string) => justifyColophonText(value,kind,p.content.colophon.layout.alignment,fieldKey) ? ' class="cp-prose"' : '';
    const sections = {
      catalog: part.cip.length ? `<div class="colophon-catalog">${part.cip.map((line,i)=>`<p${i===0?' class="cp-cip-head"':prose(line,'catalog')}>${esc(line)}</p>`).join('')}</div>` : '',
      rows: part.rows.length ? `<table>${part.rows.map(([k,v],i)=>`<tr><th scope="row">${esc(k)}</th><td${prose(v,'value',part.keys?.[i])}>${esc(v)}</td></tr>`).join('')}</table>` : '',
      rights: part.notice.trim() ? `<div class="colophon-rights">${colophonNoticeParagraphs(part.notice).map(l=>`<p${prose(l,'rights')}>${esc(l).replace(/\r?\n/g,'<br/>')}</p>`).join('')}</div>` : '',
    };
    return `<div xml:lang="${part.lang}" lang="${part.lang}" dir="${part.dir}">${(part.sectionOrder ?? ['catalog','rows','rights']).map(k=>sections[k]).join('')}</div>`;
  };
  const colDoc: Doc = {
    file: 'text/colophon.xhtml', id: 'colophon', title: labels.copyright, toc: [],
    html: `<section epub:type="copyright-page" class="colophon${colophonMasterClass(p.content.colophon.layout.master)}">${colSection(col)}${col.second ? colSection(col.second) : ''}</section>`,
  };
  const coverDoc: Doc | null = opt.cover ? { file: 'text/cover.xhtml', id: 'cover', title: fullName, toc: [], html: `<section epub:type="cover" class="cover"><img src="../images/cover.jpg" alt="${esc(fullName)}"/></section>` } : null;

  // 贈書頁：只收印好的贈言（手寫格線在電子書沒有用）；位置與紙本相同
  const gift = presentationActive(interior.front.presentation, 'epub') ? interior.front.presentation : undefined;
  const giftLang = presentationLang(layout);
  const giftDoc: Doc | null = gift ? {
    file: 'text/presentation.xhtml', id: 'presentation', title: PRESENTATION_LABELS[giftLang].name, toc: [],
    html: `<section class="presentation ip-pr-${giftLang}${presentationFontFamilies(gift, giftLang).length ? ' ip-inline-format' : ''}"${presentationFontAttrs(gift, giftLang)}>${presentationBody(gift, giftLang, esc, 'epub')}</section>`,
  } : null;
  const giftFirst = giftDoc && gift?.place !== 'after-title' ? [giftDoc] : [];
  const giftAfter = giftDoc && gift?.place === 'after-title' ? [giftDoc] : [];
  const front = [...(coverDoc ? [coverDoc] : []), ...giftFirst, titleDoc, colDoc, ...giftAfter];
  const all = [...front, ...docs];
  const tocItems = [
    { level: 1, text: labels.title, href: titleDoc.file },
    { level: 1, text: colDoc.title, href: colDoc.file },
    ...docs.flatMap((d) => d.toc),
  ];
  const navDoc = navXhtml(tocItems, lang, interior.front.tocTitle.trim() || labels.contents, all, vertical, rtl);
  const styled=fontPlan.rules.length?[...all.filter(d=>d.id!=='cover').map(d=>page(d.title,d.html,lang,vertical,rtl)),navDoc]:[...docs.map(d=>d.html), ...(giftDoc ? [giftDoc.html] : [])];
  if(fontPlan.rules.length&&!opt.collectFonts)throw Error('EPUB 固定字體需要可驗證的本機資源收集器');
  const hasInlineFonts = styled.some(html => html.includes('ip-inline-format') && html.includes('font-family:'));
  const fonts: EpubFontBundle = opt.collectFonts && styled.length ? await opt.collectFonts(styled, { ...fontPlan, body: fontStack(layout.bodyFont, layout), heading: fontStack(layout.headFont, layout) }) : {assets:[],licenses:[],warnings:hasInlineFonts ? ['局部 EPUB 字體未內嵌；閱讀器將使用可用字體。'] : []};

  // ---------- 書目資料 ----------
  const uuid = opt.uuid ?? (globalThis.crypto?.randomUUID?.() ?? `${p.id}-${volume}`);
  const modified = (opt.now ?? new Date()).toISOString().replace(/\.\d+Z$/, 'Z');
  const identifier = epubIsbn.status === 'valid' ? 'urn:isbn:' + epubIsbn.digits : 'urn:uuid:' + uuid;
  const meta = [
    `<dc:identifier id="uid">${esc(identifier)}</dc:identifier>`,
    `<dc:title>${esc(fullName)}</dc:title>`,
    `<dc:language>${lang}</dc:language>`,
    ...epubBookMetadata(p, volume, layout.language ?? creditLanguage),
    `<meta property="dcterms:modified">${modified}</meta>`,
    opt.cover ? '<meta name="cover" content="cover-image"/>' : '',
    '<meta property="schema:accessMode">textual</meta>',
    files.size ? '<meta property="schema:accessMode">visual</meta>' : '',
    '<meta property="schema:accessibilityFeature">tableOfContents</meta>',
    '<meta property="rendition:layout">reflowable</meta>',
  ].filter(Boolean);
  const manifest = [
    '<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>',
    '<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>',
    '<item id="css" href="style.css" media-type="text/css"/>',
    opt.cover ? '<item id="cover-css" href="cover.css" media-type="text/css"/>' : '',
    opt.cover ? '<item id="cover-image" href="images/cover.jpg" media-type="image/jpeg" properties="cover-image"/>' : '',
    ...all.map((d) => {
      const properties = [d.html.includes('<math') ? 'mathml' : '',d.html.includes('<svg') ? 'svg' : ''].filter(Boolean).join(' ');
      return `<item id="${d.id}" href="${d.file}" media-type="application/xhtml+xml"${properties ? ' properties="'+properties+'"' : ''}/>`;
    }),
    ...[...files.values()].map((f, i) => `<item id="img${i + 1}" href="${f.name}" media-type="${f.type}"/>`),
    ...fonts.assets.map((f,i) => `<item id="inline-font${i + 1}" href="${esc(f.name)}" media-type="font/woff2"/>`),
  ].filter(Boolean);
  const spine = [...front, { id: 'nav' }, ...docs].map((d) =>
    `<itemref idref="${d.id}"${d.id === 'cover' ? ' properties="rendition:layout-pre-paginated rendition:page-spread-center"' : ''}/>`);
  const opf = `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="uid" xml:lang="${lang}" dir="${rtl ? 'rtl' : 'ltr'}">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
${meta.join('\n')}
</metadata>
<manifest>
${manifest.join('\n')}
</manifest>
<spine toc="ncx"${vertical || rtl ? ' page-progression-direction="rtl"' : ''}>
${spine.join('\n')}
</spine>
</package>`;

  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  zip.file('mimetype', 'application/epub+zip', { compression: 'STORE' });
  zip.file('META-INF/container.xml', '<?xml version="1.0" encoding="UTF-8"?>\n<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>');
  zip.file('OEBPS/content.opf', opf);
  zip.file('OEBPS/nav.xhtml', navDoc);
  zip.file('OEBPS/toc.ncx', ncx(tocItems, identifier, fullName));
  zip.file('OEBPS/style.css', epubCss(vertical, masterBodyWeight(layout)) + epubThemeCss(layout.template, paletteAccent(layout)) + verticalEpubEditorialCss(paletteAccent(layout), vertical) + epubManuscriptCss(layout) + colophonMasterEpubCss(p.content.colophon.layout.master, p.content.colophon.layout.rules, p.content.colophon.layout.alignment) + '\n' + fontPlan.css + '\n' + fonts.assets.map(f => f.css).join('\n'));
  if (opt.cover) zip.file('OEBPS/images/cover.jpg', opt.cover);
  if (coverSize) zip.file('OEBPS/cover.css', coverCss());
  for (const d of all) zip.file(`OEBPS/${d.file}`, d.id === 'cover' && coverSize ? coverPage(d.title, d.html, lang, coverSize) : page(d.title, d.html, lang, vertical, rtl));
  for (const f of files.values()) zip.file(`OEBPS/${f.name}`, f.bytes);
  for (const f of fonts.assets) zip.file(`OEBPS/${f.name}`, f.bytes);
  for (const license of fonts.licenses) zip.file(`META-INF/psg-font-licenses/${license.name}`, license.text);
  const bytes = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE', compressionOptions: { level: 9 }, mimeType: 'application/epub+zip' });
  // 頁面圖片是放在紙本固定頁面位置的版面圖，可重排版本沒有頁面可放
  const pageImages = (source.overlays ?? []).filter((o) => !o.hidden && source.images.some((i) => i.id === o.imageId)).length;
  const layoutWarnings = pageImages ? [`有 ${pageImages} 張頁面圖片依紙本頁面位置擺放，可重排 EPUB 不收錄；要保留請把圖片改成正文引用（![說明](檔名)）。`] : [];
  return { bytes, chapters: docs.length, images: files.size, notes: noteTotal, fontWarnings: fonts.warnings, layoutWarnings, audit };
}

/** EPUB 書目元數據（創作者與角色、出版者、來源書號、日期、簡介、主題詞）。 */
export function epubBookMetadata(p: Project, volume: number, metaLang: LanguageTag): string[] {
  const book = bookOf(p, volume);
  // EPUB 元數據：主要創作者用 dc:creator，其他貢獻者用 dc:contributor，各附 MARC relator 角色
  const epubPeople = p.content.contributors
    .map((c) => ({ c, roles: rolesAt(c, 'epub') }))
    .filter((x) => x.roles.length && displayName(x.c, metaLang) && (!x.c.volumes?.length || !book.volumeId || x.c.volumes.includes(book.volumeId)));
  const peopleMeta = epubPeople.flatMap(({ c, roles }, i) => {
    const creator = roles.some((r) => r.role !== 'custom' && ROLES[r.role].creator);
    const tag = creator ? 'dc:creator' : 'dc:contributor';
    const id = (creator ? 'au' : 'ctb') + i;
    const marcs = [...new Set(roles.map((r) => (r.role === 'custom' ? 'ctb' : ROLES[r.role].marc)))];
    const fileAs = c.romanized?.trim();
    return [
      `<${tag} id="${id}">${esc(displayName(c, metaLang))}</${tag}>`,
      ...marcs.map((m) => `<meta refines="#${id}" property="role" scheme="marc:relators">${m}</meta>`),
      fileAs ? `<meta refines="#${id}" property="file-as">${esc(fileAs)}</meta>` : '',
      `<meta refines="#${id}" property="display-seq">${i + 1}</meta>`,
    ].filter(Boolean);
  });
  const isbn = book.isbn.replace(/[^0-9Xx]/g, '');
  const subjects = p.content.keywords.filter((s) => s.trim());
  const description = p.content.abstract.filter((s) => s.trim()).join('\n');
  return [
    ...peopleMeta,
    p.content.publisherZh.trim() ? `<dc:publisher>${esc(p.content.publisherZh)}</dc:publisher>` : '',
    // 印刷版書號只作為來源記錄；電子書應另申請書號
    isbn.length === 13 || isbn.length === 10 ? `<dc:source>urn:isbn:${isbn}</dc:source>` : '',
    p.content.colophon.date ? `<dc:date>${esc(isoDate(p.content.colophon.date))}</dc:date>` : '',
    description ? `<dc:description>${esc(description)}</dc:description>` : '',
    ...subjects.map((s) => `<dc:subject>${esc(s)}</dc:subject>`),
  ].filter(Boolean);
}

const plain = (b: Extract<Block, { type: 'heading' }>) => b.runs.filter((r) => !r.fn && !r.ix).map((r) => r.t).join('');

function figureHTML(b: Extract<Block, { type: 'figure' }>, ctx: RenderCtx, file: (src: string) => string | null): string {
  const src = file(b.src);
  const cap = b.caption.length || b.label || b.credits?.length
    ? `<figcaption>${b.label && !b.captionHasOwn ? `<span class="cl">${esc(b.label)}</span>` : ''}${blockHTML({ type: 'para', runs: b.caption }, ctx).replace(/^<p[^>]*>|<\/p>$/g, '')}${rightsCreditHTML(b.credits)}</figcaption>`
    : '';
  // A plate record already owns the figure anchor on its outer section.
  const anchor = b.id && !b.record ? ` id="${esc(b.id)}"` : '';
  if (!src) return `<figure class="fig missing"${anchor}><p>[${esc(b.src)}]</p>${cap}</figure>`;
  const w = b.width ?? (b.wrap ? 45 : 100);
  return `<figure class="fig"${anchor}><img src="../${src}" alt="${esc(b.alt ?? '')}" style="width:${w}%"/>${cap}</figure>`;
}

/** 排版用的 HTML 片段轉成 XHTML：空元素自我結束、拿掉索引標記與只給分頁用的樣式。 */
export function xhtmlFix(html: string, rtl = false, showOriginalPages = false): string {
  const fixed = html
    .replace(/<span class="ip-ix" data-ix="[^"]*"><\/span>/g, '')
    .replace(/<span class="ip-origp">([^<]*)<\/span>/g, (_, value: string) => showOriginalPages ? `<span class="ip-origp">〔原${value}〕</span>` : '')
    .replace(/<br>/g, '<br/>')
    .replace(/<img([^>]*?)(?<!\/)>/g, '<img$1/>')
    .replace(/ style="--depth:(\d+)"/g, ' style="margin-inline-start:$1em"')
    .replace(/<p class="ip-rule" aria-hidden="true"><span><\/span><\/p>/g, '<hr class="rule"/>');
  if (!rtl) return fixed;
  // EPUB forbids CSS direction/unicode-bidi; use HTML's direction attribute
  // for the LTR fragments embedded in a right-to-left paragraph.
  return fixed.replace(/<(div|span|code|pre)\b([^>]*)>/g, (opening, tag: string, attrs: string) => {
    if (/\bdir\s*=/.test(attrs)) return opening;
    if (tag === 'code' || tag === 'pre' || /class="[^"]*\b(?:ip-math|ip-mi|ip-url)\b/.test(attrs)) {
      return `<${tag} dir="ltr"${attrs}>`;
    }
    return opening;
  });
}

function page(title: string, body: string, lang: string, vertical: boolean, rtl = false): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${lang}" lang="${lang}"${vertical ? ' class="vrtl"' : ''}${rtl ? ' dir="rtl"' : ''}>
<head><meta charset="UTF-8"/><title>${esc(title)}</title><link rel="stylesheet" type="text/css" href="../style.css"/></head>
<body>
${body}
</body>
</html>`;
}

function navXhtml(items: { level: number; text: string; href: string }[], lang: string, heading: string, docs: Doc[], vertical: boolean, rtl = false): string {
  const labels = labelsFor(lang);
  // 巢狀清單：一級為章，其下二、三級標題
  let html = '<ol>';
  let depth = 1;
  items.forEach((it, i) => {
    const level = Math.min(it.level, depth + 1);
    if (i > 0) {
      if (level > depth) html += '<ol>';
      else {
        html += '</li>';
        for (; depth > level; depth--) html += '</ol></li>';
      }
    }
    depth = level;
    html += `<li><a href="${it.href}">${esc(it.text)}</a>`;
  });
  if (items.length) {
    html += '</li>';
    for (; depth > 1; depth--) html += '</ol></li>';
  }
  html += '</ol>';
  const firstBody=docs.find(d=>d.region==='bodymatter');
  const landmarks = [
    docs.find((d) => d.id === 'cover') ? `<li><a epub:type="cover" href="text/cover.xhtml">${labels.cover}</a></li>` : '',
    `<li><a epub:type="titlepage" href="text/title.xhtml">${labels.title}</a></li>`,
    `<li><a epub:type="toc" href="nav.xhtml">${labels.contents}</a></li>`,
    firstBody ? `<li><a epub:type="bodymatter" href="${esc(firstBody.file)}">${labels.start}</a></li>` : '',
  ].join('');
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${lang}" lang="${lang}"${vertical ? ' class="vrtl"' : ''}${rtl ? ' dir="rtl"' : ''}>
<head><meta charset="UTF-8"/><title>${esc(heading)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head>
<body>
<nav epub:type="toc" id="toc" role="doc-toc"><h1>${esc(heading)}</h1>${html}</nav>
<nav epub:type="landmarks" hidden="hidden"><ol>${landmarks}</ol></nav>
</body>
</html>`;
}

function ncx(items: { level: number; text: string; href: string }[], identifier: string, title: string): string {
  const points = items.filter((i) => i.level === 1).map((it, i) => `<navPoint id="np${i + 1}" playOrder="${i + 1}"><navLabel><text>${esc(it.text)}</text></navLabel><content src="${it.href}"/></navPoint>`);
  return `<?xml version="1.0" encoding="UTF-8"?>
<ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head><meta name="dtb:uid" content="${esc(identifier)}"/></head><docTitle><text>${esc(title)}</text></docTitle><navMap>${points.join('')}</navMap></ncx>`;
}

function coverPage(title: string, body: string, lang: string, size: { width: number; height: number }): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" xml:lang="${lang}" lang="${lang}">
<head><meta charset="UTF-8"/><meta name="viewport" content="width=${size.width},height=${size.height}"/><title>${esc(title)}</title><link rel="stylesheet" type="text/css" href="../cover.css"/></head>
<body>${body}</body>
</html>`;
}

function coverCss(): string {
  return `@charset "UTF-8";
html, body { margin: 0; padding: 0; width: 100%; height: 100%; }
body, .cover { display: flex; align-items: center; justify-content: center; }
.cover { width: 100%; height: 100%; margin: 0; padding: 0; }
.cover img { display: block; max-width: 100%; max-height: 100%; width: auto; height: auto; }
`;
}


/** Flow-safe projection of the resolved manuscript settings. Relative body size
 * remains adjustable in readers; page geometry and print-only layout stay out. */
export function epubManuscriptCss(layout: InteriorLayout): string {
  const stack = (role: InteriorLayout['bodyFont']) => [
    ...fontStack(role, layout).map(f => JSON.stringify(f)),
    role === 'sans' ? 'sans-serif' : 'serif',
  ].join(', ');
  const size = Number.isFinite(layout.fontSize) && layout.fontSize > 0 ? layout.fontSize : 12;
  const leading = leadingOf(layout);
  const lh = Number.isFinite(leading) && leading > 0 ? leading : 1.6;
  const en = isEnglishLayout(layout);
  const indent = layout.indent ? (en ? '1.5em' : '2em') : '0';
  return `
.chapter-flow { font-family: ${stack(layout.bodyFont)}; font-size: ${Number((size / 12 * 100).toFixed(3))}%; line-height: ${lh}; }
.chapter-flow :is(h1, .ip-h, .ch-num) { font-family: ${stack(layout.headFont)}; }
.chapter-flow :is(h1, .ip-h, .ch-num, .ip-p, .ip-ht, figcaption, th, td, dt, dd, .ip-parallel-text, .notes p) { white-space: pre-wrap; white-space: break-spaces; }
.chapter-flow .ip-p { text-indent: ${indent}; text-align: ${layout.justify ? 'justify' : 'start'}; }
.chapter-flow .ip-p:not(.ip-quote,.ip-epigraph,.ip-box,.ip-ref,.ip-endnote) { margin: 0; }
.chapter-flow .ip-p:is(.ip-authored-indent, .ip-blank, .ip-li, .ip-endnote, .ip-center, .ip-right, .ip-epigraph, .ip-box.is-box-first) { text-indent: 0; }
.chapter-flow .ip-p.ip-blank { min-block-size: 1em; }
.chapter-flow .ip-p.ip-center { text-align: center; }
.chapter-flow .ip-p.ip-right { text-align: right; }
.chapter-flow .ip-p.ip-ref:not(.ip-authored-indent) { text-indent: -2em; }
.chapter-flow .ip-p.ip-ref.ip-authored-indent { margin-inline-start: 0; }
.chapter-flow .ip-p.ip-epigraph { text-align: start; }
${en ? '.chapter-flow .ip-p.ip-box { text-indent: 0; }' : ''}
.chapter-flow .ch-num, .chapter-flow .notes p { text-indent: 0; }
.chapter-flow .ip-origp { font-size: .72em; margin-inline: .15em; white-space: nowrap; }
.chapter-flow .ip-url { overflow-wrap: anywhere; }
${scriptTypography(bookLanguage(layout)).family === 'western' && layout.indent ? '.chapter-flow .ch-head + .ip-p:not(.ip-box,.ip-li,.ip-ref), .chapter-flow :is(.ip-h,.ip-tbl,.fig,.ip-math,.ip-quote,.ip-epigraph,.ip-box,.rule) + .ip-p:not(.ip-box,.ip-li,.ip-ref,.ip-quote) { text-indent: 0; }' : ''}
${layout.chapterTitleSize && Number.isFinite(layout.chapterTitleSize) ? '.chapter-flow .ch-head:is(.ch-head,.es-ch,.es-part,.es-fm) h1 { font-size: ' + Number((layout.chapterTitleSize / size).toFixed(3)) + 'em; }' : ''}
${layout.chapterLabelSize && Number.isFinite(layout.chapterLabelSize) ? '.chapter-flow .ch-head:is(.ch-head,.es-ch,.es-part,.es-fm) .ch-num { font-size: ' + Number((layout.chapterLabelSize / size).toFixed(3)) + 'em; }' : ''}
`;
}

function epubCss(vertical: boolean, bodyWeight: 300 | 400): string {
  return `@charset "UTF-8";
@namespace epub "http://www.idpf.org/2007/ops";
html { ${vertical ? '-epub-writing-mode: vertical-rl; writing-mode: vertical-rl; -webkit-writing-mode: vertical-rl;' : ''} }
body { margin: 0 4%; font-family: serif; ${bodyWeight === 300 ? 'font-weight: 300; ' : ''}}
h1 { font-size: 1.5em; line-height: 1.4; margin: 2em 0 1.5em; text-align: center; font-weight: bold; }
.ch-head { margin-bottom: 2em; }
.ch-num { text-align: center; margin: 2em 0 0; letter-spacing: .2em; color: #555; }
.ch-head h1 { margin-top: .5em; }
.ch-head:is(.matter-preface,.matter-foreword,.matter-afterword,.matter-dedication) { text-align: center; }
.ch-head:is(.matter-introduction,.matter-conclusion) { border-bottom: 1px solid #888; }
h3 { font-size: 1.25em; margin: 1.6em 0 .8em; }
h4 { font-size: 1.1em; margin: 1.4em 0 .6em; }
h5 { font-size: 1em; margin: 1.2em 0 .4em; }
.ip-hn { margin-inline-end: .5em; }
.ip-hn.has-authored-gap, .ip-box-l.has-authored-gap { margin-inline-end: 0; }
p { margin: 0 0 .6em; }
:where(html[lang^="zh"], html[lang^="ja"]) p { margin: 0; text-indent: 2em; }
:is(.ip-p, .ip-h, .ip-ht, figcaption, th, td, .ip-tcap, .ip-parallel-text, aside[epub|type~="footnote"] p) { white-space: pre-wrap; white-space: break-spaces; }
.ip-auto-gap { display: inline-block; inline-size: 0.1667em; }
.ip-p.ip-authored-indent { text-indent: 0; }
.ip-quote { margin: .8em 2em; text-indent: 0; }
.ip-wari { display: inline-block; font-size: .5em; line-height: 1.1; vertical-align: middle; text-indent: 0; }
.ip-wari-r { display: block; }
.ip-ruby { position: relative; display: inline; }
.ip-rt { position: absolute; inset-block-start: -1.1em; inset-inline: -4em; font-size: 0.5em; line-height: 1; text-align: center; text-indent: 0; white-space: nowrap; letter-spacing: 0; font-weight: normal; font-style: normal; pointer-events: none; }
.ip-wari.is-long { display: inline; font-size: .75em; line-height: inherit; }
.ip-epigraph { margin: 1em 4em; text-indent: 0; font-style: normal; }
.ip-center { text-align: center; text-indent: 0; }
.ip-right { text-align: right; text-indent: 0; }
.ip-parallel-side { margin-block: .7em; }
.ip-parallel-label { font-size: .85em; font-weight: bold; text-indent: 0; }
.ip-parallel-text { text-indent: 0; }
.ip-box { padding: 0 .8em; }
.ip-box.is-box-first { margin-top: .8em; padding-top: .4em; text-indent: 0; }
.ip-box.is-box-last { margin-bottom: .8em; padding-bottom: .4em; }
.ip-box-l, .ip-box-t { font-weight: bold; margin-inline-end: .6em; }
.ip-box-t::before { content: "（"; } .ip-box-t::after { content: "）"; }
.ip-box-definition, .ip-box-case, .ip-box-policy-brief { background: #f4f4f2; }
.ip-box-legal-provision, .ip-box-judgment, .ip-box-apparatus { border-inline-start: 1px solid #555; }
.ip-box-historical-source { font-family: serif; padding-inline: 1.4em; }
.ip-box-apparatus { font-size: .88em; }
.ip-box-formula { border-inline: 1px solid #8a6a3a; padding-inline: 1em; }
.ip-box-formula.is-box-first { border-top: 1px solid #8a6a3a; border-radius: 6px 6px 0 0; }
.ip-box-formula.is-box-last { border-bottom: 1px solid #8a6a3a; border-radius: 0 0 6px 6px; }
.ip-herb { display: inline-block; min-width: 24%; }
.ip-box-learning-objective { border-inline: 1px solid #555; }
.ip-box-learning-objective.is-box-first, .ip-box-catalogue-entry.is-box-first { border-top: 1px solid #555; }
.ip-box-learning-objective.is-box-last { border-bottom: 1px solid #555; }
.ip-box-theorem, .ip-box-proposition, .ip-box-hypothesis { border-inline-start: 2px solid #555; }
.ip-box-proof.is-box-last::after { content: "∎"; margin-inline-start: .5em; }
.ip-box-editor, .ip-box-note, .ip-box-source { font-size: .92em; }
.ip-box-exercise, .ip-box-summary { border-inline: 1px solid #555; }
.ip-box-exercise.is-box-first, .ip-box-summary.is-box-first { border-top: 1px solid #555; }
.ip-box-exercise.is-box-last, .ip-box-summary.is-box-last { border-bottom: 1px solid #555; }
.ip-li { text-indent: 0; margin-inline-start: 2em; }
.ip-mk { display: inline-block; min-width: 1.6em; margin-inline-start: -1.6em; }
.ip-ref, .ip-endnote { text-indent: -2em; margin-inline-start: 2em; margin-bottom: .3em; }
.ip-ref.ip-authored-indent { text-indent: 0; margin-inline-start: 0; }
.ip-pa { }
figure.fig { margin: 1.2em 0; text-align: center; page-break-inside: avoid; break-inside: avoid; }
figure.fig img { max-width: 100%; height: auto; }
figure.opening-art { margin: 0 0 1.2em; margin-block: 0 1.2em; text-align: center; page-break-inside: avoid; break-inside: avoid; }
figure.opening-art img { max-width: 100%; max-height: 60vh; height: auto; object-fit: contain; }
.vrtl figure.fig img { max-width: 100%; max-height: 75vh; object-fit: contain; }
.ip-plate { margin-block: 1em; }
.ip-plate-record dd { overflow-wrap: anywhere; }
.ip-math { overflow-x: auto; text-align: center; margin-block: .8em; }
.ip-eqn { display: inline-block; margin-inline-start: .5em; }
.ip-rights-credit { display: block; font-size: .85em; margin-block-start: .25em; white-space: pre-line; overflow-wrap: anywhere; }
figcaption { font-size: .9em; text-indent: 0; margin-top: .4em; }
.cl, .ip-cl { margin-inline-end: .5em; font-weight: bold; }
.ip-tbl { margin: 1.2em 0; overflow-x: auto; }
.ip-tcap { text-align: center; text-indent: 0; font-size: .9em; margin-bottom: .4em; }
[class*="ip-structured-"] table { width: 100%; table-layout: fixed; }
[class*="ip-structured-"] :is(th,td) { text-align: start; vertical-align: top; overflow-wrap: anywhere; }
[class*="ip-structured-"] tbody th { font-weight: bold; }
.ip-research-diagram > svg { display: block; max-width: 100%; height: auto; margin: auto; }
.ip-box-plan-text { border-inline-start: 1px solid #777; padding-inline-start: 1em; text-indent: 0; }
.ip-box-plan-text.is-src-line { font-size: .92em; }
.ip-box-plan-text.is-src-note { font-size: .9em; color: #555; }
.ip-box-thesis { background: #f2f1ec; padding: .8em 1em; margin-block: 1em; text-indent: 0; page-break-inside: avoid; break-inside: avoid; }
.ip-box-mixed { margin-block: .3em; }
.ip-plate-record { margin: .8em 0; }
.ip-plate-record dt { font-weight: bold; }
.ip-plate-record dd { margin: .2em 0 .6em; }
.ip-model-legend { font-size: .9em; text-align: start; }
table { border-collapse: collapse; margin: 0 auto; font-size: .9em; border-top: 2px solid; border-bottom: 2px solid; }
th, td { padding: .3em .6em; text-align: center; vertical-align: middle; }
thead th { border-bottom: 1px solid; }
.ip-nw { white-space: nowrap; }
pre { white-space: pre-wrap; font-size: .85em; text-indent: 0; }
hr.rule { border: 0; text-align: center; margin: 1.5em 0; }
hr.rule::after { content: "＊\\3000＊\\3000＊"; }
a[epub|type~="noteref"] { text-decoration: none; }
sup { font-size: .7em; line-height: 0; }
section.notes { margin-top: 2.5em; border-top: 1px solid #999; padding-top: .8em; font-size: .9em; }
.notes-title { font-size: 1em; margin: 0 0 .6em; }
aside[epub|type~="footnote"] p { text-indent: 0; margin-bottom: .4em; }
.titlepage { text-align: center; padding-top: 20%; }
.titlepage p { text-indent: 0; }
.tp-title { font-size: 2em; margin-bottom: .5em; }
.tp-sub { font-size: 1.2em; margin-bottom: 2em; }
.tp-vol { margin-bottom: 2em; }
.tp-author { margin-bottom: 4em; }
.presentation { padding-top: 18%; text-align: center; }
.presentation p { text-indent: 0; margin: 0; }
.presentation .ip-pr-label { margin-inline-start: .6em; }
.presentation .ip-pr-label:first-child { margin-inline: 0 .6em; }
.ip-pr-to { font-size: 1.2em; letter-spacing: .08em; }
.ip-pr-msg { margin: 2.4em 0; line-height: 1.9; }
.ip-pr-from, .ip-pr-date { text-align: end; }
.ip-pr-from { margin-top: 2.4em; letter-spacing: .08em; }
.ip-pr-date { margin-top: .8em; }
.colophon table { border: 0; font-size: .85em; margin: 2em 0; }
.colophon th { text-align: start; white-space: nowrap; padding-inline-end: 1em; font-weight: normal; color: #555; }
.colophon td { text-align: start; }
.colophon p { text-indent: 0; font-size: .85em; }
nav#toc ol { list-style: none; padding-inline-start: 1.5em; }
nav#toc > ol { padding-inline-start: 0; }
nav#toc a { text-decoration: none; }
.ip-up { -epub-text-orientation: upright; text-orientation: upright; }
.tcy, .ip-tcy { -epub-text-combine: horizontal; text-combine-upright: all; -webkit-text-combine: horizontal; }
`;
}

const isoDate = (s: string) => {
  const m = /(\d{4})(?:[.\-/年](\d{1,2}))?/.exec(s);
  if (!m) return s;
  return m[2] ? `${m[1]}-${m[2].padStart(2, '0')}` : m[1]!;
};

function base64(s: string): Uint8Array {
  const bin = atob(s.replace(/\s+/g, ''));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
