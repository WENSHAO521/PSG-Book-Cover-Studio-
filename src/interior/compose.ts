/** 把各章排好的頁面組成一冊：扉頁、版權頁、目錄、書前章節、正文與書後，配上頁碼與書眉。 */
import { colophonPages } from '../core/colophonPage';
import { bookLanguageOf, bookOf, creditLang, fullTitle, volumeName } from '../core/project';
import { creditLines } from '../core/contributors';
import type { FrontMatter, HeadSource, IndexKind, Interior, InteriorLayout, Project } from '../core/types';
import { indexList, isOriginal, mapOriginalPage, MAIN_INDEX, parseOriginalEntries, splitHits, type IndexDef } from './indexes';
import type { ChapterLayout, Measurer, PageData, PreparedChapter } from './engine';
import { flowAtoms, isEnglishLayout, isVertical } from './engine';
import { buildIndex, indexAtoms, marksIn, indexReferenceIssues, parseTerms } from './indexer';
import type { IndexGroup, IndexHit } from './indexer';
import { esc, roman, textHTML } from './render';
import { TERMS, termsOf } from './language';
import { tocStyleOf, type TocStyle } from './styles/toc';
import { spacedTitleHTML } from './tocNames';
import { pageOverlays } from './overlays';
import { presentationActive, presentationLang, presentationPageHTML } from './presentation';

export interface ComposedPage extends PageData {
  recto: boolean;
  folio: string;
  /** 印在頁面上的頁碼（加上前後符號）；目錄與索引用 folio */
  folioMark?: string;
  head: string;
  showFolio: boolean;
  showHead: boolean;
  /** 頁面圖片：文字下方、上方兩層的 HTML */
  overlayBelow?: string;
  overlayAbove?: string;
}

export interface TocEntry {
  level: 1 | 2 | 3;
  part?: boolean;
  partIntro?: boolean;
  /** 在某一編之下（編之後、書後資料之前的正文章節），目錄裡縮排一級 */
  inPart?: boolean;
  num: string;
  text: string;
  folio: string;
  page: number;
  chapter: string;
  /** 副語言標題（雙語目錄） */
  alt?: string;
}

export interface ComposedVolume {
  pages: ComposedPage[];
  /** 正文第一頁與最後一頁的頁碼（沒有正文時 last = first - 1） */
  bodyFirst: number;
  bodyLast: number;
  /** 正文之前的頁數（書前頁，含最前面的書前空白紙）；正文第一頁在本冊的位置 */
  frontCount: number;
  /** 書前空白紙頁數（全書最前面的一整張空白紙）；沒加時為 0 */
  frontBlank: number;
  /** 書末空白頁數（補偶數的一頁加上書末空白紙兩頁）；沒加時為 0 */
  endBlank: number;
  toc: TocEntry[];
  /** 各章第一頁在本冊的位置（0 起） */
  chapterStart: Record<string, number>;
  warnings: string[];
  /** 本冊正文裡的索引標記：索引詞 → 所在頁 */
  indexHits: Map<string, IndexHit[]>;
  /** 本冊書末的索引（沒有排索引時為空） */
  index: IndexGroup[];
  /** 索引第一頁在本冊的位置，沒有索引時為 -1 */
  indexStart: number;
  /** 本冊排出的各索引（依頁序）：ID、標題、種類與第一頁位置 */
  indexes: { id: string; title: string; kind: IndexKind; start: number; pages: number }[];
  /** 本冊所有章節標題（到 ### 為止）與頁碼，不受目錄開關與收錄層級影響，供總目錄使用 */
  contents: TocEntry[];
  /** 總目錄第一頁在本冊的位置，沒有總目錄時為 -1 */
  setTocStart: number;
}

/** 總目錄裡的一冊。 */
export interface SetTocGroup {
  /** 冊名，例如「上冊」 */
  label: string;
  /** 本冊在總目錄裡的條目；排本冊時用本冊即時的頁碼取代 */
  entries: Omit<TocEntry, 'page' | 'chapter'>[];
}

/** 總目錄的輸入：各冊的標題與頁碼（排本冊前先排過一輪全書）。 */
export interface SetTocInput {
  groups: SetTocGroup[];
}

/** 書前空白紙的開關：只有印刷版，且沒有關掉（舊專案沒有這一項，視為要加）。有贈書頁時 composeVolume 另外略過。 */
export const frontLeafActive = (front: Pick<FrontMatter, 'frontLeaf'>, medium: 'print' | 'pdf' | 'epub') => medium === 'print' && front.frontLeaf !== false;

/** 這一份輸出要不要在書末加空白紙：只有印刷版，且沒有關掉（舊專案沒有這一項，視為要加）。 */
export const endLeafActive = (front: Pick<FrontMatter, 'endLeaf'>, medium: 'print' | 'pdf' | 'epub') => medium === 'print' && front.endLeaf !== false;

export type PreliminaryTitleKind = 'half' | 'series' | 'volume';

export function preliminaryTitleHTML(project: Project, volume: number, kind: PreliminaryTitleKind, seriesTitle = '', vertical = false): string {
  const main=fullTitle(project.content)||project.name;
  const name=kind==='series'?seriesTitle.trim():kind==='volume'?bookOf(project,volume).volumeLabel:main;
  return `<div class="ip-title ip-title-preliminary ip-title-${kind}"><h1 class="ip-t-main">${textHTML(name,vertical)}</h1>${kind==='volume'?`<p class="ip-t-sub">${textHTML(main,vertical)}</p>`:''}</div>`;
}

export function titlePageHTML(project: Project, volume: number, vertical = false): string {
  const esc = (t: string) => textHTML(t, vertical);
  const c = project.content;
  const book = bookOf(project, volume);
  const line2 = c.titleLine2.trim() ? `<span class="ip-t-l2">${c.titleConnector.trim() ? `${esc(c.titleConnector.trim())}` : ''}${esc(c.titleLine2.trim())}</span>` : '';
  const title = c.titleLine1.trim() || c.titleLine2.trim() ? `<span class="ip-t-l1">${esc(c.titleLine1.trim())}</span>${line2}` : esc(project.name);
  // 扉頁署名：署名引擎（扉頁語言預設跟隨書籍語言），主要署名一行，次要貢獻者（整理、導讀……）各自一行
  const lang = creditLang(c, bookLanguageOf(project), 'titlePage');
  const lines = creditLines(c.contributors, { placement: 'titlePage', lang, volumeId: book.volumeId, settings: c.credits });
  const credit = (l: (typeof lines)[number], cls: string) => {
    const dir = l.dir === 'rtl' ? ' dir="rtl"' : '';
    if (l.custom || !l.role) return `<p class="${cls}"${dir}>${esc(l.custom ? l.text : l.names.join(l.roleFirst ? ', ' : '\u3000'))}</p>`;
    // 人名不拆行：每個名字整體換行（長名單在窄版面上換到下一行，不會把「陳霏霏」拆成兩半）
    const names = l.names.map((n) => `<span class="ip-t-name">${esc(n)}</span>`).join(l.roleFirst ? ', ' : '\u3000');
    // Keep short East Asian role labels intact, without preventing
    // wrapping of arbitrary long or custom contribution descriptions.
    const short = /^[\p{Script=Han}\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}]{1,6}$/u.test(l.role);
    const role = `<span class="ip-t-role${short ? ' ip-t-role-short' : ''}${l.roleFirst ? ' is-prefix' : ''}">${esc(l.role)}</span>`;
    const lineClass = cls + (l.names.length > 1 ? ' ip-t-multi' : '');
    return l.roleFirst
      ? `<p class="${lineClass}"${dir}>${role} ${names}</p>`
      : `<p class="${lineClass}"${dir}>${names}${role}</p>`;
  };
  return `<div class="ip-title">
<h1 class="ip-t-main">${title}</h1>
${c.subtitle.trim() ? `<p class="ip-t-sub">${esc(c.subtitle.trim())}</p>` : ''}
${book.volumeLabel ? `<p class="ip-t-vol">${esc(book.volumeLabel)}</p>` : ''}
${lines.map((l, i) => credit(l, i ? 'ip-t-authors ip-t-credit' : 'ip-t-authors')).join('\n')}
<p class="ip-t-pub">${esc(c.publisherZh.trim())}</p>
</div>`;
}

/** 版權頁與封面工作區、獨立 PDF 用同一套排法（src/core/colophonPage.ts，含自動適配與分頁）；這裡取第一頁。 */
export const colophonPageHTML = (project: Project, volume: number): string => colophonPages(project, volume)[0] ?? '';

/**
 * 目錄層級：編之後的正文章節（含編首頁本身的小節）歸在該編之下，目錄裡縮排一級；
 * 書前書後資料、不編章號的緒論與結論和編同級，也結束前一編。
 */
export function chaptersInParts(chapters: Pick<PreparedChapter, 'id' | 'kind' | 'part' | 'number' | 'specialRole'>[]): Set<string> {
  const out = new Set<string>();
  let inPart = false;
  for (const c of chapters) {
    if (c.part) inPart = true;
    else if (c.kind !== 'body' || (c.number === 0 && c.specialRole !== 'part-intro')) inPart = false;
    if (inPart) out.add(c.id);
  }
  return out;
}

type EntryStyle = { entry?: string; bilingual?: boolean; lang2?: string };
type EntryIn = Omit<TocEntry, 'page' | 'chapter'> & { page?: number };
/** data-toc-page：目標頁在本冊的頁序（列印時改成可點擊連結）；別冊的條目沒有這一項。 */
const tocHTML = (e: EntryIn, vertical: boolean, scope: 'set' | 'volume', showPartFolio: boolean, chapterBold: boolean, st: EntryStyle = {}) =>
  `<p class="ip-toc l${e.level}${e.part ? ' is-part' : e.inPart ? ' in-part' : ''}${e.partIntro ? ' is-part-intro' : e.level === 1 && !e.part && chapterBold ? ' is-chapter-bold' : ''}${st.entry ? ` ${st.entry}` : ''}" data-toc-scope="${scope}"${typeof e.page === 'number' ? ` data-toc-page="${e.page}"` : ''}>${e.num ? `<span class="ip-toc-n">${textHTML(e.num, vertical)}</span>` : ''}<span class="ip-toc-t">${textHTML(e.text, vertical)}${st.bilingual && e.alt ? `<span class="ip-toc-alt"${st.lang2 ? ` lang="${st.lang2}"` : ''}>${textHTML(e.alt, vertical)}</span>` : ''}</span>${e.part && !showPartFolio ? '' : `<span class="ip-toc-d"></span><span class="ip-toc-p">${textHTML(e.folio, vertical)}</span>`}</p>`;

/** 目錄標題（分冊目錄、總目錄）；雙語目錄時在下方加副語言字樣。 */
/** 目錄類標題文字；開了疏排時兩、三字的漢字標題拉開字距（如「目次」中間空一字），書籤與 EPUB 不受影響。 */
export const tocTitleHTML = (title: string, vertical: boolean, spaced = false) =>
  (spaced && spacedTitleHTML(title, (c) => textHTML(c, vertical))) || textHTML(title, vertical);

export const tocHeadHTML = (title: string, cls: string, st: Pick<TocStyle, 'head' | 'bilingual'>, alt: string | undefined, vertical: boolean, lang2?: string, spaced = false) =>
  `<header class="ip-chead kind-toc${cls}${st.head ? ` ${st.head}` : ''}"><h1 class="ip-ctitle">${tocTitleHTML(title, vertical, spaced)}</h1>${st.bilingual && alt && alt !== title ? `<p class="ip-toc-title2"${lang2 ? ` lang="${lang2}"` : ''}>${textHTML(alt, vertical)}</p>` : ''}<span class="ip-corn" aria-hidden="true"></span></header>`;

/** A parent entry must not be stranded at the end of a TOC page.
 * Keep only when the following item is a real child, not a peer. */
export function tocEntryAtoms(entries: EntryIn[], vertical: boolean, scope: 'set'|'volume', showPartFolio = true, chapterBold = true, st: EntryStyle = {}) {
  return entries.map((entry,i)=>{
    const next=entries[i+1];
    const keep=!!next && (next.level>entry.level || (!!entry.part && !next.part && !!next.inPart));
    return {html:tocHTML(entry,vertical,scope,showPartFolio,chapterBold,st),keep};
  });
}

/** 從圖說／表題 HTML 拆出編號（.ip-cl）與文字，去掉注號與標籤。 */
export function captionParts(html: string): { num: string; text: string } {
  const unescape = (t: string) => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  const strip = (t: string) => unescape(t.replace(/<sup[^>]*>[\s\S]*?<\/sup>/g, '').replace(/<span class="ip-rights-credit">[\s\S]*?<\/span>/g, '').replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();
  const m = html.match(/<span class="ip-cl">([\s\S]*?)<\/span>/);
  const num = m ? strip(m[1]!) : '';
  const text = strip(m ? html.replace(m[0], '') : html);
  return { num, text };
}

const setTocVolHTML = (label: string, current: boolean, vertical: boolean, entry = '') =>
  `<p class="ip-toc ip-toc-vol${current ? ' is-current' : ''}${entry ? ` ${entry}` : ''}" data-toc-scope="set"><span class="ip-toc-t">${textHTML(label, vertical)}</span></p>`;

/** 書末索引的輸入：全書索引時帶入前面各冊的頁碼。 */
export interface IndexInput {
  /** 本冊要不要排索引頁（全書索引只排在最後一冊）；多索引時可依索引決定 */
  include: boolean | ((def: IndexDef) => boolean);
  /** 參見條目：主索引的清單，或各索引的清單（依索引 ID） */
  refs: string[] | Map<string, string[]>;
  /** 前面各冊的索引標記 */
  prior?: Map<string, IndexHit[]>;
  /** 各冊頁碼不連續時，頁碼前加冊名 */
  volumeLabel?: (v: number) => string;
}

export interface ComposeInput {
  project: Project;
  interior: Interior;
  volume: number;
  medium?: 'print' | 'pdf' | 'epub';
  chapters: PreparedChapter[];
  layouts: Map<string, ChapterLayout>;
  /** 正文起始頁碼 */
  startPage: number;
  measurer: Measurer;
  index?: IndexInput;
  /** 本冊要排總目錄時帶入 */
  setToc?: SetTocInput;
}

export function composeVolume({ project, interior, volume, chapters, layouts, startPage, measurer, index: ixIn, setToc: setIn, medium = 'print' }: ComposeInput): ComposedVolume {
  const { layout, front } = interior;
  const vertical = isVertical(layout);
  const en = isEnglishLayout(layout);
  const bookTitle = fullTitle(project.content) || project.name;
  const fronts = chapters.filter((c) => c.kind === 'front');
  const mains = chapters.filter((c) => c.kind !== 'front');
  const warnings = chapters.flatMap((c) => layouts.get(c.id)?.warnings ?? []);
  const optsOf = new Map(interior.chapters.map((c) => [c.id, c.opts]));

  type IndexSlot = { def: IndexDef; pages: PageData[] };
  const build = (tocPages: PageData[], indexSlots: IndexSlot[] = [], setPages: PageData[] = [], listPages: { title: string; pages: PageData[] }[] = []) => {
    const pages: (PageData & { title?: string })[] = [];
    const blank = (): PageData => ({ kind: 'blank', frames: [], notes: [] });
    const toRecto = () => {
      if (pages.length % 2 === 1) pages.push(blank());
    };
    // 書前空白紙：印刷版在全書最前面（扉頁之前）先放一整張空白紙（兩頁），翻開封面不直接碰到第一頁印字，也可以手寫贈言。
    // 已經有贈書頁時不加：贈書頁本來就是寫贈言的那一張。
    let lead = frontLeafActive(front, medium) && !presentationActive(front.presentation, medium) ? 2 : 0;
    for (let i = 0; i < lead; i++) pages.push({ ...blank(), frontLeaf: true });
    // 叢書扉頁：正文另填的叢書名優先，沒填時用出版資訊的叢書名
    const seriesTitle = front.seriesTitle?.trim() || project.content.seriesName?.trim() || '';
    const preliminary = (kind: PreliminaryTitleKind) => {
      toRecto();
      pages.push({kind:'title',frames:[],notes:[],html:preliminaryTitleHTML(project,volume,kind,seriesTitle,vertical)});
      pages.push(blank());
    };
    // 贈書頁：獨立奇數頁、背面留白；放全書第一頁，或接在正扉頁與版權頁之後
    const gift = presentationActive(front.presentation, medium) ? front.presentation : undefined;
    const presentation = () => {
      if (!gift) return;
      toRecto();
      pages.push({ kind: 'title', frames: [], notes: [], html: presentationPageHTML(gift, presentationLang(layout), (t) => textHTML(t, vertical)) });
      pages.push(blank());
    };
    if (gift?.place !== 'after-title') presentation();
    if(front.halfTitle)preliminary('half');
    if(seriesTitle)preliminary('series');
    if(front.volumeTitlePage&&project.volumes.length>1&&bookOf(project,volume).volumeLabel.trim())preliminary('volume');
    // 版權頁（含自動適配）：第一頁在扉頁背面；分頁或雙語分頁時其餘各頁接續，必要時補空白頁保持單雙頁次序
    const cpPages = front.colophon || medium !== 'print' ? colophonPages(project, volume, false, medium) : [];
    if (front.titlePage) {
      pages.push({ kind: 'title', frames: [], notes: [], html: titlePageHTML(project, volume, vertical) });
      pages.push(cpPages[0] ? { kind: 'colophon', frames: [], notes: [], html: cpPages[0] } : blank());
    } else if (cpPages[0]) {
      pages.push(blank());
      pages.push({ kind: 'colophon', frames: [], notes: [], html: cpPages[0] });
    }
    const more = cpPages.slice(1);
    for (const html of more) pages.push({ kind: 'colophon', frames: [], notes: [], html });
    if (more.length % 2) pages.push(blank());
    if (gift?.place === 'after-title') presentation();
    const chapterStart: Record<string, number> = {};
    const chapterPages: Record<string, number[]> = {};
    const placeChapter = (c: PreparedChapter) => {
      const own = optsOf.get(c.id)?.recto;
      if (own ?? (c.part ? (layout.partRecto ?? layout.chapterRecto) : layout.chapterRecto)) toRecto();
      chapterStart[c.id] = pages.length;
      const mapping: number[] = [];
      const leaves=layouts.get(c.id)?.pages??[];
      for (const [local,p] of leaves.entries()) {
        if(local===1&&!c.part&&c.kind==='body'&&layout.chapterTextRecto&&leaves[0]?.deco&&p.kind==='body'&&!p.facing&&!p.spread&&!p.noteContinuation)toRecto();
        // Absolute leaf order, not the user-visible folio numbering: left-bound
        // horizontal books have verso on the left, then recto on the right.
        if ((p.facing === 'source' || p.spread === 'left') && pages.length % 2 === 0) pages.push(blank());
        mapping.push(pages.length);
        pages.push({ ...p, title: c.title || c.label });
      }
      chapterPages[c.id] = mapping;
      chapterStart[c.id] = mapping[0] ?? chapterStart[c.id]!;
    };
    let setTocStart = -1;
    if (setPages.length) {
      toRecto();
      setTocStart = pages.length;
      for (const p of setPages) pages.push({ ...p, title: front.setTocTitle });
    }
    let tocStart = -1;
    if (tocPages.length) {
      toRecto();
      tocStart = pages.length;
      for (const p of tocPages) pages.push({ ...p, title: front.tocTitle });
    }
    // 圖目錄、表目錄緊接在目錄之後，各自從奇數頁起
    for (const list of listPages) {
      if (!list.pages.length) continue;
      toRecto();
      for (const p of list.pages) pages.push({ ...p, title: list.title });
    }
    fronts.forEach(placeChapter);
    toRecto();
    let bodyStart = pages.length;
    const indexStarts: { def: IndexDef; start: number; pages: number }[] = [];
    const placeIndexes = (where: 'end' | 'before-back') => {
      for (const slot of indexSlots) {
        if ((slot.def.placement ?? 'end') !== where || !slot.pages.length) continue;
        if (layout.chapterRecto) toRecto();
        indexStarts.push({ def: slot.def, start: pages.length, pages: slot.pages.length });
        for (const p of slot.pages) pages.push({ ...p, title: slot.def.title });
      }
    };
    mains.filter((c) => c.kind !== 'back').forEach(placeChapter);
    placeIndexes('before-back');
    mains.filter((c) => c.kind === 'back').forEach(placeChapter);
    placeIndexes('end');
    // 整冊沒有任何內容時不留書前空白紙
    if (lead && pages.length === lead) {
      pages.length = 0;
      lead = 0;
      bodyStart = 0;
    }
    const contentEnd = pages.length;
    // 書末空白紙：印刷版在最後一頁之後補到偶數，再加一整張空白紙（兩頁），翻到最後不直接碰到封底
    if (endLeafActive(front, medium) && pages.length > 0) {
      toRecto();
      pages.push(blank(), blank());
      for (let i = contentEnd; i < pages.length; i++) pages[i] = { ...pages[i]!, endLeaf: true };
    }
    const indexStart = indexStarts[0]?.start ?? -1;
    // 單章獨立頁碼（例如附錄「附 1」起算、導讀改阿拉伯數字、某章不印頁碼）
    const folioRule = new Map<number, { style: 'roman' | 'arabic'; value: number; prefix: string; hide: boolean }>();
    for (const c of chapters) {
      const o = optsOf.get(c.id);
      if (!o?.folioStyle && !o?.folioStart && !o?.folioPrefix) continue;
      (chapterPages[c.id] ?? []).forEach((idx, k) => {
        const front = idx < bodyStart;
        const base = front ? idx + 1 - lead : startPage + idx - bodyStart;
        const style = o.folioStyle === 'roman' || o.folioStyle === 'arabic' ? o.folioStyle : front || layout.folioStyle === 'roman' ? 'roman' : 'arabic';
        folioRule.set(idx, { style, value: o.folioStart ? o.folioStart + k : base, prefix: o.folioPrefix ?? '', hide: o.folioStyle === 'none' });
      });
    }
    return { pages, chapterStart, chapterPages, bodyStart, tocStart, indexStart, indexStarts, setTocStart, folioRule, contentEnd, lead };
  };

  const folioAt = (idx: number, rr: { bodyStart: number; lead?: number; folioRule?: Map<number, { style: 'roman' | 'arabic'; value: number; prefix: string }> }) => {
    const own = rr.folioRule?.get(idx);
    if (own) return own.prefix + (own.style === 'roman' ? roman(own.value) : String(own.value));
    const bodyStart = rr.bodyStart;
    // 書前空白紙不計頁碼：書前頁的羅馬數字頁碼從空白紙之後的第一頁起算，和沒加時一樣
    const lead = rr.lead ?? 0;
    if (idx < lead) return '';
    return idx < bodyStart ? roman(idx + 1 - lead) : layout.folioStyle === 'roman' ? roman(startPage + idx - bodyStart) : String(startPage + idx - bodyStart);
  };

  const entriesFor = (r: ReturnType<typeof build>, depth: number = front.tocDepth, showPartIntro = front.tocPartIntro === true): TocEntry[] => {
    const out: TocEntry[] = [];
    const nested = chaptersInParts(chapters);
    for (const c of chapters) {
      const inPart = nested.has(c.id);
      const l = layouts.get(c.id);
      const start = r.chapterStart[c.id];
      if (!l || start === undefined) continue;
      for (const h of l.headings) {
        if (h.partIntro ? !showPartIntro : h.level > depth) continue;
        const page = r.chapterPages[c.id]?.[h.page] ?? start + h.page;
        const under = inPart && !h.part;
        out.push({ level: h.level, num: h.num, text: h.text, folio: folioAt(page, r), page, chapter: c.id, ...(h.part ? { part: true } : {}), ...(h.partIntro ? { partIntro: true } : {}), ...(under ? { inPart: true } : {}), ...(h.alt ? { alt: h.alt } : {}) });
      }
    }
    // 各索引各一條，依頁序插到對應位置（書末或書後資料之前）
    for (const st of r.indexStarts) {
      const e: TocEntry = { level: 1, num: '', text: st.def.title, folio: folioAt(st.start, r), page: st.start, chapter: '' };
      const at = out.findIndex((x) => x.page > st.start);
      if (at < 0) out.push(e);
      else out.splice(at, 0, e);
    }
    return out;
  };

  /** 掃描各頁的索引標記（目錄與索引頁本身不算）。 */
  const hitsOf = (rr: ReturnType<typeof build>) => {
    const out = new Map<string, IndexHit[]>();
    rr.pages.forEach((p, idx) => {
      if (p.kind === 'toc' || p.kind === 'toc-first' || p.kind === 'index' || p.kind === 'index-first' || p.html) return;
      const html = (p.span ?? '') + p.frames.map((f) => f.join('')).join('') + (p.aside ?? []).join('') + p.notes.join('');
      if (!html.includes('ip-ix')) return;
      for (const key of marksIn(html)) {
        const list = out.get(key) ?? [];
        list.push({ volume, page: idx, folio: folioAt(idx, rr) });
        out.set(key, list);
      }
    });
    return out;
  };
  const indexSpan = (title: string, id: string) => `<header class="ip-chead kind-index" data-index-id="${esc(id)}"><h1 class="ip-ctitle">${textHTML(title, vertical)}</h1><span class="ip-corn" aria-hidden="true"></span></header>`;
  // 多索引：主索引加上其他索引；原著索引只用錄入的條目（原版頁碼），不參與自動收集
  const defs = indexList(interior).filter((d) => d.enabled);
  const includeOf = (d: IndexDef) => (typeof ixIn?.include === 'function' ? ixIn.include(d) : !!ixIn?.include);
  const refsOf = (d: IndexDef): string[] => (ixIn?.refs instanceof Map ? ixIn.refs.get(d.id) ?? [] : d.id === MAIN_INDEX ? ixIn?.refs ?? [] : parseTerms(d.terms).refs);
  /** 某個索引用得到的標記：全書索引含前面各冊，分冊索引只看本冊。 */
  const hitsFor = (d: IndexDef, own: Map<string, IndexHit[]>) => {
    const all = new Map<string, IndexHit[]>();
    for (const src of [d.scope === 'book' ? ixIn?.prior : undefined, own]) for (const [k, v] of src ?? []) all.set(k, [...(all.get(k) ?? []), ...v]);
    return splitHits(all, defs);
  };
  const wantedIndexes = (own: Map<string, IndexHit[]>) =>
    defs.filter((d) => includeOf(d) && (isOriginal(d) ? !!d.entries?.trim() : (hitsFor(d, own).byIndex.get(d.id)?.size ?? 0) > 0 || refsOf(d).length > 0));
  const indexGroupsFor = (d: IndexDef, own: Map<string, IndexHit[]>) => buildIndex(hitsFor(d, own).byIndex.get(d.id) ?? new Map(), refsOf(d), d.sort, layout.script, en, d.strokeOrder ?? 'cns');
  /** 原著索引：原版頁碼照錄；有 [[原頁::N]] 標記時另起標示新版頁碼（「今」），兩種頁碼不混排。 */
  const originalAtoms = (d: IndexDef, own: Map<string, IndexHit[]>) => {
    const orig = hitsFor(d, own).orig;
    const mapNew = d.mapNew !== false && orig.size > 0;
    const note = en ? `Page numbers are those of the original edition${mapNew ? '; [now] gives this edition' : ''}.` : layout.script === 'tc' ? `頁碼為原書頁碼${mapNew ? '；〔今〕為本版頁碼' : ''}。` : `页码为原书页码${mapNew ? '；〔今〕为本版页码' : ''}。`;
    const atoms = [{ html: `<p class="ip-ix-note">${textHTML(note, vertical)}</p>`, keep: true }];
    for (const e of parseOriginalEntries(d.entries ?? '')) {
      const pages = e.pages.length ? `<span class="ip-ixp ip-ixp-orig">${textHTML(e.pages.join(en ? ', ' : '，'), vertical)}</span>` : '';
      const now = mapNew ? e.pages.map((pg) => mapOriginalPage(pg, orig)).filter(Boolean) : [];
      const nowHTML = now.length ? `<span class="ip-ixp ip-ixp-new">〔${textHTML(`${en ? 'now ' : '今 '}${now.join(en ? ', ' : '，')}`, vertical)}〕</span>` : '';
      atoms.push({ html: `<p class="ip-ixe l${Math.min(e.depth, 4)}" data-index-depth="${e.depth}"><span class="ip-ixt">${textHTML(e.term, vertical)}</span>${pages}${nowHTML}</p>`, keep: false });
    }
    return atoms;
  };
  const indexPagesFor = (d: IndexDef, own: Map<string, IndexHit[]>) => {
    const atoms = isOriginal(d) ? originalAtoms(d, own) : indexAtoms(indexGroupsFor(d, own), { en, script: layout.script, vertical, volumeLabel: ixIn?.volumeLabel });
    return flowAtoms(measurer, 'index-first', 'index', indexSpan(d.title, d.id), atoms, d.columns);
  };
  // 索引放在書末，不影響前面的頁碼；排目錄時先用一頁佔位，算出索引從第幾頁開始
  const placeholder: PageData[] = [{ kind: 'index-first', frames: [[]], notes: [] }];

  // 目錄樣式：分冊目錄與總目錄各自解析（樣式系統的 toc 槽）
  const volumeId = project.volumes[volume]?.id;
  const tocSt = { ...tocStyleOf(interior, 'volume', volumeId), lang2: layout.language2 };
  const setSt = { ...tocStyleOf(interior, 'set', volumeId), lang2: layout.language2 };
  const second = layout.language2 ? TERMS[layout.language2] : undefined;
  const tocHead = (cls: string, title: string, st: TocStyle, alt: string | undefined) => tocHeadHTML(title, cls, st, alt, vertical, layout.language2, front.tocTitleSpaced === true);
  const tocSpan = tocHead('', front.tocTitle, tocSt, second?.toc);
  const setSpan = tocHead(' kind-settoc', front.setTocTitle, setSt, second?.setToc);
  const wantToc = front.toc && chapters.length > 0;
  const wantSet = !!setIn && setIn.groups.length > 0;
  /** 總目錄條目：本冊用即時頁碼，其他冊用帶入的頁碼。 */
  const setAtoms = (rr: ReturnType<typeof build>) => {
    const own = entriesFor(rr, front.setTocDepth, front.setTocPartIntro === true);
    return (setIn?.groups ?? []).flatMap((g, i) => {
      const current = i === volume;
      const list = current ? own : g.entries.filter((e) => e.partIntro ? front.setTocPartIntro === true : e.level <= front.setTocDepth);
      if (!list.length) return [];
      // 冊名與下一行綁在一起，不留在頁末
      return [{ html: setTocVolHTML(g.label, current, vertical, setSt.entry), keep: true }, ...tocEntryAtoms(list,vertical,'set',front.setTocPartFolio !== false,front.setTocChapterBold !== false,setSt)];
    });
  };
  // 圖目錄、表目錄：從排好的正文頁抓圖說與表題。正文頁碼從 1 起算，不受書前頁數影響，所以條目本身是穩定的
  const lofTitle = front.lofTitle?.trim() || termsOf(layout).lof;
  const lotTitle = front.lotTitle?.trim() || termsOf(layout).lot;
  const listSpan = (title: string) => `<header class="ip-chead kind-toc kind-list"><h1 class="ip-ctitle">${tocTitleHTML(title, vertical, front.tocTitleSpaced === true)}</h1><span class="ip-corn" aria-hidden="true"></span></header>`;
  const listsOf = (rr: ReturnType<typeof build>) => {
    const figs: Omit<TocEntry, 'page' | 'chapter'>[] = [];
    const tabs: Omit<TocEntry, 'page' | 'chapter'>[] = [];
    rr.pages.forEach((p, idx) => {
      // 章首頁也可能排進圖表，一起掃
      if ((p.kind !== 'body' && p.kind !== 'opening') || !p.chapter || idx < rr.bodyStart) return;
      const html = (p.span ?? '') + p.frames.map((f) => f.join('')).join('') + (p.aside ?? []).join('');
      for (const [re, out] of [[/<figcaption>([\s\S]*?)<\/figcaption>/g, figs], [/<p class="ip-tcap">([\s\S]*?)<\/p>/g, tabs]] as const) {
        for (const m of html.matchAll(re)) {
          const cap = captionParts(m[1]!);
          if (!cap.text && !cap.num) continue;
          // 續排表題帶 is-cont，不會被上面的式子抓到；這裡再擋同號同題的重複
          if (out.some((e) => e.num === cap.num && e.text === cap.text)) continue;
          out.push({ level: 1, num: cap.num, text: cap.text, folio: folioAt(idx, rr) });
        }
      }
    });
    return { figs, tabs };
  };
  const listPagesFor = (rr: ReturnType<typeof build>) => {
    if (!front.lof && !front.lot) return [];
    const { figs, tabs } = listsOf(rr);
    const out: { title: string; pages: PageData[] }[] = [];
    if (front.lof && figs.length) out.push({ title: lofTitle, pages: flowAtoms(measurer, 'toc-first', 'toc', listSpan(lofTitle), tocEntryAtoms(figs, vertical, 'volume', true, false)) });
    if (front.lot && tabs.length) out.push({ title: lotTitle, pages: flowAtoms(measurer, 'toc-first', 'toc', listSpan(lotTitle), tocEntryAtoms(tabs, vertical, 'volume', true, false)) });
    return out;
  };
  let listPages: { title: string; pages: PageData[] }[] = [];
  let tocPages: PageData[] = [];
  let setPages: PageData[] = [];
  const wanted = wantedIndexes(hitsOf(build([])));
  let slots = wanted.map((def) => ({ def, pages: placeholder }));
  let r = build([], slots);
  let toc: TocEntry[] = [];
  const wantLists = !!(front.lof || front.lot);
  const paginateFront = () => {
    r = build(tocPages, slots, setPages, listPages);
    if (!(wantToc || wantSet || wantLists)) return;
    // 目錄與總目錄的頁數會影響書前頁碼，排幾輪直到穩定
    let settled=false;
    for (let pass = 0; pass < 8; pass++) {
      const nextToc = wantToc ? flowAtoms(measurer, 'toc-first', 'toc', tocSpan, tocEntryAtoms(entriesFor(r),vertical,'volume',front.tocPartFolio !== false,front.tocChapterBold !== false,tocSt), vertical ? 1 : tocSt.cols) : [];
      const nextSet = wantSet ? flowAtoms(measurer, 'toc-first', 'toc', setSpan, setAtoms(r), vertical ? 1 : setSt.cols) : [];
      const nextLists = listPagesFor(r);
      const changed = nextToc.length !== tocPages.length || nextSet.length !== setPages.length || nextLists.map((l) => l.pages.length).join() !== listPages.map((l) => l.pages.length).join();
      tocPages = nextToc;
      setPages = nextSet;
      listPages = nextLists;
      r = build(tocPages, slots, setPages, listPages);
      if (!changed && pass > 0) {settled=true;break;}
    }
    if(!settled)warnings.push(en?'Contents pagination did not converge; review the printed folios.':'目錄分頁未達穩定，請核對實際頁碼。');
  };
  paginateFront();
  // 索引頁數確定後再排一次；放在書後資料之前的索引頁數會推動後面的頁碼，要排到穩定
  if (slots.length) {
    for (let pass = 0; pass < 4; pass++) {
      const own = hitsOf(r);
      const real = wanted.map((def) => ({ def, pages: indexPagesFor(def, own) }));
      const moved = real.some((x, i) => (x.def.placement === 'before-back' || x !== real[real.length - 1]) && x.pages.length !== slots[i]!.pages.length);
      slots = real;
      if (!moved) { r = build(tocPages, slots, setPages, listPages); break; }
      paginateFront();
      if (pass === 3) r = build(tocPages, slots, setPages, listPages);
    }
  }
  if (wantToc) toc = entriesFor(r);
  const indexHits = hitsOf(r);
  let index: IndexGroup[] = [];
  for (const d of wanted) {
    if (isOriginal(d)) continue;
    const groups = indexGroupsFor(d, indexHits);
    if (d.id === MAIN_INDEX) index = groups;
    warnings.push(...indexReferenceIssues(groups).map((w) => (d.id === MAIN_INDEX ? w : `${d.title}：${w}`)));
  }

  const [versoSrc, rectoSrc] = headSources(layout);
  const partOf = new Map(chapters.filter((c) => c.part).map((c) => [c.id, c.title || c.label]));
  const matterOf = new Map(chapters.map((c) => [c.id, c.kind]));
  const sectionsOf = (id: string) => (layouts.get(id)?.headings ?? []).filter((h) => h.level === 2);
  const volName = project.volumes.length > 1 ? volumeName(project, volume) : bookTitle;
  let part = '';
  const folioTop = layout.folio === 'top-outer' || layout.folio === 'top-inner';
  const pages: ComposedPage[] = r.pages.map((p, idx) => {
    const recto = idx % 2 === 0;
    if (p.chapter && partOf.has(p.chapter)) part = partOf.get(p.chapter)!;
    const isBody = p.kind === 'body' || p.kind === 'toc' || p.kind === 'index';
    let head = '';
    if (isBody) {
      const src = recto ? rectoSrc : versoSrc;
      const own = p.title ?? '';
      const inChapter = !!p.chapter && p.kind === 'body';
      const section = () => {
        if (!inChapter) return own;
        const start = r.chapterStart[p.chapter!] ?? idx;
        const hs = sectionsOf(p.chapter!).filter((h) => (r.chapterPages[p.chapter!]?.[h.page] ?? start + h.page) <= idx);
        return hs.length ? hs[hs.length - 1]!.text : own;
      };
      head = (inChapter && optsOf.get(p.chapter!)?.noHead) || src === 'none' ? '' : src === 'book' ? bookTitle : src === 'volume' ? volName : src === 'custom' ? layout.headCustom?.trim() || bookTitle : src === 'part' ? (inChapter && part) || own : src === 'section' ? section() : own;
    }
    const fit = p.kind==='title' && !!p.html ? measurer.fitTitle(p.html,recto) : undefined;
    if (fit && fit.html !== p.html) p = { ...p, html: fit.html };
    const titleOverflow = !!fit?.overflow;
    if(titleOverflow)warnings.push(p.html!.includes('ip-title-presentation')
      ?(en?'Presentation leaf exceeds the text area; shorten the inscription or adjust the trim.':'贈書頁文字超出版心，請縮短贈言或調整開本與版心。')
      :en?'Title leaf exceeds the text area; shorten metadata or adjust the trim.':'扉頁文字超出版心，請縮短文字或調整開本與版心。');
    const openingOverflow=p.kind==='opening'&&!!p.span&&measurer.openingOverflow(pageHTML({...p,recto,folio:'',head:'',showHead:false,showFolio:false},idx));
    if(openingOverflow)warnings.push(en?'Opening heading exceeds its available area; adjust title size or trim.':'編章首頁標題超出可用範圍，請調整字號或開本。');
    const special = p.kind === 'title' || p.kind === 'colophon' || p.kind === 'blank';
    const opening = p.kind === 'opening' || p.kind === 'toc-first' || p.kind === 'index-first';
    const folio = folioAt(idx, r);
    const mark = layout.folioPrefix || layout.folioSuffix ? `${layout.folioPrefix ?? ''}${folio}${layout.folioSuffix ?? ''}` : undefined;
    const ov = interior.overlays?.length
      ? pageOverlays(interior.overlays, interior.images, { index: idx - r.lead, kind: p.kind, chapter: p.chapter, folio, recto, front: idx < r.bodyStart, part: !!p.chapter && partOf.has(p.chapter), matter: p.chapter ? matterOf.get(p.chapter) : undefined })
      : null;
    return {
      ...p,
      ...(ov?.below ? { overlayBelow: ov.below } : {}),
      ...(ov?.above ? { overlayAbove: ov.above } : {}),
      ...(titleOverflow||openingOverflow?{overflow:true}:{}),
      recto,
      folio,
      ...(mark ? { folioMark: mark } : {}),
      head,
      showHead: !!head,
      showFolio: !special && !r.folioRule.get(idx)?.hide && !(p.kind === 'opening'
        // 編首頁看 partFolio（預設不印）；章首頁看 chapterFolio，沒設時沿用舊規則：頁碼在上方不印、在下方照印。
        ? !!p.chapter && partOf.has(p.chapter) ? !layout.partFolio : !(layout.chapterFolio ?? !folioTop)
        : opening && folioTop),
    };
  });
  // 書末空白紙不算進正文頁碼範圍，下一冊「接續上一冊」的頁碼不受影響
  const bodyCount = r.contentEnd - r.bodyStart;
  return {
    pages,
    bodyFirst: startPage,
    bodyLast: startPage + bodyCount - 1,
    frontCount: r.bodyStart,
    frontBlank: r.lead,
    endBlank: pages.length - r.contentEnd,
    toc,
    chapterStart: r.chapterStart,
    warnings,
    indexHits,
    index,
    indexStart: r.indexStart,
    indexes: r.indexStarts.map((x) => ({ id: x.def.id, title: x.def.title, kind: x.def.kind, start: x.start, pages: x.pages })),
    contents: entriesFor(r, 3, true),
    setTocStart: r.setTocStart,
  };
}

/**
 * 偶數頁（左）與奇數頁（右）的書眉內容。沒有分開設定時沿用舊選項：
 * 左書名右章名、都用章名、不要書眉，舊書稿的書眉不變。
 */
export function headSources(layout: InteriorLayout): [HeadSource, HeadSource] {
  if (layout.headVerso || layout.headRecto) return [layout.headVerso ?? 'book', layout.headRecto ?? 'chapter'];
  if (layout.runningHead === 'none') return ['none', 'none'];
  return layout.runningHead === 'both' ? ['book', 'chapter'] : ['chapter', 'chapter'];
}

/** 一頁的最終 HTML（預覽與列印共用）。 */
export function pageHTML(p: ComposedPage, index: number): string {
  const cls = `ip-page ${p.recto ? 'is-recto' : 'is-verso'} kind-${p.kind}${p.partIntro ? ' is-part-leaf' : ''}${p.partStart ? ' is-part-first' : ''}${p.partEnd ? ' is-part-last' : ''}${p.overflow ? ' is-overflow' : ''}`;
  const head = p.showHead ? `<div class="ip-rh"><span class="ip-rh-t">${esc(p.head)}</span></div>` : '';
  // 編章首頁要不要印頁碼已在排版時決定；印的時候加 is-kept，讓「頁碼在上方時章首不印」的樣式放行。
  const folio = p.showFolio ? `<div class="ip-folio${p.kind === 'opening' ? ' is-kept' : ''}"><span>${esc(p.folioMark ?? p.folio)}</span></div>` : '';
  const body = p.html
    ? `<div class="ip-body ip-special">${p.html}</div>`
    : p.kind === 'blank'
      ? ''
      : `<div class="ip-body${p.marginNotes ? ' is-margin-notes' : ''}${p.caseRail ? ' is-case-rail' : ''}"><div class="ip-span">${p.span ?? ''}</div><div class="ip-cols">${p.frames.map((f) => `<div class="ip-frame">${f.join('')}</div>`).join('')}</div>${p.caseRail ? `<aside class="ip-aside">${(p.aside ?? []).join('')}</aside>` : ''}<div class="ip-notes">${p.notes.join('')}</div></div>`;
  return `<div class="${cls}${p.deco ? ' has-deco' : ''}" data-index="${index}"${p.facing ? ` data-facing="${p.facing}"` : ''}${p.spread ? ` data-spread="${p.spread}"` : ''}${p.noteContinuation ? ' data-note-continuation="true"' : ''}${p.chapter ? ` data-chapter="${esc(p.chapter)}"` : ''}>${p.deco ?? ''}${p.overlayBelow ?? ''}${head}${body}${folio}${p.overlayAbove ?? ''}</div>`;
}

/** 依輸入的頁碼找頁：先比對頁面上印的頁碼（12、iii），找不到再當成第幾張（#12 或純數字超出頁碼範圍時）。 */
export function findPageIndex(pages: { folio: string }[], query: string): number {
  const q = query.trim().toLowerCase().replace(/^(第|p\.?\s*)/, '').replace(/頁$|页$/, '').trim();
  if (!q) return -1;
  if (q.startsWith('#')) {
    const n = Number(q.slice(1));
    return Number.isInteger(n) && n >= 1 && n <= pages.length ? n - 1 : -1;
  }
  const exact = pages.findIndex((p) => p.folio.toLowerCase() === q);
  if (exact >= 0) return exact;
  const n = Number(q);
  return Number.isInteger(n) && n >= 1 && n <= pages.length ? n - 1 : -1;
}
